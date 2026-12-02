"""Refresh offline defender portraits from the pinned PokéAPI CSV and sprite repositories."""
import csv
import json
import subprocess
import tempfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
DATA_REV = "a0bad27a1c9d97667a3e7f863f55a6a557b1d6cb"
ART_REV = "97d1af6e69e0ca7b988526c1722d4e7f63ab5790"
DATA = f"https://raw.githubusercontent.com/PokeAPI/pokeapi/{DATA_REV}/data/v2/csv/"
ART = f"https://raw.githubusercontent.com/PokeAPI/sprites/{ART_REV}/sprites/pokemon/"
CACHE = Path(tempfile.gettempdir()) / f"type-dojo-pokemon-{DATA_REV}"
ASSETS = ROOT / "assets" / "pokemon"
CHART_GENERATIONS = (1, 5, 9)


def rows(name):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / (name + ".csv")
    if not path.exists():
        with urlopen(DATA + path.name, timeout=60) as response:
            path.write_bytes(response.read())
    with path.open(encoding="utf-8", newline="") as source:
        yield from csv.DictReader(source)


def selected_portraits(sources):
    versions = {r["id"]: int(r["generation_id"]) for r in rows("version_groups")}
    type_names = {r["id"]: r["identifier"].capitalize() for r in rows("types") if int(r["id"]) <= 18}
    current = defaultdict(list)
    prior = defaultdict(lambda: defaultdict(list))
    for row in rows("pokemon_types"):
        if row["type_id"] in type_names:
            current[int(row["pokemon_id"])].append((int(row["slot"]), type_names[row["type_id"]]))
    for row in rows("pokemon_types_past"):
        prior[int(row["pokemon_id"])][int(row["generation_id"])].append(
            (int(row["slot"]), type_names[row["type_id"]]))
    forms = {int(r["pokemon_id"]): r for r in rows("pokemon_forms") if r["is_default"] == "1"}
    forms_en = {r["pokemon_form_id"]: r["pokemon_name"] for r in rows("pokemon_form_names")
                if r["local_language_id"] == "9" and r["pokemon_name"]}
    species_en = {r["pokemon_species_id"]: r["name"] for r in rows("pokemon_species_names")
                  if r["local_language_id"] == "9"}
    # Read only the curated roster. Its animated actors take precedence in practice.
    script = "import {POKEMON} from './src/pokemon.js'; console.log(JSON.stringify(POKEMON.map(p => p.id)))"
    curated = set(json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script], cwd=ROOT, encoding="utf-8")))
    # Keep previously shipped form IDs usable in saved sessions.
    bundled = {int(Path(name).stem) for name in sources
               if name.endswith(".png") and Path(name).with_suffix(".gif").name not in sources}
    records = {}
    historical = {}
    choices = defaultdict(list)
    for row in rows("pokemon"):
        pid = int(row["id"])
        form = forms.get(pid)
        if not form or not form["introduced_in_version_group_id"] or not current[pid]:
            continue  # Ride-only models have no battle form.
        dex = int(row["species_id"])
        introduced = versions[form["introduced_in_version_group_id"]]
        types = [t for _, t in sorted(current[pid])]
        name = forms_en.get(form["id"], species_en[row["species_id"]])
        records[pid] = [pid, name, types, introduced, dex]
        for generation in CHART_GENERATIONS:
            actual = types
            if introduced <= generation:
                cutoff = next((g for g in sorted(prior[pid]) if generation <= g), None)
                if cutoff is not None:
                    actual = [t for _, t in sorted(prior[pid][cutoff])]
                    historical.setdefault(pid, {})[generation] = actual
            if (generation < 6 and "Fairy" in actual) or (generation == 1 and {"Dark", "Steel"} & set(actual)):
                continue
            choices[generation, tuple(sorted(actual))].append(pid)
    for candidates in choices.values():
        if not any(pid in curated or pid in bundled for pid in candidates):
            # A new typing needs just one portrait, preferably a persistent form.
            bundled.add(min(candidates, key=lambda pid: (forms[pid]["is_battle_only"] == "1", pid)))
    selected = [records[pid] for pid in sorted(bundled)]
    historical = {pid: entries for pid, entries in sorted(historical.items()) if pid in curated or pid in bundled}
    for generation in CHART_GENERATIONS:
        print(f"Chart ending Gen {generation}: {sum(g == generation for g, _ in choices)} real typings")
    return selected, historical


def fetch_portrait(pid):
    filename = f"{pid}.png"
    with urlopen(ART + filename, timeout=40) as response:
        data = response.read()
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError(f"{filename} is not a PNG sprite")
    (ASSETS / filename).write_bytes(data)
    return {"file": filename, "source": ART + filename, "bytes": len(data)}


def main():
    manifest = ASSETS / "sources.json"
    sources = {r["file"]: r for r in json.loads(manifest.read_text(encoding="utf-8"))}
    selected, historical = selected_portraits(sources)
    missing = []
    for pid in sorted({row[0] for row in selected}):
        name = f"{pid}.png"
        path = ASSETS / name
        entry = sources.get(name, {})
        if entry.get("source") != ART + name or not path.exists() or path.stat().st_size != entry["bytes"]:
            missing.append(pid)
    with ThreadPoolExecutor(max_workers=8) as pool:
        for entry in pool.map(fetch_portrait, missing):
            sources[entry["file"]] = entry
    manifest.write_text(json.dumps(list(sources.values()), indent=2) + "\n", encoding="utf-8")
    header = ("// Generated by scripts/build-defender-portraits.py from pinned PokéAPI data.\n"
              "// [PokéAPI form-specific Pokémon ID, display name, exact types, debut generation, National Pokédex number]\n"
              "export const defenderPortraits = [\n")
    lines = ["  " + json.dumps(row, ensure_ascii=False) for row in selected]
    footer = ("\n].map(([id, name, types, generation, nationalDex]) => "
              "({id, name, types, generation, nationalDex, stillOnly:true}));\n\n")
    footer += "export const earlierTypes = " + json.dumps(historical, ensure_ascii=False, indent=2) + ";\n"
    (ROOT / "src" / "defender-portraits.js").write_text(header + ",\n".join(lines) + footer, encoding="utf-8")
    print(f"{len(selected)} supplemental entries, {len(missing)} newly bundled PNGs.")


if __name__ == "__main__":
    main()

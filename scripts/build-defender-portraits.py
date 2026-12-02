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
NAMED = ("red-blue", "yellow", "crystal", "black-2-white-2", "omega-ruby-alpha-sapphire",
         "lets-go-pikachu-lets-go-eevee", "scarlet-violet")


def rows(name):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / (name + ".csv")
    if not path.exists():
        with urlopen(DATA + path.name, timeout=60) as response:
            path.write_bytes(response.read())
    with path.open(encoding="utf-8", newline="") as source:
        yield from csv.DictReader(source)


def selected_portraits():
    versions = {int(r["id"]): r for r in rows("version_groups")}
    games = {r["identifier"]: int(r["id"]) for r in versions.values()}
    type_names = {r["id"]: r["identifier"].capitalize() for r in rows("types") if int(r["id"]) <= 18}
    current = defaultdict(list)
    prior = defaultdict(lambda: defaultdict(list))
    for row in rows("pokemon_types"):
        if row["type_id"] in type_names:
            current[int(row["pokemon_id"])].append((int(row["slot"]), type_names[row["type_id"]]))
    for row in rows("pokemon_types_past"):
        prior[int(row["pokemon_id"])][int(row["generation_id"])].append(
            (int(row["slot"]), type_names[row["type_id"]]))
    learns = defaultdict(set)
    for row in rows("pokemon_moves"):
        learns[int(row["pokemon_id"])].add(int(row["version_group_id"]))
    forms = {int(r["pokemon_id"]): r for r in rows("pokemon_forms") if r["is_default"] == "1"}
    forms_en = {r["pokemon_form_id"]: r["pokemon_name"] for r in rows("pokemon_form_names")
                if r["local_language_id"] == "9" and r["pokemon_name"]}
    species_en = {r["pokemon_species_id"]: r["name"] for r in rows("pokemon_species_names")
                  if r["local_language_id"] == "9"}
    # Retain all existing named actors and their GIFs as the first choice.
    script = "import {POKEMON} from './src/pokemon.js'; console.log(JSON.stringify(POKEMON.map(p => p.id)))"
    curated = set(json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script], cwd=ROOT, encoding="utf-8")))
    targets = {game: {games[game]} for game in NAMED}
    # The era-wide reference is also used without a named game. All species in
    # the first two chart eras are represented in R/B and B2/W2 respectively.
    targets["era-6"] = {vid for vid, g in versions.items() if int(g["generation_id"]) >= 6}
    covered = set()
    candidates = defaultdict(set)
    metadata = {}
    for row in rows("pokemon"):
        pid = int(row["id"])
        # Ride-only Koraidon/Miraidon models have no battle form.
        if pid not in forms:
            continue
        form = forms[pid]
        vg = form["introduced_in_version_group_id"]
        if not vg:
            continue
        introduced = int(versions[int(vg)]["generation_id"])
        name = forms_en.get(form["id"], species_en[row["species_id"]])
        metadata[pid] = (name, introduced, form["is_battle_only"] == "1")
        for game, groups in targets.items():
            for group in learns[pid] & groups:
                gen = int(versions[group]["generation_id"])
                if gen < introduced:
                    continue
                last_old_gen = next((g for g in sorted(prior[pid]) if gen <= g), None)
                slots = current[pid] if last_old_gen is None else prior[pid][last_old_gen]
                types = tuple(t for _, t in sorted(slots))
                if not types:
                    continue
                cell = (game, tuple(sorted(types)))
                if pid in curated:
                    covered.add(cell)
                else:
                    candidates[pid, types].add(cell)
    # One local picture can illustrate the same pair in several named games.
    # Prefer a normal form over a temporary transformation when coverage ties.
    remaining = {cell for cells in candidates.values() for cell in cells} - covered
    selected = []
    while remaining:
        best = max(candidates, key=lambda key: (
            len(candidates[key] & remaining), not metadata[key[0]][2], -key[0]))
        cells = candidates[best] & remaining
        pid, types = best
        name, introduced, _ = metadata[pid]
        selected.append([pid, name, list(types), introduced, sorted(game for game, _ in cells)])
        remaining -= cells
    all_cells = covered | {cell for cells in candidates.values() for cell in cells}
    for game in targets:
        print(f"{game}: {sum(g == game for g, _ in all_cells)} exact defender typings")
    return sorted(selected)


def fetch_portrait(pid):
    filename = f"{pid}.png"
    with urlopen(ART + filename, timeout=40) as response:
        data = response.read()
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError(f"{filename} is not a PNG sprite")
    (ASSETS / filename).write_bytes(data)
    return {"file": filename, "source": ART + filename, "bytes": len(data)}


def main():
    selected = selected_portraits()
    manifest = ASSETS / "sources.json"
    sources = {r["file"]: r for r in json.loads(manifest.read_text(encoding="utf-8"))}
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
              "// [PokéAPI form-specific Pokémon ID, display name, exact types, debut generation, game groups]\n"
              "export const defenderPortraits = [\n")
    lines = ["  " + json.dumps(row, ensure_ascii=False) for row in selected]
    footer = ("\n].map(([id, name, types, generation, games]) => "
              "({id, name, types, generation, games, stillOnly:true}));\n")
    (ROOT / "src" / "defender-portraits.js").write_text(header + ",\n".join(lines) + footer, encoding="utf-8")
    print(f"{len(selected)} supplemental entries, {len(missing)} newly bundled PNGs.")


if __name__ == "__main__":
    main()

# Type Dojo

A friendly, offline-first Pokémon type trainer. Start with no knowledge and build toward confident single- and dual-type decisions. No account, API keys, or paid services required. Running the app needs no package installation; automated browser checks use a development-only Playwright dependency.

**Play online:** [Type Dojo](https://jdakmon.github.io/type-dojo/) · [Source on GitHub](https://github.com/JDAkmon/type-dojo)

## GitHub Pages

AdSense ownership verification is configured, with display ads disabled pending an ad-unit slot, site approval, and consent messaging. See [AD_SETUP.md](AD_SETUP.md) for setup and the companion domain-root verification files. Public privacy and about/contact pages describe the site and its local progress storage.

Pushes to `main` run the game and deployment checks, build the static `_site` folder, and publish it to GitHub Pages through `.github/workflows/pages.yml`. The workflow can also be started manually from the repository's Actions tab. Pages uses **GitHub Actions** as its publishing source. No server, API keys, or paid hosting is needed.

Run `npm test` and `npm run build` to verify the release locally. For browser regressions, run `npm ci`, `npx playwright install chromium`, then `npm run test:browser` after building. CI runs these checks before publishing. You can set `PLAYWRIGHT_EXECUTABLE_PATH` to an installed Chrome binary for local testing. `_site` contains only the site entry point, favicon, app source, public assets, and `.nojekyll`; generated output is ignored by Git. Asset URLs support both a local domain root and the `/type-dojo/` project path.

Progress stays in each browser's local storage. Your localhost save and the hosted site's save are separate: use **Save → Export backup** on localhost, then **Save → Import backup** on the hosted site to carry your journey over. Confirm the restore to replace progress across all three game eras.

Open **Checkpoint** in the top banner to continue on another device. Both codes work offline and stay valid until you choose a newer one.

- **Quick lesson code** carries one era’s passed Ground Zero sets and your place in a quiz, including first answers and hint use. The original eight-character codes still resume the opening quizzes. Progress through additional sets uses a longer code. The receiving device keeps its XP and tricky-match history.
- **Full training code** is for copying and pasting. It carries the records behind **Practice my tricky types** across all three eras, including dual matchups, move-choice misses, hints, mastery, review dates and XP. It also carries the current training screen, unfinished quiz, retries, retakes, and generation drill. Its length grows with your training history. Sound, motion and buddy preferences stay on each device.

On the receiving device, enter either code, preview its destination, then choose **Resume training**. A full restore replaces the receiving device’s training history and this tab’s round and generation drill. Copy the receiving device's own full code first to keep a separate copy. Generate a fresh code after your next session to carry those answers back.

## Run locally

Install Node.js 20 or newer, then open a terminal in this repository:

```sh
npm start
```

Open **http://127.0.0.1:4173**. Keep the terminal running while using the app. Stop it with Ctrl+C. To use another port, set the `PORT` environment variable. The server listens only on your computer.

```sh
npm test
```

The app has no dependencies and makes no external requests. Everything works without an internet connection once served locally. Do not open `index.html` directly; JavaScript modules need the local server.

## Learn from zero to hero

- **Quick Practice** opens a continuous single-type drill from Home or the Practice Arena. Correct answers advance immediately. A miss pauses for a memory hook and comes back after other matchups. Use **Finish** any time to see your score. A full training code can carry the run to another device.
- **Ground Zero** teaches all 225 Gen I, 289 Gen II–V, or 324 Gen VI+ single-type matchups in scored chapter sets. Both attack directions and neutral matchups are included. Each set has up to eight questions. Pass every required set in a chapter with 75% correct on unaided first answers to complete it. Earlier chapter passes count toward each opening set. Finishing all available chapters opens graduation and the Type Hero challenge.
- Open **Lesson type chart** in a chapter to look up its attackers and defenders under the selected game rules. The dual-type chapter shows how the two multipliers combine for each target.
- Chapter 4’s second scored set teaches Poison attacking Grass (2×). Chapter 5’s second scored set in Gen VI+ teaches Poison attacking Fairy (2×) and Dark attacking Fairy (½×). The lesson notes include each example and its memory hook.
- Chapter 6 teaches how to combine two defending types. **Practice every dual typing** offers a separate sequence covering every attack against every real dual typing, including 2,592 combinations in Gen VI+. Its saved set count is independent of graduation.
- After a quiz, choose **Retake missed questions** to practice just the matchups you answered incorrectly on your first try. This is unscored practice. You can return to the original results or repeat any questions you miss again.
- **Practice arena:** attack matchups, incoming damage, immunity detective, dual types, adaptive review, move-choice battles, and a 20-question challenge without hints. Immunity detective mixes immune attacks with similar attacks that land. Number keys answer; Enter advances after feedback when focus is outside a button.
- **Pick the move:** eight battles with three or four damaging moves verified for the exact Pokémon and a named game. Choose the highest type multiplier; tied best moves count equally. Feedback reveals every option's multiplier and learnset sources. Power, STAB, stats, abilities, and move effects are excluded. Battle scores persist separately from multiplier accuracy/mastery; a missed choice adds the selected matchup to focused practice without counting as a wrong numerical answer.
- **Personal study plan.** Home highlights up to three types based on mistakes, hints, and due reviews in the selected era. A plan draws up to six questions from matchups you’ve practiced or covered in completed Ground Zero chapters. With a fresh save, the button opens the first lesson.
- **Type Hero badge:** get 16 of 20 challenge questions correct without hints (80%) to earn a badge for that era. Best score and attempt history persist across refreshes and backups; a later lower score does not revoke an earned badge. The badge is a challenge milestone, separate from full chart mastery.
- **Type library:** browse all available types, see offensive and defensive matchups separately, and use story-based mnemonics.
- **Matchup chart:** rows attack and columns defend. The calculator offers second types that occur together on a Pokémon and names an example beside the multiplier.
- **Compare generations** beside the game-generation selector opens the generation differences trainer. Regular practice answers point out changes to the matchup and when a type joined the chart. After a round with a historical note, **Practice generation differences** opens a relevant pair of charts. If a drill is underway, **Resume generation drill** takes you back to your question. Each drill asks about both eras and keeps its own score.
- **My progress:** XP, accuracy, mastery, explored cells, training days, and personal review queue. Export/import JSON backups, or reset one era.

## A Pokémon adventure

The interface features animated Pokémon sprites, an original pixel-art Route 01 meadow, illustrated lesson cards, a battle field, and species spotlights in the type library. Choose Pikachu, Bulbasaur, Charmander, Squirtle, or Eevee as your study buddy; your choice is saved on this device.

Soft, original musical cues accompany starting practice, choosing a buddy, answers, and finishing a session. Tiny Water splashes, Fire crackles, Electric sparks, and other elemental cues play only after an answer; a short fanfare celebrates passing the Type Hero challenge. They start at 25% volume and play only after your interaction. There is no background music, autoplay, or hover audio. Use **Sound on/off** in the header to mute instantly; the adjacent arrow opens **Sound settings**, with a volume slider, separate **Elemental battle effects** switch, and chime/Water previews. Turning off effects retains the answer chimes. Preferences persist on this device. The browser synthesizes the sounds locally; no audio downloads are required. Cues fade gently, repeated clicks are throttled, and sound stops when the page is hidden.

Use the sun/moon button in the header to pause or resume animations. System reduced-motion preferences automatically use still sprites. Both animated GIFs and still PNGs are bundled locally, so the app still works offline with no third-party image requests.

Practice draws from typings that occur on real Pokémon or forms. Grass/Water can be Lotad and Electric/Rock can be Alolan Geodude, whichever game supplied the example move. The generation selector sets the active types and damage rules. For example, Ground does 4× damage to Alolan Geodude’s Electric/Rock typing in every chart era.

The main roster uses animated sprites and stills. Additional species and regional forms use local Pokédex sprites. The attacking Pokémon demonstrates a verified move, and the sprites face each other. Library selectors and chart headings use Pokémon sprite pictograms. Multiplier cards have distinct hover and keyboard-focus colors. The dojo accounts for species whose typing changed, such as Normal Clefairy before Gen VI and pure Electric Magnemite in Gen I. Older type-only questions can display an illustrated shield when resumed. Their scores stay in your history.

Training battles name an actual move and show its source game and learning method. Open that note for the species-specific learnset and move-type sources. The 49 examples are checked against PokéAPI data for the exact species (not its evolution), game, move type, and introduction generation. Games sharing a type chart can have different learnsets: Squirtle uses Bubble Beam via TM in Red/Blue, Water Gun at level 13 in Black 2/White 2, and Bubble Beam at level 27 in Let's Go. These are named game examples, not availability claims for every game in an era.

Generation I Dragon questions explicitly practice the chart without an actual move: the only Dragon move then, Dragon Rage, deals a fixed 40 HP and cannot correctly illustrate the usual damage multipliers. Other training move examples use standard type effectiveness; exercises isolate that multiplier from power, stats, STAB, abilities, and secondary effects.

Sprite credits, original download URLs, and the source repository's notice are preserved in [assets/ATTRIBUTION.md](assets/ATTRIBUTION.md).

## Chart eras

| Rules | Available types | Significant differences |
| --- | --- | --- |
| Generation I | 15 | Bug → Poison and Poison → Bug are 2×; Ghost → Psychic is 0×; Ice → Fire is 1×. |
| Generations II–V | 17 | Dark and Steel added. Bug → Poison becomes ½×; Poison → Bug becomes 1×; Ghost → Psychic becomes 2×; Ice → Fire becomes ½×. Steel resists Ghost and Dark. |
| Generation VI onward | 18 standard types | Fairy added. Ghost and Dark attacks become neutral against Steel. |

Remakes follow the generation in which the remake was released. For example, FireRed uses the II–V chart; Brilliant Diamond uses the VI+ chart. This tool teaches base main-series type effectiveness, not Pokémon GO or the card game. It excludes damage stats, STAB, abilities, special move overrides, weather, transformations, and Generation IX's special Stellar Terastallization rules. Dual-type answers multiply the two chart values; any zero makes the result zero. Mnemonics are imaginative memory cues, not real-world science.

## Restart your journey

“Continue your journey” depends on completed Ground Zero chapters for the selected game era. On **Overview**, choose **Restart journey** below the study-buddy picker:

- **Ground Zero lessons only** clears passed chapter and optional dual sets and returns the journey button to **Start from Ground Zero**, retaining practice answers, mastery, reviews, XP, and training days.
- **All progress in this era** clears all of the above for the selected era. The same choice is available through **My progress → Reset this era**.

Both choices preserve the other game eras and your study buddy/settings. **Undo last reset** restores the most recent saved copy, even after refreshing. Undoing a lessons-only restart preserves practice earned since the restart. Undoing a full era reset replaces any new progress in that era with the pre-reset copy; its confirmation explains this. Export a backup from My progress if you want to retain multiple snapshots. Progress changes sync between open tabs of the same origin. Each tab keeps its own active quiz and selected era; another tab’s generation selection does not end your session.

## Progress model

Progress is stored in this browser's local storage under `type-dojo-v1`. Each chart era has its own lessons, XP, and matchup records. Use a consistent origin (host and port) to keep using the same save. Active quizzes are saved in per-tab session storage and resume after a refresh, including question order, hints, answers, and type-specific practice. Closing a tab may discard its unfinished quiz; completed answers remain in progress. Lesson completion and challenge badges are saved on the final answer, before opening results. If a save fails validation, its exact original contents are archived under `type-dojo-recovery-v1` and can be downloaded from the recovery notice. If the archive cannot be written, the unreadable original is not overwritten. Clearing browser data removes local progress; export a backup first.

New mastery requires three consecutive correct, unaided answers, including a successful recall at least 12 hours after the previous answer once two are correct. Rapid repeats alone do not grant mastery. Misses and hints reset both the streak and recall requirement. Previously earned mastery is preserved when upgrading old saves. Review intervals are 1 minute, 10 minutes, 1 day, 3 days, and then 7 days. New, missed, and overdue cells receive extra weight; sessions sample available result categories and do not repeat a question within a session. The standard ten-question immunity session contains five 0× matchups and five nonzero contrasts, in shuffled order, including resistance, neutral, and super-effective results.

Wrong numerical answers retain the selected multiplier and counts in backups. Feedback explains the specific mistake, such as reversing attack direction, overlooking immunity, or combining two defending types incorrectly. Focus sessions seed the three most recent unresolved mistakes, even when they fall outside the broader priority types, then add relevant contrasting matchups and other practice. Personal review includes attempted dual-type matchups as well as single types. Move-choice mistakes also enter the plan; a correct unaided multiplier answer resolves that retry.

All dual-type history uses a shared canonical key: Grass/Water and Water/Grass share the same record. Existing duplicate records merge during load, import, and undo validation. Attempts, correct counts, hint counts, and mistake history combine; the latest answer supplies the streak and recall state, the earlier due time stays available for review, and XP, lessons, and badges are retained. Exporting after upgrading produces the normalized save. Old version-1 backups remain supported.

Study priorities include both sides of a matchup and count each type once per question. Mistakes and hints on unmastered matchups rank ahead of ordinary refreshers. The plan prioritizes unresolved mistakes and can pair them with familiar examples of the multiplier you chose. Each attack direction and dual-type pairing is tracked separately. Restoring a checkpoint makes the quiz matchups from its completed chapters available in that era.

Challenge history is saved separately in each era's progress bucket. Existing version-1 backups without challenge history remain compatible and receive an empty challenge record. A full era reset clears its badge and scores; restarting lessons only retains them. Undo restores the corresponding saved progress.

Mastery counts every single-type cell, including neutral cells: 225, 289, or 324 depending on the era. Dual-type answers earn XP and count toward overall accuracy, but do not inflate single-type mastery. This is a practical self-study measure, not a guarantee of long-term retention. Correct unaided answers earn 10 XP, hinted correct answers 4, and mistakes 2. Ground Zero completion counts unaided correct answers, while overall accuracy includes correct answers with hints.

## Project structure

```text
index.html          Accessible app shell
server.js           Local static server (Node built-ins only)
src/data.js         Chart rules, generation overrides, mnemonics, lessons
src/curriculum.js   Required Ground Zero sets and optional dual-type sets
src/progress.js     Adaptive sessions, mastery, save validation
src/matchup.js      Shared canonical matchup keys
src/battles.js      Verified move-choice sessions and mistake explanations
src/battle-data.js  Offline battle catalog generated from saved evidence
src/battle-learning.css Move-choice cards, exact retries, and recall labels
src/app.js          UI and interaction flows
src/styles.css      Responsive interface and reduced-motion support
src/pokemon-theme.css Pokémon scenery, sprite layout, and battle styling
src/pokemon.js      Species typings, era-aware examples, and sprite selection
src/move-examples.js Verified species-specific move examples for each chart era
src/move-ui.css     Sprite type pictograms, directional battles, and card hover colors
src/sound.js        Gentle synthesized cues, mute, volume, and playback limits
src/sound-journey.css Sound controls and restart journey styling
src/study-plan.css  Personal study cards, graduation, and Type Hero badge styling
assets/            Local sprite images, source credits, and original scenery
tests/chart.test.js Historical chart fixtures and learning-system checks
tests/pokemon.test.js Sprite availability and complete defender-typing checks
tests/moves.test.js Learnset, game-era, and fixed-damage exception checks
tests/reset.test.js Scoped resets, persistent undo, and preservation of other eras
tests/sound.test.js Quiet playback, mute, visibility, and audio failure handling
tests/study.test.js Mixed immunity drills, graduation, study priorities, badges, and save migration
tests/learning.test.js Canonical migration, delayed recall, and exact mistake contrasts
tests/battles.test.js Species/game learnsets, tied choices, and separate battle scoring
scripts/build-battle-data.js Rebuild battle catalog using bundled evidence (Node, offline)
scripts/expand-battle-evidence.py Refresh the extra public PokéAPI evidence (Python, network required)
assets/data/move-evidence.json Extracted source evidence for offline verification
```

## Sources

- [PokéAPI species and move data](https://github.com/PokeAPI/api-data), with original source URLs retained in the move examples and extracted evidence. The upstream data license is preserved in `assets/data/SOURCE-LICENSE.txt`.
- [Official Pokémon type chart](https://sg.portal-pokemon.com/game/type-chart/)
- [Red/Blue original matchup data, pret/pokered](https://github.com/pret/pokered/blob/master/data/types/type_matchups.asm)
- [Crystal original matchup data, pret/pokecrystal](https://github.com/pret/pokecrystal/blob/master/data/types/type_matchups.asm)
- [Generation change reference](https://bulbapedia.bulbagarden.net/wiki/Type/Type_chart)

Historical tests compare every cell with independent fixtures from the original game tables. Modern tests verify unchanged cells and every Fairy matchup, as well as dual-type stacking, unavailable types, mastery and review scheduling, generation isolation, and backup validation.

## GitHub

This folder is a standalone local Git repository on `main`, ready to connect to a GitHub repository. No remote or online repository is created automatically. After creating an empty repository on your GitHub account:

```sh
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```

This is an unofficial fan learning tool. Pokémon images, names, and associated trademarks belong to their respective owners. Pokémon sprites are sourced from PokéAPI; the pixel-art scenery and interface decorations were created for this project. See [sprite attribution](assets/ATTRIBUTION.md) for details.


### Daily Gym and evolving buddies

The Overview and arena offer a five-question Daily Gym, identical for everyone in the same chart era and UTC date. Four single-type questions cover 0×, ½×, 1× and 2×; one question uses two defending types. The versioned seeded shuffle does not use personal progress. There are no hints. Only the first completed score for each era/date is kept; replays still give normal practice feedback. Copy daily score shares text and the public site URL, without uploading progress. An unfinished quiz keeps its original UTC date through midnight and reloads.

Bulbasaur, Charmander and Squirtle evolve after passing two chapter opening quizzes, then after five opening quizzes plus ten mastered matchups (including delayed recall). These are learning rewards, not game evolution requirements. Evolution rewards are shared by the starter choices within each era, and stay earned even after mistakes or a lessons-only restart. An entire-era reset clears rewards and daily scores; undo restores them. Existing progress qualifies automatically. Pikachu and Eevee remain available as unevolving companions. Evolution art is served locally in animated and still forms.

### Readable learning guides

`guides/` contains complete static HTML lessons for attack direction, immunities, dual types, and generation differences, plus a guide index. They work without JavaScript and have canonical URLs, ordinary links, worked examples and native details-based self-checks. The app shell includes a readable introductory fallback, replaced by the interactive app when it loads. The build emits a project sitemap; `build:ad-root` produces the expanded domain homepage, ads.txt, root robots.txt and root sitemap. Publish those root files to the separate JDAkmon.github.io repository. Browser tests cover no-JavaScript reading, links and mobile widths. These improvements support content discoverability; they do not guarantee AdSense approval.

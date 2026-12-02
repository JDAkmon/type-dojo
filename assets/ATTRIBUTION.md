# Pokémon sprite attribution

Pokémon sprite images are provided by [the PokéAPI sprite repository](https://github.com/PokeAPI/sprites). Animated sprites use the Generation V Black/White style; still sprites come from the default Pokémon collection. The same art style is used across game-rule eras, while species availability and typings follow the selected chart era.

The source repository identifies image contents as copyright The Pokémon Company and distributes its repository under CC0 1.0 Universal. The original source notice is preserved in `pokemon/SOURCE-LICENSE.txt`. Pokémon characters, names, and trademarks remain the property of their respective owners. This is an unofficial fan learning project.

Each downloaded file's original URL is listed in `pokemon/sources.json`. All images are served locally; using the app does not call PokéAPI or another external service.

The pixel-art landscape and interface decorations are original vector artwork created for Type Dojo.

## Move and learnset data

Species-specific move examples and their game-version learning methods come from [PokéAPI's official API data mirror](https://github.com/PokeAPI/api-data). The source endpoint URLs are recorded in `src/move-examples.js` and the generated `src/battle-data.js`; relevant raw learnset and move records are extracted in `data/move-evidence.json` so tests work offline. Move-choice battles use the exact species and a named game, including historical move types. The data repository's BSD license is preserved in `data/SOURCE-LICENSE.txt`.

Defender availability for each named game was checked against PokéAPI's [species learnsets](https://github.com/PokeAPI/pokeapi/blob/a0bad27a1c9d97667a3e7f863f55a6a557b1d6cb/data/v2/csv/pokemon_moves.csv) and [version groups](https://github.com/PokeAPI/pokeapi/blob/a0bad27a1c9d97667a3e7f863f55a6a557b1d6cb/data/v2/csv/version_groups.csv). These checks include the smaller Let's Go and Scarlet/Violet rosters. Lotad’s two types are listed in the [official Pokédex](https://sg.portal-pokemon.com/pokedex/0270/).

## Type emoji

The 18 local emoji illustrations in `type-emoji/` come from [Twemoji v16.0.1](https://github.com/jdecked/twemoji/tree/v16.0.1/assets/svg), by Twitter, Inc. and other contributors. The SVG artwork is distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The images are unchanged and their files are named for the matching types. The license text is included in `type-emoji/LICENSE-GRAPHICS.txt`.

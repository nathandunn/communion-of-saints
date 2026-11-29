# Communion of Saints

A hot-seat card table for a custom, Catholic-themed card set: 192 cards of saints, angels, sacraments and holy places, plus 10 tokens. Two to four seats, each a person or a computer with its own temperament.

Unofficial fan work. It uses the rules of Magic: The Gathering but no Wizards of the Coast names, text, frames or symbols beyond the five basic land names.

## Play

Open `index.html`. It is one self-contained file: no build, no server code.

- People share one device and pass it at the end of each turn.
- The table moves cards, tracks life and resolves combat from power, toughness, counters and common keywords. All other card text is applied by the players.
- Computer players have four sliders: Zeal, Prudence, Ambition and Wrath. They carry out simple effects only.

## Layout

- `index.html` — the game, with card data inlined
- `src/game.src.html` — the page before card data is inlined; `src/cards.json` — the card data
- `cockatrice/communion-of-saints.xml` — the same set as a Cockatrice custom set
- `tools/build.py` — card list and generator for the XML; `tools/test.mjs` — headless play-through (`node tools/test.mjs index.html`)
- `ART-CREDITS.md` — art sources. Art is linked from Wikimedia Commons, not copied. Several licences are still unconfirmed.

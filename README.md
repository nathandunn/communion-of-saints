# Communion of Saints

A hot-seat card table for a custom, Catholic-themed card set: 192 cards of saints, angels, sacraments and holy places, plus 10 tokens. Two to four seats, each a person or a computer with its own temperament.

Unofficial fan work. It uses the rules of Magic: The Gathering but no Wizards of the Coast names, text, frames or symbols beyond the five basic land names.

## Play

Live at https://communion-of-saints.apps.precogsoftwareservices.com

- **On one device:** people share it and pass it at the end of each turn. This works from `index.html` alone, with no server.
- **Online:** each person uses their own device. Sign in with Google or an emailed link, invite people by email or with the game's link, or leave a seat open for whoever opens the link first. Turns can be taken hours apart; a person is emailed when it is their turn or they are attacked, unless they are watching the game or have switched notices off. When everyone is online, the table updates live.
- The table moves cards, tracks life and resolves combat from power, toughness, counters and common keywords. All other card text is applied by the players.
- Computer players have four sliders: Zeal, Prudence, Ambition and Wrath. They carry out simple effects only.

## Layout

- `index.html` — the built page (run `node tools/build.mjs` after changing anything in `src/`)
- `src/page.html` (shell and styles), `src/core.js` (game logic, shared by page and server), `src/ui.js` (screens), `src/cards.json` (card data)
- `server/server.js` — the online server: Node 22, no npm packages. SQLite at `/data/cos.db`, sign-in, hidden hands, Server-Sent Events, email through Amazon SES
- `Dockerfile`, `docker-compose.yml` — deployed by the hub's `deploy.sh`; secrets come from Secrets Manager `apps/communion-of-saints/env` (`SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY`, `GOOGLE_CLIENT_ID`)
- Tests: `node tools/test.mjs index.html` (device game and computer players), `node tools/server-test.mjs` (server end to end)
- `cockatrice/communion-of-saints.xml` — the same set as a Cockatrice custom set
- `tools/build.py` — card list and generator for the XML; `tools/test.mjs` — headless play-through (`node tools/test.mjs index.html`)
- `ART-CREDITS.md` — art sources. Art is linked from Wikimedia Commons, not copied. Several licences are still unconfirmed.

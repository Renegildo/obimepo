# AGENTS.md

Guidance for coding agents working in this repository.

## Project overview

- **What it is:** A small, private Discord bot (for a friends' server) that fetches Brazilian olympiad questions from the `obimepo-cdn` and posts them as images.
- **Current scope:** OBMEP questions (second phase). OBM support is planned (CDN naming/rules are more complex; do not guess them).
- **Planned features:** OBM question selection alongside OBMEP; medal lookup via the public https://medalhas.online/ API.
- **Runtime:** Node.js, ESM (`"type": "module"`). Discord library: `discord.js` v14.
- **Package name:** `obimepo` (see `package.json`).

## Repository layout

```
src/
  app/
    index.js            # Bot entrypoint: loads commands/events, inits DB, logs in, starts HTTP health server in prod
    deployCommands.js   # Registers slash commands (guild in dev, global in prod)
  discord/
    commands/
      debug/ping.js
      misc/help.js
      questions/get.js      # deprecated (prefer /question)
      questions/question.js # fetch a specific OBMEP question
      questions/random.js   # fetch a random OBMEP question
      questions/rate.js     # rate question difficulty (DB-backed)
    events/
      ready.js
      interactionCreate.js
  domain/
    questions/
      questionParser.js     # parses input like "2021n3f2q6" and builds CDN image URL + validation
      questionRandomizer.js # random OBMEP year/level/phase/question
  db/
    index.js            # pg Pool (DATABASE_URL)
    init.js             # runs sql/*.sql on startup
sql/
  01_schema.sql         # ratings table
  02_indexes.sql
```

## Commands / scripts

- `npm start` — run the bot (`node src/app/index.js`).
- `npm run deploy-commands` — register slash commands with Discord (`node src/app/deployCommands.js`).
- `npm test` — run Jest (`NODE_OPTIONS="... --experimental-vm-modules" jest`). Note: the script uses POSIX env syntax; on Windows PowerShell you may need to set `NODE_OPTIONS` differently.

## Environment variables

Copy `.env.example` to `.env` and fill in values. **Never commit `.env` or tokens.**

- `BOT_TOKEN` — Discord bot token.
- `CLIENT_ID` — Discord application/client id (used for command deploy).
- `GUILD_ID` — guild id for dev (guild-scoped) command deploy.
- `DATABASE_URL` — Postgres connection string (used by `pg` pool / ratings).
- `DATABASE_SSL` — set to `true` to enable SSL with `rejectUnauthorized: false` (see `src/db/index.js`).
- `NODE_ENV` — `production` enables global command deploy, production logging mode, and the HTTP health server. Anything else is treated as dev.
- `PORT` — port for the production HTTP health server (default `8080`).

## How the bot works (key details)

- **Command loading:** `src/app/index.js` and `src/app/deployCommands.js` both scan `src/discord/commands/<category>/*.js` and load modules that export `data` and `execute`.
- **Command deploy mode:** production => global commands (`Routes.applicationCommands`); non-production => guild commands (`Routes.applicationGuildCommands`). Run `npm run deploy-commands` after adding/changing command definitions.
- **Question ID format:** `YYYYn<level>f<phase>q<number>` (year first; other parts may appear in any order; hyphens ignored). Example: `2021n3f2q6`.
- **CDN:** images are served from `https://renegildo.github.io/obimepo-cdn/obmep/<id>.png` (OBMEP). OBM path/rules are not implemented yet.
- **OBMEP validation (current):** phase 2 only; years 2005–2025 excluding 2020; levels 1–3; questions 1–6.
- **Database:** Postgres via `pg`. On startup `initDb()` runs all `sql/*.sql` files in lexical order. Current schema stores question difficulty ratings.

## Conventions & cautions

- Keep changes consistent with existing style (ESM imports, `discord.js` SlashCommandBuilder, small domain classes).
- Prefer small, focused modules under `src/domain/` for reusable logic; keep Discord command handlers thin.
- When changing command names/options, re-run `npm run deploy-commands`.
- Do not log or hardcode secrets (`BOT_TOKEN`, DB URLs). `.env` is gitignored but may exist locally.
- Some user-facing PT-BR strings currently have encoding/mojibake issues; fix carefully and preserve meaning.
- There is no git metadata in some downloaded copies; work from a real `git clone` when commit history matters.
- The project currently has minimal automated coverage (`src/test/index.test.js` for `QuestionParser`); update/add tests when changing domain logic.

## Roadmap / expected direction

- Add OBM as a selectable olympiad source for question commands (confirm CDN path and naming/validation rules before implementing).
- Add a medal-lookup command backed by https://medalhas.online/ (public API/export endpoints advertised on the site).
- Keep the bot private-server oriented; favor simple, reliable behavior over broad configurability.

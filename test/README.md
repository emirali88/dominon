# DOMINION — Living World & School Fair Edition

DOMINION is a browser-based real-time kingdom strategy project. It combines a procedural world map, kingdom management, diplomacy, research, growing settlements and a changing world.

## Run locally (Windows PowerShell)

Open PowerShell in this `test` folder:

```powershell
npm install
npm test
npm start
```

Then open http://localhost:3000. Node.js 22.13 or newer is required.

The world and player accounts are stored in `data/dominion.db`. Database migrations run automatically. Existing player and world data are preserved; do not delete the `data` folder unless you intentionally want a fresh world.

## School fair presentation

Once your kingdom is open, press **SUNUM** in the top bar. The six-slide presentation explains the project, live world, kingdom, AI rulers and strategy systems. Use the arrow buttons or ← / → keys. Press Esc to exit. The presentation reads live game statistics from the current session.

## New Living World systems

- Seasons, changing weather and rotating global events alter resource production.
- Daily kingdom quests have progress tracking and claimable rewards.
- Permanent achievements unlock as the kingdom grows.
- Kingdom chronicle records major management actions.
- Settlement overview displays the player's owned territories and building development.
- Four original in-game SVG ruler portraits appear on diplomacy and world screens.
- An optional external RPG avatar gallery link is provided as a reference; its source files are not bundled into this repository.

## Hosting and availability

The server now binds to `0.0.0.0`, respects the host-provided `PORT`, exposes `/health`, sends WebSocket heartbeat pings, removes stale connections, reconnects clients with exponential backoff, and closes gracefully on SIGTERM/SIGINT.

**Important:** code cannot prevent a hosting provider from intentionally sleeping or stopping a free instance. For a public school-fair demo that should remain online, choose a host plan that supports always-on services, WebSockets and persistent storage. Set `DB_FILE` to a file path on that persistent volume. A container restart policy does not override a provider's free-tier sleep policy.

### Docker with persistent database

From this `test` folder, with Docker installed:

```powershell
docker compose up -d --build
```

Open http://localhost:3000. The compose setup stores SQLite data in a named Docker volume and uses `restart: unless-stopped`. Check the container with:

```powershell
docker compose ps
docker compose logs -f
```

### Hosting environment variables

- `PORT`: supplied by many hosting platforms.
- `HOST`: defaults to `0.0.0.0`.
- `DB_FILE`: database file path; point this to persistent storage.
- `WORLD_SEED`: optional seed used only when generating a new world.
- `DOMINION_SEASON_MS`: season duration in milliseconds (default 900000).
- `DOMINION_WEATHER_MS`: weather rotation in milliseconds (default 240000).
- `DOMINION_EVENT_MS`: world event duration in milliseconds (default 720000).

Before the fair, check `https://YOUR-HOST/health` from another device and test a second browser connection.

## Project tests

`npm test` starts an isolated test server with a temporary database and checks registration, ownership, building/recruitment, chat, profile persistence, live climate state, daily quest rewards, achievements, chronicle entries and the health endpoint. GitHub Actions runs syntax checks and the integration suite on pushes.

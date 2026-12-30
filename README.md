# FM Recruit Lab

Finds the players your Football Manager 27 team needs, for any tactic you define.
Formations, roles, weights and scoring constants are all editable data.

Everything runs in your browser: your save data is never uploaded.

## Run it
Needs Node 20+ and [pnpm](https://pnpm.io).
```
pnpm install
pnpm dev        # then open the address it prints, usually http://localhost:5173
```
Import your files, or press **Use sample** to try it with invented players. `pnpm build` writes a static site to
`apps/web/dist`, which any static host can serve. Tactics, roles, settings and players are saved in IndexedDB.

The same analysis from the command line:
```
pnpm cli --squad fixtures/squad.csv --league fixtures/league.csv --shortlist fixtures/shortlist.csv \
  --budget 5M --wages 20K --date 2027-01-10
```
`pnpm cli --help` lists every option. `pnpm check` runs lint, type checks and tests.

## Export from FM27
FM27 has no built-in export, so install one of these free plugins (both use BepInEx):

| | [FM27 Exporter](https://github.com/v1adicke/fm27-exporter) | [FM View Exporter](https://github.com/ElectroHugin/FM-View-Exporter) |
|---|---|---|
| Install | Close the game. Copy the contents of `payload/` from the release zip into the game folder (Steam > Manage > Browse local files). | Run the setup from the Releases page. |
| Export key | F8 | F9 |
| Files go to | `Documents/Sports Interactive/Football Manager 27/exports/` | `Documents\Sports Interactive\FM View Exporter` |

The first launch with BepInEx takes a few minutes.

**Which view:** use a custom view with Unique ID, Position, Age, Club, Division, Transfer Value, Wage, Expires, Rating
and all 47 attributes. In FM27 Exporter, **Ctrl+F8** adds every attribute column to the current custom view, if it already
has at least one. FM27 Exporter saves only the current page of a paginated list.

**For Moneyball mode** (Settings > Rate players on), which ignores attributes and uses match stats only, add `Minutes` and
as many of these as you can: `NP-xG/90`, `Goals per 90 minutes`, `ShT/90`, `Conv %`, `xA/90`, `Ch C/90`, `OP-KP/90`,
`Pr passes/90`, `Pas %`, `Drb/90`, `OP-Crs C/90`, `Poss Won/90`, `Int/90`, `Tck R`, `Pres C/90`, `Hdr %`, `Hdrs W/90`,
`Clr/90`, `Blk/90`, `xGP/90`, `Sv %`, `Cln/90`. On the command line, add `--moneyball`.

Export your squad, a search covering your league, and optionally a shortlist.

## Layout
- `packages/engine`: parsing and scoring, see its [README](packages/engine/README.md) for the formulas
- `packages/data`: attributes, roles, formations and styles as JSON, with zod schemas
- `apps/web`: React app. The engine runs in a Web Worker; `src/storage` implements the engine's `Storage` and `DataSource`
- `apps/cli`: command line
- `fixtures`: invented sample exports, rebuilt with `pnpm fixtures`

## Data sources
Roles come from [FootballGPT's FM27 list](https://footballgpt.co/fm/fm27/roles), a community source marked `unverified`.
Not affiliated with Sports Interactive or SEGA.

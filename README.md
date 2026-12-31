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
`pnpm e2e` tests the built app in a browser; run `pnpm exec playwright install chromium` once first. GitHub runs both on every push.

## Export from FM27
FM27 has no built-in export, so install one of these free plugins (both use BepInEx):

| | [FM27 Exporter](https://github.com/v1adicke/fm27-exporter) | [FM View Exporter](https://github.com/ElectroHugin/FM-View-Exporter) |
|---|---|---|
| Install | Close the game. Copy the contents of `payload/` from the release zip into the game folder (Steam > Manage > Browse local files). | Run the setup from the Releases page. |
| Export key | F8 | F9 |
| Files go to | `Documents/Sports Interactive/Football Manager 27/exports/` | `Documents\Sports Interactive\FM View Exporter` |

The first launch with BepInEx takes a few minutes.

### Build the view
FM27 keeps separate views for the squad, Player Database and shortlist screens, so do this once on each.

1. Download the ready-made view for that screen from
   [FM View Exporter](https://github.com/ElectroHugin/FM-View-Exporter/tree/HEAD/views/fm27). It works whichever plugin you export with.
2. In FM27, open the screen, open the table's view menu and choose *Import View...*.
   **That is enough for Scouted mode**: it has all 47 attributes, Unique ID, Position, Age, Club, Transfer Value and Wage.
3. On each screen, add *Contract > General > Contract Expiry Date*, used to spot contracts ending soon, yours and your targets'.
   The shortlist view already has *Transfer > Player's Interest*, which the *Interested in joining* filter uses.
4. For Moneyball mode, right-click a column header, choose *Insert Column* and add these 23:

| Menu | Columns |
|---|---|
| Stats (General) > General | Minutes<br>Non Penalty Expected Goals per 90<br>Goals per 90 minutes<br>Expected Assists per 90 minutes<br>Clean Sheets per 90 minutes |
| Stats > Shots | Shots On Target per 90 minutes<br>Conversion Rate (%) |
| Stats > Passes | Chances Created per 90 Minutes<br>Open Play Key Passes per 90 Minutes<br>Progressive Passes per 90 minutes<br>Pass Completion Ratio |
| Stats > Movement | Dribbles Made per 90 minutes |
| Stats > Crosses | Open Play Crosses completed per 90 minutes |
| Stats > Tackles and Interceptions | Possession Won per 90 minutes<br>Interceptions per 90 minutes<br>Tackle completion ratio<br>Pressures completed per 90 minutes<br>Clearances per 90 minutes<br>Blocks per 90 minutes |
| Stats > Aerial Challenges | Headers Won Ratio<br>Headers Won per 90 minutes |
| Stats > Saves | Expected Goals Prevented per 90 Minutes<br>Save Ratio |

On the Player Database, *Stats (General) > General* is called *Stats > General*.
Save the view so you only do this once. *Export Current View...* turns it into a file you can back up or share.

Only Player and Position are essential in every file, plus attributes for Scouted mode or Minutes and stats for Moneyball.
In FM27 Exporter, **Ctrl+F8** adds every attribute to a custom view that already has at least one. It exports only the
current page of a paginated list.

Export your squad, a search covering your league, and a shortlist. Recommendations come from the shortlist. The league file sets the
level to reach, and its players are recommended only if you tick *Include league players* (`--include-league` on the command line).

## Layout
- `packages/engine`: parsing and scoring, see its [README](packages/engine/README.md) for the formulas
- `packages/data`: attributes, roles, formations and styles as JSON, with zod schemas
- `apps/web`: React app. The engine runs in a Web Worker; `src/storage` implements the engine's `Storage` and `DataSource`
- `apps/cli`: command line
- `fixtures`: invented sample exports, rebuilt with `pnpm fixtures`

## Data sources
Roles come from [FootballGPT's FM27 list](https://footballgpt.co/fm/fm27/roles), a community source marked `unverified`.
Not affiliated with Sports Interactive or SEGA.

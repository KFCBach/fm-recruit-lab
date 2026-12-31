# @fmrl/engine

Pure TypeScript: no DOM, no Node APIs, no I/O, no dependencies. `tsconfig.json` loads neither DOM nor Node
types, so using one fails the type check. Attributes, roles, tactics and styles are passed in as data.

`parseExport(text, { attributes })` turns an export into players plus a report.
`analyse(input)` runs everything below. Every constant named here lives in `DEFAULT_CONFIG` (`src/config.ts`).

All fits, gaps and penalties use the same unit: **fit points, 0-100**.

## Formulas

**Attribute.** `n(x) = (x - 1) / 19 * 100`. A range such as 9-11 has low, middle and high values.
An unscouted attribute is 1-20, so its middle is 10.5.

**Role fit.** `sum(weight * n(x)) / sum(weight)`, computed with low, middle and high values.
Key attributes weigh 3 and useful ones 1 in the seeded roles.

**Slot fit.** `w * IP + (1 - w) * OOP - penalty`, not below 0, where `w` is the slot's `ipWeight`.
The position penalty is mixed the same way, because the two formations can use different positions:
`w * penalty(ipSlot) + (1 - w) * penalty(oopSlot)`. It is natural 0, related 6, unrelated 30, keeper/outfield 100,
using the player's best position.

**Style preset.** Multiplies weights that a role already has and shifts `w`, clamped to 0-1.

**Target (baseline).** The 40th, 60th or 80th percentile (survive, mid-table, title) of slot fit in the league file.
- Pool: players natural at the slot's IP or OOP position, with at least half the weight scouted,
  not free agents, limited to each club's best 2 (`poolPerClub`). That approximates starters. `null` uses everyone.
- With fewer than 12 players in the pool: average fit of your own natural players plus `fallbackMargin`.

**Best XI.** Hungarian algorithm on a slots x players matrix of middle slot fits, maximising the sum.
Backups are the best non-starters for each slot, so one player may cover several slots.
Options are the best 3 others whose position penalty is no more than `related`, and may start in another slot.
The fringe list is the next best 5, weaker or out of position. Neither list affects any score.
A slot whose best remaining player has a fit of 0, such as an outfielder in goal, is shown as empty.

**Need.** `max(0, target - starter) + 0.3 * max(0, target - backup) + age + contract`
- age: 3 points from 31, plus 1 per further year
- contract: 4 points if the starter's deal ends within 12 months of the in-game date

**Ideal profile.** Takes the 6 heaviest attributes of the slot. All others are set to the pool's median.
The six start at their own medians and move up or down by the same amount until the slot fit equals the target.
Values are rounded down, then raised one at a time until the target is met again.

**Candidates.** The shortlist, plus the league file when `includeLeague` is on. The league average shown beside them is the plain mean
of the players behind the target.

**Candidate score.** `gain - uncertainty - cost`
- `gain` is ΔXI, the change in total XI fit with the player in this slot and everyone else re-optimised.
  Fixing the player in slot `s` leaves the other ten slots to the squad, so
  `ΔXI = fit(player, s) + best(XI without s) - best(XI)`. `best(XI without s)` is the same for every candidate and
  is computed once per slot. The largest ΔXI over all slots, or 0, equals a full re-run (see `optimise.test.ts`).
- Players who would not start but beat the current backup go in a separate depth list, with
  `gain = 0.3 * (fit - backup fit)`.
- `uncertainty = 0.15 * (high fit - low fit)`
- `cost`, for transfer value and weekly wage each: `3 * min(1, price / budget) + 20 * max(0, price / budget - 1)`,
  using the middle of a price range. Not for Sale adds 5, an unknown price adds 2. The total is capped at 30.
  Free agents have no fee, and a missing wage costs them nothing.
- *Interested in joining* keeps only players FM lists as interested. Blank counts as not interested, and the score ignores it.
- *Doubtful about joining* keeps Doubtful, Extremely Doubtful and Dubious. With both joining filters on, either is enough.
- `contractEnding` is set when the deal ends within `contractMonths` of the in-game date. It does not change the score.
- `scoutFurther` is set when the fit range is wider than 15 or under 75% of the weight is scouted.

## Moneyball mode
`analyseMoneyball` uses match stats only. Attributes, roles and styles are ignored; positions still count.
- Each stat becomes a percentile within its position group, on the 1-20 scale, and then goes through the formulas above.
  The pool is league players in that group, or everyone imported when there are fewer than `minPool`.
- `doubt = priorMinutes / (minutes + priorMinutes)`. A stat moves towards the pool's median by that share, and its
  percentile gets a range of `maxDoubt * doubt` points either way. That range drives the uncertainty penalty and flag.
- Players under `minMinutes` are left out, squad members included, and the report says how many.
- Ideal profiles are converted back to real stat values.
- Which stats count where is in `packages/data/json/stats.json`: key 3, useful 1. These weights are a judgement, not measured.
- League strength is not adjusted for, so stats from a weaker league look better than they are.

## Combined mode
`analyseCombined` mixes both: `fit = (1 - statWeight) * attribute fit + statWeight * stat fit`, 60% and 40% by default, before the
position penalty. Roles and style set the attribute weights, positions set the stat weights.
- Players under `minMinutes` stay in and are rated on attributes alone, so free agents can be compared too.
- Percentiles spread far wider than attribute fits. To keep 40% meaning 40%, a stat better than 80% of the pool is worth the
  attribute fit that is better than 80% of the pool. Few minutes add doubt as in Moneyball mode.

## Limits
- Amounts in different currencies are not converted. `analyse` warns when files mix them.
- A player is a free agent if the club cell says so ("Free Agent", "No Club"...) or is blank with no wage shown.
  How FM27 itself writes this is not confirmed yet. Without a Club column nobody is treated as one.
- Age does not affect candidate scores, so filter by age when you want resale value.
- FM shows prices as estimates, so treat the cost penalty as a guide.

## Adding a backend
`src/ports.ts` defines `Storage` and `DataSource`. Apps implement them; the engine never calls them.

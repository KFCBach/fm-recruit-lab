import { midpoint, NO_FILTER, UNKNOWN_ATTRIBUTE, type Candidate, type RatedPlayer, type SlotReport, type TrackedPlayer } from '@fmrl/engine';
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../state';
import { slotLabels } from '../tactics';
import { toggleTracked } from '../tracked';
import { RangeBar, RangeLegend, Tile } from '../ui/charts';
import { Button, Check, CopyButton, Notes, NumberField, PageTitle } from '../ui/controls';
import { attributeName, attributesOnly, attributeText, clubText, dateText, feeText, fit, FLAG_TEXT, LEVEL_TEXT, signed, statId, wageText, withCurrency } from '../ui/format';
import { NeedsData } from '../ui/NeedsData';

const slotFromHash = (): string | null => window.location.hash.split('/')[1] ?? null;

function Filters(): ReactNode {
  const { filter, setFilter, settings, currency } = useApp();
  const active = JSON.stringify(filter) !== JSON.stringify(NO_FILTER);
  return (
    <details className="panel mb-4" open={active || undefined}>
      <summary className="cursor-pointer py-2.5 font-medium">Filters{active ? ' (on)' : ''}</summary>
      <div className="mt-2 grid grid-cols-2 items-start gap-3 lg:grid-cols-4">
        <NumberField label="Oldest age" value={filter.maxAge} placeholder="Any" onChange={(maxAge) => setFilter({ ...filter, maxAge })} />
        <NumberField label={withCurrency('Highest fee', currency)} value={filter.maxFee} placeholder="Any" step={100000} onChange={(maxFee) => setFilter({ ...filter, maxFee })} />
        <NumberField label={withCurrency('Highest weekly wage', currency)} value={filter.maxWeeklyWage} placeholder="Any" step={500} onChange={(maxWeeklyWage) => setFilter({ ...filter, maxWeeklyWage })} />
        <NumberField label="Widest fit range" hint="Lower means more certain" value={filter.maxFitRange} placeholder="Any" max={100} onChange={(maxFitRange) => setFilter({ ...filter, maxFitRange })} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Check label="Include league players" checked={filter.includeLeague} onChange={(includeLeague) => setFilter({ ...filter, includeLeague })} />
        <Check label="Free agents" checked={filter.freeAgentsOnly} onChange={(freeAgentsOnly) => setFilter({ ...filter, freeAgentsOnly })} />
        <Check label="Contract ending" checked={filter.contractEndingOnly} onChange={(contractEndingOnly) => setFilter({ ...filter, contractEndingOnly })} />
        <Check label="Interested in joining" checked={filter.interestedOnly} onChange={(interestedOnly) => setFilter({ ...filter, interestedOnly })} />
        <Check label="Doubtful about joining" checked={filter.doubtfulOnly} onChange={(doubtfulOnly) => setFilter({ ...filter, doubtfulOnly })} />
        <Button disabled={!active} onClick={() => setFilter(NO_FILTER)}>Clear filters</Button>
      </div>
      <p className="mt-2 text-xs text-muted">League players set the level to reach, and are recommended only when you include them. Players whose age or price is unknown stay in the list. Contract ending means within {settings.config.need.contractMonths} months{settings.gameDate ? '' : ', and needs your in-game date in Settings'}. It also needs the Expires column in your export. Tick both joining boxes to see interested and doubtful players together. They hide players who said no or whose interest is blank, and need the Player&apos;s Interest column, which FM27 has on shortlists.</p>
    </details>
  );
}

function Comparison({ report, candidate, starter }: { report: SlotReport; candidate: Candidate; starter: RatedPlayer | null }): ReactNode {
  const { slot } = report;
  const moneyball = useApp().settings.mode === 'moneyball';
  const value = (p: RatedPlayer | Candidate | null, id: string) => p?.player.attributes[id] ?? UNKNOWN_ATTRIBUTE;
  const { average } = report;
  const totals: [string, number, number | undefined, number][] = [
    ['Fit', candidate.fit.mid, starter?.fit.mid, average.fit],
    ...(moneyball ? [] : [
      [`In possession: ${slot.ipRole.name}`, candidate.fit.ip, starter?.fit.ip, average.ip],
      [`Out of possession: ${slot.oopRole.name}`, candidate.fit.oop, starter?.fit.oop, average.oop],
    ] satisfies typeof totals),
  ];
  const change = (n: number): ReactNode => (
    <td className={`text-right font-semibold ${n > 0 ? LEVEL_TEXT.good : n < 0 ? LEVEL_TEXT.bad : 'text-muted'}`}>{n > 0 ? '+' : ''}{Number(n.toFixed(2))}</td>
  );
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="data-table">
        <thead><tr><th className="!whitespace-normal">Most important first</th><th className="!text-right !whitespace-normal">{candidate.player.name}</th><th className="!text-right !whitespace-normal">{starter?.player.name ?? 'Nobody'}</th><th className="!text-right">Change</th><th className="!text-right !whitespace-normal">{report.baselineSource === 'league' ? 'League' : 'Squad'} average</th></tr></thead>
        <tbody>
          {totals.map(([label, a, b, mean]) => (
            <tr key={label}><td className="font-medium !whitespace-normal">{label}</td><td className="text-right">{fit(a)}</td><td className="text-right">{b === undefined ? '-' : fit(b)}</td>{change(a - (b ?? 0))}<td className="text-right">{fit(mean)}</td></tr>
          ))}
          {slot.combined.map(([id]) => {
            const mean = average.values[id];
            const averageCell = <td className="text-right">{mean == null ? '?' : Number(mean.toFixed(statId(id) ? 2 : 1))}</td>;
            const stat = statId(id);
            if (stat) {
              const [x, y] = [candidate.player.stats?.[stat], starter?.player.stats?.[stat]];
              return (
                <tr key={id}><td>{attributeName(stat)}</td><td className="text-right">{x ?? '?'}</td><td className="text-right">{y ?? '?'}</td>
                  {x !== undefined && y !== undefined ? change(x - y) : <td className="text-right text-muted">?</td>}{averageCell}</tr>
              );
            }
            const [a, b] = [value(candidate, id), value(starter, id)];
            return (
              <tr key={id}><td>{attributeName(id)}</td><td className="text-right">{attributeText(a)}</td><td className="text-right">{attributeText(b)}</td>
                {a.known && b.known ? change(midpoint(a) - midpoint(b)) : <td className="text-right text-muted">?</td>}{averageCell}</tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const Stat = ({ label, children }: { label: string; children: ReactNode }): ReactNode => (
  <div><dt className="text-xs text-muted">{label}</dt><dd className="font-medium">{children}</dd></div>
);

const LISTS: readonly { id: TrackedPlayer['list']; title: string; name: string }[] = [
  { id: 'scouting', title: 'To scout', name: 'scouting' }, { id: 'trial', title: 'To trial', name: 'trial' },
];

function TrackButtons({ player }: { player: Candidate['player'] }): ReactNode {
  const { settings: { tracked }, updateSettings } = useApp();
  const now = tracked.find((t) => t.uid === player.uid)?.list;
  return LISTS.map(({ id, name }) => (
    <Button key={id} variant={now === id ? 'primary' : 'plain'} onClick={() => updateSettings({ tracked: toggleTracked(tracked, player, id) })}>
      {now === id ? `Remove from ${name}` : `Add to ${name}`}
    </Button>
  ));
}

function TrackedLists(): ReactNode {
  const { settings: { tracked }, updateSettings } = useApp();
  if (tracked.length === 0) return null;
  return (
    <details className="panel mb-4">
      <summary className="cursor-pointer py-2.5 font-medium">My lists ({tracked.length})</summary>
      <p className="mb-3 text-sm text-muted">Reminders kept in this app. Copy a name and paste it into the search in Football Manager to scout or trial the player.</p>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {LISTS.map(({ id, title }) => {
          const players = tracked.filter((t) => t.list === id);
          return (
            <section key={id} aria-label={title}>
              <h2 className="mb-2 text-lg">{title} <span className="font-normal text-muted">{players.length}</span></h2>
              <ul className="divide-y divide-line">
                {players.map((t) => (
                  <li key={t.uid} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <p><span className="font-medium">{t.name}</span><span className="block text-sm text-muted">{t.detail}</span></p>
                    <span className="flex gap-2">
                      <CopyButton text={t.name} label="Copy name" />
                      <Button aria-label={`Remove ${t.name}`} onClick={() => updateSettings({ tracked: tracked.filter((x) => x.uid !== t.uid) })}>Remove</Button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </details>
  );
}

function CandidateCard({ report, candidate, rank }: { report: SlotReport; candidate: Candidate; rank: number }): ReactNode {
  const [open, setOpen] = useState(false);
  const { player, fit: f, flags } = candidate;
  const starts = candidate.deltaXI > 0;
  const { mode } = useApp().settings;
  const moneyball = mode === 'moneyball';
  const notes = flags.flatMap((flag) => (flag === 'freeAgent' || flag === 'contractEnding' ? [] : [moneyball && flag === 'scoutFurther' ? 'Few minutes or missing stats' : FLAG_TEXT[flag]]));
  return (
    <li className="panel">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg"><span className="text-muted">{rank}.</span> {player.name}</h3>
          <p className="text-sm text-muted">{player.age ?? 'Age ?'}, {player.positionsRaw || 'position ?'}, {clubText(player)}</p>
          {player.interest && <p className="text-sm text-muted">Interest in joining: {player.interest}</p>}
          {attributesOnly(player, mode) && <p className="text-sm text-muted">No match stats, rated on attributes only</p>}
          {flags.includes('contractEnding') && <p className="text-sm font-medium text-good">Contract ends {dateText(player.contractExpiry!)}</p>}
        </div>
        <p className="text-right text-xs text-muted">Score<strong className="block text-2xl text-ink">{fit(candidate.score)}</strong></p>
      </div>
      <div className="mt-3"><RangeBar {...f} starter={report.depth.starter?.fit.mid} target={report.need.target} /></div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <Stat label="Fit (range)">{fit(f.mid)} <span className="font-normal text-muted">({fit(f.low)}-{fit(f.high)})</span></Stat>
        <Stat label={starts ? 'XI change' : 'Better than cover by'}>{signed(starts ? candidate.deltaXI : candidate.depthGain)}</Stat>
        <Stat label="Value">{feeText(player)}</Stat>
        <Stat label="Wage">{wageText(player)}</Stat>
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <CopyButton text={player.name} label="Copy name" />
        <TrackButtons player={player} />
        <Button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide comparison' : 'Compare with starter'}</Button>
        {notes.length > 0 && <p className="text-sm font-medium text-warn">{notes.join(', ')}</p>}
      </div>
      {open && <Comparison report={report} candidate={candidate} starter={report.depth.starter} />}
    </li>
  );
}

function CandidateList({ title, empty, items, report }: { title: string; empty: string; items: Candidate[]; report: SlotReport }): ReactNode {
  return (
    <section aria-label={title}>
      <h2 className="mb-3 text-xl">{title} <span className="font-normal text-muted">{items.length}</span></h2>
      {items.length === 0 ? <p className="text-muted">{empty}</p>
        : <ol className="space-y-3">{items.map((c, i) => <CandidateCard key={`${report.slot.id}/${c.player.uid}`} report={report} candidate={c} rank={i + 1} />)}</ol>}
    </section>
  );
}

export function RecruitScreen(): ReactNode {
  const { analysis, tactic, datasets, settings, filter } = useApp();
  const [chosen, setChosen] = useState(slotFromHash);
  useEffect(() => {
    const update = (): void => setChosen(slotFromHash());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  if (!analysis) return <><PageTitle title="Recruitment" /><NeedsData /></>;
  const labels = slotLabels(tactic);
  const report = analysis.slots.find((s) => s.slot.id === chosen) ?? analysis.slots.find((s) => s.slot.id === analysis.needRanking[0])!;
  const starter = report.depth.starter;
  const current = starter?.fit.mid ?? 0;
  const noBudget = settings.budget.transfer === null && settings.budget.weeklyWage === null;
  return (
    <>
      <PageTitle title="Recruitment">Slots run from greatest need to least. Scores reward improving the XI, minus doubt and cost.</PageTitle>
      <Notes items={[
        ...(!datasets.shortlist && !(datasets.league && filter.includeLeague) ? ['Import a shortlist to get recommendations. To choose from your league file too, tick "Include league players" under Filters.'] : []),
        ...(noBudget ? ['No budget is set, so price does not affect scores. You can add one in Settings.'] : []),
      ]} />
      <nav aria-label="Slots" className="mb-4 flex gap-2 overflow-x-auto pb-2 lg:flex-wrap">
        {analysis.needRanking.map((id) => (
          <a key={id} href={`#recruit/${id}`} aria-current={id === report.slot.id ? 'true' : undefined}
            className="flex min-h-11 shrink-0 items-center rounded-lg border border-line bg-panel px-4 text-sm font-medium transition-colors not-aria-[current=true]:hover:bg-sunken aria-[current=true]:border-accent aria-[current=true]:bg-accent aria-[current=true]:text-on-accent">{labels[id]}</a>
        ))}
      </nav>
      <p className="mb-4 text-sm">
        <strong>{labels[report.slot.id]}</strong>: {settings.mode === 'moneyball' ? 'rated on match stats, not on roles.' : `${report.slot.ipRole.name} in possession, ${report.slot.oopRole.name} out of possession.`}
      </p>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Tile label="Starter fit" value={fit(current)}>{starter?.player.name ?? 'Nobody starts here'}</Tile>
        <Tile label="Target fit" value={fit(report.need.target)}>{report.baselineSource === 'league' ? 'From your league file' : 'From your own squad'}</Tile>
        <Tile label="Gap to target" value={signed(current - report.need.target)}>{current >= report.need.target ? 'Already on target' : 'Below target'}</Tile>
        <Tile label="Need score" value={fit(report.need.total)}>Rank {analysis.needRanking.indexOf(report.slot.id) + 1} of {analysis.slots.length}</Tile>
      </div>
      <TrackedLists />
      <Filters />
      <RangeLegend />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <CandidateList title="Would start" report={report} items={report.candidates.starters} empty="Nobody in your files would improve the XI here with these filters." />
        <CandidateList title="Better cover" report={report} items={report.candidates.depth} empty="Nobody else would improve on your current backup." />
      </div>
    </>
  );
}

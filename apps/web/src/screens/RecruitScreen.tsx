import { midpoint, NO_FILTER, UNKNOWN_ATTRIBUTE, type Candidate, type RatedPlayer, type SlotReport } from '@fmrl/engine';
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../state';
import { slotLabels } from '../tactics';
import { Button, Check, Notes, NumberField, PageTitle } from '../ui/controls';
import { attributeName, attributeText, clubText, dateText, feeText, fit, FLAG_TEXT, LEVEL_TEXT, signed, statId, wageText } from '../ui/format';
import { NeedsData } from '../ui/NeedsData';

const slotFromHash = (): string | null => window.location.hash.split('/')[1] ?? null;

function Filters(): ReactNode {
  const { filter, setFilter, settings } = useApp();
  const active = JSON.stringify(filter) !== JSON.stringify(NO_FILTER);
  return (
    <details className="panel mb-4" open={active || undefined}>
      <summary className="min-h-10 cursor-pointer py-2 font-medium">Filters{active ? ' (on)' : ''}</summary>
      <div className="mt-2 grid grid-cols-2 items-start gap-3 lg:grid-cols-4">
        <NumberField label="Oldest age" value={filter.maxAge} placeholder="Any" onChange={(maxAge) => setFilter({ ...filter, maxAge })} />
        <NumberField label={`Highest fee (${settings.currency})`} value={filter.maxFee} placeholder="Any" step={100000} onChange={(maxFee) => setFilter({ ...filter, maxFee })} />
        <NumberField label={`Highest weekly wage (${settings.currency})`} value={filter.maxWeeklyWage} placeholder="Any" step={500} onChange={(maxWeeklyWage) => setFilter({ ...filter, maxWeeklyWage })} />
        <NumberField label="Widest fit range" hint="Lower means more certain" value={filter.maxFitRange} placeholder="Any" max={100} onChange={(maxFitRange) => setFilter({ ...filter, maxFitRange })} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        <Check label="Free agents" checked={filter.freeAgentsOnly} onChange={(freeAgentsOnly) => setFilter({ ...filter, freeAgentsOnly })} />
        <Check label="Contract ending" checked={filter.contractEndingOnly} onChange={(contractEndingOnly) => setFilter({ ...filter, contractEndingOnly })} />
        <Check label="Interested in joining" checked={filter.interestedOnly} onChange={(interestedOnly) => setFilter({ ...filter, interestedOnly })} />
        <Button disabled={!active} onClick={() => setFilter(NO_FILTER)}>Clear filters</Button>
      </div>
      <p className="mt-2 text-xs text-muted">Players whose age or price is unknown stay in the list. Contract ending means within {settings.config.need.contractMonths} months{settings.gameDate ? '' : ', and needs your in-game date in Settings'}. It also needs the Expires column in your export. Interested in joining hides players whose interest is blank, and needs the Player&apos;s Interest column, which FM27 has on shortlists.</p>
    </details>
  );
}

function Comparison({ report, candidate, starter }: { report: SlotReport; candidate: Candidate; starter: RatedPlayer | null }): ReactNode {
  const { slot } = report;
  const moneyball = useApp().settings.mode === 'moneyball';
  const value = (p: RatedPlayer | Candidate | null, id: string) => p?.player.attributes[id] ?? UNKNOWN_ATTRIBUTE;
  const totals: [string, number, number | undefined][] = [
    ['Fit', candidate.fit.mid, starter?.fit.mid],
    ...(moneyball ? [] : [
      [`In possession: ${slot.ipRole.name}`, candidate.fit.ip, starter?.fit.ip],
      [`Out of possession: ${slot.oopRole.name}`, candidate.fit.oop, starter?.fit.oop],
    ] satisfies [string, number, number | undefined][]),
  ];
  const change = (n: number): ReactNode => (
    <td className={`text-right font-semibold ${n > 0 ? LEVEL_TEXT.good : n < 0 ? LEVEL_TEXT.bad : 'text-muted'}`}>{n > 0 ? '+' : ''}{Number(n.toFixed(2))}</td>
  );
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="data-table">
        <thead><tr><th>Most important first</th><th className="!text-right">{candidate.player.name}</th><th className="!text-right">{starter?.player.name ?? 'Nobody'}</th><th className="!text-right">Change</th></tr></thead>
        <tbody>
          {totals.map(([label, a, b]) => (
            <tr key={label}><td className="font-medium !whitespace-normal">{label}</td><td className="text-right">{fit(a)}</td><td className="text-right">{b === undefined ? '-' : fit(b)}</td>{change(a - (b ?? 0))}</tr>
          ))}
          {slot.combined.map(([id]) => {
            const stat = statId(id);
            if (stat) {
              const [x, y] = [candidate.player.stats?.[stat], starter?.player.stats?.[stat]];
              return (
                <tr key={id}><td>{attributeName(stat)}</td><td className="text-right">{x ?? '?'}</td><td className="text-right">{y ?? '?'}</td>
                  {x !== undefined && y !== undefined ? change(x - y) : <td className="text-right text-muted">?</td>}</tr>
              );
            }
            const [a, b] = [value(candidate, id), value(starter, id)];
            return (
              <tr key={id}><td>{attributeName(id)}</td><td className="text-right">{attributeText(a)}</td><td className="text-right">{attributeText(b)}</td>
                {a.known && b.known ? change(midpoint(a) - midpoint(b)) : <td className="text-right text-muted">?</td>}</tr>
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

function CandidateCard({ report, candidate, rank }: { report: SlotReport; candidate: Candidate; rank: number }): ReactNode {
  const [open, setOpen] = useState(false);
  const { player, fit: f, flags } = candidate;
  const starts = candidate.deltaXI > 0;
  const moneyball = useApp().settings.mode === 'moneyball';
  const notes = flags.flatMap((flag) => (flag === 'freeAgent' || flag === 'contractEnding' ? [] : [moneyball && flag === 'scoutFurther' ? 'Few minutes or missing stats' : FLAG_TEXT[flag]]));
  return (
    <li className="panel">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xl"><span className="text-muted">{rank}.</span> {player.name}</h3>
          <p className="text-sm text-muted">{player.age ?? 'Age ?'}, {player.positionsRaw || 'position ?'}, {clubText(player)}</p>
          {player.interest && <p className="text-sm text-muted">Interest in joining: {player.interest}</p>}
          {flags.includes('contractEnding') && <p className="text-sm font-medium text-good">Contract ends {dateText(player.contractExpiry!)}</p>}
        </div>
        <p className="text-right text-xs text-muted">Score<strong className="block text-xl text-ink">{fit(candidate.score)}</strong></p>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        <Stat label="Fit (range)">{fit(f.mid)} <span className="font-normal text-muted">({fit(f.low)}-{fit(f.high)})</span></Stat>
        <Stat label={starts ? 'XI change' : 'Better than cover by'}>{signed(starts ? candidate.deltaXI : candidate.depthGain)}</Stat>
        <Stat label="Value">{feeText(player)}</Stat>
        <Stat label="Wage">{wageText(player)}</Stat>
      </dl>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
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
      <h2 className="mb-3 text-2xl">{title}</h2>
      {items.length === 0 ? <p className="text-muted">{empty}</p>
        : <ol className="space-y-3">{items.map((c, i) => <CandidateCard key={`${report.slot.id}/${c.player.uid}`} report={report} candidate={c} rank={i + 1} />)}</ol>}
    </section>
  );
}

export function RecruitScreen(): ReactNode {
  const { analysis, tactic, datasets, settings } = useApp();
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
  const noBudget = settings.budget.transfer === null && settings.budget.weeklyWage === null;
  return (
    <>
      <PageTitle title="Recruitment">Slots run from greatest need to least. Scores reward improving the XI, minus doubt and cost.</PageTitle>
      <Notes items={[
        ...(!datasets.league && !datasets.shortlist ? ['Import a league or shortlist file to get candidates.'] : []),
        ...(noBudget ? ['No budget is set, so price does not affect scores. You can add one in Settings.'] : []),
      ]} />
      <nav aria-label="Slots" className="mb-4 flex gap-2 overflow-x-auto pb-2">
        {analysis.needRanking.map((id) => (
          <a key={id} href={`#recruit/${id}`} aria-current={id === report.slot.id ? 'true' : undefined}
            className="flex min-h-11 shrink-0 items-center rounded-md border border-line bg-panel px-3 text-sm font-medium aria-[current=true]:border-accent aria-[current=true]:bg-accent aria-[current=true]:text-on-accent">{labels[id]}</a>
        ))}
      </nav>
      <p className="mb-4 text-sm">
        <strong>{labels[report.slot.id]}</strong>: {settings.mode === 'moneyball' ? 'rated on match stats, not on roles.' : `${report.slot.ipRole.name} in possession, ${report.slot.oopRole.name} out of possession.`}{' '}
        {starter ? `${starter.player.name} starts now with a fit of ${fit(starter.fit.mid)}` : 'Nobody starts here now'}. The target is {fit(report.need.target)}.
      </p>
      <Filters />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <CandidateList title="Would start" report={report} items={report.candidates.starters} empty="Nobody in your files would improve the XI here with these filters." />
        <CandidateList title="Better cover" report={report} items={report.candidates.depth} empty="Nobody else would improve on your current backup." />
      </div>
    </>
  );
}

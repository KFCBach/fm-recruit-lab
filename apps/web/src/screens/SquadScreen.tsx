import { ATTRIBUTES, STATS } from '@fmrl/data';
import { midpoint, profileText, type Analysis, type Phase, type RatedPlayer, type SlotReport } from '@fmrl/engine';
import { useState, type ReactNode } from 'react';
import { useApp } from '../state';
import { slotLabels } from '../tactics';
import { FitBar, SplitBar, Tile, type Part } from '../ui/charts';
import { CopyButton, Notes, PageTitle } from '../ui/controls';
import { attributeName, attributesOnly, fit, gapLevel, LEVEL_TEXT, signed, statId } from '../ui/format';
import { NeedsData } from '../ui/NeedsData';
import { PhaseToggle, Pitch } from '../ui/Pitch';

const surname = (name: string): string => name.split(' ').slice(-1)[0] ?? name;

function needParts({ need, depth }: SlotReport): Part[] {
  const starter = depth.starter?.player;
  return [
    { value: need.starterGap, label: starter ? 'Starter below target' : 'No starter', fill: 'bg-part-1' },
    { value: need.backupGap, label: 'Thin cover', fill: 'bg-part-2' },
    { value: need.ageRisk, label: `Starter is ${starter?.age}`, fill: 'bg-part-3' },
    { value: need.contractRisk, label: 'Contract ending', fill: 'bg-part-4' },
  ].filter((p) => p.value >= 0.05);
}

function NeedRow({ report, label, rank, max }: { report: SlotReport; label: string; rank: number; max: number }): ReactNode {
  const { need, profile, slot } = report;
  const parts = needParts(report);
  return (
    <li className="px-4 py-3 sm:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base"><span className="text-muted">{rank}.</span> {label}</h3>
        <p className="text-sm text-muted">Need <strong className="text-lg text-ink">{fit(need.total)}</strong></p>
      </div>
      {parts.length > 0 ? <SplitBar parts={parts} max={max} /> : <p className="mt-1 text-sm text-muted">Covered at this level</p>}
      <details className="mt-1" open={rank === 1}>
        <summary className="cursor-pointer py-3 text-sm font-medium text-accent">What to search for</summary>
        <ul className="mb-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {profile.lines.map((l) => (
            <li key={l.attribute} className="flex justify-between border-b border-line py-1"><span>{attributeName(l.attribute)}</span><strong>{l.min}+</strong></li>
          ))}
        </ul>
        {!profile.reachable && <p className="mb-2 text-sm text-warn">Even the best values here would miss the target. Try a lower ambition.</p>}
        <div className="flex flex-wrap items-center gap-3">
          <CopyButton label="Copy filters" text={profileText(profile, slot.ipSlot, [...ATTRIBUTES, ...STATS])} />
          <a href={`#recruit/${slot.id}`} className="py-3 text-sm font-medium text-accent underline">See candidates</a>
        </div>
      </details>
    </li>
  );
}

/** Up to two attributes that most separate a player from the starter, each way, weighted by what the slot needs. */
function differences({ slot, depth }: SlotReport, option: RatedPlayer): { better: string[]; worse: string[] } {
  const gaps = slot.combined.flatMap(([id, share]) => {
    const [mine, theirs] = [option.player.attributes[id], depth.starter?.player.attributes[id]];
    return mine?.known && theirs?.known ? [{ name: attributeName(statId(id) ?? id), gain: share * (midpoint(mine) - midpoint(theirs)) }] : [];
  }).sort((a, b) => b.gain - a.gain);
  return {
    better: gaps.filter((g) => g.gain > 0).slice(0, 2).map((g) => g.name),
    worse: gaps.filter((g) => g.gain < 0).slice(-2).reverse().map((g) => g.name),
  };
}

function OptionCard({ report, option, startsAt }: { report: SlotReport; option: RatedPlayer; startsAt?: string }): ReactNode {
  const { player, fit: f } = option;
  const starter = report.depth.starter;
  const { better, worse } = differences(report, option);
  const { mode } = useApp().settings;
  return (
    <li className="rounded-lg border border-line bg-panel p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base">{player.name}</h3>
          <p className="text-muted">{player.age ?? 'Age ?'}, {player.positionsRaw || 'position ?'}</p>
          {attributesOnly(player, mode) && <p className="text-muted">No match stats, attributes only</p>}
          <p className={`font-medium ${startsAt ? 'text-accent' : 'text-muted'}`}>{startsAt ? `Starts at ${startsAt}` : 'Not in the XI'}</p>
        </div>
        <p className="text-right"><strong className="text-xl">{fit(f.mid)}</strong>{starter && <span className="block text-xs text-muted">{signed(f.mid - starter.fit.mid)} vs starter</span>}</p>
      </div>
      <FitBar value={f.mid} target={report.need.target} className="my-3" />
      {better.length > 0 && <p><span className="text-muted">Better at</span> {better.join(', ')}</p>}
      {worse.length > 0 && <p><span className="text-muted">Worse at</span> {worse.join(', ')}</p>}
    </li>
  );
}

function DepthChart({ slots, labels }: { slots: SlotReport[]; labels: Record<string, string> }): ReactNode {
  const { settings: { config: { position } } } = useApp();
  const startsAt = new Map(slots.flatMap((s) => (s.depth.starter ? [[s.depth.starter.player.uid, labels[s.slot.id]!] as const] : [])));
  return (
    <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
      {slots.map((report) => {
        const { slot, depth, need } = report;
        const value = depth.starter?.fit.mid ?? 0;
        return (
          <details key={slot.id} className="group">
            <summary className="grid cursor-pointer list-none grid-cols-[3rem_minmax(0,1fr)_auto_3rem_1rem] items-center gap-x-3 gap-y-2 px-4 py-3 text-sm hover:bg-sunken/50 lg:grid-cols-[4rem_14rem_minmax(0,1fr)_7rem_4rem_1rem] lg:gap-x-6 [&::-webkit-details-marker]:hidden">
              <span className="font-semibold">{labels[slot.id]}</span>
              <span>{depth.starter ? `${depth.starter.player.name}, ${depth.starter.player.age ?? '?'}` : 'Nobody'}</span>
              <FitBar value={value} target={need.target} className="order-last col-span-full lg:order-none lg:col-span-1" />
              <span className="text-right"><strong className="font-semibold">{fit(value)}</strong> / {fit(need.target)}</span>
              <span className={`text-right font-semibold ${LEVEL_TEXT[gapLevel(value, need.target)]}`}>{signed(value - need.target)}</span>
              <span aria-hidden className="size-2 -translate-y-0.5 rotate-45 justify-self-center border-r-2 border-b-2 border-muted transition-transform group-open:translate-y-0.5 group-open:-rotate-135 motion-reduce:transition-none" />
            </summary>
            <div className="border-t border-line bg-page px-4 py-4">
              <p className="mb-2 text-sm font-medium">Best alternatives</p>
              {depth.options.length === 0 ? <p className="text-sm text-muted">Nobody else in your squad plays here or in a related position.</p>
                : <ul className="grid grid-cols-1 gap-3 lg:grid-cols-3">{depth.options.map((o) => <OptionCard key={o.player.uid} report={report} option={o} startsAt={startsAt.get(o.player.uid)} />)}</ul>}
              {depth.fringe.length > 0 && (
                <>
                  <p className="mt-4 mb-1 text-xs font-medium text-muted">Could fill in at a push</p>
                  <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
                    {depth.fringe.map(({ player, fit: f }) => (
                      <li key={player.uid}>{player.name} <strong className="font-semibold text-ink">{fit(f.mid)}</strong>{f.penalty > Math.max(position.natural, position.related) && ', out of position'}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function Summary({ analysis, labels }: { analysis: Analysis; labels: Record<string, string> }): ReactNode {
  const { slots, needRanking, xiAverage } = analysis;
  const target = slots.reduce((sum, s) => sum + s.need.target, 0) / slots.length;
  const onTarget = slots.filter((s) => (s.depth.starter?.fit.mid ?? 0) >= s.need.target).length;
  const covered = slots.filter((s) => (s.depth.backups[0]?.fit.mid ?? 0) >= s.need.target).length;
  const top = slots.find((s) => s.slot.id === needRanking[0])!;
  return (
    <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
      <Tile label="Average XI fit" value={fit(xiAverage)} hero><FitBar value={xiAverage} target={target} className="mb-2" />Average target {fit(target)}</Tile>
      <Tile label="Biggest need" value={labels[top.slot.id]}><a className="font-medium text-accent underline" href={`#recruit/${top.slot.id}`}>Find players</a></Tile>
      <Tile label="Starters on target" value={`${onTarget} of ${slots.length}`}>Fit at or above target</Tile>
      <Tile label="Cover on target" value={`${covered} of ${slots.length}`}>First backup at or above target</Tile>
    </div>
  );
}

export function SquadScreen(): ReactNode {
  const { analysis, tactic, settings } = useApp();
  const [phase, setPhase] = useState<Phase>('IP');
  if (!analysis) return <><PageTitle title="Squad report" /><NeedsData /></>;
  const labels = slotLabels(tactic);
  const byId = new Map(analysis.slots.map((s) => [s.slot.id, s]));
  return (
    <>
      <PageTitle title="Squad report">
        Best XI for {tactic.name}{settings.mode !== 'scouted' && ` on ${settings.mode === 'moneyball' ? 'match stats alone' : 'attributes and match stats'}`}, fit scored out of 100. Tap a player to see candidates for that slot.
      </PageTitle>
      <Notes items={analysis.warnings} />
      <Summary analysis={analysis} labels={labels} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div className="xl:[@media(min-height:900px)]:sticky xl:[@media(min-height:900px)]:top-6">
          <PhaseToggle phase={phase} onChange={setPhase} />
          <Pitch tactic={tactic} phase={phase} onSelect={(id) => { window.location.hash = `recruit/${id}`; }}
            marker={(id) => {
              const report = byId.get(id);
              const starter = report?.depth.starter;
              const value = starter?.fit.mid ?? 0;
              return {
                title: starter ? surname(starter.player.name) : 'Nobody', detail: labels[id] ?? id,
                badge: <span className={`text-xs font-semibold ${LEVEL_TEXT[gapLevel(value, report?.need.target ?? 0)]}`}>{fit(value)} / {fit(report?.need.target ?? 0)}</span>,
              };
            }} />
          <p className="mt-2 text-xs text-muted">Numbers show fit / target. Green meets the target, amber is within 5 points, red is further below.</p>
        </div>
        <section aria-label="Needs">
          <h2 className="mb-3 text-xl">Where to strengthen</h2>
          <ol className="divide-y divide-line rounded-xl border border-line bg-panel">
            {analysis.needRanking.map((id, i) => <NeedRow key={id} report={byId.get(id)!} label={labels[id] ?? id} rank={i + 1} max={byId.get(analysis.needRanking[0]!)!.need.total} />)}
          </ol>
        </section>
      </div>
      <h2 className="mt-8 text-xl">Depth chart</h2>
      <p className="mt-1 mb-3 text-sm text-muted">Each row shows the starter with fit / target and the gap. Open a position to see who else in your squad can play there.</p>
      <DepthChart slots={analysis.slots} labels={labels} />
    </>
  );
}

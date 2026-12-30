import { ATTRIBUTES, STATS } from '@fmrl/data';
import { profileText, type Analysis, type Phase, type SlotReport } from '@fmrl/engine';
import { useState, type ReactNode } from 'react';
import { useApp } from '../state';
import { slotLabels } from '../tactics';
import { FitBar, SplitBar, Tile, type Part } from '../ui/charts';
import { CopyButton, Notes, PageTitle } from '../ui/controls';
import { attributeName, fit, gapLevel, LEVEL_TEXT, signed } from '../ui/format';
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

function DepthChart({ slots, labels }: { slots: SlotReport[]; labels: Record<string, string> }): ReactNode {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-panel">
      <table className="data-table">
        <thead><tr>{['Slot', 'Starter', 'Fit against target', 'Fit', 'Target', 'Gap', 'Cover'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {slots.map(({ slot, depth, need }) => {
            const value = depth.starter?.fit.mid ?? 0;
            return (
              <tr key={slot.id}>
                <td className="font-medium">{labels[slot.id]}</td>
                <td>{depth.starter ? `${depth.starter.player.name}, ${depth.starter.player.age ?? '?'}` : 'Nobody'}</td>
                <td><FitBar value={value} target={need.target} className="w-40 xl:w-56" /></td>
                <td className="font-semibold">{fit(value)}</td><td>{fit(need.target)}</td>
                <td className={`font-semibold ${LEVEL_TEXT[gapLevel(value, need.target)]}`}>{signed(value - need.target)}</td>
                <td className="text-muted">{depth.backups.map((b) => `${b.player.name} ${fit(b.fit.mid)}`).join(', ') || 'None'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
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
        Best XI for {tactic.name}{settings.mode === 'moneyball' && ' on match stats alone'}, fit scored out of 100. Tap a player to see candidates for that slot.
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
      <h2 className="mt-8 mb-3 text-xl">Depth chart</h2>
      <DepthChart slots={analysis.slots} labels={labels} />
    </>
  );
}

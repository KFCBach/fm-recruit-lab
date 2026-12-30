import { ATTRIBUTES, STATS } from '@fmrl/data';
import { profileText, type Phase, type SlotReport } from '@fmrl/engine';
import { useState, type ReactNode } from 'react';
import { useApp } from '../state';
import { slotLabels } from '../tactics';
import { CopyButton, Notes, PageTitle } from '../ui/controls';
import { attributeName, fit, gapLevel, LEVEL_TEXT } from '../ui/format';
import { NeedsData } from '../ui/NeedsData';
import { PhaseToggle, Pitch } from '../ui/Pitch';

const surname = (name: string): string => name.split(' ').slice(-1)[0] ?? name;

function needReasons({ need, depth }: SlotReport): string[] {
  const starter = depth.starter?.player;
  const parts: [number, string][] = [
    [need.starterGap, starter ? 'starter below target' : 'no starter'], [need.backupGap, 'thin cover'],
    [need.ageRisk, `starter is ${starter?.age}`], [need.contractRisk, 'contract ending'],
  ];
  return parts.filter(([n]) => n >= 0.05).map(([n, text]) => `${text} (${fit(n)})`);
}

function NeedRow({ report, label, rank }: { report: SlotReport; label: string; rank: number }): ReactNode {
  const { need, profile, slot } = report;
  const reasons = needReasons(report);
  return (
    <li className="panel">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-xl"><span className="text-muted">{rank}.</span> {label}</h3>
        <p className="text-sm text-muted">Need <strong className="text-lg text-ink">{fit(need.total)}</strong></p>
      </div>
      <p className="mt-1 text-sm">{reasons.length > 0 ? reasons.join(', ') : 'Covered at this level'}</p>
      <details className="mt-1" open={rank === 1}>
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-accent">What to search for</summary>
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
    <div className="overflow-x-auto rounded-lg border border-line bg-panel">
      <table className="data-table">
        <thead><tr>{['Slot', 'Target', 'Starter', 'Fit', 'Cover'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {slots.map(({ slot, depth, need }) => (
            <tr key={slot.id}>
              <td className="font-medium">{labels[slot.id]}</td><td>{fit(need.target)}</td>
              <td>{depth.starter ? `${depth.starter.player.name}, ${depth.starter.player.age ?? '?'}` : 'Nobody'}</td>
              <td className={`font-semibold ${LEVEL_TEXT[gapLevel(depth.starter?.fit.mid ?? 0, need.target)]}`}>{fit(depth.starter?.fit.mid ?? 0)}</td>
              <td className="text-muted">{depth.backups.map((b) => `${b.player.name} ${fit(b.fit.mid)}`).join(', ') || 'None'}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
        Best XI for {tactic.name}{settings.mode === 'moneyball' && ' on match stats alone'}, average fit {fit(analysis.xiAverage)} out of 100. Tap a player to see candidates for that slot.
      </PageTitle>
      <Notes items={analysis.warnings} />
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
        <div>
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
          <h2 className="mb-3 text-2xl">Where to strengthen</h2>
          <ol className="space-y-3">
            {analysis.needRanking.map((id, i) => <NeedRow key={id} report={byId.get(id)!} label={labels[id] ?? id} rank={i + 1} />)}
          </ol>
        </section>
      </div>
      <h2 className="mt-8 mb-3 text-2xl">Depth chart</h2>
      <DepthChart slots={analysis.slots} labels={labels} />
    </>
  );
}

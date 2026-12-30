import type { Phase, Tactic } from '@fmrl/engine';
import type { ReactNode } from 'react';
import { pitchPositions } from '../tactics';

export interface PitchMarker { title: string; detail: string; badge?: ReactNode }

interface Props {
  tactic: Tactic;
  phase: Phase;
  selected?: string | null;
  marker: (slotId: string) => PitchMarker;
  onSelect: (slotId: string) => void;
}

function Lines(): ReactNode {
  return (
    <svg viewBox="0 0 100 125" preserveAspectRatio="none" aria-hidden className="absolute inset-0 size-full fill-none stroke-white/20 [stroke-width:0.5]">
      <rect x="2" y="2" width="96" height="121" /><path d="M2 62.5h96" /><ellipse cx="50" cy="62.5" rx="13" ry="12" />
      <rect x="24" y="2" width="52" height="17" /><rect x="24" y="106" width="52" height="17" />
      <rect x="37" y="2" width="26" height="6" /><rect x="37" y="117" width="26" height="6" />
    </svg>
  );
}

export function Pitch({ tactic, phase, selected, marker, onSelect }: Props): ReactNode {
  const at = pitchPositions(tactic, phase);
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-pitch">
      <Lines />
      {tactic.slots.map((s) => {
        const { title, detail, badge } = marker(s.id);
        const pos = at[s.id]!;
        return (
          <button key={s.id} type="button" onClick={() => onSelect(s.id)} aria-pressed={selected === s.id}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            className="absolute flex min-h-11 w-[22%] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-lg border-2 border-transparent bg-panel px-1.5 py-1.5 text-center leading-tight text-ink transition-[left,top] duration-300 hover:border-white aria-pressed:border-white aria-pressed:ring-2 aria-pressed:ring-ink motion-reduce:transition-none">
            <span className="w-full truncate text-xs font-semibold sm:text-sm">{title}</span>
            <span className="line-clamp-2 w-full text-[11px] text-muted">{detail}</span>
            {badge}
          </button>
        );
      })}
    </div>
  );
}

export function PhaseToggle({ phase, onChange }: { phase: Phase; onChange: (p: Phase) => void }): ReactNode {
  return (
    <div role="group" aria-label="Phase shown" className="mb-3 grid grid-cols-2 rounded-lg bg-sunken p-1">
      {([['IP', 'In possession'], ['OOP', 'Out of possession']] as const).map(([id, label]) => (
        <button key={id} type="button" aria-pressed={phase === id} onClick={() => onChange(id)}
          className="min-h-10 rounded-md text-sm font-medium text-muted transition-colors aria-pressed:bg-panel aria-pressed:shadow-sm aria-pressed:text-ink">{label}</button>
      ))}
    </div>
  );
}

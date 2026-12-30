import type { ReactNode } from 'react';
import { fit, gapLevel, LEVEL_FILL } from './format';

const percent = (n: number): string => `${Math.min(100, Math.max(0, n))}%`;

/** A dashed target line. Its name and number are always in the text beside the chart. */
const Target = ({ at }: { at: number }): ReactNode => (
  <span className="absolute -inset-y-1.5 -ml-px border-l-2 border-dashed border-ink" style={{ left: percent(at) }} />
);

/** Fit from 0 to 100 against its target. Colour repeats what the numbers beside it say. */
export function FitBar({ value, target, className = '' }: { value: number; target: number; className?: string }): ReactNode {
  const text = `Fit ${fit(value)}, target ${fit(target)}`;
  return (
    <span role="img" aria-label={text} title={text} className={`relative block h-2 rounded-r bg-sunken ${className}`}>
      <span className={`absolute inset-y-0 left-0 rounded-r ${LEVEL_FILL[gapLevel(value, target)]}`} style={{ width: percent(value) }} />
      <Target at={target} />
    </span>
  );
}

/** Pessimistic to optimistic fit, with the likely value, the current starter and the target on one 0-100 scale. */
export function RangeBar({ low, mid, high, starter, target }: { low: number; mid: number; high: number; starter?: number; target: number }): ReactNode {
  const text = `Fit ${fit(mid)}, range ${fit(low)} to ${fit(high)}${starter === undefined ? '' : `, starter ${fit(starter)}`}, target ${fit(target)}`;
  return (
    <span role="img" aria-label={text} title={text} className="relative my-1 block h-2.5 rounded-full bg-sunken">
      <span className="absolute inset-y-0 rounded-full bg-accent/35" style={{ left: percent(low), width: percent(high - low) }} />
      {starter !== undefined && <span className="absolute -inset-y-1.5 -ml-px w-0.5 bg-muted" style={{ left: percent(starter) }} />}
      <Target at={target} />
      <span className="absolute top-1/2 size-3 -translate-1/2 rounded-full bg-accent ring-2 ring-panel" style={{ left: percent(mid) }} />
    </span>
  );
}

export function RangeLegend(): ReactNode {
  const items: [string, ReactNode][] = [
    ['Likely fit', <span className="size-3 rounded-full bg-accent" />], ['Possible range', <span className="h-2.5 w-6 rounded-full bg-accent/35" />],
    ['Your starter', <span className="h-4 w-0.5 bg-muted" />], ['Target', <span className="h-4 border-l-2 border-dashed border-ink" />],
  ];
  return (
    <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
      {items.map(([label, mark]) => <li key={label} className="flex items-center gap-2"><span aria-hidden className="flex items-center">{mark}</span>{label}</li>)}
      <li>Scale 0-100</li>
    </ul>
  );
}

export interface Part { label: string; value: number; fill: string }

/** One total split into parts. `max` keeps the bars in a list on one scale. The list below names every part. */
export function SplitBar({ parts, max }: { parts: readonly Part[]; max: number }): ReactNode {
  return (
    <>
      <div aria-hidden className="mt-2 flex h-2 gap-0.5">
        {parts.map((p) => <span key={p.label} title={`${p.label}: ${fit(p.value)}`} className={`rounded-full ${p.fill}`} style={{ width: percent((p.value / max) * 100) }} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5"><span aria-hidden className={`size-2 rounded-full ${p.fill}`} />{p.label} <strong className="font-semibold">{fit(p.value)}</strong></li>
        ))}
      </ul>
    </>
  );
}

/** One headline number. `hero` is for the most important one on a page. */
export function Tile({ label, value, hero = false, children }: { label: string; value: ReactNode; hero?: boolean; children?: ReactNode }): ReactNode {
  return (
    <div className="panel flex min-w-0 flex-col">
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 font-semibold tracking-tight proportional-nums ${hero ? 'text-5xl' : 'text-3xl'}`}>{value}</p>
      {children && <div className="mt-auto pt-2 text-sm text-muted">{children}</div>}
    </div>
  );
}

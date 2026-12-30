import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'plain' };

export function Button({ variant = 'plain', className = '', ...props }: ButtonProps): ReactNode {
  const look = variant === 'primary'
    ? 'border-accent bg-accent text-on-accent hover:opacity-90'
    : 'border-line bg-panel text-ink hover:bg-sunken';
  return (
    <button type="button" {...props}
      className={`min-h-11 rounded-lg border px-4 transition-colors text-sm font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${look} ${className}`} />
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }): ReactNode {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
      {children(id)}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export interface Option { value: string; label: string }

export function Select(props: { label: string; hint?: string; value: string; options: readonly Option[]; onChange: (value: string) => void }): ReactNode {
  return (
    <Field label={props.label} hint={props.hint}>
      {(id) => (
        <select id={id} className="field" value={props.value} onChange={(e) => props.onChange(e.target.value)}>
          {props.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  );
}

interface NumberProps {
  label: string; hint?: string; value: number | null; min?: number; max?: number; step?: number; placeholder?: string;
  /** Called only with values inside the limits. null means the box was cleared. */
  onChange: (value: number | null) => void;
}

/** Keeps half-typed text locally, so clearing the box to retype does not snap back. */
export function NumberField({ label, hint, value, min = 0, max = Infinity, step = 1, placeholder, onChange }: NumberProps): ReactNode {
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  useEffect(() => {
    setDraft((d) => (d !== '' && Number(d) === value ? d : value === null ? '' : String(value)));
  }, [value]);
  const change = (text: string): void => {
    setDraft(text);
    if (text.trim() === '') { onChange(null); return; }
    const n = Number(text);
    if (Number.isFinite(n) && n >= min && n <= max) onChange(n);
  };
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <input id={id} type="number" inputMode="decimal" className="field" {...{ min, step, placeholder }}
          max={max === Infinity ? undefined : max} value={draft} onChange={(e) => change(e.target.value)}
          onBlur={() => setDraft(value === null ? '' : String(value))} />
      )}
    </Field>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }): ReactNode {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line bg-panel px-3 text-sm font-medium has-checked:border-accent has-checked:bg-accent/10">
      <input type="checkbox" className="size-5" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}
    </label>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }): ReactNode {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 2000);
  };
  return (
    <Button onClick={() => void copy()} aria-live="polite">
      {{ idle: label, copied: 'Copied', failed: 'Copy failed' }[state]}
    </Button>
  );
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }): ReactNode {
  return (
    <div className="mb-6">
      <h1 className="text-2xl sm:text-3xl">{title}</h1>
      {children && <p className="mt-1 max-w-prose text-muted">{children}</p>}
    </div>
  );
}

export const Notes = ({ items }: { items: readonly string[] }): ReactNode => items.length === 0 ? null : (
  <ul className="mb-4 space-y-1 rounded-lg border border-warn/60 bg-panel px-4 py-3 text-sm">{items.map((w) => <li key={w}>{w}</li>)}</ul>
);

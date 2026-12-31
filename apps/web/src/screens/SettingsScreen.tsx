import { AMBITIONS, DEFAULT_CONFIG, SLOTS, type Ambition, type EngineConfig, type Settings, type Slot } from '@fmrl/engine';
import type { ReactNode } from 'react';
import { useApp } from '../state';
import { Button, Check, Field, NumberField, PageTitle, Select } from '../ui/controls';
import { MODE_TEXT, withCurrency } from '../ui/format';

const AMBITION_TEXT: Record<Ambition, string> = { survive: 'Survive', midTable: 'Mid-table', title: 'Promotion or title' };

const MODE_HINT: Record<Settings['mode'], string> = {
  scouted: 'What your scouts have revealed, for the roles you set.',
  combined: 'Both together. Players without enough minutes, such as many free agents, count on attributes alone.',
  moneyball: 'Roles and attributes are ignored. Exports need match stats.',
};

interface Constant { label: string; hint?: string; get: (c: EngineConfig) => number; set: (c: EngineConfig, n: number) => EngineConfig; min?: number; max?: number; step?: number }

type NumberKey<T> = { [K in keyof T]: T[K] extends number ? K : never }[keyof T] & string;

function constant<S extends keyof EngineConfig>(section: S, key: NumberKey<EngineConfig[S]>, label: string, extra: Partial<Constant> = {}): Constant {
  return {
    label, ...extra,
    get: (c) => c[section][key] as number,
    set: (c, n) => ({ ...c, [section]: { ...c[section], [key]: n } }),
  };
}

const perAmbition = (key: 'percentiles' | 'fallbackMargin', label: string): Constant[] => AMBITIONS.map((a) => ({
  label: `${label}: ${AMBITION_TEXT[a].toLowerCase()}`, max: 100,
  get: (c) => c.baseline[key][a],
  set: (c, n) => ({ ...c, baseline: { ...c.baseline, [key]: { ...c.baseline[key], [a]: n } } }),
}));

const SECTIONS: readonly { title: string; items: Constant[] }[] = [
  { title: 'Playing out of position', items: [
    constant('position', 'natural', 'Natural position', { max: 100 }), constant('position', 'related', 'Related position', { max: 100 }),
    constant('position', 'unrelated', 'Unrelated position', { max: 100 }), constant('position', 'goalkeeper', 'Keeper outfield, or outfielder in goal', { max: 100 }),
  ] },
  { title: 'Target level', items: [
    ...perAmbition('percentiles', 'League percentile'), ...perAmbition('fallbackMargin', 'Margin without a league file'),
    { ...constant('baseline', 'minPool', 'Fewest league players per slot', { max: 1000 }), set: (c, n) => ({ ...c, baseline: { ...c.baseline, minPool: Math.max(1, Math.round(n)) } }) },
    constant('baseline', 'minCoverage', 'Least scouted share to count', { max: 1, step: 0.05 }),
  ] },
  { title: 'Need', items: [
    constant('need', 'backupWeight', 'Weight of the backup gap', { max: 10, step: 0.05 }), constant('need', 'ageThreshold', 'Age risk starts at', { max: 60 }),
    constant('need', 'agePoints', 'Points for age risk', { max: 100 }), constant('need', 'agePointsPerExtraYear', 'Extra points per later year', { max: 100, step: 0.5 }),
    constant('need', 'contractMonths', 'Contract risk within (months)', { max: 60 }), constant('need', 'contractPoints', 'Points for contract risk', { max: 100 }),
  ] },
  { title: 'Match stats', items: [
    constant('moneyball', 'statWeight', 'Share of the fit from stats (Attributes and stats)', { max: 1, step: 0.05 }),
    constant('moneyball', 'minMinutes', 'Fewest minutes to be rated', { max: 5000 }), constant('moneyball', 'priorMinutes', 'Minutes until stats count half', { min: 1, max: 5000 }),
    constant('moneyball', 'maxDoubt', 'Doubt with no minutes (percentile points)', { max: 100 }),
  ] },
  { title: 'Candidates', items: [
    constant('candidates', 'uncertaintyWeight', 'Penalty per point of fit range', { max: 10, step: 0.05 }), constant('candidates', 'valueWeight', 'Penalty for using the full fee budget', { max: 100 }),
    constant('candidates', 'wageWeight', 'Penalty for using the full wage budget', { max: 100 }), constant('candidates', 'overBudgetWeight', 'Penalty per 100% over budget', { max: 1000 }),
    constant('candidates', 'maxCostPenalty', 'Largest cost penalty', { max: 1000 }), constant('candidates', 'notForSalePenalty', 'Penalty for not for sale', { max: 100 }),
    constant('candidates', 'unknownCostPenalty', 'Penalty for an unknown price', { max: 100 }), constant('candidates', 'depthWeight', 'Weight of better cover', { max: 10, step: 0.05 }),
    constant('candidates', 'scoutWidth', 'Scout further above fit range', { max: 100 }), constant('candidates', 'scoutCoverage', 'Scout further below scouted share', { max: 1, step: 0.05 }),
  ] },
];

const wholeNumber = (n: number, max: number): number => Math.min(max, Math.max(1, Math.round(n)));

function RelatedPositions({ config, onChange }: { config: EngineConfig; onChange: (c: EngineConfig) => void }): ReactNode {
  const toggle = (slot: Slot, other: Slot): void => {
    const now = config.position.relatedSlots[slot];
    const next = now.includes(other) ? now.filter((s) => s !== other) : [...now, other];
    onChange({ ...config, position: { ...config.position, relatedSlots: { ...config.position.relatedSlots, [slot]: next } } });
  };
  const outfield = SLOTS.filter((s) => s !== 'GK');
  return (
    <details className="panel">
      <summary className="cursor-pointer py-2.5 font-medium">Related positions</summary>
      <p className="mb-2 text-sm text-muted">Each row is a slot in your tactic. Mark the positions whose players can fill it for the small penalty.</p>
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Slot</th>{outfield.map((s) => <th key={s}>{s}</th>)}</tr></thead>
          <tbody>
            {outfield.map((slot) => (
              <tr key={slot}><th scope="row">{slot}</th>
                {outfield.map((other) => (
                  <td key={other}>{other === slot ? <span className="text-muted">=</span>
                    : <input type="checkbox" className="size-5" aria-label={`${other} can play ${slot}`} checked={config.position.relatedSlots[slot].includes(other)} onChange={() => toggle(slot, other)} />}</td>
                ))}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function ConfigEditor(): ReactNode {
  const { settings: { config }, updateSettings } = useApp();
  const setConfig = (next: EngineConfig): void => updateSettings({ config: next });
  const { poolPerClub } = config.baseline;
  return (
    <section className="mt-8" aria-label="Scoring constants">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xl">Scoring constants</h2>
        <Button onClick={() => { if (window.confirm('Restore every scoring constant to its default?')) setConfig(DEFAULT_CONFIG); }}>Restore defaults</Button>
      </div>
      <p className="mb-4 max-w-prose text-sm text-muted">All penalties are in fit points, on the same 0-100 scale as player fit.</p>
      <div className="space-y-3">
        <div className="panel grid items-start gap-3 sm:grid-cols-3">
          <NumberField label="Candidates per slot" value={config.candidates.topN} min={1} max={100}
            onChange={(n) => { if (n !== null) setConfig({ ...config, candidates: { ...config.candidates, topN: wholeNumber(n, 100) } }); }} />
          <NumberField label="Attributes in the ideal profile" value={config.profile.size} min={1} max={20}
            onChange={(n) => { if (n !== null) setConfig({ ...config, profile: { size: wholeNumber(n, 20) } }); }} />
          <div className="space-y-3">
            <Check label="Compare with likely starters only" checked={poolPerClub !== null}
              onChange={(on) => setConfig({ ...config, baseline: { ...config.baseline, poolPerClub: on ? DEFAULT_CONFIG.baseline.poolPerClub : null } })} />
            {poolPerClub !== null && <NumberField label="Best players per club and slot" value={poolPerClub} min={1} max={30}
              onChange={(n) => { if (n !== null) setConfig({ ...config, baseline: { ...config.baseline, poolPerClub: wholeNumber(n, 30) } }); }} />}
          </div>
        </div>
        {SECTIONS.map(({ title, items }) => (
          <details key={title} className="panel">
            <summary className="cursor-pointer py-2.5 font-medium">{title}</summary>
            <div className="mt-2 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((f) => <NumberField key={f.label} label={f.label} hint={f.hint} value={f.get(config)} min={f.min} max={f.max} step={f.step}
                onChange={(n) => { if (n !== null) setConfig(f.set(config, n)); }} />)}
            </div>
          </details>
        ))}
        <RelatedPositions config={config} onChange={setConfig} />
      </div>
    </section>
  );
}

export function SettingsScreen(): ReactNode {
  const { settings, currency, updateSettings } = useApp();
  const { budget } = settings;
  return (
    <>
      <PageTitle title="Settings" />
      <div className="panel grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Select label="Rate players on" hint={MODE_HINT[settings.mode]}
          value={settings.mode} options={Object.entries(MODE_TEXT).map(([value, label]) => ({ value, label }))}
          onChange={(v) => updateSettings({ mode: v as Settings['mode'] })} />
        <Select label="Ambition" hint="Sets how good a starter has to be." value={settings.ambition}
          options={AMBITIONS.map((a) => ({ value: a, label: AMBITION_TEXT[a] }))} onChange={(v) => updateSettings({ ambition: v as Ambition })} />
        <Field label="In-game date" hint="Exports do not include it. Used for contracts ending soon.">
          {(id) => <input id={id} type="date" className="field" value={settings.gameDate ?? ''} onChange={(e) => updateSettings({ gameDate: e.target.value || null })} />}
        </Field>
        <NumberField label={withCurrency('Transfer budget', currency)} hint="Leave empty to ignore price." value={budget.transfer} step={100000} placeholder="No limit"
          onChange={(transfer) => updateSettings({ budget: { ...budget, transfer } })} />
        <NumberField label={withCurrency('Weekly wage for one signing', currency)} hint="Leave empty to ignore wages." value={budget.weeklyWage} step={500} placeholder="No limit"
          onChange={(weeklyWage) => updateSettings({ budget: { ...budget, weeklyWage } })} />
      </div>
      <ConfigEditor />
    </>
  );
}

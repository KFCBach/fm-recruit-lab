import { ATTRIBUTES, KEY_WEIGHT, ROLES, USEFUL_WEIGHT } from '@fmrl/data';
import { SLOTS, type Role } from '@fmrl/engine';
import { useState, type ReactNode } from 'react';
import { useApp } from '../state';
import { newId } from '../tactics';
import { Button, Field, NumberField } from '../ui/controls';

const GROUPS = [...new Set(ATTRIBUTES.map((a) => a.group))];

function problem(role: Role): string | null {
  if (role.name.trim() === '') return 'Give the role a name.';
  if (role.slots.length === 0) return 'Pick at least one position.';
  if (!Object.values(role.weights).some((w) => w > 0)) return 'Give at least one attribute a weight above 0.';
  return null;
}

/** `onSaved` receives the id to use, which is new when the role is saved as a copy. */
export function RoleEditor({ role, onSaved, onClose }: { role: Role; onSaved: (id: string) => void; onClose: () => void }): ReactNode {
  const { customRoles, saveRole, removeRole } = useApp();
  const [draft, setDraft] = useState(role);
  const seeded = ROLES.find((r) => r.id === role.id);
  const saved = customRoles.some((r) => r.id === role.id);
  const issue = problem(draft);
  const setWeight = (id: string, value: number | null): void =>
    setDraft((d) => ({ ...d, weights: { ...d.weights, [id]: value ?? 0 } }));
  const save = (id: string): void => {
    saveRole({ ...draft, id, name: draft.name.trim(), weights: Object.fromEntries(Object.entries(draft.weights).filter(([, w]) => w > 0)) });
    onSaved(id);
  };
  return (
    <section className="panel mt-4" aria-label={`Edit ${role.name}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl">Edit {role.phase === 'IP' ? 'in-possession' : 'out-of-possession'} role</h2>
        <Button onClick={onClose}>Close</Button>
      </div>
      <p className="mt-1 mb-3 text-sm text-muted">
        Key attributes count {KEY_WEIGHT}, useful ones {USEFUL_WEIGHT}, everything else 0. Seeded roles come from a community list, not from the game.
      </p>
      <Field label="Role name">
        {(id) => <input id={id} className="field" maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />}
      </Field>
      <fieldset className="mt-3">
        <legend className="mb-1 text-sm font-medium">Available at</legend>
        <div className="flex flex-wrap gap-2">
          {SLOTS.map((slot) => {
            const on = draft.slots.includes(slot);
            return (
              <button key={slot} type="button" aria-pressed={on}
                onClick={() => setDraft({ ...draft, slots: SLOTS.filter((s) => (s === slot ? !on : draft.slots.includes(s))) })}
                className="min-h-10 min-w-12 rounded-md border border-line px-2 text-sm aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent">{slot}</button>
            );
          })}
        </div>
      </fieldset>
      {GROUPS.map((group) => (
        <details key={group} open={ATTRIBUTES.some((a) => a.group === group && (role.weights[a.id] ?? 0) > 0)} className="mt-3">
          <summary className="cursor-pointer py-2.5 font-medium">{group}</summary>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {ATTRIBUTES.filter((a) => a.group === group).map((a) => (
              <NumberField key={a.id} label={a.name} value={draft.weights[a.id] ?? 0} max={100} step={0.5} onChange={(v) => setWeight(a.id, v)} />
            ))}
          </div>
        </details>
      ))}
      {issue && <p role="alert" className="mt-3 text-sm text-bad">{issue}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" disabled={issue !== null} onClick={() => save(role.id)}>Save role</Button>
        <Button disabled={issue !== null} onClick={() => save(`custom-${newId()}`)}>Save as new role</Button>
        {saved && (
          <Button onClick={() => {
            if (!seeded && !window.confirm(`Delete "${role.name}"? Slots that use it switch to another role.`)) return;
            removeRole(role.id);
            onClose();
          }}>{seeded ? 'Restore original' : 'Delete role'}</Button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">Saving changes this role in every tactic that uses it.</p>
    </section>
  );
}

import { exportTactic, FORMATIONS, importTactic, STYLES } from '@fmrl/data';
import { rolesFor, SLOTS, type Phase, type Slot, type TacticSlot } from '@fmrl/engine';
import { useState, type ReactNode } from 'react';
import { useApp } from '../state';
import { copyTactic, moveSlot, newId, slotLabels } from '../tactics';
import { Button, Field, Notes, PageTitle, Select } from '../ui/controls';
import { PhaseToggle, Pitch } from '../ui/Pitch';
import { RoleEditor } from './RoleEditor';

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-|-$/g, '') || 'tactic'}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function TacticBar(): ReactNode {
  const { tactics, tactic, roles, customRoles, selectTactic, saveTactic, removeTactic, saveRole } = useApp();
  const [problems, setProblems] = useState<string[]>([]);
  const openFile = async (file: File): Promise<void> => {
    const result = importTactic(await file.text(), roles);
    setProblems(result.ok ? [] : [`${file.name} was not imported.`, ...result.problems.slice(0, 5)]);
    if (!result.ok) return;
    // Imported roles get new ids, so they never overwrite the user's own edits.
    const renamed = new Map(result.customRoles.map((r) => [r.id, `custom-${newId()}`]));
    result.customRoles.forEach((r) => saveRole({ ...r, id: renamed.get(r.id)! }));
    const imported = copyTactic(result.tactic);
    saveTactic({
      ...imported,
      styleId: STYLES.some((s) => s.id === imported.styleId) ? imported.styleId : null,
      slots: imported.slots.map((s) => ({ ...s, ipRole: renamed.get(s.ipRole) ?? s.ipRole, oopRole: renamed.get(s.oopRole) ?? s.oopRole })),
    });
  };
  return (
    <section className="panel mb-4" aria-label="Tactic">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select label="Saved tactics" value={tactic.id} options={tactics.map((t) => ({ value: t.id, label: t.name }))} onChange={selectTactic} />
        <Field label="Name">
          {(id) => (
            <input id={id} key={tactic.id} className="field" maxLength={80} defaultValue={tactic.name}
              onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== tactic.name) saveTactic({ ...tactic, name }); else e.target.value = tactic.name; }} />
          )}
        </Field>
        <Select label="Style" hint={STYLES.find((s) => s.id === tactic.styleId)?.description} value={tactic.styleId ?? ''}
          options={[{ value: '', label: 'None' }, ...STYLES.map((s) => ({ value: s.id, label: s.name }))]}
          onChange={(v) => saveTactic({ ...tactic, styleId: v || null })} />
        <Select label="New from formation" value="" options={[{ value: '', label: 'Choose…' }, ...FORMATIONS.map((f) => ({ value: f.id, label: f.name }))]}
          onChange={(v) => { const f = FORMATIONS.find((x) => x.id === v); if (f) saveTactic(copyTactic(f)); }} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => saveTactic(copyTactic(tactic, `${tactic.name} copy`))}>Duplicate</Button>
        <Button onClick={() => download(tactic.name, exportTactic(tactic, customRoles))}>Export JSON</Button>
        <label className="flex min-h-11 cursor-pointer items-center rounded-lg border border-line bg-panel px-4 text-sm font-medium transition-colors focus-within:outline-2 focus-within:outline-accent hover:bg-sunken">
          Import JSON
          <input type="file" accept=".json,application/json" className="sr-only"
            onChange={(e) => { const file = e.target.files?.[0]; if (file) void openFile(file); e.target.value = ''; }} />
        </label>
        <Button onClick={() => { if (window.confirm(`Delete "${tactic.name}"?`)) removeTactic(tactic.id); }}>Delete</Button>
      </div>
      {problems.length > 0 && <div role="alert" className="mt-3"><Notes items={problems} /></div>}
    </section>
  );
}

function SlotEditor({ slot, label, phase }: { slot: TacticSlot; label: string; phase: Phase }): ReactNode {
  const { tactic, roles, saveTactic } = useApp();
  const [editing, setEditing] = useState<Phase | null>(null);
  const update = (next: TacticSlot): void =>
    saveTactic({ ...tactic, slots: tactic.slots.map((s) => (s.id === slot.id ? next : s)) });
  const setRole = (p: Phase, id: string): void => update(p === 'IP' ? { ...slot, ipRole: id } : { ...slot, oopRole: id });
  const phases: Phase[] = phase === 'IP' ? ['IP', 'OOP'] : ['OOP', 'IP'];
  const role = editing && roles.find((r) => r.id === (editing === 'IP' ? slot.ipRole : slot.oopRole));
  const share = Math.round(slot.ipWeight * 100);
  return (
    <div>
      <section className="panel" aria-label={`Slot ${label}`}>
        <h2 className="text-xl">{label}</h2>
        {phases.map((p) => {
          const at = p === 'IP' ? slot.ipSlot : slot.oopSlot;
          return (
            <fieldset key={p} className="mt-3 border-t border-line pt-3">
              <legend className="float-left mb-2 w-full font-medium">{p === 'IP' ? 'In possession' : 'Out of possession'}</legend>
              <div className="clear-both grid grid-cols-[6rem_1fr] gap-3">
                <Select label="Position" value={at} options={SLOTS.map((s) => ({ value: s, label: s }))}
                  onChange={(v) => update(moveSlot(slot, p, v as Slot, roles))} />
                <Select label="Role" value={p === 'IP' ? slot.ipRole : slot.oopRole} onChange={(v) => setRole(p, v)}
                  options={rolesFor(roles, p, at).map((r) => ({ value: r.id, label: r.name }))} />
              </div>
              <Button className="mt-2" onClick={() => setEditing(p)}>Edit role weights</Button>
            </fieldset>
          );
        })}
        <div className="mt-4 border-t border-line pt-3">
          <Field label={`Importance: ${share}% in possession, ${100 - share}% out`} hint="The style can shift this for the whole team.">
            {(id) => <input id={id} type="range" min={0} max={100} step={5} value={share} className="h-11 w-full" onChange={(e) => update({ ...slot, ipWeight: Number(e.target.value) / 100 })} />}
          </Field>
        </div>
      </section>
      {role && editing && (
        <RoleEditor key={role.id} role={role} onClose={() => setEditing(null)}
          onSaved={(id) => { if (id !== role.id) setRole(editing, id); setEditing(null); }} />
      )}
    </div>
  );
}

export function TacticScreen(): ReactNode {
  const { tactic, tacticProblems, roles, settings } = useApp();
  const [phase, setPhase] = useState<Phase>('IP');
  const [selected, setSelected] = useState<string>(tactic.slots[0]!.id);
  const labels = slotLabels(tactic);
  const slot = tactic.slots.find((s) => s.id === selected) ?? tactic.slots[0]!;
  const roleName = (s: TacticSlot): string => roles.find((r) => r.id === (phase === 'IP' ? s.ipRole : s.oopRole))?.name ?? '?';
  return (
    <>
      <PageTitle title="Tactic">Tap a player to set the position and role in each phase. Changes save as you go.</PageTitle>
      <TacticBar />
      <Notes items={[...tacticProblems, ...(settings.mode === 'moneyball' ? ['Moneyball is on: only positions count. Roles, weights and style are ignored.'] : [])]} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div>
          <PhaseToggle phase={phase} onChange={setPhase} />
          <Pitch tactic={tactic} phase={phase} selected={slot.id} onSelect={setSelected}
            marker={(id) => { const s = tactic.slots.find((x) => x.id === id)!; return { title: phase === 'IP' ? s.ipSlot : s.oopSlot, detail: roleName(s) }; }} />
        </div>
        <SlotEditor key={`${tactic.id}/${slot.id}`} slot={slot} label={labels[slot.id]!} phase={phase} />
      </div>
    </>
  );
}

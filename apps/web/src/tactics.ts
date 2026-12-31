import { FORMATIONS } from '@fmrl/data';
import { rolesFor, type Phase, type Role, type Slot, type Tactic, type TacticSlot } from '@fmrl/engine';

export const newId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const copyTactic = (tactic: Tactic, name = tactic.name): Tactic =>
  ({ ...structuredClone(tactic), id: newId(), name });

export const defaultTactic = (): Tactic => copyTactic(FORMATIONS[0]!);

function keepOrReplaceRole(current: string, roles: readonly Role[], phase: Phase, slot: Slot): string {
  const allowed = rolesFor(roles, phase, slot);
  return allowed.some((r) => r.id === current) ? current : allowed[0]?.id ?? current;
}

/** Moves a slot. A role that the new position does not offer is swapped for one that it does. */
export function moveSlot(slot: TacticSlot, phase: Phase, to: Slot, roles: readonly Role[]): TacticSlot {
  return phase === 'IP'
    ? { ...slot, ipSlot: to, ipRole: keepOrReplaceRole(slot.ipRole, roles, 'IP', to) }
    : { ...slot, oopSlot: to, oopRole: keepOrReplaceRole(slot.oopRole, roles, 'OOP', to) };
}

/** For a role about to be deleted or restored: slots that can no longer use it get another one. */
export function withoutRole(tactic: Tactic, id: string, roles: readonly Role[]): Tactic {
  if (!tactic.slots.some((s) => s.ipRole === id || s.oopRole === id)) return tactic;
  return { ...tactic, slots: tactic.slots.map((s) => moveSlot(moveSlot(s, 'IP', s.ipSlot, roles), 'OOP', s.oopSlot, roles)) };
}

/** Labels such as "DC 2", numbered from the left when a position is used more than once. */
export function slotLabels(tactic: Tactic): Record<string, string> {
  const count = (slot: Slot): number => tactic.slots.filter((s) => s.ipSlot === slot).length;
  const seen = new Map<Slot, number>();
  return Object.fromEntries(tactic.slots.map((s) => {
    const n = (seen.get(s.ipSlot) ?? 0) + 1;
    seen.set(s.ipSlot, n);
    return [s.id, count(s.ipSlot) > 1 ? `${s.ipSlot} ${n}` : s.ipSlot];
  }));
}

const ROW: Record<Slot, number> = {
  GK: 91, DL: 75, DC: 77, DR: 75, WBL: 63, WBR: 63, DM: 60, ML: 45, MC: 45, MR: 45, AML: 27, AMC: 29, AMR: 27, ST: 11,
};

/** Pitch position in percent, attack at the top. Players sharing a position are spread out. */
export function pitchPositions(tactic: Tactic, phase: Phase): Record<string, { x: number; y: number }> {
  const at = (s: TacticSlot): Slot => (phase === 'IP' ? s.ipSlot : s.oopSlot);
  return Object.fromEntries(tactic.slots.map((s) => {
    const slot = at(s);
    const group = tactic.slots.filter((o) => at(o) === slot);
    const offset = (group.indexOf(s) - (group.length - 1) / 2) * Math.min(24, 72 / group.length);
    const x = /L$/.test(slot) ? 12 : /R$/.test(slot) ? 88 : 50;
    return [s.id, { x: x + offset, y: ROW[slot] }];
  }));
}

import type { Phase, Role, Slot, Tactic } from '../types';

export const rolesFor = (roles: readonly Role[], phase: Phase, slot: Slot): Role[] =>
  roles.filter((r) => r.phase === phase && r.slots.includes(slot));

function checkRole(roles: readonly Role[], id: string, phase: Phase, slot: Slot, where: string): string[] {
  const role = roles.find((r) => r.id === id);
  if (!role) return [`${where}: role "${id}" does not exist.`];
  if (role.phase !== phase) return [`${where}: "${role.name}" is not an ${phase} role.`];
  if (!role.slots.includes(slot)) return [`${where}: "${role.name}" is not available at ${slot}.`];
  if (!Object.values(role.weights).some((w) => w > 0)) return [`${where}: "${role.name}" has no weighted attributes.`];
  return [];
}

/** Returns problems in plain words. An empty list means the tactic is valid. */
export function validateTactic(tactic: Tactic, roles: readonly Role[]): string[] {
  const problems: string[] = [];
  if (tactic.slots.length !== 11) problems.push(`A tactic needs 11 slots, this one has ${tactic.slots.length}.`);
  if (new Set(tactic.slots.map((s) => s.id)).size !== tactic.slots.length) problems.push('Slot ids must be unique.');
  for (const [phase, key] of [['IP', 'ipSlot'], ['OOP', 'oopSlot']] as const) {
    const keepers = tactic.slots.filter((s) => s[key] === 'GK').length;
    if (keepers !== 1) problems.push(`The ${phase} formation needs exactly one goalkeeper, this one has ${keepers}.`);
  }
  for (const s of tactic.slots) {
    problems.push(...checkRole(roles, s.ipRole, 'IP', s.ipSlot, s.id), ...checkRole(roles, s.oopRole, 'OOP', s.oopSlot, s.id));
  }
  return problems;
}

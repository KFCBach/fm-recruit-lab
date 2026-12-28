import { validateTactic, type Role, type Tactic } from '@fmrl/engine';
import { tacticFileSchema } from './schemas';

/** `customRoles` are the user's own or edited roles; only the ones in use are included. */
export function exportTactic(tactic: Tactic, customRoles: readonly Role[]): string {
  const used = new Set(tactic.slots.flatMap((s) => [s.ipRole, s.oopRole]));
  return JSON.stringify({
    format: 'fm-recruit-lab/tactic', version: 1, tactic, customRoles: customRoles.filter((r) => used.has(r.id)),
  }, null, 2);
}

/** Roles in `overrides` replace base roles with the same id. */
export const mergeRoles = (base: readonly Role[], overrides: readonly Role[]): Role[] =>
  [...new Map([...base, ...overrides].map((r) => [r.id, r])).values()];

export type TacticImport =
  | { ok: true; tactic: Tactic; customRoles: Role[] }
  | { ok: false; problems: string[] };

export function importTactic(json: string, knownRoles: readonly Role[]): TacticImport {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, problems: ['This file is not valid JSON.'] };
  }
  const parsed = tacticFileSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, problems: parsed.error.issues.map((i) => `${i.path.join('.') || 'file'}: ${i.message}`) };
  }
  const { tactic, customRoles } = parsed.data;
  const problems = validateTactic(tactic, mergeRoles(knownRoles, customRoles));
  return problems.length > 0 ? { ok: false, problems } : { ok: true, tactic, customRoles };
}

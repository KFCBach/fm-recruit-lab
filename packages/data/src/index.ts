import type { AttributeDef, Role, StylePreset, Tactic } from '@fmrl/engine';
import { z } from 'zod';
import attributesJson from '../json/attributes.json';
import formationsJson from '../json/formations.json';
import rolesJson from '../json/roles.json';
import stylesJson from '../json/styles.json';
import { attributeSchema, roleFileSchema, styleSchema, tacticSchema, type seedRoleSchema } from './schemas';

export const KEY_WEIGHT = 3;
export const USEFUL_WEIGHT = 1;

const toRole = ({ key, useful, ...role }: z.infer<typeof seedRoleSchema>): Role => ({
  ...role,
  weights: Object.fromEntries([
    ...useful.map((a) => [a, USEFUL_WEIGHT] as const), ...key.map((a) => [a, KEY_WEIGHT] as const),
  ]),
});

const roleFile = roleFileSchema.parse(rolesJson);

export const ATTRIBUTES: AttributeDef[] = z.object({ attributes: z.array(attributeSchema) }).parse(attributesJson).attributes;
export const ROLES: Role[] = roleFile.roles.map(toRole);
export const ROLE_SOURCE = { status: roleFile.status, note: roleFile.note, url: roleFile.source, retrieved: roleFile.retrieved };
export const STYLES: StylePreset[] = z.object({ styles: z.array(styleSchema) }).parse(stylesJson).styles;
export const FORMATIONS: Tactic[] = z.object({ formations: z.array(tacticSchema) }).parse(formationsJson).formations;

export * from './schemas';
export * from './tacticFile';

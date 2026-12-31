import type { AttributeDef, Role, StatDef, StatPosition, StylePreset, Tactic } from '@fmrl/engine';
import { z } from 'zod';
import attributesJson from '../json/attributes.json';
import formationsJson from '../json/formations.json';
import rolesJson from '../json/roles.json';
import statsJson from '../json/stats.json';
import stylesJson from '../json/styles.json';
import { attributeSchema, roleFileSchema, statFileSchema, styleSchema, tacticSchema, type seedRoleSchema } from './schemas';

export const KEY_WEIGHT = 3;
export const USEFUL_WEIGHT = 1;

type Seed = Pick<z.infer<typeof seedRoleSchema>, 'key' | 'useful'>;
const withWeights = <T extends Seed>({ key, useful, ...rest }: T): Omit<T, keyof Seed> & Pick<Role, 'weights'> => ({
  ...rest,
  weights: Object.fromEntries([
    ...useful.map((a) => [a, USEFUL_WEIGHT] as const), ...key.map((a) => [a, KEY_WEIGHT] as const),
  ]),
});

const roleFile = roleFileSchema.parse(rolesJson);
const statFile = statFileSchema.parse(statsJson);

export const ATTRIBUTES: AttributeDef[] = z.object({ attributes: z.array(attributeSchema) }).parse(attributesJson).attributes;
export const ROLES: Role[] = roleFile.roles.map(withWeights);
/** `menu` and `column` say where FM27 lists the stat. */
export const STATS: (StatDef & { menu: string; column: string })[] = statFile.stats;
export const STAT_POSITIONS: StatPosition[] = statFile.positions.map(withWeights);
export const ROLE_SOURCE = { status: roleFile.status, note: roleFile.note, url: roleFile.source, retrieved: roleFile.retrieved };
export const STYLES: StylePreset[] = z.object({ styles: z.array(styleSchema) }).parse(stylesJson).styles;
export const FORMATIONS: Tactic[] = z.object({ formations: z.array(tacticSchema) }).parse(formationsJson).formations;

export * from './schemas';
export * from './tacticFile';

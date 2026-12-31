import { AMBITIONS, SLOTS, type AttributeDef, type EngineConfig, type Role, type StylePreset, type Tactic } from '@fmrl/engine';
import { z } from 'zod';

export const slotSchema = z.enum(SLOTS);
const id = z.string().min(1).max(200);
const points = z.number().min(0).max(1000);
const weight = z.number().min(0).max(100);
const byAmbition = z.record(z.enum(AMBITIONS), z.number().min(0).max(100));

export const attributeSchema: z.ZodType<AttributeDef> = z.object({
  id, name: id, short: id, aliases: z.array(z.string()), group: id,
});

/** File format of seeded roles: key attributes count 3, useful ones 1. */
export const seedRoleSchema = z.object({
  id, name: id, phase: z.enum(['IP', 'OOP']),
  slots: z.array(slotSchema).min(1), key: z.array(id).min(1), useful: z.array(id),
});
export const roleFileSchema = z.object({
  status: z.enum(['unverified', 'verified']),
  note: z.string(), source: z.string(), retrieved: z.string(),
  roles: z.array(seedRoleSchema),
});

export const statFileSchema = z.object({
  stats: z.array(z.object({ id, name: id, menu: id, column: id, headers: z.array(id).min(1) })),
  positions: z.array(seedRoleSchema.omit({ phase: true })),
});

export const roleSchema: z.ZodType<Role> = z.object({
  id, name: id, phase: z.enum(['IP', 'OOP']),
  slots: z.array(slotSchema).min(1), weights: z.record(id, weight),
});

export const tacticSchema: z.ZodType<Tactic> = z.object({
  id, name: id, styleId: id.nullable(),
  slots: z.array(z.object({
    id, ipSlot: slotSchema, oopSlot: slotSchema, ipRole: id, oopRole: id, ipWeight: z.number().min(0).max(1),
  })).length(11),
});

export const styleSchema: z.ZodType<StylePreset> = z.object({
  id, name: id, description: z.string(),
  ipWeightShift: z.number().min(-1).max(1), attributeMultipliers: z.record(id, weight),
});

export const configSchema: z.ZodType<EngineConfig> = z.object({
  position: z.object({
    natural: points, related: points, unrelated: points, goalkeeper: points,
    relatedSlots: z.record(slotSchema, z.array(slotSchema)),
  }),
  baseline: z.object({
    percentiles: byAmbition, poolPerClub: z.number().int().min(1).nullable(),
    minPool: z.number().int().min(1), minCoverage: z.number().min(0).max(1), fallbackMargin: byAmbition,
  }),
  need: z.object({
    backupWeight: weight, ageThreshold: z.number().min(0), agePoints: points, agePointsPerExtraYear: points,
    contractMonths: z.number().min(0), contractPoints: points,
  }),
  moneyball: z.object({ statWeight: z.number().min(0).max(1), minMinutes: z.number().min(0), priorMinutes: z.number().min(1), maxDoubt: z.number().min(0).max(100) }),
  profile: z.object({ size: z.number().int().min(1).max(20) }),
  candidates: z.object({
    uncertaintyWeight: weight, valueWeight: points, wageWeight: points, overBudgetWeight: points,
    maxCostPenalty: points, notForSalePenalty: points, unknownCostPenalty: points, depthWeight: weight,
    scoutWidth: points, scoutCoverage: z.number().min(0).max(1), topN: z.number().int().min(1).max(500),
  }),
});

/** Shared tactics carry their custom roles, so they open on another machine. */
export const tacticFileSchema = z.object({
  format: z.literal('fm-recruit-lab/tactic'), version: z.literal(1),
  tactic: tacticSchema, customRoles: z.array(roleSchema),
});

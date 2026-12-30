export const SLOTS = [
  'GK', 'DL', 'DC', 'DR', 'WBL', 'WBR', 'DM', 'ML', 'MC', 'MR', 'AML', 'AMC', 'AMR', 'ST',
] as const;
export type Slot = (typeof SLOTS)[number];

export type Phase = 'IP' | 'OOP';

/** Attribute ids are data (see packages/data), so the engine treats them as opaque keys. */
export type AttributeId = string;

export interface AttributeDef {
  id: AttributeId;
  name: string;
  short: string;
  aliases: string[];
  group: string;
}

/** A match stat and the export headers it may appear under. */
export interface StatDef {
  id: string;
  name: string;
  headers: string[];
}

/** `known: false` means unscouted: the true value may be anything from low to high. */
export interface AttributeValue {
  low: number;
  high: number;
  known: boolean;
}

export type MoneyKind = 'amount' | 'notForSale' | 'unknown';
export type PayPeriod = 'week' | 'month' | 'year';

export interface Money {
  raw: string;
  kind: MoneyKind;
  min: number | null;
  max: number | null;
  currency: string | null;
  period: PayPeriod | null;
}

export interface Player {
  uid: string;
  name: string;
  age: number | null;
  club: string | null;
  /** Without a club. False when the file has no Club column, since that says nothing. */
  freeAgent: boolean;
  division: string | null;
  nationality: string | null;
  positions: Slot[];
  positionsRaw: string;
  transferValue: Money;
  wage: Money;
  /** ISO date, yyyy-mm-dd. */
  contractExpiry: string | null;
  /** FM's wording, such as "Very Interested". Missing on files imported before it was read. */
  interest?: string | null;
  averageRating: number | null;
  attributes: Record<AttributeId, AttributeValue>;
  /** Match stats by stat id. Missing on players saved by versions before Moneyball mode. */
  stats?: Record<string, number>;
}

export interface Role {
  id: string;
  name: string;
  phase: Phase;
  slots: Slot[];
  /** Attribute weights. Anything missing counts as 0. */
  weights: Record<AttributeId, number>;
}

export interface TacticSlot {
  id: string;
  ipSlot: Slot;
  oopSlot: Slot;
  ipRole: string;
  oopRole: string;
  /** Share of the score from the in-possession role, 0-1. */
  ipWeight: number;
}

export interface Tactic {
  id: string;
  name: string;
  styleId: string | null;
  slots: TacticSlot[];
}

/** Tilts a whole tactic without editing its roles. */
export interface StylePreset {
  id: string;
  name: string;
  description: string;
  /** Added to every slot's ipWeight, then clamped to 0-1. */
  ipWeightShift: number;
  /** Multiplies the weight of attributes a role already uses. */
  attributeMultipliers: Record<AttributeId, number>;
}

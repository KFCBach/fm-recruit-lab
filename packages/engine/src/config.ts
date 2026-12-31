import type { Slot } from './types';

export const AMBITIONS = ['survive', 'midTable', 'title'] as const;
export type Ambition = (typeof AMBITIONS)[number];

/** Every weight and penalty in the engine. Fit scores and penalties are all in 0-100 fit points. */
export interface EngineConfig {
  position: {
    natural: number;
    related: number;
    unrelated: number;
    /** Goalkeeper outfield, or outfielder in goal. */
    goalkeeper: number;
    /** For each slot, the positions that count as related. */
    relatedSlots: Record<Slot, Slot[]>;
  };
  baseline: {
    percentiles: Record<Ambition, number>;
    /** Compare against each club's best N at a slot, i.e. likely starters. null = everyone. */
    poolPerClub: number | null;
    /** Below this many players the squad fallback is used. */
    minPool: number;
    /** Players with less than this share of scouted weight are left out of the pool. */
    minCoverage: number;
    /** Added to the squad average when there is no usable league export. */
    fallbackMargin: Record<Ambition, number>;
  };
  need: {
    backupWeight: number;
    ageThreshold: number;
    agePoints: number;
    agePointsPerExtraYear: number;
    contractMonths: number;
    contractPoints: number;
  };
  profile: { size: number };
  moneyball: {
    /** Share of the fit that comes from match stats in combined mode, 0-1. Attributes get the rest. */
    statWeight: number;
    /** Below this many minutes a player is not rated. */
    minMinutes: number;
    /** Minutes at which a stat counts half its own value and half the position's median. */
    priorMinutes: number;
    /** Percentile points of doubt either way, before any minutes are played. */
    maxDoubt: number;
  };
  candidates: {
    /** Penalty per point of (optimistic - pessimistic) fit. */
    uncertaintyWeight: number;
    /** Penalty for spending the whole transfer or wage budget on one player. */
    valueWeight: number;
    wageWeight: number;
    /** Extra penalty per 100% over budget. */
    overBudgetWeight: number;
    maxCostPenalty: number;
    notForSalePenalty: number;
    unknownCostPenalty: number;
    /** Weight of a gain over the current backup in the depth list. */
    depthWeight: number;
    /** "Scout further" above this fit width, or below this share of scouted weight. */
    scoutWidth: number;
    scoutCoverage: number;
    topN: number;
  };
}

export const DEFAULT_CONFIG: EngineConfig = {
  position: {
    natural: 0, related: 6, unrelated: 30, goalkeeper: 100,
    relatedSlots: {
      GK: [],
      DL: ['WBL'], DC: ['DM'], DR: ['WBR'],
      WBL: ['DL', 'ML'], WBR: ['DR', 'MR'],
      DM: ['MC', 'DC'],
      ML: ['AML', 'WBL'], MC: ['DM', 'AMC'], MR: ['AMR', 'WBR'],
      AML: ['ML', 'AMR'], AMC: ['MC', 'ST'], AMR: ['MR', 'AML'],
      ST: ['AMC'],
    },
  },
  baseline: {
    percentiles: { survive: 40, midTable: 60, title: 80 },
    poolPerClub: 2, minPool: 12, minCoverage: 0.5,
    fallbackMargin: { survive: 0, midTable: 3, title: 7 },
  },
  need: {
    backupWeight: 0.3, ageThreshold: 31, agePoints: 3, agePointsPerExtraYear: 1,
    contractMonths: 12, contractPoints: 4,
  },
  profile: { size: 6 },
  moneyball: { statWeight: 0.4, minMinutes: 90, priorMinutes: 270, maxDoubt: 40 },
  candidates: {
    uncertaintyWeight: 0.15, valueWeight: 3, wageWeight: 3, overBudgetWeight: 20,
    maxCostPenalty: 30, notForSalePenalty: 5, unknownCostPenalty: 2, depthWeight: 0.3,
    scoutWidth: 15, scoutCoverage: 0.75, topN: 10,
  },
};

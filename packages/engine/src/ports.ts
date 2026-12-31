import type { EngineConfig, Ambition } from './config';
import type { ParseReport } from './parse/parseExport';
import type { Budget } from './score/candidates';
import type { Player, Role, Tactic } from './types';

/**
 * The seam for a future backend. The engine never calls these; apps implement them.
 * Today: IndexedDB and file upload. Later: an API with accounts and shared templates.
 */

export type DatasetKind = 'squad' | 'league' | 'shortlist';

export interface Dataset {
  id: DatasetKind;
  fileName: string;
  players: Player[];
  report: ParseReport;
}

/** A player the user marked to follow up in the game. Kept here so it outlives the imported files. */
export interface TrackedPlayer { uid: string; name: string; detail: string; list: 'scouting' | 'trial' }

export interface Settings {
  /** Rate players on scouted attributes, on match stats alone, or on both. */
  mode: 'scouted' | 'moneyball' | 'combined';
  ambition: Ambition;
  budget: Budget;
  gameDate: string | null;
  activeTacticId: string | null;
  tracked: TrackedPlayer[];
  config: EngineConfig;
}

export interface Collection<T extends { id: string }> {
  list(): Promise<T[]>;
  put(item: T): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface Storage {
  tactics: Collection<Tactic>;
  /** User-made or edited roles. An id that matches a seeded role overrides it. */
  roles: Collection<Role>;
  datasets: Collection<Dataset>;
  loadSettings(): Promise<Settings | null>;
  saveSettings(settings: Settings): Promise<void>;
}

/** Where export text comes from: a dropped file, a path on disk or, later, a server. */
export interface DataSource {
  load(): Promise<{ fileName: string; text: string }>;
}

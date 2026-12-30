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
  importedAt: string;
  players: Player[];
  report: ParseReport;
}

export interface Settings {
  /** Rate players on scouted attributes or on match stats alone. */
  mode: 'scouted' | 'moneyball';
  ambition: Ambition;
  budget: Budget;
  currency: string;
  gameDate: string | null;
  activeTacticId: string | null;
  config: EngineConfig;
}

export interface Collection<T extends { id: string }> {
  list(): Promise<T[]>;
  get(id: string): Promise<T | null>;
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

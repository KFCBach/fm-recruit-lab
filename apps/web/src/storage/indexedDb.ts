import { configSchema, roleSchema, tacticSchema } from '@fmrl/data';
import { AMBITIONS, DEFAULT_CONFIG, type Collection, type Dataset, type Role, type Settings, type Storage, type Tactic } from '@fmrl/engine';
import { MODE_TEXT } from '../ui/format';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

interface Schema extends DBSchema {
  tactics: { key: string; value: Tactic };
  roles: { key: string; value: Role };
  datasets: { key: string; value: Dataset };
  settings: { key: string; value: Settings };
}
type StoreName = 'tactics' | 'roles' | 'datasets';
type Database = IDBPDatabase<Schema>;

export const DEFAULT_SETTINGS: Settings = {
  mode: 'scouted', ambition: 'midTable', budget: { transfer: null, weeklyWage: null }, gameDate: null,
  activeTacticId: null, tracked: [], config: DEFAULT_CONFIG,
};

/** Data saved by an older version of the app may not fit any more, so it is checked when read. */
function repairSettings(saved: Settings): Settings {
  const sections = Object.entries(DEFAULT_CONFIG).map(([key, defaults]) =>
    [key, { ...defaults, ...saved.config?.[key as keyof typeof DEFAULT_CONFIG] }]);
  const config = configSchema.safeParse(Object.fromEntries(sections));
  return {
    ...DEFAULT_SETTINGS, ...saved,
    ambition: AMBITIONS.includes(saved.ambition) ? saved.ambition : DEFAULT_SETTINGS.ambition,
    mode: saved.mode in MODE_TEXT ? saved.mode : 'scouted',
    config: config.success ? config.data : DEFAULT_CONFIG,
  };
}

function collection<T extends { id: string }>(
  db: Database, name: StoreName, isValid: (item: unknown) => item is T,
): Collection<T> {
  return {
    list: async () => ((await db.getAll(name)) as unknown[]).filter(isValid),
    put: async (item) => {
      const change = db.transaction(name, 'readwrite');
      const saved = change.store.put(item as unknown as Schema[StoreName]['value']);
      // Without this the save waits for the page to be idle, and is lost if the page closes first.
      change.commit();
      await Promise.all([saved, change.done]);
    },
    remove: (id) => db.delete(name, id),
  };
}

const isTactic = (x: unknown): x is Tactic => tacticSchema.safeParse(x).success;
const isRole = (x: unknown): x is Role => roleSchema.safeParse(x).success;
const isDataset = (x: unknown): x is Dataset =>
  typeof x === 'object' && x !== null && 'players' in x && Array.isArray(x.players) && 'report' in x;

export async function openIndexedDbStorage(name = 'fm-recruit-lab'): Promise<Storage> {
  const db = await openDB<Schema>(name, 1, {
    upgrade(database) {
      for (const store of ['tactics', 'roles', 'datasets'] as const) database.createObjectStore(store, { keyPath: 'id' });
      database.createObjectStore('settings');
    },
  });
  return {
    tactics: collection(db, 'tactics', isTactic),
    roles: collection(db, 'roles', isRole),
    datasets: collection(db, 'datasets', isDataset),
    loadSettings: async () => {
      const saved = await db.get('settings', 'main');
      return saved ? repairSettings(saved) : null;
    },
    saveSettings: async (settings) => {
      const change = db.transaction('settings', 'readwrite');
      const saved = change.store.put(settings, 'main');
      change.commit();
      await Promise.all([saved, change.done]);
    },
  };
}

import type { Collection, Dataset, Role, Settings, Storage, Tactic } from '@fmrl/engine';

function collection<T extends { id: string }>(): Collection<T> {
  const items = new Map<string, T>();
  return {
    list: async () => [...items.values()],
    get: async (id) => items.get(id) ?? null,
    put: async (item) => { items.set(item.id, item); },
    remove: async (id) => { items.delete(id); },
  };
}

/** Used when the browser blocks IndexedDB, for example in some private windows. */
export function memoryStorage(): Storage {
  let settings: Settings | null = null;
  return {
    tactics: collection<Tactic>(), roles: collection<Role>(), datasets: collection<Dataset>(),
    loadSettings: async () => settings,
    saveSettings: async (next) => { settings = next; },
  };
}

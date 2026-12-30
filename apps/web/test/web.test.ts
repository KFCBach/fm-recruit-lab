import 'fake-indexeddb/auto';
import { FORMATIONS, ROLES } from '@fmrl/data';
import { DEFAULT_CONFIG, validateTactic, type Tactic } from '@fmrl/engine';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, openIndexedDbStorage } from '../src/storage/indexedDb';
import { memoryStorage } from '../src/storage/memory';
import { copyTactic, moveSlot, pitchPositions, slotLabels } from '../src/tactics';

describe.each([['IndexedDB', () => openIndexedDbStorage('basic')], ['memory', async () => memoryStorage()]])('%s storage', (_, open) => {
  it('saves, lists, reads and removes', async () => {
    const storage = await open();
    const tactic = copyTactic(FORMATIONS[0]!);
    await storage.tactics.put(tactic);
    expect(await storage.tactics.get(tactic.id)).toEqual(tactic);
    expect(await storage.tactics.list()).toEqual([tactic]);
    await storage.tactics.remove(tactic.id);
    expect(await storage.tactics.get(tactic.id)).toBeNull();
    expect(await storage.loadSettings()).toBeNull();
    await storage.saveSettings(DEFAULT_SETTINGS);
    expect(await storage.loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

it('skips damaged records and repairs outdated settings', async () => {
  const storage = await openIndexedDbStorage('old');
  const raw = await openDB('old', 1);
  await raw.put('tactics', { id: 'broken', slots: [] });
  await raw.put('settings', { ambition: 'gone', currency: '£', config: { need: {} } }, 'main');
  const older: Partial<typeof DEFAULT_CONFIG> = { ...DEFAULT_CONFIG, profile: { size: 4 } };
  delete older.moneyball;
  expect(await storage.tactics.list()).toEqual([]);
  expect(await storage.loadSettings()).toMatchObject({ mode: 'scouted', ambition: 'midTable', currency: '£', config: DEFAULT_CONFIG });
  await raw.put('settings', { ambition: 'title', config: older }, 'main');
  expect((await storage.loadSettings())?.config).toEqual({ ...DEFAULT_CONFIG, profile: { size: 4 } });
});

describe('tactics', () => {
  it('copies get their own id', () => expect(copyTactic(FORMATIONS[0]!).id).not.toBe(FORMATIONS[0]!.id));
  it('moving a slot always leaves an allowed role', () => {
    const tactic = FORMATIONS[0]!;
    const moved: Tactic = { ...tactic, slots: tactic.slots.map((s) => (s.id === 'ST' ? moveSlot(moveSlot(s, 'IP', 'AMC', ROLES), 'OOP', 'MC', ROLES) : s)) };
    expect(moved.slots.at(-1)).toMatchObject({ ipSlot: 'AMC', oopSlot: 'MC' });
    expect(validateTactic(moved, ROLES)).toEqual([]);
  });
  it('numbers shared positions', () => expect(slotLabels(FORMATIONS[0]!)).toMatchObject({ GK: 'GK', DCL: 'DC 1', DCR: 'DC 2' }));
  it.each(FORMATIONS.map((f) => [f.id, f] as const))('%s fits on the pitch without overlaps', (_, f) => {
    for (const phase of ['IP', 'OOP'] as const) {
      const spots = Object.values(pitchPositions(f, phase));
      for (const [i, a] of spots.entries()) {
        expect(a.x).toBeGreaterThanOrEqual(11);
        expect(a.x).toBeLessThanOrEqual(89);
        for (const b of spots.slice(i + 1)) expect(Math.abs(a.x - b.x) >= 22 || Math.abs(a.y - b.y) >= 10).toBe(true);
      }
    }
  });
});

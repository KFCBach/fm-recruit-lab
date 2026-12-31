import { mergeRoles, ROLES, STYLES } from '@fmrl/data';
import {
  NO_FILTER, validateTactic, type Analysis, type CandidateFilter, type Dataset, type DatasetKind, type DataSource, type Role,
  type Settings, type Storage, type Tactic,
} from '@fmrl/engine';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, openIndexedDbStorage } from './storage/indexedDb';
import { memoryStorage } from './storage/memory';
import { defaultTactic, withoutRole } from './tactics';
import { EngineClient } from './worker/client';

type Datasets = Partial<Record<DatasetKind, Dataset>>;

export interface AppState {
  datasets: Datasets;
  tactics: Tactic[];
  tactic: Tactic;
  tacticProblems: string[];
  /** Seeded roles with the user's edits and additions applied. */
  roles: Role[];
  customRoles: Role[];
  settings: Settings;
  /** As written in the imported files, or empty. */
  currency: string;
  filter: CandidateFilter;
  analysis: Analysis | null;
  analysing: boolean;
  analysisError: string | null;
  notice: string | null;
  importData(kind: DatasetKind, source: DataSource): Promise<void>;
  removeData(kind: DatasetKind): void;
  selectTactic(id: string): void;
  saveTactic(tactic: Tactic): void;
  removeTactic(id: string): void;
  saveRole(role: Role): void;
  removeRole(id: string): void;
  updateSettings(change: Partial<Settings>): void;
  setFilter(filter: CandidateFilter): void;
  setNotice(text: string | null): void;
}

const Context = createContext<AppState | null>(null);

export function useApp(): AppState {
  const state = useContext(Context);
  if (!state) throw new Error('useApp needs AppProvider');
  return state;
}

interface Loaded { storage: Storage; datasets: Datasets; tactics: Tactic[]; roles: Role[]; settings: Settings; notice: string | null }

async function readAll(storage: Storage, notice: string | null): Promise<Loaded> {
  const [datasets, saved, roles, settings] = await Promise.all([
    storage.datasets.list(), storage.tactics.list(), storage.roles.list(), storage.loadSettings(),
  ]);
  const tactics = saved.length > 0 ? saved : [defaultTactic()];
  if (saved.length === 0) await storage.tactics.put(tactics[0]!);
  return { storage, tactics, roles, notice, settings: settings ?? DEFAULT_SETTINGS, datasets: Object.fromEntries(datasets.map((d) => [d.id, d])) };
}

async function load(): Promise<Loaded> {
  try {
    return await readAll(await openIndexedDbStorage(), null);
  } catch {
    return readAll(memoryStorage(), 'This browser is blocking storage, so your data will be lost when you close the page.');
  }
}

let loading: Promise<Loaded> | null = null;
const engine = new EngineClient();

export function AppProvider({ children }: { children: ReactNode }): ReactNode {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => { void (loading ??= load()).then(setLoaded); }, []);
  if (!loaded) return <p className="p-8 text-muted">Loading your data…</p>;
  return <Ready initial={loaded}>{children}</Ready>;
}

const upsert = <T extends { id: string }>(list: readonly T[], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];

function useAnalysis(
  datasets: Datasets, tactic: Tactic, roles: Role[], settings: Settings, filter: CandidateFilter,
  valid: boolean,
): Pick<AppState, 'analysis' | 'analysing' | 'analysisError'> {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analysing, setAnalysing] = useState(false);
  const [analysisError, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const { squad, league, shortlist } = datasets;
  useEffect(() => engine.setPlayers('squad', squad?.players ?? []), [squad]);
  useEffect(() => engine.setPlayers('league', league?.players ?? []), [league]);
  useEffect(() => engine.setPlayers('shortlist', shortlist?.players ?? []), [shortlist]);

  const { mode, ambition, budget, gameDate, config } = settings;
  useEffect(() => {
    const run = ++latest.current;
    if (!squad || !valid) {
      setAnalysis(null);
      setAnalysing(false);
      return undefined;
    }
    setAnalysing(true);
    const timer = setTimeout(() => {
      engine.analyse({ mode, tactic, roles, styles: STYLES, ambition, budget, gameDate, config, filter }).then(
        (result) => { if (run === latest.current) { setError(null); setAnalysis(result); setAnalysing(false); } },
        (error: Error) => { if (run === latest.current) { setAnalysis(null); setAnalysing(false); setError(error.message); } },
      );
    }, 120);
    return () => clearTimeout(timer);
  }, [squad, league, shortlist, tactic, roles, mode, ambition, budget, gameDate, config, filter, valid]);
  return { analysis, analysing, analysisError };
}

function Ready({ initial, children }: { initial: Loaded; children: ReactNode }): ReactNode {
  const { storage } = initial;
  const [datasets, setDatasets] = useState(initial.datasets);
  const [tactics, setTactics] = useState(initial.tactics);
  const [customRoles, setCustomRoles] = useState(initial.roles);
  const [settings, setSettings] = useState(initial.settings);
  const [filter, setFilter] = useState<CandidateFilter>(NO_FILTER);
  const [notice, setNotice] = useState(initial.notice);

  const persist = useCallback((work: Promise<void>) => {
    work.catch(() => setNotice('Your browser could not save the last change. It may be out of storage space.'));
  }, []);

  const roles = useMemo(() => mergeRoles(ROLES, customRoles), [customRoles]);
  const tactic = tactics.find((t) => t.id === settings.activeTacticId) ?? tactics[0]!;
  const tacticProblems = useMemo(() => validateTactic(tactic, roles), [tactic, roles]);
  const { analysis, analysing, analysisError } = useAnalysis(datasets, tactic, roles, settings, filter, tacticProblems.length === 0);

  const currency = useMemo(() => {
    for (const p of Object.values(datasets).flatMap((d) => d?.players ?? [])) {
      const found = p.transferValue.currency ?? p.wage.currency;
      if (found) return found;
    }
    return '';
  }, [datasets]);

  const updateSettings = (change: Partial<Settings>): void => {
    const next = { ...settings, ...change };
    setSettings(next);
    persist(storage.saveSettings(next));
  };

  const value: AppState = {
    datasets, tactics, tactic, tacticProblems, roles, customRoles, settings, currency, filter, analysis, analysing, analysisError, notice,
    importData: async (kind, source) => {
      const { fileName, text } = await source.load();
      const { players, report } = await engine.parse(text);
      if (players.length === 0) throw new Error(`${fileName}: ${report.warnings.join(' ') || 'No players found.'}`);
      const dataset: Dataset = { id: kind, fileName, players, report };
      setDatasets((d) => ({ ...d, [kind]: dataset }));
      persist(storage.datasets.put(dataset));
    },
    removeData: (kind) => {
      setDatasets((d) => ({ ...d, [kind]: undefined }));
      persist(storage.datasets.remove(kind));
    },
    selectTactic: (id) => updateSettings({ activeTacticId: id }),
    saveTactic: (item) => {
      setTactics((list) => upsert(list, item));
      persist(storage.tactics.put(item));
      if (item.id !== tactic.id) updateSettings({ activeTacticId: item.id });
    },
    removeTactic: (id) => {
      const left = tactics.filter((t) => t.id !== id);
      const next = left.length > 0 ? left : [defaultTactic()];
      setTactics(next);
      persist(storage.tactics.remove(id));
      if (left.length === 0) persist(storage.tactics.put(next[0]!));
      updateSettings({ activeTacticId: next[0]!.id });
    },
    saveRole: (role) => {
      setCustomRoles((list) => upsert(list, role));
      persist(storage.roles.put(role));
    },
    removeRole: (id) => {
      const left = customRoles.filter((r) => r.id !== id);
      const next = tactics.map((t) => withoutRole(t, id, mergeRoles(ROLES, left)));
      setCustomRoles(left);
      setTactics(next);
      next.filter((t, i) => t !== tactics[i]).forEach((t) => persist(storage.tactics.put(t)));
      persist(storage.roles.remove(id));
    },
    updateSettings, setFilter, setNotice,
  };
  return <Context value={value}>{children}</Context>;
}

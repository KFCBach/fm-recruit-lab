import type { DatasetKind, DataSource } from '@fmrl/engine';

export const fileSource = (file: File): DataSource => ({
  load: async () => ({ fileName: file.name, text: await file.text() }),
});

const SAMPLES: Record<DatasetKind, () => Promise<{ default: string }>> = {
  squad: () => import('../../../../fixtures/squad.csv?raw'),
  league: () => import('../../../../fixtures/league.csv?raw'),
  shortlist: () => import('../../../../fixtures/shortlist.csv?raw'),
};

/** Invented players, so the app can be tried without the game. */
export const sampleSource = (kind: DatasetKind): DataSource => ({
  load: async () => ({ fileName: `sample ${kind}.csv`, text: (await SAMPLES[kind]()).default }),
});

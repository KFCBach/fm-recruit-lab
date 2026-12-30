import type { Analysis, AnalysisInput, DatasetKind, ParseResult, Player, Settings } from '@fmrl/engine';

/** The worker keeps the players, so moving a slider does not copy thousands of them again. */
export type AnalysisRequest = Omit<AnalysisInput, DatasetKind> & Pick<Settings, 'mode'>;

export type Request =
  | { type: 'parse'; id: number; text: string }
  | { type: 'players'; kind: DatasetKind; players: Player[] }
  | { type: 'analyse'; id: number; request: AnalysisRequest };

export type Reply =
  | { type: 'parsed'; id: number; result: ParseResult }
  | { type: 'analysed'; id: number; result: Analysis }
  | { type: 'failed'; id: number; message: string };

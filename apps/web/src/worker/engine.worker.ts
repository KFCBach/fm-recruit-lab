import { ATTRIBUTES, STAT_POSITIONS, STATS } from '@fmrl/data';
import { analyse, analyseCombined, analyseMoneyball, parseExport, type DatasetKind, type Player } from '@fmrl/engine';
import type { Reply, Request } from './protocol';

const players: Record<DatasetKind, Player[]> = { squad: [], league: [], shortlist: [] };

function handle(message: Request): Reply | null {
  switch (message.type) {
    case 'players':
      players[message.kind] = message.players;
      return null;
    case 'parse':
      return { type: 'parsed', id: message.id, result: parseExport(message.text, { attributes: ATTRIBUTES, stats: STATS }) };
    case 'analyse': {
      const { mode, ...request } = message.request;
      const input = { ...request, ...players };
      const result = mode === 'moneyball' ? analyseMoneyball(input, STATS, STAT_POSITIONS)
        : mode === 'combined' ? analyseCombined(input, STAT_POSITIONS) : analyse(input);
      return { type: 'analysed', id: message.id, result };
    }
  }
}

self.onmessage = (event: MessageEvent<Request>) => {
  let reply: Reply | null;
  try {
    reply = handle(event.data);
  } catch (error) {
    if (event.data.type === 'players') return;
    reply = { type: 'failed', id: event.data.id, message: error instanceof Error ? error.message : String(error) };
  }
  if (reply) self.postMessage(reply);
};

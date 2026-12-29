import type { Analysis, DatasetKind, ParseResult, Player } from '@fmrl/engine';
import type { AnalysisRequest, Reply, Request } from './protocol';

interface Pending { resolve: (reply: Reply) => void; reject: (error: Error) => void }

export class EngineClient {
  private readonly worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;

  constructor() {
    this.worker.onmessage = (event: MessageEvent<Reply>) => this.settle(event.data);
    this.worker.onerror = () => {
      this.pending.forEach((p) => p.reject(new Error('The scoring engine stopped. Reload the page.')));
      this.pending.clear();
    };
  }

  setPlayers(kind: DatasetKind, players: Player[]): void {
    this.send({ type: 'players', kind, players });
  }

  async parse(text: string): Promise<ParseResult> {
    const reply = await this.ask((id) => ({ type: 'parse', id, text }));
    if (reply.type !== 'parsed') throw new Error('Unexpected reply');
    return reply.result;
  }

  async analyse(request: AnalysisRequest): Promise<Analysis> {
    const reply = await this.ask((id) => ({ type: 'analyse', id, request }));
    if (reply.type !== 'analysed') throw new Error('Unexpected reply');
    return reply.result;
  }

  private send(message: Request): void {
    this.worker.postMessage(message);
  }

  private ask(build: (id: number) => Request): Promise<Reply> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.send(build(id));
    });
  }

  private settle(reply: Reply): void {
    const waiting = this.pending.get(reply.id);
    this.pending.delete(reply.id);
    if (reply.type === 'failed') waiting?.reject(new Error(reply.message));
    else waiting?.resolve(reply);
  }
}

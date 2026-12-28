import { pickNextAiCommand, type AiCommandOptions } from './index';
import type { Command, GameState } from '../core/types';

export interface AiWorkerRequest {
  readonly id: number;
  readonly state: GameState;
  readonly playerIndex: number;
  readonly options?: AiCommandOptions;
}

export interface AiWorkerResponse {
  readonly id: number;
  readonly command?: Command;
  readonly elapsedMs: number;
  readonly error?: string;
}

const workerScope = self as unknown as {
  onmessage: ((ev: MessageEvent<AiWorkerRequest>) => void) | null;
  postMessage: (msg: AiWorkerResponse) => void;
};

workerScope.onmessage = (ev: MessageEvent<AiWorkerRequest>) => {
  const { id, state, playerIndex, options } = ev.data;
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const command = pickNextAiCommand(state, playerIndex, options);
    const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
    workerScope.postMessage({
      id,
      command,
      elapsedMs: Math.max(0, Math.round(ended - started))
    });
  } catch (err) {
    const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
    workerScope.postMessage({
      id,
      elapsedMs: Math.max(0, Math.round(ended - started)),
      error: err instanceof Error ? err.message : String(err)
    });
  }
};

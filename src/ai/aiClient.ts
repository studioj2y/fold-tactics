import type { Command, DifficultyId, GameState } from '../core/types';
import { pickNextAiCommand, type AiCommandOptions } from './index';
import type { AiWorkerRequest, AiWorkerResponse } from './aiWorker';

export interface AiWorkerResult {
  readonly command: Command;
  readonly elapsedMs: number;
  readonly usedWorker: boolean;
}

interface PendingJob {
  readonly resolve: (res: AiWorkerResult) => void;
  readonly reject: (err: Error) => void;
}

/**
 * 浏览器端 Web Worker 异步战术 AI 客户端；在 Node/无 Worker 环境下自动平滑回退同步求解。
 */
export class AiWorkerClient {
  private worker: Worker | null = null;
  private workerFailed = false;
  private nextId = 1;
  private readonly pending = new Map<number, PendingJob>();

  private ensureWorker(): Worker | null {
    if (this.worker) {
      return this.worker;
    }
    if (this.workerFailed || typeof Worker === 'undefined') {
      return null;
    }
    try {
      const worker = new Worker(new URL('./aiWorker.ts', import.meta.url), {
        type: 'module'
      });
      worker.onmessage = (ev: MessageEvent<AiWorkerResponse>) => {
        const msg = ev.data;
        const job = this.pending.get(msg.id);
        if (!job) {
          return;
        }
        this.pending.delete(msg.id);
        if (msg.error || !msg.command) {
          job.reject(new Error(msg.error ?? 'AI worker returned empty command'));
        } else {
          job.resolve({
            command: msg.command,
            elapsedMs: msg.elapsedMs,
            usedWorker: true
          });
        }
      };
      worker.onerror = () => {
        this.workerFailed = true;
        this.worker?.terminate();
        this.worker = null;
        for (const [, job] of this.pending) {
          job.reject(new Error('AI worker crashed'));
        }
        this.pending.clear();
      };
      this.worker = worker;
      return worker;
    } catch {
      this.workerFailed = true;
      return null;
    }
  }

  public async computeNextCommand(
    state: GameState,
    playerIndex: number,
    difficulty?: DifficultyId
  ): Promise<AiWorkerResult> {
    const options: AiCommandOptions | undefined = difficulty ? { difficulty } : undefined;
    const worker = this.ensureWorker();
    if (!worker) {
      const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const command = pickNextAiCommand(state, playerIndex, options);
      const ended = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return {
        command,
        elapsedMs: Math.max(0, Math.round(ended - started)),
        usedWorker: false
      };
    }

    const id = this.nextId++;
    return new Promise<AiWorkerResult>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const payload: AiWorkerRequest = { id, state, playerIndex, options };
      try {
        worker.postMessage(payload);
      } catch {
        this.pending.delete(id);
        this.workerFailed = true;
        const command = pickNextAiCommand(state, playerIndex, options);
        resolve({ command, elapsedMs: 0, usedWorker: false });
      }
    });
  }

  public cancelPending(): void {
    this.pending.clear();
  }

  public dispose(): void {
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
}

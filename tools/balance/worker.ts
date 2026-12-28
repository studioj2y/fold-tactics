import { parentPort, workerData } from 'node:worker_threads';
import { runSingleBalanceMatch, type SimMatchConfig, type SimMatchResult } from './runner';

const jobs = (workerData as { jobs: readonly SimMatchConfig[] }).jobs;
const results: SimMatchResult[] = [];
for (let i = 0; i < jobs.length; i++) {
  results.push(runSingleBalanceMatch(jobs[i]!));
  if ((i + 1) % 5 === 0) {
    parentPort?.postMessage({ type: 'progress', delta: 5 });
  }
}
const rem = jobs.length % 5;
if (rem > 0) {
  parentPort?.postMessage({ type: 'progress', delta: rem });
}
parentPort?.postMessage({ type: 'done', results });

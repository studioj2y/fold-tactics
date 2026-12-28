import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { build as esbuildBuild } from 'esbuild';
import { SKIRMISH_MAPS } from '../../src/data/maps';
import { BALANCE_ARENA_MAPS } from './arenas';
import {
  buildBalanceSchedule,
  runSingleBalanceMatch,
  summarizeBalanceResults,
  type SimMatchConfig,
  type SimMatchResult
} from './runner';

function parseArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

async function runParallel(
  schedule: readonly SimMatchConfig[],
  workerCount: number
): Promise<SimMatchResult[]> {
  if (workerCount <= 1 || schedule.length < 16) {
    return schedule.map((cfg) => runSingleBalanceMatch(cfg));
  }

  const cacheDir = path.resolve(process.cwd(), 'node_modules/.cache/fold-balance');
  fs.mkdirSync(cacheDir, { recursive: true });
  const workerBundle = path.join(cacheDir, 'worker.mjs');

  await esbuildBuild({
    entryPoints: [path.resolve(process.cwd(), 'tools/balance/worker.ts')],
    outfile: workerBundle,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    logLevel: 'silent'
  });

  const chunks: SimMatchConfig[][] = Array.from({ length: workerCount }, () => []);
  for (let i = 0; i < schedule.length; i++) {
    chunks[i % workerCount]!.push(schedule[i]!);
  }

  let completed = 0;
  const started = Date.now();
  const allResults: SimMatchResult[] = [];
  let nextPrintAt = 100;

  await Promise.all(
    chunks
      .filter((c) => c.length > 0)
      .map(
        (jobs) =>
          new Promise<void>((resolve, reject) => {
            const w = new Worker(workerBundle, { workerData: { jobs } });
            w.on('message', (msg: { type: string; delta?: number; results?: SimMatchResult[] }) => {
              if (msg.type === 'progress' && msg.delta) {
                completed += msg.delta;
                if (completed >= nextPrintAt || completed >= schedule.length) {
                  nextPrintAt = Math.min(schedule.length, Math.floor(completed / 100) * 100 + 100);
                  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
                  process.stdout.write(
                    `[balance:sim] ${Math.min(completed, schedule.length)}/${schedule.length} matches (${elapsed}s)\n`
                  );
                }
              } else if (msg.type === 'done' && msg.results) {
                allResults.push(...msg.results);
              }
            });
            w.on('error', reject);
            w.on('exit', (code) => {
              if (code === 0) resolve();
              else reject(new Error(`Balance worker exited with code ${code}`));
            });
          })
      )
  );

  return allResults;
}

async function main(): Promise<void> {
  const totalMatches = Math.max(2, Number(parseArg('matches', '1000')) || 1000);
  const maxDays = Math.max(6, Number(parseArg('max-days', '8')) || 8);
  const defaultWorkers = Math.max(1, Math.min(8, os.cpus().length - 1));
  const workers = Math.max(1, Number(parseArg('workers', String(defaultWorkers))) || defaultWorkers);
  const jsonOut = parseArg('json-out', '');
  const mapFilter = parseArg('maps', 'arenas');

  const selectedMaps =
    mapFilter === 'arenas'
      ? BALANCE_ARENA_MAPS
      : mapFilter === 'skirmish'
        ? SKIRMISH_MAPS
        : SKIRMISH_MAPS.filter((m) => mapFilter.split(',').includes(m.id));
  const maps = selectedMaps.length > 0 ? selectedMaps : BALANCE_ARENA_MAPS;

  const schedule = buildBalanceSchedule(totalMatches, maps, undefined, maxDays);
  const started = Date.now();
  console.log(
    `[balance:sim] Starting ${schedule.length} deterministic AI-vs-AI matches across ${maps.length} maps (${workers} workers, maxDays=${maxDays})...`
  );
  const results = await runParallel(schedule, workers);
  const totalSec = ((Date.now() - started) / 1000).toFixed(1);

  const report = summarizeBalanceResults(results);
  console.log(`\n=== Foldout Tactics Balance Regression Report (${totalSec}s) ===`);
  console.log(
    `Matches: ${report.totalMatches} | Avg Days: ${report.avgDays} | P0 WinRate: ${report.p0WinRate}% | Avg Powers: ${report.avgPowersPerMatch}/match | Avg Tags: ${report.avgTagsPerMatch}/match`
  );
  console.log('\nCO Win Rates (Target Band: 46% - 54%):');
  for (const row of report.coRows) {
    const flag = row.winRate < 46 || row.winRate > 54 ? ' [!]' : ' [OK]';
    console.log(
      `  ${row.coId.padEnd(9)} ${String(row.winRate).padStart(6)}% (${row.wins}/${row.games})  P0:${row.p0WinRate}%  P1:${row.p1WinRate}%${flag}`
    );
  }
  console.log('\nUnit Build Totals:');
  console.log(
    Object.entries(report.unitBuildCounts)
      .map(([k, v]) => `${k}:${v}`)
      .join('  ')
  );
  console.log(`Outliers outside [46%, 54%]: ${report.outliers.length}`);

  if (jsonOut) {
    const outPath = path.resolve(process.cwd(), jsonOut);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(`Saved JSON report to ${outPath}`);
  }
}

void main();

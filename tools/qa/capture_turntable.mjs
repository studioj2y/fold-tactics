#!/usr/bin/env node
/**
 * Foldout Tactics — Headless Turntable & Biome Capture Driver (P3.4)
 *
 * Drives the built-in `/?view=turntable&staticMotion=1` and `/?view=diorama&biome=...`
 * studio modes via Playwright (`@playwright/test`) so `tools/qa/ab_sheet.py` can stitch
 * 27-model 3-angle contact sheets and 6-biome desk-wash galleries in a single browser session.
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');

const DEFAULT_FACTION_BY_ID = {
  hq: 'azure',
  factory: 'crimson',
  airport: 'amber',
  com_tower: 'verdant',
  city: 'crimson',
  INF: 'crimson',
  EXO: 'amber',
  SCT: 'azure',
  SUP: 'amber',
  LT: 'crimson',
  HOV: 'azure',
  WLK: 'crimson',
  LEV: 'soot',
  HOW: 'verdant',
  KAT: 'crimson',
  FLK: 'verdant',
  GUN: 'azure'
};

const BIOME_IDS = ['default', 'verdant', 'azure', 'amber', 'crimson', 'soot'];

function parseArgs(argv) {
  const opts = {
    url: '',
    out: path.join(ROOT_DIR, 'artifacts', 'visual-qa', 'turntable'),
    mode: 'models',
    angles: ['front', 'top', 'macro'],
    filter: [],
    width: 360,
    height: 270,
    port: 4189
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--url' && argv[i + 1]) opts.url = argv[++i];
    else if (a === '--out' && argv[i + 1]) opts.out = path.resolve(argv[++i]);
    else if (a === '--mode' && argv[i + 1]) opts.mode = argv[++i];
    else if (a === '--angles' && argv[i + 1]) {
      opts.angles = argv[++i]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (a === '--filter' && argv[i + 1]) {
      opts.filter = argv[++i]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (a === '--width' && argv[i + 1]) opts.width = Number(argv[++i]) || 360;
    else if (a === '--height' && argv[i + 1]) opts.height = Number(argv[++i]) || 270;
    else if (a === '--port' && argv[i + 1]) opts.port = Number(argv[++i]) || 4189;
  }
  return opts;
}

async function waitForHttpReady(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timed out waiting for Vite server at ${url}`);
}

function startViteServer(port) {
  const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  const child = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  return child;
}

async function launchBrowser() {
  const launchOpts = {
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  };
  if (process.platform === 'win32') {
    try {
      return await chromium.launch({ ...launchOpts, channel: 'msedge' });
    } catch {
      return await chromium.launch(launchOpts);
    }
  }
  return await chromium.launch(launchOpts);
}

async function waitRenderedFrames(page, deltaFrames = 2, timeoutMs = 45000) {
  const base = await page.evaluate(() => Number(window.__IRONSTACK_FRAMES__ ?? 0));
  await page.waitForFunction(
    (target) => Number(window.__IRONSTACK_FRAMES__ ?? 0) >= target,
    base + deltaFrames,
    { timeout: timeoutMs }
  );
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  fs.mkdirSync(opts.out, { recursive: true });

  let serverProc = null;
  let baseUrl = opts.url;
  if (!baseUrl) {
    serverProc = startViteServer(opts.port);
    baseUrl = `http://127.0.0.1:${opts.port}`;
    await waitForHttpReady(baseUrl);
  }

  let browser = null;
  try {
    browser = await launchBrowser();
    const page = await browser.newPage({
      viewport: { width: opts.width, height: opts.height }
    });
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    const entries = [];

    if (opts.mode === 'biomes') {
      const selectedBiomes =
        opts.filter.length > 0 ? BIOME_IDS.filter((b) => opts.filter.includes(b)) : BIOME_IDS;
      for (const biome of selectedBiomes) {
        await page.goto(`${baseUrl}/?view=diorama&staticMotion=1&biome=${biome}`, {
          waitUntil: 'domcontentloaded'
        });
        await waitRenderedFrames(page, 4, 60000);
        const filename = `biome__${biome}.png`;
        await page.screenshot({ path: path.join(opts.out, filename) });
        entries.push({ category: 'biome', id: biome, angle: 'diorama', faction: 'neutral', file: filename });
      }
    } else {
      await page.goto(`${baseUrl}/?view=turntable&staticMotion=1`, {
        waitUntil: 'domcontentloaded'
      });
      await page.waitForFunction(() => Boolean(window.__FOLD_TURNTABLE__), null, { timeout: 60000 });
      await waitRenderedFrames(page, 3, 60000);

      const inventory = await page.evaluate(() => window.__FOLD_TURNTABLE__.listModels());
      const allItems = [
        ...inventory.terrain.map((id) => ({ category: 'terrain', id })),
        ...inventory.unit.map((id) => ({ category: 'unit', id })),
        ...inventory.boss.map((id) => ({ category: 'boss', id }))
      ];
      const selected =
        opts.filter.length > 0
          ? allItems.filter((it) => opts.filter.includes(it.id) || opts.filter.includes(it.category))
          : allItems;

      for (const item of selected) {
        const faction = DEFAULT_FACTION_BY_ID[item.id] ?? (item.category === 'boss' ? 'soot' : 'crimson');
        for (const angle of opts.angles) {
          await page.evaluate(
            (spec) => window.__FOLD_TURNTABLE__.setShot(spec),
            {
              category: item.category,
              id: item.id,
              faction,
              angle,
              biome: 'default'
            }
          );
          await waitRenderedFrames(page, 2, 45000);
          const filename = `${item.category}__${item.id}__${angle}.png`;
          await page.screenshot({ path: path.join(opts.out, filename) });
          entries.push({
            category: item.category,
            id: item.id,
            faction,
            angle,
            file: filename
          });
        }
      }
    }

    const manifest = {
      mode: opts.mode,
      width: opts.width,
      height: opts.height,
      angles: opts.angles,
      entries,
      pageErrors
    };
    fs.writeFileSync(path.join(opts.out, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
    console.log(`Captured ${entries.length} studio frame(s) -> ${opts.out}`);
    if (pageErrors.length > 0) {
      console.error('Page errors:', pageErrors);
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close();
    if (serverProc && !serverProc.killed) {
      serverProc.kill();
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

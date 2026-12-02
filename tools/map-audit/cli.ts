import fs from 'node:fs';
import path from 'node:path';
import { auditMap, formatAuditReport, type MapSpec } from './auditMap';

function main(): void {
  const targetArg = process.argv[2];
  if (!targetArg) {
    console.error('Usage: vite-node tools/map-audit/cli.ts <map-json-path>');
    process.exit(1);
  }

  const resolved = path.resolve(process.cwd(), targetArg);
  if (!fs.existsSync(resolved)) {
    console.error(`[map-audit] File not found: ${resolved}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(resolved, 'utf8');
  const spec = JSON.parse(raw) as MapSpec;
  const report = auditMap(spec);
  console.log(formatAuditReport(report));

  if (report.summary.errors > 0) {
    process.exit(1);
  }
}

main();

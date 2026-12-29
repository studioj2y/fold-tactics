import { spawnSync } from 'node:child_process';

const env = {
  ...process.env,
  VITE_BUILD_TARGET: 'web-demo'
};

const run = (cmd, args) => {
  const res = spawnSync(cmd, args, {
    stdio: 'inherit',
    shell: true,
    env
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
};

run('npx', ['tsc', '--noEmit']);
run('npx', ['vite', 'build', '--outDir', 'dist-demo']);

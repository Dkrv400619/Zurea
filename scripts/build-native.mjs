import { spawnSync } from 'node:child_process';

const env = {
  ...process.env,
  VITE_NATIVE_BUILD: 'true',
};

const result = spawnSync('npx', ['vite', 'build'], {
  stdio: 'inherit',
  shell: true,
  env,
});

process.exit(result.status ?? 1);

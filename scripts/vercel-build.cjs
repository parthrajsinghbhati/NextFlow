const { spawnSync } = require('node:child_process');

function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { stdio: 'inherit', env: process.env });
  if (result.error || result.status !== 0) process.exit(result.status || 1);
}

// Preview deployments must use a separately migrated test DB, never mutate production.
if (process.env.VERCEL_ENV === 'production') {
  run(require.resolve('prisma/build/index.js'), ['migrate', 'deploy']);
}
run(require.resolve('next/dist/bin/next'), ['build']);

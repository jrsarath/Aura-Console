/**
 * @description pm2 configuration file, started from the API workspace (or via `turbo run deploy:prod`).
 * @example
 *  production mode :: pm2 start ecosystem.config.js --only prod
 *  development mode :: pm2 start ecosystem.config.js --only dev
 *
 * `cwd` is pinned to this file's directory so the relative paths below (and `@config`'s project root)
 * resolve against `apps/api` regardless of where pm2 is invoked from.
 */
module.exports = {
  apps: [
    {
      name: 'prod', // pm2 start App name
      // Produced by `nest build` through `turbo run build --filter=@aura/api`.
      script: 'dist/main.js',
      cwd: __dirname,
      exec_mode: 'cluster', // 'cluster' or 'fork'
      instance_var: 'INSTANCE_ID', // instance variable
      instances: 2, // pm2 instance count
      autorestart: true, // auto restart if process crash
      watch: false, // files change automatic restart
      ignore_watch: ['node_modules', 'logs', 'firmwares'], // ignore files change
      max_memory_restart: '1G', // restart if process use more than 1G memory
      merge_logs: true, // if true, stdout and stderr will be merged and sent to pm2 log
      output: './logs/access.log', // pm2 log file
      error: './logs/error.log', // pm2 error log file
      env: {
        // environment variable
        PORT: 3000,
        NODE_ENV: 'production',
      },
    },
    {
      name: 'dev', // pm2 start App name
      // Nest's own runner, so no separate ts-node/tsconfig-paths wiring is required. `--watch` is
      // single-process only, hence fork mode with one instance.
      script: 'node_modules/.bin/nest',
      args: 'start --watch',
      cwd: __dirname,
      exec_mode: 'fork', // 'cluster' or 'fork'
      instance_var: 'INSTANCE_ID', // instance variable
      instances: 1,
      autorestart: true, // auto restart if process crash
      watch: false, // files change automatic restart
      ignore_watch: ['node_modules', 'logs', 'firmwares'], // ignore files change
      max_memory_restart: '1G', // restart if process use more than 1G memory
      merge_logs: true, // if true, stdout and stderr will be merged and sent to pm2 log
      output: './logs/access.log', // pm2 log file
      error: './logs/error.log', // pm2 error log file
      env: {
        // environment variable
        PORT: 3000,
        NODE_ENV: 'development',
      },
    },
  ],
  deploy: {
    production: {
      user: 'user',
      host: '0.0.0.0',
      ref: 'origin/main',
      repo: 'git@github.com:48studios/aura-ota.git',
      path: '/var/www/aura-ota',
      'post-deploy': 'npm ci && npx turbo run build && pm2 reload apps/api/ecosystem.config.js --only prod',
    },
  },
};

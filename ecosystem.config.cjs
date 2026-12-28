module.exports = {
  apps: [{
    name: 'has-station',
    cwd: '/var/www/has-station',
    script: 'server/station.js',
    node_args: '--env-file=/etc/has-station/app.env --max-old-space-size=1024',
    instances: 1,
    exec_mode: 'fork',
    env: { NODE_ENV: 'production' },
    // Workbook processing needs RSS headroom above the bounded V8 heap.
    max_memory_restart: '10G',
    restart_delay: 3000,
    time: true,
  }, {
    // Sample data for the App Store review login; made again every night. See server/review-sandbox.js.
    name: 'has-review',
    cwd: '/var/www/has-station',
    script: 'server/review-sandbox.js',
    node_args: '--max-old-space-size=512',
    instances: 1,
    exec_mode: 'fork',
    env: { NODE_ENV: 'production' },
    cron_restart: '0 10 * * *',
    max_memory_restart: '2G',
    restart_delay: 3000,
    time: true,
  }],
};


module.exports = {
  apps: [{
    name: 'resume-processor-mcp',
    script: 'index.js',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production',
      DEBUG: 'false'
    },
    env_development: {
      NODE_ENV: 'development',
      DEBUG: 'true'
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true
  }]
};
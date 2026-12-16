module.exports = {
    apps: [{
      name: "girnarsoft-insurance-renewal-service-staging",
      script: "dist/main.js",
      //pidFile: "pids/pm2-app.pid",
      // args: 'one two',
      instances: 1,
      autorestart: true,
      kill_timeout: 2000,
  
      /**
       * new feature; increase restart delay each time after every crash or non reachable db per example
       * exp_backoff_restart_delay: 100,
       */
      watch: false,
      time: true,
      // combine multiple err/out logs in one file for each
      combine_logs: true,
      // calls combine logs
      merge_logs: true,
      // array of glob patterns to ignore, merged with contents of watchDirectory + '/.foreverignore' file
      ignore_watch: ["[\\/\\\\]\\./", "**/public/**", "**/node_modules/**", "**/logs/**"],
      watch_options: {
  
      },
      max_memory_restart: "1G",
      node_args: "--max_old_space_size=1024 --max-old-space-size=1024 --max_semi_space_size=128 --max-semi-space-size=128",
      //log: "logs/pm2.log", // Path to log output from forever process (when daemonized)
      //output: "logs/pm2-output.log",        // Path to log output from child stdout
      //error: "logs/pm2-log.err",
      //   log_type: 'json',
      //   treekill: true,
      env: {
        PORT: 4064,
        NODE_ENV: "staging",
      }
    },
    ],
    deploy: {
  
    },
  };  
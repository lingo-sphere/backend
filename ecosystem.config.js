// Cấu hình PM2 quản lý các microservices của backend trên máy chủ sản xuất.

module.exports = {
  apps: [
    {
      name: 'discovery-server',
      script: 'dist/apps/discovery-server/apps/discovery-server/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'auth-service',
      script: 'dist/apps/auth-service/apps/auth-service/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'user-service',
      script: 'dist/apps/user-service/apps/user-service/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'course-service',
      script: 'dist/apps/course-service/apps/course-service/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'practice-service',
      script: 'dist/apps/practice-service/apps/practice-service/src/main.js',
      instances: process.env.PM2_PRACTICE_INSTANCES ? Number(process.env.PM2_PRACTICE_INSTANCES) : 2,
      exec_mode: 'cluster',
      autorestart: true,
      wait_ready: true,
      listen_timeout: 60000,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'exam-service',
      script: 'dist/apps/exam-service/apps/exam-service/src/main.js',
      instances: 1,
      autorestart: true,
      wait_ready: true,
      listen_timeout: 60000,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'progress-service',
      script: 'dist/apps/progress-service/apps/progress-service/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'notification-service',
      script:
        'dist/apps/notification-service/apps/notification-service/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'ai-service',
      script: 'dist/apps/ai-service/apps/ai-service/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'vocabulary-service',
      script:
        'dist/apps/vocabulary-service/apps/vocabulary-service/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'media-service',
      script: 'dist/apps/media-service/apps/media-service/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'community-service',
      script: 'dist/apps/community-service/apps/community-service/src/main.js',
      instances: 1,
      autorestart: true,
      max_memory_restart: '400M',
      env: {
        NODE_ENV: 'production',
      },
    },
    {
      name: 'api-gateway',
      script: 'dist/apps/api-gateway/apps/api-gateway/src/main.js',
      instances: process.env.PM2_GATEWAY_INSTANCES ? Number(process.env.PM2_GATEWAY_INSTANCES) : 2,
      exec_mode: 'cluster',
      autorestart: true,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};

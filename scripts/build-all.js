// Script biên dịch song song toàn bộ 13 microservices của LingoSphere với giới hạn số luồng đồng thời.

const { spawn } = require('child_process');
const os = require('os');

const services = [
  'discovery-server',
  'auth-service',
  'user-service',
  'course-service',
  'practice-service',
  'exam-service',
  'progress-service',
  'notification-service',
  'ai-service',
  'vocabulary-service',
  'media-service',
  'community-service',
  'api-gateway'
];

const concurrency = Math.min(4, Math.max(2, os.cpus().length || 2));
const startTime = Date.now();
let activeCount = 0;
let queueIndex = 0;
let completedCount = 0;
let hasError = false;

function buildService(name) {
  return new Promise((resolve, reject) => {
    const isWindows = process.platform === 'win32';
    const cmd = isWindows ? 'cmd.exe' : 'npx';
    const args = isWindows ? ['/c', `npx nest build ${name}`] : ['nest', 'build', name];
    const serviceStartTime = Date.now();

    console.log(`[BUILD] Starting: ${name}...`);

    const child = spawn(cmd, args, { stdio: 'inherit' });

    child.on('close', (code) => {
      const elapsed = ((Date.now() - serviceStartTime) / 1000).toFixed(1);
      if (code === 0) {
        completedCount++;
        console.log(`[SUCCESS] [${completedCount}/${services.length}] ${name} finished in ${elapsed}s`);
        resolve();
      } else {
        hasError = true;
        reject(new Error(`Service ${name} build failed with exit code ${code}`));
      }
    });

    child.on('error', (err) => {
      hasError = true;
      reject(err);
    });
  });
}

function next() {
  if (hasError) return Promise.reject(new Error('Build aborted due to previous error'));
  if (queueIndex >= services.length) return Promise.resolve();

  const serviceName = services[queueIndex++];
  activeCount++;

  return buildService(serviceName)
    .then(() => {
      activeCount--;
      return next();
    });
}

const pool = [];
for (let i = 0; i < concurrency; i++) {
  pool.push(next());
}

Promise.all(pool)
  .then(() => {
    const totalElapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`[DONE] All ${services.length} microservices built successfully in ${totalElapsed}s (concurrency: ${concurrency})`);
    process.exit(0);
  })
  .catch((err) => {
    console.error(`[FAILED] Build pipeline failed: ${err.message}`);
    process.exit(1);
  });

// Script vá lỗi thiếu tệp index.js và index.d.ts của thư viện soft-delete-plugin-mongoose sau khi cài đặt npm.

const fs = require('fs');
const path = require('path');

const targetDir = path.resolve(__dirname, '..', 'node_modules', 'soft-delete-plugin-mongoose', 'dist');

if (fs.existsSync(targetDir)) {
  const jsFilePath = path.join(targetDir, 'index.js');
  const dtsFilePath = path.join(targetDir, 'index.d.ts');

  const jsContent = "module.exports = require('./src/index');\n";
  const dtsContent = "export * from './src/index';\n";

  fs.writeFileSync(jsFilePath, jsContent, 'utf8');
  fs.writeFileSync(dtsFilePath, dtsContent, 'utf8');
}

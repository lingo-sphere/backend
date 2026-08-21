const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const dbUris = [
  { name: 'auth_db', uri: process.env.MONGODB_URI_AUTH },
  { name: 'user_db', uri: process.env.MONGODB_URI_USER },
  { name: 'course_db', uri: process.env.MONGODB_URI_COURSE },
  { name: 'practice_db', uri: process.env.MONGODB_URI_PRACTICE },
  { name: 'exam_db', uri: process.env.MONGODB_URI_EXAM },
  { name: 'progress_db', uri: process.env.MONGODB_URI_PROGRESS },
  { name: 'notification_db', uri: process.env.MONGODB_URI_NOTIFICATION },
  { name: 'ai_db', uri: process.env.MONGODB_URI_AI },
  { name: 'vocabulary_db', uri: process.env.MONGODB_URI_VOCABULARY },
  { name: 'media_db', uri: process.env.MONGODB_URI_MEDIA },
  { name: 'community_db', uri: process.env.MONGODB_URI_COMMUNITY },
];

async function dropAllDatabases() {
  console.log('🚀 Bắt đầu quá trình xóa sạch toàn bộ Database trên MongoDB Atlas...\n');

  let count = 0;
  for (const item of dbUris) {
    if (!item.uri) {
      console.log(`⚠️ Bỏ qua ${item.name} (Không tìm thấy biến URI trong .env)`);
      continue;
    }

    try {
      const conn = await mongoose.createConnection(item.uri).asPromise();
      await conn.dropDatabase();
      await conn.close();
      console.log(`✅ Đã xóa sạch Database: [${item.name}]`);
      count++;
    } catch (err) {
      console.error(`❌ Lỗi khi xóa [${item.name}]:`, err.message);
    }
  }

  console.log(`\n🎉 HOÀN TẤT! Đã xóa sạch thành công ${count} database.`);
  process.exit(0);
}

dropAllDatabases();

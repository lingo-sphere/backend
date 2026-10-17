// Kịch bản làm sạch cơ sở dữ liệu môi trường cục bộ/phát triển kèm chốt an toàn chống xóa nhầm production.

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

if (process.env.NODE_ENV === 'production') {
  console.error('❌ TỪ CHỐI THỰC THI: Script drop database bị cấm tuyệt đối trên môi trường PRODUCTION!');
  process.exit(1);
}

const isForce = process.argv.includes('--force-dangerously');
if (!isForce) {
  console.error('❌ TỪ CHỐI THỰC THI: Bạn phải truyền thêm cờ --force-dangerously để xác nhận bạn hiểu rủi ro xóa sạch database.');
  process.exit(1);
}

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
  console.log('🚀 Bắt đầu quá trình xóa sạch toàn bộ Database dev...\n');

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

  console.log(`\n🎉 HOÀN TẤT! Đã xóa thành công ${count} database.`);
  process.exit(0);
}

dropAllDatabases();

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const dotenv = require('dotenv');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function seed() {
  console.log('🚀 Đang khởi tạo dữ liệu mẫu cho hệ sinh thái LingoSphere...\n');

  // =========================================================================
  // 1. AUTH_DB: Seed Permissions, Roles & Default Accounts
  // =========================================================================
  console.log('📦 [1/4] Khởi tạo auth_db (Roles, Permissions, Accounts)...');
  const authConn = await mongoose.createConnection(process.env.MONGODB_URI_AUTH).asPromise();

  const defaultPermissions = [
    { name: 'Đăng ký tài khoản', api_path: '/auth/register', method: 'POST', module: 'AUTH' },
    { name: 'Đăng nhập hệ thống', api_path: '/auth/login', method: 'POST', module: 'AUTH' },
    { name: 'Lấy thông tin tài khoản', api_path: '/auth/me', method: 'GET', module: 'AUTH' },
    { name: 'Xem danh sách khóa học', api_path: '/courses', method: 'GET', module: 'COURSES' },
    { name: 'Tạo khóa học mới', api_path: '/courses', method: 'POST', module: 'COURSES' },
    { name: 'Xem thông tin cá nhân', api_path: '/users/profile', method: 'GET', module: 'USERS' },
    { name: 'Xem danh sách người dùng', api_path: '/users', method: 'GET', module: 'USERS' },
  ];

  const permColl = authConn.collection('permissions');
  const permDocs = [];
  for (const p of defaultPermissions) {
    const res = await permColl.findOneAndUpdate(
      { api_path: p.api_path, method: p.method },
      { $set: p },
      { upsert: true, returnDocument: 'after' }
    );
    permDocs.push(res);
  }

  const roleColl = authConn.collection('roles');
  await roleColl.findOneAndUpdate(
    { name: 'ADMIN' },
    { $set: { name: 'ADMIN', description: 'Quản trị viên tối cao', is_active: true } },
    { upsert: true }
  );
  await roleColl.findOneAndUpdate(
    { name: 'INSTRUCTOR' },
    { $set: { name: 'INSTRUCTOR', description: 'Giảng viên khóa học', is_active: true } },
    { upsert: true }
  );
  await roleColl.findOneAndUpdate(
    { name: 'STUDENT' },
    { $set: { name: 'STUDENT', description: 'Học viên', is_active: true } },
    { upsert: true }
  );

  const authAccountColl = authConn.collection('auth_accounts');

  // Accounts to seed
  const accounts = [
    {
      user_id: 'usr_admin_001',
      email: 'admin@lingosphere.local',
      password: 'admin123',
      role: 'ADMIN',
      full_name: 'LingoSphere Super Admin',
    },
    {
      user_id: 'usr_teacher_001',
      email: 'teacher@lingosphere.local',
      password: 'teacher123',
      role: 'INSTRUCTOR',
      full_name: 'Thầy Nguyễn Văn Anh (TOEIC 990)',
    },
    {
      user_id: 'usr_learner_001',
      email: 'learner@lingosphere.local',
      password: 'learner123',
      role: 'STUDENT',
      full_name: 'Trần Thị Mai Phương',
      is_premium: true,
      target_toeic_score: 750,
    },
    {
      user_id: 'usr_learner_002',
      email: 'tuan.kiet@gmail.com',
      password: 'learner123',
      role: 'STUDENT',
      full_name: 'Lê Tuấn Kiệt',
      is_premium: false,
      target_toeic_score: 600,
    },
  ];

  for (const acc of accounts) {
    const hash = await bcrypt.hash(acc.password, 10);
    await authAccountColl.findOneAndUpdate(
      { email: acc.email.toLowerCase() },
      {
        $set: {
          user_id: acc.user_id,
          email: acc.email.toLowerCase(),
          password_hash: hash,
          provider: 'LOCAL',
          role: acc.role,
          status: 'ACTIVE',
          is_two_factor_enabled: false,
          created_at: new Date(),
          updated_at: new Date(),
        },
      },
      { upsert: true }
    );
    console.log(`   ✅ Account: ${acc.email} (Pass: ${acc.password} | Role: ${acc.role})`);
  }
  await authConn.close();

  // =========================================================================
  // 2. USER_DB: Seed User Profiles & Subscription Plans
  // =========================================================================
  console.log('\n📦 [2/4] Khởi tạo user_db (User Profiles & Plans)...');
  const userConn = await mongoose.createConnection(process.env.MONGODB_URI_USER).asPromise();
  const profileColl = userConn.collection('user_profiles');

  for (const acc of accounts) {
    await profileColl.findOneAndUpdate(
      { user_id: acc.user_id },
      {
        $set: {
          user_id: acc.user_id,
          email: acc.email.toLowerCase(),
          full_name: acc.full_name,
          status: 'ACTIVE',
          role: acc.role,
          is_premium: acc.is_premium || false,
          target_toeic_score: acc.target_toeic_score || 650,
          current_estimated_score: 550,
          learning_goal_minutes_per_day: 25,
          created_at: new Date(),
          updated_at: new Date(),
        },
      },
      { upsert: true }
    );
  }

  const planColl = userConn.collection('subscription_plans');
  const plans = [
    {
      slug: 'free',
      name_en: 'Free Starter',
      name_vi: 'Gói Cơ Bản (Miễn phí)',
      plan_type: 'FREE',
      tier: 0,
      price_monthly: 0,
      price_yearly: 0,
      is_active: true,
    },
    {
      slug: 'premium',
      name_en: 'Premium VIP',
      name_vi: 'Gói Pro VIP Hàng Tháng',
      plan_type: 'PREMIUM',
      tier: 2,
      price_monthly: 199000,
      price_yearly: 1499000,
      is_active: true,
    },
  ];

  for (const p of plans) {
    await planColl.findOneAndUpdate({ slug: p.slug }, { $set: p }, { upsert: true });
  }
  await userConn.close();

  // =========================================================================
  // 3. COURSE_DB: Seed Sample Courses
  // =========================================================================
  console.log('\n📦 [3/4] Khởi tạo course_db (Courses & Curriculum)...');
  const courseConn = await mongoose.createConnection(process.env.MONGODB_URI_COURSE).asPromise();
  const courseColl = courseConn.collection('courses');

  const sampleCourses = [
    {
      title: 'Luyện thi TOEIC Cấp Tốc 750+ Toàn Diện',
      slug: 'luyen-thi-toeic-cap-toc-750-toan-dien',
      description: 'Lộ trình tối ưu hóa điểm số Phần Listening & Reading theo format đề thi ETS mới nhất.',
      category: 'TOEIC_LISTENING',
      level: 'INTERMEDIATE',
      target_score: 750,
      price: 399000,
      thumbnail_url: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800&auto=format&fit=crop&q=60',
      is_published: true,
      approval_status: 'APPROVED',
      students_count: 248,
      author_id: 'usr_teacher_001',
      modules: [
        {
          module_order: 1,
          title: 'Chương 1: Chiến thuật xử lý bẫy Part 1 & Part 2',
          description: 'Phương pháp nghe keyword và phản xạ câu hỏi ngắn.',
          is_free_preview: true,
          lessons: [
            {
              title: 'Bài 1: Phân tích 6 dạng tranh Part 1 kinh điển',
              lesson_type: 'VIDEO',
              duration_seconds: 900,
              video_url: 'https://www.w3schools.com/html/mov_bbb.mp4',
              order_index: 1,
            },
            {
              title: 'Bài 2: Bẫy đồng âm và câu hỏi Wh- trong Part 2',
              lesson_type: 'VIDEO',
              duration_seconds: 1200,
              video_url: 'https://www.w3schools.com/html/mov_bbb.mp4',
              order_index: 2,
            },
          ],
        },
      ],
      created_at: new Date(),
      updated_at: new Date(),
    },
    {
      title: 'Chinh Phục Ngữ Pháp & Từ Vựng TOEIC 850+',
      slug: 'chinh-phuc-ngu-phap-tu-vung-toeic-850',
      description: 'Nắm vững 100% ngữ pháp Part 5, Part 6 và 1000 từ vựng cốt lõi thường xuất hiện trong hợp đồng thương mại.',
      category: 'GRAMMAR',
      level: 'ADVANCED',
      target_score: 850,
      price: 499000,
      thumbnail_url: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&auto=format&fit=crop&q=60',
      is_published: true,
      approval_status: 'APPROVED',
      students_count: 185,
      author_id: 'usr_teacher_001',
      modules: [
        {
          module_order: 1,
          title: 'Chương 1: Mệnh đề quan hệ rút gọn & Câu điều kiện đặc biệt',
          description: 'Các điểm ngữ pháp ăn điểm tối đa trong đề thi.',
          is_free_preview: true,
          lessons: [
            {
              title: 'Bài 1: Rút gọn mệnh đề quan hệ dạng V-ing và V3/ed',
              lesson_type: 'VIDEO',
              duration_seconds: 850,
              video_url: 'https://www.w3schools.com/html/mov_bbb.mp4',
              order_index: 1,
            },
          ],
        },
      ],
      created_at: new Date(),
      updated_at: new Date(),
    },
  ];

  for (const c of sampleCourses) {
    await courseColl.findOneAndUpdate({ slug: c.slug }, { $set: c }, { upsert: true });
    console.log(`   ✅ Course: ${c.title}`);
  }
  await courseConn.close();

  // =========================================================================
  // 4. VOCABULARY_DB: Seed Topics & Lexical Items
  // =========================================================================
  console.log('\n📦 [4/4] Khởi tạo vocabulary_db (Topics & Flashcards)...');
  const vocabConn = await mongoose.createConnection(process.env.MONGODB_URI_VOCABULARY).asPromise();
  const topicColl = vocabConn.collection('topics');
  const vocabColl = vocabConn.collection('lexical_items');

  const topics = [
    {
      name: 'Business & Negotiation',
      name_vi: 'Kinh doanh & Đàm phán',
      slug: 'business-negotiation',
      description: 'Thuật ngữ đàm phán hợp đồng, đối tác và thương mại quốc tế',
      cefr_level: 'B2',
      lexical_count: 50,
    },
    {
      name: 'Technology & Office',
      name_vi: 'Công nghệ & Văn phòng',
      slug: 'technology-office',
      description: 'Từ vựng thiết bị văn phòng, phần mềm và kỹ thuật số',
      cefr_level: 'B1',
      lexical_count: 45,
    },
  ];

  for (const top of topics) {
    await topicColl.findOneAndUpdate({ slug: top.slug }, { $set: top }, { upsert: true });
  }

  const sampleWords = [
    {
      word: 'negotiation',
      slug: 'negotiation',
      word_type: 'NOUN',
      cefr_level: 'B2',
      pronunciation_us: '/nɪˌɡoʊ.ʃiˈeɪ.ʃən/',
      pronunciation_uk: '/nɪˌɡəʊ.ʃiˈeɪ.ʃən/',
      audio_url_us: 'https://ssl.gstatic.com/dictionary/static/sounds/20200429/negotiation--_us_1.mp3',
      meanings: [
        {
          part_of_speech: 'NOUN',
          definition_en: 'Formal discussion between people who are trying to reach an agreement',
          definition_vi: 'Cuộc đàm phán, thương lượng hợp đồng',
          examples: [
            { en: 'The contract is currently under negotiation with the supplier.', vi: 'Hợp đồng hiện đang được đàm phán với nhà cung cấp.' },
          ],
        },
      ],
      is_active: true,
      created_at: new Date(),
    },
    {
      word: 'comprehensive',
      slug: 'comprehensive',
      word_type: 'ADJECTIVE',
      cefr_level: 'C1',
      pronunciation_us: '/ˌkɑːm.prəˈhen.sɪv/',
      pronunciation_uk: '/ˌkɒm.prɪˈhen.sɪv/',
      audio_url_us: 'https://ssl.gstatic.com/dictionary/static/sounds/20200429/comprehensive--_us_1.mp3',
      meanings: [
        {
          part_of_speech: 'ADJECTIVE',
          definition_en: 'Complete and including everything that is necessary',
          definition_vi: 'Toàn diện, bao hàm đầy đủ',
          examples: [
            { en: 'The report offers a comprehensive overview of financial results.', vi: 'Bản báo cáo cung cấp cái nhìn toàn diện về kết quả tài chính.' },
          ],
        },
      ],
      is_active: true,
      created_at: new Date(),
    },
    {
      word: 'reimburse',
      slug: 'reimburse',
      word_type: 'VERB',
      cefr_level: 'B2',
      pronunciation_us: '/ˌriː.ɪmˈbɝːs/',
      pronunciation_uk: '/ˌriː.ɪmˈbɜːs/',
      meanings: [
        {
          part_of_speech: 'VERB',
          definition_en: 'To pay back money to someone who has spent it for you',
          definition_vi: 'Hoàn trả tiền, thanh toán lại chi phí',
          examples: [
            { en: 'The company will reimburse all travel expenses.', vi: 'Công ty sẽ hoàn trả toàn bộ chi phí đi lại.' },
          ],
        },
      ],
      is_active: true,
      created_at: new Date(),
    },
  ];

  for (const w of sampleWords) {
    await vocabColl.findOneAndUpdate({ word: w.word }, { $set: w }, { upsert: true });
    console.log(`   ✅ Vocab: ${w.word} (${w.cefr_level})`);
  }
  await vocabConn.close();

  console.log('\n🎉 [HOÀN TẤT] Khởi tạo dữ liệu thành công! Bạn có thể đăng nhập ngay bằng các tài khoản trên.');
  process.exit(0);
}

seed().catch((err) => {
  console.error('❌ Lỗi khởi tạo dữ liệu:', err);
  process.exit(1);
});

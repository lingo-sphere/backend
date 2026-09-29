/**
 * @file seed-reading-extended.ts
 * @description Master seed script nạp 16 bài đọc thực tế (4 bài/dạng x 4 dạng) kèm câu hỏi và GẮN ĐẦY ĐỦ CONTEXT_ID vào bài đọc lẫn câu hỏi.
 */

import * as dotenv from 'dotenv';
import path from 'path';

const envPath = path.join(__dirname, '..', '..', '..', '.env');
dotenv.config({ path: envPath });

import { fixDnsForAtlas } from '../../../libs/common/src/utils/dns-fix';
fixDnsForAtlas();

import { MongoClient, ObjectId } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI_PRACTICE || 'mongodb://nguyentannghi5722_db_user:dVTaA63t2DzGFnE4@cluster0.cdxxx1g.mongodb.net/practice_db?appName=Cluster0';

async function seedExtendedReadingData() {
  console.log('🚀 Connecting to MongoDB Atlas:', MONGODB_URI.replace(/:([^@]+)@/, ':***@'));
  let client: MongoClient;

  try {
    client = new MongoClient(MONGODB_URI);
    await client.connect();
    console.log('✅ Connected to MongoDB successfully');

    const db = client.db();
    const passagesColl = db.collection('reading_passages');
    const itemsColl = db.collection('practice_items');

    // Remove existing seed passages to prevent duplicates
    console.log('🧹 Cleaning old reading sample data...');
    await passagesColl.deleteMany({});
    await itemsColl.deleteMany({ domain: 'READING' });

    // ========================================================================
    // DẠNG 1: TOEIC PART 6 (Text Completion) - 4 Bài mới
    // ========================================================================

    // 1.1 Part 6: Office IT System Upgrade Memo (Context: OFFICE)
    const p6_1 = new ObjectId();
    await passagesColl.insertOne({
      _id: p6_1,
      title: 'NOTICE: Scheduled Network Maintenance and Upgrade',
      title_vi: 'THÔNG BÁO: Lịch bảo trì và nâng cấp hệ thống mạng',
      content: `MEMORANDUM
TO: All Corporate Staff
FROM: IT Infrastructure Operations
DATE: March 14
SUBJECT: Server Maintenance Schedule

Please be advised that the company’s internal network [1] routine maintenance this coming Saturday, March 18, from 10:00 PM until 4:00 AM on Sunday. During this timeframe, access to the corporate intranet, employee portal, and shared file drives will be temporarily unavailable.

We strongly recommend that all staff members save their ongoing files and log off their workstations before leaving the office on Friday evening. This procedure will prevent potential data loss [2] system reboot operations.

[3] . If you anticipate needing urgent file access over the weekend, please download the necessary materials to your local drive prior to Friday afternoon.

We apologize for any inconvenience this temporary suspension may cause and appreciate your full [4] .`,
      content_summary: 'Thông báo lịch bảo trì hệ thống máy chủ công ty cuối tuần.',
      word_count: 145,
      estimated_reading_time_minutes: 2,
      reading_type: 'PART_6',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      context_id: 'OFFICE',
      tags: ['it_upgrade', 'office_notice', 'system_maintenance'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p6_1.toString(),
        context_id: 'OFFICE',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_TENSE',
        question_text_en: 'Choose the correct verb form for blank [1]:',
        question_text_vi: 'Chọn dạng động từ đúng cho vị trí [1]:',
        question_data: {
          options: [
            { key: 'A', text: 'will undergo', is_correct: true },
            { key: 'B', text: 'underwent', is_correct: false },
            { key: 'C', text: 'has undergone', is_correct: false },
            { key: 'D', text: 'is undergoing', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Chỉ hành động trong tương lai ("this coming Saturday"), chọn thì tương lai đơn "will undergo".',
          explanation_vi: 'Chỉ hành động chưa xảy ra trong tương lai (Thứ 7 tới).',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_1.toString(),
        context_id: 'OFFICE',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY',
        question_text_en: 'Choose the correct preposition for blank [2]:',
        question_text_vi: 'Chọn giới từ đúng cho vị trí [2]:',
        question_data: {
          options: [
            { key: 'A', text: 'during', is_correct: true },
            { key: 'B', text: 'among', is_correct: false },
            { key: 'C', text: 'beyond', is_correct: false },
            { key: 'D', text: 'towards', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"during" đi với danh từ chỉ khoảng thời gian ("during system reboot operations").',
          explanation_vi: '"during" (trong suốt quá trình khởi động lại hệ thống).',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_1.toString(),
        context_id: 'OFFICE',
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SENTENCE_INSERTION',
        question_text_en: 'Which sentence best fits blank [3]?',
        question_text_vi: 'Câu nào phù hợp nhất cho vị trí [3]?',
        question_data: {
          options: [
            { key: 'A', text: 'Remote VPN connectivity will also be restricted during the maintenance window.', is_correct: true },
            { key: 'B', text: 'The new office furniture has arrived in the main lobby.', is_correct: false },
            { key: 'C', text: 'Employees are invited to attend the quarterly financial meeting.', is_correct: false },
            { key: 'D', text: 'Please ensure your parking permits are displayed clearly.', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Câu A cung cấp thông tin liên quan đến giới hạn kết nối VPN từ xa trong lúc bảo trì.',
          explanation_vi: 'Kết nối VPN từ xa cũng sẽ bị giới hạn.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_1.toString(),
        context_id: 'OFFICE',
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARTS_OF_SPEECH',
        question_text_en: 'Choose the correct noun form for blank [4]:',
        question_text_vi: 'Chọn danh từ đúng cho vị trí [4]:',
        question_data: {
          options: [
            { key: 'A', text: 'cooperation', is_correct: true },
            { key: 'B', text: 'cooperate', is_correct: false },
            { key: 'C', text: 'cooperative', is_correct: false },
            { key: 'D', text: 'cooperatively', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Sau tính từ "full" cần một danh từ ("full cooperation").',
          explanation_vi: 'Danh từ "cooperation" đứng sau tính từ "full".',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // 1.2 Part 6: Employee Training Seminar (Context: MEETINGS_EVENTS)
    const p6_2 = new ObjectId();
    await passagesColl.insertOne({
      _id: p6_2,
      title: 'ANNOUNCEMENT: Leadership Skills Workshop',
      title_vi: 'THÔNG BÁO: Hội thảo Kỹ năng Lãnh đạo',
      content: `TO: Mid-Level Managers & Team Leads
FROM: Corporate Learning & Development
DATE: April 5
SUBJECT: Registration for Executive Workshop

We are pleased to announce that enrollment for our upcoming Leadership Development Workshop is now open. This interactive seminar [1] on June 12-13 at the Downtown Business Center.

The primary objective of this two-day intensive program is to equip managers with advanced conflict resolution and project delegation techniques. Participants [2] to engage in hands-on group simulation exercises led by senior industry consultants.

[3] . Because workshop seating is strictly limited to 25 attendees, interested candidates should submit their applications as early as possible.

All registration forms must be approved by department directors prior to submission [4] guarantee sponsorship.`,
      content_summary: 'Thông báo mở đăng ký hội thảo kỹ năng quản lý.',
      word_count: 135,
      estimated_reading_time_minutes: 2,
      reading_type: 'PART_6',
      cefr_level: 'B2',
      difficulty_level: 'MEDIUM',
      context_id: 'MEETINGS_EVENTS',
      tags: ['workshop', 'training', 'leadership'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p6_2.toString(),
        context_id: 'MEETINGS_EVENTS',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_TENSE',
        question_text_en: 'Choose the correct verb form for blank [1]:',
        question_text_vi: 'Chọn dạng động từ đúng cho vị trí [1]:',
        question_data: {
          options: [
            { key: 'A', text: 'will take place', is_correct: true },
            { key: 'B', text: 'took place', is_correct: false },
            { key: 'C', text: 'has taken place', is_correct: false },
            { key: 'D', text: 'was taking place', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"will take place" chỉ sự kiện diễn ra trong tương lai (June 12-13).',
          explanation_vi: 'Sẽ diễn ra vào tháng 6.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_2.toString(),
        context_id: 'MEETINGS_EVENTS',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_TENSE',
        question_text_en: 'Choose the correct form for blank [2]:',
        question_text_vi: 'Chọn dạng đúng cho vị trí [2]:',
        question_data: {
          options: [
            { key: 'A', text: 'will be expected', is_correct: true },
            { key: 'B', text: 'were expected', is_correct: false },
            { key: 'C', text: 'expecting', is_correct: false },
            { key: 'D', text: 'expectation', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bị động tương lai "will be expected" (người tham gia được kỳ vọng sẽ...).',
          explanation_vi: 'Thể bị động tương lai "will be expected".',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_2.toString(),
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SENTENCE_INSERTION',
        question_text_en: 'Which sentence best fits blank [3]?',
        question_text_vi: 'Câu nào phù hợp nhất cho vị trí [3]?',
        question_data: {
          options: [
            { key: 'A', text: 'Complimentary lunch and course materials will be provided on both days.', is_correct: true },
            { key: 'B', text: 'The parking lot will be undergoing resurfacing next month.', is_correct: false },
            { key: 'C', text: 'All expense reports must be submitted within 30 days.', is_correct: false },
            { key: 'D', text: 'Our customer support team operates 24 hours a day.', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Câu A bổ sung tiện ích ăn uống và tài liệu cho khóa học.',
          explanation_vi: 'Bữa trưa và tài liệu được cung cấp miễn phí.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_2.toString(),
        context_id: 'MEETINGS_EVENTS',
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY',
        question_text_en: 'Choose the correct preposition for blank [4]:',
        question_text_vi: 'Chọn giới từ đúng cho vị trí [4]:',
        question_data: {
          options: [
            { key: 'A', text: 'in order to', is_correct: true },
            { key: 'B', text: 'as well as', is_correct: false },
            { key: 'C', text: 'in spite of', is_correct: false },
            { key: 'D', text: 'owing to', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"in order to" đi kèm động từ nguyên mẫu ("in order to guarantee").',
          explanation_vi: '"in order to" (để đảm bảo được tài trợ).',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // 1.3 Part 6: Customer Service Order Delay Notice (Context: CUSTOMER_SERVICE)
    const p6_3 = new ObjectId();
    await passagesColl.insertOne({
      _id: p6_3,
      title: 'EMAIL: Shipping Update for Order #84920',
      title_vi: 'EMAIL: Cập nhật vận chuyển cho Đơn hàng #84920',
      content: `Dear Valued Customer,

Thank you for your recent purchase with Apex Logistics. We are writing to inform you that your shipment (Order #84920) has been delayed due to unexpected severe weather conditions along the Midwestern transport corridor.

Our delivery operations team [1] tirelessly to reroute freight trucks and minimize further scheduling conflicts. Your updated estimated delivery date is now Thursday, May 18.

[2] . You may track the real-time location of your package at any time by clicking the tracking link included in this email.

If you have any questions or need to modify your delivery address, please [3] our customer support team immediately. We deeply regret any disruption this delay may cause and remain committed to delivering your items [4] .`,
      content_summary: 'Email thông báo việc hoãn giao hàng do lý do thời tiết.',
      word_count: 140,
      estimated_reading_time_minutes: 2,
      reading_type: 'PART_6',
      cefr_level: 'B1',
      difficulty_level: 'EASY',
      context_id: 'CUSTOMER_SERVICE',
      tags: ['shipping', 'delay', 'customer_service'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p6_3.toString(),
        context_id: 'CUSTOMER_SERVICE',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_TENSE',
        question_text_en: 'Choose the correct verb form for blank [1]:',
        question_text_vi: 'Chọn dạng động từ đúng cho vị trí [1]:',
        question_data: {
          options: [
            { key: 'A', text: 'is working', is_correct: true },
            { key: 'B', text: 'worked', is_correct: false },
            { key: 'C', text: 'were worked', is_correct: false },
            { key: 'D', text: 'has been worked', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Thì hiện tại tiếp diễn "is working" chỉ hành động đang diễn ra.',
          explanation_vi: 'Thì hiện tại tiếp diễn chỉ nỗ lực đang làm.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_3.toString(),
        context_id: 'CUSTOMER_SERVICE',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SENTENCE_INSERTION',
        question_text_en: 'Which sentence best fits blank [2]?',
        question_text_vi: 'Câu nào phù hợp nhất cho vị trí [2]?',
        question_data: {
          options: [
            { key: 'A', text: 'A shipping credit of $10 has been automatically applied to your account.', is_correct: true },
            { key: 'B', text: 'Please return the damaged products to our warehouse.', is_correct: false },
            { key: 'C', text: 'Our retail store will be closed for public holidays next week.', is_correct: false },
            { key: 'D', text: 'Job applications must be received prior to Friday.', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Câu A cung cấp thông tin đền bù voucher $10 do việc hoãn hàng.',
          explanation_vi: 'Đã áp dụng mã giảm giá $10 vào tài khoản.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_3.toString(),
        context_id: 'CUSTOMER_SERVICE',
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY',
        question_text_en: 'Choose the correct verb for blank [3]:',
        question_text_vi: 'Chọn động từ đúng cho vị trí [3]:',
        question_data: {
          options: [
            { key: 'A', text: 'contact', is_correct: true },
            { key: 'B', text: 'contacted', is_correct: false },
            { key: 'C', text: 'contacting', is_correct: false },
            { key: 'D', text: 'contacts', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Sau câu mệnh lệnh "please" sử dụng động từ nguyên mẫu "contact".',
          explanation_vi: 'Động từ nguyên mẫu "contact".',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_3.toString(),
        context_id: 'CUSTOMER_SERVICE',
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARTS_OF_SPEECH',
        question_text_en: 'Choose the correct adverb for blank [4]:',
        question_text_vi: 'Chọn trạng từ đúng cho vị trí [4]:',
        question_data: {
          options: [
            { key: 'A', text: 'safely', is_correct: true },
            { key: 'B', text: 'safety', is_correct: false },
            { key: 'C', text: 'safer', is_correct: false },
            { key: 'D', text: 'unsafely', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Trạng từ "safely" bổ nghĩa cho động từ "delivering".',
          explanation_vi: 'Trạng từ "safely" (an toàn).',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // 1.4 Part 6: Retail Store Facility Renovation (Context: SHOPPING_RETAIL)
    const p6_4 = new ObjectId();
    await passagesColl.insertOne({
      _id: p6_4,
      title: 'ANNOUNCEMENT: Store Renovation and Relocation',
      title_vi: 'THÔNG BÁO: Cải tạo và Di dời Cửa hàng',
      content: `TO: Our Valued Shoppers
FROM: Apex Electronics Management
DATE: August 1
SUBJECT: Store Renovation Announcement

We are excited to share that our flagship store on Grand Avenue will undergo major interior renovations starting September 10. The upgrade project [1] to introduce a modern interactive product testing lounge and expand our customer service desk.

During the three-week renovation period, the Grand Avenue location will remain temporarily closed. [2] . Customers may visit our nearby branch on Elm Street, which will extend its daily business hours to accommodate your shopping needs.

You can also continue to browse and purchase all our latest products online [3] our official website. All online orders placed during this period will receive free standard shipping.

We look forward to welcoming you back to our upgraded store late next month. Thank you for your continued loyalty and [4] .`,
      content_summary: 'Thông báo cải tạo mặt bằng cửa hàng bán lẻ Apex Electronics.',
      word_count: 145,
      estimated_reading_time_minutes: 2,
      reading_type: 'PART_6',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      context_id: 'SHOPPING_RETAIL',
      tags: ['renovation', 'store_notice', 'retail'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p6_4.toString(),
        context_id: 'SHOPPING_RETAIL',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_TENSE',
        question_text_en: 'Choose the correct form for blank [1]:',
        question_text_vi: 'Chọn dạng đúng cho vị trí [1]:',
        question_data: {
          options: [
            { key: 'A', text: 'is designed', is_correct: true },
            { key: 'B', text: 'designing', is_correct: false },
            { key: 'C', text: 'designed', is_correct: false },
            { key: 'D', text: 'was designed', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bị động hiện tại "is designed" (dự án nâng cấp được thiết kế để...).',
          explanation_vi: 'Bị động hiện tại đơn "is designed".',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_4.toString(),
        context_id: 'SHOPPING_RETAIL',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SENTENCE_INSERTION',
        question_text_en: 'Which sentence best fits blank [2]?',
        question_text_vi: 'Câu nào phù hợp nhất cho vị trí [2]?',
        question_data: {
          options: [
            { key: 'A', text: 'However, our customer service line will remain fully operational.', is_correct: true },
            { key: 'B', text: 'The parking fee will increase starting next Tuesday.', is_correct: false },
            { key: 'C', text: 'Annual shareholder meetings take place in Chicago.', is_correct: false },
            { key: 'D', text: 'Please sign up for our corporate newsletter.', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Câu A cung cấp thông tin đối lập tích cực: mặc dù đóng cửa nhưng tổng đài chăm sóc vẫn mở.',
          explanation_vi: 'Dù vậy tổng đài CSKH vẫn hoạt động đầy đủ.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_4.toString(),
        context_id: 'SHOPPING_RETAIL',
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY',
        question_text_en: 'Choose the correct preposition for blank [3]:',
        question_text_vi: 'Chọn giới từ đúng cho vị trí [3]:',
        question_data: {
          options: [
            { key: 'A', text: 'through', is_correct: true },
            { key: 'B', text: 'between', is_correct: false },
            { key: 'C', text: 'beside', is_correct: false },
            { key: 'D', text: 'against', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"through our official website" (thông qua website chính thức của chúng tôi).',
          explanation_vi: '"through" (thông qua).',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6_4.toString(),
        context_id: 'SHOPPING_RETAIL',
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARTS_OF_SPEECH',
        question_text_en: 'Choose the correct noun for blank [4]:',
        question_text_vi: 'Chọn danh từ đúng cho vị trí [4]:',
        question_data: {
          options: [
            { key: 'A', text: 'support', is_correct: true },
            { key: 'B', text: 'supported', is_correct: false },
            { key: 'C', text: 'supportive', is_correct: false },
            { key: 'D', text: 'supporter', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Sau tính từ "continued" là danh từ trừu tượng "support" (sự ủng hộ tiếp tục).',
          explanation_vi: 'Danh từ "support".',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // ========================================================================
    // DẠNG 2: TOEIC PART 7 (Document Reading) - 4 Bài mới
    // ========================================================================

    // 2.1 Part 7: Corporate Press Release (Context: WORKPLACE)
    const p7_1 = new ObjectId();
    await passagesColl.insertOne({
      _id: p7_1,
      title: 'PRESS RELEASE: Horizon Tech Acquires Solar Dynamics',
      title_vi: 'INFORM BÁO CHÍ: Horizon Tech thâu tóm Solar Dynamics',
      content: `FOR IMMEDIATE RELEASE
DALLAS, TX — October 4 — Horizon Technologies, a leading regional provider of cloud computing solutions, announced today that it has completed the acquisition of Solar Dynamics Corp for $45 million in cash.

Solar Dynamics, based in Austin, specializes in commercial energy management software and IoT sensors. The acquisition will allow Horizon Technologies to expand its enterprise service portfolio into smart building management and renewable energy monitoring.

"This strategic merger represents a significant milestone for our growth strategy," stated Horizon CEO Elena Vance. "By combining Solar Dynamics’ cutting-edge hardware sensors with our cloud infrastructure, we will provide our clients with unprecedented operational visibility."

Under the terms of the agreement, Solar Dynamics will operate as a wholly-owned subsidiary of Horizon. Solar Dynamics CEO David Miller will join Horizon’s executive team as Senior Vice President of Energy Solutions. All 120 employees of Solar Dynamics are expected to be retained in their current roles.`,
      content_summary: 'Thông cáo báo chí thương vụ sáp nhập doanh nghiệp công nghệ 45 triệu USD.',
      word_count: 175,
      estimated_reading_time_minutes: 3,
      reading_type: 'PART_7',
      cefr_level: 'B2',
      difficulty_level: 'HARD',
      context_id: 'WORKPLACE',
      tags: ['press_release', 'acquisition', 'business'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p7_1.toString(),
        context_id: 'WORKPLACE',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MAIN_IDEA',
        question_text_en: 'What is the primary focus of the press release?',
        question_text_vi: 'Nội dung trọng tâm chính của thông cáo báo chí là gì?',
        question_data: {
          options: [
            { key: 'A', text: 'The acquisition of a software company by Horizon Technologies', is_correct: true },
            { key: 'B', text: 'The appointment of a new CEO at Horizon Technologies', is_correct: false },
            { key: 'C', text: 'The launching of a new solar panel manufacturing plant', is_correct: false },
            { key: 'D', text: 'A price increase for cloud computing services', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bài viết công bố Horizon mua lại Solar Dynamics ("completed the acquisition of Solar Dynamics").',
          explanation_vi: 'Thương vụ thâu tóm công ty phần mềm.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_1.toString(),
        context_id: 'WORKPLACE',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SPECIFIC_DETAIL',
        question_text_en: 'How much did Horizon Technologies pay for the acquisition?',
        question_text_vi: 'Horizon Technologies đã chi bao nhiêu cho thương vụ này?',
        question_data: {
          options: [
            { key: 'A', text: '$45 million', is_correct: true },
            { key: 'B', text: '$120 million', is_correct: false },
            { key: 'C', text: '$15 million', is_correct: false },
            { key: 'D', text: '$4 million', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bài viết đề cập: "acquisition of Solar Dynamics Corp for $45 million in cash".',
          explanation_vi: '45 triệu đô la.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_1.toString(),
        context_id: 'WORKPLACE',
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'INFERENCE',
        question_text_en: 'What will happen to the staff of Solar Dynamics?',
        question_text_vi: 'Điều gì sẽ xảy ra với nhân viên của Solar Dynamics?',
        question_data: {
          options: [
            { key: 'A', text: 'They will keep their current jobs.', is_correct: true },
            { key: 'B', text: 'They will be relocated to Dallas immediately.', is_correct: false },
            { key: 'C', text: 'Half of the staff will be laid off.', is_correct: false },
            { key: 'D', text: 'They will receive equity shares in Horizon.', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Đoạn cuối đề cập: "All 120 employees of Solar Dynamics are expected to be retained in their current roles".',
          explanation_vi: 'Họ sẽ được giữ lại công việc hiện tại.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_1.toString(),
        context_id: 'WORKPLACE',
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY_IN_CONTEXT',
        question_text_en: 'The word "portfolio" in paragraph 2 is closest in meaning to:',
        question_text_vi: 'Từ "portfolio" ở đoạn 2 gần nghĩa nhất với từ nào:',
        question_data: {
          options: [
            { key: 'A', text: 'range of offerings', is_correct: true },
            { key: 'B', text: 'briefcase', is_correct: false },
            { key: 'C', text: 'financial audit', is_correct: false },
            { key: 'D', text: 'office building', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"service portfolio" nghĩa là danh mục các sản phẩm/dịch vụ cung cấp ("range of offerings").',
          explanation_vi: 'Danh mục sản phẩm dịch vụ.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // 2.2 Part 7: Airport Terminal Passenger Notice (Context: AIRPORT_TERMINAL)
    const p7_2 = new ObjectId();
    await passagesColl.insertOne({
      _id: p7_2,
      title: 'NOTICE: Terminal 2 Automated Baggage System Upgrade',
      title_vi: 'THÔNG BÁO: Nâng cấp Hệ thống Hành lý Tự động Nhà ga T2',
      content: `PACIFIC INTERNATIONAL AIRPORT — PASSENGER ADVISORY

Please be informed that Terminal 2 will be implementing an upgraded Automated Baggage Handling System starting November 10. During the transition period between November 10 and November 25, self-service luggage drop kiosks in Departure Hall B will be offline for calibration.

Passengers flying on international flights departing from Gates 20 through 35 are advised to check in their luggage at the main staffed airline counters located in Departure Hall A. 

To ensure you do not miss your flight, airport authorities recommend arriving at least 3 hours prior to your scheduled international departure time. Passengers traveling with carry-on bags only may continue to use the electronic boarding pass kiosks or online check-in services without delay.

Free shuttle buses will operate continuously between Parking Lot C and Departure Hall A every 5 minutes throughout the maintenance period. Thank you for your patience as we work to modernize your travel experience.`,
      content_summary: 'Thông báo hướng dẫn hành khách khi bảo trì nhà ga sân bay.',
      word_count: 165,
      estimated_reading_time_minutes: 3,
      reading_type: 'PART_7',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      context_id: 'AIRPORT_TERMINAL',
      tags: ['airport', 'passenger_notice', 'baggage'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p7_2.toString(),
        context_id: 'AIRPORT_TERMINAL',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MAIN_IDEA',
        question_text_en: 'Who is the advisory intended for?',
        question_text_vi: 'Thông báo này hướng đến đối tượng nào?',
        question_data: {
          options: [
            { key: 'A', text: 'Airline passengers departing from Terminal 2', is_correct: true },
            { key: 'B', text: 'Airport shuttle bus drivers', is_correct: false },
            { key: 'C', text: 'Construction workers repairing the runway', is_correct: false },
            { key: 'D', text: 'Cargo flight pilots', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Thông báo hướng tới hành khách đi từ Nhà ga 2 ("Passengers flying on international flights...").',
          explanation_vi: 'Hành khách máy bay ở Nhà ga 2.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_2.toString(),
        context_id: 'AIRPORT_TERMINAL',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SPECIFIC_DETAIL',
        question_text_en: 'Where should passengers with checked luggage go during the upgrade?',
        question_text_vi: 'Hành khách có hành lý ký gửi nên đến đâu trong thời gian nâng cấp?',
        question_data: {
          options: [
            { key: 'A', text: 'Staffed airline counters in Departure Hall A', is_correct: true },
            { key: 'B', text: 'Self-service drop kiosks in Departure Hall B', is_correct: false },
            { key: 'C', text: 'Parking Lot C shuttle station', is_correct: false },
            { key: 'D', text: 'Gate 20 security checkpoint', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bài viết khuyến cáo: "check in their luggage at the main staffed airline counters located in Departure Hall A".',
          explanation_vi: 'Quầy làm thủ tục có nhân viên tại Sảnh A.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_2.toString(),
        context_id: 'AIRPORT_TERMINAL',
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SPECIFIC_DETAIL',
        question_text_en: 'How early should international passengers arrive at the airport?',
        question_text_vi: 'Hành khách quốc tế nên đến sân bay trước bao lâu?',
        question_data: {
          options: [
            { key: 'A', text: 'At least 3 hours before departure', is_correct: true },
            { key: 'B', text: '1 hour before departure', is_correct: false },
            { key: 'C', text: '5 minutes before boarding', is_correct: false },
            { key: 'D', text: '24 hours before departure', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bài viết khuyên: "arriving at least 3 hours prior to your scheduled international departure time".',
          explanation_vi: 'Ít nhất 3 tiếng trước giờ khởi hành.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_2.toString(),
        context_id: 'AIRPORT_TERMINAL',
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY_IN_CONTEXT',
        question_text_en: 'The word "continuously" in paragraph 4 is closest in meaning to:',
        question_text_vi: 'Từ "continuously" ở đoạn 4 gần nghĩa nhất với từ nào:',
        question_data: {
          options: [
            { key: 'A', text: 'without stopping', is_correct: true },
            { key: 'B', text: 'occasionally', is_correct: false },
            { key: 'C', text: 'slowly', is_correct: false },
            { key: 'D', text: 'rarely', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"continuously" nghĩa là liên tục không ngừng nghỉ ("without stopping").',
          explanation_vi: '"continuously" = liên tục.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // 2.3 Part 7: Restaurant Catering Menu Proposal (Context: RESTAURANT_DINING)
    const p7_3 = new ObjectId();
    await passagesColl.insertOne({
      _id: p7_3,
      title: 'PROPOSAL: Corporate Luncheon Catering Proposal',
      title_vi: 'ĐỀ XUẤT: Báo giá Tiệc trưa Công ty',
      content: `BELLA VISTA CATERING SERVICES
104 Oakridge Boulevard, Suite 200
Phone: (555) 382-9100 | Email: events@bellavistacatering.com

CLIENT: Nexus Global Tech
ATTN: Mr. Robert Chen, HR Director
EVENT DATE: September 22
GUEST COUNT: 80 Persons

PROPOSED LUNCHEON MENU OPTIONS:
Option 1: Mediterranean Buffet ($28 per person)
Includes grilled lemon herb chicken, roasted Mediterranean vegetables, Greek feta salad, garlic hummus with warm pita bread, and mini baklava pastries.

Option 2: Executive Bento Box ($32 per person)
Individual gourmet boxes featuring pan-seared salmon or teriyaki beef, steamed jasmine rice, organic green salad, and fresh fruit tart.

SERVICE INCLUSIONS:
- Professional uniformed service staff for 3 hours
- High-grade biodegradable tableware, napkins, and glassware
- Beverage station with chilled iced tea, lemonade, and sparkling water

PAYMENT & CANCELLATION TERMS:
A 30% non-refundable deposit is required upon contract signing to hold the date. The remaining balance must be settled 5 business days before the event date. Cancellations made less than 48 hours prior to the event will forfeit the full balance.`,
      content_summary: 'Bản đề xuất thực đơn tiệc trưa công ty Nexus Global Tech.',
      word_count: 170,
      estimated_reading_time_minutes: 3,
      reading_type: 'PART_7',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      context_id: 'RESTAURANT_DINING',
      tags: ['catering', 'restaurant', 'proposal'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p7_3.toString(),
        context_id: 'RESTAURANT_DINING',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MAIN_IDEA',
        question_text_en: 'What type of document is this?',
        question_text_vi: 'Đây là loại văn bản gì?',
        question_data: {
          options: [
            { key: 'A', text: 'A catering service proposal and price menu', is_correct: true },
            { key: 'B', text: 'A job performance evaluation form', is_correct: false },
            { key: 'C', text: 'A restaurant health inspection report', is_correct: false },
            { key: 'D', text: 'A bank loan application', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bản đề xuất thực đơn tiệc trưa và bảng giá ("Corporate Luncheon Catering Proposal").',
          explanation_vi: 'Bản đề xuất dịch vụ ăn uống.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_3.toString(),
        context_id: 'RESTAURANT_DINING',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SPECIFIC_DETAIL',
        question_text_en: 'How much per person is the Executive Bento Box option?',
        question_text_vi: 'Giá mỗi người cho phần Executive Bento Box là bao nhiêu?',
        question_data: {
          options: [
            { key: 'A', text: '$32 per person', is_correct: true },
            { key: 'B', text: '$28 per person', is_correct: false },
            { key: 'C', text: '$80 total', is_correct: false },
            { key: 'D', text: '$30 total', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bài viết đề cập: "Option 2: Executive Bento Box ($32 per person)".',
          explanation_vi: '32 đô la mỗi người.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_3.toString(),
        context_id: 'RESTAURANT_DINING',
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SPECIFIC_DETAIL',
        question_text_en: 'What deposit is required upon signing the contract?',
        question_text_vi: 'Số tiền đặt cọc cần trả ngay khi ký hợp đồng là bao nhiêu?',
        question_data: {
          options: [
            { key: 'A', text: 'A 30% non-refundable deposit', is_correct: true },
            { key: 'B', text: '100% full payment', is_correct: false },
            { key: 'C', text: 'A 50% deposit', is_correct: false },
            { key: 'D', text: 'No deposit required', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Mục Terms ghi rõ: "A 30% non-refundable deposit is required upon contract signing".',
          explanation_vi: 'Đặt cọc 30% không hoàn lại.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_3.toString(),
        context_id: 'RESTAURANT_DINING',
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY_IN_CONTEXT',
        question_text_en: 'The word "settled" under Payment Terms is closest in meaning to:',
        question_text_vi: 'Từ "settled" trong điều khoản thanh toán gần nghĩa nhất với từ nào:',
        question_data: {
          options: [
            { key: 'A', text: 'paid in full', is_correct: true },
            { key: 'B', text: 'negotiated', is_correct: false },
            { key: 'C', text: 'postponed', is_correct: false },
            { key: 'D', text: 'discounted', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"balance must be settled" nghĩa là số tiền còn lại phải được thanh toán nốt ("paid in full").',
          explanation_vi: '"settled" = thanh toán xong.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // 2.4 Part 7: Bank Account Statement & Terms (Context: BANKING_FINANCE)
    const p7_4 = new ObjectId();
    await passagesColl.insertOne({
      _id: p7_4,
      title: 'NOTICE: Commercial Checking Account Fee Adjustments',
      title_vi: 'THÔNG BÁO: Điều chỉnh Phí Tài khoản Ngân hàng Doanh nghiệp',
      content: `METRO NATIONAL BANK — CUSTOMER NOTICE
To: All Commercial Account Holders
Date: June 1

Effective July 1, Metro National Bank will be updating the fee schedule and minimum balance thresholds for all Business Checking accounts. These modifications reflect our ongoing investment in enhanced digital fraud protection and automated wire transfer services.

SUMMARY OF KEY CHANGES:
1. Business Classic Checking:
   - Monthly maintenance fee: $15 (waived if daily minimum balance remains above $5,000).
   - Free electronic transactions per month: Increased from 200 to 300 transactions.

2. Business Premium Checking:
   - Monthly maintenance fee: $35 (waived if daily minimum balance remains above $25,000 across linked accounts).
   - Incoming domestic wire transfers: Unlimited free transfers.

Customers who wish to switch their account tier or discuss fee waivers are encouraged to meet with a commercial banking officer before June 25. Account changes submitted after June 25 will take effect in the August billing cycle.`,
      content_summary: 'Thông báo thay đổi phí dịch vụ ngân hàng doanh nghiệp.',
      word_count: 155,
      estimated_reading_time_minutes: 3,
      reading_type: 'PART_7',
      cefr_level: 'B2',
      difficulty_level: 'HARD',
      context_id: 'BANKING_FINANCE',
      tags: ['banking', 'finance', 'fee_change'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p7_4.toString(),
        context_id: 'BANKING_FINANCE',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MAIN_IDEA',
        question_text_en: 'What is the main topic of the customer notice?',
        question_text_vi: 'Chủ đề chính của thông báo này là gì?',
        question_data: {
          options: [
            { key: 'A', text: 'Updates to commercial bank account fees and requirements', is_correct: true },
            { key: 'B', text: 'The opening of a new bank branch office', is_correct: false },
            { key: 'C', text: 'A change in credit card interest rates', is_correct: false },
            { key: 'D', text: 'An emergency system shutdown', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Thông báo điều chỉnh mức phí và số dư tối thiểu của tài khoản doanh nghiệp.',
          explanation_vi: 'Thay đổi phí tài khoản ngân hàng.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_4.toString(),
        context_id: 'BANKING_FINANCE',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SPECIFIC_DETAIL',
        question_text_en: 'How can the monthly fee for Business Classic Checking be waived?',
        question_text_vi: 'Làm thế nào để được miễn phí quản lý hàng tháng cho tài khoản Classic?',
        question_data: {
          options: [
            { key: 'A', text: 'By maintaining a daily minimum balance above $5,000', is_correct: true },
            { key: 'B', text: 'By completing 500 transactions per month', is_correct: false },
            { key: 'C', text: 'By opening a savings account', is_correct: false },
            { key: 'D', text: 'By depositing $25,000 once a year', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bài viết đề cập: "waived if daily minimum balance remains above $5,000".',
          explanation_vi: 'Duy trì số dư tối thiểu $5,000.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_4.toString(),
        context_id: 'BANKING_FINANCE',
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SPECIFIC_DETAIL',
        question_text_en: 'When will the new fee schedule take effect?',
        question_text_vi: 'Khi nào biểu phí mới sẽ bắt đầu có hiệu lực?',
        question_data: {
          options: [
            { key: 'A', text: 'July 1', is_correct: true },
            { key: 'B', text: 'June 1', is_correct: false },
            { key: 'C', text: 'June 25', is_correct: false },
            { key: 'D', text: 'August 31', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bài viết ghi: "Effective July 1, Metro National Bank will be updating the fee schedule".',
          explanation_vi: 'Ngày 1 tháng 7.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7_4.toString(),
        context_id: 'BANKING_FINANCE',
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY_IN_CONTEXT',
        question_text_en: 'The word "waived" in the text is closest in meaning to:',
        question_text_vi: 'Từ "waived" trong đoạn văn gần nghĩa nhất với từ nào:',
        question_data: {
          options: [
            { key: 'A', text: 'cancelled or removed', is_correct: true },
            { key: 'B', text: 'doubled', is_correct: false },
            { key: 'C', text: 'refunded later', is_correct: false },
            { key: 'D', text: 'calculated', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"fee waived" có nghĩa là được bãi bỏ/miễn phí ("cancelled or removed").',
          explanation_vi: '"waived" = được bãi bỏ / miễn phí.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // ========================================================================
    // DẠNG 3: REAL-WORLD TASK-BASED READING - 4 Bài mới
    // ========================================================================

    // 3.1 Task: Selecting a Coworking Space (Context: OFFICE)
    const task_1 = new ObjectId();
    await passagesColl.insertOne({
      _id: task_1,
      title: 'Task Scenario: Choosing a Coworking Space for a Startup Team',
      title_vi: 'Nhiệm vụ: Chọn không gian làm việc Coworking cho nhóm Startup',
      content: 'You are an operations manager looking for a dedicated office space for your 6-member tech team. Your requirements: 24/7 access, private meeting room hours (at least 10 hrs/month), budget under $1,200/month, and located near a subway station.',
      content_summary: 'Lựa chọn Coworking space cho 6 người: 24/7 access, meeting room >= 10h, ngân sách < $1200, gần ga tàu điện.',
      word_count: 110,
      estimated_reading_time_minutes: 2,
      reading_type: 'REAL_WORLD_TASK',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      context_id: 'OFFICE',
      tags: ['coworking', 'startup', 'office_space'],
      passage_metadata: {
        scenario_title: 'Nhiệm vụ: Thuê văn phòng Coworking',
        scenario_description: 'Bạn đang tìm văn phòng làm việc cho nhóm 6 lập trình viên. Hãy so sánh 4 không gian Coworking dưới đây để chọn nơi đáp ứng đúng 100% tiêu chí:',
        requirements: [
          { id: '1', label: 'Giá thuê dưới $1,200 / tháng' },
          { id: '2', label: 'Mở cửa tự do 24/7' },
          { id: '3', label: 'Bao gồm từ 10 giờ họp phòng riêng trở lên' },
          { id: '4', label: 'Vị trí gần ga tàu điện ngầm (< 5 phút đi bộ)' },
        ],
        data_cards: [
          {
            id: 'space_a',
            title: 'Space A (Hub Central)',
            subtitle: '$1,100 / tháng',
            details: {
              'Giờ mở cửa': '24/7 Access',
              'Phòng họp miễn phí': '15 giờ / tháng',
              'Khoảng cách Ga tàu điện': '2 phút đi bộ',
            },
          },
          {
            id: 'space_b',
            title: 'Space B (Innovation Lab)',
            subtitle: '$950 / tháng',
            details: {
              'Giờ mở cửa': '8:00 AM - 8:00 PM',
              'Phòng họp miễn phí': '12 giờ / tháng',
              'Khoảng cách Ga tàu điện': '4 phút đi bộ',
            },
          },
          {
            id: 'space_c',
            title: 'Space C (Work Loft)',
            subtitle: '$1,300 / tháng',
            details: {
              'Giờ mở cửa': '24/7 Access',
              'Phòng họp miễn phí': '20 giờ / tháng',
              'Khoảng cách Ga tàu điện': '1 phút đi bộ',
            },
          },
          {
            id: 'space_d',
            title: 'Space D (Tech Nest)',
            subtitle: '$1,050 / tháng',
            details: {
              'Giờ mở cửa': '24/7 Access',
              'Phòng họp miễn phí': '5 giờ / tháng',
              'Khoảng cách Ga tàu điện': '3 phút đi bộ',
            },
          },
        ],
      },
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: task_1.toString(),
        context_id: 'OFFICE',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TASK_CONSTRAINTS',
        question_text_en: 'Which coworking space best matches ALL requirements?',
        question_text_vi: 'Không gian coworking nào đáp ứng TẤT CẢ tiêu chí?',
        question_data: {
          options: [
            { key: 'A', text: 'Space A (Hub Central)', is_correct: true },
            { key: 'B', text: 'Space B (Innovation Lab)', is_correct: false },
            { key: 'C', text: 'Space C (Work Loft)', is_correct: false },
            { key: 'D', text: 'Space D (Tech Nest)', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Space A ($1100 < $1200, mở 24/7, 15h phòng họp > 10h, 2 phút đi bộ tới tàu điện).',
          explanation_vi: 'Space A đáp ứng 100% điều kiện.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: task_1.toString(),
        context_id: 'OFFICE',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TASK_CONSTRAINTS',
        question_text_en: 'Why is Space B unsuitable for the team?',
        question_text_vi: 'Tại sao Space B lại KHÔNG phù hợp với nhóm?',
        question_data: {
          options: [
            { key: 'A', text: 'It closes at 8:00 PM and does not offer 24/7 access.', is_correct: true },
            { key: 'B', text: 'It exceeds the $1,200 monthly budget limit.', is_correct: false },
            { key: 'C', text: 'It is too far from the subway station.', is_correct: false },
            { key: 'D', text: 'It does not provide meeting rooms.', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Space B đóng cửa lúc 8h tối, không mở 24/7.',
          explanation_vi: 'Giờ mở cửa giới hạn (8 AM - 8 PM).',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // 3.2 Task: Selecting a Flight Itinerary (Context: AIRPORT_TERMINAL)
    const task_2 = new ObjectId();
    await passagesColl.insertOne({
      _id: task_2,
      title: 'Task Scenario: Booking a Connecting Flight to London',
      title_vi: 'Nhiệm vụ: Đặt vé máy bay nối chuyến đi London',
      content: 'You need to book a flight ticket from New York (JFK) to London (LHR) for a business presentation. Requirements: Departure after 6:00 PM, maximum 1 layover stop under 2 hours, total ticket price under $750, arrival before 10:00 AM local time.',
      content_summary: 'Đặt vé máy bay đi London: cất cánh sau 18h, transit < 2h, giá < $750, hạ cánh trước 10h sáng.',
      word_count: 105,
      estimated_reading_time_minutes: 2,
      reading_type: 'REAL_WORLD_TASK',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      context_id: 'AIRPORT_TERMINAL',
      tags: ['flight', 'airline', 'travel_booking'],
      passage_metadata: {
        scenario_title: 'Nhiệm vụ: Chọn chuyến bay đi London',
        scenario_description: 'Bạn cần đặt chuyến bay cho sếp đi dự hội thảo tại London. Đánh giá 4 lựa chọn chuyến bay sau:',
        requirements: [
          { id: '1', label: 'Cất cánh sau 6:00 PM (18:00)' },
          { id: '2', label: 'Thời gian nối chuyến (Layover) dưới 2 tiếng' },
          { id: '3', label: 'Giá vé dưới $750' },
          { id: '4', label: 'Đến London trước 10:00 AM giờ địa phương' },
        ],
        data_cards: [
          {
            id: 'flight_1',
            title: 'Flight 1 (AirGlobal 402)',
            subtitle: '$680',
            details: {
              'Giờ cất cánh': '7:30 PM',
              'Quá cảnh (Layover)': '1h 30m tại Dublin',
              'Giờ đến London': '8:45 AM',
            },
          },
          {
            id: 'flight_2',
            title: 'Flight 2 (TransAtlantic 109)',
            subtitle: '$710',
            details: {
              'Giờ cất cánh': '5:15 PM',
              'Quá cảnh (Layover)': '1h 15m tại Boston',
              'Giờ đến London': '6:30 AM',
            },
          },
          {
            id: 'flight_3',
            title: 'Flight 3 (EuroFly 88)',
            subtitle: '$640',
            details: {
              'Giờ cất cánh': '8:00 PM',
              'Quá cảnh (Layover)': '3h 45m tại Paris',
              'Giờ đến London': '11:15 AM',
            },
          },
          {
            id: 'flight_4',
            title: 'Flight 4 (Royal Airways 12)',
            subtitle: '$890',
            details: {
              'Giờ cất cánh': '9:10 PM',
              'Quá cảnh (Layover)': 'Direct (Bay thẳng)',
              'Giờ đến London': '9:00 AM',
            },
          },
        ],
      },
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: task_2.toString(),
        context_id: 'AIRPORT_TERMINAL',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TASK_CONSTRAINTS',
        question_text_en: 'Which flight itinerary meets ALL criteria?',
        question_text_vi: 'Chuyến bay nào đáp ứng TẤT CẢ tiêu chí?',
        question_data: {
          options: [
            { key: 'A', text: 'Flight 1 (AirGlobal 402)', is_correct: true },
            { key: 'B', text: 'Flight 2 (TransAtlantic 109)', is_correct: false },
            { key: 'C', text: 'Flight 3 (EuroFly 88)', is_correct: false },
            { key: 'D', text: 'Flight 4 (Royal Airways 12)', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Flight 1 cất cánh 7:30 PM (> 6 PM), layover 1h30 (< 2h), giá $680 (< $750), đến 8:45 AM (< 10 AM).',
          explanation_vi: 'Chuyến Flight 1 thỏa mãn 100% điều kiện.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: task_2.toString(),
        context_id: 'AIRPORT_TERMINAL',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TASK_CONSTRAINTS',
        question_text_en: 'Why is Flight 4 disqualified?',
        question_text_vi: 'Tại sao Chuyến 4 lại bị loại?',
        question_data: {
          options: [
            { key: 'A', text: 'The ticket price of $890 exceeds the $750 budget.', is_correct: true },
            { key: 'B', text: 'It arrives in London after 10:00 AM.', is_correct: false },
            { key: 'C', text: 'The layover is over 2 hours.', is_correct: false },
            { key: 'D', text: 'It departs before 6:00 PM.', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Flight 4 có giá $890, vượt quá ngân sách $750.',
          explanation_vi: 'Giá vé $890 vượt quá ngân sách $750.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // ========================================================================
    // DẠNG 4: INFORMATION MATCHING - 4 Bài mới
    // ========================================================================

    // 4.1 Info Matching: University Library Rules (Context: EDUCATION)
    const match_1 = new ObjectId();
    await passagesColl.insertOne({
      _id: match_1,
      title: 'University Library Resources & Borrowing Guidelines',
      title_vi: 'Quy định mượn trả tài nguyên Thư viện Đại học',
      content: 'Match the library policy statements to paragraphs [A], [B], [C], [D].',
      content_summary: 'Quy định thư viện [A], [B], [C], [D].',
      word_count: 120,
      estimated_reading_time_minutes: 2,
      reading_type: 'INFO_MATCHING',
      cefr_level: 'B1',
      difficulty_level: 'EASY',
      context_id: 'EDUCATION',
      tags: ['library', 'university', 'rules'],
      passage_metadata: {
        info_paragraphs: [
          {
            key: 'A',
            title: 'Book Borrowing Limits',
            text: 'Undergraduate students may borrow up to 5 books for 14 days, while postgraduate researchers may borrow up to 12 books for 30 days. Renewals can be requested online up to two times.',
          },
          {
            key: 'B',
            title: 'Study Room Reservation',
            text: 'Group study rooms must be reserved online at least 24 hours in advance. A minimum group size of 3 students is required to hold a reservation.',
          },
          {
            key: 'C',
            title: 'Overdue Fines Policy',
            text: 'A late fee of $0.50 per item per day will be charged for regular books, while reserved reference textbooks incur a fee of $2.00 per hour overdue.',
          },
          {
            key: 'D',
            title: 'Printing and Scanning Services',
            text: 'Black-and-white printing is free up to 50 pages per semester. Color printing costs $0.15 per page and requires funds loaded onto your student ID card.',
          },
        ],
      },
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: match_1.toString(),
        context_id: 'EDUCATION',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARAGRAPH_MATCHING',
        question_text_en: 'Which paragraph mentions daily fees for returning general books late?',
        question_text_vi: 'Đoạn văn nào nêu mức phạt theo ngày đối với việc trả sách muộn?',
        question_data: {
          options: [
            { key: 'A', text: 'Paragraph [A]', is_correct: false },
            { key: 'B', text: 'Paragraph [B]', is_correct: false },
            { key: 'C', text: 'Paragraph [C]', is_correct: true },
            { key: 'D', text: 'Paragraph [D]', is_correct: false },
          ],
          correct_answer: 'C',
          explanation: 'Đoạn [C] quy định phí phạt muộn $0.50/ngày ("late fee of $0.50 per item per day").',
          explanation_vi: 'Đoạn [C].',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: match_1.toString(),
        context_id: 'EDUCATION',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARAGRAPH_MATCHING',
        question_text_en: 'Which paragraph outlines the quota for free black-and-white printing?',
        question_text_vi: 'Đoạn văn nào nêu hạn mức in ấn đen trắng miễn phí?',
        question_data: {
          options: [
            { key: 'A', text: 'Paragraph [A]', is_correct: false },
            { key: 'B', text: 'Paragraph [B]', is_correct: false },
            { key: 'C', text: 'Paragraph [C]', is_correct: false },
            { key: 'D', text: 'Paragraph [D]', is_correct: true },
          ],
          correct_answer: 'D',
          explanation: 'Đoạn [D] ghi: "Black-and-white printing is free up to 50 pages per semester".',
          explanation_vi: 'Đoạn [D].',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // 4.2 Info Matching: E-Commerce Warranty Policy (Context: SHOPPING_RETAIL)
    const match_2 = new ObjectId();
    await passagesColl.insertOne({
      _id: match_2,
      title: 'Consumer Electronics Product Warranty Coverage',
      title_vi: 'Quy định Bảo hành Sản phẩm Thiết bị Điện tử',
      content: 'Match the warranty terms to paragraphs [A], [B], [C], [D].',
      content_summary: 'Chính sách bảo hành thiết bị điện tử [A], [B], [C], [D].',
      word_count: 125,
      estimated_reading_time_minutes: 2,
      reading_type: 'INFO_MATCHING',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      context_id: 'SHOPPING_RETAIL',
      tags: ['warranty', 'electronics', 'consumer_rights'],
      passage_metadata: {
        info_paragraphs: [
          {
            key: 'A',
            title: 'Standard Manufacturer Warranty',
            text: 'All brand-new electronic devices come with a 12-month limited manufacturer warranty covering internal hardware defects and factory assembly errors.',
          },
          {
            key: 'B',
            title: 'Exclusions from Coverage',
            text: 'Damage caused by accidental drops, liquid spills, unauthorized battery replacements, or software modifications will void the warranty immediately.',
          },
          {
            key: 'C',
            title: 'Submitting a Warranty Claim',
            text: 'To initiate a repair claim, customers must register their product online within 14 days of purchase and present the original purchase receipt.',
          },
          {
            key: 'D',
            title: 'Extended Protection Plan Option',
            text: 'An optional 2-year extended warranty plan can be purchased within 30 days of sale, offering free battery replacements and screen repair coverage.',
          },
        ],
      },
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: match_2.toString(),
        context_id: 'SHOPPING_RETAIL',
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARAGRAPH_MATCHING',
        question_text_en: 'Which paragraph specifies actions that will cancel the warranty?',
        question_text_vi: 'Đoạn văn nào chỉ ra các hành động làm huỷ bỏ bảo hành?',
        question_data: {
          options: [
            { key: 'A', text: 'Paragraph [A]', is_correct: false },
            { key: 'B', text: 'Paragraph [B]', is_correct: true },
            { key: 'C', text: 'Paragraph [C]', is_correct: false },
            { key: 'D', text: 'Paragraph [D]', is_correct: false },
          ],
          correct_answer: 'B',
          explanation: 'Đoạn [B] ghi rõ đánh rơi, dính nước, tự thay pin sẽ "void the warranty immediately".',
          explanation_vi: 'Đoạn [B].',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: match_2.toString(),
        context_id: 'SHOPPING_RETAIL',
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARAGRAPH_MATCHING',
        question_text_en: 'Which paragraph details the purchase of extra coverage for screen repairs?',
        question_text_vi: 'Đoạn văn nào nêu việc mua gói bảo hiểm thêm cho sửa chữa màn hình?',
        question_data: {
          options: [
            { key: 'A', text: 'Paragraph [A]', is_correct: false },
            { key: 'B', text: 'Paragraph [B]', is_correct: false },
            { key: 'C', text: 'Paragraph [C]', is_correct: false },
            { key: 'D', text: 'Paragraph [D]', is_correct: true },
          ],
          correct_answer: 'D',
          explanation: 'Đoạn [D] quy định gói extended warranty hỗ trợ sửa màn hình và thay pin.',
          explanation_vi: 'Đoạn [D].',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    console.log('🎉 Seeded 16 Extended Reading Passages & Questions with CONTEXT_ID successfully!');
  } catch (err) {
    console.error('❌ Error seeding Mongo data:', err);
  } finally {
    if (client!) await client.close();
  }
}

seedExtendedReadingData();

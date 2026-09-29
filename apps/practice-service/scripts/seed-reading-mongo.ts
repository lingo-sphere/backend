import * as dotenv from 'dotenv';
import path from 'path';

const envPath = path.join(__dirname, '..', '..', '..', '.env');
dotenv.config({ path: envPath });

import { fixDnsForAtlas } from '../../../libs/common/src/utils/dns-fix';
fixDnsForAtlas();

import { MongoClient, ObjectId } from 'mongodb';

const MONGODB_URI = process.env.MONGODB_URI_PRACTICE || 'mongodb://nguyentannghi5722_db_user:dVTaA63t2DzGFnE4@cluster0.cdxxx1g.mongodb.net:27017/practice_db?appName=Cluster0';

async function seedReadingData() {
  console.log('🚀 Connecting to MongoDB:', MONGODB_URI);
  let client: MongoClient;

  try {
    client = new MongoClient(MONGODB_URI);
    await client.connect();
    console.log('✅ Connected to MongoDB successfully');

    const db = client.db();
    const passagesColl = db.collection('reading_passages');
    const itemsColl = db.collection('practice_items');

    // ------------------------------------------------------------------------
    // 1. TOEIC PART 6: Text Completion
    // ------------------------------------------------------------------------
    console.log('📝 Seeding TOEIC Part 6 Passage...');
    const p6Id = new ObjectId();
    await passagesColl.insertOne({
      _id: p6Id,
      title: 'MEMORANDUM: Updated Remote Work Policy',
      title_vi: 'THÔNG BÁO: Cập nhật chính sách làm việc từ xa',
      content: `TO: All Staff Members
FROM: Human Resources Department
DATE: October 15
SUBJECT: Updated Remote Work Guidelines

Please be advised that the management has recently revised our company's remote work policy. Starting next month, all eligible employees [1] to work from home up to two days per week.

To qualify for this option, employees must first complete their probationary period and obtain written approval from their direct supervisor. Furthermore, team members must ensure that they have a stable internet connection [2] their remote working hours.

[3] . Any technical difficulties experienced during work hours should be reported to the IT Helpdesk immediately.

We believe this flexible arrangement will significantly improve work-life balance while [4] high productivity levels across all departments.`,
      content_summary: 'Thông báo cập nhật chính sách làm việc từ xa 2 ngày/tuần cho nhân viên.',
      word_count: 120,
      estimated_reading_time_minutes: 2,
      reading_type: 'PART_6',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      tags: ['office', 'policy', 'remote_work'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p6Id.toString(),
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_TENSE',
        question_text_en: 'Choose the correct verb form for blank [1]:',
        question_text_vi: 'Chọn dạng động từ đúng cho vị trí [1]:',
        question_data: {
          options: [
            { key: 'A', text: 'will be allowed', is_correct: true },
            { key: 'B', text: 'allowed', is_correct: false },
            { key: 'C', text: 'were allowing', is_correct: false },
            { key: 'D', text: 'allow', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Thì tương lai đơn dạng bị động "will be allowed" là chính xác cho vế "Starting next month".',
          explanation_vi: 'Thì tương lai đơn bị động.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6Id.toString(),
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY',
        question_text_en: 'Choose the correct preposition for blank [2]:',
        question_text_vi: 'Chọn giới từ đúng cho vị trí [2]:',
        question_data: {
          options: [
            { key: 'A', text: 'during', is_correct: true },
            { key: 'B', text: 'between', is_correct: false },
            { key: 'C', text: 'across', is_correct: false },
            { key: 'D', text: 'along', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"during" đi kèm danh từ "remote working hours".',
          explanation_vi: '"during" (trong suốt thời gian).',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6Id.toString(),
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SENTENCE_INSERTION',
        question_text_en: 'Which sentence best fits blank [3]?',
        question_text_vi: 'Câu nào phù hợp nhất cho vị trí [3]?',
        question_data: {
          options: [
            { key: 'A', text: 'Core working hours from 9:00 AM to 5:00 PM must be strictly observed.', is_correct: true },
            { key: 'B', text: 'The office cafeteria will open early tomorrow morning.', is_correct: false },
            { key: 'C', text: 'Annual bonuses will be distributed at the end of December.', is_correct: false },
            { key: 'D', text: 'Please return all company laptops to the reception desk.', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Câu A quy định giờ làm việc cốt lõi, phù hợp ngữ cảnh.',
          explanation_vi: 'Quy định giờ làm việc cốt lõi từ 9:00 sáng đến 5:00 chiều.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p6Id.toString(),
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARTS_OF_SPEECH',
        question_text_en: 'Choose the correct word for blank [4]:',
        question_text_vi: 'Chọn từ đúng cho vị trí [4]:',
        question_data: {
          options: [
            { key: 'A', text: 'maintaining', is_correct: true },
            { key: 'B', text: 'maintenance', is_correct: false },
            { key: 'C', text: 'maintainable', is_correct: false },
            { key: 'D', text: 'maintained', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Dùng V-ing "maintaining" sau liên từ "while".',
          explanation_vi: 'V-ing "maintaining" đi sau "while".',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // ------------------------------------------------------------------------
    // 2. TOEIC PART 7: Document Reading (Email)
    // ------------------------------------------------------------------------
    console.log('📑 Seeding TOEIC Part 7 Passage...');
    const p7Id = new ObjectId();
    await passagesColl.insertOne({
      _id: p7Id,
      title: 'Email: Inquiry About Catering Services',
      title_vi: 'Email: Hỏi về dịch vụ tiệc lưu động',
      content: `FROM: Sarah Jenkins <s.jenkins@brightstar.com>
TO: Mark Rivera <info@riveracatering.com>
DATE: November 12
SUBJECT: Catering Inquiry for Annual Gala

Dear Mr. Rivera,

I am writing to inquire about your catering services for our upcoming Annual Client Appreciation Gala on Friday, December 8. We expect approximately 150 guests to attend the event at the Grand Horizon Ballroom.

We would prefer a three-course plated dinner with vegetarian and gluten-free menu options available. Additionally, we will require beverage service throughout the evening from 6:30 PM to 10:00 PM.

Could you please send us a detailed price quotation and your available menu selections for large corporate events? We would appreciate receiving this information by this Friday, November 17, as our planning committee will meet early next week to finalize vendor contracts.

Thank you for your assistance.

Sincerely,
Sarah Jenkins
Event Manager, BrightStar Financial`,
      content_summary: 'Email của Sarah Jenkins đặt vấn đề báo giá tiệc Gala công ty 150 khách.',
      word_count: 140,
      estimated_reading_time_minutes: 3,
      reading_type: 'PART_7',
      cefr_level: 'B2',
      difficulty_level: 'MEDIUM',
      tags: ['email', 'business', 'event'],
      status: 'PUBLISHED',
      total_attempts: 0,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await itemsColl.insertMany([
      {
        domain: 'READING',
        passage_id: p7Id.toString(),
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MAIN_IDEA',
        question_text_en: 'What is the main purpose of the email?',
        question_text_vi: 'Mục đích chính của email là gì?',
        question_data: {
          options: [
            { key: 'A', text: 'To request a price quotation for an event', is_correct: true },
            { key: 'B', text: 'To cancel a venue reservation', is_correct: false },
            { key: 'C', text: 'To apply for a job position at Rivera Catering', is_correct: false },
            { key: 'D', text: 'To complain about poor food service', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Sarah xin báo giá tiệc Gala ("send us a detailed price quotation").',
          explanation_vi: 'Yêu cầu báo giá dịch vụ tiệc.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7Id.toString(),
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SPECIFIC_DETAIL',
        question_text_en: 'How many guests are expected at the Gala?',
        question_text_vi: 'Bao nhiêu quan khách dự kiến tham dự?',
        question_data: {
          options: [
            { key: 'A', text: 'Approximately 150 guests', is_correct: true },
            { key: 'B', text: 'Exactly 50 guests', is_correct: false },
            { key: 'C', text: 'Over 300 guests', is_correct: false },
            { key: 'D', text: '100 guests', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bài đọc đề cập "expect approximately 150 guests".',
          explanation_vi: 'Khoảng 150 khách.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7Id.toString(),
        question_number: 3,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SPECIFIC_DETAIL',
        question_text_en: 'By what date does Ms. Jenkins need the response?',
        question_text_vi: 'Cô Jenkins cần câu trả lời trước ngày nào?',
        question_data: {
          options: [
            { key: 'A', text: 'November 17', is_correct: true },
            { key: 'B', text: 'December 8', is_correct: false },
            { key: 'C', text: 'November 12', is_correct: false },
            { key: 'D', text: 'December 31', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Bài viết đề cập: "receiving this information by this Friday, November 17".',
          explanation_vi: 'Thứ Sáu, ngày 17 tháng 11.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: p7Id.toString(),
        question_number: 4,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VOCABULARY_IN_CONTEXT',
        question_text_en: 'The word "finalize" in paragraph 3 is closest in meaning to:',
        question_text_vi: 'Từ "finalize" ở đoạn 3 gần nghĩa nhất với từ nào:',
        question_data: {
          options: [
            { key: 'A', text: 'complete', is_correct: true },
            { key: 'B', text: 'start', is_correct: false },
            { key: 'C', text: 'reject', is_correct: false },
            { key: 'D', text: 'discuss', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: '"finalize" có nghĩa là hoàn tất chốt hợp đồng ("complete").',
          explanation_vi: '"finalize" = hoàn tất / chốt hợp đồng.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // ------------------------------------------------------------------------
    // 3. REAL-WORLD TASK-BASED READING: Hotel Booking
    // ------------------------------------------------------------------------
    console.log('🎯 Seeding Real-World Task Passage...');
    const taskId = new ObjectId();
    await passagesColl.insertOne({
      _id: taskId,
      title: 'Task Scenario: Finding a Hotel for a 3-Day Business Trip',
      title_vi: 'Giải quyết nhiệm vụ: Tìm khách sạn công tác 3 ngày',
      content: 'You are an executive assistant planning a 3-day business trip to Chicago for your team manager. Your manager needs a hotel with free Wi-Fi, included breakfast, located within 20 minutes from O’Hare Airport, and under $100 per night.',
      content_summary: 'Tìm khách sạn đáp ứng 4 tiêu chí: Wi-Fi free, ăn sáng, < 20 phút tới sân bay, giá < $100/đêm.',
      word_count: 100,
      estimated_reading_time_minutes: 2,
      reading_type: 'REAL_WORLD_TASK',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      tags: ['hotel', 'booking', 'business_trip'],
      passage_metadata: {
        scenario_title: 'Nhiệm vụ: Tìm khách sạn công tác',
        scenario_description: 'Bạn là trợ lý đang tìm khách sạn cho sếp đi công tác 3 ngày. Bạn cần tìm đáp án phù hợp với tất cả các ràng buộc sau:',
        requirements: [
          { id: '1', label: 'Ngân sách dưới $100 / đêm' },
          { id: '2', label: 'Bao gồm ăn sáng miễn phí' },
          { id: '3', label: 'Có Wifi tốc độ cao miễn phí' },
          { id: '4', label: 'Cách sân bay dưới 20 phút đi xe' },
        ],
        data_cards: [
          {
            id: 'hotel_a',
            title: 'Hotel A (Grand Plaza)',
            subtitle: '$85 / đêm',
            details: {
              'Wi-Fi': 'Free',
              'Ăn sáng': 'Bao gồm (Included)',
              'Khoảng cách sân bay': '30 phút đi xe',
            },
          },
          {
            id: 'hotel_b',
            title: 'Hotel B (Express Inn)',
            subtitle: '$75 / đêm',
            details: {
              'Wi-Fi': 'Free',
              'Ăn sáng': 'Không bao gồm ($15 phụ phí)',
              'Khoảng cách sân bay': '10 phút đi xe',
            },
          },
          {
            id: 'hotel_c',
            title: 'Hotel C (Airport Comfort Suites)',
            subtitle: '$95 / đêm',
            details: {
              'Wi-Fi': 'Free',
              'Ăn sáng': 'Bao gồm (Included)',
              'Khoảng cách sân bay': '15 phút đi xe',
            },
          },
          {
            id: 'hotel_d',
            title: 'Hotel D (Luxury Crown)',
            subtitle: '$120 / đêm',
            details: {
              'Wi-Fi': 'Free',
              'Ăn sáng': 'Bao gồm (Included)',
              'Khoảng cách sân bay': '12 phút đi xe',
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
        passage_id: taskId.toString(),
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TASK_CONSTRAINTS',
        question_text_en: 'Which hotel best satisfies ALL of the manager’s requirements?',
        question_text_vi: 'Khách sạn nào đáp ứng TẤT CẢ tiêu chí của sếp?',
        question_data: {
          options: [
            { key: 'A', text: 'Hotel A', is_correct: false },
            { key: 'B', text: 'Hotel B', is_correct: false },
            { key: 'C', text: 'Hotel C', is_correct: true },
            { key: 'D', text: 'Hotel D', is_correct: false },
          ],
          correct_answer: 'C',
          explanation: 'Hotel C có giá $95 (< $100), bao gồm ăn sáng, Wi-Fi free, và chỉ cách sân bay 15 phút (< 20 phút).',
          explanation_vi: 'Hotel C đáp ứng 100% tiêu chí.',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: taskId.toString(),
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TASK_CONSTRAINTS',
        question_text_en: 'Why is Hotel A NOT suitable for this business trip?',
        question_text_vi: 'Tại sao Hotel A lại KHÔNG phù hợp cho chuyến đi này?',
        question_data: {
          options: [
            { key: 'A', text: 'It takes 30 minutes to reach the airport, which exceeds the 20-minute limit.', is_correct: true },
            { key: 'B', text: 'It costs over $100 per night.', is_correct: false },
            { key: 'C', text: 'It does not offer free Wi-Fi.', is_correct: false },
            { key: 'D', text: 'It does not serve breakfast.', is_correct: false },
          ],
          correct_answer: 'A',
          explanation: 'Hotel A cách sân bay 30 phút, vi phạm tiêu chí dưới 20 phút.',
          explanation_vi: 'Thời gian di chuyển tới sân bay vượt quá 20 phút (30 phút).',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    // ------------------------------------------------------------------------
    // 4. INFORMATION MATCHING: Return Policy
    // ------------------------------------------------------------------------
    console.log('🧩 Seeding Information Matching Passage...');
    const matchId = new ObjectId();
    await passagesColl.insertOne({
      _id: matchId,
      title: 'Company Return & Exchange Policy Guidelines',
      title_vi: 'Quy định Hướng dẫn Đổi trả Hàng hóa Công ty',
      content: 'Read paragraphs [A], [B], [C], [D] regarding customer returns.',
      content_summary: 'Các chính sách đổi trả hàng hóa [A], [B], [C], [D].',
      word_count: 110,
      estimated_reading_time_minutes: 2,
      reading_type: 'INFO_MATCHING',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      tags: ['policy', 'shopping', 'returns'],
      passage_metadata: {
        info_paragraphs: [
          {
            key: 'A',
            title: 'Standard Return Window',
            text: 'Customers may return any unopened merchandise within 30 days of purchase for a full refund back to the original payment method. Original receipt or proof of purchase is strictly required.',
          },
          {
            key: 'B',
            title: 'Defective Products & Warranties',
            text: 'If an item is damaged or defective upon arrival, the company will provide a free replacement or store credit. Return shipping fees will be fully covered by the company.',
          },
          {
            key: 'C',
            title: 'Final Sale & Clearance Items',
            text: 'All items purchased under clearance, seasonal sales, or marked as "Final Sale" cannot be returned, exchanged, or refunded under any circumstances.',
          },
          {
            key: 'D',
            title: 'International Orders Policy',
            text: 'For orders shipped outside the domestic territory, customers are responsible for paying all return shipping costs and local customs duties fees.',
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
        passage_id: matchId.toString(),
        question_number: 1,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARAGRAPH_MATCHING',
        question_text_en: 'Which paragraph mentions that clearance sale items cannot be refunded?',
        question_text_vi: 'Đoạn văn nào đề cập rằng các mặt hàng giảm giá dọn kho không được hoàn tiền?',
        question_data: {
          options: [
            { key: 'A', text: 'Paragraph [A]', is_correct: false },
            { key: 'B', text: 'Paragraph [B]', is_correct: false },
            { key: 'C', text: 'Paragraph [C]', is_correct: true },
            { key: 'D', text: 'Paragraph [D]', is_correct: false },
          ],
          correct_answer: 'C',
          explanation: 'Đoạn [C] ghi rõ "clearance, seasonal sales, or marked as Final Sale cannot be returned".',
          explanation_vi: 'Đoạn [C].',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
      {
        domain: 'READING',
        passage_id: matchId.toString(),
        question_number: 2,
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARAGRAPH_MATCHING',
        question_text_en: 'Which paragraph states that return shipping is covered for damaged goods?',
        question_text_vi: 'Đoạn văn nào nêu rằng phí vận chuyển đổi trả được chi trả cho hàng hóa hỏng?',
        question_data: {
          options: [
            { key: 'A', text: 'Paragraph [A]', is_correct: false },
            { key: 'B', text: 'Paragraph [B]', is_correct: true },
            { key: 'C', text: 'Paragraph [C]', is_correct: false },
            { key: 'D', text: 'Paragraph [D]', is_correct: false },
          ],
          correct_answer: 'B',
          explanation: 'Đoạn [B] ghi rõ "Return shipping fees will be fully covered by the company".',
          explanation_vi: 'Đoạn [B].',
        },
        status: 'PUBLISHED',
        created_at: new Date(),
      },
    ]);

    console.log('🎉 Seeded 4 Reading Passages and 12 Questions successfully into MongoDB!');
  } catch (err) {
    console.error('❌ Error seeding Mongo data:', err);
  } finally {
    if (client!) await client.close();
  }
}

seedReadingData();

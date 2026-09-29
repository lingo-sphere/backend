/**
 * @file seed-reading-practice.ts
 * @description Script nạp dữ liệu mẫu cho Reading Practice (Part 6, Part 7, Real-World Task, Info Matching)
 */

import { NestFactory } from '@nestjs/core';
import { PracticeServiceModule } from '../src/practice-service.module';
import { ReadingPracticeService } from '../src/modules/core/services/reading-practice.service';

async function bootstrap() {
  console.log('🚀 Bắt đầu nạp dữ liệu mẫu Reading Practice...');
  const app = await NestFactory.createApplicationContext(PracticeServiceModule);
  const readingService = app.get(ReadingPracticeService);

  try {
    // ------------------------------------------------------------------------
    // 1. TOEIC PART 6: Text Completion (Memo về chính sách làm việc từ xa)
    // ------------------------------------------------------------------------
    console.log('📝 Creating TOEIC Part 6 Passage...');
    const part6Passage = await readingService.createPassage({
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
      reading_type: 'PART_6',
      cefr_level: 'B1',
      difficulty_level: 'MEDIUM',
      tags: ['office', 'policy', 'remote_work'],
    });

    const p6Id = (part6Passage as any)._id;

    // Part 6 Questions (4 câu)
    await readingService.createQuestion({
      passage_id: p6Id,
      question_number: 1,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'VERB_TENSE',
      question_text_en: 'Choose the correct verb form for blank [1]:',
      question_text_vi: 'Chọn dạng động từ đúng cho vị trí [1]:',
      options: [
        { key: 'A', text: 'will be allowed', is_correct: true },
        { key: 'B', text: 'allowed', is_correct: false },
        { key: 'C', text: 'were allowing', is_correct: false },
        { key: 'D', text: 'allow', is_correct: false },
      ],
      correct_answer: 'A',
      explanation: 'Vế câu chỉ hành động trong tương lai ("Starting next month"), thể bị động "will be allowed" là chính xác.',
      explanation_vi: 'Thì tương lai đơn dạng bị động "will be allowed" (sẽ được cho phép).',
    });

    await readingService.createQuestion({
      passage_id: p6Id,
      question_number: 2,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'VOCABULARY',
      question_text_en: 'Choose the correct preposition for blank [2]:',
      question_text_vi: 'Chọn giới từ đúng cho vị trí [2]:',
      options: [
        { key: 'A', text: 'during', is_correct: true },
        { key: 'B', text: 'between', is_correct: false },
        { key: 'C', text: 'across', is_correct: false },
        { key: 'D', text: 'along', is_correct: false },
      ],
      correct_answer: 'A',
      explanation: '"during" đi kèm danh từ "remote working hours" chỉ khoảng thời gian diễn ra.',
      explanation_vi: '"during" (trong suốt khoảng thời gian).',
    });

    await readingService.createQuestion({
      passage_id: p6Id,
      question_number: 3,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'SENTENCE_INSERTION',
      question_text_en: 'Which sentence best fits blank [3]?',
      question_text_vi: 'Câu nào phù hợp nhất cho vị trí [3]?',
      options: [
        { key: 'A', text: 'Core working hours from 9:00 AM to 5:00 PM must be strictly observed.', is_correct: true },
        { key: 'B', text: 'The office cafeteria will open early tomorrow morning.', is_correct: false },
        { key: 'C', text: 'Annual bonuses will be distributed at the end of December.', is_correct: false },
        { key: 'D', text: 'Please return all company laptops to the reception desk.', is_correct: false },
      ],
      correct_answer: 'A',
      explanation: 'Câu A bổ sung thông tin quy định giờ làm việc cốt lõi, phù hợp với ngữ cảnh quy định làm việc từ xa.',
      explanation_vi: 'Giờ làm việc cốt lõi từ 9:00 sáng đến 5:00 chiều phải được tuân thủ nghiêm ngặt.',
    });

    await readingService.createQuestion({
      passage_id: p6Id,
      question_number: 4,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'PARTS_OF_SPEECH',
      question_text_en: 'Choose the correct word for blank [4]:',
      question_text_vi: 'Chọn từ đúng cho vị trí [4]:',
      options: [
        { key: 'A', text: 'maintaining', is_correct: true },
        { key: 'B', text: 'maintenance', is_correct: false },
        { key: 'C', text: 'maintainable', is_correct: false },
        { key: 'D', text: 'maintained', is_correct: false },
      ],
      correct_answer: 'A',
      explanation: 'Sau liên từ "while" rút gọn chủ ngữ dùng V-ing ("while maintaining").',
      explanation_vi: 'V-ing "maintaining" đi sau "while".',
    });

    // ------------------------------------------------------------------------
    // 2. TOEIC PART 7: Document Reading (Email trao đổi công việc)
    // ------------------------------------------------------------------------
    console.log('📑 Creating TOEIC Part 7 Passage...');
    const part7Passage = await readingService.createPassage({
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
      reading_type: 'PART_7',
      cefr_level: 'B2',
      difficulty_level: 'MEDIUM',
      tags: ['email', 'business', 'event'],
    });

    const p7Id = (part7Passage as any)._id;

    // Part 7 Questions (4 câu)
    await readingService.createQuestion({
      passage_id: p7Id,
      question_number: 1,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'MAIN_IDEA',
      question_text_en: 'What is the main purpose of the email?',
      question_text_vi: 'Mục đích chính của email là gì?',
      options: [
        { key: 'A', text: 'To request a price quotation for an event', is_correct: true },
        { key: 'B', text: 'To cancel a venue reservation', is_correct: false },
        { key: 'C', text: 'To apply for a job position at Rivera Catering', is_correct: false },
        { key: 'D', text: 'To complain about poor food service', is_correct: false },
      ],
      correct_answer: 'A',
      explanation: 'Sarah hỏi xin báo giá ("inquire about catering services", "send us a detailed price quotation").',
      explanation_vi: 'Yêu cầu báo giá cho sự kiện Gala.',
    });

    await readingService.createQuestion({
      passage_id: p7Id,
      question_number: 2,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'SPECIFIC_DETAIL',
      question_text_en: 'How many guests are expected at the Gala?',
      question_text_vi: 'Bao nhiêu quan khách dự kiến sẽ tham dự?',
      options: [
        { key: 'A', text: 'Approximately 150 guests', is_correct: true },
        { key: 'B', text: 'Exactly 50 guests', is_correct: false },
        { key: 'C', text: 'Over 300 guests', is_correct: false },
        { key: 'D', text: '100 guests', is_correct: false },
      ],
      correct_answer: 'A',
      explanation: 'Bài viết đề cập: "We expect approximately 150 guests".',
      explanation_vi: 'Khoảng 150 khách.',
    });

    await readingService.createQuestion({
      passage_id: p7Id,
      question_number: 3,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'SPECIFIC_DETAIL',
      question_text_en: 'By what date does Ms. Jenkins need the response?',
      question_text_vi: 'Cô Jenkins cần câu trả lời trước ngày nào?',
      options: [
        { key: 'A', text: 'November 17', is_correct: true },
        { key: 'B', text: 'December 8', is_correct: false },
        { key: 'C', text: 'November 12', is_correct: false },
        { key: 'D', text: 'December 31', is_correct: false },
      ],
      correct_answer: 'A',
      explanation: 'Bài viết đề cập: "receiving this information by this Friday, November 17".',
      explanation_vi: 'Thứ Sáu, ngày 17 tháng 11.',
    });

    await readingService.createQuestion({
      passage_id: p7Id,
      question_number: 4,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'VOCABULARY_IN_CONTEXT',
      question_text_en: 'The word "finalize" in paragraph 3 is closest in meaning to:',
      question_text_vi: 'Từ "finalize" ở đoạn 3 gần nghĩa nhất với từ nào:',
      options: [
        { key: 'A', text: 'complete', is_correct: true },
        { key: 'B', text: 'start', is_correct: false },
        { key: 'C', text: 'reject', is_correct: false },
        { key: 'D', text: 'discuss', is_correct: false },
      ],
      correct_answer: 'A',
      explanation: '"finalize" nghĩa là hoàn tất, chốt hợp đồng ("complete").',
      explanation_vi: '"finalize" = hoàn tất / chốt hợp đồng.',
    });

    // ------------------------------------------------------------------------
    // 3. REAL-WORLD TASK-BASED READING: Hotel Selection Scenario
    // ------------------------------------------------------------------------
    console.log('🎯 Creating Real-World Task Passage...');
    const taskPassage = await readingService.createPassage({
      title: 'Task Scenario: Finding a Hotel for a 3-Day Business Trip',
      title_vi: 'Giải quyết nhiệm vụ: Tìm khách sạn cho chuyến công tác 3 ngày',
      content: 'You are an executive assistant planning a 3-day business trip to Chicago for your team manager. Your manager needs a hotel with free Wi-Fi, included breakfast, located within 20 minutes from O’Hare Airport, and under $100 per night.',
      content_summary: 'Tìm khách sạn đáp ứng 4 tiêu chí: Wi-Fi free, ăn sáng, < 20 phút tới sân bay, giá < $100/đêm.',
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
    });

    const taskId = (taskPassage as any)._id;

    await readingService.createQuestion({
      passage_id: taskId,
      question_number: 1,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'TASK_CONSTRAINTS',
      question_text_en: 'Which hotel best satisfies ALL of the manager’s requirements?',
      question_text_vi: 'Khách sạn nào đáp ứng TẤT CẢ tiêu chí của sếp?',
      options: [
        { key: 'A', text: 'Hotel A', is_correct: false },
        { key: 'B', text: 'Hotel B', is_correct: false },
        { key: 'C', text: 'Hotel C', is_correct: true },
        { key: 'D', text: 'Hotel D', is_correct: false },
      ],
      correct_answer: 'C',
      explanation: 'Hotel C có giá $95 (< $100), bao gồm ăn sáng, Wi-Fi free, và chỉ cách sân bay 15 phút (< 20 phút).',
      explanation_vi: 'Hotel C đáp ứng 100% tiêu chí.',
    });

    await readingService.createQuestion({
      passage_id: taskId,
      question_number: 2,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'TASK_CONSTRAINTS',
      question_text_en: 'Why is Hotel A NOT suitable for this business trip?',
      question_text_vi: 'Tại sao Hotel A lại KHÔNG phù hợp cho chuyến đi này?',
      options: [
        { key: 'A', text: 'It takes 30 minutes to reach the airport, which exceeds the 20-minute limit.', is_correct: true },
        { key: 'B', text: 'It costs over $100 per night.', is_correct: false },
        { key: 'C', text: 'It does not offer free Wi-Fi.', is_correct: false },
        { key: 'D', text: 'It does not serve breakfast.', is_correct: false },
      ],
      correct_answer: 'A',
      explanation: 'Hotel A cách sân bay 30 phút, vi phạm tiêu chí dưới 20 phút.',
      explanation_vi: 'Thời gian đi tới sân bay quá 20 phút (30 phút).',
    });

    // ------------------------------------------------------------------------
    // 4. INFORMATION MATCHING: Policy Guidelines
    // ------------------------------------------------------------------------
    console.log('🧩 Creating Information Matching Passage...');
    const matchingPassage = await readingService.createPassage({
      title: 'Company Return & Exchange Policy Guidelines',
      title_vi: 'Quy định Hướng dẫn Đổi trả Hàng hóa Công ty',
      content: 'Read paragraphs [A], [B], [C], [D] regarding customer returns.',
      content_summary: 'Các chính sách đổi trả hàng hóa [A], [B], [C], [D].',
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
    });

    const matchId = (matchingPassage as any)._id;

    await readingService.createQuestion({
      passage_id: matchId,
      question_number: 1,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'PARAGRAPH_MATCHING',
      question_text_en: 'Which paragraph mentions that clearance sale items cannot be refunded?',
      question_text_vi: 'Đoạn văn nào đề cập rằng các mặt hàng giảm giá dọn kho không được hoàn tiền?',
      options: [
        { key: 'A', text: 'Paragraph [A]', is_correct: false },
        { key: 'B', text: 'Paragraph [B]', is_correct: false },
        { key: 'C', text: 'Paragraph [C]', is_correct: true },
        { key: 'D', text: 'Paragraph [D]', is_correct: false },
      ],
      correct_answer: 'C',
      explanation: 'Đoạn [C] ghi rõ "clearance, seasonal sales, or marked as Final Sale cannot be returned".',
      explanation_vi: 'Đoạn [C].',
    });

    await readingService.createQuestion({
      passage_id: matchId,
      question_number: 2,
      question_type: 'MULTIPLE_CHOICE',
      exercise_type: 'PARAGRAPH_MATCHING',
      question_text_en: 'Which paragraph states that return shipping is covered for damaged goods?',
      question_text_vi: 'Đoạn văn nào nêu rằng phí vận chuyển đổi trả được chi trả cho hàng hóa hỏng?',
      options: [
        { key: 'A', text: 'Paragraph [A]', is_correct: false },
        { key: 'B', text: 'Paragraph [B]', is_correct: true },
        { key: 'C', text: 'Paragraph [C]', is_correct: false },
        { key: 'D', text: 'Paragraph [D]', is_correct: false },
      ],
      correct_answer: 'B',
      explanation: 'Đoạn [B] ghi rõ "Return shipping fees will be fully covered by the company".',
      explanation_vi: 'Đoạn [B].',
    });

    console.log('✅ Đã nạp thành công dữ liệu mẫu cho 4 dạng bài tập Reading Practice!');
  } catch (error) {
    console.error('❌ Lỗi nạp dữ liệu Reading Practice:', error);
  } finally {
    await app.close();
  }
}

bootstrap();

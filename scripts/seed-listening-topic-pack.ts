const { storeMedia, lookupMedia } = require('../apps/media-service/maintenance/managed-media-client.cjs');
/**
 * @file seed-listening-topic-pack.ts
 * @description Seed script tạo bộ bài tập TOEIC đa dạng theo các chủ đề chính:
 *   - WORKPLACE (Nơi làm việc & Công sở)
 *   - RESTAURANT_DINING (Nhà hàng & Ăn uống)
 *   - AIRPORT (Sân bay & Du lịch)
 *   - HOTEL_LODGING (Khách sạn & Lưu trú)
 *   - SHOPPING_RETAIL (Mua sắm & Bán lẻ)
 * Bao gồm đầy đủ:
 *   - Part 1: Photographs (4 lựa chọn A/B/C/D + Ảnh thực tế)
 *   - Part 2: Question - Response (3 lựa chọn A/B/C)
 *   - Part 3: Short Conversations (Đoạn hội thoại + 3 câu hỏi trắc nghiệm)
 *   - Part 4: Short Talks (Độc thoại/Thông báo + 3 câu hỏi trắc nghiệm)
 *   - Dictation: Bài chép chính tả phân đoạn
 * Tích hợp tự động sinh Audio TTS và lưu trữ vĩnh viễn trên Cloudflare R2.
 */

import dns from 'dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import * as dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import mongoose, { Types } from 'mongoose';
import crypto from 'crypto';
import axios from 'axios';

const PRACTICE_DB_URI =
  process.env.MONGODB_PRACTICE_URI ||
  '';

const MEDIA_DB_URI =
  process.env.MONGODB_MEDIA_URI ||
  '';



/**
 * Generate TTS and upload to Cloudflare R2 (Cached by SHA-256 hash)
 */
async function getOrUploadAudio(
  text: string,
  mediaCol: mongoose.mongo.Collection,
): Promise<{ url: string; mediaId: string; durationSeconds: number }> {
  const normalized = text.trim().toLowerCase().replace(/\s+/g, ' ');
  const hash = crypto.createHash('sha256').update(normalized).digest('hex').substring(0, 32);
  const storageKey = `practice/listening/audio/${hash}.mp3`;

  // 1. Kiểm tra cache trong media_files
  const existing = await lookupMedia(storageKey);

  if (existing) {
    return {
      url: storageKey,
      mediaId: existing.media_id,
      durationSeconds: existing.duration_seconds || 5,
    };
  }

  // 2. Chưa có -> Gọi TTS
  console.log(`  [TTS] Generating audio for: "${text.substring(0, 40)}..."`);
  try {
    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text.substring(0, 200))}&tl=en&client=tw-ob`;
    const res = await axios.get(ttsUrl, {
      responseType: 'arraybuffer',
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 10000,
    });
    const audioBuffer = Buffer.from(res.data);
    const durationSeconds = Math.max(2, Math.round(audioBuffer.length / 4000));

    const media = await storeMedia({ folder: 'practice/listening/audio', filename: hash + '.mp3', storage_key: storageKey,
      mime_type: 'audio/mpeg', buffer: audioBuffer, duration_seconds: durationSeconds,
      metadata: { source: 'PRACTICE_AUDIO', duration_seconds: durationSeconds, alt_text_en: text.substring(0, 200) } });
    return {
      url: storageKey,
      mediaId: media.media_id,
      durationSeconds,
    };
  } catch (err: any) {
    throw new Error('Media/TTS upload failed; refusing to publish an exercise with placeholder audio: ' + err.message);
  }
}

async function main() {
  console.log('Connecting to practice_db & media_db...');
  const connPractice = await mongoose.createConnection(PRACTICE_DB_URI).asPromise();
  const connMedia = await mongoose.createConnection(MEDIA_DB_URI).asPromise();

  const practiceDb = connPractice.db;
  const mediaDb = connMedia.db;
  if (!practiceDb || !mediaDb) {
    throw new Error('Database handles are undefined');
  }

  const contextsCol = practiceDb.collection('practice_contexts');
  const grammarCol = practiceDb.collection('grammar_knowledge');
  const mediaCol = mediaDb.collection('media_files');

  const part1Col = practiceDb.collection('listening_exercises');
  const part2Col = practiceDb.collection('listening_question_responses');
  const part3Col = practiceDb.collection('listening_conversations');
  const part4Col = practiceDb.collection('listening_talks');
  const dictationCol = practiceDb.collection('listening_dictations');
  const dictationSegCol = practiceDb.collection('dictation_segments');
  const practiceItemsCol = practiceDb.collection('practice_items');

  // Lấy contexts
  const allContexts = await contextsCol.find({}).toArray();
  const contextMap = new Map<string, { id: string; name: string; path: string[] }>();
  for (const c of allContexts) {
    contextMap.set(c.code, {
      id: c._id.toString(),
      name: c.name,
      path: c.path || [c.name],
    });
  }

  // Lấy grammar
  const allGrammar = await grammarCol.find({}).toArray();
  const grammarMap = new Map<string, { id: string; name_en: string; name_vi: string }>();
  for (const g of allGrammar) {
    grammarMap.set(g.code, {
      id: g._id.toString(),
      name_en: g.name_en,
      name_vi: g.name_vi,
    });
  }

  const getCtx = (code: string) => contextMap.get(code) || { id: '6ab02b0f25618c5b68834dd0', name: code, path: [code] };
  const getGmr = (code: string) => grammarMap.get(code) || { id: '6a0000000000000000000001', name_en: code, name_vi: code };

  console.log(`Loaded ${contextMap.size} contexts and ${grammarMap.size} grammar points.`);

  // =========================================================================
  // DỮ LIỆU BỘ BÀI TẬP THEO 5 CHỦ ĐỀ TOEIC
  // =========================================================================

  const TOPIC_PACKS = [
    // -----------------------------------------------------------------------
    // CHỦ ĐỀ 1: WORKPLACE (Nơi làm việc)
    // -----------------------------------------------------------------------
    {
      contextCode: 'WORKPLACE',
      part1: {
        title: 'Team Collaboration at Modern Meeting Table',
        title_vi: 'Nhóm nhân viên làm việc tại bàn họp văn phòng',
        image_url: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
        grammarCode: 'TENSES_PRESENT_CONTINUOUS',
        options: [
          { key: 'A', text: 'They are looking at documents on the table.', text_vi: 'Họ đang xem các tài liệu trên bàn.', is_correct: true },
          { key: 'B', text: 'They are closing their laptop computers.', text_vi: 'Họ đang đóng máy tính xách tay lại.', is_correct: false },
          { key: 'C', text: 'They are leaving the conference room.', text_vi: 'Họ đang rời khỏi phòng hội thảo.', is_correct: false },
          { key: 'D', text: 'They are writing on the whiteboard.', text_vi: 'Họ đang viết lên bảng trắng.', is_correct: false },
        ],
        correct: 'A',
      },
      part2: [
        {
          title: 'Project Deadline Inquiries',
          title_vi: 'Hỏi về thời hạn hoàn thành dự án',
          question_type: 'WH',
          grammarCode: 'MODALS_ADVICE_OBLIGATION',
          transcript: 'When is the quarterly financial review scheduled?',
          transcript_vi: 'Khi nào buổi đánh giá tài chính quý được lên lịch?',
          options: [
            { key: 'A', text: 'Next Tuesday at two o\'clock.', text_vi: 'Thứ Ba tuần tới lúc 2 giờ.', is_correct: true },
            { key: 'B', text: 'Yes, the review was very positive.', text_vi: 'Vâng, đánh giá rất tích cực.', is_correct: false },
            { key: 'C', text: 'In the main auditorium on third floor.', text_vi: 'Ở hội trường lớn tầng 3.', is_correct: false },
          ],
          correct: 'A',
          distractors: [
            { option_key: 'B', type: 'YES_NO_TRAP', reason: 'Câu hỏi bắt đầu bằng "When" không trả lời Yes/No' },
            { option_key: 'C', type: 'LOCATION_TRAP', reason: 'Trả lời nhầm sang địa điểm "ở đâu" thay vì thời gian "khi nào"' },
          ],
        },
      ],
      part3: {
        title: 'Requesting Budget Approval for Software Upgrade',
        title_vi: 'Xin phê duyệt ngân sách nâng cấp phần mềm',
        conversation_type: 'BUSINESS',
        grammarCode: 'CONDITIONALS_MIXED_INVERSION',
        speaker_1: 'FEMALE',
        speaker_2: 'MALE',
        speaker_1_name: 'Sarah (Project Lead)',
        speaker_2_name: 'David (Finance Manager)',
        transcript:
          'Sarah: Hi David, have you had a chance to review the budget proposal for our design team software upgrade?\n' +
          'David: Yes, Sarah. Overall it looks solid, but the licensing cost for fifteen seats exceeds our quarterly allowance by ten percent.\n' +
          'Sarah: If we commit to an annual contract instead of monthly billing, the vendor offers an eighteen percent discount.\n' +
          'David: That brings it comfortably within our budget. Send me the revised quotation and I will sign off today.',
        questions: [
          {
            question_index: 1,
            question_text: 'What are the speakers discussing?',
            question_text_vi: 'Người nói đang thảo luận về vấn đề gì?',
            options: [
              { key: 'A', text: 'A budget proposal for new software', text_vi: 'Đề xuất ngân sách cho phần mềm mới', is_correct: true },
              { key: 'B', text: 'Hiring new graphic designers', text_vi: 'Tuyển dụng thêm chuyên viên thiết kế', is_correct: false },
              { key: 'C', text: 'A complaint from an enterprise vendor', text_vi: 'Khiếu nại từ nhà cung cấp', is_correct: false },
              { key: 'D', text: 'Office renovation expenses', text_vi: 'Chi phí sửa chữa văn phòng', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'NOUN_CLAUSES',
          },
          {
            question_index: 2,
            question_text: 'What concern does the man mention?',
            question_text_vi: 'Người đàn ông đề cập đến lo ngại gì?',
            options: [
              { key: 'A', text: 'The software is difficult to use', text_vi: 'Phần mềm khó sử dụng', is_correct: false },
              { key: 'B', text: 'The total cost exceeds the quarterly allowance', text_vi: 'Tổng chi phí vượt hạn mức của quý', is_correct: true },
              { key: 'C', text: 'The vendor cannot meet the deadline', text_vi: 'Nhà cung cấp không kịp tiến độ', is_correct: false },
              { key: 'D', text: 'The IT department is understaffed', text_vi: 'Phòng IT thiếu nhân sự', is_correct: false },
            ],
            correct_answer: 'B',
            grammarCode: 'COMPARATIVES_SUPERLATIVES',
          },
          {
            question_index: 3,
            question_text: 'What will the woman probably do next?',
            question_text_vi: 'Người phụ nữ có thể sẽ làm gì tiếp theo?',
            options: [
              { key: 'A', text: 'Schedule a meeting with the vendor', text_vi: 'Lên lịch họp với nhà cung cấp', is_correct: false },
              { key: 'B', text: 'Cancel the software subscription', text_vi: 'Hủy đăng ký phần mềm', is_correct: false },
              { key: 'C', text: 'Send an updated quotation to the man', text_vi: 'Gửi bảng báo giá cập nhật cho người đàn ông', is_correct: true },
              { key: 'D', text: 'Ask for a department transfer', text_vi: 'Yêu cầu chuyển phòng ban', is_correct: false },
            ],
            correct_answer: 'C',
            grammarCode: 'FUTURE_PERFECT_CONTINUOUS',
          },
        ],
      },
      part4: {
        title: 'Human Resources Announcement on Hybrid Work Policy',
        title_vi: 'Thông báo phòng nhân sự về chính sách làm việc kết hợp',
        talk_type: 'ANNOUNCEMENT',
        grammarCode: 'PASSIVE_VOICE_ADVANCED',
        speaker: 'FEMALE',
        speaker_name: 'HR Director',
        transcript:
          'Attention all headquarters staff. Beginning next Monday, our company is officially launching the new hybrid work schedule. ' +
          'Under this policy, employees may work remotely up to two days per week with prior manager approval. ' +
          'To ensure smooth coordination, Wednesdays and Thursdays will remain mandatory in-office days for team standups. ' +
          'Please visit the internal portal before Friday afternoon to submit your preferred remote days for the upcoming month.',
        questions: [
          {
            question_index: 1,
            question_text: 'What is the announcement mainly about?',
            question_text_vi: 'Thông báo chủ yếu về vấn đề gì?',
            options: [
              { key: 'A', text: 'A change in remote work policy', text_vi: 'Thay đổi chính sách làm việc từ xa', is_correct: true },
              { key: 'B', text: 'An upcoming holiday schedule', text_vi: 'Lịch nghỉ lễ sắp tới', is_correct: false },
              { key: 'C', text: 'Relocation of corporate headquarters', text_vi: 'Di dời trụ sở công ty', is_correct: false },
              { key: 'D', text: 'Annual performance evaluations', text_vi: 'Đánh giá hiệu suất hàng năm', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'GERUNDS_INFINITIVES',
          },
          {
            question_index: 2,
            question_text: 'On which days must all employees be in the office?',
            question_text_vi: 'Những ngày nào tất cả nhân viên bắt buộc phải có mặt tại văn phòng?',
            options: [
              { key: 'A', text: 'Mondays and Tuesdays', text_vi: 'Thứ Hai và Thứ Ba', is_correct: false },
              { key: 'B', text: 'Wednesdays and Thursdays', text_vi: 'Thứ Tư và Thứ Năm', is_correct: true },
              { key: 'C', text: 'Fridays only', text_vi: 'Chỉ Thứ Sáu', is_correct: false },
              { key: 'D', text: 'Every weekday', text_vi: 'Tất cả các ngày trong tuần', is_correct: false },
            ],
            correct_answer: 'B',
            grammarCode: 'PREPOSITIONS_PLACE_TIME_BASIC',
          },
          {
            question_index: 3,
            question_text: 'What are staff instructed to do by Friday?',
            question_text_vi: 'Nhân viên được hướng dẫn làm gì trước Thứ Sáu?',
            options: [
              { key: 'A', text: 'Submit their remote work preferences', text_vi: 'Nộp đăng ký lịch làm việc từ xa mong muốn', is_correct: true },
              { key: 'B', text: 'Sign new employment contracts', text_vi: 'Ký hợp đồng lao động mới', is_correct: false },
              { key: 'C', text: 'Return company laptops', text_vi: 'Trả lại máy tính công ty', is_correct: false },
              { key: 'D', text: 'Complete an employee survey', text_vi: 'Hoàn thành khảo sát nhân viên', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'REPORTED_SPEECH',
          },
        ],
      },
      dictation: {
        title: 'Workplace Safety Guidelines',
        title_vi: 'Hướng dẫn an toàn tại nơi làm việc',
        text: 'All employees must wear identification badges at all times while inside the office facility.',
        text_vi: 'Tất cả nhân viên phải đeo thẻ nhận diện mọi lúc khi ở trong khuôn viên văn phòng.',
        grammarCode: 'MODALS_ADVICE_OBLIGATION',
      },
    },

    // -----------------------------------------------------------------------
    // CHỦ ĐỀ 2: RESTAURANT & DINING (Nhà hàng & Ăn uống)
    // -----------------------------------------------------------------------
    {
      contextCode: 'RESTAURANT_DINING',
      part1: {
        title: 'Server Delivering Food at Outdoor Bistro',
        title_vi: 'Nhân viên phục vụ mang món ăn ra bàn ngoài trời',
        image_url: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1200&q=80',
        grammarCode: 'TENSES_PRESENT_CONTINUOUS',
        options: [
          { key: 'A', text: 'A server is setting food plates onto a table.', text_vi: 'Người phục vụ đang đặt các đĩa thức ăn lên bàn.', is_correct: true },
          { key: 'B', text: 'The customers are paying their dinner bill.', text_vi: 'Khách hàng đang thanh toán hóa đơn bữa tối.', is_correct: false },
          { key: 'C', text: 'The restaurant staff is wiping down the kitchen floor.', text_vi: 'Nhân viên nhà hàng đang lau sàn bếp.', is_correct: false },
          { key: 'D', text: 'Glasses are being packed into cardboard boxes.', text_vi: 'Những chiếc ly đang được đóng vào thùng các-tông.', is_correct: false },
        ],
        correct: 'A',
      },
      part2: [
        {
          title: 'Beverage Order Request',
          title_vi: 'Yêu cầu gọi đồ uống',
          question_type: 'REQUEST',
          grammarCode: 'MODALS_ABILITY_PERMISSION',
          transcript: 'Would you care for sparkling or still mineral water with your meal?',
          transcript_vi: 'Quý khách muốn dùng nước khoáng có ga hay không ga cho bữa ăn?',
          options: [
            { key: 'A', text: 'Still water with a slice of lemon, please.', text_vi: 'Cho tôi nước không ga với một lát chanh nhé.', is_correct: true },
            { key: 'B', text: 'Yes, we enjoyed the concert immensely.', text_vi: 'Vâng, chúng tôi rất thích buổi hòa nhạc.', is_correct: false },
            { key: 'C', text: 'The chef will arrive tomorrow.', text_vi: 'Đầu bếp sẽ đến vào ngày mai.', is_correct: false },
          ],
          correct: 'A',
          distractors: [
            { option_key: 'B', type: 'UNRELATED_TRAP', reason: 'Nội dung nói về concert không liên quan đến đồ uống' },
            { option_key: 'C', type: 'WRONG_PERSON_TRAP', reason: 'Nhắc tới đầu bếp nhưng câu hỏi là khách muốn uống gì' },
          ],
        },
      ],
      part3: {
        title: 'Booking Private Banquet Room for Anniversary',
        title_vi: 'Đặt phòng tiệc riêng cho lễ kỷ niệm',
        conversation_type: 'SERVICE',
        grammarCode: 'PASSIVE_VOICE_BASIC',
        speaker_1: 'MALE',
        speaker_2: 'FEMALE',
        speaker_1_name: 'Customer (Mr. Henderson)',
        speaker_2_name: 'Hostess (Elena)',
        transcript:
          'Mr. Henderson: Good evening, I would like to reserve your private garden patio for twenty guests this Saturday.\n' +
          'Elena: Let me check our reservation book, sir. Unfortunately, the patio is booked for a wedding reception, but our rooftop terrace is open.\n' +
          'Mr. Henderson: Does the rooftop terrace have heating lamps in case the evening turns chilly?\n' +
          'Elena: Yes, heating lamps and protective glass panels are installed along the entire perimeter.',
        questions: [
          {
            question_index: 1,
            question_text: 'What does the man want to book?',
            question_text_vi: 'Người đàn ông muốn đặt khu vực nào?',
            options: [
              { key: 'A', text: 'A private garden patio', text_vi: 'Sân vườn riêng biệt', is_correct: true },
              { key: 'B', text: 'A conference room at a hotel', text_vi: 'Phòng hội nghị ở khách sạn', is_correct: false },
              { key: 'C', text: 'A table in the main dining hall', text_vi: 'Bàn ở sảnh ăn chính', is_correct: false },
              { key: 'D', text: 'A delivery catering van', text_vi: 'Xe phục vụ tiệc tận nơi', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'RELATIVE_CLAUSES_DEFINING',
          },
          {
            question_index: 2,
            question_text: 'Why does the woman suggest an alternative area?',
            question_text_vi: 'Tại sao người phụ nữ lại gợi ý một khu vực khác?',
            options: [
              { key: 'A', text: 'The restaurant is closing early', text_vi: 'Nhà hàng đóng cửa sớm', is_correct: false },
              { key: 'B', text: 'The requested area is already reserved', text_vi: 'Khu vực yêu cầu đã có người đặt trước', is_correct: true },
              { key: 'C', text: 'The kitchen is undergoing cleaning', text_vi: 'Nhà bếp đang được vệ sinh', is_correct: false },
              { key: 'D', text: 'The price is significantly higher', text_vi: 'Giá cao hơn đáng kể', is_correct: false },
            ],
            correct_answer: 'B',
            grammarCode: 'PASSIVE_VOICE_BASIC',
          },
          {
            question_index: 3,
            question_text: 'What feature does the woman confirm about the rooftop terrace?',
            question_text_vi: 'Người phụ nữ xác nhận đặc điểm gì về sân thượng?',
            options: [
              { key: 'A', text: 'It has heating lamps installed', text_vi: 'Có lắp đặt đèn sưởi ấm', is_correct: true },
              { key: 'B', text: 'Live jazz music is provided', text_vi: 'Có nhạc jazz sống', is_correct: false },
              { key: 'C', text: 'Free valet parking is included', text_vi: 'Bao gồm đỗ xe miễn phí', is_correct: false },
              { key: 'D', text: 'It offers unlimited buffet food', text_vi: 'Phục vụ buffet không giới hạn', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'ADJECTIVES_ORDER_FORM',
          },
        ],
      },
      part4: {
        title: 'Radio Commercial for Authentic Italian Trattoria',
        title_vi: 'Quảng cáo phát thanh cho nhà hàng ẩm thực Ý',
        talk_type: 'ADVERTISEMENT',
        grammarCode: 'RELATIVE_CLAUSES_NON_DEFINING',
        speaker: 'MALE',
        speaker_name: 'Announcer',
        transcript:
          'Craving authentic Mediterranean flavors? Visit Bella Italia on Waterfront Boulevard! ' +
          'Every dish is handcrafted using ingredients imported directly from Tuscany, including handmade pasta and wood-fired pizzas. ' +
          'To celebrate our grand re-opening, show this radio mention to receive a complimentary dessert with any two entrees. ' +
          'Reservations are recommended, so call 555-0199 or book online today!',
        questions: [
          {
            question_index: 1,
            question_text: 'What type of cuisine is being advertised?',
            question_text_vi: 'Loại hình ẩm thực nào đang được quảng cáo?',
            options: [
              { key: 'A', text: 'Italian food', text_vi: 'Món ăn phong cách Ý', is_correct: true },
              { key: 'B', text: 'Japanese sushi', text_vi: 'Sushi Nhật Bản', is_correct: false },
              { key: 'C', text: 'Mexican tacos', text_vi: 'Taco Mexico', is_correct: false },
              { key: 'D', text: 'French pastries', text_vi: 'Bánh ngọt Pháp', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'ARTICLES_A_AN_THE',
          },
          {
            question_index: 2,
            question_text: 'How can diners get a free dessert?',
            question_text_vi: 'Thực khách có thể nhận món tráng miệng miễn phí bằng cách nào?',
            options: [
              { key: 'A', text: 'By mentioning the radio broadcast', text_vi: 'Bằng cách nhắc đến mẩu quảng cáo trên đài', is_correct: true },
              { key: 'B', text: 'By downloading a mobile application', text_vi: 'Bằng cách tải ứng dụng di động', is_correct: false },
              { key: 'C', text: 'By dining on Monday afternoons', text_vi: 'Bằng cách đi ăn vào chiều thứ Hai', is_correct: false },
              { key: 'D', text: 'By leaving a positive online review', text_vi: 'Bằng cách để lại đánh giá tốt', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'PREPOSITIONS_PLACE_TIME_BASIC',
          },
          {
            question_index: 3,
            question_text: 'What does the speaker recommend listeners do?',
            question_text_vi: 'Người nói khuyên thính giả nên làm gì?',
            options: [
              { key: 'A', text: 'Make a table reservation in advance', text_vi: 'Đặt bàn trước', is_correct: true },
              { key: 'B', text: 'Apply for a cooking job', text_vi: 'Nộp đơn xin việc làm bếp', is_correct: false },
              { key: 'C', text: 'Visit during rainy days', text_vi: 'Ghé quán vào ngày mưa', is_correct: false },
              { key: 'D', text: 'Bring their own wine bottles', text_vi: 'Tự mang theo rượu', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'SUBJECT_VERB_AGREEMENT',
          },
        ],
      },
      dictation: {
        title: 'Restaurant Reservation Details',
        title_vi: 'Chi tiết đặt bàn nhà hàng',
        text: 'The chef prepares daily seasonal specials using organic vegetables from local farms.',
        text_vi: 'Đầu bếp chuẩn bị các món đặc biệt theo mùa mỗi ngày sử dụng rau hữu cơ từ các trang trại địa phương.',
        grammarCode: 'TENSES_PRESENT_SIMPLE',
      },
    },

    // -----------------------------------------------------------------------
    // CHỦ ĐỀ 3: AIRPORT (Sân bay & Giao thông hàng không)
    // -----------------------------------------------------------------------
    {
      contextCode: 'AIRPORT',
      part1: {
        title: 'Passengers Checking Baggage at Airport Terminal',
        title_vi: 'Hành khách ký gửi hành lý tại quầy nhà ga sân bay',
        image_url: 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1200&q=80',
        grammarCode: 'TENSES_PRESENT_CONTINUOUS',
        options: [
          { key: 'A', text: 'Luggage is being placed onto a conveyor belt.', text_vi: 'Hành lý đang được đặt lên băng chuyền.', is_correct: true },
          { key: 'B', text: 'Passengers are boarding an aircraft outside.', text_vi: 'Hành khách đang lên máy bay ở bên ngoài.', is_correct: false },
          { key: 'C', text: 'An airplane is taxiing along the runway.', text_vi: 'Máy bay đang lăn bánh trên đường băng.', is_correct: false },
          { key: 'D', text: 'The pilot is stepping into the cockpit.', text_vi: 'Phi công đang bước vào buồng lái.', is_correct: false },
        ],
        correct: 'A',
      },
      part2: [
        {
          title: 'Gate Change Inquiries',
          title_vi: 'Hỏi về việc đổi cổng lên máy bay',
          question_type: 'YES_NO',
          grammarCode: 'INVERSION_NEGATIVE_RESTRICTIVE',
          transcript: 'Has Flight 402 to Chicago been assigned a new departure gate?',
          transcript_vi: 'Chuyến bay 402 đi Chicago đã được chuyển sang cổng khởi hành mới chưa?',
          options: [
            { key: 'A', text: 'Yes, it was moved to Gate B14 ten minutes ago.', text_vi: 'Vâng, đã chuyển sang Cổng B14 mười phút trước.', is_correct: true },
            { key: 'B', text: 'No, I prefer eating seafood for lunch.', text_vi: 'Không, tôi thích ăn hải sản cho bữa trưa.', is_correct: false },
            { key: 'C', text: 'The tickets cost approximately two hundred dollars.', text_vi: 'Vé có giá khoảng hai trăm đô la.', is_correct: false },
          ],
          correct: 'A',
          distractors: [
            { option_key: 'B', type: 'IRRELEVANT_TRAP', reason: 'Nói về thức ăn không liên quan đến cổng bay' },
            { option_key: 'C', type: 'PRICE_TRAP', reason: 'Nói về giá vé thay vì trả lời tình trạng cổng khởi hành' },
          ],
        },
      ],
      part3: {
        title: 'Rescheduling Connecting Flight Due to Weather',
        title_vi: 'Đổi lịch chuyến bay nối chuyến do thời tiết',
        conversation_type: 'SERVICE',
        grammarCode: 'CONDITIONALS_TYPE_2',
        speaker_1: 'FEMALE',
        speaker_2: 'MALE',
        speaker_1_name: 'Passenger (Claire)',
        speaker_2_name: 'Gate Agent (Thomas)',
        transcript:
          'Claire: Excuse me, my incoming flight from Seattle arrived an hour late, and I missed my connecting flight to Atlanta.\n' +
          'Thomas: Do not worry, ma\'am. Let me scan your boarding pass. The next nonstop service departs in two hours at four-fifteen PM.\n' +
          'Claire: Will my checked bags transfer automatically to that later flight?\n' +
          'Thomas: Yes, our baggage handlers have already rerouted your luggage. Here is your updated boarding pass for Gate C8.',
        questions: [
          {
            question_index: 1,
            question_text: 'Why did the woman miss her connecting flight?',
            question_text_vi: 'Tại sao người phụ nữ bị lỡ chuyến bay nối chuyến?',
            options: [
              { key: 'A', text: 'Her initial flight was delayed', text_vi: 'Chuyến bay đầu tiên bị hoãn', is_correct: true },
              { key: 'B', text: 'She lost her passport at security', text_vi: 'Bà ấy làm mất hộ chiếu ở an ninh', is_correct: false },
              { key: 'C', text: 'She went to the wrong airport terminal', text_vi: 'Bà ấy đi nhầm nhà ga', is_correct: false },
              { key: 'D', text: 'The flight was completely overbooked', text_vi: 'Chuyến bay bị đặt quá số ghế', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'TENSES_PAST_SIMPLE',
          },
          {
            question_index: 2,
            question_text: 'When does the alternative flight depart?',
            question_text_vi: 'Chuyến bay thay thế khởi hành lúc mấy giờ?',
            options: [
              { key: 'A', text: 'At 4:15 PM', text_vi: 'Lúc 4 giờ 15 chiều', is_correct: true },
              { key: 'B', text: 'Tomorrow morning', text_vi: 'Sáng mai', is_correct: false },
              { key: 'C', text: 'At midnight', text_vi: 'Nửa đêm', is_correct: false },
              { key: 'D', text: 'In twenty minutes', text_vi: 'Trong 20 phút nữa', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'PREPOSITIONS_PLACE_TIME_BASIC',
          },
          {
            question_index: 3,
            question_text: 'What does the man give to the woman?',
            question_text_vi: 'Người đàn ông đưa thứ gì cho người phụ nữ?',
            options: [
              { key: 'A', text: 'A replacement boarding pass', text_vi: 'Thẻ lên máy bay mới thay thế', is_correct: true },
              { key: 'B', text: 'A voucher for free hotel lodging', text_vi: 'Phiếu lưu trú khách sạn miễn phí', is_correct: false },
              { key: 'C', text: 'A baggage claim claim tag', text_vi: 'Thẻ nhận hành lý', is_correct: false },
              { key: 'D', text: 'A cash refund form', text_vi: 'Mẫu đơn hoàn tiền mặt', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'NOUNS_COUNTABLE_UNCOUNTABLE',
          },
        ],
      },
      part4: {
        title: 'Airport Terminal Public Address on Gate Relocation',
        title_vi: 'Thông báo loa phát thanh sân bay về việc đổi cổng khởi hành',
        talk_type: 'ANNOUNCEMENT',
        grammarCode: 'PASSIVE_VOICE_BASIC',
        speaker: 'FEMALE',
        speaker_name: 'Terminal Announcer',
        transcript:
          'May I have your attention please. This is an urgent departure announcement for passengers on Pacific Star Flight 882 to Honolulu. ' +
          'Due to unscheduled runway maintenance, your departure gate has been relocated from Gate D5 to Gate F12. ' +
          'Boarding will commence promptly in twenty minutes at five-thirty PM. ' +
          'Passengers requiring priority boarding or traveling with infants are invited to assemble near the podium now.',
        questions: [
          {
            question_index: 1,
            question_text: 'What is the destination of Flight 882?',
            question_text_vi: 'Điểm đến của Chuyến bay 882 là nơi nào?',
            options: [
              { key: 'A', text: 'Honolulu', text_vi: 'Honolulu', is_correct: true },
              { key: 'B', text: 'Tokyo', text_vi: 'Tokyo', is_correct: false },
              { key: 'C', text: 'Sydney', text_vi: 'Sydney', is_correct: false },
              { key: 'D', text: 'London', text_vi: 'Luân Đôn', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'PREPOSITIONS_PLACE_TIME_BASIC',
          },
          {
            question_index: 2,
            question_text: 'Why was the departure gate changed?',
            question_text_vi: 'Tại sao cổng khởi hành lại bị thay đổi?',
            options: [
              { key: 'A', text: 'Runway maintenance work', text_vi: 'Bảo trì đường băng đột xuất', is_correct: true },
              { key: 'B', text: 'Severe lightning storm', text_vi: 'Bão sấm sét dữ dội', is_correct: false },
              { key: 'C', text: 'Aircraft mechanical failure', text_vi: 'Sự cố cơ khí máy bay', is_correct: false },
              { key: 'D', text: 'Staffing shortage at the gate', text_vi: 'Thiếu nhân sự tại cổng', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'CAUSAL_CONJUNCTIONS',
          },
          {
            question_index: 3,
            question_text: 'Who is requested to approach the boarding podium first?',
            question_text_vi: 'Ai được mời đến gần bục lên máy bay trước?',
            options: [
              { key: 'A', text: 'Passengers needing priority boarding or with infants', text_vi: 'Hành khách cần ưu tiên hoặc đi cùng trẻ nhỏ', is_correct: true },
              { key: 'B', text: 'All economy class passengers', text_vi: 'Tất cả hành khách hạng phổ thông', is_correct: false },
              { key: 'C', text: 'Airline flight crew only', text_vi: 'Chỉ tổ bay', is_correct: false },
              { key: 'D', text: 'Passengers holding stand-by tickets', text_vi: 'Hành khách vé chờ', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'PARTICIPLE_CLAUSES',
          },
        ],
      },
      dictation: {
        title: 'Airport Security Checkpoint Notice',
        title_vi: 'Lưu ý tại trạm kiểm tra an ninh sân bay',
        text: 'Please have your passport and boarding pass ready for inspection prior to entering the security area.',
        text_vi: 'Vui lòng chuẩn bị sẵn hộ chiếu và thẻ lên máy bay để kiểm tra trước khi vào khu vực an ninh.',
        grammarCode: 'MODALS_ADVICE_OBLIGATION',
      },
    },

    // -----------------------------------------------------------------------
    // CHỦ ĐỀ 4: HOTEL & LODGING (Khách sạn & Lưu trú)
    // -----------------------------------------------------------------------
    {
      contextCode: 'HOTEL_LODGING',
      part1: {
        title: 'Hotel Receptionist Handing Keycard to Guest',
        title_vi: 'Lễ tân khách sạn trao thẻ khóa phòng cho khách',
        image_url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80',
        grammarCode: 'TENSES_PRESENT_CONTINUOUS',
        options: [
          { key: 'A', text: 'A receptionist is handing an electronic keycard to a guest.', text_vi: 'Lễ tân đang trao thẻ khóa điện tử cho khách.', is_correct: true },
          { key: 'B', text: 'Luggage carts are being pushed into the swimming pool.', text_vi: 'Xe đẩy hành lý đang bị đẩy xuống hồ bơi.', is_correct: false },
          { key: 'C', text: 'The hotel curtains are being washed in the laundry room.', text_vi: 'Rèm cửa khách sạn đang được giặt trong phòng giặt.', is_correct: false },
          { key: 'D', text: 'Workers are painting the exterior hotel sign.', text_vi: 'Công nhân đang sơn lại biển hiệu bên ngoài khách sạn.', is_correct: false },
        ],
        correct: 'A',
      },
      part2: [
        {
          title: 'Hotel Breakfast Service Hours',
          title_vi: 'Hỏi giờ phục vụ bữa sáng tại khách sạn',
          question_type: 'WH',
          grammarCode: 'TENSES_PRESENT_SIMPLE',
          transcript: 'What time is the complimentary buffet breakfast served in the lobby restaurant?',
          transcript_vi: 'Bữa sáng buffet miễn phí tại nhà hàng sảnh được phục vụ lúc mấy giờ?',
          options: [
            { key: 'A', text: 'From six-thirty until ten in the morning.', text_vi: 'Từ 6 giờ 30 đến 10 giờ sáng.', is_correct: true },
            { key: 'B', text: 'No, we do not require extra towels.', text_vi: 'Không, chúng tôi không cần thêm khăn tắm.', is_correct: false },
            { key: 'C', text: 'Yes, the conference hall is located upstairs.', text_vi: 'Vâng, phòng hội nghị ở trên lầu.', is_correct: false },
          ],
          correct: 'A',
          distractors: [
            { option_key: 'B', type: 'TOWEL_TRAP', reason: 'Nói về khăn tắm không liên quan đến giờ ăn sáng' },
            { option_key: 'C', type: 'YES_NO_TRAP', reason: 'Câu hỏi "What time" không trả lời Yes/No' },
          ],
        },
      ],
      part3: {
        title: 'Front Desk Luggage Storage and Late Checkout',
        title_vi: 'Gửi hành lý tại quầy lễ tân và xin trả phòng muộn',
        conversation_type: 'SERVICE',
        grammarCode: 'MODALS_ABILITY_PERMISSION',
        speaker_1: 'MALE',
        speaker_2: 'FEMALE',
        speaker_1_name: 'Guest (Brian)',
        speaker_2_name: 'Concierge (Sophia)',
        transcript:
          'Brian: Good morning. Our flight home is not until eight tonight. Is it possible to arrange a late checkout for room 405?\n' +
          'Sophia: Standard checkout is eleven AM, but I can extend your departure until one PM at no extra charge.\n' +
          'Brian: That gives us plenty of time. Can we also leave our suitcases here while we explore the art museum?\n' +
          'Sophia: Absolutely. Our bellhop will store your bags securely in our locked luggage room and provide a claim ticket.',
        questions: [
          {
            question_index: 1,
            question_text: 'What request does the man make first?',
            question_text_vi: 'Người đàn ông đưa ra yêu cầu gì đầu tiên?',
            options: [
              { key: 'A', text: 'A late checkout from his room', text_vi: 'Xin trả phòng muộn hơn', is_correct: true },
              { key: 'B', text: 'A voucher for airport shuttle bus', text_vi: 'Phiếu xe buýt đưa đón sân bay', is_correct: false },
              { key: 'C', text: 'Extra blankets for the bed', text_vi: 'Thêm chăn cho giường ngủ', is_correct: false },
              { key: 'D', text: 'A change of hotel room view', text_vi: 'Đổi hướng nhìn phòng', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'MODALS_ADVICE_OBLIGATION',
          },
          {
            question_index: 2,
            question_text: 'Until what time does the woman extend his checkout for free?',
            question_text_vi: 'Người phụ nữ gia hạn thời gian trả phòng miễn phí đến mấy giờ?',
            options: [
              { key: 'A', text: '1:00 PM', text_vi: '1 giờ chiều', is_correct: true },
              { key: 'B', text: '11:00 AM', text_vi: '11 giờ trưa', is_correct: false },
              { key: 'C', text: '4:00 PM', text_vi: '4 giờ chiều', is_correct: false },
              { key: 'D', text: '8:00 PM', text_vi: '8 giờ tối', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'PREPOSITIONS_PLACE_TIME_BASIC',
          },
          {
            question_index: 3,
            question_text: 'Where does the man plan to spend his afternoon?',
            question_text_vi: 'Người đàn ông dự định dành buổi chiều ở đâu?',
            options: [
              { key: 'A', text: 'At an art museum', text_vi: 'Tại bảo tàng nghệ thuật', is_correct: true },
              { key: 'B', text: 'At a car rental agency', text_vi: 'Tại đại lý thuê xe', is_correct: false },
              { key: 'C', text: 'At the airport departure gate', text_vi: 'Tại cổng sân bay', is_correct: false },
              { key: 'D', text: 'At a business conference', text_vi: 'Tại hội thảo kinh doanh', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'TENSES_FUTURE_INTENTION',
          },
        ],
      },
      part4: {
        title: 'Voicemail Instructions for After-Hours Hotel Arrival',
        title_vi: 'Tin nhắn thoại hướng dẫn nhận phòng ngoài giờ',
        talk_type: 'INSTRUCTION',
        grammarCode: 'IMPERATIVES_COMMANDS',
        speaker: 'FEMALE',
        speaker_name: 'Front Office Supervisor',
        transcript:
          'Hello, this message is for Mr. Marcus Wright regarding your reservation tonight at Seaside Boutique Inn. ' +
          'As our front reception closes at ten PM, we have placed your room keycard and property map inside the lockbox located beside the main entrance. ' +
          'To unlock the box, simply enter the four-digit code 7-4-2-0 followed by the star key. ' +
          'Wi-Fi login details and breakfast tickets are inside your welcome packet. Have a safe journey!',
        questions: [
          {
            question_index: 1,
            question_text: 'Why is the caller leaving this message?',
            question_text_vi: 'Tại sao người gọi lại để lại tin nhắn này?',
            options: [
              { key: 'A', text: 'To explain after-hours check-in instructions', text_vi: 'Để giải thích hướng dẫn nhận phòng ngoài giờ', is_correct: true },
              { key: 'B', text: 'To cancel a booking reservation', text_vi: 'Để hủy đặt phòng', is_correct: false },
              { key: 'C', text: 'To apologize for plumbing maintenance', text_vi: 'Để xin lỗi về sự cố đường ống', is_correct: false },
              { key: 'D', text: 'To request an advance credit card payment', text_vi: 'Để yêu cầu thanh toán thẻ tín dụng trước', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'INFINITIVES_PURPOSE',
          },
          {
            question_index: 2,
            question_text: 'Where is the guest lockbox located?',
            question_text_vi: 'Hộp khóa của khách được đặt ở đâu?',
            options: [
              { key: 'A', text: 'Next to the main entrance', text_vi: 'Bên cạnh lối vào chính', is_correct: true },
              { key: 'B', text: 'Inside the hotel parking lot', text_vi: 'Bên trong bãi đậu xe', is_correct: false },
              { key: 'C', text: 'Behind the kitchen counter', text_vi: 'Phía sau quầy bếp', is_correct: false },
              { key: 'D', text: 'On the second floor elevator hall', text_vi: 'Ở sảnh thang máy tầng 2', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'PREPOSITIONS_PLACE_TIME_BASIC',
          },
          {
            question_index: 3,
            question_text: 'What is included in the guest welcome packet?',
            question_text_vi: 'Có những gì bên trong gói đón tiếp dành cho khách?',
            options: [
              { key: 'A', text: 'Wi-Fi login information and breakfast tickets', text_vi: 'Thông tin đăng nhập Wi-Fi và vé ăn sáng', is_correct: true },
              { key: 'B', text: 'Discount coupons for city bus tours', text_vi: 'Phiếu giảm giá tour xe buýt thành phố', is_correct: false },
              { key: 'C', text: 'A voucher for spa treatment', text_vi: 'Phiếu quà tặng dịch vụ spa', is_correct: false },
              { key: 'D', text: 'Free theater admission passes', text_vi: 'Vé vào xem nhà hát miễn phí', is_correct: false },
            ],
            correct_answer: 'A',
            grammarCode: 'CONJUNCTIONS_COORDINATING',
          },
        ],
      },
      dictation: {
        title: 'Hotel Amenities Overview',
        title_vi: 'Tổng quan tiện ích khách sạn',
        text: 'The fitness center and heated indoor swimming pool are open twenty-four hours for all hotel guests.',
        text_vi: 'Trung tâm thể hình và hồ bơi trong nhà nước ấm mở cửa 24 giờ cho tất cả khách lưu trú.',
        grammarCode: 'TENSES_PRESENT_SIMPLE',
      },
    },
  ];

  console.log(`\n=============================================`);
  console.log(` STARTING SEED FOR ${TOPIC_PACKS.length} TOEIC TOPIC PACKS`);
  console.log(`=============================================\n`);

  for (const pack of TOPIC_PACKS) {
    const ctx = getCtx(pack.contextCode);
    console.log(`\n--- Seeding Topic: [${pack.contextCode}] -> ${ctx.name} (ID: ${ctx.id}) ---`);

    // 1. Part 1: Photograph
    const p1Audio = await getOrUploadAudio(
      `Number 1. Look at the picture marked Number 1 in your test book. Option A: ${pack.part1.options[0].text}. Option B: ${pack.part1.options[1].text}. Option C: ${pack.part1.options[2].text}. Option D: ${pack.part1.options[3].text}.`,
      mediaCol,
    );
    const gmrP1 = getGmr(pack.part1.grammarCode);

    const p1Insert = await part1Col.insertOne({
      title: pack.part1.title,
      title_vi: pack.part1.title_vi,
      exercise_type: 'PICTURE_DESCRIPTION',
      toeic_part: 1,
      image_url: pack.part1.image_url,
      audio_url: p1Audio.url,
      audio_media_id: p1Audio.mediaId,
      options: pack.part1.options,
      correct_answer: pack.part1.correct,
      context_id: new Types.ObjectId(ctx.id),
      context_path: ctx.path,
      difficulty_level: 'MEDIUM',
      cefr_level: 'B1',
      target_grammar_knowledge_ids: [gmrP1.id],
      grammar_point_title: gmrP1.name_en,
      grammar_point_title_vi: gmrP1.name_vi,
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await practiceItemsCol.insertOne({
      title: pack.part1.title,
      title_vi: pack.part1.title_vi,
      domain: 'LISTENING',
      toeic_part: 1,
      exercise_type: 'PICTURE_DESCRIPTION',
      listening_exercise_id: p1Insert.insertedId,
      context_id: new Types.ObjectId(ctx.id),
      context_path: ctx.path,
      difficulty_level: 'MEDIUM',
      cefr_level: 'B1',
      target_grammar_knowledge_ids: [gmrP1.id],
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });
    console.log(`  + Seeded Part 1: ${pack.part1.title}`);

    // 2. Part 2: Question - Response
    for (const p2 of pack.part2) {
      const p2Audio = await getOrUploadAudio(
        `${p2.transcript}. Option A: ${p2.options[0].text}. Option B: ${p2.options[1].text}. Option C: ${p2.options[2].text}.`,
        mediaCol,
      );
      const gmrP2 = getGmr(p2.grammarCode);

      const p2Insert = await part2Col.insertOne({
        title: p2.title,
        title_vi: p2.title_vi,
        toeic_part: 2,
        question_type: p2.question_type,
        transcript: p2.transcript,
        transcript_vi: p2.transcript_vi,
        audio_url: p2Audio.url,
        audio_media_id: p2Audio.mediaId,
        audio_duration_seconds: p2Audio.durationSeconds,
        options: p2.options,
        correct_answer: p2.correct,
        distractors: p2.distractors,
        context_id: new Types.ObjectId(ctx.id),
        context_path: ctx.path,
        difficulty_level: 'MEDIUM',
        cefr_level: 'B1',
        target_grammar_knowledge_ids: [gmrP2.id],
        grammar_point_title: gmrP2.name_en,
        grammar_point_title_vi: gmrP2.name_vi,
        status: 'PUBLISHED',
        isDeleted: false,
        created_at: new Date(),
        updated_at: new Date(),
      });

      await practiceItemsCol.insertOne({
        title: p2.title,
        title_vi: p2.title_vi,
        domain: 'LISTENING',
        toeic_part: 2,
        exercise_type: 'QUESTION_RESPONSE',
        listening_exercise_id: p2Insert.insertedId,
        context_id: new Types.ObjectId(ctx.id),
        context_path: ctx.path,
        difficulty_level: 'MEDIUM',
        cefr_level: 'B1',
        target_grammar_knowledge_ids: [gmrP2.id],
        status: 'PUBLISHED',
        isDeleted: false,
        created_at: new Date(),
        updated_at: new Date(),
      });
      console.log(`  + Seeded Part 2: ${p2.title}`);
    }

    // 3. Part 3: Short Conversation
    const p3Audio = await getOrUploadAudio(pack.part3.transcript, mediaCol);
    const p3QuestionsWithGrammar = pack.part3.questions.map((q) => {
      const g = getGmr(q.grammarCode);
      return {
        ...q,
        grammar_knowledge_id: g.id,
        grammar_point_title: g.name_en,
        grammar_point_title_vi: g.name_vi,
      };
    });

    const p3Insert = await part3Col.insertOne({
      title: pack.part3.title,
      title_vi: pack.part3.title_vi,
      toeic_part: 3,
      conversation_type: pack.part3.conversation_type,
      audio_url: p3Audio.url,
      audio_media_id: p3Audio.mediaId,
      duration_seconds: p3Audio.durationSeconds,
      speaker_1: pack.part3.speaker_1,
      speaker_2: pack.part3.speaker_2,
      speaker_1_name: pack.part3.speaker_1_name,
      speaker_2_name: pack.part3.speaker_2_name,
      transcript: pack.part3.transcript,
      questions: p3QuestionsWithGrammar,
      context_id: new Types.ObjectId(ctx.id),
      context_path: ctx.path,
      difficulty_level: 'MEDIUM',
      cefr_level: 'B1',
      target_grammar_knowledge_ids: p3QuestionsWithGrammar.map((q) => q.grammar_knowledge_id),
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await practiceItemsCol.insertOne({
      title: pack.part3.title,
      title_vi: pack.part3.title_vi,
      domain: 'LISTENING',
      toeic_part: 3,
      exercise_type: 'CONVERSATION',
      listening_exercise_id: p3Insert.insertedId,
      context_id: new Types.ObjectId(ctx.id),
      context_path: ctx.path,
      difficulty_level: 'MEDIUM',
      cefr_level: 'B1',
      target_grammar_knowledge_ids: p3QuestionsWithGrammar.map((q) => q.grammar_knowledge_id),
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });
    console.log(`  + Seeded Part 3: ${pack.part3.title} (3 questions)`);

    // 4. Part 4: Short Talk
    const p4Audio = await getOrUploadAudio(pack.part4.transcript, mediaCol);
    const p4QuestionsWithGrammar = pack.part4.questions.map((q) => {
      const g = getGmr(q.grammarCode);
      return {
        ...q,
        grammar_knowledge_id: g.id,
        grammar_point_title: g.name_en,
        grammar_point_title_vi: g.name_vi,
      };
    });

    const p4Insert = await part4Col.insertOne({
      title: pack.part4.title,
      title_vi: pack.part4.title_vi,
      toeic_part: 4,
      talk_type: pack.part4.talk_type,
      audio_url: p4Audio.url,
      audio_media_id: p4Audio.mediaId,
      duration_seconds: p4Audio.durationSeconds,
      speaker: pack.part4.speaker,
      speaker_name: pack.part4.speaker_name,
      transcript: pack.part4.transcript,
      questions: p4QuestionsWithGrammar,
      context_id: new Types.ObjectId(ctx.id),
      context_path: ctx.path,
      difficulty_level: 'MEDIUM',
      cefr_level: 'B1',
      target_grammar_knowledge_ids: p4QuestionsWithGrammar.map((q) => q.grammar_knowledge_id),
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await practiceItemsCol.insertOne({
      title: pack.part4.title,
      title_vi: pack.part4.title_vi,
      domain: 'LISTENING',
      toeic_part: 4,
      exercise_type: 'SHORT_TALK',
      listening_exercise_id: p4Insert.insertedId,
      context_id: new Types.ObjectId(ctx.id),
      context_path: ctx.path,
      difficulty_level: 'MEDIUM',
      cefr_level: 'B1',
      target_grammar_knowledge_ids: p4QuestionsWithGrammar.map((q) => q.grammar_knowledge_id),
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });
    console.log(`  + Seeded Part 4: ${pack.part4.title} (3 questions)`);

    // 5. Dictation
    const dictAudio = await getOrUploadAudio(pack.dictation.text, mediaCol);
    const gmrDict = getGmr(pack.dictation.grammarCode);

    const dictInsert = await dictationCol.insertOne({
      title: pack.dictation.title,
      title_vi: pack.dictation.title_vi,
      exercise_type: 'VIDEO_AUDIO_DICTATION',
      full_transcript: pack.dictation.text,
      full_transcript_vi: pack.dictation.text_vi,
      audio_url: dictAudio.url,
      audio_media_id: dictAudio.mediaId,
      duration_seconds: dictAudio.durationSeconds,
      total_segments: 1,
      context_id: new Types.ObjectId(ctx.id),
      context_path: ctx.path,
      difficulty_level: 'MEDIUM',
      cefr_level: 'B1',
      target_grammar_knowledge_ids: [gmrDict.id],
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await dictationSegCol.insertOne({
      dictation_id: dictInsert.insertedId,
      segment_index: 0,
      start_time: 0,
      end_time: dictAudio.durationSeconds,
      text: pack.dictation.text,
      text_vi: pack.dictation.text_vi,
      blanks: [
        { word: 'employees', blank_index: 0, char_length: 9 },
        { word: 'identification', blank_index: 1, char_length: 14 },
      ],
      grammar_point_id: gmrDict.id,
      grammar_point_title: gmrDict.name_en,
      grammar_point_title_vi: gmrDict.name_vi,
      audio_segment_url: dictAudio.url,
      audio_segment_media_id: dictAudio.mediaId,
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });

    await practiceItemsCol.insertOne({
      title: pack.dictation.title,
      title_vi: pack.dictation.title_vi,
      domain: 'LISTENING',
      toeic_part: 5,
      exercise_type: 'DICTATION',
      listening_exercise_id: dictInsert.insertedId,
      context_id: new Types.ObjectId(ctx.id),
      context_path: ctx.path,
      difficulty_level: 'MEDIUM',
      cefr_level: 'B1',
      target_grammar_knowledge_ids: [gmrDict.id],
      status: 'PUBLISHED',
      isDeleted: false,
      created_at: new Date(),
      updated_at: new Date(),
    });
    console.log(`  + Seeded Dictation: ${pack.dictation.title}`);
  }

  // Kết thúc và thống kê
  const totalP1 = await part1Col.countDocuments({});
  const totalP2 = await part2Col.countDocuments({});
  const totalP3 = await part3Col.countDocuments({});
  const totalP4 = await part4Col.countDocuments({});
  const totalDict = await dictationCol.countDocuments({});
  const totalPracticeItems = await practiceItemsCol.countDocuments({ domain: 'LISTENING' });

  console.log('\n=============================================');
  console.log(' SEED TOPIC PACK COMPLETED SUCCESSFULLY!');
  console.log('=============================================');
  console.log(`Part 1 total: ${totalP1} exercises`);
  console.log(`Part 2 total: ${totalP2} questions`);
  console.log(`Part 3 total: ${totalP3} conversations`);
  console.log(`Part 4 total: ${totalP4} talks`);
  console.log(`Dictation total: ${totalDict} exercises`);
  console.log(`Unified PracticeItems: ${totalPracticeItems} items`);
  console.log('=============================================\n');

  await connPractice.close();
  await connMedia.close();
}

main().catch(console.error);


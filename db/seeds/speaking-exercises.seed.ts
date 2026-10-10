/**
 * @file speaking-exercises.seed.ts
 * @description Seed data cho Speaking Exercises với đầy đủ 5 dạng bài tập:
 * READ_ALOUD, DESCRIBE_PICTURE, SHORT_DIALOGUE, ANSWER_QUESTION, OPINION_RESPONSE.
 * Bao gồm Dialogue Scenario (multi-turn), Tiered Time Limits (EASY/MEDIUM/HARD),
 * context taxonomy, target phonetics và rubrics chấm điểm chuẩn hóa.
 */

import mongoose from 'mongoose';

export interface SpeakingExerciseSeedData {
  title: string;
  title_vi: string;
  description: string;
  description_vi: string;
  domain: string;
  exercise_type: string;
  context_code?: string;
  context_path: string[];
  prompt_text_en?: string;
  prompt_text_vi?: string;
  prompt_media_id?: string;
  reference_media_id?: string;
  source_text?: string;
  source_text_vi?: string;
  dialogue_scenario?: {
    setting: string;
    user_role: string;
    ai_role: string;
    turns: Array<{
      turn_number: number;
      speaker: 'AI' | 'USER';
      speaker_name: string;
      prompt_audio_id?: string;
      text_en: string;
      text_vi?: string;
      user_guidance?: {
        goal_vi: string;
        suggested_phrases?: string[];
        expected_keywords?: string[];
      };
    }>;
  };
  tiered_time_limits?: {
    easy?: {
      preparation_time_seconds: number;
      response_time_seconds: number;
      show_hints?: boolean;
      max_record_attempts?: number;
    };
    medium?: {
      preparation_time_seconds: number;
      response_time_seconds: number;
      show_hints?: boolean;
      max_record_attempts?: number;
    };
    hard?: {
      preparation_time_seconds: number;
      response_time_seconds: number;
      show_hints?: boolean;
      max_record_attempts?: number;
    };
  };
  target_phonetics_knowledge_ids?: string[];
  target_grammar_codes?: string[];
  expected_keywords?: string[];
  expected_structure?: string[];
  rubric: {
    pronunciation?: number;
    fluency?: number;
    vocabulary?: number;
    grammar?: number;
    coherence?: number;
  };
  max_score: number;
  preparation_time_seconds: number;
  response_time_seconds: number;
  difficulty_level: 'EASY' | 'MEDIUM' | 'HARD';
  cefr_level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  estimated_minutes: number;
  status: 'PUBLISHED';
}

export const SPEAKING_EXERCISES_SEED: SpeakingExerciseSeedData[] = [
  // =========================================================================
  // 1. READ ALOUD - Dạng 1: Đọc to đoạn văn bản
  // =========================================================================
  {
    title: 'Workplace Safety Guidelines Announcement',
    title_vi: 'Thông báo quy định an toàn tại nơi làm việc',
    description: 'Read the workplace safety announcement clearly with correct stress, intonation, and rhythm.',
    description_vi: 'Đọc to thông báo an toàn lao động một cách rõ ràng, chú ý trọng âm, ngữ điệu và ngắt nghỉ tự nhiên.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'OFFICE',
    context_path: ['Workplace', 'Office', 'Office Lobby'],
    source_text:
      'Good morning, team. Please remember that all employees must wear their identification badges at all times while on company premises. In addition, the annual fire drill is scheduled for this Thursday at three o’clock in the afternoon. Thank you for your cooperation and dedication to keeping our workplace safe.',
    source_text_vi:
      'Chào buổi sáng mọi người. Xin hãy nhớ rằng tất cả nhân viên phải luôn đeo thẻ nhận diện trong khuôn viên công ty. Ngoài ra, buổi diễn tập phòng cháy chữa cháy thường niên sẽ diễn ra vào thứ Năm tuần này lúc ba giờ chiều. Cảm ơn sự hợp tác và nỗ lực của các bạn trong việc giữ gìn nơi làm việc an toàn.',
    target_phonetics_knowledge_ids: ['/θ/', '/ð/', '/ʃ/', '/dʒ/'],
    expected_keywords: ['identification', 'premises', 'annual', 'scheduled', 'cooperation', 'workplace'],
    expected_structure: ['Subject + Must + Verb', 'Passive voice: is scheduled for', 'Prepositional phrases of time'],
    tiered_time_limits: {
      easy: {
        preparation_time_seconds: 60,
        response_time_seconds: 45,
        show_hints: true,
        max_record_attempts: 3,
      },
      medium: {
        preparation_time_seconds: 45,
        response_time_seconds: 35,
        show_hints: true,
        max_record_attempts: 2,
      },
      hard: {
        preparation_time_seconds: 30,
        response_time_seconds: 25,
        show_hints: false,
        max_record_attempts: 1,
      },
    },
    rubric: {
      pronunciation: 40,
      fluency: 30,
      coherence: 15,
      vocabulary: 10,
      grammar: 5,
    },
    max_score: 10,
    preparation_time_seconds: 45,
    response_time_seconds: 35,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Airport Flight Delay & Gate Change',
    title_vi: 'Thông báo trễ chuyến bay & đổi cổng khởi hành',
    description: 'Practice announcing a flight departure delay and gate change with formal public announcement cadence.',
    description_vi: 'Luyện tập phát âm thông báo trễ chuyến bay và chuyển cổng với ngữ điệu phát thanh viên chuyên nghiệp.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'PUBLIC_TRANSIT',
    context_path: ['Transportation', 'Public Transit', 'Train Station'],
    source_text:
      'May I have your attention, please. Passengers traveling on flight VN-342 bound for London Heathrow are advised that departure has been rescheduled to five forty-five PM due to unfavorable weather conditions. Furthermore, boarding will now take place at Gate 14 instead of Gate 8. We sincerely apologize for this inconvenience.',
    source_text_vi:
      'Xin quý hành khách chú ý. Hành khách trên chuyến bay VN-342 đi London Heathrow xin lưu ý rằng giờ khởi hành đã được lùi lại đến năm giờ bốn mươi lăm chiều do điều kiện thời tiết xấu. Hơn nữa, việc lên máy bay sẽ chuyển sang Cổng 14 thay vì Cổng 8. Chúng tôi thành thật xin lỗi vì sự bất tiện này.',
    target_phonetics_knowledge_ids: ['/θ/', '/v/', '/s/', '/z/'],
    expected_keywords: ['attention', 'passengers', 'rescheduled', 'unfavorable', 'conditions', 'apologize', 'inconvenience'],
    expected_structure: ['Passive voice', 'Noun clauses', 'Apology patterns'],
    tiered_time_limits: {
      easy: {
        preparation_time_seconds: 60,
        response_time_seconds: 45,
        show_hints: true,
        max_record_attempts: 3,
      },
      medium: {
        preparation_time_seconds: 45,
        response_time_seconds: 35,
        show_hints: true,
        max_record_attempts: 2,
      },
      hard: {
        preparation_time_seconds: 30,
        response_time_seconds: 25,
        show_hints: false,
        max_record_attempts: 1,
      },
    },
    rubric: {
      pronunciation: 40,
      fluency: 30,
      coherence: 15,
      vocabulary: 10,
      grammar: 5,
    },
    max_score: 10,
    preparation_time_seconds: 45,
    response_time_seconds: 35,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },

  // =========================================================================
  // 2. DESCRIBE PICTURE - Dạng 2: Nhìn tranh mô tả
  // =========================================================================
  {
    title: 'Busy Coffee Shop Morning Rush',
    title_vi: 'Khung cảnh quán cà phê nhộn nhịp buổi sáng',
    description: 'Look at the image of a busy urban cafe and describe what you see, including people, actions, and atmosphere.',
    description_vi: 'Quan sát bức ảnh quán cà phê đông đúc và mô tả chi tiết người, các hoạt động đang diễn ra và bầu không khí.',
    domain: 'SPEAKING',
    exercise_type: 'DESCRIBE_PICTURE',
    context_code: 'CAFE',
    context_path: ['Restaurant & Dining', 'Cafe', 'Coffee Counter'],
    prompt_text_en:
      'Describe the scene in the picture in detail. Mention the setting, what the people are doing, their expressions, and the general atmosphere.',
    prompt_text_vi:
      'Hãy mô tả chi tiết bức ảnh. Nêu rõ bối cảnh, hành động của từng người, biểu cảm và bầu không khí chung của quán cà phê.',
    prompt_media_id: 'https://images.unsplash.com/photo-1554118811-1e0d58224f24?auto=format&fit=crop&w=1200&q=80',
    target_phonetics_knowledge_ids: ['/p/', '/b/', '/k/', '/ŋ/'],
    expected_keywords: ['barista', 'counter', 'customer', 'laptop', 'coffee cup', 'serving', 'talking', 'cozy'],
    expected_structure: ['Present Continuous (is/are doing)', 'There is / There are', 'Spatial prepositions (in the background, on the left)'],
    tiered_time_limits: {
      easy: {
        preparation_time_seconds: 45,
        response_time_seconds: 45,
        show_hints: true,
        max_record_attempts: 3,
      },
      medium: {
        preparation_time_seconds: 30,
        response_time_seconds: 40,
        show_hints: true,
        max_record_attempts: 2,
      },
      hard: {
        preparation_time_seconds: 20,
        response_time_seconds: 30,
        show_hints: false,
        max_record_attempts: 1,
      },
    },
    rubric: {
      pronunciation: 25,
      fluency: 25,
      vocabulary: 25,
      grammar: 15,
      coherence: 10,
    },
    max_score: 10,
    preparation_time_seconds: 30,
    response_time_seconds: 40,
    difficulty_level: 'EASY',
    cefr_level: 'A2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Corporate Team Collaborative Strategy Meeting',
    title_vi: 'Cuộc họp thảo luận chiến lược của đội ngũ công ty',
    description: 'Describe the modern office meeting room setting where professionals are discussing a chart on a glass board.',
    description_vi: 'Mô tả phòng họp hiện đại nơi các đồng nghiệp đang cùng nhau phân tích biểu đồ trên bảng kính.',
    domain: 'SPEAKING',
    exercise_type: 'DESCRIBE_PICTURE',
    context_code: 'WORK_MEETING_AREA',
    context_path: ['Workplace', 'Office', 'Conference Room'],
    prompt_text_en:
      'Describe everything you notice in the office setting: the individuals, their attire, their gestures, and the tools they are using.',
    prompt_text_vi:
      'Mô tả mọi điều bạn nhận thấy trong không gian văn phòng: từng người, trang phục, cử chỉ và những công cụ họ đang sử dụng.',
    prompt_media_id: 'https://images.unsplash.com/photo-1531482615713-2afd69097998?auto=format&fit=crop&w=1200&q=80',
    target_phonetics_knowledge_ids: ['/st/', '/tr/', '/dʒ/'],
    expected_keywords: ['colleagues', 'presentation', 'whiteboard', 'chart', 'formal attire', 'pointing', 'discussing'],
    expected_structure: ['Present continuous', 'Relative clauses (who is speaking...)', 'Modal verbs of deduction (might be...)'],
    tiered_time_limits: {
      easy: {
        preparation_time_seconds: 45,
        response_time_seconds: 45,
        show_hints: true,
        max_record_attempts: 3,
      },
      medium: {
        preparation_time_seconds: 30,
        response_time_seconds: 40,
        show_hints: true,
        max_record_attempts: 2,
      },
      hard: {
        preparation_time_seconds: 20,
        response_time_seconds: 30,
        show_hints: false,
        max_record_attempts: 1,
      },
    },
    rubric: {
      pronunciation: 25,
      fluency: 25,
      vocabulary: 25,
      grammar: 15,
      coherence: 10,
    },
    max_score: 10,
    preparation_time_seconds: 30,
    response_time_seconds: 40,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },

  // =========================================================================
  // 3. SHORT DIALOGUE - Dạng 3: Hội thoại ngắn nhiều lượt thoại (Multi-turn)
  // =========================================================================
  {
    title: 'Hotel Check-in & Special Room Request',
    title_vi: 'Làm thủ tục nhận phòng khách sạn & yêu cầu phòng đặc biệt',
    description: 'Participate in a 3-turn interactive dialogue with the front desk receptionist to complete your check-in.',
    description_vi: 'Tham gia hội thoại tương tác 3 lượt với nhân viên lễ tân khách sạn để hoàn tất thủ tục nhận phòng.',
    domain: 'SPEAKING',
    exercise_type: 'SHORT_DIALOGUE',
    context_code: 'RECEPTION_AREA',
    context_path: ['Workplace', 'Office', 'Reception Area'],
    dialogue_scenario: {
      setting: 'Grand Palace Hotel Reception Desk on arrival day afternoon',
      user_role: 'Hotel Guest (John Smith)',
      ai_role: 'Receptionist (Sarah)',
      turns: [
        {
          turn_number: 1,
          speaker: 'AI',
          speaker_name: 'Receptionist',
          text_en: 'Good afternoon! Welcome to Grand Palace Hotel. How can I assist you with your stay today?',
          text_vi: 'Chào buổi chiều! Chào mừng quý khách đến với khách sạn Grand Palace. Tôi có thể hỗ trợ gì cho kỳ nghỉ của bạn hôm nay?',
        },
        {
          turn_number: 2,
          speaker: 'USER',
          speaker_name: 'Guest',
          text_en: "Hello, good afternoon. I have a reservation under the name John Smith. I'd like to check in.",
          text_vi: 'Xin chào, tôi có đặt phòng trước dưới tên John Smith. Tôi muốn làm thủ tục nhận phòng.',
          user_guidance: {
            goal_vi: 'Chào lại lễ tân và thông báo bạn có đặt phòng trước dưới tên John Smith và muốn check-in.',
            suggested_phrases: [
              'Hi, I have a reservation under...',
              "Good afternoon, I'd like to check in, the name is John Smith.",
            ],
            expected_keywords: ['reservation', 'booking', 'check in', 'John Smith'],
          },
        },
        {
          turn_number: 3,
          speaker: 'AI',
          speaker_name: 'Receptionist',
          text_en:
            'Thank you, Mr. Smith. I have found your reservation for a Deluxe Room for three nights. Would you prefer a room with a king-sized bed on an upper floor, or two twin beds near the garden?',
          text_vi:
            'Cảm ơn ông Smith. Tôi đã thấy đặt phòng phòng Deluxe 3 đêm của ông. Ông thích phòng có một giường King ở tầng cao, hay hai giường đơn gần vườn?',
        },
        {
          turn_number: 4,
          speaker: 'USER',
          speaker_name: 'Guest',
          text_en:
            'I would prefer the room with a king-sized bed on a higher floor, please. Also, is buffet breakfast included in my stay?',
          text_vi:
            'Tôi thích phòng có giường King ở tầng cao hơn. Cho tôi hỏi thêm, bữa sáng buffet có bao gồm trong tiền phòng không?',
          user_guidance: {
            goal_vi: 'Chọn phương án giường King tầng cao và hỏi lễ tân xem bữa sáng buffet có được bao gồm hay không.',
            suggested_phrases: [
              'I would prefer a king bed on a high floor...',
              'Could you also let me know if breakfast is included?',
            ],
            expected_keywords: ['prefer', 'king-sized', 'higher floor', 'breakfast', 'included'],
          },
        },
        {
          turn_number: 5,
          speaker: 'AI',
          speaker_name: 'Receptionist',
          text_en:
            'Certainly! Your room is 1408 on the 14th floor with city views, and yes, breakfast is served daily from 6:30 AM to 10:00 AM in the main dining hall. Here is your electronic keycard. Do you need any help with your luggage?',
          text_vi:
            'Chắc chắn rồi! Phòng của ông là 1408 ở tầng 14 nhìn ra thành phố, và bữa sáng được phục vụ mỗi ngày từ 6:30 đến 10:00 sáng tại sảnh ăn chính. Đây là thẻ từ của ông. Ông có cần hỗ trợ xách hành lý không?',
        },
        {
          turn_number: 6,
          speaker: 'USER',
          speaker_name: 'Guest',
          text_en: 'Thank you very much for your help. I can manage my luggage myself. Have a great day!',
          text_vi: 'Cảm ơn bạn rất nhiều. Tôi có thể tự xách hành lý của mình. Chúc bạn một ngày tốt lành!',
          user_guidance: {
            goal_vi: 'Cảm ơn lễ tân, từ chối sự trợ giúp hành lý lịch sự và chúc lễ tân một ngày tốt lành.',
            suggested_phrases: [
              'Thank you so much, I can carry it myself.',
              "No thank you, I'll manage. Have a wonderful day!",
            ],
            expected_keywords: ['thank you', 'manage', 'luggage', 'day'],
          },
        },
      ],
    },
    tiered_time_limits: {
      easy: {
        preparation_time_seconds: 30,
        response_time_seconds: 35,
        show_hints: true,
        max_record_attempts: 3,
      },
      medium: {
        preparation_time_seconds: 20,
        response_time_seconds: 30,
        show_hints: true,
        max_record_attempts: 2,
      },
      hard: {
        preparation_time_seconds: 10,
        response_time_seconds: 25,
        show_hints: false,
        max_record_attempts: 1,
      },
    },
    rubric: {
      pronunciation: 25,
      fluency: 25,
      grammar: 20,
      vocabulary: 20,
      coherence: 10,
    },
    max_score: 10,
    preparation_time_seconds: 20,
    response_time_seconds: 30,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 5,
    status: 'PUBLISHED',
  },
  {
    title: 'Ordering Dinner at an Italian Restaurant',
    title_vi: 'Gọi món tối tại nhà hàng Ý',
    description: 'Engage in a dialogue with a restaurant waiter to ask about specialties and place an order.',
    description_vi: 'Thực hiện hội thoại gọi món với bồi bàn, hỏi về món đặc trưng và yêu cầu điều chỉnh món ăn.',
    domain: 'SPEAKING',
    exercise_type: 'SHORT_DIALOGUE',
    context_code: 'RESTAURANT',
    context_path: ['Restaurant & Dining', 'Restaurant', 'Dining Area'],
    dialogue_scenario: {
      setting: 'Cozy Italian Bistro during dinner hours',
      user_role: 'Diner / Customer',
      ai_role: 'Waiter (Marco)',
      turns: [
        {
          turn_number: 1,
          speaker: 'AI',
          speaker_name: 'Waiter',
          text_en: 'Good evening! Welcome to Bella Pasta. Are you ready to order, or would you like a few more minutes with the menu?',
          text_vi: 'Chào buổi tối! Chào mừng quý khách đến với Bella Pasta. Quý khách đã sẵn sàng gọi món hay cần thêm vài phút xem thực đơn ạ?',
        },
        {
          turn_number: 2,
          speaker: 'USER',
          speaker_name: 'Customer',
          text_en: "Good evening. We are almost ready, but could you recommend the chef's signature pasta dish tonight?",
          text_vi: 'Chào bạn. Chúng tôi sắp sẵn sàng rồi, nhưng bạn có thể giới thiệu món mỳ Ý đặc trưng của bếp trưởng tối nay không?',
          user_guidance: {
            goal_vi: 'Chào phục vụ và hỏi xin gợi ý món mỳ Ý đặc trưng nhất của nhà hàng tối nay.',
            suggested_phrases: [
              'Could you recommend today’s special?',
              "What is the chef's specialty pasta dish tonight?",
            ],
            expected_keywords: ['recommend', 'specialty', 'chef', 'pasta'],
          },
        },
        {
          turn_number: 3,
          speaker: 'AI',
          speaker_name: 'Waiter',
          text_en:
            'Our Seafood Fettuccine with garlic white wine sauce is very popular tonight. We also have homemade Lasagna. How does that sound to you?',
          text_vi:
            'Món Fettuccine hải sản sốt vang trắng tỏi của chúng tôi rất được ưa chuộng tối nay. Chúng tôi cũng có Lasagna nhà làm. Bạn thấy thế nào?',
        },
        {
          turn_number: 4,
          speaker: 'USER',
          speaker_name: 'Customer',
          text_en: "That sounds delicious! I will have the Seafood Fettuccine, please. Just make sure it's not too spicy.",
          text_vi: 'Nghe tuyệt quá! Cho tôi món Seafood Fettuccine nhé. Nhớ dặn bếp đừng làm cay quá giúp tôi.',
          user_guidance: {
            goal_vi: 'Đồng ý gọi món Seafood Fettuccine và đưa ra yêu cầu cụ thể (ví dụ không quá cay hoặc không quá mặn).',
            suggested_phrases: [
              'I will take the Seafood Fettuccine, please.',
              'Sounds great! Could you make sure it is not too spicy?',
            ],
            expected_keywords: ['Seafood Fettuccine', 'delicious', 'spicy', 'please'],
          },
        },
      ],
    },
    tiered_time_limits: {
      easy: {
        preparation_time_seconds: 30,
        response_time_seconds: 30,
        show_hints: true,
        max_record_attempts: 3,
      },
      medium: {
        preparation_time_seconds: 20,
        response_time_seconds: 25,
        show_hints: true,
        max_record_attempts: 2,
      },
      hard: {
        preparation_time_seconds: 10,
        response_time_seconds: 20,
        show_hints: false,
        max_record_attempts: 1,
      },
    },
    rubric: {
      pronunciation: 25,
      fluency: 25,
      grammar: 20,
      vocabulary: 20,
      coherence: 10,
    },
    max_score: 10,
    preparation_time_seconds: 20,
    response_time_seconds: 25,
    difficulty_level: 'EASY',
    cefr_level: 'A2',
    estimated_minutes: 4,
    status: 'PUBLISHED',
  },

  // =========================================================================
  // 4. ANSWER QUESTION - Dạng 4: Trả lời câu hỏi phỏng vấn / khảo sát
  // =========================================================================
  {
    title: 'Customer Survey: Online Shopping Habits',
    title_vi: 'Khảo sát khách hàng: Thói quen mua sắm trực tuyến',
    description: 'Answer questions about how frequently you shop online and the deciding factors for your purchases.',
    description_vi: 'Trả lời câu hỏi về tần suất mua hàng trên mạng và các yếu tố then chốt quyết định lựa chọn trang web mua sắm của bạn.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'SHOPPING_RETAIL',
    context_path: ['Shopping & Retail', 'General Store', 'Checkout Counter'],
    prompt_text_en:
      'How frequently do you make purchases online, and what are the most crucial factors when you decide which e-commerce platform to use?',
    prompt_text_vi:
      'Bạn mua sắm trực tuyến thường xuyên như thế nào, và những yếu tố quan trọng nhất khi bạn quyết định chọn một nền tảng thương mại điện tử là gì?',
    target_phonetics_knowledge_ids: ['/f/', '/v/', '/s/', '/z/'],
    expected_keywords: ['convenience', 'delivery time', 'customer reviews', 'discount', 'return policy', 'reliability'],
    expected_structure: ['Adverbs of frequency (usually, twice a week)', 'First of all / Furthermore / In conclusion', 'Conditional if clauses'],
    tiered_time_limits: {
      easy: {
        preparation_time_seconds: 20,
        response_time_seconds: 40,
        show_hints: true,
        max_record_attempts: 3,
      },
      medium: {
        preparation_time_seconds: 15,
        response_time_seconds: 35,
        show_hints: true,
        max_record_attempts: 2,
      },
      hard: {
        preparation_time_seconds: 10,
        response_time_seconds: 30,
        show_hints: false,
        max_record_attempts: 1,
      },
    },
    rubric: {
      pronunciation: 20,
      fluency: 25,
      vocabulary: 25,
      grammar: 20,
      coherence: 10,
    },
    max_score: 10,
    preparation_time_seconds: 15,
    response_time_seconds: 35,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },

  // =========================================================================
  // 5. OPINION RESPONSE - Dạng 5: Trình bày quan điểm / luận điểm mở rộng
  // =========================================================================
  {
    title: 'Workplace Trends: Remote Work vs Office Mandates',
    title_vi: 'Xu hướng việc làm: Làm việc từ xa so với quay lại văn phòng',
    description: 'Express and defend your viewpoint regarding whether working from home improves long-term productivity and employee wellbeing.',
    description_vi: 'Trình bày và bảo vệ quan điểm cá nhân về việc làm việc tại nhà có thực sự cải thiện năng suất dài hạn và sự hài lòng của nhân viên hay không.',
    domain: 'SPEAKING',
    exercise_type: 'OPINION_RESPONSE',
    context_code: 'WORKPLACE',
    context_path: ['Workplace', 'Office', 'Office Desk'],
    prompt_text_en:
      'Some organizations argue that employees should return to physical offices to foster teamwork, while many workers prefer remote flexibility. Do you believe that remote work enhances overall productivity? Provide clear arguments and real-world examples to support your view.',
    prompt_text_vi:
      'Một số tổ chức cho rằng nhân viên nên quay lại văn phòng để gắn kết tinh thần đồng đội, trong khi nhiều người thích sự linh hoạt khi làm việc từ xa. Bạn có tin rằng làm việc từ xa nâng cao năng suất chung không? Hãy đưa ra lập luận và ví dụ thực tế.',
    target_phonetics_knowledge_ids: ['/θ/', '/ð/', '/pr/', '/str/'],
    expected_keywords: ['flexibility', 'commute time', 'work-life balance', 'collaboration', 'isolation', 'productivity'],
    expected_structure: ['From my perspective / I strongly believe', 'On one hand / On the other hand', 'For instance / In addition', 'To summarize'],
    tiered_time_limits: {
      easy: {
        preparation_time_seconds: 60,
        response_time_seconds: 60,
        show_hints: true,
        max_record_attempts: 3,
      },
      medium: {
        preparation_time_seconds: 45,
        response_time_seconds: 50,
        show_hints: true,
        max_record_attempts: 2,
      },
      hard: {
        preparation_time_seconds: 30,
        response_time_seconds: 45,
        show_hints: false,
        max_record_attempts: 1,
      },
    },
    rubric: {
      pronunciation: 20,
      fluency: 25,
      vocabulary: 25,
      grammar: 20,
      coherence: 10,
    },
    max_score: 10,
    preparation_time_seconds: 45,
    response_time_seconds: 50,
    difficulty_level: 'HARD',
    cefr_level: 'B2',
    estimated_minutes: 4,
    status: 'PUBLISHED',
  },

  // =========================================================================
  // 6. 10 BÀI READ_ALOUD BỔ SUNG (CONTROLLED SPEAKING)
  // =========================================================================
  {
    title: 'Community Library Weekend Reading Program',
    title_vi: 'Chương trình đọc sách cuối tuần tại thư viện cộng đồng',
    description: 'Read the library announcement clearly, paying attention to vowel sounds and gentle closing intonation.',
    description_vi: 'Đọc to thông báo thư viện, chú ý nguyên âm dài-ngắn và ngữ điệu xuống ở cuối câu trần thuật.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'LIBRARY',
    context_path: ['Education & Learning', 'Library', 'Reading Hall'],
    source_text:
      'Welcome to the Central Public Library. Our weekly children reading club meets every Saturday morning at ten o’clock. Parents are encouraged to bring their children to explore new picture books, listen to stories, and borrow up to five books for free.',
    source_text_vi:
      'Chào mừng quý vị đến với Thư viện Công cộng Trung tâm. Câu lạc bộ đọc sách thiếu nhi hằng tuần họp mặt vào mỗi sáng thứ Bảy lúc 10 giờ. Phụ huynh được khuyến khích đưa con em đến khám phá sách tranh mới, nghe kể chuyện và mượn miễn phí tối đa năm quyển sách.',
    target_phonetics_knowledge_ids: ['/l/', '/r/', '/uː/', '/ɪ/'],
    target_grammar_codes: ['PASSIVE_VOICE_BASIC', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    expected_keywords: ['library', 'weekly', 'children', 'explore', 'borrow'],
    expected_structure: ['Passive voice: are encouraged to', 'Prepositions of time: at ten o’clock'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 50, response_time_seconds: 40, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 40, response_time_seconds: 30, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 25, response_time_seconds: 25, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 40,
    response_time_seconds: 30,
    difficulty_level: 'EASY',
    cefr_level: 'A2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Medical Clinic Appointment and Registration Reminder',
    title_vi: 'Nhắc nhở lịch hẹn và đăng ký tại phòng khám y tế',
    description: 'Read the clinic notice with a professional, calming tone and clear consonant cluster endings.',
    description_vi: 'Đọc thông báo phòng khám với giọng điệu nhẹ nhàng, phát âm chuẩn các đuôi phụ âm kép (-ts, -nt).',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'RECEPTION_AREA',
    context_path: ['Healthcare & Medical', 'Clinic', 'Waiting Lounge'],
    source_text:
      'Please present your insurance card and government identification at the front desk upon arrival. If you are experiencing any fever, cough, or sore throat, please inform our reception staff immediately so we can provide you with a complimentary medical mask.',
    source_text_vi:
      'Vui lòng xuất trình thẻ bảo hiểm và giấy tờ tùy thân tại quầy lễ tân khi đến. Nếu bạn bị sốt, ho hoặc đau họng, vui lòng báo ngay cho nhân viên tiếp tân để chúng tôi cung cấp khẩu trang y tế miễn phí.',
    target_phonetics_knowledge_ids: ['/θ/', '/f/', '/v/', '/s/'],
    target_grammar_codes: ['MODALS_ADVICE_OBLIGATION', 'CONDITIONALS_ZERO_FIRST'],
    expected_keywords: ['insurance', 'identification', 'experiencing', 'immediately', 'complimentary'],
    expected_structure: ['Imperative: Please present', 'Conditional: If you are experiencing'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 50, response_time_seconds: 40, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 40, response_time_seconds: 32, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 25, response_time_seconds: 25, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 40,
    response_time_seconds: 32,
    difficulty_level: 'EASY',
    cefr_level: 'A2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Supermarket Weekend Seasonal Produce Discount',
    title_vi: 'Thông báo giảm giá nông sản theo mùa tại siêu thị',
    description: 'Read the supermarket announcement with lively promotional enthusiasm and clear numerical stress.',
    description_vi: 'Đọc thông báo siêu thị với ngữ điệu quảng bá sôi nổi, nhấn mạnh chính xác các con số và phần trăm.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'BAKERY',
    context_path: ['Shopping & Retail', 'Supermarket', 'Produce Section'],
    source_text:
      'Attention shoppers! For this weekend only, fresh organic vegetables and local fruits in aisles three and four are twenty percent off. Make sure to visit our bakery section for freshly baked sourdough bread and delicious artisanal pastries at exceptional prices.',
    source_text_vi:
      'Kính thưa quý khách! Chỉ trong cuối tuần này, rau củ hữu cơ tươi và trái cây địa phương ở lối đi số 3 và 4 được giảm giá 20%. Đừng quên ghé quầy bánh mì để thưởng thức bánh men tự nhiên mới ra lò và bánh ngọt thủ công thơm ngon với mức giá ưu đãi đặc biệt.',
    target_phonetics_knowledge_ids: ['/ʃ/', '/tʃ/', '/dʒ/', '/s/'],
    target_grammar_codes: ['NOUN_PHRASES_BASIC', 'PREPOSITIONS_PLACE_TIME_BASIC'],
    expected_keywords: ['organic', 'vegetables', 'aisles', 'bakery', 'exceptional'],
    expected_structure: ['Exclamatory attention getter', 'Prepositional phrases: in aisles three and four'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 45, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 35, response_time_seconds: 28, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 20, response_time_seconds: 22, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 35,
    response_time_seconds: 28,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Boutique Hotel Amenities & Rooftop Pool Hours',
    title_vi: 'Tiện ích khách sạn Boutique & giờ mở cửa hồ bơi tầng thượng',
    description: 'Read the hospitality service guide maintaining a courteous and welcoming hospitality rhythm.',
    description_vi: 'Đọc thông báo dịch vụ khách sạn với nhịp điệu hiếu khách, lịch sự và phát âm rõ các âm cuối (-ded, -able).',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'HOTEL_RECEPTION',
    context_path: ['Hospitality & Tourism', 'Hotel', 'Lobby'],
    source_text:
      'Dear valued guests, the rooftop infinity pool and modern fitness center are accessible daily from six AM until ten PM. Complimentary herbal tea and high-speed Wi-Fi are provided in the executive lounge on the twelfth floor throughout your stay.',
    source_text_vi:
      'Kính gửi quý khách, hồ bơi vô cực trên tầng thượng và trung tâm thể hình hiện đại mở cửa hằng ngày từ 6 giờ sáng đến 10 giờ tối. Trà thảo mộc miễn phí và Wi-Fi tốc độ cao được phục vụ tại sảnh thương gia trên tầng 12 trong suốt kỳ nghỉ của bạn.',
    target_phonetics_knowledge_ids: ['/v/', '/z/', '/θ/', '/ð/'],
    target_grammar_codes: ['PASSIVE_VOICE_BASIC', 'DEPENDENT_PREPOSITIONS_ADJ'],
    expected_keywords: ['amenities', 'accessible', 'complimentary', 'executive', 'throughout'],
    expected_structure: ['Adjective + Noun combinations', 'Time ranges: from six AM until ten PM'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 45, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 35, response_time_seconds: 28, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 20, response_time_seconds: 22, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 35,
    response_time_seconds: 28,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Express Train Quiet Car Regulations',
    title_vi: 'Quy định toa xe yên tĩnh trên tàu cao tốc',
    description: 'Read the transport announcement with a firm, clear, and informative cadence.',
    description_vi: 'Đọc to thông báo tàu hỏa với ngữ điệu rõ ràng, dứt khoát và chuẩn xác các âm xát.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'TRAIN_STATION',
    context_path: ['Transportation', 'Train Station', 'Passenger Train'],
    source_text:
      'We welcome you aboard car number seven, designated as our Quiet Coach. Passengers in this car are kindly requested to maintain low conversational volume and silence all electronic devices. Cell phone calls should be taken in the vestibule between carriages.',
    source_text_vi:
      'Chào mừng quý khách lên toa số 7, đây là Toa Yên Tĩnh của chúng tôi. Hành khách tại toa này vui lòng giữ âm lượng trò chuyện nhỏ và tắt chuông các thiết bị điện tử. Các cuộc gọi điện thoại xin vui lòng nghe tại sảnh nối giữa các toa xe.',
    target_phonetics_knowledge_ids: ['/tʃ/', '/dʒ/', '/s/', '/z/'],
    target_grammar_codes: ['PASSIVE_VOICE_BASIC', 'MODALS_ADVICE_OBLIGATION'],
    expected_keywords: ['designated', 'conversational', 'electronic', 'vestibule', 'carriages'],
    expected_structure: ['Passive voice: are kindly requested to', 'Modal verb: should be taken'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 45, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 35, response_time_seconds: 30, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 20, response_time_seconds: 24, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 35,
    response_time_seconds: 30,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Company Cloud Server Maintenance Notification',
    title_vi: 'Thông báo bảo trì máy chủ đám mây của công ty',
    description: 'Read the technical IT notice with steady pacing and correct pronunciation of technology jargon.',
    description_vi: 'Đọc thông báo IT với tốc độ đều đặn, chú ý phát âm chuẩn các thuật ngữ phần mềm.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'OFFICE',
    context_path: ['Workplace', 'Office', 'IT Department'],
    source_text:
      'Please be advised that scheduled maintenance on our internal cloud infrastructure will occur tonight starting at eleven PM. Cloud database synchronization may experience brief interruptions for approximately thirty minutes. We appreciate your patience while we upgrade our systems.',
    source_text_vi:
      'Xin lưu ý rằng việc bảo trì định kỳ hạ tầng đám mây nội bộ sẽ diễn ra vào tối nay lúc 11 giờ. Việc đồng bộ cơ sở dữ liệu có thể bị gián đoạn ngắn trong khoảng 30 phút. Chúng tôi cảm ơn sự kiên nhẫn của bạn trong khi chúng tôi nâng cấp hệ thống.',
    target_phonetics_knowledge_ids: ['/ʃ/', '/ʒ/', '/θ/', '/dʒ/'],
    target_grammar_codes: ['FUTURE_WILL_GOING_TO', 'TENSES_PRESENT_CONTINUOUS'],
    expected_keywords: ['infrastructure', 'synchronization', 'interruptions', 'approximately', 'patience'],
    expected_structure: ['Formal introductory passive: Please be advised that', 'Time clause: while we upgrade'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 45, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 35, response_time_seconds: 30, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 20, response_time_seconds: 24, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 35,
    response_time_seconds: 30,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Contemporary Art Exhibition Opening Address',
    title_vi: 'Phát biểu khai mạc triển lãm nghệ thuật đương đại',
    description: 'Read the formal cultural opening speech with expressive intonation and measured, elegant pauses.',
    description_vi: 'Đọc bài phát biểu triển lãm với ngữ điệu trang trọng, ngắt nghỉ thanh lịch và giàu sức biểu cảm.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'CONFERENCE_ROOM',
    context_path: ['Arts & Culture', 'Museum', 'Exhibition Hall'],
    source_text:
      'Distinguished guests, we are thrilled to present our newest contemporary exhibition, featuring pioneering works by international sculptors and painters. Each installation challenges conventional perceptions of urban identity, inviting visitors to reflect deeply upon sustainability and collective memory.',
    source_text_vi:
      'Kính thưa quý quan khách, chúng tôi rất vui mừng được giới thiệu triển lãm đương đại mới nhất, trưng bày các tác phẩm tiên phong của các nhà điêu khắc và họa sĩ quốc tế. Mỗi tác phẩm sắp đặt thách thức nhận thức truyền thống về bản sắc đô thị, mời gọi người xem suy ngẫm sâu sắc về tính bền vững và ký ức tập thể.',
    target_phonetics_knowledge_ids: ['/ʃ/', '/tʃ/', '/p/', '/b/', '/k/'],
    target_grammar_codes: ['REDUCED_RELATIVE_CLAUSES', 'PARTICIPIAL_CLAUSES_ADVANCED'],
    expected_keywords: ['distinguished', 'contemporary', 'pioneering', 'conventional', 'sustainability'],
    expected_structure: ['Participial phrase: featuring pioneering works', 'Gerund phrase: inviting visitors to'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 45, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 35, response_time_seconds: 30, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 20, response_time_seconds: 25, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 35,
    response_time_seconds: 30,
    difficulty_level: 'HARD',
    cefr_level: 'B2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Corporate Environmental Sustainability Statement',
    title_vi: 'Tuyên bố phát triển bền vững và chuyển đổi xanh doanh nghiệp',
    description: 'Read the executive corporate statement with persuasive authority and precise multisyllabic stress.',
    description_vi: 'Đọc tuyên bố lãnh đạo doanh nghiệp với phong thái thuyết phục, chuẩn trọng âm các từ đa âm tiết.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'CONFERENCE_ROOM',
    context_path: ['Workplace', 'Office', 'Boardroom'],
    source_text:
      'As part of our strategic commitment toward environmental stewardship, our corporation aims to achieve carbon neutrality across all manufacturing facilities by twenty-thirty. By incorporating renewable solar energy and minimizing single-use packaging, we strive to build a cleaner future for generations to come.',
    source_text_vi:
      'Là một phần trong cam kết chiến lược hướng tới bảo vệ môi trường, tập đoàn chúng tôi đặt mục tiêu đạt mức trung hòa carbon tại tất cả các cơ sở sản xuất vào năm 2030. Bằng cách kết hợp năng lượng mặt trời tái tạo và giảm thiểu bao bì dùng một lần, chúng tôi nỗ lực xây dựng một tương lai xanh hơn cho các thế hệ mai sau.',
    target_phonetics_knowledge_ids: ['/str/', '/st/', '/ʃ/', '/tʃ/'],
    target_grammar_codes: ['GERUND_INFINITIVE_BASIC', 'NOUN_PHRASES_BASIC'],
    expected_keywords: ['strategic', 'stewardship', 'neutrality', 'incorporating', 'renewable'],
    expected_structure: ['Prepositional phrase opening: As part of our', 'Infinitive phrase of purpose: toward environmental'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 45, response_time_seconds: 38, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 35, response_time_seconds: 32, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 20, response_time_seconds: 26, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 35,
    response_time_seconds: 32,
    difficulty_level: 'HARD',
    cefr_level: 'B2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Metropolitan Morning Weather and Traffic Report',
    title_vi: 'Bản tin thời tiết và giao thông đô thị buổi sáng',
    description: 'Read the live news broadcast with crisp enunciation, natural speed, and authentic broadcaster cadence.',
    description_vi: 'Đọc bản tin phát thanh trực tiếp với nhịp điệu nhanh nhạy, ngắt nghỉ nhịp nhàng như phát thanh viên.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'CITY_STREET',
    context_path: ['Media & News', 'Radio Studio', 'Broadcast Booth'],
    source_text:
      'Good morning, city commuters. Heavy fog along the coastal highway has slowed rush-hour traffic significantly this morning, resulting in twenty-minute delays near the harbor bridge. Skies are forecasted to clear by noon, yielding sunny and temperate conditions throughout the afternoon.',
    source_text_vi:
      'Chào buổi sáng quý thính giả. Sương mù dày đặc dọc đường cao tốc ven biển đã làm chậm đáng kể luồng giao thông giờ cao điểm sáng nay, gây ùn tắc khoảng 20 phút gần cầu cảng. Dự báo trời sẽ quang đãng vào giữa trưa, mang lại thời tiết nắng ấm dễ chịu suốt buổi chiều.',
    target_phonetics_knowledge_ids: ['/f/', '/v/', '/h/', '/b/'],
    target_grammar_codes: ['TENSES_PRESENT_PERFECT', 'REDUCED_RELATIVE_CLAUSES'],
    expected_keywords: ['commuters', 'coastal', 'significantly', 'forecasted', 'temperate'],
    expected_structure: ['Compound subject and verbs', 'Participial clause: resulting in twenty-minute delays'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 45, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 35, response_time_seconds: 30, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 20, response_time_seconds: 24, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 35,
    response_time_seconds: 30,
    difficulty_level: 'HARD',
    cefr_level: 'B2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Workplace Ergonomics and Physical Wellbeing Guide',
    title_vi: 'Hướng dẫn công thái học và chăm sóc sức khỏe tại nơi làm việc',
    description: 'Read the occupational health guide with clear instructional clarity and natural rhythmic chunking.',
    description_vi: 'Đọc tài liệu y tế lao động với cách ngắt cụm nghĩa chuẩn xác và nhấn mạnh các động từ chỉ dẫn.',
    domain: 'SPEAKING',
    exercise_type: 'READ_ALOUD',
    context_code: 'OFFICE_DESK',
    context_path: ['Workplace', 'Office', 'Wellness Corner'],
    source_text:
      'Maintaining proper ergonomic alignment while seated prevents chronic back discomfort and enhances concentration. Ensure your computer monitor sits at eye level, keep your wrists straight during typing, and make a habit of standing up to stretch every forty-five minutes.',
    source_text_vi:
      'Duy trì tư thế công thái học chuẩn khi ngồi giúp ngăn ngừa đau lưng mãn tính và nâng cao khả năng tập trung. Hãy đảm bảo màn hình máy tính ngang tầm mắt, giữ cổ tay thẳng khi gõ phím và tạo thói quen đứng dậy vươn vai sau mỗi 45 phút.',
    target_phonetics_knowledge_ids: ['/ɜː/', '/aɪ/', '/ŋ/', '/tʃ/'],
    target_grammar_codes: ['GERUND_INFINITIVE_BASIC', 'MODALS_ADVICE_OBLIGATION'],
    expected_keywords: ['ergonomic', 'alignment', 'discomfort', 'concentration', 'monitor'],
    expected_structure: ['Gerund subjects: Maintaining proper alignment prevents', 'Imperatives: Ensure, keep, make a habit of'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 45, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 35, response_time_seconds: 28, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 20, response_time_seconds: 23, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { pronunciation: 40, fluency: 30, coherence: 15, vocabulary: 10, grammar: 5 },
    max_score: 10,
    preparation_time_seconds: 35,
    response_time_seconds: 28,
    difficulty_level: 'HARD',
    cefr_level: 'B2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },

  // =========================================================================
  // 7. 10 BÀI ANSWER_QUESTION BỔ SUNG (SPONTANEOUS SPEAKING)
  // =========================================================================
  {
    title: 'Survey on Morning Routines and Daily Habits',
    title_vi: 'Khảo sát thói quen buổi sáng và sinh hoạt hằng ngày',
    description: 'Answer questions about what time you wake up and your regular morning activities.',
    description_vi: 'Trả lời câu hỏi về thời gian thức dậy và các hoạt động thường làm vào buổi sáng.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'LIVING_ROOM',
    context_path: ['Daily Life', 'Home', 'Living Room'],
    prompt_text_en:
      'What time do you usually wake up on weekdays, and what is the very first thing you do to prepare for your day?',
    prompt_text_vi:
      'Bạn thường thức dậy lúc mấy giờ vào các ngày trong tuần, và điều đầu tiên bạn làm để chuẩn bị cho một ngày mới là gì?',
    target_phonetics_knowledge_ids: ['/w/', '/k/', '/s/', '/z/'],
    target_grammar_codes: ['TENSES_PRESENT_SIMPLE', 'CONNECTORS_PHRASAL'],
    expected_keywords: ['wake up', 'breakfast', 'exercise', 'routine', 'prepare', 'coffee'],
    expected_structure: ['I usually wake up at...', 'First, I... then I...', 'It helps me feel energized because...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 25, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 15, response_time_seconds: 30, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 10, response_time_seconds: 25, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 15,
    response_time_seconds: 30,
    difficulty_level: 'EASY',
    cefr_level: 'A2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Food Preferences: Home Cooking vs Dining Out',
    title_vi: 'Sở thích ăn uống: Nấu ăn tại nhà hay đi ăn ngoài',
    description: 'Answer questions explaining whether you prefer eating home-cooked meals or dining at restaurants.',
    description_vi: 'Trả lời câu hỏi chia sẻ bạn thích ăn đồ tự nấu tại nhà hay đi ăn nhà hàng và nêu lý do ngắn gọn.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'DINING_AREA',
    context_path: ['Food & Dining', 'Kitchen', 'Dining Room'],
    prompt_text_en:
      'Do you prefer eating home-cooked food or dining at restaurants? Explain why you prefer one over the other.',
    prompt_text_vi:
      'Bạn thích ăn cơm nhà hay đi ăn ở ngoài nhà hàng hơn? Hãy giải thích lý do vì sao bạn thích lựa chọn đó.',
    target_phonetics_knowledge_ids: ['/f/', '/v/', '/p/', '/b/'],
    target_grammar_codes: ['COMPARATIVES_SUPERLATIVES', 'GERUND_INFINITIVE_BASIC'],
    expected_keywords: ['home-cooked', 'restaurant', 'healthy', 'convenient', 'save money', 'delicious'],
    expected_structure: ['Personally, I prefer... because...', 'On one hand...', 'Cooking at home allows me to...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 25, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 15, response_time_seconds: 30, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 10, response_time_seconds: 25, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 15,
    response_time_seconds: 30,
    difficulty_level: 'EASY',
    cefr_level: 'A2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Weekend Recreation and Leisure Activities',
    title_vi: 'Hoạt động giải trí và thư giãn cuối tuần',
    description: 'Describe what leisure activities you enjoy doing most when you have free time on weekends.',
    description_vi: 'Miêu tả hoạt động giải trí bạn thích làm nhất khi có thời gian rảnh vào dịp cuối tuần.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'CITY_PARK',
    context_path: ['Entertainment & Leisure', 'Park', 'Recreation Area'],
    prompt_text_en:
      'How do you usually spend your weekends, and who do you enjoy spending your free time with?',
    prompt_text_vi:
      'Bạn thường dành thời gian cuối tuần như thế nào, và bạn thích ở bên cạnh ai trong những ngày nghỉ đó?',
    target_phonetics_knowledge_ids: ['/l/', '/r/', '/dʒ/', '/s/'],
    target_grammar_codes: ['TENSES_PRESENT_SIMPLE', 'GERUND_INFINITIVE_BASIC'],
    expected_keywords: ['relax', 'family', 'friends', 'hang out', 'outdoor', 'movies'],
    expected_structure: ['On weekends, I usually...', 'I really enjoy spending time with...', 'It helps me recharge after...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 25, response_time_seconds: 35, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 15, response_time_seconds: 30, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 10, response_time_seconds: 25, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 15,
    response_time_seconds: 30,
    difficulty_level: 'EASY',
    cefr_level: 'A2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Reading Habits: Physical Books vs Digital E-books',
    title_vi: 'Thói quen đọc sách: Sách in truyền thống hay Sách điện tử',
    description: 'Answer questions comparing physical printed books and electronic readers.',
    description_vi: 'Trả lời câu hỏi so sánh giữa sách in giấy truyền thống và thiết bị đọc sách điện tử.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'LIBRARY',
    context_path: ['Education & Learning', 'Bookstore', 'Reading Section'],
    prompt_text_en:
      'Do you prefer reading physical printed books or digital e-books on a screen? Give two specific reasons for your choice.',
    prompt_text_vi:
      'Bạn thích đọc sách giấy in truyền thống hay sách điện tử trên màn hình hơn? Hãy đưa ra hai lý do cụ thể.',
    target_phonetics_knowledge_ids: ['/θ/', '/ð/', '/b/', '/p/'],
    target_grammar_codes: ['COMPARATIVES_SUPERLATIVES', 'CONNECTORS_PHRASAL'],
    expected_keywords: ['physical', 'printed', 'e-book', 'convenient', 'eye strain', 'portability'],
    expected_structure: ['To begin with...', 'Secondly, another advantage is...', 'For these reasons, I find...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 20, response_time_seconds: 40, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 15, response_time_seconds: 35, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 10, response_time_seconds: 30, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 15,
    response_time_seconds: 35,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Workplace Skills: Managing Tight Deadlines and Stress',
    title_vi: 'Kỹ năng công sở: Quản lý hạn chót gấp và áp lực công việc',
    description: 'Answer questions detailing your personal strategies for staying organized when facing tight deadlines.',
    description_vi: 'Trả lời câu hỏi về các phương pháp cá nhân giúp bạn duy trì sự tập trung khi đối mặt với hạn chót gấp.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'OFFICE_DESK',
    context_path: ['Workplace', 'Office', 'Workstation'],
    prompt_text_en:
      'How do you organize your work when you have multiple urgent deadlines at the same time? What steps do you take to stay focused?',
    prompt_text_vi:
      'Bạn sắp xếp công việc như thế nào khi gặp nhiều hạn chót gấp cùng một lúc? Bạn thực hiện các bước nào để giữ vững sự tập trung?',
    target_phonetics_knowledge_ids: ['/str/', '/dʒ/', '/s/', '/z/'],
    target_grammar_codes: ['GERUND_INFINITIVE_BASIC', 'MODALS_ADVICE_OBLIGATION'],
    expected_keywords: ['prioritize', 'to-do list', 'urgent', 'time management', 'break down', 'distractions'],
    expected_structure: ['Whenever I face multiple tasks...', 'First, I prioritize by...', 'Furthermore, taking short breaks helps me...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 20, response_time_seconds: 40, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 15, response_time_seconds: 35, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 10, response_time_seconds: 30, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 15,
    response_time_seconds: 35,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Digital Wellbeing: Managing Smartphone Screen Time',
    title_vi: 'Sức khỏe kỹ thuật số: Kiểm soát thời gian dùng điện thoại thông minh',
    description: 'Discuss how you monitor and limit your daily mobile phone usage to maintain productivity.',
    description_vi: 'Chia sẻ cách bạn theo dõi và hạn chế thời gian sử dụng điện thoại mỗi ngày để đảm bảo năng suất.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'LIVING_ROOM',
    context_path: ['Technology', 'Mobile Device', 'Home'],
    prompt_text_en:
      'Do you feel people spend too much time on their smartphones nowadays? What practical steps can someone take to reduce unnecessary screen time?',
    prompt_text_vi:
      'Bạn có cảm thấy ngày nay mọi người dành quá nhiều thời gian cho điện thoại thông minh không? Một người có thể làm gì để giảm bớt thời gian nhìn màn hình?',
    target_phonetics_knowledge_ids: ['/ʃ/', '/s/', '/tʃ/', '/θ/'],
    target_grammar_codes: ['MODALS_ADVICE_OBLIGATION', 'GERUND_INFINITIVE_BASIC'],
    expected_keywords: ['screen time', 'social media', 'notifications', 'distraction', 'habits', 'productivity'],
    expected_structure: ['In my opinion, it is clear that...', 'One effective solution is to...', 'In addition, we can turn off...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 20, response_time_seconds: 40, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 15, response_time_seconds: 35, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 10, response_time_seconds: 30, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 15,
    response_time_seconds: 35,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Urban Mobility: Public Transit Experience and Improvement',
    title_vi: 'Giao thông đô thị: Trải nghiệm và giải pháp xe công cộng',
    description: 'Answer questions about your experience using buses or trains and how city transit could be improved.',
    description_vi: 'Trả lời câu hỏi về trải nghiệm đi xe buýt, tàu điện và đề xuất cải thiện hệ thống giao thông thành phố.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'BUS_STOP',
    context_path: ['Transportation', 'Public Transit', 'Bus Stop'],
    prompt_text_en:
      'How often do you take public transportation like buses or metros, and what is one improvement you would like to see in your city transit system?',
    prompt_text_vi:
      'Bạn có thường sử dụng phương tiện công cộng như xe buýt hay tàu điện không, và một cải tiến bạn muốn thấy ở hệ thống này là gì?',
    target_phonetics_knowledge_ids: ['/tr/', '/pr/', '/ʃ/', '/tʃ/'],
    target_grammar_codes: ['CONDITIONALS_SECOND', 'COMPARATIVES_SUPERLATIVES'],
    expected_keywords: ['public transit', 'metro', 'punctual', 'traffic congestion', 'affordable', 'infrastructure'],
    expected_structure: ['I regularly take... because...', 'However, one major issue is...', 'If the city invested more in...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 20, response_time_seconds: 40, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 15, response_time_seconds: 35, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 10, response_time_seconds: 30, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 15,
    response_time_seconds: 35,
    difficulty_level: 'MEDIUM',
    cefr_level: 'B1',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Job Interview Question: Overcoming a Team Conflict',
    title_vi: 'Câu hỏi phỏng vấn tuyển dụng: Vượt qua bất đồng trong nhóm',
    description: 'Demonstrate professional problem-solving and communication by answering a behavioral interview question.',
    description_vi: 'Thể hiện kỹ năng giải quyết mâu thuẫn và giao tiếp công sở khi trả lời câu hỏi phỏng vấn hành vi.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'CONFERENCE_ROOM',
    context_path: ['Career & Jobs', 'Job Interview', 'Interview Room'],
    prompt_text_en:
      'Describe a time when you had a disagreement with a colleague or team member during a project. How did you resolve the situation and achieve a successful outcome?',
    prompt_text_vi:
      'Hãy kể về một lần bạn có bất đồng ý kiến với đồng nghiệp hoặc thành viên trong nhóm. Bạn đã giải quyết tình huống đó như thế nào để đạt kết quả tốt?',
    target_phonetics_knowledge_ids: ['/θ/', '/ð/', '/dʒ/', '/z/'],
    target_grammar_codes: ['TENSES_PAST_SIMPLE', 'TENSES_PAST_PERFECT'],
    expected_keywords: ['disagreement', 'compromise', 'collaboration', 'active listening', 'resolved', 'outcome'],
    expected_structure: ['STAR format (Situation - Task - Action - Result)', 'We had differing opinions on...', 'By actively listening and proposing...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 30, response_time_seconds: 50, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 20, response_time_seconds: 45, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 15, response_time_seconds: 40, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 20,
    response_time_seconds: 45,
    difficulty_level: 'HARD',
    cefr_level: 'B2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Modern Workplace: Strategies for Healthy Work-Life Balance',
    title_vi: 'Nơi làm việc hiện đại: Chiến lược cân bằng công việc và cuộc sống',
    description: 'Answer questions analyzing how digital connectivity affects personal boundaries and how to prevent burnout.',
    description_vi: 'Trả lời câu hỏi phân tích ảnh hưởng của thiết bị số tới ranh giới cá nhân và cách phòng ngừa kiệt sức.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'OFFICE',
    context_path: ['Workplace', 'Career Growth', 'Office Lounge'],
    prompt_text_en:
      'With constant emails and smartphone connectivity, many workers struggle to disconnect from work. What boundaries should professionals establish to safeguard their mental wellbeing and prevent burnout?',
    prompt_text_vi:
      'Với email và thông báo điện thoại liên tục, nhiều người gặp khó khăn khi ngắt kết nối với công việc. Người đi làm nên thiết lập những ranh giới nào để bảo vệ sức khỏe tinh thần và tránh kiệt sức?',
    target_phonetics_knowledge_ids: ['/b/', '/p/', '/st/', '/str/'],
    target_grammar_codes: ['GERUND_INFINITIVE_BASIC', 'MODAL_VERBS_DEDUCTION'],
    expected_keywords: ['boundaries', 'disconnect', 'burnout', 'wellbeing', 'workaholic', 'sustainable'],
    expected_structure: ['In this hyper-connected era...', 'First and foremost, setting clear boundaries like...', 'Furthermore, taking dedicated time for...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 30, response_time_seconds: 50, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 20, response_time_seconds: 45, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 15, response_time_seconds: 40, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 20,
    response_time_seconds: 45,
    difficulty_level: 'HARD',
    cefr_level: 'B2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
  {
    title: 'Environmental Responsibility: Small Daily Habits with Big Impact',
    title_vi: 'Trách nhiệm môi trường: Những thói quen nhỏ tạo nên tác động lớn',
    description: 'Explain realistic daily actions individuals can take to reduce waste and conserve local resources.',
    description_vi: 'Trình bày các hành động thực tế hằng ngày mà mỗi cá nhân có thể làm để giảm rác thải và tiết kiệm tài nguyên.',
    domain: 'SPEAKING',
    exercise_type: 'ANSWER_QUESTION',
    context_code: 'CITY_STREET',
    context_path: ['Society & Environment', 'Community Center', 'Eco Park'],
    prompt_text_en:
      'While large corporations play a major role in climate change, individual actions also matter. What are two practical changes people can make in their daily routines to protect the environment?',
    prompt_text_vi:
      'Mặc dù các tập đoàn lớn đóng vai trò chủ chốt trong biến đổi khí hậu, hành động của cá nhân cũng rất quan trọng. Hai thay đổi thiết thực nào mà mọi người có thể làm trong đời sống hằng ngày để bảo vệ môi trường?',
    target_phonetics_knowledge_ids: ['/v/', '/f/', '/θ/', '/ð/'],
    target_grammar_codes: ['CONDITIONALS_ZERO_FIRST', 'GERUND_INFINITIVE_BASIC'],
    expected_keywords: ['sustainable', 'single-use plastic', 'energy conservation', 'carbon footprint', 'recycle', 'lifestyle'],
    expected_structure: ['From an individual standpoint...', 'Firstly, by minimizing single-use plastic...', 'Equally important is conserving energy by...'],
    tiered_time_limits: {
      easy: { preparation_time_seconds: 30, response_time_seconds: 50, show_hints: true, max_record_attempts: 3 },
      medium: { preparation_time_seconds: 20, response_time_seconds: 45, show_hints: true, max_record_attempts: 2 },
      hard: { preparation_time_seconds: 15, response_time_seconds: 40, show_hints: false, max_record_attempts: 1 },
    },
    rubric: { fluency: 25, vocabulary: 25, grammar: 20, pronunciation: 20, coherence: 10 },
    max_score: 10,
    preparation_time_seconds: 20,
    response_time_seconds: 45,
    difficulty_level: 'HARD',
    cefr_level: 'B2',
    estimated_minutes: 3,
    status: 'PUBLISHED',
  },
];

export async function seedSpeakingExercises(mongoUri: string, logger: { log: (msg: string) => void } = console) {
  logger.log('🚀 [SpeakingSeed] Connecting to MongoDB Practice database...');
  const conn = await mongoose.createConnection(mongoUri).asPromise();

  const exercisesCollection = conn.collection('speaking_exercises');
  const contextsCollection = conn.collection('practice_contexts');
  const grammarCollection = conn.collection('grammar_knowledge');

  logger.log(`🔄 [SpeakingSeed] Seeding ${SPEAKING_EXERCISES_SEED.length} high-quality speaking exercises...`);

  let createdCount = 0;
  let updatedCount = 0;

  for (const item of SPEAKING_EXERCISES_SEED) {
    try {
      // Find matching context if code exists
      let contextId: any = null;
      if (item.context_code) {
        const foundCtx = await contextsCollection.findOne({ code: item.context_code });
        if (foundCtx) {
          contextId = foundCtx._id.toString();
        }
      }

      // Find matching grammar knowledge if codes exist
      let grammarKnowledgeIds: string[] = [];
      if (item.target_grammar_codes && item.target_grammar_codes.length > 0) {
        const foundGrammars = await grammarCollection
          .find({ code: { $in: item.target_grammar_codes } })
          .toArray();
        grammarKnowledgeIds = foundGrammars.map((g: any) => g._id.toString());
      }

      const existing = await exercisesCollection.findOne({ title: item.title, domain: 'SPEAKING' });

      const payload = {
        title: item.title,
        title_vi: item.title_vi,
        description: item.description,
        description_vi: item.description_vi,
        domain: item.domain,
        exercise_type: item.exercise_type,
        context_id: contextId,
        context_path: item.context_path,
        prompt_text_en: item.prompt_text_en,
        prompt_text_vi: item.prompt_text_vi,
        prompt_media_id: item.prompt_media_id,
        reference_media_id: item.reference_media_id,
        source_text: item.source_text,
        source_text_vi: item.source_text_vi,
        dialogue_scenario: item.dialogue_scenario || null,
        tiered_time_limits: item.tiered_time_limits || null,
        target_lexical_item_ids: [],
        target_phonetics_knowledge_ids: item.target_phonetics_knowledge_ids || [],
        target_grammar_knowledge_ids: grammarKnowledgeIds,
        expected_keywords: item.expected_keywords || [],
        expected_structure: item.expected_structure || [],
        rubric: item.rubric,
        max_score: item.max_score,
        preparation_time_seconds: item.preparation_time_seconds,
        response_time_seconds: item.response_time_seconds,
        difficulty_level: item.difficulty_level,
        cefr_level: item.cefr_level,
        estimated_minutes: item.estimated_minutes,
        status: item.status,
        isDeleted: false,
      };

      if (existing) {
        await exercisesCollection.updateOne(
          { _id: existing._id },
          {
            $set: {
              ...payload,
              updated_at: new Date(),
            },
          },
        );
        updatedCount++;
        logger.log(`  [SpeakingSeed] ✏️  Updated: "${item.title}" (${item.exercise_type} - ${item.cefr_level})`);
      } else {
        await exercisesCollection.insertOne({
          ...payload,
          total_attempts: 0,
          avg_score: 0,
          created_at: new Date(),
          updated_at: new Date(),
        });
        createdCount++;
        logger.log(`  [SpeakingSeed] ➕ Created: "${item.title}" (${item.exercise_type} - ${item.cefr_level})`);
      }
    } catch (err) {
      logger.log(`  [SpeakingSeed] ❌ Failed to seed "${item.title}": ${err}`);
    }
  }

  await conn.close();
  logger.log(`✅ [SpeakingSeed] Done! Created: ${createdCount}, Updated: ${updatedCount}`);
}

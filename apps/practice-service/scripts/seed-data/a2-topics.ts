import { SeedTopic } from './types';

export const A2_TOPICS: SeedTopic[] = [
  // 1. PAST SIMPLE
  {
    code: 'TENSES_PAST_SIMPLE',
    name_en: 'Past Simple Tense',
    name_vi: 'Thì Quá khứ đơn',
    category: 'TENSES',
    cefr_level: 'A2',
    structure_pattern: 'S + V2/ed + O | S + did not + V_inf | Did + S + V_inf...?',
    description_vi: 'Diễn tả hành động đã hoàn tất tại một thời điểm xác định trong quá khứ.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'Yesterday, the marketing director _____ the revised quarterly budget.',
        question_text_vi: 'Hôm qua, giám đốc tiếp thị đã phê duyệt ngân sách quý đã sửa đổi.',
        target_vocabularies: [
          { word: 'approve', meaning_order: 1, meaning_vi: 'phê duyệt', pos: 'verb', ipa: '/əˈpruːv/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'approve', is_correct: false },
            { key: 'B', text: 'approved', is_correct: true },
            { key: 'C', text: 'approves', is_correct: false },
            { key: 'D', text: 'is approving', is_correct: false },
          ],
          explanation_vi: 'Có trạng từ thời gian "Yesterday" nên động từ chia ở quá khứ đơn có quy tắc thêm -ed: "approved".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'We _____ (go) to Da Nang for our team building trip last month.',
        question_text_vi: 'Chúng tôi đã đi Đà Nẵng trong chuyến đi dã ngoại công ty tháng trước.',
        question_data: {
          correct_answer: 'went',
          alternative_answers: ['went'],
          explanation_vi: 'Động từ bất quy tắc của "go" ở quá khứ đơn (last month) là "went".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'WORD_ORDER',
        question_text_en: 'attend / She / not / did / the client meeting / yesterday',
        question_text_vi: 'Sắp xếp các từ thành câu phủ định thì quá khứ đơn.',
        question_data: {
          ordering_items: ['She', 'did not attend', 'the client meeting', 'yesterday'],
          correct_answer: 'She did not attend the client meeting yesterday',
          explanation_vi: 'Cấu trúc phủ định quá khứ đơn: S + did not + V_inf + O + Time.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'Where _____ you spend your summer vacation two years ago?',
        question_text_vi: 'Bạn đã trải qua kỳ nghỉ hè ở đâu hai năm trước?',
        question_data: {
          options: [
            { key: 'A', text: 'do', is_correct: false },
            { key: 'B', text: 'did', is_correct: true },
            { key: 'C', text: 'were', is_correct: false },
            { key: 'D', text: 'have', is_correct: false },
          ],
          explanation_vi: 'Câu hỏi ở quá khứ đơn có động từ thường "spend" dùng trợ động từ "did".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'They _____ (buy) a new house in the suburbs in 2021.',
        question_text_vi: 'Họ đã mua một ngôi nhà mới ở ngoại ô vào năm 2021.',
        question_data: {
          correct_answer: 'bought',
          alternative_answers: ['bought'],
          explanation_vi: 'Dạng quá khứ bất quy tắc của động từ "buy" là "bought".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'WORD_ORDER',
        question_text_en: 'signed / Both companies / the agreement / last Friday',
        question_text_vi: 'Sắp xếp thành câu khẳng định hoàn chỉnh.',
        question_data: {
          ordering_items: ['Both companies', 'signed', 'the agreement', 'last Friday'],
          correct_answer: 'Both companies signed the agreement last Friday',
          explanation_vi: 'Both companies (S) + signed (V-ed) + the agreement (O) + last Friday (Time).',
        }
      },
    ]
  },

  // 2. FUTURE FORMS: WILL VS BE GOING TO
  {
    code: 'FUTURE_WILL_GOING_TO',
    name_en: 'Future Forms: Will vs Be Going To',
    name_vi: 'Thì Tương lai: Will vs Be Going To',
    category: 'TENSES',
    cefr_level: 'A2',
    structure_pattern: 'Will + V_inf (quyết định tức thì) | Be going to + V_inf (kế hoạch/dự định)',
    description_vi: 'Phân biệt ý định quyết định ngay lúc nói (will) và kế hoạch đã chuẩn bị từ trước (be going to).',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'Look at those dark clouds! It _____ rain very soon.',
        question_text_vi: 'Nhìn những đám mây đen kìa! Trời sắp mưa rất sớm đấy.',
        question_data: {
          options: [
            { key: 'A', text: 'will', is_correct: false },
            { key: 'B', text: 'is going to', is_correct: true },
            { key: 'C', text: 'rains', is_correct: false },
            { key: 'D', text: 'is raining', is_correct: false },
          ],
          explanation_vi: 'Dự đoán tương lai có bằng chứng rõ ràng ở hiện tại ("dark clouds") dùng "is going to".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'The phone is ringing. - OK, I _____ (answer) it.',
        question_text_vi: 'Điện thoại đang reo kìa. - Được rồi, tôi sẽ nghe máy.',
        question_data: {
          correct_answer: 'will answer',
          alternative_answers: ['will answer', "'ll answer"],
          explanation_vi: 'Quyết định bộc phát ngay tại thời điểm nói dùng "will + V_inf": "will answer".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'start / next month / a new project / We / are going to',
        question_text_vi: 'Sắp xếp thành câu đúng kế hoạch tương lai.',
        question_data: {
          ordering_items: ['We', 'are going to start', 'a new project', 'next month'],
          correct_answer: 'We are going to start a new project next month',
          explanation_vi: 'Diễn tả kế hoạch đã định sẵn: S + are going to + V_inf + O + Time.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'I promise I _____ tell anyone your secret.',
        question_text_vi: 'Tôi hứa tôi sẽ không nói cho ai biết bí mật của bạn đâu.',
        question_data: {
          options: [
            { key: 'A', text: "won't", is_correct: true },
            { key: 'B', text: "am not going to", is_correct: false },
            { key: 'C', text: "don't", is_correct: false },
            { key: 'D', text: "not", is_correct: false },
          ],
          explanation_vi: 'Lời hứa hẹn (promise) luôn đi với "will/won\'t": "I promise I won\'t tell".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'She _____ (fly) to Tokyo next week; she already bought her tickets.',
        question_text_vi: 'Cô ấy sẽ bay đến Tokyo tuần tới; cô ấy đã mua vé rồi.',
        question_data: {
          correct_answer: 'is going to fly',
          alternative_answers: ['is going to fly', 'is flying'],
          explanation_vi: 'Kế hoạch đã có sự chuẩn bị và bằng chứng (bought tickets) dùng "is going to fly".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'help / with those heavy bags / I / will / you',
        question_text_vi: 'Sắp xếp câu đề nghị giúp đỡ tức thì.',
        question_data: {
          ordering_items: ['I will help you', 'with those heavy bags'],
          correct_answer: 'I will help you with those heavy bags',
          explanation_vi: 'Lời đề nghị giúp đỡ ngay lập tức: I will help you with those heavy bags.',
        }
      },
    ]
  },

  // 3. COMPARATIVES AND SUPERLATIVES
  {
    code: 'COMPARATIVES_SUPERLATIVES',
    name_en: 'Comparatives and Superlatives',
    name_vi: 'So sánh hơn và So sánh nhất',
    category: 'COMPARISON',
    cefr_level: 'A2',
    structure_pattern: 'Adj-er / more + Adj + than | the + Adj-est / most + Adj',
    description_vi: 'Cách so sánh hai hay nhiều đối tượng bằng tính từ ngắn và tính từ dài.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'COMPARISON',
        question_text_en: 'Traveling by high-speed train is much _____ than driving a car.',
        question_text_vi: 'Đi bằng tàu cao tốc nhanh hơn nhiều so với lái xe hơi.',
        question_data: {
          options: [
            { key: 'A', text: 'fast', is_correct: false },
            { key: 'B', text: 'faster', is_correct: true },
            { key: 'C', text: 'fastest', is_correct: false },
            { key: 'D', text: 'more fast', is_correct: false },
          ],
          explanation_vi: 'So sánh hơn của tính từ ngắn "fast" có từ "than" là "faster".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'COMPARISON',
        question_text_en: 'This smartphone is the _____ (expensive) model in the store.',
        question_text_vi: 'Chiếc điện thoại này là mẫu đắt đỏ nhất trong cửa hàng.',
        target_vocabularies: [
          { word: 'expensive', meaning_order: 1, meaning_vi: 'đắt tiền', pos: 'adj', ipa: '/ɪkˈspen.sɪv/' }
        ],
        question_data: {
          correct_answer: 'most expensive',
          alternative_answers: ['most expensive'],
          explanation_vi: 'So sánh nhất của tính từ dài có "the" là "the most expensive".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'COMPARISON',
        question_text_en: 'more difficult / is / Learning Japanese / than / English',
        question_text_vi: 'Sắp xếp thành câu so sánh hơn đúng ngữ pháp.',
        question_data: {
          ordering_items: ['Learning Japanese', 'is more difficult', 'than English'],
          correct_answer: 'Learning Japanese is more difficult than English',
          explanation_vi: 'S1 + is + more + Adj dài + than + S2.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'COMPARISON',
        question_text_en: 'His presentation was _____ than I originally expected.',
        question_text_vi: 'Bài thuyết trình của anh ấy tốt hơn tôi mong đợi ban đầu.',
        question_data: {
          options: [
            { key: 'A', text: 'gooder', is_correct: false },
            { key: 'B', text: 'better', is_correct: true },
            { key: 'C', text: 'best', is_correct: false },
            { key: 'D', text: 'more good', is_correct: false },
          ],
          explanation_vi: 'Dạng so sánh hơn bất quy tắc của tính từ "good" là "better".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'COMPARISON',
        question_text_en: 'Mount Everest is the _____ (high) mountain in the world.',
        question_text_vi: 'Đỉnh Everest là ngọn núi cao nhất thế giới.',
        question_data: {
          correct_answer: 'highest',
          alternative_answers: ['highest'],
          explanation_vi: 'So sánh nhất của tính từ ngắn "high" là "highest".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'COMPARISON',
        question_text_en: 'as experienced / as / is not / She / her colleague',
        question_text_vi: 'Sắp xếp câu so sánh ngang bằng phủ định.',
        question_data: {
          ordering_items: ['She', 'is not as experienced', 'as her colleague'],
          correct_answer: 'She is not as experienced as her colleague',
          explanation_vi: 'So sánh bằng phủ định: S + be not + as + Adj + as + O.',
        }
      },
    ]
  },

  // 4. DEPENDENT PREPOSITIONS ADJ
  {
    code: 'DEPENDENT_PREPOSITIONS_ADJ',
    name_en: 'Adjective + Preposition Phrases',
    name_vi: 'Cụm Tính từ đi kèm Giới từ',
    category: 'PREPOSITIONS',
    cefr_level: 'A2',
    structure_pattern: 'Subject + Be + Adjective + Preposition + Noun / V-ing',
    description_vi: 'Các cụm từ cố định gồm tính từ và giới từ đi kèm như interested in, good at, famous for.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Are you interested _____ learning automated software testing?',
        question_text_vi: 'Bạn có hứng thú với việc học kiểm thử phần mềm tự động không?',
        target_vocabularies: [
          { word: 'interested in', meaning_order: 1, meaning_vi: 'hứng thú, quan tâm đến', pos: 'phrase', ipa: '/ˈɪn.trə.stɪd ɪn/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'on', is_correct: false },
            { key: 'B', text: 'in', is_correct: true },
            { key: 'C', text: 'at', is_correct: false },
            { key: 'D', text: 'for', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "be interested in + V-ing/Noun" (thích thú điều gì).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'She is very good _____ managing financial investments.',
        question_text_vi: 'Cô ấy rất giỏi trong việc quản lý các khoản đầu tư tài chính.',
        target_vocabularies: [
          { word: 'good at', meaning_order: 1, meaning_vi: 'giỏi về việc gì', pos: 'phrase', ipa: '/ɡʊd æt/' }
        ],
        question_data: {
          correct_answer: 'at',
          alternative_answers: ['at'],
          explanation_vi: 'Cụm cố định: "be good at + N/V-ing" (giỏi về cái gì).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Vietnam is famous _____ its breathtaking scenery and friendly people.',
        question_text_vi: 'Việt Nam nổi tiếng vì cảnh quan ngoạn mục và con người thân thiện.',
        target_vocabularies: [
          { word: 'famous for', meaning_order: 1, meaning_vi: 'nổi tiếng vì điều gì', pos: 'phrase', ipa: '/ˈfeɪ.məs fɔːr/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'with', is_correct: false },
            { key: 'B', text: 'for', is_correct: true },
            { key: 'C', text: 'about', is_correct: false },
            { key: 'D', text: 'in', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "be famous for something" (nổi tiếng vì điều gì).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'worried / about / the deadline / is / The team leader',
        question_text_vi: 'Sắp xếp các từ thành câu đúng.',
        question_data: {
          ordering_items: ['The team leader', 'is', 'worried about', 'the deadline'],
          correct_answer: 'The team leader is worried about the deadline',
          explanation_vi: 'Cấu trúc: S + be + worried about + Noun phrase.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'He is responsible _____ handling customer complaints.',
        question_text_vi: 'Anh ấy chịu trách nhiệm xử lý các khiếu nại của khách hàng.',
        target_vocabularies: [
          { word: 'responsible for', meaning_order: 1, meaning_vi: 'chịu trách nhiệm về', pos: 'phrase', ipa: '/rɪˈspɒn.sə.bəl fɔːr/' }
        ],
        question_data: {
          correct_answer: 'for',
          alternative_answers: ['for'],
          explanation_vi: '"be responsible for + V-ing/N" (chịu trách nhiệm cho việc gì).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'proud of / his daughter / He / achievements / is',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['He', 'is', 'proud of', 'his daughter achievements'],
          correct_answer: 'He is proud of his daughter achievements',
          explanation_vi: '"be proud of" (tự hào về ai/điều gì).',
        }
      },
    ]
  },

  // 5. MODALS OF ADVICE AND OBLIGATION
  {
    code: 'MODALS_ADVICE_OBLIGATION',
    name_en: 'Modal Verbs: Should, Must, Have to',
    name_vi: 'Động từ khiếm khuyết: Lời khuyên & Bắt buộc',
    category: 'MODAL_VERBS',
    cefr_level: 'A2',
    structure_pattern: 'Should + V_inf (khuyên) | Must / Have to + V_inf (bắt buộc)',
    description_vi: 'Phân biệt lời khuyên (should), quy định luật pháp (must/have to) và sự cấm đoán (must not).',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MODAL_VERBS',
        question_text_en: 'You look very exhausted. You _____ see a doctor as soon as possible.',
        question_text_vi: 'Bạn trông rất kiệt sức. Bạn nên đi khám bác sĩ càng sớm càng tốt.',
        question_data: {
          options: [
            { key: 'A', text: 'should', is_correct: true },
            { key: 'B', text: 'must not', is_correct: false },
            { key: 'C', text: 'have', is_correct: false },
            { key: 'D', text: 'ought', is_correct: false },
          ],
          explanation_vi: 'Đưa ra lời khuyên hữu ích cho sức khỏe, ta dùng "should + V_inf".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'MODAL_VERBS',
        question_text_en: 'All drivers _____ (must) obey traffic lights according to the law.',
        question_text_vi: 'Tất cả tài xế phải tuân theo đèn giao thông theo quy định của pháp luật.',
        question_data: {
          correct_answer: 'must',
          alternative_answers: ['must', 'have to'],
          explanation_vi: 'Quy định pháp luật mang tính bắt buộc tuyệt đối dùng "must".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MODAL_VERBS',
        question_text_en: 'You _____ smoke inside the hospital building; it is strictly prohibited.',
        question_text_vi: 'Bạn không được hút thuốc trong tòa nhà bệnh viện; điều đó bị nghiêm cấm.',
        question_data: {
          options: [
            { key: 'A', text: "don't have to", is_correct: false },
            { key: 'B', text: "mustn't", is_correct: true },
            { key: 'C', text: "should", is_correct: false },
            { key: 'D', text: "needn't", is_correct: false },
          ],
          explanation_vi: 'Cấm đoán tuyệt đối (prohibited) dùng "must not / mustn\'t".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'MODAL_VERBS',
        question_text_en: 'wear / safety helmets / must / Construction workers',
        question_text_vi: 'Sắp xếp thành câu quy định an toàn.',
        question_data: {
          ordering_items: ['Construction workers', 'must wear', 'safety helmets'],
          correct_answer: 'Construction workers must wear safety helmets',
          explanation_vi: 'S + must + V_inf + O: Construction workers must wear safety helmets.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'MODAL_VERBS',
        question_text_en: 'Tomorrow is Sunday, so I _____ (not have to) wake up early.',
        question_text_vi: 'Ngày mai là Chủ nhật, nên tôi không cần phải thức dậy sớm.',
        question_data: {
          correct_answer: "don't have to",
          alternative_answers: ["don't have to", 'do not have to'],
          explanation_vi: 'Không bắt buộc / không cần thiết làm gì dùng "don\'t have to".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'MODAL_VERBS',
        question_text_en: 'a coat / You / take / should / because it is chilly',
        question_text_vi: 'Sắp xếp câu đưa ra lời khuyên.',
        question_data: {
          ordering_items: ['You should take a coat', 'because it is chilly'],
          correct_answer: 'You should take a coat because it is chilly',
          explanation_vi: 'You should take a coat because it is chilly.',
        }
      },
    ]
  },

  // 6. CONDITIONALS ZERO AND FIRST
  {
    code: 'CONDITIONALS_ZERO_FIRST',
    name_en: 'Conditionals Type 0 & 1',
    name_vi: 'Câu điều kiện loại 0 & 1',
    category: 'CONDITIONALS',
    cefr_level: 'A2',
    structure_pattern: 'Type 0: If + Present Simple, Present Simple | Type 1: If + Present Simple, will + V_inf',
    description_vi: 'Loại 0 diễn tả sự thật hiển nhiên. Loại 1 diễn tả sự việc có khả năng xảy ra ở tương lai.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'If it _____ heavily tomorrow, the football match will be cancelled.',
        question_text_vi: 'Nếu ngày mai trời mưa to, trận đấu bóng đá sẽ bị hủy bỏ.',
        question_data: {
          options: [
            { key: 'A', text: 'rains', is_correct: true },
            { key: 'B', text: 'will rain', is_correct: false },
            { key: 'C', text: 'rained', is_correct: false },
            { key: 'D', text: 'is rain', is_correct: false },
          ],
          explanation_vi: 'Câu điều kiện loại 1: Mệnh đề "If" luôn chia ở thì Hiện tại đơn: "If it rains".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'If you heat ice, it _____ (melt).',
        question_text_vi: 'Nếu bạn đun nóng đá, nó sẽ tan chảy.',
        question_data: {
          correct_answer: 'melts',
          alternative_answers: ['melts'],
          explanation_vi: 'Điều kiện loại 0 diễn tả sự thật vật lý hiển nhiên: If + S + V, S + V(s/es) -> "melts".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'pass the exam / study hard / will / you / If you',
        question_text_vi: 'Sắp xếp thành câu điều kiện loại 1.',
        question_data: {
          ordering_items: ['If you study hard', 'you will pass the exam'],
          correct_answer: 'If you study hard you will pass the exam',
          explanation_vi: 'If + S + V(hiện tại), S + will + V_inf.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'We will miss our connecting flight unless we _____ right now.',
        question_text_vi: 'Chúng ta sẽ bị lỡ chuyến bay nối chuyến trừ khi chúng ta rời đi ngay bây giờ.',
        question_data: {
          options: [
            { key: 'A', text: 'leave', is_correct: true },
            { key: 'B', text: 'will leave', is_correct: false },
            { key: 'C', text: 'left', is_correct: false },
            { key: 'D', text: 'leaving', is_correct: false },
          ],
          explanation_vi: '"Unless" tương đương "If... not", mệnh đề sau Unless dùng thì Hiện tại đơn: "unless we leave".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'If she passes the interview, the company _____ (offer) her the position.',
        question_text_vi: 'Nếu cô ấy vượt qua buổi phỏng vấn, công ty sẽ đề nghị cho cô ấy vị trí này.',
        question_data: {
          correct_answer: 'will offer',
          alternative_answers: ['will offer'],
          explanation_vi: 'Mệnh đề chính của câu điều kiện loại 1 chia "will + V_inf": "will offer".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'will / call you / arrive / as soon as I / I',
        question_text_vi: 'Sắp xếp mệnh đề trạng ngữ thời gian chỉ tương lai.',
        question_data: {
          ordering_items: ['I will call you', 'as soon as I arrive'],
          correct_answer: 'I will call you as soon as I arrive',
          explanation_vi: 'Mệnh đề sau "as soon as" dùng thì hiện tại đơn chỉ tương lai: as soon as I arrive.',
        }
      },
    ]
  },

  // 7. PAST CONTINUOUS TENSE
  {
    code: 'TENSES_PAST_CONTINUOUS',
    name_en: 'Past Continuous Tense (with When / While)',
    name_vi: 'Thì Quá khứ tiếp diễn (kết hợp When / While)',
    category: 'TENSES',
    cefr_level: 'A2',
    structure_pattern: 'S + was/were + V-ing | When + Past Simple, Past Continuous | While + Past Continuous, Past Simple',
    description_vi: 'Diễn tả hành động đang diễn ra tại một thời điểm xác định trong quá khứ hoặc một hành động đang xảy ra thì có hành động khác xen vào.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'I _____ on the quarterly financial report when the office power suddenly went out.',
        question_text_vi: 'Tôi đang làm việc trên báo cáo tài chính quý thì văn phòng đột ngột mất điện.',
        question_data: {
          options: [
            { key: 'A', text: 'worked', is_correct: false },
            { key: 'B', text: 'was working', is_correct: true },
            { key: 'C', text: 'am working', is_correct: false },
            { key: 'D', text: 'were working', is_correct: false },
          ],
          explanation_vi: 'Hành động đang diễn ra trong quá khứ ("was working") thì bị hành động khác cắt ngang ("power went out").',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'While she _____ (prepare) the presentation slides, her manager called her into the boardroom.',
        question_text_vi: 'Trong khi cô ấy đang chuẩn bị các slide thuyết trình, người quản lý đã gọi cô vào phòng họp.',
        question_data: {
          correct_answer: 'was preparing',
          alternative_answers: ['was preparing'],
          explanation_vi: 'Mệnh đề sau "While" diễn tả hành động đang kéo dài trong quá khứ: "was preparing".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'At 8:00 PM yesterday, our team _____ an online seminar with partners from Tokyo.',
        question_text_vi: 'Vào lúc 8 giờ tối hôm qua, nhóm chúng tôi đang tham dự một hội thảo trực tuyến với các đối tác từ Tokyo.',
        question_data: {
          options: [
            { key: 'A', text: 'attended', is_correct: false },
            { key: 'B', text: 'were attending', is_correct: true },
            { key: 'C', text: 'have attended', is_correct: false },
            { key: 'D', text: 'are attending', is_correct: false },
          ],
          explanation_vi: 'Có thời điểm xác định cụ thể trong quá khứ ("At 8:00 PM yesterday") -> dùng thì Quá khứ tiếp diễn: "were attending".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'was driving home / started to snow / when it / He / from work',
        question_text_vi: 'Sắp xếp câu quá khứ tiếp diễn kết hợp với when.',
        question_data: {
          ordering_items: ['He was driving home from work', 'when it started to snow'],
          correct_answer: 'He was driving home from work when it started to snow',
          explanation_vi: 'Cấu trúc: S + was/were + V-ing + when + S + V-ed.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'What _____ you doing when the fire alarm began ringing?',
        question_text_vi: 'Bạn đang làm gì khi chuông báo cháy bắt đầu reo?',
        question_data: {
          correct_answer: 'were',
          alternative_answers: ['were'],
          explanation_vi: 'Câu hỏi thì quá khứ tiếp diễn với chủ ngữ "you": Wh-word + were + you + doing...? Điền "were".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'the budget, / made a major announcement / While we were discussing / the director',
        question_text_vi: 'Sắp xếp câu mệnh đề While chỉ hành động đang diễn ra.',
        question_data: {
          ordering_items: ['While we were discussing the budget,', 'the director made a major announcement'],
          correct_answer: 'While we were discussing the budget, the director made a major announcement',
          explanation_vi: 'While + S + were + V-ing, S + V2/ed.',
        }
      },
    ]
  },

  // 8. GERUNDS AND INFINITIVES BASIC
  {
    code: 'GERUND_INFINITIVE_BASIC',
    name_en: 'Gerunds and Infinitives Basic (Verb + V-ing vs Verb + to-V)',
    name_vi: 'Danh động từ & Động từ nguyên mẫu cơ bản',
    category: 'VERB_PATTERNS',
    cefr_level: 'A2',
    structure_pattern: 'enjoy / avoid / finish / mind + V-ing | want / decide / hope / promise + to-V',
    description_vi: 'Quy tắc kết hợp động từ theo sau là V-ing (gerund) hay to-infinitive (động từ nguyên mẫu có to).',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_PATTERNS',
        question_text_en: 'She decided _____ the job offer because the daily commute was over two hours.',
        question_text_vi: 'Cô ấy đã quyết định từ chối lời mời làm việc vì thời gian đi lại mỗi ngày hơn hai tiếng.',
        target_vocabularies: [
          { word: 'commute', meaning_order: 1, meaning_vi: 'quãng đường/việc đi lại làm việc', pos: 'noun', ipa: '/kəˈmjuːt/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'declining', is_correct: false },
            { key: 'B', text: 'to decline', is_correct: true },
            { key: 'C', text: 'decline', is_correct: false },
            { key: 'D', text: 'declined', is_correct: false },
          ],
          explanation_vi: 'Động từ "decide" luôn đi với động từ nguyên mẫu có "to": "decide + to-V".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'VERB_PATTERNS',
        question_text_en: 'He really enjoys _____ (read) historical documents before going to bed.',
        question_text_vi: 'Anh ấy thực sự rất thích đọc các tài liệu lịch sử trước khi đi ngủ.',
        question_data: {
          correct_answer: 'reading',
          alternative_answers: ['reading'],
          explanation_vi: 'Động từ chỉ sở thích "enjoy" đi kèm danh động từ: "enjoy + V-ing" -> "reading".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_PATTERNS',
        question_text_en: 'Would you mind _____ the projector screen so everyone can see the slides clearly?',
        question_text_vi: 'Bạn có phiền hạ màn chiếu xuống để mọi người nhìn rõ các slide hơn không?',
        question_data: {
          options: [
            { key: 'A', text: 'lowering', is_correct: true },
            { key: 'B', text: 'to lower', is_correct: false },
            { key: 'C', text: 'lower', is_correct: false },
            { key: 'D', text: 'lowered', is_correct: false },
          ],
          explanation_vi: 'Cấu trúc lịch sự "Would you mind + V-ing": "Would you mind lowering...".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'VERB_PATTERNS',
        question_text_en: 'the package / The courier promised / before noon / to deliver',
        question_text_vi: 'Sắp xếp câu với động từ promise đi với to-V.',
        question_data: {
          ordering_items: ['The courier promised', 'to deliver the package', 'before noon'],
          correct_answer: 'The courier promised to deliver the package before noon',
          explanation_vi: 'Cấu trúc: S + promised + to-V (to deliver) + Object + time.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'VERB_PATTERNS',
        question_text_en: 'They agreed _____ (sign) the partnership memorandum by next Monday.',
        question_text_vi: 'Họ đã đồng ý ký kết biên bản ghi nhớ hợp tác trước thứ Hai tới.',
        target_vocabularies: [
          { word: 'memorandum', meaning_order: 1, meaning_vi: 'biên bản ghi nhớ', pos: 'noun', ipa: '/ˌmem.əˈræn.dəm/' }
        ],
        question_data: {
          correct_answer: 'to sign',
          alternative_answers: ['to sign'],
          explanation_vi: 'Động từ "agree" đi kèm động từ nguyên mẫu có to: "agree + to-V" -> "to sign".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'VERB_PATTERNS',
        question_text_en: 'making careless errors / avoided / on the final test / The diligent student',
        question_text_vi: 'Sắp xếp câu với động từ avoid đi với V-ing.',
        question_data: {
          ordering_items: ['The diligent student', 'avoided making careless errors', 'on the final test'],
          correct_answer: 'The diligent student avoided making careless errors on the final test',
          explanation_vi: 'Cấu trúc: S + avoided + V-ing (making errors) + prep phrase.',
        }
      },
    ]
  },
];

import { SeedTopic } from './types';

export const B1_TOPICS: SeedTopic[] = [
  // 1. PRESENT PERFECT
  {
    code: 'TENSES_PRESENT_PERFECT',
    name_en: 'Present Perfect Simple',
    name_vi: 'Thì Hiện tại hoàn thành',
    category: 'TENSES',
    cefr_level: 'B1',
    structure_pattern: 'S + have/has + V3/ed + O (since/for/already/yet)',
    description_vi: 'Diễn tả hành động xảy ra trong quá khứ kéo dài đến hiện tại hoặc vừa mới hoàn tất.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'She _____ at this international software agency since 2019.',
        question_text_vi: 'Cô ấy đã làm việc tại công ty phần mềm quốc tế này kể từ năm 2019.',
        question_data: {
          options: [
            { key: 'A', text: 'works', is_correct: false },
            { key: 'B', text: 'has worked', is_correct: true },
            { key: 'C', text: 'worked', is_correct: false },
            { key: 'D', text: 'is working', is_correct: false },
          ],
          explanation_vi: 'Có mốc thời gian "since 2019", chủ ngữ "She" số ít dùng "has worked".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'Have you finished writing the quarterly financial report _____ (yet)?',
        question_text_vi: 'Bạn đã hoàn thành việc viết báo cáo tài chính quý chưa?',
        question_data: {
          correct_answer: 'yet',
          alternative_answers: ['yet'],
          explanation_vi: 'Trong câu hỏi nghi vấn của thì Hiện tại hoàn thành, từ "yet" đứng cuối câu.',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'never / has / such a complex problem / He / solved',
        question_text_vi: 'Sắp xếp câu diễn tả trải nghiệm với "never".',
        question_data: {
          ordering_items: ['He has never solved', 'such a complex problem'],
          correct_answer: 'He has never solved such a complex problem',
          explanation_vi: 'S + has + never + V3/ed + O.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'I _____ to Japan twice, and I love the culture there.',
        question_text_vi: 'Tôi đã từng đến Nhật Bản hai lần, và tôi rất yêu nền văn hóa ở đó.',
        question_data: {
          options: [
            { key: 'A', text: 'have been', is_correct: true },
            { key: 'B', text: 'have gone', is_correct: false },
            { key: 'C', text: 'was', is_correct: false },
            { key: 'D', text: 'am being', is_correct: false },
          ],
          explanation_vi: '"have been to" diễn tả đã từng đến và đã trở về (trải nghiệm), khác với "have gone to" là đi chưa về.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'We _____ (already submit) our business proposal to the board of directors.',
        question_text_vi: 'Chúng tôi đã nộp đề xuất kinh doanh cho hội đồng quản trị rồi.',
        question_data: {
          correct_answer: 'have already submitted',
          alternative_answers: ['have already submitted'],
          explanation_vi: '"already" đứng giữa trợ động từ "have" và phân từ 2 "submitted".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'known / each other / have / for over ten years / They',
        question_text_vi: 'Sắp xếp thành câu đúng với khoảng thời gian "for".',
        question_data: {
          ordering_items: ['They have known each other', 'for over ten years'],
          correct_answer: 'They have known each other for over ten years',
          explanation_vi: 'They have known each other for over ten years.',
        }
      },
    ]
  },

  // 2. PASSIVE VOICE BASIC
  {
    code: 'PASSIVE_VOICE_BASIC',
    name_en: 'Passive Voice (Basic)',
    name_vi: 'Câu bị động cơ bản',
    category: 'PASSIVE_VOICE',
    cefr_level: 'B1',
    structure_pattern: 'Subject + Be (chia theo thì) + Past Participle (V3/ed) + (by Object)',
    description_vi: 'Nhấn mạnh vào đối tượng chịu tác động của hành động thay vì người thực hiện.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'The new office building _____ by a famous Japanese architect.',
        question_text_vi: 'Tòa nhà văn phòng mới được thiết kế bởi một kiến trúc sư nổi tiếng người Nhật.',
        target_vocabularies: [
          { word: 'architect', meaning_order: 1, meaning_vi: 'kiến trúc sư', pos: 'noun', ipa: '/ˈɑː.kɪ.tekt/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'designed', is_correct: false },
            { key: 'B', text: 'was designed', is_correct: true },
            { key: 'C', text: 'is design', is_correct: false },
            { key: 'D', text: 'has designed', is_correct: false },
          ],
          explanation_vi: 'Tòa nhà là vật thể bị động trong quá khứ: S (số ít) + was + V3 (designed) + by Agent.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'English _____ (speak) as an official language in many countries worldwide.',
        question_text_vi: 'Tiếng Anh được nói như một ngôn ngữ chính thức ở nhiều quốc gia trên thế giới.',
        question_data: {
          correct_answer: 'is spoken',
          alternative_answers: ['is spoken'],
          explanation_vi: 'Thì Hiện tại đơn thể bị động với chủ ngữ số ít "English": "is spoken".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'has been / repaired / The server system / successfully',
        question_text_vi: 'Sắp xếp thành câu bị động thì hiện tại hoàn thành.',
        question_data: {
          ordering_items: ['The server system', 'has been repaired', 'successfully'],
          correct_answer: 'The server system has been repaired successfully',
          explanation_vi: 'S + has been + V3/ed + Adv: The server system has been repaired successfully.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'All confidential documents must _____ in a locked safe overnight.',
        question_text_vi: 'Tất cả tài liệu mật phải được lưu giữ trong két sắt khóa qua đêm.',
        question_data: {
          options: [
            { key: 'A', text: 'keep', is_correct: false },
            { key: 'B', text: 'be kept', is_correct: true },
            { key: 'C', text: 'kept', is_correct: false },
            { key: 'D', text: 'have kept', is_correct: false },
          ],
          explanation_vi: 'Thể bị động với động từ khuyết thiếu: Modal + be + V3: "must be kept".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'Thousands of smartphones are _____ (manufacture) in this factory daily.',
        question_text_vi: 'Hàng ngàn chiếc điện thoại thông minh được sản xuất tại nhà máy này mỗi ngày.',
        question_data: {
          correct_answer: 'manufactured',
          alternative_answers: ['manufactured'],
          explanation_vi: 'Bị động: are + V3/ed ("manufactured").',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'will be / by email / sent / The meeting minutes / tomorrow',
        question_text_vi: 'Sắp xếp thành câu bị động thì tương lai đơn.',
        question_data: {
          ordering_items: ['The meeting minutes', 'will be sent', 'by email', 'tomorrow'],
          correct_answer: 'The meeting minutes will be sent by email tomorrow',
          explanation_vi: 'S + will be + V3/ed (sent) + Prep phrase + Time.',
        }
      },
    ]
  },

  // 3. SECOND CONDITIONAL
  {
    code: 'CONDITIONALS_SECOND',
    name_en: 'Second Conditional (Hypothetical Situations)',
    name_vi: 'Câu điều kiện loại 2',
    category: 'CONDITIONALS',
    cefr_level: 'B1',
    structure_pattern: 'If + S + Past Simple (were), S + would/could + V_inf',
    description_vi: 'Diễn tả giả định không có thật hoặc trái ngược với thực tế ở hiện tại.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'If I _____ you, I would consult a legal expert before signing the contract.',
        question_text_vi: 'Nếu tôi là bạn, tôi sẽ tham khảo ý kiến chuyên gia pháp lý trước khi ký hợp đồng.',
        question_data: {
          options: [
            { key: 'A', text: 'am', is_correct: false },
            { key: 'B', text: 'were', is_correct: true },
            { key: 'C', text: 'was being', is_correct: false },
            { key: 'D', text: 'would be', is_correct: false },
          ],
          explanation_vi: 'Trong câu điều kiện loại 2, mệnh đề "If" dùng "were" cho tất cả các ngôi: "If I were you".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'If she had more free time, she _____ (travel) around Europe.',
        question_text_vi: 'Nếu cô ấy có nhiều thời gian rảnh hơn, cô ấy sẽ đi du lịch vòng quanh châu Âu.',
        question_data: {
          correct_answer: 'would travel',
          alternative_answers: ['would travel', 'could travel'],
          explanation_vi: 'Mệnh đề chính của câu điều kiện loại 2: S + would + V_inf ("would travel").',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'won the lottery / would buy / a beach house / If I / I',
        question_text_vi: 'Sắp xếp thành câu điều kiện loại 2.',
        question_data: {
          ordering_items: ['If I won the lottery', 'I would buy a beach house'],
          correct_answer: 'If I won the lottery I would buy a beach house',
          explanation_vi: 'If + S + V2 (won), S + would + V_inf (buy).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'What _____ you do if you found a wallet full of cash on the street?',
        question_text_vi: 'Bạn sẽ làm gì nếu bạn nhặt được một chiếc ví đầy tiền mặt trên đường phố?',
        question_data: {
          options: [
            { key: 'A', text: 'will', is_correct: false },
            { key: 'B', text: 'would', is_correct: true },
            { key: 'C', text: 'did', is_correct: false },
            { key: 'D', text: 'do', is_correct: false },
          ],
          explanation_vi: 'Mệnh đề điều kiện dùng quá khứ đơn "found" nên câu hỏi dùng "would you do".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'If he _____ (know) her phone number, he would call her immediately.',
        question_text_vi: 'Nếu anh ấy biết số điện thoại của cô ấy, anh ấy đã gọi cho cô ấy ngay lập tức.',
        question_data: {
          correct_answer: 'knew',
          alternative_answers: ['knew'],
          explanation_vi: 'Mệnh đề "If" của câu điều kiện loại 2 chia động từ ở quá khứ đơn: "knew".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'lived / could visit / in London / We / the British Museum / if we',
        question_text_vi: 'Sắp xếp thành câu điều kiện loại 2.',
        question_data: {
          ordering_items: ['We could visit the British Museum', 'if we lived in London'],
          correct_answer: 'We could visit the British Museum if we lived in London',
          explanation_vi: 'Main clause (could visit) + If clause (lived).',
        }
      },
    ]
  },

  // 4. RELATIVE CLAUSES DEFINING
  {
    code: 'RELATIVE_CLAUSES_DEFINING',
    name_en: 'Defining Relative Clauses',
    name_vi: 'Mệnh đề quan hệ xác định',
    category: 'RELATIVE_CLAUSES',
    cefr_level: 'B1',
    structure_pattern: 'Noun + who/which/that/whose/where + Clause',
    description_vi: 'Bổ nghĩa trực tiếp cho danh từ đứng trước, cung cấp thông tin thiết yếu không thể bỏ.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'The software engineer _____ developed this mobile app has won an innovation award.',
        question_text_vi: 'Kỹ sư phần mềm người phát triển ứng dụng di động này đã giành được giải thưởng đổi mới.',
        question_data: {
          options: [
            { key: 'A', text: 'which', is_correct: false },
            { key: 'B', text: 'who', is_correct: true },
            { key: 'C', text: 'whom', is_correct: false },
            { key: 'D', text: 'whose', is_correct: false },
          ],
          explanation_vi: 'Đại từ quan hệ thay thế cho danh từ chỉ người làm chủ ngữ ("The software engineer") là "who".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'This is the conference room _____ we hold our weekly strategic meetings.',
        question_text_vi: 'Đây là phòng hội nghị nơi chúng tôi tổ chức các cuộc họp chiến lược hàng tuần.',
        question_data: {
          correct_answer: 'where',
          alternative_answers: ['where', 'in which'],
          explanation_vi: 'Trạng từ quan hệ chỉ nơi chốn thay thế cho "in the conference room" là "where".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'which I bought / The laptop / yesterday / works / perfectly',
        question_text_vi: 'Sắp xếp câu chứa mệnh đề quan hệ bổ nghĩa cho danh từ chỉ vật.',
        question_data: {
          ordering_items: ['The laptop', 'which I bought yesterday', 'works perfectly'],
          correct_answer: 'The laptop which I bought yesterday works perfectly',
          explanation_vi: 'The laptop (Head noun) + which I bought yesterday (Relative clause) + works perfectly (Main verb).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'I met a businesswoman _____ company specializes in artificial intelligence.',
        question_text_vi: 'Tôi đã gặp một nữ doanh nhân có công ty chuyên về trí tuệ nhân tạo.',
        question_data: {
          options: [
            { key: 'A', text: 'who', is_correct: false },
            { key: 'B', text: 'whose', is_correct: true },
            { key: 'C', text: 'which', is_correct: false },
            { key: 'D', text: 'that', is_correct: false },
          ],
          explanation_vi: 'Đại từ quan hệ chỉ sở hữu "whose company" (công ty của người phụ nữ đó).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'The report _____ (that/which) you sent me was very informative.',
        question_text_vi: 'Bản báo cáo mà bạn đã gửi cho tôi rất nhiều thông tin bổ ích.',
        question_data: {
          correct_answer: 'which',
          alternative_answers: ['which', 'that'],
          explanation_vi: 'Đại từ quan hệ thay thế cho danh từ chỉ vật "The report" làm tân ngữ là "which" hoặc "that".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'who helped me / I want to / thank the mentor / my career / with',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['I want to thank the mentor', 'who helped me with my career'],
          correct_answer: 'I want to thank the mentor who helped me with my career',
          explanation_vi: 'I want to thank the mentor (O) + who helped me with my career (Relative clause).',
        }
      },
    ]
  },

  // 5. DEPENDENT PREPOSITIONS VERB
  {
    code: 'DEPENDENT_PREPOSITIONS_VERB',
    name_en: 'Verb + Preposition Patterns',
    name_vi: 'Cụm Động từ đi kèm Giới từ',
    category: 'PREPOSITIONS',
    cefr_level: 'B1',
    structure_pattern: 'Subject + Verb + Preposition + Object',
    description_vi: 'Động từ đi kèm giới từ cố định như depend on, apologize for, apply for, look forward to.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Our final project delivery date depends heavily _____ the suppliers schedule.',
        question_text_vi: 'Ngày bàn giao dự án cuối cùng của chúng tôi phụ thuộc nhiều vào lịch trình của nhà cung cấp.',
        target_vocabularies: [
          { word: 'depend on', meaning_order: 1, meaning_vi: 'phụ thuộc vào', pos: 'phrase', ipa: '/dɪˈpend ɒn/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'in', is_correct: false },
            { key: 'B', text: 'on', is_correct: true },
            { key: 'C', text: 'with', is_correct: false },
            { key: 'D', text: 'at', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "depend on somebody/something" (phụ thuộc vào điều gì).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'He sincerely apologized _____ (prep) arriving late to the interview.',
        question_text_vi: 'Anh ấy đã chân thành xin lỗi vì đến muộn buổi phỏng vấn.',
        target_vocabularies: [
          { word: 'apologize for', meaning_order: 1, meaning_vi: 'xin lỗi vì điều gì', pos: 'phrase', ipa: '/əˈpɒl.ə.dʒaɪz fɔːr/' }
        ],
        question_data: {
          correct_answer: 'for',
          alternative_answers: ['for'],
          explanation_vi: 'Cụm cố định: "apologize for doing something" (xin lỗi vì đã làm gì).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'We are all looking forward _____ receiving your feedback.',
        question_text_vi: 'Tất cả chúng tôi đều rất trông đợi nhận được phản hồi của bạn.',
        target_vocabularies: [
          { word: 'look forward to', meaning_order: 1, meaning_vi: 'trông đợi, mong chờ', pos: 'phrase', ipa: '/lʊk ˈfɔː.wəd tuː/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'to', is_correct: true },
            { key: 'B', text: 'for', is_correct: false },
            { key: 'C', text: 'at', is_correct: false },
            { key: 'D', text: 'in', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "look forward to + V-ing/N" (ở đây "to" là giới từ).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'applied / She / for the senior position / at the company',
        question_text_vi: 'Sắp xếp thành câu đúng ngữ pháp.',
        question_data: {
          ordering_items: ['She applied for', 'the senior position', 'at the company'],
          correct_answer: 'She applied for the senior position at the company',
          explanation_vi: '"apply for a position/job" (ứng tuyển vào một vị trí).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Does this tablet belong _____ (prep) you or your colleague?',
        question_text_vi: 'Chiếc máy tính bảng này thuộc về bạn hay đồng nghiệp của bạn?',
        target_vocabularies: [
          { word: 'belong to', meaning_order: 1, meaning_vi: 'thuộc về ai', pos: 'phrase', ipa: '/bɪˈlɒŋ tuː/' }
        ],
        question_data: {
          correct_answer: 'to',
          alternative_answers: ['to'],
          explanation_vi: 'Cụm động từ: "belong to somebody" (thuộc sở hữu của ai).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'on her work / concentrate / She / in the noisy office / cannot',
        question_text_vi: 'Sắp xếp thành câu đúng cụm từ "concentrate on".',
        question_data: {
          ordering_items: ['She cannot concentrate on her work', 'in the noisy office'],
          correct_answer: 'She cannot concentrate on her work in the noisy office',
          explanation_vi: '"concentrate on something" (tập trung vào cái gì).',
        }
      },
    ]
  },

  // 6. DEPENDENT PREPOSITIONS NOUN
  {
    code: 'DEPENDENT_PREPOSITIONS_NOUN',
    name_en: 'Noun + Preposition Collocations',
    name_vi: 'Cụm Danh từ đi kèm Giới từ',
    category: 'PREPOSITIONS',
    cefr_level: 'B1',
    structure_pattern: 'Noun + Preposition (reason for, solution to, difference between)',
    description_vi: 'Các danh từ luôn đòi hỏi một giới từ cụ thể đi sau để tạo nghĩa hoàn chỉnh.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Engineers are trying to find an effective solution _____ this traffic congestion problem.',
        question_text_vi: 'Các kỹ sư đang cố gắng tìm ra một giải pháp hiệu quả cho vấn đề tắc nghẽn giao thông này.',
        target_vocabularies: [
          { word: 'solution to', meaning_order: 1, meaning_vi: 'giải pháp cho vấn đề', pos: 'phrase', ipa: '/səˈluː.ʃən tuː/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'for', is_correct: false },
            { key: 'B', text: 'to', is_correct: true },
            { key: 'C', text: 'with', is_correct: false },
            { key: 'D', text: 'about', is_correct: false },
          ],
          explanation_vi: 'Cụm danh từ cố định: "solution to a problem" (giải pháp cho điều gì).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'What was the main reason _____ (prep) his sudden resignation?',
        question_text_vi: 'Lý do chính cho việc từ chức đột ngột của anh ấy là gì?',
        target_vocabularies: [
          { word: 'reason for', meaning_order: 1, meaning_vi: 'lý do cho cái gì', pos: 'phrase', ipa: '/ˈriː.zən fɔːr/' }
        ],
        question_data: {
          correct_answer: 'for',
          alternative_answers: ['for'],
          explanation_vi: 'Cụm danh từ: "reason for something" (lý do cho cái gì).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'There is a noticeable difference _____ the two software versions.',
        question_text_vi: 'Có một sự khác biệt đáng chú ý giữa hai phiên bản phần mềm.',
        target_vocabularies: [
          { word: 'difference between', meaning_order: 1, meaning_vi: 'sự khác biệt giữa', pos: 'phrase', ipa: '/ˈdɪf.ər.əns bɪˈtwiːn/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'from', is_correct: false },
            { key: 'B', text: 'between', is_correct: true },
            { key: 'C', text: 'with', is_correct: false },
            { key: 'D', text: 'among', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "difference between A and B" (sự khác nhau giữa 2 đối tượng).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'in online sales / a significant increase / We noticed / this quarter',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['We noticed', 'a significant increase in online sales', 'this quarter'],
          correct_answer: 'We noticed a significant increase in online sales this quarter',
          explanation_vi: '"an increase in something" (sự gia tăng về mặt nào).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'The company has a positive attitude _____ (prep) adopting modern artificial intelligence tools.',
        question_text_vi: 'Công ty có một thái độ tích cực đối với việc ứng dụng các công cụ trí tuệ nhân tạo hiện đại.',
        target_vocabularies: [
          { word: 'attitude towards', meaning_order: 1, meaning_vi: 'thái độ đối với cái gì', pos: 'phrase', ipa: '/ˈæt.ɪ.tʃuːd təˈwɔːdz/' }
        ],
        question_data: {
          correct_answer: 'towards',
          alternative_answers: ['towards', 'to'],
          explanation_vi: '"attitude to/towards something" (thái độ đối với cái gì).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'the need for / continuous professional training / Experts emphasize',
        question_text_vi: 'Sắp xếp thành câu chuẩn.',
        question_data: {
          ordering_items: ['Experts emphasize', 'the need for', 'continuous professional training'],
          correct_answer: 'Experts emphasize the need for continuous professional training',
          explanation_vi: '"the need for something" (nhu cầu cần có cái gì).',
        }
      },
    ]
  },

  // 7. PRESENT PERFECT CONTINUOUS TENSE
  {
    code: 'TENSES_PRESENT_PERFECT_CONTINUOUS',
    name_en: 'Present Perfect Continuous Tense',
    name_vi: 'Thì Hiện tại hoàn thành tiếp diễn',
    category: 'TENSES',
    cefr_level: 'B1',
    structure_pattern: 'S + have/has + been + V-ing | for / since / all day / how long',
    description_vi: 'Nhấn mạnh tính liên tục kéo dài của hành động bắt đầu trong quá khứ, vẫn đang tiếp diễn ở hiện tại hoặc vừa mới dứt nhưng để lại hệ quả rõ rệt.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'She looks completely exhausted because she _____ non-stop since 6:00 AM.',
        question_text_vi: 'Cô ấy trông kiệt sức hoàn toàn vì đã làm việc không ngừng nghỉ từ 6 giờ sáng.',
        question_data: {
          options: [
            { key: 'A', text: 'works', is_correct: false },
            { key: 'B', text: 'has been working', is_correct: true },
            { key: 'C', text: 'is working', is_correct: false },
            { key: 'D', text: 'worked', is_correct: false },
          ],
          explanation_vi: 'Nhấn mạnh quá trình làm việc liên tục từ quá khứ đến hiện tại để lại kết quả rõ rệt ("exhausted") -> "has been working".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'How long _____ they been negotiating this international trade treaty?',
        question_text_vi: 'Họ đã và đang đàm phán hiệp ước thương mại quốc tế này được bao lâu rồi?',
        target_vocabularies: [
          { word: 'treaty', meaning_order: 1, meaning_vi: 'hiệp ước, điều ước', pos: 'noun', ipa: '/ˈtriː.ti/' }
        ],
        question_data: {
          correct_answer: 'have',
          alternative_answers: ['have'],
          explanation_vi: 'Cấu trúc câu hỏi thì Hiện tại hoàn thành tiếp diễn với chủ ngữ "they": How long + have + they + been + V-ing?',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'The software engineers _____ this database migration issue all afternoon.',
        question_text_vi: 'Các kỹ sư phần mềm đã và đang gỡ lỗi di chuyển cơ sở dữ liệu này suốt cả buổi chiều.',
        question_data: {
          options: [
            { key: 'A', text: 'have been troubleshooting', is_correct: true },
            { key: 'B', text: 'are troubleshoot', is_correct: false },
            { key: 'C', text: 'troubleshoots', is_correct: false },
            { key: 'D', text: 'have troubleshotting', is_correct: false },
          ],
          explanation_vi: 'Hành động kéo dài suốt khoảng thời gian "all afternoon" với chủ ngữ số nhiều: "have been troubleshooting".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'without any pause / It has been raining / all morning / in the valley',
        question_text_vi: 'Sắp xếp câu thì Hiện tại hoàn thành tiếp diễn.',
        question_data: {
          ordering_items: ['It has been raining', 'without any pause', 'all morning in the valley'],
          correct_answer: 'It has been raining without any pause all morning in the valley',
          explanation_vi: 'Cấu trúc: S + has been + V-ing + prep phrase + time phrase.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'David has _____ learning Japanese for more than three years now.',
        question_text_vi: 'David đã và đang học tiếng Nhật được hơn ba năm nay rồi.',
        question_data: {
          correct_answer: 'been',
          alternative_answers: ['been'],
          explanation_vi: 'Cấu trúc hoàn chỉnh của thì HTHTTD: S + has + been + V-ing -> điền "been".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'the merger details / The two companies / have been discussing / since last month',
        question_text_vi: 'Sắp xếp câu thì Hiện tại hoàn thành tiếp diễn.',
        question_data: {
          ordering_items: ['The two companies have been discussing', 'the merger details', 'since last month'],
          correct_answer: 'The two companies have been discussing the merger details since last month',
          explanation_vi: 'S + have been discussing + O + time marker.',
        }
      },
    ]
  },

  // 8. PAST PERFECT SIMPLE TENSE
  {
    code: 'TENSES_PAST_PERFECT',
    name_en: 'Past Perfect Simple Tense',
    name_vi: 'Thì Quá khứ hoàn thành',
    category: 'TENSES',
    cefr_level: 'B1',
    structure_pattern: 'S + had + V3/ed | By the time / Before / After / Already',
    description_vi: 'Diễn tả hành động xảy ra và hoàn tất trước một thời điểm hoặc trước một hành động khác trong quá khứ.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'By the time the rescue team arrived at the site, the volunteers _____ all survivors.',
        question_text_vi: 'Vào thời điểm đội cứu hộ tới hiện trường, các tình nguyện viên đã sơ tán toàn bộ những người sống sót.',
        question_data: {
          options: [
            { key: 'A', text: 'evacuated', is_correct: false },
            { key: 'B', text: 'had evacuated', is_correct: true },
            { key: 'C', text: 'have evacuated', is_correct: false },
            { key: 'D', text: 'were evacuating', is_correct: false },
          ],
          explanation_vi: 'Hành động sơ tán xảy ra và hoàn tất trước hành động đội cứu hộ tới ("arrived") trong quá khứ -> dùng Quá khứ hoàn thành: "had evacuated".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'She suddenly realized that she _____ (leave) her passport in the hotel safety deposit box.',
        question_text_vi: 'Cô ấy chợt nhận ra rằng mình đã bỏ quên hộ chiếu trong két an toàn của khách sạn.',
        question_data: {
          correct_answer: 'had left',
          alternative_answers: ['had left'],
          explanation_vi: 'Việc bỏ quên hộ chiếu xảy ra trước khoảnh khắc nhận ra ("realized") trong quá khứ: "had left".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'They had never visited that historic cathedral until they _____ to Rome last autumn.',
        question_text_vi: 'Họ chưa từng đến thăm nhà thờ lịch sử đó cho đến khi họ đi du lịch tới Rome vào mùa thu năm ngoái.',
        question_data: {
          options: [
            { key: 'A', text: 'traveled', is_correct: true },
            { key: 'B', text: 'had traveled', is_correct: false },
            { key: 'C', text: 'have traveled', is_correct: false },
            { key: 'D', text: 'travel', is_correct: false },
          ],
          explanation_vi: 'Hành động "had never visited" xảy ra trước mốc thời gian "traveled to Rome" (quá khứ đơn).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'had already departed / before the passenger / reached the boarding gate / The flight',
        question_text_vi: 'Sắp xếp câu quá khứ hoàn thành với before.',
        question_data: {
          ordering_items: ['The flight had already departed', 'before the passenger reached', 'the boarding gate'],
          correct_answer: 'The flight had already departed before the passenger reached the boarding gate',
          explanation_vi: 'Hành động máy bay khởi hành xảy ra trước khi hành khách đến cửa lên máy bay.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'After the CFO _____ (review) the financial audit, she signed the approval form.',
        question_text_vi: 'Sau khi Giám đốc tài chính xem xét xong cuộc kiểm toán tài chính, bà ấy đã ký vào phiếu phê duyệt.',
        question_data: {
          correct_answer: 'had reviewed',
          alternative_answers: ['had reviewed'],
          explanation_vi: 'Mệnh đề sau "After" diễn tả hành động xảy ra trước hành động trong mệnh đề chính ("signed"): "had reviewed".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'had submitted / their exam papers / Most students / when the bell rang',
        question_text_vi: 'Sắp xếp câu quá khứ hoàn thành kết hợp mệnh đề when.',
        question_data: {
          ordering_items: ['Most students had submitted their exam papers', 'when the bell rang'],
          correct_answer: 'Most students had submitted their exam papers when the bell rang',
          explanation_vi: 'Hành động nộp bài đã hoàn tất trước khi chuông reo: had submitted... when...',
        }
      },
    ]
  },

  // 9. REPORTED SPEECH
  {
    code: 'REPORTED_SPEECH',
    name_en: 'Reported Speech (Statements & Questions)',
    name_vi: 'Câu Gián tiếp / Tường thuật',
    category: 'REPORTED_STRUCTURES',
    cefr_level: 'B1',
    structure_pattern: 'S + said that + S + V(lùi thì) | S + asked if/whether + S + V',
    description_vi: 'Quy tắc chuyển từ lời nói trực tiếp sang gián tiếp: lùi thì (backshift), đổi ngôi đại từ và trạng từ chỉ thời gian, nơi chốn.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'REPORTED_SPEECH',
        question_text_en: 'Emily said that she _____ to the international conference the following Monday.',
        question_text_vi: 'Emily nói rằng cô ấy sẽ bay đến tham dự hội nghị quốc tế vào thứ Hai tuần tới.',
        question_data: {
          options: [
            { key: 'A', text: 'is flying', is_correct: false },
            { key: 'B', text: 'was flying', is_correct: true },
            { key: 'C', text: 'will fly', is_correct: false },
            { key: 'D', text: 'has flown', is_correct: false },
          ],
          explanation_vi: 'Động từ dẫn ở quá khứ "said that" yêu cầu lùi thì: Hiện tại tiếp diễn "is flying" -> Quá khứ tiếp diễn "was flying".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'REPORTED_SPEECH',
        question_text_en: 'The interviewer asked me _____ I had any practical experience with database management.',
        question_text_vi: 'Người phỏng vấn hỏi tôi liệu tôi có kinh nghiệm thực tế về quản trị cơ sở dữ liệu hay không.',
        question_data: {
          correct_answer: 'if',
          alternative_answers: ['if', 'whether'],
          explanation_vi: 'Tường thuật câu hỏi Yes/No question dùng liên từ "if" hoặc "whether": "asked me if/whether...".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'REPORTED_SPEECH',
        question_text_en: 'The witness testified that he _____ the suspect near the bank the previous evening.',
        question_text_vi: 'Nhân chứng khai rằng ông ấy đã nhìn thấy nghi phạm gần ngân hàng vào buổi tối hôm trước.',
        question_data: {
          options: [
            { key: 'A', text: 'saw', is_correct: false },
            { key: 'B', text: 'had seen', is_correct: true },
            { key: 'C', text: 'has seen', is_correct: false },
            { key: 'D', text: 'sees', is_correct: false },
          ],
          explanation_vi: 'Quá khứ đơn ("saw") khi chuyển sang câu gián tiếp lùi thành Quá khứ hoàn thành: "had seen".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'REPORTED_SPEECH',
        question_text_en: 'the proposal / said that / would approve / the committee / The chairman',
        question_text_vi: 'Sắp xếp câu tường thuật lùi thì của will thành would.',
        question_data: {
          ordering_items: ['The chairman said that', 'the committee would approve', 'the proposal'],
          correct_answer: 'The chairman said that the committee would approve the proposal',
          explanation_vi: 'Cấu trúc: S + said that + S + would + V + O.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'REPORTED_SPEECH',
        question_text_en: 'The tourist asked the hotel receptionist where the nearest subway station _____ (be).',
        question_text_vi: 'Vị khách du lịch hỏi lễ tân khách sạn rằng trạm tàu điện ngầm gần nhất nằm ở đâu.',
        question_data: {
          correct_answer: 'was',
          alternative_answers: ['was'],
          explanation_vi: 'Câu hỏi Wh-question gián tiếp: Wh-word + S + V (trật tự khẳng định, lùi thì is -> was).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'REPORTED_SPEECH',
        question_text_en: 'if they were satisfied / asked the stakeholders / The project manager / with the progress',
        question_text_vi: 'Sắp xếp câu gián tiếp dạng câu hỏi Yes/No.',
        question_data: {
          ordering_items: ['The project manager asked the stakeholders', 'if they were satisfied', 'with the progress'],
          correct_answer: 'The project manager asked the stakeholders if they were satisfied with the progress',
          explanation_vi: 'S + asked + O + if + S + were + adj + prep phrase.',
        }
      },
    ]
  },

  // 10. MODALS OF DEDUCTION IN PRESENT
  {
    code: 'MODAL_VERBS_DEDUCTION',
    name_en: 'Modals of Deduction and Speculation (Present)',
    name_vi: 'Động từ khuyết thiếu suy đoán ở Hiện tại',
    category: 'MODALS',
    cefr_level: 'B1',
    structure_pattern: 'must be (chắc chắn) | can\'t be (chắc chắn không) | might / could / may be (có thể)',
    description_vi: 'Sử dụng động từ khiếm khuyết để đưa ra phỏng đoán logic căn cứ vào bằng chứng thực tế ở hiện tại.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MODALS',
        question_text_en: 'The office lights are completely switched off and the doors are locked; everyone _____ gone home.',
        question_text_vi: 'Đèn văn phòng đã tắt hoàn toàn và cửa đã khóa; mọi người chắc hẳn đã về nhà.',
        question_data: {
          options: [
            { key: 'A', text: 'can\'t have', is_correct: false },
            { key: 'B', text: 'must have', is_correct: true },
            { key: 'C', text: 'should have', is_correct: false },
            { key: 'D', text: 'couldn\'t have', is_correct: false },
          ],
          explanation_vi: 'Căn cứ vào bằng chứng rõ ràng (đèn tắt, cửa khóa), ta suy đoán chắc chắn xảy ra bằng "must have + V3".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'MODALS',
        question_text_en: 'That _____ be Mark\'s jacket; he is nearly two meters tall and this coat is extra small.',
        question_text_vi: 'Đó chắc chắn không thể là áo khoác của Mark; anh ấy cao gần hai mét còn chiếc áo này cỡ rất nhỏ.',
        question_data: {
          correct_answer: 'can\'t',
          alternative_answers: ['can\'t', 'cannot'],
          explanation_vi: 'Suy đoán điều gì đó là bất khả thi hoặc chắc chắn sai căn cứ vào bằng chứng hiển nhiên: "can\'t be".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MODALS',
        question_text_en: 'Do not discard that old desktop monitor; our testing lab _____ still have a use for it.',
        question_text_vi: 'Đừng vứt màn hình máy tính cũ đó đi; phòng thử nghiệm của chúng ta có thể vẫn cần dùng đến nó.',
        question_data: {
          options: [
            { key: 'A', text: 'might', is_correct: true },
            { key: 'B', text: 'can\'t', is_correct: false },
            { key: 'C', text: 'must not', is_correct: false },
            { key: 'D', text: 'shall', is_correct: false },
          ],
          explanation_vi: 'Phỏng đoán một khả năng có thể xảy ra trong hiện tại/tương lai ở mức độ không chắc chắn tuyệt đối: dùng "might".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'MODALS',
        question_text_en: 'after working sixteen hours / The emergency crew / must be / utterly exhausted',
        question_text_vi: 'Sắp xếp câu suy đoán logic với must be.',
        question_data: {
          ordering_items: ['The emergency crew must be utterly exhausted', 'after working sixteen hours'],
          correct_answer: 'The emergency crew must be utterly exhausted after working sixteen hours',
          explanation_vi: 'S + must be + adj + prep phrase.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'MODALS',
        question_text_en: 'She speaks four foreign languages fluently and solves complex algorithms easily; she _____ be a genius.',
        question_text_vi: 'Cô ấy nói lưu loát bốn ngoại ngữ và giải các thuật toán phức tạp dễ dàng; cô ấy chắc hẳn là một thiên tài.',
        question_data: {
          correct_answer: 'must',
          alternative_answers: ['must'],
          explanation_vi: 'Suy đoán khẳng định chắc chắn dựa trên bằng chứng hùng hồn: "must be".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'MODALS',
        question_text_en: 'without any verified evidence / That online rumor / can\'t be / true',
        question_text_vi: 'Sắp xếp câu suy đoán phủ định với can\'t be.',
        question_data: {
          ordering_items: ['That online rumor can\'t be true', 'without any verified evidence'],
          correct_answer: 'That online rumor can\'t be true without any verified evidence',
          explanation_vi: 'S + can\'t be + adj + without phrase.',
        }
      },
    ]
  },
];

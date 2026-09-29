import { SeedTopic } from './types';

export const B2_TOPICS: SeedTopic[] = [
  // 1. CORRELATIVE CONJUNCTIONS
  {
    code: 'CORRELATIVE_CONJUNCTIONS',
    name_en: 'Correlative Conjunction Pairs',
    name_vi: 'Cụm Liên từ tương quan sóng đôi',
    category: 'CONNECTORS',
    cefr_level: 'B2',
    structure_pattern: 'Both...and | Either...or | Neither...nor | Not only...but also',
    description_vi: 'Quy tắc song hành cú pháp và sự hòa hợp chủ-vị với các cặp liên từ sóng đôi.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'Neither the project director nor the team members _____ satisfied with the final inspection result.',
        question_text_vi: 'Cả giám đốc dự án lẫn các thành viên nhóm đều không hài lòng với kết quả kiểm tra cuối cùng.',
        question_data: {
          options: [
            { key: 'A', text: 'is', is_correct: false },
            { key: 'B', text: 'are', is_correct: true },
            { key: 'C', text: 'was', is_correct: false },
            { key: 'D', text: 'were being', is_correct: false },
          ],
          explanation_vi: 'Với cấu trúc "Neither... nor...", động từ hòa hợp theo chủ ngữ gần nhất ("the team members" số nhiều -> "are").',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'The workshop was not only inspiring _____ also extremely practical.',
        question_text_vi: 'Hội thảo không chỉ truyền cảm hứng mà còn cực kỳ thực tế.',
        target_vocabularies: [
          { word: 'not only but also', meaning_order: 1, meaning_vi: 'không những mà còn', pos: 'phrase' }
        ],
        question_data: {
          correct_answer: 'but',
          alternative_answers: ['but'],
          explanation_vi: 'Cặp liên từ sóng đôi cố định: "not only... but also...".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'You may pay _____ by bank transfer or through our secure online payment portal.',
        question_text_vi: 'Bạn có thể thanh toán hoặc bằng chuyển khoản ngân hàng hoặc qua cổng thanh toán trực tuyến bảo mật của chúng tôi.',
        question_data: {
          options: [
            { key: 'A', text: 'neither', is_correct: false },
            { key: 'B', text: 'both', is_correct: false },
            { key: 'C', text: 'either', is_correct: true },
            { key: 'D', text: 'whether', is_correct: false },
          ],
          explanation_vi: 'Cặp đi với "or" chỉ sự lựa chọn 1 trong 2 là "either... or...".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'speaks / She / French / fluently / both English / and',
        question_text_vi: 'Sắp xếp thành câu đúng cấu trúc song hành.',
        question_data: {
          ordering_items: ['She speaks', 'both English and French', 'fluently'],
          correct_answer: 'She speaks both English and French fluently',
          explanation_vi: '"both A and B" nối hai danh từ song hành: both English and French.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'Either the CEO or his executive assistants _____ (be) scheduled to address the press.',
        question_text_vi: 'Hoặc Giám đốc điều hành hoặc các trợ lý của ông ấy dự kiến sẽ phát biểu trước báo giới.',
        question_data: {
          correct_answer: 'are',
          alternative_answers: ['are'],
          explanation_vi: 'Chủ ngữ sau "or" là "his executive assistants" số nhiều nên động từ chia là "are".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'nor / tea / likes / He / coffee / neither',
        question_text_vi: 'Sắp xếp thành câu phủ định song hành.',
        question_data: {
          ordering_items: ['He likes', 'neither tea', 'nor coffee'],
          correct_answer: 'He likes neither tea nor coffee',
          explanation_vi: 'S + V + neither N1 nor N2: He likes neither tea nor coffee.',
        }
      },
    ]
  },

  // 2. CONDITIONALS THIRD AND MIXED
  {
    code: 'CONDITIONALS_THIRD_MIXED',
    name_en: 'Third and Mixed Conditionals',
    name_vi: 'Điều kiện loại 3 & Điều kiện hỗn hợp',
    category: 'CONDITIONALS',
    cefr_level: 'B2',
    structure_pattern: 'Type 3: If + had PII, would have PII | Mixed: If + had PII, would + V_inf (now)',
    description_vi: 'Diễn tả sự tiếc nuối về quá khứ hoặc một giả định trong quá khứ ảnh hưởng đến kết quả ở hiện tại.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'If we had booked the airline tickets earlier, we _____ hundreds of dollars.',
        question_text_vi: 'Nếu chúng tôi đặt vé máy bay sớm hơn, chúng tôi đã tiết kiệm được hàng trăm đô la.',
        question_data: {
          options: [
            { key: 'A', text: 'would save', is_correct: false },
            { key: 'B', text: 'would have saved', is_correct: true },
            { key: 'C', text: 'will save', is_correct: false },
            { key: 'D', text: 'had saved', is_correct: false },
          ],
          explanation_vi: 'Câu điều kiện loại 3 diễn tả sự việc trái thực tế trong quá khứ: If had + PII, would have + PII.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'If I had taken your advice back then, I _____ (not be) in this difficult situation right now.',
        question_text_vi: 'Nếu hồi đó tôi nghe lời khuyên của bạn, thì bây giờ tôi đã không rơi vào tình thế khó khăn này.',
        question_data: {
          correct_answer: 'would not be',
          alternative_answers: ["wouldn't be", 'would not be'],
          explanation_vi: 'Câu điều kiện hỗn hợp: Giả định quá khứ ("had taken back then") dẫn đến kết quả ở hiện tại ("right now") -> "would not be".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'we would have / won the contract / had prepared better / If we',
        question_text_vi: 'Sắp xếp thành câu điều kiện loại 3 hoàn chỉnh.',
        question_data: {
          ordering_items: ['If we had prepared better', 'we would have won the contract'],
          correct_answer: 'If we had prepared better we would have won the contract',
          explanation_vi: 'If + had + PII, would have + PII.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'She _____ the flight if her taxi had not been delayed in traffic.',
        question_text_vi: 'Cô ấy đã không bị lỡ chuyến bay nếu taxi của cô không bị kẹt xe.',
        question_data: {
          options: [
            { key: 'A', text: "wouldn't miss", is_correct: false },
            { key: 'B', text: "wouldn't have missed", is_correct: true },
            { key: 'C', text: "didn't miss", is_correct: false },
            { key: 'D', text: "won't have missed", is_correct: false },
          ],
          explanation_vi: 'Điều kiện loại 3 ở dạng phủ định: wouldn\'t have + PII.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'If you _____ (study) medical science at university, you would be a doctor today.',
        question_text_vi: 'Nếu bạn đã học ngành y ở trường đại học, thì hôm nay bạn đã là bác sĩ rồi.',
        question_data: {
          correct_answer: 'had studied',
          alternative_answers: ['had studied'],
          explanation_vi: 'Mệnh đề If điều kiện hỗn hợp chỉ quá khứ: "had studied".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CONDITIONALS',
        question_text_en: 'called the police / had heard the alarm / I / would have / If I',
        question_text_vi: 'Sắp xếp thành câu điều kiện loại 3.',
        question_data: {
          ordering_items: ['If I had heard the alarm', 'I would have called the police'],
          correct_answer: 'If I had heard the alarm I would have called the police',
          explanation_vi: 'If I had heard the alarm I would have called the police.',
        }
      },
    ]
  },

  // 3. PHRASAL VERBS SYNTACTIC STRUCTURE
  {
    code: 'PHRASAL_VERBS_STRUCTURE',
    name_en: 'Phrasal Verbs: Separable vs Inseparable Rules',
    name_vi: 'Quy tắc ngữ pháp Cụm động từ',
    category: 'VERB_FORMS',
    cefr_level: 'B2',
    structure_pattern: 'Verb + Pronoun + Particle (Turn it off) vs Verb + Prep + Object (Look after it)',
    description_vi: 'Quy tắc ngữ pháp về vị trí tân ngữ đại từ (it, them) đối với cụm động từ tách rời và không tách rời.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PHRASAL_VERBS',
        question_text_en: 'The music is too loud in the room. Could you please _____?',
        question_text_vi: 'Âm nhạc trong phòng to quá. Bạn có thể vặn nhỏ nó lại được không?',
        target_vocabularies: [
          { word: 'turn down', meaning_order: 1, meaning_vi: 'vặn nhỏ (âm lượng)', pos: 'phrase', ipa: '/tɜːn daʊn/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'turn down it', is_correct: false },
            { key: 'B', text: 'turn it down', is_correct: true },
            { key: 'C', text: 'it turn down', is_correct: false },
            { key: 'D', text: 'turn down them', is_correct: false },
          ],
          explanation_vi: 'Với cụm động từ tách rời (separable phrasal verbs), nếu tân ngữ là đại từ ("it"), đại từ BẮT BUỘC phải đứng giữa: "turn it down".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PHRASAL_VERBS',
        question_text_en: 'My cat is sick, so I need to stay home and look _____ (prep) it.',
        question_text_vi: 'Mèo của tôi bị ốm, nên tôi cần ở nhà và chăm sóc nó.',
        target_vocabularies: [
          { word: 'look after', meaning_order: 1, meaning_vi: 'chăm sóc, trông nom', pos: 'phrase', ipa: '/lʊk ˈɑːf.tər/' }
        ],
        question_data: {
          correct_answer: 'after',
          alternative_answers: ['after'],
          explanation_vi: '"look after" là cụm không tách rời (inseparable), tân ngữ luôn đứng sau giới từ: "look after it".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PHRASAL_VERBS',
        question_text_en: 'before entering the room / your shoes / Take off / please',
        question_text_vi: 'Sắp xếp thành câu mệnh lệnh lịch sự.',
        question_data: {
          ordering_items: ['Please take off your shoes', 'before entering the room'],
          correct_answer: 'Please take off your shoes before entering the room',
          explanation_vi: 'Tân ngữ là danh từ ("your shoes") có thể đứng sau particle: take off your shoes.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PHRASAL_VERBS',
        question_text_en: 'I cannot attend tomorrow meeting, so we decided to _____ until next Monday.',
        question_text_vi: 'Tôi không thể tham dự cuộc họp ngày mai, vì vậy chúng tôi quyết định hoãn nó lại đến thứ Hai tuần sau.',
        target_vocabularies: [
          { word: 'put off', meaning_order: 1, meaning_vi: 'trì hoãn', pos: 'phrase', ipa: '/pʊt ɒf/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'put off it', is_correct: false },
            { key: 'B', text: 'put it off', is_correct: true },
            { key: 'C', text: 'it put off', is_correct: false },
            { key: 'D', text: 'put off', is_correct: false },
          ],
          explanation_vi: 'Đại từ tân ngữ "it" phải đứng giữa: "put it off" (hoãn nó lại).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PHRASAL_VERBS',
        question_text_en: 'We have run _____ (prep) printing paper in the office.',
        question_text_vi: 'Chúng tôi đã hết sạch giấy in trong văn phòng rồi.',
        target_vocabularies: [
          { word: 'run out of', meaning_order: 1, meaning_vi: 'hết sạch cái gì', pos: 'phrase', ipa: '/rʌn aʊt əv/' }
        ],
        question_data: {
          correct_answer: 'out of',
          alternative_answers: ['out of'],
          explanation_vi: 'Cụm động từ 3 từ: "run out of something" (hết sạch thứ gì).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PHRASAL_VERBS',
        question_text_en: 'gave / smoking / up / ten years ago / My father',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh với cụm từ "give up".',
        question_data: {
          ordering_items: ['My father', 'gave up smoking', 'ten years ago'],
          correct_answer: 'My father gave up smoking ten years ago',
          explanation_vi: 'give up + V-ing (từ bỏ làm việc gì): My father gave up smoking ten years ago.',
        }
      },
    ]
  },

  // 4. CONNECTORS PHRASAL (Despite, In spite of, Because of)
  {
    code: 'CONNECTORS_PHRASAL',
    name_en: 'Phrasal Connectors (Despite, In spite of, Because of)',
    name_vi: 'Cụm Liên từ chỉ nhượng bộ & nhân quả',
    category: 'CONNECTORS',
    cefr_level: 'B2',
    structure_pattern: 'Despite / In spite of + Noun Phrase / V-ing vs Although + Clause',
    description_vi: 'Phân biệt liên từ đi kèm mệnh đề (S + V) và cụm liên từ đi kèm cụm danh từ hoặc danh động từ (Noun / V-ing).',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CONNECTORS',
        question_text_en: '_____ the torrential rain and heavy traffic, all employees arrived on time.',
        question_text_vi: 'Mặc dù trời mưa xối xả và kẹt xe dữ dội, tất cả nhân viên đều đến đúng giờ.',
        question_data: {
          options: [
            { key: 'A', text: 'Although', is_correct: false },
            { key: 'B', text: 'Despite', is_correct: true },
            { key: 'C', text: 'Even though', is_correct: false },
            { key: 'D', text: 'Because', is_correct: false },
          ],
          explanation_vi: 'Theo sau là một cụm danh từ ("the torrential rain and heavy traffic") nên phải dùng giới từ chỉ sự nhượng bộ là "Despite" (hoặc In spite of).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CONNECTORS',
        question_text_en: 'The flight was delayed because _____ (prep) severe technical difficulties.',
        question_text_vi: 'Chuyến bay bị hoãn do sự cố kỹ thuật nghiêm trọng.',
        question_data: {
          correct_answer: 'of',
          alternative_answers: ['of'],
          explanation_vi: '"because of + Noun phrase" chỉ nguyên nhân do cái gì.',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CONNECTORS',
        question_text_en: 'the team / of limited resources / In spite / achieved the goal',
        question_text_vi: 'Sắp xếp thành câu đúng cụm từ "In spite of".',
        question_data: {
          ordering_items: ['In spite of limited resources', 'the team achieved the goal'],
          correct_answer: 'In spite of limited resources the team achieved the goal',
          explanation_vi: 'In spite of + Noun phrase, S + V.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CONNECTORS',
        question_text_en: 'He managed to complete the marathon despite _____ a minor knee injury.',
        question_text_vi: 'Anh ấy đã xoay sở hoàn thành cuộc đua marathon bất chấp việc bị chấn thương nhẹ ở đầu gối.',
        question_data: {
          options: [
            { key: 'A', text: 'having', is_correct: true },
            { key: 'B', text: 'he has', is_correct: false },
            { key: 'C', text: 'he had', is_correct: false },
            { key: 'D', text: 'of having', is_correct: false },
          ],
          explanation_vi: 'Sau "despite" là V-ing: "despite having a minor knee injury".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CONNECTORS',
        question_text_en: 'In _____ (prep) of the economic downturn, our tech firm continued to expand.',
        question_text_vi: 'Bất chấp sự suy thoái kinh tế, công ty công nghệ của chúng tôi vẫn tiếp tục mở rộng.',
        question_data: {
          correct_answer: 'spite',
          alternative_answers: ['spite'],
          explanation_vi: 'Cụm từ cố định: "In spite of + Noun phrase" (mặc dù).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CONNECTORS',
        question_text_en: 'was cancelled / The outdoor festival / due to bad weather',
        question_text_vi: 'Sắp xếp thành câu chỉ nguyên nhân với "due to".',
        question_data: {
          ordering_items: ['The outdoor festival was cancelled', 'due to bad weather'],
          correct_answer: 'The outdoor festival was cancelled due to bad weather',
          explanation_vi: 'S + was cancelled + due to + Noun phrase.',
        }
      },
    ]
  },

  // 5. FIXED PREPOSITIONAL PHRASES
  {
    code: 'FIXED_PREPOSITIONAL_PHRASES',
    name_en: 'Fixed Idiomatic Prepositional Phrases',
    name_vi: 'Cụm Giới từ cố định chức năng',
    category: 'PREPOSITIONS',
    cefr_level: 'B2',
    structure_pattern: 'Preposition + Noun (in charge of, on purpose, in advance, at risk, by accident)',
    description_vi: 'Các cụm từ bắt đầu bằng giới từ đóng vai trò như trạng ngữ hoặc bổ ngữ chỉ tình huống.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'Who is currently in charge _____ leading this software redesign team?',
        question_text_vi: 'Ai hiện đang phụ trách dẫn dắt đội ngũ tái thiết kế phần mềm này?',
        target_vocabularies: [
          { word: 'in charge of', meaning_order: 1, meaning_vi: 'phụ trách, chịu trách nhiệm', pos: 'phrase', ipa: '/ɪn tʃɑːdʒ əv/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'for', is_correct: false },
            { key: 'B', text: 'of', is_correct: true },
            { key: 'C', text: 'with', is_correct: false },
            { key: 'D', text: 'about', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "in charge of + N/V-ing" (phụ trách điều gì).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'You should book your hotel reservation well in _____ (advance/advancing) to get discounts.',
        question_text_vi: 'Bạn nên đặt phòng khách sạn trước từ sớm để nhận được giảm giá.',
        target_vocabularies: [
          { word: 'in advance', meaning_order: 1, meaning_vi: 'trước, từ sớm', pos: 'phrase', ipa: '/ɪn ədˈvɑːns/' }
        ],
        question_data: {
          correct_answer: 'advance',
          alternative_answers: ['advance'],
          explanation_vi: 'Cụm cố định: "in advance" (trước).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'Without prompt intervention, several endangered species will be _____ risk of extinction.',
        question_text_vi: 'Nếu không can thiệp kịp thời, một số loài có nguy cơ tuyệt chủng sẽ có nguy cơ bị tuyệt diệt.',
        target_vocabularies: [
          { word: 'at risk of', meaning_order: 1, meaning_vi: 'có nguy cơ bị gì', pos: 'phrase', ipa: '/æt rɪsk əv/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'in', is_correct: false },
            { key: 'B', text: 'at', is_correct: true },
            { key: 'C', text: 'under', is_correct: false },
            { key: 'D', text: 'with', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "at risk of something" (gặp nguy cơ).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'by accident / deleted the database file / He / while updating the system',
        question_text_vi: 'Sắp xếp câu chứa cụm từ "by accident".',
        question_data: {
          ordering_items: ['He deleted the database file by accident', 'while updating the system'],
          correct_answer: 'He deleted the database file by accident while updating the system',
          explanation_vi: '"by accident" (tình cờ, vô tình).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'The elevator is currently _____ (prep) of order for routine maintenance.',
        question_text_vi: 'Thang máy hiện đang hỏng / ngừng hoạt động để bảo trì định kỳ.',
        target_vocabularies: [
          { word: 'out of order', meaning_order: 1, meaning_vi: 'bị hỏng, ngừng hoạt động', pos: 'phrase', ipa: '/aʊt əv ˈɔː.dər/' }
        ],
        question_data: {
          correct_answer: 'out',
          alternative_answers: ['out'],
          explanation_vi: 'Cụm cố định: "out of order" (hỏng hóc, không hoạt động).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'on behalf of / the entire management board / I am speaking',
        question_text_vi: 'Sắp xếp câu chứa cụm từ "on behalf of".',
        question_data: {
          ordering_items: ['I am speaking', 'on behalf of the entire management board'],
          correct_answer: 'I am speaking on behalf of the entire management board',
          explanation_vi: '"on behalf of somebody" (thay mặt ai đó).',
        }
      },
    ]
  },

  // 6. REDUCED RELATIVE CLAUSES AND PARTICIPIAL PHRASES
  {
    code: 'REDUCED_RELATIVE_CLAUSES',
    name_en: 'Reduced Relative Clauses & Participial Phrases',
    name_vi: 'Rút gọn mệnh đề quan hệ & Cụm phân từ',
    category: 'RELATIVE_CLAUSES',
    cefr_level: 'B2',
    structure_pattern: 'Noun + V-ing (chủ động) | Noun + V3/ed (bị động)',
    description_vi: 'Rút gọn đại từ quan hệ và động từ to be, thay thế bằng cụm hiện tại phân từ (-ing) hoặc quá khứ phân từ (-ed).',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'The keynote speaker _____ next to the company CEO is a Nobel laureate.',
        question_text_vi: 'Diễn giả chính đang ngồi cạnh CEO của công ty là một người từng đoạt giải Nobel.',
        question_data: {
          options: [
            { key: 'A', text: 'sit', is_correct: false },
            { key: 'B', text: 'sitting', is_correct: true },
            { key: 'C', text: 'sat', is_correct: false },
            { key: 'D', text: 'is sitting', is_correct: false },
          ],
          explanation_vi: 'Rút gọn mệnh đề quan hệ chủ động ("who is sitting" -> "sitting").',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'Goods _____ (damage) during transit will be replaced free of charge.',
        question_text_vi: 'Hàng hóa bị hư hỏng trong quá trình vận chuyển sẽ được thay thế miễn phí.',
        question_data: {
          correct_answer: 'damaged',
          alternative_answers: ['damaged'],
          explanation_vi: 'Rút gọn mệnh đề quan hệ bị động ("which are damaged" -> "damaged").',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'in international commerce / interested / Students / should take this course',
        question_text_vi: 'Sắp xếp thành câu chứa cụm phân từ rút gọn.',
        question_data: {
          ordering_items: ['Students interested in international commerce', 'should take this course'],
          correct_answer: 'Students interested in international commerce should take this course',
          explanation_vi: 'Students (who are) interested in international commerce should take this course.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'The scientific paper _____ by Dr. Smith has sparked intense debate.',
        question_text_vi: 'Bài báo khoa học được viết bởi Tiến sĩ Smith đã làm dấy lên cuộc tranh luận sôi nổi.',
        question_data: {
          options: [
            { key: 'A', text: 'writing', is_correct: false },
            { key: 'B', text: 'written', is_correct: true },
            { key: 'C', text: 'wrote', is_correct: false },
            { key: 'D', text: 'writes', is_correct: false },
          ],
          explanation_vi: 'Rút gọn bị động của "which was written" -> "written".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'Anyone _____ (require) further information should contact our customer desk.',
        question_text_vi: 'Bất cứ ai cần thêm thông tin nên liên hệ với bàn tiếp tân khách hàng của chúng tôi.',
        question_data: {
          correct_answer: 'requiring',
          alternative_answers: ['requiring'],
          explanation_vi: 'Rút gọn chủ động của "who requires" -> "requiring".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'RELATIVE_CLAUSES',
        question_text_en: 'exceeds expectations / The revenue generated / by this campaign',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['The revenue generated by this campaign', 'exceeds expectations'],
          correct_answer: 'The revenue generated by this campaign exceeds expectations',
          explanation_vi: 'The revenue (which is) generated by this campaign exceeds expectations.',
        }
      },
    ]
  },

  // 7. PAST PERFECT CONTINUOUS TENSE
  {
    code: 'TENSES_PAST_PERFECT_CONTINUOUS',
    name_en: 'Past Perfect Continuous Tense',
    name_vi: 'Thì Quá khứ hoàn thành tiếp diễn',
    category: 'TENSES',
    cefr_level: 'B2',
    structure_pattern: 'S + had been + V-ing | for / since / before + Past Simple',
    description_vi: 'Nhấn mạnh tính liên tục kéo dài của một hành động đã diễn ra trước một thời điểm hoặc một hành động khác trong quá khứ.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'He was out of breath when he arrived because he _____ for the connecting shuttle bus.',
        question_text_vi: 'Anh ấy thở không ra hơi khi đến nơi vì anh ấy đã chạy thục mạng để kịp chuyến xe buýt trung chuyển.',
        question_data: {
          options: [
            { key: 'A', text: 'ran', is_correct: false },
            { key: 'B', text: 'had been running', is_correct: true },
            { key: 'C', text: 'has been running', is_correct: false },
            { key: 'D', text: 'was run', is_correct: false },
          ],
          explanation_vi: 'Hành động chạy diễn ra liên tục trước thời điểm đến ("arrived") trong quá khứ và để lại dấu hiệu thể chất ("out of breath") -> Quá khứ hoàn thành tiếp diễn.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'The ground was soaked because it had _____ raining torrentially throughout the night.',
        question_text_vi: 'Mặt đất sũng nước vì trời đã mưa xối xả suốt cả đêm.',
        target_vocabularies: [
          { word: 'torrentially', meaning_order: 1, meaning_vi: 'xối xả, cuồn cuộn', pos: 'adv', ipa: '/təˈren.ʃəl.i/' }
        ],
        question_data: {
          correct_answer: 'been',
          alternative_answers: ['been'],
          explanation_vi: 'Cấu trúc Quá khứ hoàn thành tiếp diễn: S + had + been + V-ing -> điền "been".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'They _____ for more than six months before they finally secured investor backing.',
        question_text_vi: 'Họ đã phát triển nguyên mẫu sản phẩm hơn sáu tháng trước khi cuối cùng nhận được vốn đầu tư.',
        question_data: {
          options: [
            { key: 'A', text: 'had been developing the prototype', is_correct: true },
            { key: 'B', text: 'have developed the prototype', is_correct: false },
            { key: 'C', text: 'developed the prototype', is_correct: false },
            { key: 'D', text: 'were developing the prototype', is_correct: false },
          ],
          explanation_vi: 'Nhấn mạnh quá trình phát triển liên tục kéo dài 6 tháng trước một mốc quá khứ ("secured") -> "had been developing the prototype".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'before the breakthrough occurred / had been conducting / The research team / experiments for years',
        question_text_vi: 'Sắp xếp câu thì Quá khứ hoàn thành tiếp diễn.',
        question_data: {
          ordering_items: ['The research team had been conducting experiments for years', 'before the breakthrough occurred'],
          correct_answer: 'The research team had been conducting experiments for years before the breakthrough occurred',
          explanation_vi: 'Cấu trúc: S + had been conducting + O + before + Clause(past).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'How long had you _____ (wait) in the terminal before the announcement was made?',
        question_text_vi: 'Bạn đã đợi ở nhà ga bao lâu trước khi thông báo được phát đi?',
        question_data: {
          correct_answer: 'been waiting',
          alternative_answers: ['been waiting'],
          explanation_vi: 'Câu hỏi thì Quá khứ hoàn thành tiếp diễn: How long + had + you + been waiting...?',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'had been driving / fell asleep at the wheel / for eight hours / The truck driver / before he',
        question_text_vi: 'Sắp xếp câu Quá khứ hoàn thành tiếp diễn.',
        question_data: {
          ordering_items: ['The truck driver had been driving for eight hours', 'before he fell asleep at the wheel'],
          correct_answer: 'The truck driver had been driving for eight hours before he fell asleep at the wheel',
          explanation_vi: 'Diễn tả hành động lái xe liên tục 8 tiếng trước khi ngủ gật: had been driving... before he fell asleep.',
        }
      },
    ]
  },

  // 8. FUTURE CONTINUOUS TENSE
  {
    code: 'TENSES_FUTURE_CONTINUOUS',
    name_en: 'Future Continuous Tense',
    name_vi: 'Thì Tương lai tiếp diễn',
    category: 'TENSES',
    cefr_level: 'B2',
    structure_pattern: 'S + will be + V-ing | at this time tomorrow / this time next week',
    description_vi: 'Diễn tả hành động đang diễn ra tại một thời điểm xác định cụ thể trong tương lai.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'This time tomorrow, we _____ over the Pacific Ocean on our flight to San Francisco.',
        question_text_vi: 'Vào giờ này ngày mai, chúng tôi sẽ đang bay qua Thái Bình Dương trên chuyến bay tới San Francisco.',
        question_data: {
          options: [
            { key: 'A', text: 'fly', is_correct: false },
            { key: 'B', text: 'will be flying', is_correct: true },
            { key: 'C', text: 'will have flown', is_correct: false },
            { key: 'D', text: 'are flown', is_correct: false },
          ],
          explanation_vi: 'Mốc thời gian cụ thể trong tương lai ("This time tomorrow") đòi hỏi thì Tương lai tiếp diễn: "will be flying".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'Please don\'t phone between 2 PM and 4 PM because I _____ (conduct) an executive briefing.',
        question_text_vi: 'Xin đừng gọi điện từ 2 giờ đến 4 giờ chiều vì lúc đó tôi sẽ đang chủ trì một cuộc họp ban điều hành.',
        question_data: {
          correct_answer: 'will be conducting',
          alternative_answers: ['will be conducting'],
          explanation_vi: 'Hành động đang diễn ra trong một khoảng thời gian xác định ở tương lai: "will be conducting".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'Next Monday morning, the delegates _____ the opening remarks at the global symposium.',
        question_text_vi: 'Sáng thứ Hai tuần tới, các đại biểu sẽ đang lắng nghe bài phát biểu khai mạc tại hội nghị chuyên đề toàn cầu.',
        question_data: {
          options: [
            { key: 'A', text: 'will be listening to', is_correct: true },
            { key: 'B', text: 'listened to', is_correct: false },
            { key: 'C', text: 'have listened to', is_correct: false },
            { key: 'D', text: 'are listened to', is_correct: false },
          ],
          explanation_vi: 'Thời điểm cụ thể trong tương lai ("Next Monday morning") dùng Tương lai tiếp diễn: "will be listening to".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'will be negotiating / The diplomatic delegation / at the summit / new terms',
        question_text_vi: 'Sắp xếp câu thì Tương lai tiếp diễn.',
        question_data: {
          ordering_items: ['The diplomatic delegation will be negotiating', 'new terms at the summit'],
          correct_answer: 'The diplomatic delegation will be negotiating new terms at the summit',
          explanation_vi: 'S + will be negotiating + O + at the summit.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'Will you _____ using the company vehicle later this afternoon?',
        question_text_vi: 'Chiều nay bạn có đang dùng xe của công ty không? (Hỏi lịch sự về kế hoạch)',
        question_data: {
          correct_answer: 'be',
          alternative_answers: ['be'],
          explanation_vi: 'Cấu trúc hỏi lịch sự thì Tương lai tiếp diễn: Will + you + be + V-ing -> điền "be".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'celebrating their twentieth anniversary / will be / in Hawaii / The couple',
        question_text_vi: 'Sắp xếp câu thì Tương lai tiếp diễn.',
        question_data: {
          ordering_items: ['The couple will be celebrating', 'their twentieth anniversary in Hawaii'],
          correct_answer: 'The couple will be celebrating their twentieth anniversary in Hawaii',
          explanation_vi: 'S + will be celebrating + O.',
        }
      },
    ]
  },

  // 9. FUTURE PERFECT SIMPLE TENSE
  {
    code: 'TENSES_FUTURE_PERFECT',
    name_en: 'Future Perfect Simple Tense',
    name_vi: 'Thì Tương lai hoàn thành',
    category: 'TENSES',
    cefr_level: 'B2',
    structure_pattern: 'S + will have + V3/ed | By the end of... / By the time + Present Simple',
    description_vi: 'Diễn tả hành động sẽ hoàn thành trước một thời điểm hoặc trước một hành động khác trong tương lai.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'By the time the new CEO takes office next month, the audit committee _____ the financial review.',
        question_text_vi: 'Trước khi Giám đốc điều hành mới nhậm chức vào tháng tới, ủy ban kiểm toán sẽ hoàn thành xong việc đánh giá tài chính.',
        question_data: {
          options: [
            { key: 'A', text: 'will complete', is_correct: false },
            { key: 'B', text: 'will have completed', is_correct: true },
            { key: 'C', text: 'completes', is_correct: false },
            { key: 'D', text: 'has completed', is_correct: false },
          ],
          explanation_vi: '"By the time + S + V(present)" chỉ mốc kết thúc trong tương lai, mệnh đề chính chia Tương lai hoàn thành: "will have completed".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'By the end of this fiscal year, our enterprise will _____ opened five new regional branches.',
        question_text_vi: 'Tính đến cuối năm tài chính này, doanh nghiệp của chúng tôi sẽ đã khai trương năm chi nhánh khu vực mới.',
        target_vocabularies: [
          { word: 'fiscal year', meaning_order: 1, meaning_vi: 'năm tài chính', pos: 'phrase', ipa: '/ˈfɪs.kəl jɪər/' }
        ],
        question_data: {
          correct_answer: 'have',
          alternative_answers: ['have'],
          explanation_vi: 'Cấu trúc thì Tương lai hoàn thành: S + will + have + V3/ed -> điền "have".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'Do not worry about the project deadline; we _____ all deliverables before Friday afternoon.',
        question_text_vi: 'Đừng lo lắng về thời hạn dự án; chúng tôi sẽ hoàn thành toàn bộ các hạng mục bàn giao trước chiều thứ Sáu.',
        target_vocabularies: [
          { word: 'deliverable', meaning_order: 1, meaning_vi: 'sản phẩm/hạng mục bàn giao', pos: 'noun', ipa: '/dɪˈlɪv.ər.ə.bəl/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'will have finalized', is_correct: true },
            { key: 'B', text: 'finalized', is_correct: false },
            { key: 'C', text: 'are finalizing', is_correct: false },
            { key: 'D', text: 'have finalized', is_correct: false },
          ],
          explanation_vi: 'Có mốc thời gian "before Friday afternoon", hành động sẽ hoàn tất trước mốc đó -> "will have finalized".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'will have surpassed / By 2030, / renewable energy generation / coal consumption',
        question_text_vi: 'Sắp xếp câu Tương lai hoàn thành.',
        question_data: {
          ordering_items: ['By 2030, renewable energy generation', 'will have surpassed', 'coal consumption'],
          correct_answer: 'By 2030, renewable energy generation will have surpassed coal consumption',
          explanation_vi: 'By + future year, S + will have surpassed + O.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'The construction contractors will have _____ (finish) the foundation before the rainy season arrives.',
        question_text_vi: 'Các nhà thầu xây dựng sẽ hoàn thành xong phần móng trước khi mùa mưa ập đến.',
        question_data: {
          correct_answer: 'finished',
          alternative_answers: ['finished'],
          explanation_vi: 'Dạng V3 của finish trong cấu trúc Tương lai hoàn thành: will have finished.',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'will have lived / in Melbourne / for a decade / By next December, they',
        question_text_vi: 'Sắp xếp câu Tương lai hoàn thành.',
        question_data: {
          ordering_items: ['By next December, they will have lived', 'in Melbourne for a decade'],
          correct_answer: 'By next December, they will have lived in Melbourne for a decade',
          explanation_vi: 'By next December, S + will have lived + prep phrase.',
        }
      },
    ]
  },

  // 10. FUTURE PERFECT CONTINUOUS TENSE
  {
    code: 'TENSES_FUTURE_PERFECT_CONTINUOUS',
    name_en: 'Future Perfect Continuous Tense',
    name_vi: 'Thì Tương lai hoàn thành tiếp diễn',
    category: 'TENSES',
    cefr_level: 'B2',
    structure_pattern: 'S + will have been + V-ing | By [future time] + for [duration]',
    description_vi: 'Nhấn mạnh khoảng thời gian kéo dài liên tục của một hành động tính tới một thời điểm xác định trong tương lai.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'By midnight tonight, the rescue team _____ for survivors for forty-eight consecutive hours.',
        question_text_vi: 'Tính đến nửa đêm nay, đội cứu hộ sẽ đã và đang tìm kiếm những người sống sót trong 48 giờ liên tục.',
        target_vocabularies: [
          { word: 'consecutive', meaning_order: 1, meaning_vi: 'liên tiếp, liền kề', pos: 'adj', ipa: '/kənˈsek.jə.tɪv/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'will search', is_correct: false },
            { key: 'B', text: 'will have been searching', is_correct: true },
            { key: 'C', text: 'searched', is_correct: false },
            { key: 'D', text: 'are searching', is_correct: false },
          ],
          explanation_vi: 'Kết hợp mốc tương lai "By midnight tonight" và khoảng thời gian liên tục "for forty-eight consecutive hours" -> Tương lai hoàn thành tiếp diễn.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'When she retires next spring, Professor Adams will have _____ teaching biochemistry for thirty-five years.',
        question_text_vi: 'Khi nghỉ hưu vào mùa xuân tới, Giáo sư Adams sẽ đã và đang giảng dạy môn hóa sinh được ba mươi lăm năm.',
        question_data: {
          correct_answer: 'been',
          alternative_answers: ['been'],
          explanation_vi: 'Cấu trúc Tương lai hoàn thành tiếp diễn: will have been + V-ing -> điền "been".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'In November, we _____ on this artificial intelligence model for exactly two years.',
        question_text_vi: 'Vào tháng Mười Một, chúng tôi sẽ đã làm việc trên mô hình trí tuệ nhân tạo này tròn đúng hai năm.',
        question_data: {
          options: [
            { key: 'A', text: 'will have been working', is_correct: true },
            { key: 'B', text: 'have worked', is_correct: false },
            { key: 'C', text: 'will work', is_correct: false },
            { key: 'D', text: 'are working', is_correct: false },
          ],
          explanation_vi: 'Nhấn mạnh tính liên tục của hành động kéo dài đến một mốc trong tương lai ("In November... for two years") -> "will have been working".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'will have been running / By the time he finishes / for nearly four hours / the marathon, he',
        question_text_vi: 'Sắp xếp câu thì Tương lai hoàn thành tiếp diễn.',
        question_data: {
          ordering_items: ['By the time he finishes the marathon,', 'he will have been running', 'for nearly four hours'],
          correct_answer: 'By the time he finishes the marathon, he will have been running for nearly four hours',
          explanation_vi: 'Mệnh đề By the time + Present simple, S + will have been running + for duration.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'By 6 PM, the programmers will have been _____ (code) without a break for eight hours.',
        question_text_vi: 'Đến 6 giờ chiều, các lập trình viên sẽ đã lập trình liên tục không nghỉ suốt tám tiếng.',
        question_data: {
          correct_answer: 'coding',
          alternative_answers: ['coding'],
          explanation_vi: 'Dạng V-ing của code sau will have been: "coding".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'will have been negotiating / By next week, the diplomats / for an entire month / the peace pact',
        question_text_vi: 'Sắp xếp câu Tương lai hoàn thành tiếp diễn.',
        question_data: {
          ordering_items: ['By next week, the diplomats will have been negotiating', 'the peace pact for an entire month'],
          correct_answer: 'By next week, the diplomats will have been negotiating the peace pact for an entire month',
          explanation_vi: 'Trật tự: By next week, S + will have been negotiating + O + for duration.',
        }
      },
    ]
  },

  // 11. WISHES AND IF ONLY
  {
    code: 'WISH_AND_IF_ONLY',
    name_en: 'Wishes and Regrets (Wish & If Only)',
    name_vi: 'Cấu trúc Câu ước (Wish / If only)',
    category: 'SUBJUNCTIVE_STRUCTURES',
    cefr_level: 'B2',
    structure_pattern: 'Wish + Past Simple (hiện tại) | Wish + Past Perfect (quá khứ) | Wish + would (phàn nàn)',
    description_vi: 'Bày tỏ mong muốn trái ngược với thực tế ở hiện tại, sự nuối tiếc về một hành động trong quá khứ hoặc phàn nàn về tương lai.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SUBJUNCTIVE_STRUCTURES',
        question_text_en: 'I wish I _____ more time to devote to personal professional development right now.',
        question_text_vi: 'Tôi ước gì lúc này mình có nhiều thời gian hơn để dành cho việc phát triển chuyên môn cá nhân.',
        question_data: {
          options: [
            { key: 'A', text: 'have', is_correct: false },
            { key: 'B', text: 'had', is_correct: true },
            { key: 'C', text: 'had had', is_correct: false },
            { key: 'D', text: 'will have', is_correct: false },
          ],
          explanation_vi: 'Ước muốn trái ngược với thực tế ở hiện tại ("right now"): S + wish + S + V2/ed -> "had".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'SUBJUNCTIVE_STRUCTURES',
        question_text_en: 'If only we _____ (consult) the legal department before signing that ambiguous contract!',
        question_text_vi: 'Giá như chúng ta đã tham vấn bộ phận pháp lý trước khi ký hợp đồng mập mờ đó!',
        target_vocabularies: [
          { word: 'ambiguous', meaning_order: 1, meaning_vi: 'mơ hồ, mập mờ, đa nghĩa', pos: 'adj', ipa: '/æmˈbɪɡ.ju.əs/' }
        ],
        question_data: {
          correct_answer: 'had consulted',
          alternative_answers: ['had consulted'],
          explanation_vi: 'Nuối tiếc về một hành động trong quá khứ ("before signing"): If only + S + had + V3/ed -> "had consulted".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SUBJUNCTIVE_STRUCTURES',
        question_text_en: 'The manager wishes the junior staff _____ making that repetitive formatting mistake in client reports.',
        question_text_vi: 'Người quản lý ước gì các nhân viên mới thôi lặp lại lỗi định dạng đó trong các báo cáo gửi khách hàng.',
        question_data: {
          options: [
            { key: 'A', text: 'would stop', is_correct: true },
            { key: 'B', text: 'stop', is_correct: false },
            { key: 'C', text: 'will stop', is_correct: false },
            { key: 'D', text: 'have stopped', is_correct: false },
          ],
          explanation_vi: 'Bày tỏ sự phàn nàn, khó chịu và muốn ai đó thay đổi hành vi trong tương lai: S + wish + S + would + V_inf -> "would stop".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'SUBJUNCTIVE_STRUCTURES',
        question_text_en: 'he were more receptive / The supervisor wishes / to constructive feedback',
        question_text_vi: 'Sắp xếp câu ước ở hiện tại.',
        question_data: {
          ordering_items: ['The supervisor wishes', 'he were more receptive to constructive feedback'],
          correct_answer: 'The supervisor wishes he were more receptive to constructive feedback',
          explanation_vi: 'Câu ước hiện tại với to be dùng "were": S + wishes + S + were + adj.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'SUBJUNCTIVE_STRUCTURES',
        question_text_en: 'If only I had _____ (know) about the severe flight disruption earlier!',
        question_text_vi: 'Giá như tôi đã biết về sự gián đoạn chuyến bay nghiêm trọng sớm hơn!',
        question_data: {
          correct_answer: 'known',
          alternative_answers: ['known'],
          explanation_vi: 'Cấu trúc ước quá khứ: If only + S + had + V3 (known).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'SUBJUNCTIVE_STRUCTURES',
        question_text_en: 'we hadn\'t declined / the investment opportunity / We all wish / last year',
        question_text_vi: 'Sắp xếp câu ước nuối tiếc quá khứ.',
        question_data: {
          ordering_items: ['We all wish', 'we hadn\'t declined the investment opportunity', 'last year'],
          correct_answer: 'We all wish we hadn\'t declined the investment opportunity last year',
          explanation_vi: 'S + wish + S + hadn\'t + V3 + time in past.',
        }
      },
    ]
  },

  // 12. CAUSATIVE FORMS AND ADVANCED PASSIVE
  {
    code: 'CAUSATIVE_AND_ADVANCED_PASSIVE',
    name_en: 'Causative Forms and Advanced Passive Structures',
    name_vi: 'Thể Sai khiến & Cấu trúc Bị động nâng cao',
    category: 'PASSIVE_VOICE',
    cefr_level: 'B2',
    structure_pattern: 'Have/Get sth done | Have sb do sth / Get sb to do sth | It is reported/believed that...',
    description_vi: 'Cấu trúc nhờ vả, sai khiến ai đó làm gì và câu bị động khách quan/tường thuật trong văn phong trang trọng.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'We need to have our corporate financial statements _____ by a certified external auditor.',
        question_text_vi: 'Chúng ta cần phải cho báo cáo tài chính doanh nghiệp được kiểm toán bởi kiểm toán viên độc lập được chứng nhận.',
        question_data: {
          options: [
            { key: 'A', text: 'audit', is_correct: false },
            { key: 'B', text: 'audited', is_correct: true },
            { key: 'C', text: 'auditing', is_correct: false },
            { key: 'D', text: 'to audit', is_correct: false },
          ],
          explanation_vi: 'Cấu trúc thể sai khiến bị động: "have + something + V3/ed" -> "have our statements audited".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'She finally managed to get the technician _____ (repair) the enterprise server network.',
        question_text_vi: 'Cuối cùng cô ấy cũng thuyết phục được kỹ thuật viên sửa chữa mạng máy chủ doanh nghiệp.',
        question_data: {
          correct_answer: 'to repair',
          alternative_answers: ['to repair'],
          explanation_vi: 'Cấu trúc sai khiến chủ động với Get: "get + somebody + to-V" -> "to repair".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'The prime minister is widely believed _____ the resignation proposal next week.',
        question_text_vi: 'Thủ tướng được nhiều người tin rằng sẽ đệ đơn từ chức vào tuần tới.',
        question_data: {
          options: [
            { key: 'A', text: 'to submit', is_correct: true },
            { key: 'B', text: 'submitting', is_correct: false },
            { key: 'C', text: 'submitted', is_correct: false },
            { key: 'D', text: 'submits', is_correct: false },
          ],
          explanation_vi: 'Bị động khách quan với động từ chỉ quan điểm, phán đoán: "S + is believed + to-V" -> "to submit".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'It is reported that / has achievedRecord profits / the technology conglomerate / this quarter',
        question_text_vi: 'Sắp xếp câu bị động khách quan với It is reported that.',
        question_data: {
          ordering_items: ['It is reported that', 'the technology conglomerate has achieved', 'record profits this quarter'],
          correct_answer: 'It is reported that the technology conglomerate has achieved record profits this quarter',
          explanation_vi: 'Cấu trúc impersonal passive: It is reported that + Clause.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'The director had his executive assistant _____ (draft) the urgent press release.',
        question_text_vi: 'Giám đốc đã bảo trợ lý điều hành của mình soạn thảo bản thông cáo báo chí khẩn cấp.',
        question_data: {
          correct_answer: 'draft',
          alternative_answers: ['draft'],
          explanation_vi: 'Cấu trúc sai khiến chủ động với Have: "have + somebody + V(bare)" -> "draft".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PASSIVE_VOICE',
        question_text_en: 'their office air conditioning / had / The company / serviced before summer',
        question_text_vi: 'Sắp xếp câu thể sai khiến bị động.',
        question_data: {
          ordering_items: ['The company had their office air conditioning', 'serviced before summer'],
          correct_answer: 'The company had their office air conditioning serviced before summer',
          explanation_vi: 'S + had + sth + serviced (V3) + time.',
        }
      },
    ]
  },

  // 13. MODAL VERBS IN THE PAST (PAST DEDUCTION & REGRETS)
  {
    code: 'MODAL_PERFECT_PAST',
    name_en: 'Modal Verbs in the Past (Deduction & Regret)',
    name_vi: 'Động từ khuyết thiếu trong Quá khứ (Suy đoán & Nuối tiếc)',
    category: 'MODALS',
    cefr_level: 'B2',
    structure_pattern: 'must have + V3 | can\'t have + V3 | should have + V3 | could have + V3',
    description_vi: 'Đưa ra suy đoán logic có căn cứ hoặc bày tỏ sự nuối tiếc, chỉ trích đối với hành động đã diễn ra trong quá khứ.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MODALS',
        question_text_en: 'The streets were completely white this morning; it _____ heavily overnight.',
        question_text_vi: 'Đường phố trắng xóa sáng nay; chắc hẳn trời đã có tuyết rơi rất dày trong đêm.',
        question_data: {
          options: [
            { key: 'A', text: 'must have snowed', is_correct: true },
            { key: 'B', text: 'should have snowed', is_correct: false },
            { key: 'C', text: 'could snow', is_correct: false },
            { key: 'D', text: 'can\'t have snowed', is_correct: false },
          ],
          explanation_vi: 'Suy đoán quá khứ chắc chắn dựa trên bằng chứng hiển nhiên ("streets were white") -> "must have snowed".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'MODALS',
        question_text_en: 'You _____ (should / back up) your research data before formatting the drive; now everything is lost!',
        question_text_vi: 'Lẽ ra bạn nên sao lưu dữ liệu nghiên cứu của mình trước khi định dạng ổ đĩa; giờ thì mất sạch mọi thứ rồi!',
        question_data: {
          correct_answer: 'should have backed up',
          alternative_answers: ['should have backed up'],
          explanation_vi: 'Bày tỏ sự chỉ trích hoặc nuối tiếc về một việc đáng lẽ phải làm trong quá khứ: "should have + V3" -> "should have backed up".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'MODALS',
        question_text_en: 'He _____ the confidential email because he was on an overseas flight without internet access.',
        question_text_vi: 'Anh ấy không thể nào đã gửi email mật đó vì lúc ấy anh đang trên chuyến bay quốc tế không có internet.',
        question_data: {
          options: [
            { key: 'A', text: 'can\'t have sent', is_correct: true },
            { key: 'B', text: 'must have sent', is_correct: false },
            { key: 'C', text: 'should have sent', is_correct: false },
            { key: 'D', text: 'might have sent', is_correct: false },
          ],
          explanation_vi: 'Suy đoán quá khứ mang tính phủ định chắc chắn (điều đó không thể nào xảy ra) -> "can\'t have sent".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'MODALS',
        question_text_en: 'the security protocol / followed / The administrator / should have / strictly',
        question_text_vi: 'Sắp xếp câu chỉ trích quá khứ với should have.',
        question_data: {
          ordering_items: ['The administrator should have strictly followed', 'the security protocol'],
          correct_answer: 'The administrator should have strictly followed the security protocol',
          explanation_vi: 'S + should have + adv + V3 + O.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'MODALS',
        question_text_en: 'She _____ have forgotten the appointment; she noted it down in her planner twice.',
        question_text_vi: 'Cô ấy không thể nào quên cuộc hẹn được; cô ấy đã ghi chú vào sổ tay tới hai lần.',
        question_data: {
          correct_answer: 'couldn\'t',
          alternative_answers: ['couldn\'t', 'can\'t'],
          explanation_vi: 'Suy đoán phủ định mạnh mẽ trong quá khứ: couldn\'t have forgotten.',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'MODALS',
        question_text_en: 'without GPS guidance / must have lost / in the dense fog / They / their way',
        question_text_vi: 'Sắp xếp câu suy đoán quá khứ với must have.',
        question_data: {
          ordering_items: ['They must have lost their way', 'in the dense fog without GPS guidance'],
          correct_answer: 'They must have lost their way in the dense fog without GPS guidance',
          explanation_vi: 'S + must have + V3 (lost) + O + prep phrases.',
        }
      },
    ]
  },
];

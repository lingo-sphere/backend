import { SeedTopic } from './types';

export const A1_TOPICS: SeedTopic[] = [
  // 1. VERB TO BE
  {
    code: 'VERB_TO_BE',
    name_en: 'Verb To Be (am / is / are)',
    name_vi: 'Động từ To Be',
    category: 'WORD_CLASSES',
    cefr_level: 'A1',
    structure_pattern: 'S + am/is/are + Noun/Adj | Am/Is/Are + S + ...?',
    description_vi: 'Động từ to be diễn tả danh tính, trạng thái, nghề nghiệp và vị trí ở hiện tại.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_FORMS',
        question_text_en: 'My parents _____ both teachers at a local secondary school.',
        question_text_vi: 'Bố mẹ tôi đều là giáo viên tại một trường cấp hai địa phương.',
        target_vocabularies: [
          { word: 'teacher', meaning_order: 1, meaning_vi: 'giáo viên', pos: 'noun', ipa: '/ˈtiː.tʃər/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'is', is_correct: false },
            { key: 'B', text: 'are', is_correct: true },
            { key: 'C', text: 'am', is_correct: false },
            { key: 'D', text: 'be', is_correct: false },
          ],
          explanation_vi: 'Chủ ngữ "My parents" là danh từ số nhiều (họ - they) nên dùng động từ to be là "are".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'VERB_FORMS',
        question_text_en: 'She _____ (be) very happy with her new job.',
        question_text_vi: 'Cô ấy rất hài lòng với công việc mới của mình.',
        target_vocabularies: [
          { word: 'happy', meaning_order: 1, meaning_vi: 'vui vẻ, hạnh phúc', pos: 'adj', ipa: '/ˈhæp.i/' }
        ],
        question_data: {
          correct_answer: 'is',
          alternative_answers: ['is'],
          explanation_vi: 'Chủ ngữ "She" là ngôi thứ 3 số ít nên động từ to be ở hiện tại là "is".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'SENTENCE_STRUCTURE',
        question_text_en: 'very / today / busy / is / The manager',
        question_text_vi: 'Sắp xếp các từ thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['The manager', 'is', 'very busy', 'today'],
          correct_answer: 'The manager is very busy today',
          explanation_vi: 'Cấu trúc câu khẳng định với to be: S (The manager) + is + Adj (very busy) + Time (today).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'VERB_FORMS',
        question_text_en: '_____ your sister at home right now?',
        question_text_vi: 'Em gái của bạn có đang ở nhà ngay lúc này không?',
        question_data: {
          options: [
            { key: 'A', text: 'Is', is_correct: true },
            { key: 'B', text: 'Are', is_correct: false },
            { key: 'C', text: 'Do', is_correct: false },
            { key: 'D', text: 'Does', is_correct: false },
          ],
          explanation_vi: 'Câu hỏi nghi vấn với to be ngôi thứ 3 số ít "your sister" đảo "Is" lên đầu câu.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'VERB_FORMS',
        question_text_en: 'I _____ not interested in politics.',
        question_text_vi: 'Tôi không hứng thú với chính trị.',
        question_data: {
          correct_answer: 'am',
          alternative_answers: ['am'],
          explanation_vi: 'Chủ ngữ "I" luôn đi với động từ to be là "am".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'SENTENCE_STRUCTURE',
        question_text_en: 'not / We / ready / for the presentation / are',
        question_text_vi: 'Sắp xếp các từ thành câu phủ định.',
        question_data: {
          ordering_items: ['We', 'are not', 'ready', 'for the presentation'],
          correct_answer: 'We are not ready for the presentation',
          explanation_vi: 'Cấu trúc phủ định: S (We) + are not + Adj (ready) + Prep phrase (for the presentation).',
        }
      },
    ]
  },

  // 2. PRESENT SIMPLE
  {
    code: 'TENSES_PRESENT_SIMPLE',
    name_en: 'Present Simple Tense',
    name_vi: 'Thì Hiện tại đơn',
    category: 'TENSES',
    cefr_level: 'A1',
    structure_pattern: 'S + V(s/es) + O | S + do/does not + V_inf',
    description_vi: 'Diễn tả thói quen hàng ngày, sự thật hiển nhiên hoặc thời gian biểu cố định.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'My brother _____ the bus to university every morning.',
        question_text_vi: 'Anh trai tôi đón xe buýt đến trường đại học mỗi buổi sáng.',
        target_vocabularies: [
          { word: 'take the bus', meaning_order: 1, meaning_vi: 'bắt xe buýt', pos: 'phrase', ipa: '/teɪk ðə bʌs/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'take', is_correct: false },
            { key: 'B', text: 'takes', is_correct: true },
            { key: 'C', text: 'taking', is_correct: false },
            { key: 'D', text: 'is take', is_correct: false },
          ],
          explanation_vi: '"My brother" là ngôi thứ 3 số ít nên động từ "take" thêm "s" -> "takes".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'Water _____ (freeze) at zero degrees Celsius.',
        question_text_vi: 'Nước đóng băng ở 0 độ C.',
        question_data: {
          correct_answer: 'freezes',
          alternative_answers: ['freezes'],
          explanation_vi: 'Sự thật khoa học hiển nhiên, "Water" là danh từ không đếm được (số ít) nên "freeze" -> "freezes".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'WORD_ORDER',
        question_text_en: 'every Sunday / walks / in the park / John',
        question_text_vi: 'Sắp xếp các từ thành câu đúng.',
        question_data: {
          ordering_items: ['John', 'walks', 'in the park', 'every Sunday'],
          correct_answer: 'John walks in the park every Sunday',
          explanation_vi: 'S (John) + V (walks) + Place (in the park) + Time (every Sunday).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'They _____ fast food very often because they prefer home-cooked meals.',
        question_text_vi: 'Họ không ăn đồ ăn nhanh thường xuyên vì họ thích đồ ăn tự nấu tại nhà.',
        question_data: {
          options: [
            { key: 'A', text: "doesn't eat", is_correct: false },
            { key: 'B', text: "don't eat", is_correct: true },
            { key: 'C', text: "aren't eat", is_correct: false },
            { key: 'D', text: "not eat", is_correct: false },
          ],
          explanation_vi: 'Chủ ngữ "They" ở thì hiện tại đơn phủ định dùng trợ động từ "don\'t" + V_inf.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'The train to London _____ (leave) at 8:30 AM tomorrow.',
        question_text_vi: 'Chuyến tàu đi Luân Đôn khởi hành lúc 8:30 sáng mai.',
        question_data: {
          correct_answer: 'leaves',
          alternative_answers: ['leaves'],
          explanation_vi: 'Lịch trình tàu xe cố định dùng thì Hiện tại đơn: "The train" ngôi thứ 3 số ít -> "leaves".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'WORD_ORDER',
        question_text_en: 'does / What time / the supermarket / open / ?',
        question_text_vi: 'Sắp xếp thành câu hỏi đúng ngữ pháp.',
        question_data: {
          ordering_items: ['What time', 'does', 'the supermarket', 'open'],
          correct_answer: 'What time does the supermarket open',
          explanation_vi: 'Cấu trúc câu hỏi: Wh-word (What time) + does + S (the supermarket) + V_inf (open)?',
        }
      },
    ]
  },

  // 3. NOUN PHRASES BASIC
  {
    code: 'NOUN_PHRASES_BASIC',
    name_en: 'Basic Noun Phrase Structure',
    name_vi: 'Cấu trúc Cụm danh từ cơ bản',
    category: 'WORD_CLASSES',
    cefr_level: 'A1',
    structure_pattern: 'Determiner + Adjective + Head Noun',
    description_vi: 'Cách kết hợp từ hạn định, tính từ và danh từ để tạo thành cụm danh từ chuẩn.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'She bought _____ at the department store yesterday.',
        question_text_vi: 'Cô ấy đã mua một chiếc túi da màu đen tuyệt đẹp ở cửa hàng bách hóa hôm qua.',
        target_vocabularies: [
          { word: 'leather', meaning_order: 1, meaning_vi: 'da (chất liệu)', pos: 'noun', ipa: '/ˈleð.ər/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'a beautiful black leather bag', is_correct: true },
            { key: 'B', text: 'a leather black beautiful bag', is_correct: false },
            { key: 'C', text: 'a black leather beautiful bag', is_correct: false },
            { key: 'D', text: 'beautiful a black leather bag', is_correct: false },
          ],
          explanation_vi: 'Trật tự tính từ OSASCOMP: Opinion (beautiful) -> Color (black) -> Material (leather) + Noun (bag).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'He is an _____ (experience) software engineer.',
        question_text_vi: 'Anh ấy là một kỹ sư phần mềm giàu kinh nghiệm.',
        target_vocabularies: [
          { word: 'experienced', meaning_order: 1, meaning_vi: 'giàu kinh nghiệm', pos: 'adj', ipa: '/ɪkˈspɪə.ri.ənst/' }
        ],
        question_data: {
          correct_answer: 'experienced',
          alternative_answers: ['experienced'],
          explanation_vi: 'Cần một tính từ dạng phân từ "experienced" bổ nghĩa cho danh từ "software engineer".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'new / red / a / sports / car',
        question_text_vi: 'Sắp xếp thành cụm danh từ hoàn chỉnh.',
        question_data: {
          ordering_items: ['a', 'new', 'red', 'sports car'],
          correct_answer: 'a new red sports car',
          explanation_vi: 'a (determiner) + new (age) + red (color) + sports car (head noun).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'They live in _____ near the city center.',
        question_text_vi: 'Họ sống trong một căn hộ hiện đại hai phòng ngủ gần trung tâm thành phố.',
        question_data: {
          options: [
            { key: 'A', text: 'a two-bedroom modern apartment', is_correct: false },
            { key: 'B', text: 'a modern two-bedroom apartment', is_correct: true },
            { key: 'C', text: 'an apartment modern two-bedroom', is_correct: false },
            { key: 'D', text: 'a two-bedrooms modern apartment', is_correct: false },
          ],
          explanation_vi: 'Tính từ mô tả chung (modern) đứng trước tính từ ghép chỉ quy mô (two-bedroom): "a modern two-bedroom apartment".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'The professor gave a very _____ (detail) explanation.',
        question_text_vi: 'Giáo sư đã đưa ra một lời giải thích rất chi tiết.',
        question_data: {
          correct_answer: 'detailed',
          alternative_answers: ['detailed'],
          explanation_vi: 'Tính từ "detailed" (chi tiết) bổ nghĩa cho danh từ "explanation".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'traditional / food / delicious / Vietnamese',
        question_text_vi: 'Sắp xếp thành cụm từ đúng trật tự.',
        question_data: {
          ordering_items: ['delicious', 'traditional', 'Vietnamese', 'food'],
          correct_answer: 'delicious traditional Vietnamese food',
          explanation_vi: 'Opinion (delicious) + Type (traditional) + Origin (Vietnamese) + Noun (food).',
        }
      },
    ]
  },

  // 4. ARTICLES A AN THE
  {
    code: 'ARTICLES_A_AN_THE',
    name_en: 'Articles (a, an, the & zero article)',
    name_vi: 'Mạo từ (a, an, the)',
    category: 'WORD_CLASSES',
    cefr_level: 'A1',
    structure_pattern: 'a/an + singular countable noun | the + specific noun',
    description_vi: 'Phân biệt mạo từ không xác định (a, an) và mạo từ xác định (the).',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'ARTICLES',
        question_text_en: 'She works as _____ accountant in an international banking corporation.',
        question_text_vi: 'Cô ấy làm việc như một kế toán viên tại một tập đoàn ngân hàng quốc tế.',
        target_vocabularies: [
          { word: 'accountant', meaning_order: 1, meaning_vi: 'kế toán viên', pos: 'noun', ipa: '/əˈkaʊn.tənt/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'a', is_correct: false },
            { key: 'B', text: 'an', is_correct: true },
            { key: 'C', text: 'the', is_correct: false },
            { key: 'D', text: '(không điền)', is_correct: false },
          ],
          explanation_vi: 'Từ "accountant" bắt đầu bằng nguyên âm /ə/ nên dùng mạo từ "an".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'ARTICLES',
        question_text_en: 'Could you please turn off _____ lights when leaving the room?',
        question_text_vi: 'Bạn có thể vui lòng tắt đèn khi rời phòng không?',
        question_data: {
          correct_answer: 'the',
          alternative_answers: ['the'],
          explanation_vi: 'Đèn trong căn phòng cụ thể mà cả người nói và nghe đều biết rõ nên dùng mạo từ xác định "the".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'ARTICLES',
        question_text_en: 'Paris is _____ capital of France.',
        question_text_vi: 'Paris là thủ đô của nước Pháp.',
        question_data: {
          options: [
            { key: 'A', text: 'a', is_correct: false },
            { key: 'B', text: 'an', is_correct: false },
            { key: 'C', text: 'the', is_correct: true },
            { key: 'D', text: '(không điền)', is_correct: false },
          ],
          explanation_vi: 'Thủ đô của một quốc gia là duy nhất nên dùng mạo từ "the": "the capital of France".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'ARTICLES',
        question_text_en: 'apple / day / keeps / An / away / the doctor / a',
        question_text_vi: 'Sắp xếp thành câu tục ngữ tiếng Anh nổi tiếng.',
        question_data: {
          ordering_items: ['An apple a day', 'keeps', 'the doctor', 'away'],
          correct_answer: 'An apple a day keeps the doctor away',
          explanation_vi: '"An apple a day keeps the doctor away" (Mỗi ngày một quả táo giúp tránh xa bác sĩ).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'ARTICLES',
        question_text_en: 'It takes me _____ hour to commute to work by bus.',
        question_text_vi: 'Tôi mất một tiếng đồng hồ để đi làm bằng xe buýt.',
        question_data: {
          correct_answer: 'an',
          alternative_answers: ['an'],
          explanation_vi: 'Từ "hour" có âm "h" câm, bắt đầu phát âm bằng nguyên âm /aʊər/ nên dùng "an hour".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'ARTICLES',
        question_text_en: 'I usually have breakfast at 7 AM and go to _____ work at 8 AM.',
        question_text_vi: 'Tôi thường ăn sáng lúc 7 giờ và đi làm lúc 8 giờ sáng.',
        question_data: {
          options: [
            { key: 'A', text: 'a', is_correct: false },
            { key: 'B', text: 'the', is_correct: false },
            { key: 'C', text: '(không dùng mạo từ)', is_correct: true },
            { key: 'D', text: 'an', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định "go to work" (đi làm) không sử dụng mạo từ (zero article).',
        }
      },
    ]
  },

  // 5. PRONOUNS AND POSSESSIVES
  {
    code: 'PRONOUNS_AND_POSSESSIVES',
    name_en: 'Pronouns and Possessives',
    name_vi: 'Đại từ và Tính từ sở hữu',
    category: 'WORD_CLASSES',
    cefr_level: 'A1',
    structure_pattern: 'Subject Pronoun + Verb + Object Pronoun | Possessive Adj + Noun',
    description_vi: 'Phân biệt đại từ chủ ngữ (I, he), tân ngữ (me, him) và tính từ sở hữu (my, his).',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PRONOUNS',
        question_text_en: 'Can you please give this document to _____ when he arrives?',
        question_text_vi: 'Bạn có thể vui lòng đưa tài liệu này cho anh ấy khi anh ấy đến không?',
        question_data: {
          options: [
            { key: 'A', text: 'he', is_correct: false },
            { key: 'B', text: 'him', is_correct: true },
            { key: 'C', text: 'his', is_correct: false },
            { key: 'D', text: 'himself', is_correct: false },
          ],
          explanation_vi: 'Đứng sau giới từ "to" làm tân ngữ của câu, ta dùng đại từ tân ngữ "him".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PRONOUNS',
        question_text_en: 'This is not my laptop; it is _____ (she).',
        question_text_vi: 'Đây không phải laptop của tôi; nó là của cô ấy.',
        question_data: {
          correct_answer: 'hers',
          alternative_answers: ['hers'],
          explanation_vi: 'Đại từ sở hữu đứng độc lập thay thế cho "her laptop" là "hers".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PRONOUNS',
        question_text_en: 'keys / on / table / the / Left / his / John',
        question_text_vi: 'Sắp xếp thành câu đúng.',
        question_data: {
          ordering_items: ['John', 'left', 'his keys', 'on the table'],
          correct_answer: 'John left his keys on the table',
          explanation_vi: 'John (S) + left (V) + his keys (Possessive Adj + Noun) + on the table (Prep phrase).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PRONOUNS',
        question_text_en: 'Sarah and _____ are working together on the research project.',
        question_text_vi: 'Sarah và tôi đang cùng nhau thực hiện dự án nghiên cứu.',
        question_data: {
          options: [
            { key: 'A', text: 'me', is_correct: false },
            { key: 'B', text: 'I', is_correct: true },
            { key: 'C', text: 'my', is_correct: false },
            { key: 'D', text: 'mine', is_correct: false },
          ],
          explanation_vi: 'Đóng vai trò làm đồng chủ ngữ của động từ "are working", ta phải dùng đại từ nhân xưng chủ ngữ "I": "Sarah and I".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PRONOUNS',
        question_text_en: 'The company changed _____ (it) marketing strategy this quarter.',
        question_text_vi: 'Công ty đã thay đổi chiến lược tiếp thị của mình trong quý này.',
        question_data: {
          correct_answer: 'its',
          alternative_answers: ['its'],
          explanation_vi: 'Tính từ sở hữu của danh từ số ít chỉ vật "company" là "its" (không có dấu nháy đơn).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PRONOUNS',
        question_text_en: 'invited / to / their wedding / They / us',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['They', 'invited', 'us', 'to their wedding'],
          correct_answer: 'They invited us to their wedding',
          explanation_vi: 'They (S) + invited (V) + us (Object pronoun) + to their wedding (Prep phrase).',
        }
      },
    ]
  },

  // 6. PREPOSITIONS OF PLACE AND TIME BASIC
  {
    code: 'PREPOSITIONS_PLACE_TIME_BASIC',
    name_en: 'Prepositions of Place and Time (in, on, at)',
    name_vi: 'Giới từ nơi chốn & thời gian cơ bản',
    category: 'PREPOSITIONS',
    cefr_level: 'A1',
    structure_pattern: 'at + specific time/location | on + day/surface | in + month/year/enclosed space',
    description_vi: 'Cách dùng cơ bản của ba giới từ phổ biến nhất: in, on, at.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'The annual general meeting is scheduled to start _____ 9:00 AM.',
        question_text_vi: 'Cuộc họp thường niên dự kiến sẽ bắt đầu vào lúc 9:00 sáng.',
        question_data: {
          options: [
            { key: 'A', text: 'in', is_correct: false },
            { key: 'B', text: 'on', is_correct: false },
            { key: 'C', text: 'at', is_correct: true },
            { key: 'D', text: 'by', is_correct: false },
          ],
          explanation_vi: 'Chỉ giờ giấc cụ thể và mốc thời gian chính xác trong ngày, ta dùng giới từ "at".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'Our company was founded _____ 2015.',
        question_text_vi: 'Công ty chúng tôi được thành lập vào năm 2015.',
        question_data: {
          correct_answer: 'in',
          alternative_answers: ['in'],
          explanation_vi: 'Chỉ năm, tháng, mùa hoặc thế kỷ, ta dùng giới từ "in".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'The contract documents are lying _____ the manager desk.',
        question_text_vi: 'Các tài liệu hợp đồng đang nằm trên bàn của người quản lý.',
        question_data: {
          options: [
            { key: 'A', text: 'in', is_correct: false },
            { key: 'B', text: 'on', is_correct: true },
            { key: 'C', text: 'at', is_correct: false },
            { key: 'D', text: 'into', is_correct: false },
          ],
          explanation_vi: 'Nằm trên bề mặt tiếp xúc (mặt bàn), ta dùng giới từ "on".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'on Monday morning / We / a team meeting / have',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['We', 'have', 'a team meeting', 'on Monday morning'],
          correct_answer: 'We have a team meeting on Monday morning',
          explanation_vi: 'Chỉ thứ hoặc buổi trong thứ cụ thể ta dùng "on": on Monday morning.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'I will meet you _____ the airport arrival hall.',
        question_text_vi: 'Tôi sẽ gặp bạn tại sảnh đến của sân bay.',
        question_data: {
          correct_answer: 'at',
          alternative_answers: ['at'],
          explanation_vi: 'Chỉ một địa điểm cụ thể (nơi gặp gỡ), ta dùng giới từ "at": at the airport.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PREPOSITIONS',
        question_text_en: 'Most businesses are closed _____ Christmas Day.',
        question_text_vi: 'Hầu hết các doanh nghiệp đều đóng cửa vào ngày lễ Giáng sinh.',
        question_data: {
          options: [
            { key: 'A', text: 'at', is_correct: false },
            { key: 'B', text: 'in', is_correct: false },
            { key: 'C', text: 'on', is_correct: true },
            { key: 'D', text: 'for', is_correct: false },
          ],
          explanation_vi: 'Có từ "Day" (ngày lễ cụ thể: Christmas Day) ta dùng giới từ "on".',
        }
      },
    ]
  },

  // 7. PRESENT CONTINUOUS TENSE
  {
    code: 'TENSES_PRESENT_CONTINUOUS',
    name_en: 'Present Continuous Tense',
    name_vi: 'Thì Hiện tại tiếp diễn',
    category: 'TENSES',
    cefr_level: 'A1',
    structure_pattern: 'S + am/is/are + V-ing | S + am/is/are + not + V-ing',
    description_vi: 'Diễn tả hành động đang diễn ra ngay tại thời điểm nói hoặc các kế hoạch cụ thể trong tương lai gần.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'Please speak softly! The baby _____ peacefully in the bedroom.',
        question_text_vi: 'Xin hãy nói khẽ! Em bé đang ngủ say trong phòng ngủ.',
        question_data: {
          options: [
            { key: 'A', text: 'sleeps', is_correct: false },
            { key: 'B', text: 'is sleeping', is_correct: true },
            { key: 'C', text: 'are sleeping', is_correct: false },
            { key: 'D', text: 'slept', is_correct: false },
          ],
          explanation_vi: 'Cụm cảm thán "Please speak softly!" báo hiệu hành động đang diễn ra tại thời điểm nói -> dùng Hiện tại tiếp diễn "is sleeping".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'Look! It _____ (rain) heavily outside, so take an umbrella.',
        question_text_vi: 'Nhìn kìa! Ngoài trời đang mưa rất to, nên hãy mang theo một chiếc ô.',
        question_data: {
          correct_answer: 'is raining',
          alternative_answers: ['is raining'],
          explanation_vi: 'Dấu hiệu nhận biết "Look!" chỉ hành động đang diễn ra ngay trước mắt: S (It) + is raining.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'They _____ for the bus right now; they decided to take a taxi instead.',
        question_text_vi: 'Họ không đang đợi xe buýt lúc này; họ đã quyết định đi taxi thay vào đó.',
        question_data: {
          options: [
            { key: 'A', text: "don't wait", is_correct: false },
            { key: 'B', text: "aren't waiting", is_correct: true },
            { key: 'C', text: "isn't waiting", is_correct: false },
            { key: 'D', text: "haven't waited", is_correct: false },
          ],
          explanation_vi: 'Dấu hiệu "right now" với chủ ngữ số nhiều "They" ở dạng phủ định: "aren\'t waiting".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'is preparing / The chef / a special dinner / at the moment',
        question_text_vi: 'Sắp xếp thành câu thì hiện tại tiếp diễn.',
        question_data: {
          ordering_items: ['The chef', 'is preparing', 'a special dinner', 'at the moment'],
          correct_answer: 'The chef is preparing a special dinner at the moment',
          explanation_vi: 'Trật tự câu: S (The chef) + is preparing (V-cont) + O (a special dinner) + Adv (at the moment).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'What _____ you listening to with your headphones right now?',
        question_text_vi: 'Bạn đang nghe cái gì qua tai nghe ngay lúc này thế?',
        question_data: {
          correct_answer: 'are',
          alternative_answers: ['are'],
          explanation_vi: 'Câu hỏi thì hiện tại tiếp diễn với "you": Wh-word + are + you + V-ing? Điền trợ động từ "are".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'TENSES',
        question_text_en: 'in the library / are studying / for their exams / The students',
        question_text_vi: 'Sắp xếp thành câu hiện tại tiếp diễn chỉ hành động đang diễn ra.',
        question_data: {
          ordering_items: ['The students', 'are studying for their exams', 'in the library'],
          correct_answer: 'The students are studying for their exams in the library',
          explanation_vi: 'Cấu trúc: S + are + V-ing + prep phrase.',
        }
      },
    ]
  },

  // 8. QUANTIFIERS AND THERE IS / THERE ARE
  {
    code: 'QUANTIFIERS_SOME_ANY',
    name_en: 'Quantifiers (Some, Any, Much, Many) and There is / There are',
    name_vi: 'Lượng từ (Some, Any, Much, Many) & Cấu trúc There is/There are',
    category: 'DETERMINERS',
    cefr_level: 'A1',
    structure_pattern: 'There is + singular/uncountable N | There are + plural N | some / any / much / many',
    description_vi: 'Cách dùng lượng từ chỉ số lượng với danh từ đếm được và không đếm được cùng cấu trúc There is/There are.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'QUANTIFIERS',
        question_text_en: 'There _____ twenty international students in our English conversation class.',
        question_text_vi: 'Có hai mươi sinh viên quốc tế trong lớp đàm thoại tiếng Anh của chúng tôi.',
        question_data: {
          options: [
            { key: 'A', text: 'is', is_correct: false },
            { key: 'B', text: 'are', is_correct: true },
            { key: 'C', text: 'be', is_correct: false },
            { key: 'D', text: 'have', is_correct: false },
          ],
          explanation_vi: 'Danh từ sau "There" là "twenty international students" số nhiều nên dùng "There are".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'QUANTIFIERS',
        question_text_en: 'We do not have _____ fresh milk left in the refrigerator.',
        question_text_vi: 'Chúng tôi không còn chút sữa tươi nào trong tủ lạnh cả.',
        target_vocabularies: [
          { word: 'refrigerator', meaning_order: 1, meaning_vi: 'tủ lạnh', pos: 'noun', ipa: '/rɪˈfrɪdʒ.ər.eɪ.tər/' }
        ],
        question_data: {
          correct_answer: 'any',
          alternative_answers: ['any'],
          explanation_vi: 'Trong câu phủ định (do not have) với danh từ không đếm được, ta dùng lượng từ "any".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'QUANTIFIERS',
        question_text_en: 'How _____ time do we have before the presentation begins?',
        question_text_vi: 'Chúng ta còn bao nhiêu thời gian trước khi bài thuyết trình bắt đầu?',
        question_data: {
          options: [
            { key: 'A', text: 'many', is_correct: false },
            { key: 'B', text: 'much', is_correct: true },
            { key: 'C', text: 'few', is_correct: false },
            { key: 'D', text: 'any', is_correct: false },
          ],
          explanation_vi: '"Time" (thời gian) là danh từ không đếm được nên hỏi số lượng dùng "How much".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'QUANTIFIERS',
        question_text_en: 'useful books / on the bookshelf / There are / some',
        question_text_vi: 'Sắp xếp câu khẳng định với lượng từ some.',
        question_data: {
          ordering_items: ['There are', 'some useful books', 'on the bookshelf'],
          correct_answer: 'There are some useful books on the bookshelf',
          explanation_vi: 'Cấu trúc: There are + some + plural noun + prepositional phrase.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'QUANTIFIERS',
        question_text_en: 'Would you like _____ warm coffee while waiting for the interview?',
        question_text_vi: 'Bạn có muốn dùng một chút cà phê ấm trong khi chờ phỏng vấn không?',
        question_data: {
          correct_answer: 'some',
          alternative_answers: ['some'],
          explanation_vi: 'Trong câu mời lịch sự (Would you like...?), ta dùng "some" thay vì "any".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'QUANTIFIERS',
        question_text_en: 'in this conference room / any chairs / There aren\'t / available',
        question_text_vi: 'Sắp xếp câu phủ định với lượng từ any.',
        question_data: {
          ordering_items: ['There aren\'t any chairs', 'available', 'in this conference room'],
          correct_answer: 'There aren\'t any chairs available in this conference room',
          explanation_vi: 'Cấu trúc câu phủ định: There aren\'t + any + plural noun + adj/prep.',
        }
      },
    ]
  },
];

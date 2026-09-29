/**
 * @file seed-grammar-practice.ts
 * Script seed dữ liệu Taxonomy Ngữ Pháp (A1 -> C1) & Câu hỏi luyện tập (Practice Items)
 * bao gồm các dạng bài: MULTIPLE_CHOICE, FILL_BLANK, ORDERING
 * và liên kết từ vựng / cụm từ (target_vocabularies).
 */

import * as dotenv from 'dotenv';
import path from 'path';

const envPath = path.join(__dirname, '..', '..', '..', '.env');
dotenv.config({ path: envPath });

import { fixDnsForAtlas } from '../../../libs/common/src/utils/dns-fix';
fixDnsForAtlas();

import { MongoClient, ObjectId } from 'mongodb';

const MONGODB_URI_PRACTICE = process.env.MONGODB_URI_PRACTICE || 'mongodb://nguyentannghi5722_db_user:dVTaA63t2DzGFnE4@cluster0.cdxxx1g.mongodb.net:27017/practice_db?appName=Cluster0';

interface TopicSeed {
  code: string;
  name_en: string;
  name_vi: string;
  category: string;
  cefr_level: 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
  structure_pattern?: string;
  description_vi?: string;
  items: Array<{
    question_type: 'MULTIPLE_CHOICE' | 'FILL_BLANK' | 'ORDERING';
    exercise_type: string;
    question_text_en: string;
    question_text_vi?: string;
    instruction_en?: string;
    instruction_vi?: string;
    difficulty_level?: 'EASY' | 'MEDIUM' | 'HARD';
    target_vocabularies?: Array<{
      vocabulary_id?: string;
      word: string;
      meaning_order?: number;
      meaning_vi: string;
      pos?: string;
      ipa?: string;
    }>;
    question_data: {
      options?: Array<{ key: string; text: string; is_correct: boolean }>;
      correct_answer?: string;
      alternative_answers?: string[];
      ordering_items?: string[];
      explanation?: string;
      explanation_vi?: string;
    };
  }>;
}

const TOPICS_DATA: TopicSeed[] = [
  // ==========================================================================
  // LEVEL A1: BEGINNER (Ngữ pháp nền tảng)
  // ==========================================================================
  {
    code: 'TENSES_PRESENT_SIMPLE',
    name_en: 'Present Simple Tense',
    name_vi: 'Thì Hiện tại đơn',
    category: 'TENSES',
    cefr_level: 'A1',
    structure_pattern: 'S + V(s/es) + O | S + do/does not + V_inf',
    description_vi: 'Diễn tả thói quen hàng ngày, sự thật hiển nhiên hoặc lịch trình cố định.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'My sister _____ at a local hospital every weekend.',
        question_text_vi: 'Chị gái tôi làm việc tại một bệnh viện địa phương mỗi cuối tuần.',
        target_vocabularies: [
          { word: 'hospital', meaning_order: 1, meaning_vi: 'bệnh viện', pos: 'noun', ipa: '/ˈhɒs.pɪ.təl/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'work', is_correct: false },
            { key: 'B', text: 'works', is_correct: true },
            { key: 'C', text: 'working', is_correct: false },
            { key: 'D', text: 'is work', is_correct: false },
          ],
          explanation_vi: 'Chủ ngữ "My sister" là ngôi thứ 3 số ít nên động từ "work" thêm "s" -> "works".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: 'They _____ coffee in the evening because it keeps them awake.',
        question_text_vi: 'Họ không uống cà phê vào buổi tối vì nó khiến họ mất ngủ.',
        question_data: {
          options: [
            { key: 'A', text: "doesn't drink", is_correct: false },
            { key: 'B', text: "don't drink", is_correct: true },
            { key: 'C', text: "not drink", is_correct: false },
            { key: 'D', text: "aren't drink", is_correct: false },
          ],
          explanation_vi: 'Chủ ngữ "They" ở thì hiện tại đơn phủ định dùng trợ động từ "don\'t" + V_inf.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'The sun _____ (rise) in the east.',
        question_text_vi: 'Mặt trời mọc ở hướng đông.',
        instruction_vi: 'Chia động từ trong ngoặc ở thì Hiện tại đơn.',
        question_data: {
          correct_answer: 'rises',
          alternative_answers: ['rises'],
          explanation_vi: 'Sự thật hiển nhiên: "The sun" là ngôi thứ 3 số ít nên "rise" -> "rises".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'John usually _____ (go) to the library on Tuesdays.',
        question_text_vi: 'John thường đi đến thư viện vào các ngày thứ Ba.',
        target_vocabularies: [
          { word: 'library', meaning_order: 1, meaning_vi: 'thư viện', pos: 'noun', ipa: '/ˈlaɪ.brər.i/' }
        ],
        question_data: {
          correct_answer: 'goes',
          alternative_answers: ['goes'],
          explanation_vi: 'Chủ ngữ "John" số ít, động từ kết thúc bằng "o" thêm "es" -> "goes".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'WORD_ORDER',
        question_text_en: 'every day / John / to work / walks',
        question_text_vi: 'Sắp xếp các từ thành câu đúng.',
        instruction_vi: 'Kéo hoặc ghép các từ theo đúng trật tự câu.',
        question_data: {
          ordering_items: ['John', 'walks', 'to work', 'every day'],
          correct_answer: 'John walks to work every day',
          explanation_vi: 'Cấu trúc câu khẳng định: S (John) + V (walks) + O/Place (to work) + Time (every day).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'TENSES',
        question_text_en: '_____ your brother speak English fluently?',
        question_text_vi: 'Anh trai của bạn có nói tiếng Anh lưu loát không?',
        question_data: {
          options: [
            { key: 'A', text: 'Do', is_correct: false },
            { key: 'B', text: 'Does', is_correct: true },
            { key: 'C', text: 'Is', is_correct: false },
            { key: 'D', text: 'Are', is_correct: false },
          ],
          explanation_vi: 'Câu hỏi nghi vấn ngôi thứ 3 số ít "your brother" dùng trợ động từ "Does".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'TENSES',
        question_text_en: 'Water _____ (boil) at 100 degrees Celsius.',
        question_text_vi: 'Nước sôi ở 100 độ C.',
        question_data: {
          correct_answer: 'boils',
          alternative_answers: ['boils'],
          explanation_vi: '"Water" là danh từ không đếm được (số ít), diễn tả quy luật vật lý nên dùng "boils".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'WORD_ORDER',
        question_text_en: 'breakfast / always / have / at 7 AM / We',
        question_text_vi: 'Sắp xếp các từ thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['We', 'always', 'have', 'breakfast', 'at 7 AM'],
          correct_answer: 'We always have breakfast at 7 AM',
          explanation_vi: 'Trạng từ chỉ tần suất "always" đứng trước động từ thường "have": We always have breakfast at 7 AM.',
        }
      }
    ]
  },

  {
    code: 'NOUN_PHRASES_BASIC',
    name_en: 'Noun Phrase Structure',
    name_vi: 'Cấu trúc Cụm danh từ',
    category: 'WORD_CLASSES',
    cefr_level: 'A1',
    structure_pattern: 'Determiner + Adjective + Head Noun',
    description_vi: 'Cách kết hợp từ hạn định, tính từ và danh từ để tạo thành cụm danh từ chuẩn xác.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'She bought _____ in the shopping mall yesterday.',
        question_text_vi: 'Cô ấy đã mua một chiếc túi xách da màu đen tuyệt đẹp ở trung tâm thương mại hôm qua.',
        target_vocabularies: [
          { word: 'leather', meaning_order: 1, meaning_vi: 'da (chất liệu)', pos: 'noun', ipa: '/ˈleð.ər/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'a leather black beautiful bag', is_correct: false },
            { key: 'B', text: 'a beautiful black leather bag', is_correct: true },
            { key: 'C', text: 'a black leather beautiful bag', is_correct: false },
            { key: 'D', text: 'beautiful a black leather bag', is_correct: false },
          ],
          explanation_vi: 'Quy tắc trật tự tính từ OSASCOMP: Opinion (beautiful) -> Color (black) -> Material (leather) + Noun (bag).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'new / small / a / red / car',
        question_text_vi: 'Sắp xếp thành cụm danh từ hoàn chỉnh.',
        question_data: {
          ordering_items: ['a', 'small', 'new', 'red', 'car'],
          correct_answer: 'a small new red car',
          explanation_vi: 'Trật tự tính từ: Determiner (a) + Size (small) + Age (new) + Color (red) + Noun (car).',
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
          explanation_vi: 'Vị trí đứng trước danh từ "software engineer" cần một tính từ bổ nghĩa: "experienced".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'We stayed at a _____ during our summer vacation.',
        question_text_vi: 'Chúng tôi đã ở tại một khách sạn sang trọng năm sao trong kỳ nghỉ hè.',
        question_data: {
          options: [
            { key: 'A', text: 'five-stars hotel luxury', is_correct: false },
            { key: 'B', text: 'luxury five-star hotel', is_correct: true },
            { key: 'C', text: 'hotel five-star luxury', is_correct: false },
            { key: 'D', text: 'luxury five-stars hotel', is_correct: false },
          ],
          explanation_vi: 'Tính từ ghép chỉ số lượng đứng trước danh từ không có "s": "five-star", kết hợp: "luxury five-star hotel".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'delicious / Italian / food / traditional',
        question_text_vi: 'Sắp xếp thành cụm từ đúng trật tự.',
        question_data: {
          ordering_items: ['delicious', 'traditional', 'Italian', 'food'],
          correct_answer: 'delicious traditional Italian food',
          explanation_vi: 'Opinion (delicious) + Type/Origin (traditional, Italian) + Noun (food).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'The manager gave us a very _____ (detail) explanation.',
        question_text_vi: 'Người quản lý đã đưa ra cho chúng tôi một lời giải thích rất chi tiết.',
        question_data: {
          correct_answer: 'detailed',
          alternative_answers: ['detailed'],
          explanation_vi: 'Cần một tính từ dạng phân từ "detailed" (chi tiết) để bổ nghĩa cho danh từ "explanation".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'The company launched _____ for young professionals.',
        question_text_vi: 'Công ty đã ra mắt một chương trình đào tạo trực tuyến mới dành cho người trẻ.',
        question_data: {
          options: [
            { key: 'A', text: 'a new online training program', is_correct: true },
            { key: 'B', text: 'a training new online program', is_correct: false },
            { key: 'C', text: 'an online new program training', is_correct: false },
            { key: 'D', text: 'a program new online training', is_correct: false },
          ],
          explanation_vi: 'Cấu trúc cụm danh từ chuẩn: a (det) + new (age) + online (type) + training (noun adjunct) + program (head noun).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'NOUN_PHRASES',
        question_text_en: 'interesting / book / an / English / very',
        question_text_vi: 'Sắp xếp thành cụm danh từ hoàn chỉnh.',
        question_data: {
          ordering_items: ['a', 'very', 'interesting', 'English', 'book'],
          correct_answer: 'a very interesting English book',
          explanation_vi: 'a + adverb (very) + adjective (interesting) + origin (English) + noun (book).',
        }
      }
    ]
  },

  // ==========================================================================
  // LEVEL A2: ELEMENTARY (Ngữ pháp giao tiếp cơ bản)
  // ==========================================================================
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
        question_text_en: 'Are you interested _____ learning foreign languages?',
        question_text_vi: 'Bạn có hứng thú với việc học ngoại ngữ không?',
        target_vocabularies: [
          { word: 'interested in', meaning_order: 1, meaning_vi: 'hứng thú, quan tâm đến', pos: 'phrase', ipa: '/ˈɪn.trə.stɪd ɪn/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'on', is_correct: false },
            { key: 'B', text: 'in', is_correct: true },
            { key: 'C', text: 'at', is_correct: false },
            { key: 'D', text: 'with', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "be interested in + N/V-ing" (thích thú, quan tâm đến cái gì).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Vietnam is famous _____ its rich culture and delicious food.',
        question_text_vi: 'Việt Nam nổi tiếng vì nền văn hóa phong phú và ẩm thực ngon.',
        target_vocabularies: [
          { word: 'famous for', meaning_order: 1, meaning_vi: 'nổi tiếng vì cái gì', pos: 'phrase', ipa: '/ˈfeɪ.məs fɔːr/' }
        ],
        question_data: {
          correct_answer: 'for',
          alternative_answers: ['for'],
          explanation_vi: 'Cụm cố định: "be famous for something" (nổi tiếng vì điều gì).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'She is very good _____ solving complex math puzzles.',
        question_text_vi: 'Cô ấy rất giỏi trong việc giải các câu đố toán học phức tạp.',
        target_vocabularies: [
          { word: 'good at', meaning_order: 1, meaning_vi: 'giỏi về việc gì', pos: 'phrase', ipa: '/ɡʊd æt/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'in', is_correct: false },
            { key: 'B', text: 'at', is_correct: true },
            { key: 'C', text: 'for', is_correct: false },
            { key: 'D', text: 'about', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "be good at + N/V-ing" (giỏi về cái gì/làm gì).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Her parents are very proud _____ her academic achievements.',
        question_text_vi: 'Bố mẹ cô ấy rất tự hào về thành tích học tập của cô ấy.',
        target_vocabularies: [
          { word: 'proud of', meaning_order: 1, meaning_vi: 'tự hào về', pos: 'phrase', ipa: '/praʊd əv/' }
        ],
        question_data: {
          correct_answer: 'of',
          alternative_answers: ['of'],
          explanation_vi: 'Cụm cố định: "be proud of somebody/something" (tự hào về ai/cái gì).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'worried / about / He / the exam results / is',
        question_text_vi: 'Sắp xếp thành câu đúng ngữ pháp.',
        question_data: {
          ordering_items: ['He', 'is', 'worried', 'about', 'the exam results'],
          correct_answer: 'He is worried about the exam results',
          explanation_vi: 'Cấu trúc: S + be + worried about + Noun phrase.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'He is responsible _____ managing the marketing campaign.',
        question_text_vi: 'Anh ấy chịu trách nhiệm quản lý chiến dịch tiếp thị.',
        target_vocabularies: [
          { word: 'responsible for', meaning_order: 1, meaning_vi: 'chịu trách nhiệm về', pos: 'phrase', ipa: '/rɪˈspɒn.sə.bəl fɔːr/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'to', is_correct: false },
            { key: 'B', text: 'for', is_correct: true },
            { key: 'C', text: 'with', is_correct: false },
            { key: 'D', text: 'at', is_correct: false },
          ],
          explanation_vi: 'Cụm cố định: "be responsible for + N/V-ing" (chịu trách nhiệm cho việc gì).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'This smartphone is quite similar _____ the one I bought last year.',
        question_text_vi: 'Chiếc điện thoại thông minh này khá tương tự chiếc tôi đã mua năm ngoái.',
        question_data: {
          correct_answer: 'to',
          alternative_answers: ['to'],
          explanation_vi: 'Cụm cố định: "be similar to somebody/something" (tương tự với ai/cái gì).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'fond / listening / She / is / of / to music',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['She', 'is', 'fond of', 'listening', 'to music'],
          correct_answer: 'She is fond of listening to music',
          explanation_vi: '"be fond of + V-ing" có nghĩa là rất thích làm điều gì.',
        }
      }
    ]
  },

  // ==========================================================================
  // LEVEL B1: INTERMEDIATE (Ngữ pháp giao tiếp độc lập)
  // ==========================================================================
  {
    code: 'DEPENDENT_PREPOSITIONS_VERB',
    name_en: 'Verb + Preposition Patterns',
    name_vi: 'Cụm Động từ đi kèm Giới từ',
    category: 'PREPOSITIONS',
    cefr_level: 'B1',
    structure_pattern: 'Subject + Verb + Preposition + Object',
    description_vi: 'Động từ đi kèm giới từ cố định như depend on, apologize for, belong to, apply for.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Success largely depends _____ your persistence and hard work.',
        question_text_vi: 'Thành công phần lớn phụ thuộc vào sự kiên trì và chăm chỉ của bạn.',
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
          explanation_vi: 'Cụm động từ cố định: "depend on somebody/something" (phụ thuộc/dựa vào).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'He apologized _____ being late to the board meeting.',
        question_text_vi: 'Anh ấy đã xin lỗi vì đến muộn cuộc họp hội đồng quản trị.',
        target_vocabularies: [
          { word: 'apologize for', meaning_order: 1, meaning_vi: 'xin lỗi vì điều gì', pos: 'phrase', ipa: '/əˈpɒl.ə.dʒaɪz fɔːr/' }
        ],
        question_data: {
          correct_answer: 'for',
          alternative_answers: ['for'],
          explanation_vi: 'Cụm động từ cố định: "apologize for doing something" (xin lỗi vì đã làm gì).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Hundreds of candidates have applied _____ the software engineering position.',
        question_text_vi: 'Hàng trăm ứng viên đã nộp đơn ứng tuyển vào vị trí kỹ sư phần mềm.',
        question_data: {
          options: [
            { key: 'A', text: 'for', is_correct: true },
            { key: 'B', text: 'to', is_correct: false },
            { key: 'C', text: 'in', is_correct: false },
            { key: 'D', text: 'with', is_correct: false },
          ],
          explanation_vi: '"apply for a job/position" (nộp đơn xin một vị trí/công việc).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'Does this luxury car belong _____ the company director?',
        question_text_vi: 'Chiếc xe hơi sang trọng này có thuộc về giám đốc công ty không?',
        question_data: {
          correct_answer: 'to',
          alternative_answers: ['to'],
          explanation_vi: '"belong to somebody" (thuộc sở hữu của ai).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'concentrate / on / It is hard to / work / in this noisy room',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['It is hard to', 'concentrate on', 'work', 'in this noisy room'],
          correct_answer: 'It is hard to concentrate on work in this noisy room',
          explanation_vi: '"concentrate on something" (tập trung vào điều gì).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'We are really looking forward _____ meeting the new clients.',
        question_text_vi: 'Chúng tôi rất trông đợi được gặp mặt các khách hàng mới.',
        target_vocabularies: [
          { word: 'look forward to', meaning_order: 1, meaning_vi: 'trông đợi, mong chờ', pos: 'phrase', ipa: '/lʊk ˈfɔː.wəd tuː/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'to', is_correct: true },
            { key: 'B', text: 'at', is_correct: false },
            { key: 'C', text: 'for', is_correct: false },
            { key: 'D', text: 'in', is_correct: false },
          ],
          explanation_vi: '"look forward to + V-ing" (ở đây "to" là giới từ, theo sau là V-ing).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'They suffered _____ a severe shortage of clean water during the drought.',
        question_text_vi: 'Họ đã phải chịu đựng tình trạng thiếu nước sạch nghiêm trọng trong đợt hạn hán.',
        question_data: {
          correct_answer: 'from',
          alternative_answers: ['from'],
          explanation_vi: '"suffer from something" (chịu đựng, chịu ảnh hưởng xấu bởi điều gì).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'DEPENDENT_PREPOSITIONS',
        question_text_en: 'for / You / should not / other people / blame / your mistakes',
        question_text_vi: 'Sắp xếp thành câu đúng ngữ pháp.',
        question_data: {
          ordering_items: ['You', 'should not blame', 'other people', 'for', 'your mistakes'],
          correct_answer: 'You should not blame other people for your mistakes',
          explanation_vi: 'Cấu trúc: "blame somebody for something" (đổ lỗi cho ai về việc gì).',
        }
      }
    ]
  },

  // ==========================================================================
  // LEVEL B2: UPPER-INTERMEDIATE (Cấu trúc phức tạp & Cụm liên từ)
  // ==========================================================================
  {
    code: 'CORRELATIVE_CONJUNCTIONS',
    name_en: 'Correlative Conjunction Pairs',
    name_vi: 'Cụm Liên từ tương quan sóng đôi',
    category: 'CONNECTORS',
    cefr_level: 'B2',
    structure_pattern: 'Both...and | Either...or | Neither...nor | Not only...but also',
    description_vi: 'Quy tắc song hành và hòa hợp chủ-vị với các cặp liên từ sóng đôi.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'Neither the manager nor his employees _____ satisfied with the final decision.',
        question_text_vi: 'Cả người quản lý lẫn các nhân viên của ông ấy đều không hài lòng với quyết định cuối cùng.',
        question_data: {
          options: [
            { key: 'A', text: 'is', is_correct: false },
            { key: 'B', text: 'are', is_correct: true },
            { key: 'C', text: 'was', is_correct: false },
            { key: 'D', text: 'were being', is_correct: false },
          ],
          explanation_vi: 'Với cấu trúc "Neither... nor...", động từ chia theo chủ ngữ gần nhất ("his employees" số nhiều -> "are").',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'The new training program was not only informative _____ also highly engaging.',
        question_text_vi: 'Chương trình đào tạo mới không những cung cấp nhiều thông tin mà còn rất lôi cuốn.',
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
        question_text_en: 'You can _____ pay by credit card or transfer money via the banking app.',
        question_text_vi: 'Bạn có thể thanh toán bằng thẻ tín dụng hoặc chuyển khoản qua ứng dụng ngân hàng.',
        question_data: {
          options: [
            { key: 'A', text: 'neither', is_correct: false },
            { key: 'B', text: 'both', is_correct: false },
            { key: 'C', text: 'either', is_correct: true },
            { key: 'D', text: 'whether', is_correct: false },
          ],
          explanation_vi: 'Cặp đi với "or" diễn tả sự lựa chọn 1 trong 2 là "either... or...".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'both / speaks / and / French / fluently / She / English',
        question_text_vi: 'Sắp xếp thành câu đúng cấu trúc.',
        question_data: {
          ordering_items: ['She', 'speaks', 'both English and French', 'fluently'],
          correct_answer: 'She speaks both English and French fluently',
          explanation_vi: '"both A and B" nối hai danh từ/ngôn ngữ song hành: both English and French.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'Either John or his sister _____ (be) going to represent the company at the summit.',
        question_text_vi: 'Hoặc là John hoặc là em gái anh ấy sẽ đại diện công ty tại hội nghị thượng đỉnh.',
        question_data: {
          correct_answer: 'is',
          alternative_answers: ['is'],
          explanation_vi: 'Chủ ngữ sau "or" là "his sister" số ít nên động từ to be chia là "is".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'The project failed not because of lack of funds _____ because of poor project management.',
        question_text_vi: 'Dự án thất bại không phải vì thiếu vốn mà là vì quản lý dự án yếu kém.',
        question_data: {
          options: [
            { key: 'A', text: 'and', is_correct: false },
            { key: 'B', text: 'but', is_correct: true },
            { key: 'C', text: 'or', is_correct: false },
            { key: 'D', text: 'so', is_correct: false },
          ],
          explanation_vi: 'Cấu trúc "not because... but because..." (không phải vì... mà là vì...).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'neither / likes / tea / He / nor / coffee',
        question_text_vi: 'Sắp xếp thành câu hoàn chỉnh.',
        question_data: {
          ordering_items: ['He', 'likes', 'neither tea', 'nor coffee'],
          correct_answer: 'He likes neither tea nor coffee',
          explanation_vi: 'S + V + neither N1 nor N2: He likes neither tea nor coffee.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CORRELATIVE_CONJUNCTIONS',
        question_text_en: 'We need to decide _____ we will expand into the Asian market or remain domestic.',
        question_text_vi: 'Chúng ta cần quyết định liệu chúng ta sẽ mở rộng sang thị trường châu Á hay duy trì nội địa.',
        question_data: {
          correct_answer: 'whether',
          alternative_answers: ['whether'],
          explanation_vi: '"whether... or..." (liệu có... hay...).',
        }
      }
    ]
  },

  // ==========================================================================
  // LEVEL C1: ADVANCED (Cấu trúc nâng cao & Sắc thái diễn đạt)
  // ==========================================================================
  {
    code: 'INVERSION_NEGATIVE_ADVERBIALS',
    name_en: 'Inversion with Negative Adverbials',
    name_vi: 'Đảo ngữ với Trạng từ Phủ định',
    category: 'INVERSION',
    cefr_level: 'C1',
    structure_pattern: 'Negative Adverbial + Auxiliary Verb + Subject + Main Verb',
    description_vi: 'Cấu trúc đảo ngữ đưa trạng từ phủ định/bán phủ định lên đầu câu nhằm nhấn mạnh (Never, Rarely, Seldom, Hardly).',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'INVERSION',
        question_text_en: 'Rarely _____ such dedication and passion in a young startup team.',
        question_text_vi: 'Hiếm khi tôi thấy được sự tận tụy và nhiệt huyết lớn như vậy ở một đội ngũ khởi nghiệp trẻ.',
        question_data: {
          options: [
            { key: 'A', text: 'I have seen', is_correct: false },
            { key: 'B', text: 'have I seen', is_correct: true },
            { key: 'C', text: 'I saw', is_correct: false },
            { key: 'D', text: 'saw I', is_correct: false },
          ],
          explanation_vi: 'Khi trạng từ bán phủ định "Rarely" đứng đầu câu, ta đảo trợ động từ lên trước chủ ngữ: Rarely have I seen.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'INVERSION',
        question_text_en: 'Never before _____ she experienced such intense pressure in her career.',
        question_text_vi: 'Chưa từng bao giờ trước đây cô ấy phải trải qua áp lực căng thẳng đến vậy trong sự nghiệp.',
        question_data: {
          correct_answer: 'had',
          alternative_answers: ['had', 'has'],
          explanation_vi: 'Đảo ngữ với "Never before": Never before had she experienced... (hoặc has she experienced).',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'INVERSION',
        question_text_en: 'did / realize / the true cost / Only later / they',
        question_text_vi: 'Sắp xếp thành câu đảo ngữ hoàn chỉnh.',
        question_data: {
          ordering_items: ['Only later', 'did they', 'realize', 'the true cost'],
          correct_answer: 'Only later did they realize the true cost',
          explanation_vi: 'Đảo ngữ với "Only later": Only later + did + S + V_inf.',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'INVERSION',
        question_text_en: 'Hardly had the meeting started _____ the fire alarm went off.',
        question_text_vi: 'Cuộc họp vừa mới bắt đầu thì chuông báo cháy reo lên.',
        question_data: {
          options: [
            { key: 'A', text: 'than', is_correct: false },
            { key: 'B', text: 'when', is_correct: true },
            { key: 'C', text: 'then', is_correct: false },
            { key: 'D', text: 'as', is_correct: false },
          ],
          explanation_vi: 'Cấu trúc đảo ngữ: "Hardly had + S + PII + when + S + Ved" (Vừa mới... thì...).',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'INVERSION',
        question_text_en: 'No sooner had we signed the deal _____ market conditions dramatically changed.',
        question_text_vi: 'Ngay khi chúng tôi vừa ký kết thỏa thuận thì điều kiện thị trường đã thay đổi chóng mặt.',
        question_data: {
          correct_answer: 'than',
          alternative_answers: ['than'],
          explanation_vi: 'Cấu trúc đảo ngữ: "No sooner had + S + PII + than + S + Ved".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'INVERSION',
        question_text_en: 'should you / Under no circumstances / disclose / password / this',
        question_text_vi: 'Sắp xếp thành câu đảo ngữ đúng.',
        question_data: {
          ordering_items: ['Under no circumstances', 'should you', 'disclose', 'this password'],
          correct_answer: 'Under no circumstances should you disclose this password',
          explanation_vi: '"Under no circumstances + should + S + V" (Trong bất kỳ hoàn cảnh nào cũng không được...).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'INVERSION',
        question_text_en: 'Not only _____ excellent results, but they also exceeded every growth metric.',
        question_text_vi: 'Họ không những mang lại kết quả xuất sắc mà còn vượt qua mọi chỉ số tăng trưởng.',
        question_data: {
          options: [
            { key: 'A', text: 'they delivered', is_correct: false },
            { key: 'B', text: 'did they deliver', is_correct: true },
            { key: 'C', text: 'delivered they', is_correct: false },
            { key: 'D', text: 'they had delivered', is_correct: false },
          ],
          explanation_vi: '"Not only" đứng đầu câu yêu cầu đảo ngữ: Not only did they deliver...',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'INVERSION',
        question_text_en: 'Seldom _____ one encounter an individual with such extraordinary intellectual gifts.',
        question_text_vi: 'Hiếm khi người ta bắt gặp một cá nhân với những năng khiếu trí tuệ phi thường như thế.',
        question_data: {
          correct_answer: 'does',
          alternative_answers: ['does'],
          explanation_vi: 'Đảo ngữ thì Hiện tại đơn với chủ ngữ "one": Seldom does one encounter...',
        }
      }
    ]
  }
];

async function main() {
  console.log('🚀 Bắt đầu nạp Taxonomy Ngữ Pháp & Bộ câu hỏi Luyện tập...\n');

  const client = new MongoClient(MONGODB_URI_PRACTICE);
  await client.connect();
  const db = client.db();

  const grammarCollection = db.collection('grammar_knowledge');
  const practiceItemsCollection = db.collection('practice_items');

  let totalTopics = 0;
  let totalQuestions = 0;

  for (const topicData of TOPICS_DATA) {
    const { items, ...topicInfo } = topicData;

    // 1. Upsert GrammarKnowledge
    const existing = await grammarCollection.findOne({ code: topicInfo.code });
    let grammarId: ObjectId;

    if (existing) {
      grammarId = existing._id;
      await grammarCollection.updateOne(
        { _id: grammarId },
        {
          $set: {
            name_en: topicInfo.name_en,
            name_vi: topicInfo.name_vi,
            category: topicInfo.category,
            cefr_level: topicInfo.cefr_level,
            structure_pattern: topicInfo.structure_pattern,
            description_vi: topicInfo.description_vi,
            path_string: `Grammar > ${topicInfo.category} > ${topicInfo.name_en}`,
            status: 'ACTIVE',
            updated_at: new Date(),
          }
        }
      );
      console.log(`   🔄 Cập nhật chủ đề: [${topicInfo.cefr_level}] ${topicInfo.name_vi} (${topicInfo.code})`);
    } else {
      const insertResult = await grammarCollection.insertOne({
        code: topicInfo.code,
        name_en: topicInfo.name_en,
        name_vi: topicInfo.name_vi,
        category: topicInfo.category,
        cefr_level: topicInfo.cefr_level,
        structure_pattern: topicInfo.structure_pattern,
        description_vi: topicInfo.description_vi,
        path: ['Grammar', topicInfo.category, topicInfo.name_en],
        path_string: `Grammar > ${topicInfo.category} > ${topicInfo.name_en}`,
        usage_count: 0,
        status: 'ACTIVE',
        created_at: new Date(),
        updated_at: new Date(),
      });
      grammarId = insertResult.insertedId;
      console.log(`   ➕ Tạo mới chủ đề: [${topicInfo.cefr_level}] ${topicInfo.name_vi} (${topicInfo.code})`);
    }

    totalTopics++;

    // 2. Insert Practice Items for this topic
    for (const item of items) {
      // Check if question already exists by question_text_en
      const existingItem = await practiceItemsCollection.findOne({
        question_text_en: item.question_text_en,
        grammar_knowledge_id: grammarId.toString(),
      });

      const itemDoc = {
        domain: 'GRAMMAR',
        question_type: item.question_type,
        exercise_type: item.exercise_type,
        question_text_en: item.question_text_en,
        question_text_vi: item.question_text_vi,
        instruction_en: item.instruction_en,
        instruction_vi: item.instruction_vi,
        question_data: item.question_data,
        grammar_knowledge_id: grammarId.toString(),
        cefr_level: topicInfo.cefr_level,
        difficulty_level: item.difficulty_level || 'MEDIUM',
        target_vocabularies: item.target_vocabularies || [],
        vocabulary_ids: (item.target_vocabularies || []).map(v => v.vocabulary_id).filter(Boolean),
        total_attempts: 0,
        correct_count: 0,
        updated_at: new Date(),
      };

      if (existingItem) {
        await practiceItemsCollection.updateOne(
          { _id: existingItem._id },
          { $set: itemDoc }
        );
      } else {
        await practiceItemsCollection.insertOne({
          ...itemDoc,
          created_at: new Date(),
        });
      }
      totalQuestions++;
    }
  }

  await client.close();

  console.log('\n📊 ============================================');
  console.log('   TỔNG KẾT SEED DỮ LIỆU NGỮ PHÁP');
  console.log('📊 ============================================');
  console.log(`   Tổng số chủ điểm (A1 -> C1): ${totalTopics}`);
  console.log(`   Tổng số câu hỏi luyện tập:    ${totalQuestions}`);
  console.log('📊 ============================================\n');
  console.log('✅ Hoàn tất thành công!');
}

main().catch(console.error);

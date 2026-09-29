import { SeedTopic } from './types';

export const C1_TOPICS: SeedTopic[] = [
  // 1. INVERSION WITH NEGATIVE ADVERBIALS
  {
    code: 'INVERSION_NEGATIVE_ADVERBIALS',
    name_en: 'Inversion with Negative and Restrictive Adverbials',
    name_vi: 'Đảo ngữ với Trạng từ Phủ định và Giới hạn',
    category: 'ADVANCED_SYNTAX',
    cefr_level: 'C1',
    structure_pattern: 'Hardly / Seldom / Rarely / Under no circumstances + Aux + S + V',
    description_vi: 'Đem trợ động từ lên trước chủ ngữ khi các phó từ phủ định hoặc hạn định đứng đầu câu để tăng sắc thái nhấn mạnh và trang trọng.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'INVERSION_NEGATIVE_ADVERBIALS',
        question_text_en: 'Under no circumstances _____ confidential client information be disclosed without explicit written consent.',
        question_text_vi: 'Trong bất kỳ hoàn cảnh nào thông tin mật của khách hàng cũng không được tiết lộ nếu không có sự đồng ý bằng văn bản rõ ràng.',
        target_vocabularies: [
          { word: 'under no circumstances', meaning_order: 1, meaning_vi: 'dù trong bất kỳ hoàn cảnh nào cũng không', pos: 'phrase' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'should', is_correct: true },
            { key: 'B', text: 'it should', is_correct: false },
            { key: 'C', text: 'must it', is_correct: false },
            { key: 'D', text: 'it must', is_correct: false },
          ],
          explanation_vi: 'Cụm trạng ngữ phủ định "Under no circumstances" đứng đầu câu yêu cầu đảo trợ động từ lên trước chủ ngữ: Aux + S + V -> "should confidential client information be disclosed".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'INVERSION_NEGATIVE_ADVERBIALS',
        question_text_en: 'Hardly _____ the aircraft taken off when the pilot noticed an irregular engine temperature.',
        question_text_vi: 'Máy bay vừa mới cất cánh thì viên phi công nhận thấy nhiệt độ động cơ bất thường.',
        target_vocabularies: [
          { word: 'hardly ... when', meaning_order: 1, meaning_vi: 'vừa mới ... thì đã', pos: 'phrase' }
        ],
        question_data: {
          correct_answer: 'had',
          alternative_answers: ['had'],
          explanation_vi: 'Cấu trúc đảo ngữ: "Hardly + had + S + V3/ed + when + S + V2/ed". Điền trợ động từ quá khứ hoàn thành "had".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'INVERSION_NEGATIVE_ADVERBIALS',
        question_text_en: 'Not only _____ an outstanding academic record, but she also exhibits exceptional leadership acumen.',
        question_text_vi: 'Không những cô ấy sở hữu thành tích học tập xuất sắc, mà cô ấy còn thể hiện sự nhạy bén lãnh đạo vượt trội.',
        question_data: {
          options: [
            { key: 'A', text: 'she possesses', is_correct: false },
            { key: 'B', text: 'does she possess', is_correct: true },
            { key: 'C', text: 'she has possessed', is_correct: false },
            { key: 'D', text: 'did she possess', is_correct: false },
          ],
          explanation_vi: '"Not only" đứng đầu mệnh đề chính yêu cầu đảo ngữ thì hiện tại đơn với trợ động từ: "does she possess".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'INVERSION_NEGATIVE_ADVERBIALS',
        question_text_en: 'entered the building / when the siren wailed / Scarcely had / the team',
        question_text_vi: 'Sắp xếp thành câu đảo ngữ hoàn chỉnh với Scarcely.',
        question_data: {
          ordering_items: ['Scarcely had', 'the team entered the building', 'when the siren wailed'],
          correct_answer: 'Scarcely had the team entered the building when the siren wailed',
          explanation_vi: 'Trật tự câu: Scarcely had + S + V3/ed + when + Clause.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'INVERSION_NEGATIVE_ADVERBIALS',
        question_text_en: 'Little _____ the negotiators realize that an agreement had already been drafted behind closed doors.',
        question_text_vi: 'Các nhà đàm phán hầu như không ngờ rằng một thỏa thuận đã được soạn thảo sẵn từ trước.',
        target_vocabularies: [
          { word: 'little did one know', meaning_order: 1, meaning_vi: 'ai đó hầu như không hề hay biết', pos: 'idiom' }
        ],
        question_data: {
          correct_answer: 'did',
          alternative_answers: ['did'],
          explanation_vi: 'Đảo ngữ với "Little" trong quá khứ: Little + did + S + V-bare.',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'INVERSION_NEGATIVE_ADVERBIALS',
        question_text_en: 'was the board / At no point / about the financial deficit / briefed',
        question_text_vi: 'Sắp xếp câu đảo ngữ với At no point.',
        question_data: {
          ordering_items: ['At no point', 'was the board briefed', 'about the financial deficit'],
          correct_answer: 'At no point was the board briefed about the financial deficit',
          explanation_vi: 'Cấu trúc: At no point + was/were + S + V3/ed.',
        }
      },
    ]
  },

  // 2. INVERSION IN CONDITIONALS
  {
    code: 'INVERSION_CONDITIONALS',
    name_en: 'Inversion in Conditional Sentences (Omission of If)',
    name_vi: 'Đảo ngữ câu Điều kiện (Lược bỏ If)',
    category: 'ADVANCED_SYNTAX',
    cefr_level: 'C1',
    structure_pattern: 'Should + S + V | Were + S + to-V | Had + S + PII',
    description_vi: 'Lược bỏ liên từ If và đưa trợ động từ Should (loại 1), Were (loại 2), hoặc Had (loại 3) lên đầu mệnh đề điều kiện.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'INVERSION_CONDITIONALS',
        question_text_en: '_____ you require any further documentation regarding the proposal, please feel free to contact us.',
        question_text_vi: 'Nếu quý vị cần thêm bất kỳ tài liệu nào liên quan đến đề xuất, xin vui lòng liên hệ với chúng tôi.',
        question_data: {
          options: [
            { key: 'A', text: 'Should', is_correct: true },
            { key: 'B', text: 'Were', is_correct: false },
            { key: 'C', text: 'Had', is_correct: false },
            { key: 'D', text: 'Unless', is_correct: false },
          ],
          explanation_vi: 'Đảo ngữ điều kiện loại 1: "Should + S + V-bare" thay thế cho "If + S + V(present)".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'INVERSION_CONDITIONALS',
        question_text_en: '_____ the economic downturn to intensify, the conglomerate would be forced to divest non-core assets.',
        question_text_vi: 'Nếu suy thoái kinh tế trầm trọng hơn, tập đoàn sẽ buộc phải thoái vốn các tài sản không cốt lõi.',
        target_vocabularies: [
          { word: 'divest', meaning_order: 1, meaning_vi: 'thoái vốn, tước bỏ', pos: 'verb', ipa: '/daɪˈvest/' }
        ],
        question_data: {
          correct_answer: 'Were',
          alternative_answers: ['Were', 'were'],
          explanation_vi: 'Đảo ngữ câu điều kiện loại 2 với động từ thường: "Were + S + to-V" thay cho "If + S + V2/ed".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'INVERSION_CONDITIONALS',
        question_text_en: '_____ the engineers detected the structural hairline crack earlier, the catastrophic failure would have been averted.',
        question_text_vi: 'Giá như các kỹ sư phát hiện ra vết nứt rạn sớm hơn thì sự cố thảm khốc đã có thể được ngăn chặn.',
        question_data: {
          options: [
            { key: 'A', text: 'Had', is_correct: true },
            { key: 'B', text: 'Did', is_correct: false },
            { key: 'C', text: 'Were', is_correct: false },
            { key: 'D', text: 'Should', is_correct: false },
          ],
          explanation_vi: 'Đảo ngữ điều kiện loại 3: "Had + S + V3/ed" thay cho "If + S + had + V3/ed".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'INVERSION_CONDITIONALS',
        question_text_en: 'any discrepancies, / reach out / Should you encounter / to the compliance officer',
        question_text_vi: 'Sắp xếp câu điều kiện đảo ngữ loại 1.',
        question_data: {
          ordering_items: ['Should you encounter any discrepancies,', 'reach out', 'to the compliance officer'],
          correct_answer: 'Should you encounter any discrepancies, reach out to the compliance officer',
          explanation_vi: 'Mệnh đề điều kiện đảo ngữ đứng đầu: "Should you encounter any discrepancies, ...".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'INVERSION_CONDITIONALS',
        question_text_en: 'Had it not _____ for the timely emergency capital injection, the startup would have gone bankrupt.',
        question_text_vi: 'Nếu không nhờ vào khoản bơm vốn khẩn cấp kịp thời, công ty khởi nghiệp đã bị phá sản.',
        target_vocabularies: [
          { word: 'had it not been for', meaning_order: 1, meaning_vi: 'nếu không nhờ có / nếu không vì', pos: 'idiom' }
        ],
        question_data: {
          correct_answer: 'been',
          alternative_answers: ['been'],
          explanation_vi: 'Cấu trúc cố định điều kiện loại 3: "Had it not been for + Noun Phrase...". Điền "been".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'INVERSION_CONDITIONALS',
        question_text_en: 'we would accept / in their position, / the severance package / Were we',
        question_text_vi: 'Sắp xếp câu điều kiện đảo ngữ loại 2.',
        question_data: {
          ordering_items: ['Were we in their position,', 'we would accept', 'the severance package'],
          correct_answer: 'Were we in their position, we would accept the severance package',
          explanation_vi: 'Đảo ngữ điều kiện loại 2 với to be: Were + S + ...',
        }
      },
    ]
  },

  // 3. CLEFT SENTENCES FOR EMPHASIS
  {
    code: 'CLEFT_SENTENCES_EMPHASIS',
    name_en: 'Cleft Sentences for Emphasis',
    name_vi: 'Câu chẻ nhấn mạnh (It-cleft & Wh-cleft)',
    category: 'EMPHATIC_STRUCTURES',
    cefr_level: 'C1',
    structure_pattern: 'It is/was + X + that/who... | What + Clause + is/was...',
    description_vi: 'Cấu trúc phân tách câu để tập trung trọng tâm vào thành phần cần nhấn mạnh (chủ ngữ, bổ ngữ, trạng ngữ hoặc toàn bộ hành động).',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CLEFT_SENTENCES_EMPHASIS',
        question_text_en: 'It was her visionary leadership style _____ revitalized the company after years of stagnation.',
        question_text_vi: 'Chính phong cách lãnh đạo có tầm nhìn xa của bà ấy đã hồi sinh công ty sau nhiều năm trì trệ.',
        target_vocabularies: [
          { word: 'revitalize', meaning_order: 1, meaning_vi: 'hồi sinh, tái sinh', pos: 'verb', ipa: '/ˌriːˈvaɪ.təl.aɪz/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'that', is_correct: true },
            { key: 'B', text: 'what', is_correct: false },
            { key: 'C', text: 'which was', is_correct: false },
            { key: 'D', text: 'when', is_correct: false },
          ],
          explanation_vi: 'Cấu trúc It-cleft nhấn mạnh chủ ngữ danh từ chỉ vật/khái niệm: "It was + Noun + that + Verb".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CLEFT_SENTENCES_EMPHASIS',
        question_text_en: '_____ struck the international observers most was the sheer enthusiasm of the young voters.',
        question_text_vi: 'Điều gây ấn tượng mạnh nhất với các quan sát viên quốc tế chính là sự nhiệt tình tột độ của các cử tri trẻ.',
        question_data: {
          correct_answer: 'What',
          alternative_answers: ['What', 'what'],
          explanation_vi: 'Cấu trúc Wh-cleft nhấn mạnh mệnh đề danh ngữ đóng vai trò chủ ngữ: "What + S + V + is/was + ...".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'CLEFT_SENTENCES_EMPHASIS',
        question_text_en: 'It was not until the comprehensive audit report was published _____ the full scale of the embezzlement became apparent.',
        question_text_vi: 'Mãi cho đến khi báo cáo kiểm toán toàn diện được công bố thì quy mô đầy đủ của vụ biển thủ mới trở nên rõ ràng.',
        target_vocabularies: [
          { word: 'embezzlement', meaning_order: 1, meaning_vi: 'sự biển thủ, tham ô', pos: 'noun', ipa: '/ɪmˈbez.əl.mənt/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'when', is_correct: false },
            { key: 'B', text: 'that', is_correct: true },
            { key: 'C', text: 'which', is_correct: false },
            { key: 'D', text: 'then', is_correct: false },
          ],
          explanation_vi: 'Cấu trúc câu chẻ nhấn mạnh thời gian: "It is/was not until + Time/Clause + that + Main Clause".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CLEFT_SENTENCES_EMPHASIS',
        question_text_en: 'before the board / wanted to clarify / was the expenditure / All she',
        question_text_vi: 'Sắp xếp câu chẻ dạng All-cleft.',
        question_data: {
          ordering_items: ['All she wanted to clarify', 'was the expenditure', 'before the board'],
          correct_answer: 'All she wanted to clarify was the expenditure before the board',
          explanation_vi: 'Dạng All-cleft sentence: "All + S + V + was/is + Complement".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'CLEFT_SENTENCES_EMPHASIS',
        question_text_en: 'What the entire organization urgently requires _____ a transparent communication strategy across all departments.',
        question_text_vi: 'Thứ mà toàn bộ tổ chức đang khẩn thiết cần là một chiến lược giao tiếp minh bạch giữa tất cả các phòng ban.',
        question_data: {
          correct_answer: 'is',
          alternative_answers: ['is'],
          explanation_vi: 'Mệnh đề What-cleft ("What the entire organization urgently requires") đóng vai trò chủ ngữ số ít đi với động từ to be "is".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'CLEFT_SENTENCES_EMPHASIS',
        question_text_en: 'that inspired / It was / throughout the crisis / his sheer perseverance / the workforce',
        question_text_vi: 'Sắp xếp câu chẻ It-cleft.',
        question_data: {
          ordering_items: ['It was his sheer perseverance', 'that inspired the workforce', 'throughout the crisis'],
          correct_answer: 'It was his sheer perseverance that inspired the workforce throughout the crisis',
          explanation_vi: 'Trật tự: It was + Object of emphasis + that + Verb phrase.',
        }
      },
    ]
  },

  // 4. ADVANCED PARTICIPIAL CLAUSES
  {
    code: 'PARTICIPIAL_CLAUSES_ADVANCED',
    name_en: 'Advanced Participial Clauses',
    name_vi: 'Mệnh đề phân từ rút gọn nâng cao',
    category: 'ADVANCED_CLAUSES',
    cefr_level: 'C1',
    structure_pattern: 'Having + V3/ed... | (Being) + V3/ed... | V-ing...',
    description_vi: 'Rút gọn mệnh đề chỉ nguyên nhân, thời gian hoặc điều kiện bằng hoàn thành phân từ (Having + V3/ed) và quá khứ phân từ.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARTICIPIAL_CLAUSES_ADVANCED',
        question_text_en: '_____ all relevant statistical data, the lead researcher formulated a groundbreaking hypothesis.',
        question_text_vi: 'Sau khi đã phân tích toàn bộ số liệu thống kê liên quan, nhà nghiên cứu chính đã xây dựng một giả thuyết đột phá.',
        question_data: {
          options: [
            { key: 'A', text: 'Analyzing', is_correct: false },
            { key: 'B', text: 'Having analyzed', is_correct: true },
            { key: 'C', text: 'Analyzed', is_correct: false },
            { key: 'D', text: 'Having been analyzed', is_correct: false },
          ],
          explanation_vi: 'Hành động phân tích dữ liệu xảy ra và hoàn tất trước hành động đưa ra giả thuyết -> sử dụng Perfect Participle ở dạng chủ động: "Having analyzed".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PARTICIPIAL_CLAUSES_ADVANCED',
        question_text_en: '_____ by the abrupt change in interest rates, institutional investors scrambled to reallocate their portfolios.',
        question_text_vi: 'Bị giật mình bởi sự thay đổi đột ngột của lãi suất, các nhà đầu tư tổ chức đã hối hả tái cơ cấu danh mục.',
        target_vocabularies: [
          { word: 'spooked', meaning_order: 1, meaning_vi: 'bị làm cho hoảng sợ, giật mình', pos: 'adj', ipa: '/spuːkt/' }
        ],
        question_data: {
          correct_answer: 'Spooked',
          alternative_answers: ['Spooked', 'Alarmed', 'Shocked'],
          explanation_vi: 'Mệnh đề phân từ mang nghĩa bị động (Passive past participle) mở đầu câu: "Spooked by..." = "Because they were spooked by...".',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'PARTICIPIAL_CLAUSES_ADVANCED',
        question_text_en: 'Not _____ to compromise the ongoing investigation, the attorney declined to issue an immediate public statement.',
        question_text_vi: 'Không muốn làm phương hại đến cuộc điều tra đang diễn ra, luật sư đã từ chối đưa ra tuyên bố công khai ngay lúc này.',
        target_vocabularies: [
          { word: 'compromise', meaning_order: 2, meaning_vi: 'làm phương hại, gây tổn hại', pos: 'verb', ipa: '/ˈkɒm.prə.maɪz/' }
        ],
        question_data: {
          options: [
            { key: 'A', text: 'wishing', is_correct: true },
            { key: 'B', text: 'wished', is_correct: false },
            { key: 'C', text: 'having wished', is_correct: false },
            { key: 'D', text: 'to wish', is_correct: false },
          ],
          explanation_vi: 'Phủ định của mệnh đề phân từ dạng chủ động: "Not + V-ing" -> "Not wishing to...".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PARTICIPIAL_CLAUSES_ADVANCED',
        question_text_en: 'the final draft / Having meticulously revised / to the publisher / the manuscript, / she forwarded',
        question_text_vi: 'Sắp xếp câu mệnh đề hoàn thành phân từ.',
        question_data: {
          ordering_items: ['Having meticulously revised the manuscript,', 'she forwarded', 'the final draft to the publisher'],
          correct_answer: 'Having meticulously revised the manuscript, she forwarded the final draft to the publisher',
          explanation_vi: 'Cụm hoàn thành phân từ đứng đầu câu chỉ hành động xảy ra trước: Having meticulously revised...',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'PARTICIPIAL_CLAUSES_ADVANCED',
        question_text_en: 'Having _____ the summit after an exhausting ten-hour climb, the mountaineers set up their emergency shelter.',
        question_text_vi: 'Sau khi đã chạm tới đỉnh núi sau chuyến leo núi mệt nhoài 10 tiếng, những người leo núi dựng nơi trú ẩn khẩn cấp.',
        question_data: {
          correct_answer: 'reached',
          alternative_answers: ['reached', 'conquered'],
          explanation_vi: 'Cấu trúc hoàn thành phân từ "Having + V3/ed". Động từ hợp ngữ cảnh là "reached".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'PARTICIPIAL_CLAUSES_ADVANCED',
        question_text_en: 'deprived of / The delicate specimens, / perished / adequate ventilation, / overnight',
        question_text_vi: 'Sắp xếp câu chứa mệnh đề phân từ chèn giữa.',
        question_data: {
          ordering_items: ['The delicate specimens,', 'deprived of adequate ventilation,', 'perished overnight'],
          correct_answer: 'The delicate specimens, deprived of adequate ventilation, perished overnight',
          explanation_vi: 'Mệnh đề phân từ bị động được kẹp giữa hai dấu phẩy bổ nghĩa cho danh từ: "deprived of adequate ventilation".',
        }
      },
    ]
  },

  // 5. FORMAL SUBJUNCTIVE MOOD
  {
    code: 'SUBJUNCTIVE_MOOD_FORMAL',
    name_en: 'Formal Subjunctive Mood',
    name_vi: 'Thể Giả định Trang trọng',
    category: 'ADVANCED_SYNTAX',
    cefr_level: 'C1',
    structure_pattern: 'S + demand/insist/recommend + that + S + (should) + V-bare | It is essential/imperative that + S + V-bare',
    description_vi: 'Thể hiện ý muốn, yêu cầu, kiến nghị hoặc sự khẩn thiết với động từ nguyên mẫu không chia (bare infinitive) sau liên từ that.',
    items: [
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SUBJUNCTIVE_MOOD_FORMAL',
        question_text_en: 'The independent auditor recommended that the corporation _____ an external forensic investigation immediately.',
        question_text_vi: 'Kiểm toán viên độc lập kiến nghị tập đoàn nên tiến hành một cuộc điều tra pháp y độc lập từ bên ngoài ngay lập tức.',
        question_data: {
          options: [
            { key: 'A', text: 'initiates', is_correct: false },
            { key: 'B', text: 'initiate', is_correct: true },
            { key: 'C', text: 'initiated', is_correct: false },
            { key: 'D', text: 'will initiate', is_correct: false },
          ],
          explanation_vi: 'Thể giả định trong tiếng Anh trang trọng: sau động từ "recommend that", mệnh đề phụ dùng động từ nguyên mẫu không "to": "initiate".',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'SUBJUNCTIVE_MOOD_FORMAL',
        question_text_en: 'It is imperative that every medical practitioner _____ (adhere) rigorously to the updated hygiene protocols.',
        question_text_vi: 'Điều bắt buộc là mọi bác sĩ và nhân viên y tế phải tuân thủ nghiêm ngặt các quy chuẩn vệ sinh mới cập nhật.',
        target_vocabularies: [
          { word: 'imperative', meaning_order: 1, meaning_vi: 'bắt buộc, cấp thiết', pos: 'adj', ipa: '/ɪmˈper.ə.tɪv/' }
        ],
        question_data: {
          correct_answer: 'adhere',
          alternative_answers: ['adhere'],
          explanation_vi: 'Cấu trúc "It is imperative that + S + V(bare)" -> động từ giữ nguyên mẫu "adhere" (dù chủ ngữ "every medical practitioner" là số ít).',
        }
      },
      {
        question_type: 'MULTIPLE_CHOICE',
        exercise_type: 'SUBJUNCTIVE_MOOD_FORMAL',
        question_text_en: 'The magistrate insisted that the defendant _____ present during the cross-examination of key witnesses.',
        question_text_vi: 'Thẩm phán nhấn mạnh yêu cầu bị cáo phải có mặt trong suốt buổi đối chất với các nhân chứng chủ chốt.',
        question_data: {
          options: [
            { key: 'A', text: 'is', is_correct: false },
            { key: 'B', text: 'was', is_correct: false },
            { key: 'C', text: 'be', is_correct: true },
            { key: 'D', text: 'being', is_correct: false },
          ],
          explanation_vi: 'Sau "insisted that", động từ "to be" ở thể giả định luôn ở dạng nguyên thể "be".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'SUBJUNCTIVE_MOOD_FORMAL',
        question_text_en: 'the revised draft / that the author submit / before Friday / The editor requested',
        question_text_vi: 'Sắp xếp câu giả định với requested that.',
        question_data: {
          ordering_items: ['The editor requested', 'that the author submit', 'the revised draft before Friday'],
          correct_answer: 'The editor requested that the author submit the revised draft before Friday',
          explanation_vi: 'Cấu trúc: S + requested that + S + V(bare) + Object.',
        }
      },
      {
        question_type: 'FILL_BLANK',
        exercise_type: 'SUBJUNCTIVE_MOOD_FORMAL',
        question_text_en: 'It is essential that the emergency consignment _____ (dispatch) without any bureaucratic delay.',
        question_text_vi: 'Điều thiết yếu là chuyến hàng cứu trợ khẩn cấp phải được gửi đi mà không bị bất kỳ sự chậm trễ hành chính nào.',
        target_vocabularies: [
          { word: 'consignment', meaning_order: 1, meaning_vi: 'lô hàng, chuyến hàng gửi', pos: 'noun', ipa: '/kənˈsaɪn.mənt/' }
        ],
        question_data: {
          correct_answer: 'be dispatched',
          alternative_answers: ['be dispatched'],
          explanation_vi: 'Thể giả định bị động: "that + S + be + V3/ed" -> "be dispatched".',
        }
      },
      {
        question_type: 'ORDERING',
        exercise_type: 'SUBJUNCTIVE_MOOD_FORMAL',
        question_text_en: 'be notified / that all stakeholders / promptly / We demand',
        question_text_vi: 'Sắp xếp câu giả định bị động với demand that.',
        question_data: {
          ordering_items: ['We demand', 'that all stakeholders', 'be notified promptly'],
          correct_answer: 'We demand that all stakeholders be notified promptly',
          explanation_vi: 'Cấu trúc: We demand that + S + be + V3/ed + adverb.',
        }
      },
    ]
  },
];

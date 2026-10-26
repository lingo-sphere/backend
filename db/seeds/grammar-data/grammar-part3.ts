/**
 * @file grammar-part3.ts
 * @description Dữ liệu hạt giống cho các chủ điểm ngữ pháp từ 31 đến 44 (Phân từ, Sự hòa hợp S-V, Liên từ, Giới từ, Mạo từ, Từ chỉ lượng, Đảo ngữ, Thức giả định, Câu tường thuật, Câu hỏi đuôi, Cấu trúc song song)
 */

import type { GrammarPointSeedItem } from '../grammar-points-44.seed';

export const GRAMMAR_PART3_DATA: GrammarPointSeedItem[] = [
  // ============================================================================
  // 31. PARTICIPLES AND PARTICIPIAL CLAUSES
  // ============================================================================
  {
    title_en: 'Participles and Participial Clauses',
    title_vi: 'Phân từ và Mệnh đề phân từ (V-ing / Having V3 / V3-ed)',
    slug: 'participles-and-participial-clauses',
    category: 'PARTICIPLES',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/participles-and-participial-clauses.jpg',
    description_en: 'Participial clauses used to express cause, sequence of events, condition, or simultaneous actions efficiently.',
    description_vi: 'Mệnh đề phân từ dùng để diễn đạt nguyên nhân, chuỗi hành động trước sau, điều kiện hoặc hai hành động diễn ra đồng thời.',
    rule_vi: 'Hai mệnh đề phải cùng chủ ngữ. Chủ động dùng V-ing. Hành động xảy ra trước dùng Having + V3/ed. Bị động dùng V3/ed.',
    structure_form: 'V-ing / Having + V3/ed / V3/ed, S + V + O',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Mệnh đề Phân từ Hiện tại Chủ động (Present Participle: V-ing)',
        pattern: 'V-ing + Object, S + V + O',
        explanation: 'Diễn tả hành động diễn ra đồng thời hoặc nguyên nhân chủ động của chủ ngữ chính.',
        examples: [
          { sentence_en: 'Reviewing the quarterly balance sheets, the chief financial officer noticed substantial tax deductions.', sentence_vi: 'Khi xem xét bảng cân đối kế toán hàng quý, giám đốc tài chính đã nhận thấy những khoản khấu trừ thuế đáng kể.', highlight: 'Reviewing the sheets' },
          { sentence_en: 'Arriving at the international airport terminal, the foreign delegation was greeted by diplomatic staff.', sentence_vi: 'Khi đến nhà ga sân bay quốc tế, phái đoàn nước ngoài đã được nhân viên ngoại giao đón tiếp.', highlight: 'Arriving at the terminal' },
          { sentence_en: 'Realizing that the delivery deadline was approaching, the factory manager authorized weekend overtime.', sentence_vi: 'Nhận thấy thời hạn giao hàng đang đến gần, giám đốc nhà máy đã cho phép làm thêm giờ vào cuối tuần.', highlight: 'Realizing that' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Mệnh đề Phân từ Hoàn thành (Perfect Participle: Having + V3/ed)',
        pattern: 'Having + V3/ed + Object, S + V + O',
        explanation: 'Nhấn mạnh hành động ở vế phân từ đã hoàn thành xong xuôi trước khi hành động ở mệnh đề chính bắt đầu.',
        examples: [
          { sentence_en: 'Having finalized the lease negotiations, the retailer prepared for the store grand opening.', sentence_vi: 'Sau khi hoàn tất việc đàm phán hợp đồng thuê, nhà bán lẻ đã chuẩn bị cho lễ khai trương cửa hàng.', highlight: 'Having finalized the lease' },
          { sentence_en: 'Having obtained approval from municipal regulators, the construction company broke ground on the commercial center.', sentence_vi: 'Sau khi nhận được sự chấp thuận từ các cơ quan quản lý đô thị, công ty xây dựng đã khởi công trung tâm thương mại.', highlight: 'Having obtained approval' },
          { sentence_en: 'Having reviewed dozens of competitive vendor bids, the committee selected the most cost-effective supplier.', sentence_vi: 'Sau khi xem xét hàng chục hồ sơ dự thầu cạnh tranh, ủy ban đã chọn nhà cung ứng có chi phí hợp lý nhất.', highlight: 'Having reviewed dozens' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Mệnh đề Quá khứ Phân từ Bị động (Past Participle: V3/ed)',
        pattern: 'V3/ed (+ by Agent / preposition), S + V + O',
        explanation: 'Chủ ngữ của mệnh đề chính là đối tượng chịu tác động của hành động.',
        examples: [
          { sentence_en: 'Impressed by the applicant\'s portfolio and credentials, the hiring panel offered her the creative director role.', sentence_vi: 'Bị ấn tượng bởi hồ sơ năng lực và các chứng chỉ của ứng viên, hội đồng tuyển dụng đã đề nghị cô đảm nhận vị trí giám đốc sáng tạo.', highlight: 'Impressed by the portfolio' },
          { sentence_en: 'Located conveniently adjacent to the central station, our boutique hotel attracts frequent business commuters.', sentence_vi: 'Được tọa lạc thuận tiện ngay cạnh nhà ga trung tâm, khách sạn cao cấp của chúng tôi thu hút những người đi công tác thường xuyên.', highlight: 'Located conveniently' },
          { sentence_en: 'Equipped with the latest diagnostic machinery, our automotive repair center provides rapid vehicular inspections.', sentence_vi: 'Được trang bị máy móc chẩn đoán tối tân nhất, trung tâm sửa chữa ô tô của chúng tôi cung cấp dịch vụ kiểm định xe nhanh chóng.', highlight: 'Equipped with the latest machinery' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Recognizing the growing market demand for electric vehicles, automakers are investing billions in battery factories.', sentence_vi: 'Nhận thức được nhu cầu thị trường ngày càng tăng đối với xe điện, các hãng ô tô đang đầu tư hàng tỷ USD vào các nhà máy pin.' },
      { sentence_en: 'Having completed the executive management training program, Mr. Chen was promoted to regional director.', sentence_vi: 'Sau khi hoàn thành chương trình đào tạo quản lý điều hành, ông Chen đã được thăng chức giám đốc khu vực.' },
      { sentence_en: 'Manufactured according to rigorous quality control standards, our precision surgical instruments guarantee safety.', sentence_vi: 'Được sản xuất theo các tiêu chuẩn kiểm soát chất lượng nghiêm ngặt, các dụng cụ phẫu thuật chính xác của chúng tôi đảm bảo an toàn tuyệt đối.' },
    ],
    common_mistakes: 'Lỗi phân từ treo (Dangling participle) khi chủ ngữ của mệnh đề phân từ không trùng với chủ ngữ của mệnh đề chính (Ví dụ sai: Walking into the room, the phone rang -> cái điện thoại không thể đi vào phòng).',
    usage_notes: 'Bí quyết TOEIC: Đứng đầu câu trước dấu phẩy ("_____, S + V + O"), nếu phía sau có tân ngữ danh từ -> CHỌN V-ing; nếu theo sau là giới từ (by/at/in/with) -> CHỌN V3/ed.',
    toeic_relevance: 0.96,
    practice_count: 390,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 32. SUBJECT-VERB AGREEMENT: BASIC RULES
  // ============================================================================
  {
    title_en: 'Subject-Verb Agreement: Basic Rules',
    title_vi: 'Sự hòa hợp Chủ ngữ - Động từ: Các quy tắc cơ bản',
    slug: 'subject-verb-agreement-basic',
    category: 'AGREEMENT',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/subject-verb-agreement-basic.jpg',
    description_en: 'Fundamental rules dictating that singular subjects take singular verbs and plural subjects take plural verbs.',
    description_vi: 'Quy tắc cơ bản: Chủ ngữ số ít đi với động từ số ít (thêm s/es hoặc is/was/has), chủ ngữ số nhiều đi với động từ số nhiều (nguyên mẫu hoặc are/were/have).',
    rule_vi: 'Chủ ngữ có cụm giới từ xen giữa (N1 + of/with/along with + N2) thì động từ luôn chia theo danh từ chính N1 đứng đầu.',
    structure_form: 'Singular Subject + Singular Verb | Plural Subject + Plural Verb',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Chủ ngữ có cụm giới từ xen giữa (N1 + Prepositional Phrase + Verb)',
        pattern: 'N1 (chính) + of / with / along with / together with / as well as + N2 + V(chia theo N1)',
        explanation: 'Động từ chính luôn hòa hợp với N1, bỏ qua các danh từ phụ đứng trong cụm giới từ.',
        examples: [
          { sentence_en: 'The list of approved corporate vendors has been published on the intranet portal.', sentence_vi: 'Danh sách các nhà cung ứng doanh nghiệp đã được phê duyệt đã được công bố trên cổng mạng nội bộ.', highlight: 'The list ... has been published' },
          { sentence_en: 'The regional branch manager, along with her assistant, attends all executive summits.', sentence_vi: 'Trưởng chi nhánh khu vực, cùng với trợ lý của cô ấy, tham dự tất cả các hội nghị thượng đỉnh điều hành.', highlight: 'manager ... attends' },
          { sentence_en: 'The quality of the manufactured optical lenses satisfies international precision benchmarks.', sentence_vi: 'Chất lượng của các tròng kính quang học được sản xuất đáp ứng các tiêu chuẩn chính xác quốc tế.', highlight: 'The quality ... satisfies' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Chủ ngữ là Danh động từ hoặc Mệnh đề danh từ (Gerund / That-clause)',
        pattern: 'V-ing / To-V / That + S + V + Verb(số ít)',
        explanation: 'Khi một hành động hoặc một mệnh đề làm chủ ngữ, động từ luôn chia ở dạng số ít.',
        examples: [
          { sentence_en: 'Analyzing consumer purchasing patterns requires sophisticated statistical modeling software.', sentence_vi: 'Việc phân tích các mô hình mua sắm của người tiêu dùng đòi hỏi phần mềm mô hình hóa thống kê tinh vi.', highlight: 'Analyzing ... requires' },
          { sentence_en: 'Maintaining high standards of customer satisfaction is the primary mission of our firm.', sentence_vi: 'Việc duy trì các tiêu chuẩn cao về sự hài lòng của khách hàng là sứ mệnh hàng đầu của công ty chúng tôi.', highlight: 'Maintaining ... is' },
          { sentence_en: 'That our enterprise secured the government defense contract surprises industry observers.', sentence_vi: 'Việc doanh nghiệp của chúng tôi giành được hợp đồng quốc phòng của chính phủ làm các nhà quan sát ngành ngạc nhiên.', highlight: 'That our enterprise ... surprises' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Hai chủ ngữ nối bằng AND vs Một đối tượng duy nhất',
        pattern: 'N1 and N2 + V(số nhiều) | N1 and N2 (cùng 1 người/món đồ) + V(số ít)',
        explanation: 'Nếu hai danh từ chỉ hai đối tượng khác nhau chia số nhiều; nếu chỉ cùng một người hoặc một món ăn/khái niệm chia số ít.',
        examples: [
          { sentence_en: 'The lead software architect and the database administrator work together on cloud migrations.', sentence_vi: 'Kiến trúc sư phần mềm trưởng và quản trị viên cơ sở dữ liệu làm việc cùng nhau trong các dự án di chuyển lên đám mây.', highlight: 'architect and ... administrator work' },
          { sentence_en: 'The president and chief executive officer of the corporation has just arrived at the terminal.', sentence_vi: 'Chủ tịch kiêm tổng giám đốc điều hành của tập đoàn vừa mới đến nhà ga (cùng 1 người).', highlight: 'president and chief ... has just arrived' },
          { sentence_en: 'Research and development continues to receive the largest allocation of annual venture funding.', sentence_vi: 'Nghiên cứu và phát triển (R&D - một lĩnh vực duy nhất) tiếp tục nhận được phần phân bổ lớn nhất từ quỹ đầu tư mạo hiểm hàng năm.', highlight: 'Research and development continues' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The production cost of these customized microchips fluctuates based on silicon prices.', sentence_vi: 'Chi phí sản xuất của các vi mạch tùy chỉnh này biến động dựa trên giá silicon.' },
      { sentence_en: 'Upgrading the legacy corporate database infrastructure takes approximately three weeks.', sentence_vi: 'Việc nâng cấp cơ sở hạ tầng cơ sở dữ liệu doanh nghiệp cũ mất khoảng ba tuần.' },
      { sentence_en: 'The director as well as his regional managers is committed to improving workplace safety.', sentence_vi: 'Giám đốc cũng như các nhà quản lý khu vực của ông đều cam kết cải thiện an toàn nơi làm việc.' },
    ],
    common_mistakes: 'Nhìn vào danh từ đứng ngay sát trước động từ để chia (Ví dụ: "The box of tools are heavy" -> SAI; danh từ chính là "The box" số ít nên phải chia "IS heavy").',
    usage_notes: 'Bẫy số 1 trong TOEIC Part 5: Đề thi thường cố tình chèn một cụm giới từ thật dài ở giữa Chủ ngữ và Động từ để đánh lừa thí sinh. Hãy gạch chân Danh từ đứng đầu để chia đúng động từ.',
    toeic_relevance: 0.99,
    practice_count: 490,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 33. SUBJECT-VERB AGREEMENT: ADVANCED RULES
  // ============================================================================
  {
    title_en: 'Subject-Verb Agreement: Advanced Rules (Either/Neither, Each/Every, The number of)',
    title_vi: 'Sự hòa hợp Chủ ngữ - Động từ nâng cao: Either/Neither, Each/Every, The number vs A number',
    slug: 'subject-verb-agreement-advanced',
    category: 'AGREEMENT',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/subject-verb-agreement-advanced.jpg',
    description_en: 'Complex agreement patterns involving correlative pairs (either/or, neither/nor), quantifiers (each, every), and number expressions.',
    description_vi: 'Các quy tắc hòa hợp phức tạp liên quan đến cặp liên từ (Either...or, Neither...nor chia theo chủ ngữ gần nhất), Each/Every luôn chia số ít, và phân biệt The number of vs A number of.',
    rule_vi: 'Either...or / Neither...nor / Not only...but also -> chia theo chủ ngữ N2 (gần động từ nhất). Each / Every + N -> chia động từ số ít. The number of + N(số nhiều) + V(số ít). A number of + N(số nhiều) + V(số nhiều).',
    structure_form: 'Either N1 or N2 + V(chia theo N2) | The number of + N-plural + V-singular | A number of + N-plural + V-plural',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Either...or / Neither...nor: Chia theo chủ ngữ gần nhất (Proximity Rule)',
        pattern: 'Either N1 or N2 + Verb(chia theo N2) | Neither N1 nor N2 + Verb(chia theo N2)',
        explanation: 'Động từ luôn hòa hợp với danh từ đứng liền ngay trước nó (N2).',
        examples: [
          { sentence_en: 'Neither the head manager nor the assistant supervisors were aware of the revised policy.', sentence_vi: 'Cả trưởng phòng lẫn các giám sát viên trợ lý đều không biết về chính sách đã được sửa đổi.', highlight: 'nor the supervisors were' },
          { sentence_en: 'Either the department director or his deputy attends the executive planning session.', sentence_vi: 'Hoặc giám đốc bộ phận hoặc phó giám đốc sẽ tham dự phiên lập kế hoạch điều hành.', highlight: 'or his deputy attends' },
          { sentence_en: 'Not only the senior technicians but also the junior intern is invited to the innovation awards.', sentence_vi: 'Không chỉ các kỹ thuật viên cao cấp mà ngay cả bạn thực tập sinh mới cũng được mời đến lễ trao giải đổi mới.', highlight: 'intern is invited' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'The number of (Số ít) vs A number of (Số nhiều)',
        pattern: 'The number of + N(số nhiều) + V(số ít) | A number of + N(số nhiều) + V(số nhiều)',
        explanation: '"The number of" có nghĩa là số lượng (con số cụ thể -> chia số ít). "A number of" có nghĩa là nhiều (many -> chia số nhiều).',
        examples: [
          { sentence_en: 'The number of international applicants seeking technology visas has increased substantially.', sentence_vi: 'Số lượng ứng viên quốc tế nộp đơn xin thị thực công nghệ đã tăng lên đáng kể.', highlight: 'The number of ... has increased' },
          { sentence_en: 'A number of qualified candidates have submitted their digital resumes for the engineering opening.', sentence_vi: 'Một số lượng lớn các ứng viên đủ năng lực đã nộp sơ yếu lý lịch điện tử cho vị trí tuyển dụng kỹ thuật.', highlight: 'A number of ... have submitted' },
          { sentence_en: 'The number of defective items detected on the assembly line remains below one percent.', sentence_vi: 'Số lượng sản phẩm bị lỗi được phát hiện trên dây chuyền lắp ráp vẫn duy trì dưới mức một phần trăm.', highlight: 'The number of ... remains' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Each / Every / Everyone / Everything luôn đi với Động từ số ít',
        pattern: 'Each / Every + N(đếm được số ít) + V(số ít) | Each of + N(số nhiều) + V(số ít)',
        explanation: 'Bất kể có of + danh từ số nhiều hay không, Each và Every luôn luôn chia động từ ở dạng số ít.',
        examples: [
          { sentence_en: 'Each of the regional branch offices submits its monthly sales report by the fifth.', sentence_vi: 'Mỗi văn phòng chi nhánh khu vực đều nộp báo cáo doanh số hàng tháng trước ngày mùng năm.', highlight: 'Each of the offices submits' },
          { sentence_en: 'Every employee in our manufacturing facility is required to wear safety goggles and helmets.', sentence_vi: 'Mọi nhân viên trong cơ sở sản xuất của chúng tôi đều được yêu cầu phải đeo kính bảo hộ và mũ bảo hiểm.', highlight: 'Every employee ... is required' },
          { sentence_en: 'Everyone who registered for the digital marketing seminar receives complimentary training materials.', sentence_vi: 'Tất cả những ai đã đăng ký tham gia hội thảo tiếp thị số đều nhận được tài liệu đào tạo miễn phí.', highlight: 'Everyone ... receives' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The number of tourists visiting the historic coastal resort has reached a record high.', sentence_vi: 'Số lượng du khách đến thăm khu nghỉ dưỡng ven biển lịch sử đã đạt mức cao kỷ lục.' },
      { sentence_en: 'A number of prominent international investors are considering funding the renewable energy project.', sentence_vi: 'Nhiều nhà đầu tư quốc tế nổi bật đang cân nhắc tài trợ cho dự án năng lượng tái tạo.' },
      { sentence_en: 'Neither the financial statements nor the audit report reveals any discrepancies in the balance sheet.', sentence_vi: 'Cả báo cáo tài chính lẫn báo cáo kiểm toán đều không tiết lộ bất kỳ sự sai lệch nào trong bảng cân đối kế toán.' },
    ],
    common_mistakes: 'Chia động từ số nhiều cho "The number of" (Sai: The number of students are increasing -> đúng: The number of students IS increasing).',
    usage_notes: 'Thần chú ghi nhớ TOEIC: "The" đi với số ít (The -> singular), "A" đi với số nhiều (A number of = Many -> plural).',
    toeic_relevance: 0.98,
    practice_count: 460,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 34. CONJUNCTIONS: COORDINATING & CORRELATIVE
  // ============================================================================
  {
    title_en: 'Conjunctions: Coordinating & Correlative',
    title_vi: 'Liên từ kết hợp (FANBOYS) và Liên từ tương quan (Both...and, Not only...but also)',
    slug: 'conjunctions-coordinating-correlative',
    category: 'CONJUNCTIONS',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/conjunctions-coordinating-correlative.jpg',
    description_en: 'Conjunctions that connect words, phrases, or independent clauses of equal grammatical importance.',
    description_vi: 'Các liên từ liên kết các từ, cụm từ hoặc mệnh đề độc lập có cùng tầm quan trọng ngữ pháp: FANBOYS (For, And, Nor, But, Or, Yet, So) và cặp tương quan.',
    rule_vi: 'Both...and (cả hai), Either...or (hoặc cái này hoặc cái kia), Neither...nor (không cái này cũng không cái kia), Not only...but also (không những mà còn), Whether...or (liệu có hay không). Hai vế nối phải song song đồng dạng về từ loại.',
    structure_form: 'both A and B | either A or B | neither A nor B | not only A but also B',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Liên từ tương quan (Correlative Conjunctions)',
        pattern: 'Both A and B | Not only A but also B | Whether A or B',
        explanation: 'A và B phải cùng dạng ngữ pháp (cùng là danh từ, tính từ hoặc cụm giới từ).',
        examples: [
          { sentence_en: 'Our firm offers both competitive salaries and comprehensive healthcare coverage to all staff.', sentence_vi: 'Công ty chúng tôi cung cấp cả mức lương cạnh tranh lẫn bảo hiểm y tế toàn diện cho toàn bộ nhân viên.', highlight: 'both ... and' },
          { sentence_en: 'The newly launched tablet is not only remarkably lightweight but also exceptionally durable.', sentence_vi: 'Chiếc máy tính bảng mới ra mắt không chỉ nhẹ một cách đáng kinh ngạc mà còn đặc biệt bền bỉ.', highlight: 'not only ... but also' },
          { sentence_en: 'The committee must determine whether to expand domestic production or outsource assembly overseas.', sentence_vi: 'Ủy ban phải xác định liệu nên mở rộng sản xuất trong nước hay thuê ngoài việc lắp ráp ra nước ngoài.', highlight: 'whether ... or' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Liên từ kết hợp FANBOYS (Coordinating Conjunctions)',
        pattern: 'Independent Clause 1, + for/and/nor/but/or/yet/so + Independent Clause 2',
        explanation: 'Nối hai mệnh đề độc lập hoàn chỉnh, bắt buộc có dấu phẩy đi trước liên từ.',
        examples: [
          { sentence_en: 'The quarterly sales targets were aggressive, but our dedicated marketing team surpassed them.', sentence_vi: 'Các chỉ tiêu doanh số hàng quý rất thách thức, nhưng đội ngũ tiếp thị tận tâm của chúng tôi đã vượt qua chúng.', highlight: ', but' },
          { sentence_en: 'The server components experienced severe overheating, so the system triggered an emergency shutdown.', sentence_vi: 'Các linh kiện máy chủ bị quá nhiệt nghiêm trọng, vì vậy hệ thống đã kích hoạt việc tắt khẩn cấp.', highlight: ', so' },
          { sentence_en: 'The candidate possessed impressive academic degrees, yet he lacked practical project leadership experience.', sentence_vi: 'Ứng viên sở hữu các văn bằng học thuật ấn tượng, thế nhưng anh ấy lại thiếu kinh nghiệm lãnh đạo dự án thực tế.', highlight: ', yet' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Both the graphic design agency and the corporate marketing team reviewed the promotional flyers.', sentence_vi: 'Cả công ty thiết kế đồ họa và đội ngũ tiếp thị doanh nghiệp đều đã xem lại các tờ rơi quảng cáo.' },
      { sentence_en: 'You can either pay for your subscription online with a credit card or remit a bank wire transfer.', sentence_vi: 'Bạn có thể thanh toán phí đăng ký trực tuyến bằng thẻ tín dụng hoặc chuyển khoản qua ngân hàng.' },
      { sentence_en: 'The software update not only resolved persistent security flaws but also doubled processing speed.', sentence_vi: 'Bản cập nhật phần mềm không những giải quyết các lỗi bảo mật kéo dài mà còn tăng gấp đôi tốc độ xử lý.' },
    ],
    common_mistakes: 'Ghép sai cặp liên từ tương quan (VD: both...or -> SAI; neither...or -> SAI; bắt buộc: both...AND; either...OR; neither...NOR).',
    usage_notes: 'Cặp bài trùng trong đề TOEIC Part 5: Nếu thấy phía sau có chữ "AND" thì trước đó 99% chọn "BOTH"; thấy "OR" thì chọn "EITHER"; thấy "NOR" thì chọn "NEITHER".',
    toeic_relevance: 0.97,
    practice_count: 430,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 35. SUBORDINATING CONJUNCTIONS: CONCESSION & REASON
  // ============================================================================
  {
    title_en: 'Subordinating Conjunctions: Concession & Reason (Although vs In spite of, Because vs Because of)',
    title_vi: 'Liên từ phụ thuộc: Nhượng bộ và Nguyên nhân (Although vs In spite of, Because vs Because of)',
    slug: 'subordinating-conjunctions-clauses-of-concession-reason',
    category: 'CONJUNCTIONS',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/subordinating-conjunctions-clauses-of-concession-reason.jpg',
    description_en: 'Crucial distinction between conjunctions followed by full clauses (S+V) versus prepositions followed by nouns/noun phrases.',
    description_vi: 'Quy tắc phân biệt sống còn giữa liên từ đi với Mệnh đề (S + V) và giới từ đi với Cụm danh từ / V-ing (Noun / Noun Phrase).',
    rule_vi: 'Mệnh đề (S+V): Although / Even though / Though / Because / Since / As. Cụm danh từ (Noun/V-ing): Despite / In spite of / Because of / Due to / Owing to / Thanks to.',
    structure_form: 'Although/Because + S + V, S + V | Despite/Because of + Noun Phrase/V-ing, S + V',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Chỉ sự Nhượng bộ: Mệnh đề (Although) vs Cụm danh từ (Despite/In spite of)',
        pattern: 'Although / Even though + S + V, S + V | Despite / In spite of + Noun/V-ing, S + V',
        explanation: 'Mặc dù... nhưng... Tuyệt đối không dùng "but" trong câu đã có Although.',
        examples: [
          { sentence_en: 'Although the weather was extremely inclement, international flight operations proceeded on schedule.', sentence_vi: 'Mặc dù thời tiết vô cùng khắc nghiệt, các hoạt động chuyến bay quốc tế vẫn diễn ra đúng lịch trình.', highlight: 'Although the weather was' },
          { sentence_en: 'Despite severe global supply chain bottlenecks, our company achieved record annual export figures.', sentence_vi: 'Bất chấp những nút thắt nghẽn chuỗi cung ứng toàn cầu nghiêm trọng, công ty chúng tôi vẫn đạt con số xuất khẩu hàng năm kỷ lục.', highlight: 'Despite severe bottlenecks' },
          { sentence_en: 'In spite of having limited financial resources, the technology startup built an impressive prototype.', sentence_vi: 'Mặc dù có nguồn lực tài chính hạn chế, công ty khởi nghiệp công nghệ đã xây dựng được một mẫu thử nghiệm ấn tượng.', highlight: 'In spite of having' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Chỉ Nguyên nhân: Mệnh đề (Because/Since) vs Cụm danh từ (Because of / Due to)',
        pattern: 'Because / Since / As + S + V, S + V | Because of / Due to / Owing to + Noun/V-ing, S + V',
        explanation: 'Bởi vì... nên... Phía sau Due to / Because of là danh từ hoặc cụm danh từ.',
        examples: [
          { sentence_en: 'Because consumer confidence declined unexpectedly, retail sales experienced a noticeable downturn.', sentence_vi: 'Bởi vì niềm tin của người tiêu dùng sụt giảm ngoài dự kiến, doanh số bán lẻ đã trải qua một đợt suy thoái rõ rệt.', highlight: 'Because consumer confidence declined' },
          { sentence_en: 'Due to severe traffic congestion on the coastal highway, the executive missed his scheduled flight.', sentence_vi: 'Do tình trạng ùn tắc giao thông nghiêm trọng trên đường cao tốc ven biển, vị giám đốc đã lỡ chuyến bay dự kiến.', highlight: 'Due to severe traffic congestion' },
          { sentence_en: 'The flight to Seoul was rescheduled owing to sudden adverse meteorological conditions.', sentence_vi: 'Chuyến bay đi Seoul đã được dời lại do các điều kiện khí tượng bất lợi đột ngột.', highlight: 'owing to sudden adverse conditions' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Although corporate profits grew by fifteen percent, executive management remained cautious about hiring.', sentence_vi: 'Mặc dù lợi nhuận doanh nghiệp tăng 15%, ban điều hành vẫn thận trọng trong việc tuyển dụng.' },
      { sentence_en: 'Because of unanticipated logistical challenges, product shipments may be delayed by forty-eight hours.', sentence_vi: 'Vì những thách thức hậu cần không lường trước được, việc giao hàng có thể bị chậm trễ 48 giờ.' },
      { sentence_en: 'Despite working under intense deadline pressure, the design team maintained meticulous attention to detail.', sentence_vi: 'Mặc dù làm việc dưới áp lực hạn chót gay gắt, nhóm thiết kế vẫn duy trì sự tỉ mỉ đến từng chi tiết.' },
    ],
    common_mistakes: 'Dùng "Despite of" (sai: Despite KHÔNG BAO GIỜ có of, chỉ có IN SPITE OF). Điền Although trước một Cụm danh từ (Sai: Although the rain -> đúng: Despite the rain).',
    usage_notes: 'Kỹ năng làm bài TOEIC 5 giây: Bước 1: Nhìn sau chỗ trống là Mệnh đề (có Động từ chia thì) hay Cụm danh từ. Nếu là Mệnh đề -> CHỌN Although/Because; nếu là Cụm danh từ -> CHỌN Despite/Due to.',
    toeic_relevance: 0.99,
    practice_count: 510,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 36. PREPOSITIONS OF TIME AND PLACE: IN, ON, AT
  // ============================================================================
  {
    title_en: 'Prepositions of Time and Place: In, On, At',
    title_vi: 'Giới từ chỉ Thời gian và Nơi chốn: In, On, At',
    slug: 'prepositions-of-time-and-place',
    category: 'PREPOSITIONS',
    cefr_level: 'A1',
    image_url: '/vocabulary/grammar/prepositions-of-time-and-place.jpg',
    description_en: 'Rules governing the pyramid hierarchy of in, on, at for expressing points of time and physical locations.',
    description_vi: 'Kim tự tháp giới từ In, On, At diễn tả thời gian và không gian: In (rộng nhất/bao quát) -> On (cụ thể hơn/bề mặt/ngày) -> At (chính xác tuyệt đối/địa chỉ cụ thể/giờ).',
    rule_vi: 'Thời gian: In (năm/tháng/mùa/thế kỷ), On (thứ/ngày trong tuần/ngày cụ thể), At (giờ/thời điểm chính xác/at noon/at midnight). Nơi chốn: In (quốc gia/thành phố/không gian kín), On (tên đường/tầng lầu/bề mặt), At (địa chỉ nhà số cụ thể/địa điểm cụ thể).',
    structure_form: 'in + year/month/city | on + day/date/street | at + time/exact address',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Giới từ chỉ Thời gian (In, On, At Time)',
        pattern: 'In (tháng/năm/mùa) | On (ngày/thứ) | At (giờ cụ thể)',
        explanation: 'In 2026, in May; On Monday, on July 15th; At 8:30 AM, at noon.',
        examples: [
          { sentence_en: 'The quarterly shareholder meeting will commence promptly at nine o\'clock on Thursday morning.', sentence_vi: 'Cuộc họp cổ đông hàng quý sẽ bắt đầu chính xác vào lúc chín giờ sáng thứ Năm.', highlight: 'at nine o\'clock on Thursday' },
          { sentence_en: 'Our enterprise was established in 2012 and achieved nationwide market leadership within five years.', sentence_vi: 'Doanh nghiệp của chúng tôi được thành lập vào năm 2012 và đã vươn lên dẫn đầu thị trường toàn quốc trong vòng năm năm.', highlight: 'in 2012' },
          { sentence_en: 'The promotional marketing campaign is scheduled to launch in early October before the holiday rush.', sentence_vi: 'Chiến dịch tiếp thị khuyến mãi dự kiến sẽ khởi động vào đầu tháng Mười trước đợt cao điểm ngày lễ.', highlight: 'in early October' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Giới từ chỉ Nơi chốn (In, On, At Place)',
        pattern: 'In (quốc gia/thành phố/phòng) | On (đường/tầng) | At (địa chỉ cụ thể/tòa nhà)',
        explanation: 'In Tokyo, in the boardroom; On Fifth Avenue, on the third floor; At 123 Main Street, at the reception desk.',
        examples: [
          { sentence_en: 'Our corporate headquarters is located at 450 Lexington Avenue on the seventeenth floor.', sentence_vi: 'Trụ sở chính của tập đoàn chúng tôi tọa lạc tại số 450 Đại lộ Lexington ở tầng mười bảy.', highlight: 'at 450 Lexington ... on the seventeenth floor' },
          { sentence_en: 'The executive briefing will take place in Conference Room B on the second floor.', sentence_vi: 'Buổi họp giao ban điều hành sẽ diễn ra tại Phòng họp B trên tầng hai.', highlight: 'in Conference Room B on the second floor' },
          { sentence_en: 'Delegates arriving at the convention center should check in at the main registration kiosk.', sentence_vi: 'Các đại biểu đến trung tâm hội nghị nên làm thủ tục tại quầy đăng ký chính.', highlight: 'at the convention center ... at the kiosk' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The contract signing ceremony is scheduled at three o\'clock in the afternoon on Friday.', sentence_vi: 'Lễ ký kết hợp đồng được lên lịch vào lúc 3 giờ chiều ngày thứ Sáu.' },
      { sentence_en: 'She lives on Maple Street and works at the corporate research facility in Chicago.', sentence_vi: 'Cô ấy sống trên phố Maple và làm việc tại cơ sở nghiên cứu của tập đoàn ở Chicago.' },
      { sentence_en: 'All system updates will be deployed at midnight on Sunday to minimize operational disruptions.', sentence_vi: 'Tất cả các bản cập nhật hệ thống sẽ được triển khai vào nửa đêm Chủ nhật để giảm thiểu gián đoạn hoạt động.' },
    ],
    common_mistakes: 'Dùng "in" trước thứ/ngày (Sai: in Friday, in July 10th -> đúng: ON Friday, ON July 10th). Dùng "at" trước tên đường không có số nhà (Sai: at Wall Street -> đúng: ON Wall Street).',
    usage_notes: 'Lưu ý trong TOEIC: Trước ngày cụ thể có cả ngày lẫn tháng (ví dụ July 15) -> LUÔN CHỌN "ON", bất kể tháng đứng trước hay sau.',
    toeic_relevance: 0.94,
    practice_count: 350,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 37. PREPOSITIONAL PHRASES IN BUSINESS & TOEIC
  // ============================================================================
  {
    title_en: 'Prepositional Phrases in Business & TOEIC',
    title_vi: 'Cụm giới từ cố định trong kinh doanh & TOEIC (in charge of, on behalf of, prior to)',
    slug: 'prepositional-phrases-in-business-toeic',
    category: 'PREPOSITIONS',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/prepositional-phrases-in-business-toeic.jpg',
    description_en: 'Essential fixed prepositional idioms and combinations constantly tested in TOEIC Part 5, 6, and workplace correspondence.',
    description_vi: 'Các cụm giới từ cố định bắt buộc phải học thuộc lòng, xuất hiện với tần suất dày đặc trong các bài thi TOEIC Part 5, Part 6 và email công sở.',
    rule_vi: 'Học theo cụm cố định: in charge of (phụ trách), on behalf of (thay mặt), prior to (trước), in compliance with (tuân thủ theo), regardless of (bất kể), with respect to (về vấn đề).',
    structure_form: 'in charge of / on behalf of / prior to / in compliance with + Noun Phrase',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Cụm giới từ chỉ Trách nhiệm & Đại diện',
        pattern: 'in charge of | on behalf of | in response to + Noun Phrase',
        explanation: 'Diễn tả ai chịu trách nhiệm về cái gì hoặc thay mặt cho ai hành động.',
        examples: [
          { sentence_en: 'Ms. Katherine Howard is in charge of coordinating logistics for the international trade summit.', sentence_vi: 'Bà Katherine Howard chịu trách nhiệm điều phối hậu cần cho hội nghị thượng đỉnh thương mại quốc tế.', highlight: 'in charge of coordinating' },
          { sentence_en: 'On behalf of the entire board of directors, I extend heartfelt appreciation to our global employees.', sentence_vi: 'Thay mặt toàn thể hội đồng quản trị, tôi xin gửi lời cảm ơn chân thành tới các nhân viên toàn cầu của chúng ta.', highlight: 'On behalf of the entire board' },
          { sentence_en: 'In response to overwhelming customer inquiries, our enterprise introduced an automated chat assistance tool.', sentence_vi: 'Để phản hồi các thắc mắc dồn dập của khách hàng, doanh nghiệp của chúng tôi đã giới thiệu một công cụ hỗ trợ trò chuyện tự động.', highlight: 'In response to customer inquiries' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Cụm giới từ chỉ Thời gian & Quy chuẩn (Prior to, In compliance with)',
        pattern: 'prior to (= before) | in compliance with | regardless of + Noun Phrase',
        explanation: 'Prior to = before (đứng trước danh từ/V-ing). In compliance with = tuân thủ theo.',
        examples: [
          { sentence_en: 'All airline passengers must clear airport security screening prior to boarding the aircraft.', sentence_vi: 'Tất cả hành khách đi máy bay phải qua kiểm tra an ninh sân bay trước khi lên máy bay.', highlight: 'prior to boarding' },
          { sentence_en: 'The chemical manufacturing plant operates in strict compliance with federal environmental safety standards.', sentence_vi: 'Nhà máy sản xuất hóa chất hoạt động tuân thủ nghiêm ngặt các tiêu chuẩn an toàn môi trường của liên bang.', highlight: 'in strict compliance with' },
          { sentence_en: 'All qualified applicants will be considered regardless of nationality, age, or background.', sentence_vi: 'Tất cả các ứng viên đủ điều kiện sẽ được xem xét bất kể quốc tịch, độ tuổi hay lý lịch.', highlight: 'regardless of nationality' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Prior to the contract signing ceremony, both legal teams examined the non-disclosure agreements.', sentence_vi: 'Trước lễ ký kết hợp đồng, cả hai đội ngũ pháp lý đã xem xét các thỏa thuận không tiết lộ thông tin.' },
      { sentence_en: 'He was assigned to be in charge of the regional distribution warehouse expansion project.', sentence_vi: 'Anh được phân công phụ trách dự án mở rộng kho phân phối khu vực.' },
      { sentence_en: 'In accordance with municipal building codes, emergency exit signage must be illuminated at all times.', sentence_vi: 'Theo đúng các quy chuẩn xây dựng đô thị, biển báo lối thoát hiểm phải được chiếu sáng mọi lúc.' },
    ],
    common_mistakes: 'Dùng sai giới từ đi kèm cụm cố định (Ví dụ: in charge with -> SAI, phải là IN CHARGE OF; on behalf to -> SAI, phải là ON BEHALF OF).',
    usage_notes: 'Top 5 cụm giới từ "ăn điểm tuyệt đối" TOEIC Part 5: 1. prior to (+ N/V-ing); 2. in charge of; 3. on behalf of; 4. in compliance with; 5. in accordance with.',
    toeic_relevance: 0.99,
    practice_count: 520,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 38. ARTICLES: A, AN, THE & ZERO ARTICLE
  // ============================================================================
  {
    title_en: 'Articles: A, An, The & Zero Article',
    title_vi: 'Mạo từ: A, An, The và các trường hợp không dùng mạo từ',
    slug: 'articles-a-an-the-zero-article',
    category: 'ARTICLES',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/articles-a-an-the-zero-article.jpg',
    description_en: 'Guidelines for definite (the), indefinite (a/an), and zero articles based on specificity, countability, and context.',
    description_vi: 'Quy tắc dùng mạo từ không xác định (a/an: một đối tượng chung chưa xác định), mạo từ xác định (the: đối tượng đã biết rõ) và trường hợp không dùng mạo từ.',
    rule_vi: 'A đứng trước danh từ số ít đếm được bắt đầu bằng một phụ âm (âm /j/, /w/ tính là phụ âm: a university, a European). An đứng trước nguyên âm (u, e, o, a, i và âm câm: an hour, an honest man). The dùng cho vật duy nhất, đã nhắc đến lần 2, hoặc có mệnh đề quan hệ xác định.',
    structure_form: 'a/an + singular countable noun | the + specific noun | Ø + plural / uncountable general noun',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Mạo từ không xác định (Indefinite: A / An)',
        pattern: 'a + consonant sound | an + vowel sound (danh từ số ít đếm được)',
        explanation: 'Nhắc đến một đối tượng lần đầu tiên hoặc mang nghĩa "một". Căn cứ vào PHÁT ÂM, không căn cứ vào chữ cái viết.',
        examples: [
          { sentence_en: 'Our company is currently hiring a senior software architect for the cloud infrastructure department.', sentence_vi: 'Công ty chúng tôi hiện đang tuyển dụng một kiến trúc sư phần mềm cao cấp cho bộ phận hạ tầng đám mây.', highlight: 'a senior software architect' },
          { sentence_en: 'It was an honor to deliver the closing keynote address at the international medical convention.', sentence_vi: 'Thật là một vinh dự khi được trình bày bài diễn văn bế mạc tại hội nghị y tế quốc tế.', highlight: 'an honor' },
          { sentence_en: 'The university established an innovative incubator program to support entrepreneurial engineering students.', sentence_vi: 'Trường đại học đã thành lập một chương trình ươm tạo đổi mới sáng tạo để hỗ trợ các sinh viên kỹ thuật khởi nghiệp.', highlight: 'a university ... an innovative' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Mạo từ xác định (Definite: The)',
        pattern: 'the + Noun (người nghe và người nói đều biết rõ đối tượng nào)',
        explanation: 'Dùng cho vật duy nhất (the sun, the CEO), so sánh nhất (the best), nhạc cụ, hoặc danh từ được xác định bởi mệnh đề theo sau.',
        examples: [
          { sentence_en: 'The proposal that you submitted to the steering committee yesterday was unanimously approved.', sentence_vi: 'Đề xuất mà bạn đã nộp cho ủy ban chỉ đạo ngày hôm qua đã được nhất trí thông qua.', highlight: 'The proposal that you submitted' },
          { sentence_en: 'The chief executive officer announced record quarterly earnings during the press conference.', sentence_vi: 'Tổng giám đốc điều hành đã công bố lợi nhuận hàng quý kỷ lục trong cuộc họp báo.', highlight: 'The chief executive officer' },
          { sentence_en: 'This is the most dependable cloud storage solution currently available on the commercial market.', sentence_vi: 'Đây là giải pháp lưu trữ đám mây đáng tin cậy nhất hiện có trên thị trường thương mại.', highlight: 'the most dependable' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'An executive assistant scheduled an urgent interview for the prospective candidate.', sentence_vi: 'Một trợ lý điều hành đã lên lịch một cuộc phỏng vấn khẩn cấp cho ứng viên tiềm năng.' },
      { sentence_en: 'The marketing report on the conference table outlines our competitive advantages.', sentence_vi: 'Bản báo cáo tiếp thị trên bàn hội nghị nêu rõ các lợi thế cạnh tranh của chúng tôi.' },
      { sentence_en: 'Honesty and integrity are essential qualities expected of all corporate accountants.', sentence_vi: 'Sự trung thực và tính chính trực là những phẩm chất thiết yếu được kỳ vọng ở tất cả các kế toán viên doanh nghiệp.' },
    ],
    common_mistakes: 'Dùng "a" trước danh từ không đếm được (Sai: a feedback, an information -> đúng: feedback, information, hoặc a piece of advice). Dùng an trước "university" (sai: an university -> đúng: A university vì phát âm là /ju:/).',
    usage_notes: 'Bẫy đề thi TOEIC: Danh từ đếm được số ít KHÔNG BAO GIỜ đứng trơ trọi một mình mà không có từ hạn định (phải có a/an/the/my/this...). Nếu thấy danh từ số ít trơ trọi -> CHỌN đáp án có mạo từ.',
    toeic_relevance: 0.93,
    practice_count: 320,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 39. QUANTIFIERS: MUCH, MANY, FEW, LITTLE, SOME, ANY
  // ============================================================================
  {
    title_en: 'Quantifiers: Much, Many, Few, Little, Some, Any',
    title_vi: 'Từ chỉ số lượng: Much, Many, Few, Little, Some, Any',
    slug: 'quantifiers-much-many-few-little-some-any',
    category: 'QUANTIFIERS',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/quantifiers-much-many-few-little-some-any.jpg',
    description_en: 'Rules governing quantifiers used with countable versus uncountable nouns, and positive versus negative polarity.',
    description_vi: 'Quy tắc sử dụng các từ chỉ số lượng đi với danh từ đếm được (Many, Few, A few) và không đếm được (Much, Little, A little), cùng cách dùng Some/Any.',
    rule_vi: 'Đếm được số nhiều: Many, Few (rất ít - gần như không có), A few (một vài - đủ dùng). Không đếm được: Much, Little (rất ít), A little (một chút). Some dùng trong câu khẳng định và lời mời lịch sự. Any dùng trong phủ định và câu hỏi.',
    structure_form: 'many / (a) few + countable plural noun | much / (a) little + uncountable noun',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Đếm được (Many, Few, A few) vs Không đếm được (Much, Little, A little)',
        pattern: 'Many / A few + N(đếm được số nhiều) | Much / A little + N(không đếm được)',
        explanation: 'Few/Little mang nghĩa tiêu cực (quá ít không đủ). A few / A little mang nghĩa tích cực (còn một chút, vừa đủ).',
        examples: [
          { sentence_en: 'Many experienced software engineers applied for the cloud infrastructure architect position.', sentence_vi: 'Nhiều kỹ sư phần mềm giàu kinh nghiệm đã nộp đơn xin vị trí kiến trúc sư hạ tầng đám mây.', highlight: 'Many experienced engineers' },
          { sentence_en: 'We allocated much financial capital to research and development during the last fiscal cycle.', sentence_vi: 'Chúng tôi đã phân bổ nhiều nguồn vốn tài chính cho nghiên cứu và phát triển trong chu kỳ tài chính vừa qua.', highlight: 'much financial capital' },
          { sentence_en: 'With a little patience and rigorous practice, mastering technical English terminology becomes achievable.', sentence_vi: 'Với một chút kiên nhẫn và luyện tập nghiêm túc, việc làm chủ các thuật ngữ tiếng Anh kỹ thuật hoàn toàn có thể đạt được.', highlight: 'With a little patience' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Khẳng định (Some) vs Phủ định & Nghi vấn (Any)',
        pattern: 'Some + N(khẳng định/lời mời) | Any + N(phủ định/câu hỏi/mang nghĩa "bất kỳ")',
        explanation: 'Some dùng trong câu khẳng định hoặc lời mời: Would you like some coffee? Any dùng trong phủ định: don\'t have any, hoặc nghĩa "bất kỳ ai/vật nào": any employee who...',
        examples: [
          { sentence_en: 'Our enterprise purchased some specialized laboratory testing equipment from a German manufacturer.', sentence_vi: 'Doanh nghiệp của chúng tôi đã mua một số thiết bị thử nghiệm phòng thí nghiệm chuyên dụng từ một nhà sản xuất của Đức.', highlight: 'some specialized equipment' },
          { sentence_en: 'The accounting department does not have any pending invoices requiring emergency clearance.', sentence_vi: 'Bộ phận kế toán không có bất kỳ hóa đơn tồn đọng nào cần giải quyết khẩn cấp.', highlight: 'not have any pending invoices' },
          { sentence_en: 'Any registered delegate can access the recorded conference workshops through the attendee portal.', sentence_vi: 'Bất kỳ đại biểu đã đăng ký nào cũng có thể truy cập các buổi hội thảo đã ghi hình qua cổng thông tin người tham dự.', highlight: 'Any registered delegate' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Few prospective applicants possessed the required bilingual fluency for the diplomatic post.', sentence_vi: 'Rất ít ứng viên tiềm năng sở hữu khả năng song ngữ lưu loát theo yêu cầu cho vị trí ngoại giao.' },
      { sentence_en: 'We have little information regarding the competitor\'s upcoming confidential product line.', sentence_vi: 'Chúng tôi có rất ít thông tin liên quan đến dòng sản phẩm mật sắp tới của đối thủ cạnh tranh.' },
      { sentence_en: 'Could you please send me some samples of the newly designed packaging materials?', sentence_vi: 'Bạn có thể vui lòng gửi cho tôi một số mẫu vật liệu bao bì mới được thiết kế không?' },
    ],
    common_mistakes: 'Dùng "many" đi với danh từ không đếm được (Sai: many luggage, many equipment -> đúng: MUCH luggage, a lot of equipment).',
    usage_notes: 'Bí kíp TOEIC: "equipment, information, advice, baggage, furniture, machinery" là danh từ KHÔNG ĐẾM ĐƯỢC -> tuyệt đối KHÔNG đi với many hoặc a few, chỉ đi với much, little, a little.',
    toeic_relevance: 0.98,
    practice_count: 440,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 40. INVERSION WITH NEGATIVE ADVERBS
  // ============================================================================
  {
    title_en: 'Inversion with Negative Adverbs (Never, Rarely, Seldom, Hardly)',
    title_vi: 'Đảo ngữ với trạng từ mang nghĩa phủ định (Never, Rarely, Seldom, Hardly, No sooner)',
    slug: 'inversion-with-negative-adverbs',
    category: 'INVERSION',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/inversion-with-negative-adverbs.jpg',
    description_en: 'Dramatic emphatic structures that invert subject and auxiliary verb when negative or restrictive adverbs begin the sentence.',
    description_vi: 'Cấu trúc đảo ngữ nhấn mạnh: khi trạng từ phủ định hoặc hạn định đứng ở đầu câu, ta đảo trợ động từ lên trước chủ ngữ giống như cấu trúc câu hỏi.',
    rule_vi: 'Negative Adverb + Auxiliary Verb + S + V(nguyên mẫu). Cặp liên từ: Hardly/Scarcely... when... ; No sooner... than... (vừa mới... thì...).',
    structure_form: 'Never/Rarely/Seldom + auxiliary + S + V | Hardly had S V3 when... | No sooner had S V3 than...',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Đảo ngữ với Trạng từ tần suất phủ định (Never, Rarely, Seldom, Little)',
        pattern: 'Never / Rarely / Seldom / Little + do/does/did/has/have/can + S + V(nguyên mẫu)',
        explanation: 'Nhấn mạnh mức độ hiếm khi hoặc không bao giờ của một hành động.',
        examples: [
          { sentence_en: 'Rarely does an entry-level software engineer advance to technical director within two years.', sentence_vi: 'Hiếm khi có một kỹ sư phần mềm mới vào nghề thăng tiến lên giám đốc kỹ thuật chỉ trong vòng hai năm.', highlight: 'Rarely does an engineer advance' },
          { sentence_en: 'Seldom have international economists witnessed such volatile foreign exchange fluctuations.', sentence_vi: 'Hiếm khi các nhà kinh tế quốc tế chứng kiến sự biến động tỷ giá hối đoái dữ dội như vậy.', highlight: 'Seldom have economists witnessed' },
          { sentence_en: 'Little did the corporate board suspect that the product prototype would revolutionize consumer electronics.', sentence_vi: 'Hội đồng quản trị tập đoàn hầu như không hề hay biết rằng mẫu thử nghiệm sản phẩm sẽ cách mạng hóa đồ điện tử tiêu dùng.', highlight: 'Little did the board suspect' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Đảo ngữ "Vừa mới... thì..." (Hardly... when... / No sooner... than...)',
        pattern: 'Hardly had + S + V3/ed + when + S + V2/ed | No sooner had + S + V3/ed + than + S + V2/ed',
        explanation: 'Diễn tả một hành động vừa mới xảy ra xong thì hành động khác lập tức ập tới.',
        examples: [
          { sentence_en: 'Hardly had the chief executive finished her announcement when reporters raised questions regarding the merger.', sentence_vi: 'Tổng giám đốc vừa mới dứt lời thông báo thì các phóng viên đã tới tấp đặt câu hỏi về thương vụ sáp nhập.', highlight: 'Hardly had the chief finished ... when' },
          { sentence_en: 'No sooner had the factory opened the new assembly line than commercial product orders flooded in.', sentence_vi: 'Nhà máy vừa mới mở dây chuyền lắp ráp mới thì các đơn đặt hàng thương mại đã ồ ạt đổ về.', highlight: 'No sooner had the factory opened ... than' },
          { sentence_en: 'Scarcely had the plane touched down on the runway when emergency response vehicles were deployed.', sentence_vi: 'Máy bay vừa mới chạm bánh xuống đường băng thì các xe cứu hộ khẩn cấp đã lập tức được triển khai.', highlight: 'Scarcely had the plane touched ... when' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Under no circumstances should confidential banking passwords be shared with unauthorized third parties.', sentence_vi: 'Trong bất kỳ hoàn cảnh nào, mật khẩu ngân hàng mật cũng không được chia sẻ cho bên thứ ba không có thẩm quyền.' },
      { sentence_en: 'Only after reviewing customer feedback did the developers identify the navigation software bug.', sentence_vi: 'Chỉ sau khi xem xét phản hồi của khách hàng, các nhà phát triển mới xác định được lỗi phần mềm điều hướng.' },
      { sentence_en: 'No sooner had we published the job vacancy notice than over five hundred applications were received.', sentence_vi: 'Chúng tôi vừa mới đăng thông báo tuyển dụng việc làm thì hơn năm trăm hồ sơ đã được gửi về.' },
    ],
    common_mistakes: 'Quên đảo trợ động từ (Ví dụ sai: Rarely he attends meetings -> đúng: Rarely DOES HE ATTEND meetings). Ghép nhầm: No sooner... when -> SAI; bắt buộc là NO SOONER HAD S V3 THAN.',
    usage_notes: 'Bí quyết TOEIC: Nếu câu bắt đầu bằng "Never / Seldom / Rarely / Under no circumstances / Only after..." -> CHỌN đáp án có cấu trúc TRỢ ĐỘNG TỪ + CHỦ NGỮ.',
    toeic_relevance: 0.95,
    practice_count: 340,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 41. SUBJUNCTIVE MOOD (HYPOTHETICAL / MANDATIVE)
  // ============================================================================
  {
    title_en: 'Subjunctive Mood (Mandative Subjunctive)',
    title_vi: 'Thể giả định / Thức giả định trong mệnh đề THAT',
    slug: 'subjunctive-mood-hypothetical',
    category: 'SUBJUNCTIVE',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/subjunctive-mood-hypothetical.jpg',
    description_en: 'Mandative subjunctive used after verbs and adjectives expressing necessity, urgency, demand, or recommendation.',
    description_vi: 'Thức giả định dùng sau các động từ và tính từ chỉ sự quan trọng, khẩn thiết, yêu cầu hoặc khuyến nghị (suggest, recommend, demand, essential, imperative, vital).',
    rule_vi: 'Động từ trong mệnh đề THAT luôn luôn ở dạng NGUYÊN THỂ KHÔNG TO (bare infinitive - S + (should) + V-inf), không chia theo ngôi chủ ngữ hay thì của câu.',
    structure_form: 'S + suggest/recommend/demand + that + S + (should) + V-infinitive | It is essential/vital that + S + (should) + V-infinitive',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Động từ khuyên bảo/yêu cầu (suggest, recommend, demand, request, require that)',
        pattern: 'S1 + insist / demand / recommend / suggest / request + that + S2 + (should) + V(nguyên thể)',
        explanation: 'Dù chủ ngữ S2 là he, she, it thì động từ vẫn giữ nguyên mẫu, không thêm s/es.',
        examples: [
          { sentence_en: 'The human resources committee recommended that every new employee undergo mandatory cybersecurity training.', sentence_vi: 'Ủy ban nhân sự khuyến nghị rằng mỗi nhân viên mới phải trải qua khóa đào tạo an ninh mạng bắt buộc.', highlight: 'recommended that every employee undergo' },
          { sentence_en: 'The building safety inspector demanded that the chemical laboratory install auxiliary ventilation exhausts.', sentence_vi: 'Thanh tra an toàn tòa nhà đã yêu cầu phòng thí nghiệm hóa chất phải lắp đặt hệ thống ống thông gió phụ trợ.', highlight: 'demanded that the laboratory install' },
          { sentence_en: 'The financial auditor requested that the chief accountant provide original receipts for all business travels.', sentence_vi: 'Kiểm toán viên tài chính đã yêu cầu kế toán trưởng cung cấp các biên lai gốc cho tất cả các chuyến công tác.', highlight: 'requested that the accountant provide' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Tính từ chỉ sự cấp thiết (It is essential / imperative / vital / crucial that)',
        pattern: 'It is essential / mandatory / imperative / vital / crucial + that + S + (should) + V(nguyên thể)',
        explanation: 'Nhấn mạnh tính cấp bách hoặc tầm quan trọng bắt buộc của hành động.',
        examples: [
          { sentence_en: 'It is vital that all confidential client records remain securely encrypted at all times.', sentence_vi: 'Điều tối quan trọng là tất cả các hồ sơ khách hàng mật phải luôn được mã hóa an toàn mọi lúc.', highlight: 'vital that all records remain' },
          { sentence_en: 'It is imperative that the software developer test the payment gateway before the official system launch.', sentence_vi: 'Điều cấp thiết là lập trình viên phần mềm phải kiểm tra cổng thanh toán trước khi khởi chạy hệ thống chính thức.', highlight: 'imperative that the developer test' },
          { sentence_en: 'It is essential that each participant submit proof of identity prior to entering the examination hall.', sentence_vi: 'Điều cần thiết là mỗi thí sinh phải xuất trình giấy tờ tùy thân trước khi bước vào phòng thi.', highlight: 'essential that each participant submit' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The flight captain insists that every passenger turn off electronic cellular devices during takeoff.', sentence_vi: 'Cơ trưởng chuyến bay nhấn mạnh rằng mọi hành khách phải tắt các thiết bị di động điện tử trong lúc cất cánh.' },
      { sentence_en: 'It is crucial that our marketing department launch the promotional campaign before the festive shopping holiday.', sentence_vi: 'Điều cốt lõi là bộ phận tiếp thị của chúng tôi phải khởi động chiến dịch quảng cáo trước dịp lễ mua sắm rộn ràng.' },
      { sentence_en: 'The doctor suggested that Mr. Jenkins take a three-week medical leave to recuperate from exhaustion.', sentence_vi: 'Bác sĩ đề nghị ông Jenkins nên nghỉ phép y tế ba tuần để hồi phục sức khỏe sau đợt kiệt sức.' },
    ],
    common_mistakes: 'Chia động từ thêm s/es theo chủ ngữ số ít (Sai: The manager suggested that he GOES -> đúng: The manager suggested that he GO nguyên mẫu). Bị động giả định: S + be + V3/ed (Sai: that it is done -> đúng: that it BE done).',
    usage_notes: 'Bí quyết 100% ăn điểm TOEIC: Nếu thấy các từ "suggest, recommend, require, imperative, essential that S + _____", đáp án đúng LUÔN LÀ ĐỘNG TỪ NGUYÊN THỂ (hoặc be + V3/ed nếu bị động).',
    toeic_relevance: 0.99,
    practice_count: 480,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 42. REPORTED SPEECH: STATEMENTS, QUESTIONS & ORDERS
  // ============================================================================
  {
    title_en: 'Reported Speech: Statements, Questions & Orders',
    title_vi: 'Câu gián tiếp / Câu tường thuật: Câu trần thuật, Câu hỏi và Câu mệnh lệnh',
    slug: 'reported-speech-statements-questions-orders',
    category: 'REPORTED_SPEECH',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/reported-speech-statements-questions-orders.jpg',
    description_en: 'Converting direct spoken or written discourse into indirect speech with correct tense backshifting, pronoun, and time adjustments.',
    description_vi: 'Chuyển đổi lời nói trực tiếp sang gián tiếp: quy tắc lùi thì (Backshift of tenses), đổi đại từ nhân xưng, tính từ sở hữu và trạng từ chỉ thời gian / nơi chốn.',
    rule_vi: 'Hiện tại đơn -> Quá khứ đơn. Hiện tại tiếp diễn -> Quá khứ tiếp diễn. Hiện tại hoàn thành / Quá khứ đơn -> Quá khứ hoàn thành. Will -> Would. Can -> Could. Say to sb -> Tell sb. Câu hỏi lùi thì và đưa về trật tự khẳng định S + V (không đảo trợ động từ).',
    structure_form: 'S + said (that) / told sb (that) + clause | S + asked if/whether / Wh-word + S + V | S + told/asked sb to-V',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Tường thuật Câu trần thuật (Reported Statements)',
        pattern: 'S + said (that) + S + V(lùi thì) | S + told + Object + (that) + S + V(lùi thì)',
        explanation: 'Say to chuyển thành tell + tân ngữ. Động từ trong mệnh đề that lùi một thì về quá khứ.',
        examples: [
          { sentence_en: 'The branch manager told the staff that corporate quarterly revenues had exceeded all internal forecasts.', sentence_vi: 'Trưởng chi nhánh nói với nhân viên rằng doanh thu hàng quý của tập đoàn đã vượt mọi dự báo nội bộ.', highlight: 'told the staff that ... had exceeded' },
          { sentence_en: 'The senior software engineer explained that the cloud server migration would be completed by midnight.', sentence_vi: 'Kỹ sư phần mềm cao cấp giải thích rằng việc di chuyển máy chủ đám mây sẽ được hoàn tất trước nửa đêm.', highlight: 'explained that ... would be completed' },
          { sentence_en: 'The travel agent confirmed that our international hotel reservations were guaranteed for late arrival.', sentence_vi: 'Đại lý du lịch xác nhận rằng các đặt phòng khách sạn quốc tế của chúng tôi đã được đảm bảo cho việc đến muộn.', highlight: 'confirmed that ... were guaranteed' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Tường thuật Câu hỏi (Reported Questions)',
        pattern: 'S + asked + (sb) + if / whether + S + V(lùi thì) | S + asked + Wh-word + S + V(lùi thì)',
        explanation: 'Câu hỏi Yes/No dùng if/whether. Câu hỏi Wh- dùng từ để hỏi. Tuyệt đối KHÔNG đảo trợ động từ trong câu hỏi gián tiếp.',
        examples: [
          { sentence_en: 'The human resources interviewer inquired whether the candidate was willing to relocate overseas.', sentence_vi: 'Người phỏng vấn nhân sự hỏi liệu ứng viên có sẵn lòng chuyển địa điểm làm việc ra nước ngoài không.', highlight: 'inquired whether the candidate was willing' },
          { sentence_en: 'The client asked our sales representative when the customized merchandise would be shipped.', sentence_vi: 'Khách hàng hỏi đại diện bán hàng của chúng tôi khi nào hàng hóa tùy chỉnh sẽ được vận chuyển.', highlight: 'asked ... when the merchandise would be shipped' },
          { sentence_en: 'The conference organizers asked if any delegates required specialized wheelchair accommodations.', sentence_vi: 'Ban tổ chức hội nghị hỏi liệu có đại biểu nào cần sự hỗ trợ xe lăn chuyên dụng hay không.', highlight: 'asked if any delegates required' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Tường thuật Mệnh lệnh & Yêu cầu (Reported Orders / Requests)',
        pattern: 'S + told / ordered / asked / reminded + Object + to V(nguyên mẫu) / not to V',
        explanation: 'Chuyển câu mệnh lệnh thành cấu trúc to-V hoặc not to-V.',
        examples: [
          { sentence_en: 'The security supervisor instructed all employees to wear their photo identification badges visibly.', sentence_vi: 'Giám sát an ninh đã hướng dẫn tất cả nhân viên phải đeo thẻ định danh có ảnh ở vị trí dễ nhìn.', highlight: 'instructed all employees to wear' },
          { sentence_en: 'The lead auditor reminded the accounting staff not to disclose draft audit findings to external media.', sentence_vi: 'Trưởng nhóm kiểm toán nhắc nhở nhân viên kế toán không được tiết lộ kết quả kiểm toán dự thảo cho truyền thông bên ngoài.', highlight: 'reminded the staff not to disclose' },
          { sentence_en: 'The airline flight attendant politely asked passengers to stow all carry-on baggage in overhead bins.', sentence_vi: 'Tiếp viên hàng không lịch sự yêu cầu hành khách xếp toàn bộ hành lý xách tay vào khoang hành lý phía trên.', highlight: 'asked passengers to stow' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The financial advisor stated that interest rates were expected to stabilize over the next two quarters.', sentence_vi: 'Cố vấn tài chính tuyên bố rằng lãi suất được dự kiến sẽ ổn định trong hai quý tới.' },
      { sentence_en: 'The technician asked how long the database network had experienced the connectivity outage.', sentence_vi: 'Kỹ thuật viên hỏi mạng cơ sở dữ liệu đã gặp sự cố gián đoạn kết nối trong bao lâu.' },
      { sentence_en: 'Management advised team members to submit their vacation schedules before the end of the current month.', sentence_vi: 'Ban giám đốc khuyên các thành viên trong nhóm nộp lịch nghỉ phép trước cuối tháng hiện tại.' },
    ],
    common_mistakes: 'Vẫn đảo ngữ câu hỏi trong câu gián tiếp (Sai: She asked where did I live -> đúng: She asked where I LIVED). Dùng "said sb" (sai: he said me -> đúng: he SAID TO me hoặc he TOLD me).',
    usage_notes: 'Quy tắc lùi thì trong TOEIC: Nếu động từ tường thuật ở quá khứ (said, told, reported), động từ ở mệnh đề sau bắt buộc phải lùi về dạng quá khứ tương ứng.',
    toeic_relevance: 0.94,
    practice_count: 360,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 43. TAG QUESTIONS
  // ============================================================================
  {
    title_en: 'Tag Questions',
    title_vi: 'Câu hỏi đuôi: Quy tắc cơ bản và các trường hợp đặc biệt',
    slug: 'tag-questions',
    category: 'QUESTIONS',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/tag-questions.jpg',
    description_en: 'Short question tags attached to statements to verify information, seek confirmation, or invite conversational agreement.',
    description_vi: 'Câu hỏi ngắn ở cuối câu dùng để kiểm tra lại thông tin, tìm kiếm sự xác nhận hoặc tạo sự tương tác trong hội thoại công sở (Part 2 & 3 TOEIC).',
    rule_vi: 'Mệnh đề khẳng định -> Đuôi phủ định. Mệnh đề phủ định -> Đuôi khẳng định. Đuôi mượn trợ động từ tương ứng và đại từ nhân xưng. Trường hợp đặc biệt: I am -> aren\'t I? Let\'s -> shall we? Câu mệnh lệnh -> will you?',
    structure_form: 'Positive statement, negative tag? | Negative statement, positive tag?',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Khẳng định -> Đuôi Phủ định (+ -> -)',
        pattern: 'S + V(khẳng định) + O, auxiliary + not + Pronoun?',
        explanation: 'Mệnh đề chính mang nghĩa khẳng định thì phần đuôi mượn trợ động từ dạng phủ định viết tắt.',
        examples: [
          { sentence_en: 'The quarterly financial audit report was finalized yesterday, wasn\'t it?', sentence_vi: 'Báo cáo kiểm toán tài chính hàng quý đã được hoàn tất vào ngày hôm qua, có phải không?', highlight: 'was finalized ..., wasn\'t it?' },
          { sentence_en: 'Our enterprise offers the most competitive commercial pricing in this metropolitan district, doesn\'t it?', sentence_vi: 'Doanh nghiệp của chúng ta cung cấp mức giá thương mại cạnh tranh nhất trong khu vực đô thị này, đúng không nào?', highlight: 'offers ..., doesn\'t it?' },
          { sentence_en: 'You have already submitted the revised contractual agreement to legal counsel, haven\'t you?', sentence_vi: 'Bạn đã nộp thỏa thuận hợp đồng sửa đổi cho cố vấn pháp lý rồi, có đúng không?', highlight: 'have already submitted ..., haven\'t you?' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Phủ định -> Đuôi Khẳng định (- -> +)',
        pattern: 'S + auxiliary + not + V + O, auxiliary + Pronoun?',
        explanation: 'Mệnh đề chính mang nghĩa phủ định (hoặc có các từ phủ định như never, rarely, hardly) thì phần đuôi ở dạng khẳng định.',
        examples: [
          { sentence_en: 'The regional branch office hasn\'t received the new electronic inventory scanners yet, has it?', sentence_vi: 'Văn phòng chi nhánh khu vực vẫn chưa nhận được máy quét kiểm kho điện tử mới, phải không?', highlight: 'hasn\'t received ..., has it?' },
          { sentence_en: 'Employees cannot access corporate database servers from unsecured public Wi-Fi networks, can they?', sentence_vi: 'Nhân viên không thể truy cập máy chủ cơ sở dữ liệu công ty từ mạng Wi-Fi công cộng không an toàn, đúng không?', highlight: 'cannot access ..., can they?' },
          { sentence_en: 'Mr. Richardson rarely attends informal team social gatherings after working hours, does he?', sentence_vi: 'Ông Richardson hiếm khi tham gia các buổi họp mặt xã giao nhóm sau giờ làm việc, có phải vậy không?', highlight: 'rarely attends ..., does he?' },
        ],
      },
      {
        form_type: 'SPECIAL',
        form_label: 'Các trường hợp Câu hỏi đuôi Đặc biệt',
        pattern: 'I am -> aren\'t I? | Let\'s -> shall we? | Imperative -> will you? | Nobody/No one -> they',
        explanation: 'Những quy tắc ngoại lệ cần ghi nhớ tuyệt đối.',
        examples: [
          { sentence_en: 'I am responsible for coordinating the guest keynote presentations at the symposium, aren\'t I?', sentence_vi: 'Tôi là người chịu trách nhiệm điều phối các bài thuyết trình chính của khách mời tại hội nghị, phải không?', highlight: 'I am ..., aren\'t I?' },
          { sentence_en: 'Let\'s review the quarterly revenue projections one more time before the board meeting, shall we?', sentence_vi: 'Chúng ta hãy xem lại các dự báo doanh thu hàng quý một lần nữa trước cuộc họp hội đồng quản trị nhé?', highlight: 'Let\'s review ..., shall we?' },
          { sentence_en: 'Please forward the finalized budget spreadsheet to the financial controller immediately, will you?', sentence_vi: 'Vui lòng chuyển tiếp bảng tính ngân sách đã hoàn tất cho kiểm soát viên tài chính ngay lập tức, được chứ?', highlight: 'Please forward ..., will you?' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The project delivery timeline seems quite tight, doesn\'t it?', sentence_vi: 'Tiến độ bàn giao dự án có vẻ khá gấp rút, phải không?' },
      { sentence_en: 'You wouldn\'t happen to know where Ms. Lee parked her vehicle, would you?', sentence_vi: 'Anh có tình cờ biết cô Lee đã đậu xe ở đâu không?' },
      { sentence_en: 'Nobody in the accounting department was aware of the policy revision, were they?', sentence_vi: 'Không một ai trong phòng kế toán biết về việc sửa đổi chính sách, đúng không?' },
    ],
    common_mistakes: 'Dùng "am not I" (sai: am not I -> đúng: AREN\'T I). Quên rằng câu có từ phủ định như "rarely / seldom / never" thì phần đuôi phải ở dạng KHẲNG ĐỊNH.',
    usage_notes: 'Xuất hiện liên tục trong TOEIC Listening Part 2 (Hỏi - Đáp): Thí sinh cần lắng nghe ngữ điệu lên giọng (hỏi thật sự) hoặc xuống giọng (mong đợi sự đồng tình) để chọn câu trả lời tự nhiên nhất.',
    toeic_relevance: 0.95,
    practice_count: 310,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 44. PARALLEL STRUCTURE
  // ============================================================================
  {
    title_en: 'Parallel Structure (Parallelism)',
    title_vi: 'Cấu trúc song song trong ngữ pháp tiếng Anh',
    slug: 'parallel-structure',
    category: 'SENTENCE_STRUCTURE',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/parallel-structure.jpg',
    description_en: 'The repetition of chosen grammatical forms within a sentence to ensure balance, clarity, elegance, and readability.',
    description_vi: 'Quy tắc lặp lại các hình thái ngữ pháp tương đồng trong cùng một câu (các từ nối bằng and, or, but hoặc trong danh sách liệt kê) để tạo sự cân đối, mạch lạc và chuẩn mực văn phong.',
    rule_vi: 'Các thành phần nối bởi and, or, but, as well as, than phải có cùng từ loại (Noun and Noun, Adj and Adj, V-ing and V-ing, To-V and To-V).',
    structure_form: 'A, B, and C (cùng dạng từ loại / ngữ pháp)',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Cấu trúc song song với Danh sách Liệt kê (Series: A, B, and C)',
        pattern: 'S + V + Noun 1, Noun 2, and Noun 3 | S + V-ing, V-ing, and V-ing',
        explanation: 'Mọi thành phần trong chuỗi liệt kê phải mang cùng một dạng từ loại hoặc cấu trúc ngữ pháp.',
        examples: [
          { sentence_en: 'The job responsibilities include conducting market research, analyzing consumer trends, and preparing monthly presentations.', sentence_vi: 'Trách nhiệm công việc bao gồm tiến hành nghiên cứu thị trường, phân tích xu hướng người tiêu dùng và chuẩn bị các bài thuyết trình hàng tháng.', highlight: 'conducting ..., analyzing ..., and preparing ...' },
          { sentence_en: 'The executive director is known for her exceptional integrity, professional dedication, and visionary leadership.', sentence_vi: 'Giám đốc điều hành được biết đến với tính chính trực xuất sắc, sự cống hiến chuyên nghiệp và khả năng lãnh đạo có tầm nhìn.', highlight: 'integrity, dedication, and leadership' },
          { sentence_en: 'To succeed in international business negotiations, diplomats must speak clearly, listen attentively, and respond tactfully.', sentence_vi: 'Để thành công trong các cuộc đàm phán thương mại quốc tế, các nhà ngoại giao phải nói rõ ràng, lắng nghe chăm chú và phản hồi khéo léo.', highlight: 'speak clearly, listen attentively, and respond tactfully' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Cấu trúc song song trong So sánh (Than / As)',
        pattern: 'To-V ... is easier than to-V ... | V-ing ... is better than V-ing ...',
        explanation: 'Vế trước và vế sau của từ so sánh (than / as) bắt buộc phải tương đương về hình thức ngữ pháp.',
        examples: [
          { sentence_en: 'Investing in renewable solar power is much more cost-effective than constructing new fossil fuel plants.', sentence_vi: 'Đầu tư vào năng lượng mặt trời tái tạo tiết kiệm chi phí hơn nhiều so với việc xây dựng các nhà máy nhiên liệu hóa thạch mới.', highlight: 'Investing ... than constructing ...' },
          { sentence_en: 'Attending business conferences in person is often more rewarding than participating in virtual webinars.', sentence_vi: 'Tham dự các hội nghị kinh doanh trực tiếp thường bổ ích hơn việc tham gia vào các hội thảo trực tuyến ảo.', highlight: 'Attending ... than participating ...' },
          { sentence_en: 'To negotiate favorable contract terms is just as critical as to execute flawless delivery milestones.', sentence_vi: 'Việc đàm phán các điều khoản hợp đồng có lợi cũng quan trọng không kém việc thực hiện các mốc bàn giao hoàn hảo.', highlight: 'To negotiate ... as to execute ...' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Our firm strives to attract top talent, develop innovative software, and maintain exceptional client satisfaction.', sentence_vi: 'Công ty chúng tôi nỗ lực thu hút nhân tài hàng đầu, phát triển phần mềm đổi mới và duy trì sự hài lòng vượt bậc của khách hàng.' },
      { sentence_en: 'The software application is fast, reliable, and user-friendly for both novice and expert users.', sentence_vi: 'Ứng dụng phần mềm nhanh chóng, đáng tin cậy và thân thiện với người dùng cho cả người mới lẫn chuyên gia.' },
      { sentence_en: 'She enjoys writing technical documentation, designing user interfaces, and troubleshooting complex database queries.', sentence_vi: 'Cô ấy thích viết tài liệu kỹ thuật, thiết kế giao diện người dùng và khắc phục các truy vấn cơ sở dữ liệu phức tạp.' },
    ],
    common_mistakes: 'Lỗi phá vỡ tính song song (Ví dụ sai: He likes swimming, hiking, and to run -> phá vỡ dạng, phải sửa thành: He likes swimming, hiking, and RUNNING).',
    usage_notes: 'Bí kíp TOEIC Part 5: Khi thấy liên từ "and / or / but" nằm giữa các từ, hãy nhìn sang từ đối xứng ở vế trước. Nếu từ trước là V-ing -> CHỌN V-ing; nếu là Tính từ -> CHỌN Tính từ; nếu là To-V -> CHỌN To-V.',
    toeic_relevance: 0.99,
    practice_count: 530,
    is_featured: true,
    is_published: true,
  },
];


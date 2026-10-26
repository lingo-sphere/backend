/**
 * @file grammar-part2.ts
 * @description Dữ liệu hạt giống cho các chủ điểm ngữ pháp từ 17 đến 30 (So sánh, Modal verbs, Bị động, Điều kiện, Mệnh đề quan hệ, Gerunds & Infinitives)
 */

import type { GrammarPointSeedItem } from '../grammar-points-44.seed';

export const GRAMMAR_PART2_DATA: GrammarPointSeedItem[] = [
  // ============================================================================
  // 17. COMPARISONS (EQUALITY, COMPARATIVE, SUPERLATIVE)
  // ============================================================================
  {
    title_en: 'Comparisons: Equality, Comparative and Superlative',
    title_vi: 'Các dạng câu so sánh: Bằng, Hơn và Nhất',
    slug: 'comparisons-equality-comparative-superlative',
    category: 'COMPARISONS',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/comparisons-equality-comparative-superlative.jpg',
    description_en: 'Structures used to compare similarities and differences between two or more people, objects, or actions.',
    description_vi: 'Cấu trúc so sánh tương đồng và mức độ hơn/kém giữa hai hoặc nhiều đối tượng, hành động.',
    rule_vi: 'So sánh bằng dùng as + adj/adv + as. So sánh hơn tính từ ngắn thêm -er + than, tính từ dài dùng more + adj + than. So sánh nhất thêm the -est hoặc the most.',
    structure_form: 'as...as | short-adj-er than / more long-adj than | the short-adj-est / the most long-adj',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'So sánh bằng (Equality: as...as)',
        pattern: 'S + V + as + adj/adv + as + N/Pronoun',
        explanation: 'Diễn tả hai sự vật, hiện tượng có tính chất, mức độ tương đương nhau.',
        examples: [
          { sentence_en: 'The quarterly sales figures are as impressive as the executive board predicted.', sentence_vi: 'Số liệu doanh số hàng quý ấn tượng đúng như hội đồng quản trị đã dự đoán.', highlight: 'as impressive as' },
          { sentence_en: 'This compact tablet performs as smoothly as higher-end desktop workstations.', sentence_vi: 'Chiếc máy tính bảng nhỏ gọn này hoạt động mượt mà như các máy tính bàn phân khúc cao cấp.', highlight: 'as smoothly as' },
          { sentence_en: 'Our new customer support protocol is as responsive as the industry benchmark.', sentence_vi: 'Quy trình hỗ trợ khách hàng mới của chúng tôi nhanh nhạy như tiêu chuẩn ngành.', highlight: 'as responsive as' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'So sánh hơn (Comparative: -er / more than)',
        pattern: 'S + V + short-adj/adv-er + than + N | S + V + more + long-adj/adv + than + N',
        explanation: 'Dùng khi so sánh giữa 2 đối tượng. Có thể bổ sung much/far/significantly để nhấn mạnh.',
        examples: [
          { sentence_en: 'The redesigned software runs significantly faster than its previous version.', sentence_vi: 'Phần mềm được thiết kế lại chạy nhanh hơn đáng kể so với phiên bản trước đó.', highlight: 'significantly faster than' },
          { sentence_en: 'Investing in automated quality assurance is more economical than hiring manual inspectors.', sentence_vi: 'Đầu tư vào việc đảm bảo chất lượng tự động tiết kiệm hơn là thuê kiểm định viên thủ công.', highlight: 'more economical than' },
          { sentence_en: 'Commercial office rents in downtown district are higher than those in suburban areas.', sentence_vi: 'Giá thuê văn phòng thương mại ở trung tâm thành phố cao hơn giá thuê ở khu vực ngoại ô.', highlight: 'higher than' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'So sánh nhất (Superlative: the -est / the most)',
        pattern: 'S + V + the + short-adj/adv-est (+ of/in) | S + V + the most + long-adj/adv (+ of/in)',
        explanation: 'So sánh 1 đối tượng nổi trội nhất trong tập hợp từ 3 đối tượng trở lên.',
        examples: [
          { sentence_en: 'Ms. Tanaka was recognized as the most productive account executive in the company.', sentence_vi: 'Cô Tanaka được vinh danh là chuyên viên quản lý khách hàng đạt hiệu suất cao nhất trong công ty.', highlight: 'the most productive' },
          { sentence_en: 'Renewable solar energy is the cleanest power alternative available to our manufacturing plant.', sentence_vi: 'Năng lượng mặt trời tái tạo là giải pháp thay thế năng lượng sạch nhất dành cho nhà máy sản xuất của chúng tôi.', highlight: 'the cleanest' },
          { sentence_en: 'Customer satisfaction ratings were the highest recorded in the entire corporate history.', sentence_vi: 'Điểm đánh giá mức độ hài lòng của khách hàng là mức cao nhất được ghi nhận trong toàn bộ lịch sử tập đoàn.', highlight: 'the highest' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The renovated conference center is much larger than the downtown hotel hall.', sentence_vi: 'Trung tâm hội nghị được tu sửa lớn hơn nhiều so với sảnh khách sạn trung tâm.' },
      { sentence_en: 'Online video meetings are just as effective as face-to-face negotiations.', sentence_vi: 'Các cuộc họp video trực tuyến cũng hiệu quả tương đương đàm phán trực tiếp.' },
      { sentence_en: 'This is the most comprehensive marketing analysis we have ever evaluated.', sentence_vi: 'Đây là bài phân tích tiếp thị toàn diện nhất mà chúng tôi từng đánh giá.' },
    ],
    common_mistakes: 'Dùng nhầm "more easier" (thừa more với tính từ ngắn) hoặc quên "the" trong so sánh nhất. So sánh hơn hai đối tượng bắt buộc dùng THAN chứ không dùng AS.',
    usage_notes: 'Bẫy TOEIC: Trước so sánh hơn, đề thi thường bắt điền trạng từ nhấn mạnh: MUCH / FAR / EVEN / SLIGHTLY / SIGNIFICANTLY (không dùng "very" trước tính từ so sánh hơn).',
    toeic_relevance: 0.95,
    practice_count: 380,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 18. DOUBLE COMPARISONS (THE MORE... THE MORE...)
  // ============================================================================
  {
    title_en: 'Double Comparisons (The more... the more...)',
    title_vi: 'So sánh kép (Càng... càng...)',
    slug: 'double-comparisons',
    category: 'COMPARISONS',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/double-comparisons.jpg',
    description_en: 'Shows that two changes are directly linked: as one thing increases or decreases, another thing changes accordingly.',
    description_vi: 'Diễn tả mối quan hệ tỷ lệ thuận hoặc nghịch giữa hai vế hành động: cái này càng tăng/giảm thì cái kia càng thay đổi tương ứng.',
    rule_vi: 'Cấu trúc song song: The + comparative + S + V, the + comparative + S + V.',
    structure_form: 'The + comparative (adj/adv) + S + V, the + comparative (adj/adv) + S + V',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'So sánh kép với Tính từ (The + Adj-er / The more + Adj)',
        pattern: 'The + comparative adj + S + V, the + comparative adj + S + V',
        explanation: 'Cả hai vế đều bắt đầu bằng mạo từ The kèm dạng so sánh hơn của tính từ.',
        examples: [
          { sentence_en: 'The more thorough your market research is, the more successful your product launch will be.', sentence_vi: 'Nghiên cứu thị trường của bạn càng kỹ lưỡng thì đợt ra mắt sản phẩm của bạn sẽ càng thành công.', highlight: 'The more thorough ... the more successful' },
          { sentence_en: 'The sooner you submit the financial reimbursement receipt, the earlier you receive approval.', sentence_vi: 'Bạn nộp biên lai hoàn trả tài chính càng sớm thì bạn càng nhận được phê duyệt sớm hơn.', highlight: 'The sooner ... the earlier' },
          { sentence_en: 'The higher the initial investment in staff training, the lower the employee turnover rate.', sentence_vi: 'Đầu tư ban đầu vào đào tạo nhân viên càng cao thì tỷ lệ thôi việc của nhân viên càng thấp.', highlight: 'The higher ... the lower' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'So sánh kép với Trạng từ & Động từ',
        pattern: 'The more + S + V, the more + S + V',
        explanation: 'Dùng the more/the less khi so sánh về mức độ hành động hoặc số lượng danh từ.',
        examples: [
          { sentence_en: 'The more carefully engineers test the electrical components, the fewer defects arise during manufacturing.', sentence_vi: 'Kỹ sư kiểm tra các linh kiện điện tử càng cẩn thận thì càng ít lỗi phát sinh trong quá trình sản xuất.', highlight: 'The more carefully ... the fewer defects' },
          { sentence_en: 'The more clients we consult with, the better we understand evolving customer expectations.', sentence_vi: 'Chúng ta càng tham vấn nhiều khách hàng thì chúng ta càng hiểu rõ hơn những kỳ vọng đang thay đổi của người tiêu dùng.', highlight: 'The more ... the better' },
          { sentence_en: 'The harder our sales representatives negotiate, the more favorable payment terms we secure.', sentence_vi: 'Đại diện bán hàng của chúng ta đàm phán càng quyết liệt thì chúng ta càng giành được các điều khoản thanh toán có lợi.', highlight: 'The harder ... the more favorable' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The more experienced the software developer is, the faster the project is completed.', sentence_vi: 'Lập trình viên phần mềm càng có nhiều kinh nghiệm thì dự án càng nhanh chóng được hoàn thành.' },
      { sentence_en: 'The larger the bulk order quantity, the bigger discount the supplier offers.', sentence_vi: 'Số lượng đơn hàng số lượng lớn càng nhiều thì nhà cung cấp càng chiết khấu lớn.' },
      { sentence_en: 'The less paper we consume in daily operations, the closer we get to our environmental sustainability goals.', sentence_vi: 'Chúng ta càng tiêu thụ ít giấy trong vận hành hàng ngày thì càng tiến gần hơn đến mục tiêu bền vững môi trường.' },
    ],
    common_mistakes: 'Thiếu mạo từ "the" ở một trong hai vế (ví dụ: More you practice, the better you become -> sai, bắt buộc cả 2 vế đều phải có THE).',
    usage_notes: 'Dấu hiệu nhận biết trong TOEIC Part 5: Nếu đầu câu có "The + comparative...", thì mệnh đề sau dấu phẩy chắc chắn bắt đầu bằng "the + comparative".',
    toeic_relevance: 0.88,
    practice_count: 210,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 19. MODAL VERBS: CAN, COULD, MAY, MIGHT
  // ============================================================================
  {
    title_en: 'Modal Verbs: Can, Could, May, Might',
    title_vi: 'Động từ khuyết thiếu chỉ Khả năng & Xin phép: Can, Could, May, Might',
    slug: 'modal-verbs-can-could-may-might',
    category: 'MODALS',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/modal-verbs-can-could-may-might.jpg',
    description_en: 'Used to express ability, permission, possibility, and polite requests in workplace communication.',
    description_vi: 'Diễn tả khả năng, sự cho phép, phỏng đoán mức độ xảy ra sự việc và lời đề nghị lịch sự.',
    rule_vi: 'Động từ khuyết thiếu luôn đi trực tiếp với Động từ nguyên thể không chia (V bare-infinitive), không thêm s/es/ed.',
    structure_form: 'S + can / could / may / might + V-infinitive',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + can/could/may/might + V(nguyên mẫu) + O',
        explanation: 'Can/Could chỉ khả năng thực hiện; May/Might chỉ mức độ phỏng đoán có thể xảy ra.',
        examples: [
          { sentence_en: 'Registered conference participants can download all digital slide decks from the portal.', sentence_vi: 'Những người tham gia hội nghị đã đăng ký có thể tải toàn bộ tài liệu slide số từ cổng thông tin.', highlight: 'can download' },
          { sentence_en: 'Severe thunderstorm warnings may cause unexpected flight delays throughout the afternoon.', sentence_vi: 'Cảnh báo giông bão nghiêm trọng có thể gây ra sự chậm trễ chuyến bay bất ngờ trong suốt buổi chiều.', highlight: 'may cause' },
          { sentence_en: 'The expansion into European retail markets might open lucrative investment prospects.', sentence_vi: 'Việc mở rộng sang thị trường bán lẻ châu Âu có thể mở ra những triển vọng đầu tư sinh lợi.', highlight: 'might open' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + cannot (can\'t) / could not / may not / might not + V(nguyên mẫu)',
        explanation: 'Thêm not trực tiếp sau modal verb. Lưu ý cannot viết liền.',
        examples: [
          { sentence_en: 'Unauthorized personnel cannot enter the secure data server room without keycard access.', sentence_vi: 'Nhân sự không có thẩm quyền không thể vào phòng máy chủ dữ liệu bảo mật nếu không có thẻ từ truy cập.', highlight: 'cannot enter' },
          { sentence_en: 'The auditor could not reconcile the discrepancies between the two financial statements.', sentence_vi: 'Kiểm toán viên đã không thể đối chiếu sự khác biệt giữa hai báo cáo tài chính.', highlight: 'could not reconcile' },
          { sentence_en: 'External contractors may not access internal company databases during non-working hours.', sentence_vi: 'Các nhà thầu bên ngoài không được phép truy cập cơ sở dữ liệu nội bộ công ty trong giờ không làm việc.', highlight: 'may not access' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn & Lời đề nghị lịch sự (?)',
        pattern: 'Can/Could/May + S + V(nguyên mẫu)?',
        explanation: 'Đảo modal verb lên đầu câu. Could và May trang trọng và lịch sự hơn Can.',
        examples: [
          { sentence_en: 'Could you please forward the updated contract draft to our legal counsel for review?', sentence_vi: 'Bạn có thể vui lòng chuyển tiếp bản thảo hợp đồng cập nhật cho cố vấn pháp lý của chúng tôi xem xét không?', highlight: 'Could you please forward' },
          { sentence_en: 'May I request a brief extension on the project milestone deadline due to technical issues?', sentence_vi: 'Tôi có thể xin gia hạn một chút cho hạn chót mốc dự án vì sự cố kỹ thuật được không?', highlight: 'May I request' },
          { sentence_en: 'Can our technical support team access your workstation remotely to troubleshoot the bug?', sentence_vi: 'Đội ngũ hỗ trợ kỹ thuật của chúng tôi có thể truy cập máy trạm của bạn từ xa để khắc phục sự cố không?', highlight: 'Can ... access' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'You can verify your hotel booking confirmation number on the electronic voucher.', sentence_vi: 'Bạn có thể kiểm tra số xác nhận đặt phòng khách sạn trên phiếu điện tử.' },
      { sentence_en: 'Heavy traffic might prevent the client from arriving at the boardroom on schedule.', sentence_vi: 'Tình trạng kẹt xe nghiêm trọng có thể khiến khách hàng không thể đến phòng họp đúng giờ.' },
      { sentence_en: 'Could you confirm whether the invoice has been processed by accounting?', sentence_vi: 'Anh có thể xác nhận liệu hóa đơn đã được bộ phận kế toán xử lý chưa?' },
    ],
    common_mistakes: 'Thêm "to" sau can/could/may/might (Ví dụ sai: He can to speak English -> đúng: He can speak English).',
    usage_notes: 'Trong Part 2 & Part 7 TOEIC: "Could you please..." và "Would you mind..." là những cấu trúc đề nghị lịch sự xuất hiện liên tục trong email và đối thoại công sở.',
    toeic_relevance: 0.94,
    practice_count: 310,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 20. MODAL VERBS: MUST, HAVE TO, SHOULD, OUGHT TO
  // ============================================================================
  {
    title_en: 'Modal Verbs: Must, Have to, Should, Ought to',
    title_vi: 'Động từ khuyết thiếu chỉ Nghĩa vụ & Lời khuyên: Must, Have to, Should',
    slug: 'modal-verbs-must-have-to-should',
    category: 'MODALS',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/modal-verbs-must-have-to-should.jpg',
    description_en: 'Used to express obligations, requirements, prohibition, and recommendations in professional rules.',
    description_vi: 'Diễn tả nghĩa vụ bắt buộc, quy định bắt buộc, sự cấm đoán và lời khuyên mang tính khuyến nghị.',
    rule_vi: 'Must diễn tả bắt buộc xuất phát từ quy tắc/người nói. Have to mang tính khách quan do luật lệ bên ngoài. Should/Ought to là lời khuyên nên làm.',
    structure_form: 'S + must / have to / should + V-infinitive',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định - Bắt buộc & Khuyên bảo (+)',
        pattern: 'S + must/have to/should + V(nguyên mẫu) + O',
        explanation: 'Must/have to mang nghĩa bắt buộc phải làm. Should mang nghĩa nên làm.',
        examples: [
          { sentence_en: 'All laboratory technicians must wear protective goggles and gloves at all times.', sentence_vi: 'Tất cả kỹ thuật viên phòng thí nghiệm phải đeo kính bảo hộ và găng tay mọi lúc.', highlight: 'must wear' },
          { sentence_en: 'International travelers have to present valid identification and boarding passes at the security checkpoint.', sentence_vi: 'Hành khách quốc tế phải xuất trình giấy tờ tùy thân hợp lệ và thẻ lên máy bay tại điểm kiểm tra an ninh.', highlight: 'have to present' },
          { sentence_en: 'Prospective candidates should review the company profile thoroughly before entering the interview.', sentence_vi: 'Các ứng viên tiềm năng nên xem xét kỹ hồ sơ công ty trước khi bước vào phỏng vấn.', highlight: 'should review' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định - Cấm đoán (Must not) vs Không cần thiết (Don\'t have to) (-)',
        pattern: 'S + must not + V(nguyên mẫu) | S + don\'t/doesn\'t have to + V(nguyên mẫu)',
        explanation: 'Must not = cấm tuyệt đối; Don\'t have to = không bắt buộc/không cần thiết.',
        examples: [
          { sentence_en: 'Staff members must not disclose confidential corporate financial data to external media outlets.', sentence_vi: 'Nhân viên tuyệt đối không được tiết lộ dữ liệu tài chính mật của tập đoàn cho các cơ quan truyền thông bên ngoài.', highlight: 'must not disclose' },
          { sentence_en: 'You do not have to pay extra shipping fees if your total checkout order exceeds one hundred dollars.', sentence_vi: 'Bạn không phải trả thêm phí vận chuyển nếu tổng đơn thanh toán vượt quá một trăm đô la.', highlight: 'do not have to pay' },
          { sentence_en: 'Employees should not leave confidential customer documents unattended on office printers.', sentence_vi: 'Nhân viên không nên để các tài liệu mật của khách hàng ở máy in văn phòng mà không có người trông coi.', highlight: 'should not leave' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Do/Does + S + have to + V(nguyên mẫu)? | Should + S + V(nguyên mẫu)?',
        explanation: 'Hỏi về nghĩa vụ bắt buộc hoặc tham khảo ý kiến tư vấn.',
        examples: [
          { sentence_en: 'Do employees have to submit medical certificates for short absences under two days?', sentence_vi: 'Nhân viên có bắt buộc phải nộp giấy chứng nhận y tế cho những đợt vắng mặt ngắn dưới hai ngày không?', highlight: 'Do ... have to submit' },
          { sentence_en: 'Should the board of directors approve the proposed acquisition before the end of this fiscal year?', sentence_vi: 'Hội đồng quản trị có nên phê duyệt thương vụ thâu tóm được đề xuất trước khi kết thúc năm tài chính này không?', highlight: 'Should ... approve' },
          { sentence_en: 'Must all registered delegates wear their identity badges while attending the symposium?', sentence_vi: 'Có phải tất cả đại biểu đăng ký đều phải đeo thẻ định danh trong khi tham dự hội nghị chuyên đề không?', highlight: 'Must ... wear' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'All building visitors must sign the electronic security log before proceeding to the elevators.', sentence_vi: 'Mọi khách đến tòa nhà đều phải ký vào nhật ký an ninh điện tử trước khi đi tới thang máy.' },
      { sentence_en: 'You do not have to re-enter your payment credentials if you saved them in your account profile.', sentence_vi: 'Bạn không cần phải nhập lại thông tin thanh toán nếu đã lưu chúng trong hồ sơ tài khoản.' },
      { sentence_en: 'Project team leaders should schedule regular weekly check-ins to monitor project delivery pace.', sentence_vi: 'Các trưởng nhóm dự án nên lên lịch họp kiểm tra định kỳ hàng tuần để theo dõi tiến độ giao hàng của dự án.' },
    ],
    common_mistakes: 'Nhầm lẫn giữa "must not" (CẤM ĐOÁN) và "don\'t have to" (KHÔNG CẦN THIẾT PHẢI LÀM - làm cũng được mà không làm cũng không sao).',
    usage_notes: 'Bẫy đề thi TOEIC Reading: Biển báo quy chế an toàn văn phòng và quy định bảo hiểm luôn dùng "must / is required to / mandatory" thay vì should.',
    toeic_relevance: 0.93,
    practice_count: 290,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 21. PASSIVE VOICE (BASIC TENSES)
  // ============================================================================
  {
    title_en: 'Passive Voice (Basic Tenses)',
    title_vi: 'Câu bị động cơ bản theo các thì',
    slug: 'passive-voice-basic',
    category: 'PASSIVE',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/passive-voice-basic.jpg',
    description_en: 'Used when the focus is on the action or the object receiving the action, rather than who performs it.',
    description_vi: 'Dùng khi muốn nhấn mạnh đối tượng chịu tác động hoặc khi người thực hiện hành động không rõ/không quan trọng.',
    rule_vi: 'Cấu trúc tổng quát: S + Be + V3/ed (+ by O). Động từ to be được chia theo thì của câu chủ động.',
    structure_form: 'S + be (am/is/are/was/were/been/being) + V3/ed (+ by Agent)',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định bị động (+)',
        pattern: 'S + am/is/are/was/were + V3/ed (+ by O)',
        explanation: 'Hiện tại đơn: is/are + V3/ed. Quá khứ đơn: was/were + V3/ed. Hoàn thành: have/has been + V3/ed.',
        examples: [
          { sentence_en: 'The annual financial budget is approved by the board of directors every November.', sentence_vi: 'Ngân sách tài chính hàng năm được hội đồng quản trị phê duyệt vào mỗi tháng Mười Một.', highlight: 'is approved by' },
          { sentence_en: 'The groundbreaking corporate merger was officially finalized after months of intense negotiations.', sentence_vi: 'Thương vụ sáp nhập tập đoàn mang tính bước ngoặt đã được chính thức hoàn tất sau nhiều tháng đàm phán căng thẳng.', highlight: 'was officially finalized' },
          { sentence_en: 'All software system updates have been deployed successfully across regional servers.', sentence_vi: 'Tất cả các bản cập nhật hệ thống phần mềm đã được triển khai thành công trên khắp các máy chủ khu vực.', highlight: 'have been deployed' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định bị động (-)',
        pattern: 'S + be + not + V3/ed (+ by O)',
        explanation: 'Thêm not ngay sau trợ động từ to be hoặc auxiliary verb.',
        examples: [
          { sentence_en: 'The shipment was not dispatched yesterday due to severe weather conditions at the port.', sentence_vi: 'Lô hàng đã không được gửi đi ngày hôm qua vì điều kiện thời tiết xấu tại cảng.', highlight: 'was not dispatched' },
          { sentence_en: 'The promotional discount codes are not accepted during holiday clearance events.', sentence_vi: 'Các mã giảm giá khuyến mãi không được chấp nhận trong các đợt sự kiện thanh lý dịp lễ.', highlight: 'are not accepted' },
          { sentence_en: 'The confidential files have not been exposed to unauthorized third-party contractors.', sentence_vi: 'Các tệp tài liệu mật đã không bị tiết lộ cho các nhà thầu bên thứ ba không có thẩm quyền.', highlight: 'have not been exposed' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn bị động (?)',
        pattern: 'Be + S + V3/ed? | Has/Have + S + been + V3/ed?',
        explanation: 'Đảo trợ động từ to be hoặc has/have lên trước chủ ngữ.',
        examples: [
          { sentence_en: 'Was the contractual agreement signed by both legal representatives before noon?', sentence_vi: 'Bản thỏa thuận hợp đồng đã được cả hai đại diện pháp lý ký trước buổi trưa chưa?', highlight: 'Was ... signed by' },
          { sentence_en: 'Are complimentary shuttle services provided to attendees traveling from the airport?', sentence_vi: 'Dịch vụ xe đưa đón miễn phí có được cung cấp cho người tham dự di chuyển từ sân bay không?', highlight: 'Are ... provided' },
          { sentence_en: 'Has the revised construction proposal been examined thoroughly by municipal inspectors?', sentence_vi: 'Đề xuất xây dựng sửa đổi đã được các thanh tra đô thị xem xét kỹ lưỡng chưa?', highlight: 'Has ... been examined' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The safety equipment must be inspected at the start of every manufacturing shift.', sentence_vi: 'Thiết bị an toàn phải được kiểm tra vào đầu mỗi ca sản xuất.' },
      { sentence_en: 'Over two thousand new apartments were constructed in the riverside district last year.', sentence_vi: 'Hơn hai ngàn căn hộ mới đã được xây dựng tại khu vực ven sông vào năm ngoái.' },
      { sentence_en: 'A confirmation receipt will be emailed to your registered address upon payment processing.', sentence_vi: 'Một biên lai xác nhận sẽ được gửi qua email tới địa chỉ đã đăng ký của bạn ngay sau khi xử lý thanh toán.' },
    ],
    common_mistakes: 'Quên động từ To be (chỉ viết S + V3/ed thành rút gọn nhầm), hoặc nhầm lẫn giữa V3/ed có quy tắc và bất quy tắc (VD: write -> writed thay vì written).',
    usage_notes: 'Cực kỳ quan trọng trong TOEIC Part 5: Nếu sau chỗ trống KHÔNG CÓ tân ngữ (Object) nhận tác động -> 90% chọn dạng BỊ ĐỘNG (Be + V3/ed).',
    toeic_relevance: 0.99,
    practice_count: 450,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 22. ADVANCED PASSIVE VOICE (CAUSATIVE & REPORTING VERBS)
  // ============================================================================
  {
    title_en: 'Advanced Passive: Causative Forms & Reporting Verbs',
    title_vi: 'Câu bị động đặc biệt: Thể truyền khiến Have/Get & Bị động với động từ tường thuật',
    slug: 'passive-voice-advanced',
    category: 'PASSIVE',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/passive-voice-advanced.jpg',
    description_en: 'Advanced passive patterns used in corporate communication: causative verbs (have/get sth done) and impersonal reporting passives.',
    description_vi: 'Các cấu trúc bị động nâng cao trong môi trường chuyên nghiệp: thể truyền khiến (nhờ ai làm gì / đồ vật được làm) và bị động gián tiếp (It is said that...).',
    rule_vi: 'Causative: Have + something + V3/ed | Get + something + V3/ed. Reporting passive: It is said/reported/believed that S + V.',
    structure_form: 'have/get + object + V3/ed | It is believed/reported/expected that...',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Truyền khiến bị động (Causative: Have/Get sth done)',
        pattern: 'S + have/get + Something (vật) + V3/ed',
        explanation: 'Diễn tả việc thuê, nhờ hoặc sắp xếp cho ai đó làm một công việc gì đó cho mình.',
        examples: [
          { sentence_en: 'The marketing director had the promotional brochures redesigned by a professional agency.', sentence_vi: 'Giám đốc tiếp thị đã nhờ một công ty chuyên nghiệp thiết kế lại tập tài liệu quảng cáo.', highlight: 'had the brochures redesigned' },
          { sentence_en: 'We need to get the corporate air conditioning system serviced before the summer heatwave begins.', sentence_vi: 'Chúng ta cần bảo trì hệ thống điều hòa không khí của công ty trước khi đợt nắng nóng mùa hè bắt đầu.', highlight: 'get the system serviced' },
          { sentence_en: 'The branch manager will have the audited balance sheet submitted to headquarters tomorrow.', sentence_vi: 'Trưởng chi nhánh sẽ cho nộp bảng cân đối kế toán đã kiểm toán về trụ sở chính vào ngày mai.', highlight: 'will have the balance sheet submitted' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Bị động tường thuật khách quan (It is said / thought / expected that...)',
        pattern: 'It + is/was + V3/ed (believed/reported/expected/estimated) + that + S + V',
        explanation: 'Dùng để diễn đạt thông tin, báo cáo hoặc nhận định chung một cách trang trọng, khách quan.',
        examples: [
          { sentence_en: 'It is widely anticipated that the central bank will lower commercial interest rates next month.', sentence_vi: 'Người ta dự đoán rộng rãi rằng ngân hàng trung ương sẽ hạ lãi suất thương mại vào tháng tới.', highlight: 'It is widely anticipated that' },
          { sentence_en: 'It was reported that consumer demand for electric vehicles surged forty percent this fiscal quarter.', sentence_vi: 'Đã có báo cáo rằng nhu cầu của người tiêu dùng đối với xe điện đã tăng vọt bốn mươi phần trăm trong quý tài chính này.', highlight: 'It was reported that' },
          { sentence_en: 'It is estimated that renewable energy investments will create thousands of technical jobs.', sentence_vi: 'Người ta ước tính rằng các khoản đầu tư vào năng lượng tái tạo sẽ tạo ra hàng ngàn việc làm kỹ thuật.', highlight: 'It is estimated that' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Bị động tường thuật với Chủ ngữ cụ thể (S + be + V3/ed + to V / to have V3/ed)',
        pattern: 'S + is/are/was/were + said/thought/believed + to + V(infinitive) / to have V3/ed',
        explanation: 'Chuyển chủ ngữ từ mệnh đề that lên đầu câu làm chủ ngữ chính.',
        examples: [
          { sentence_en: 'The chief executive is expected to announce the corporate restructuring plan this Friday.', sentence_vi: 'Tổng giám đốc điều hành dự kiến sẽ công bố kế hoạch tái cấu trúc tập đoàn vào thứ Sáu này.', highlight: 'is expected to announce' },
          { sentence_en: 'The manufacturing facility is rumored to have achieved record quarterly output levels.', sentence_vi: 'Cơ sở sản xuất được đồn là đã đạt mức sản lượng hàng quý kỷ lục.', highlight: 'is rumored to have achieved' },
          { sentence_en: 'The startup founder is believed to have negotiated a multimillion-dollar venture capital deal.', sentence_vi: 'Người sáng lập công ty khởi nghiệp được tin là đã đàm phán một thương vụ vốn đầu tư mạo hiểm hàng triệu đô la.', highlight: 'is believed to have negotiated' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'We had all computers updated with the latest antivirus definitions over the weekend.', sentence_vi: 'Chúng tôi đã cho cập nhật định nghĩa chống virus mới nhất cho tất cả máy tính vào cuối tuần.' },
      { sentence_en: 'It is rumored that the corporate merger talks have reached an impasse.', sentence_vi: 'Có tin đồn rằng các cuộc đàm phán sáp nhập tập đoàn đã lâm vào bế tắc.' },
      { sentence_en: 'The new luxury hotel is said to attract prominent international dignitaries.', sentence_vi: 'Khách sạn sang trọng mới được cho là thu hút những yếu nhân quốc tế nổi bật.' },
    ],
    common_mistakes: 'Dùng V-ing sau have something (sai: have something doing -> đúng: have something DONE). Phân biệt chủ động: have sb DO sth vs get sb TO DO sth.',
    usage_notes: 'Cụm từ "is expected to + V" và "is scheduled to + V" xuất hiện trong 80% các bài đọc thông báo sự kiện, lịch trình Part 7 TOEIC.',
    toeic_relevance: 0.92,
    practice_count: 240,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 23. CONDITIONAL SENTENCES: TYPE 0 & TYPE 1
  // ============================================================================
  {
    title_en: 'Conditional Sentences: Type 0 & Type 1',
    title_vi: 'Câu điều kiện loại 0 và loại 1: Sự thật hiển nhiên & Khả năng ở hiện tại/tương lai',
    slug: 'conditional-type-0-and-1',
    category: 'CONDITIONALS',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/conditional-type-0-and-1.jpg',
    description_en: 'Conditionals for scientific facts, general truths (Type 0) and realistic future possibilities (Type 1).',
    description_vi: 'Câu điều kiện diễn tả chân lý, quy luật khoa học (Loại 0) và tình huống hoàn toàn có thể xảy ra ở hiện tại hoặc tương lai (Loại 1).',
    rule_vi: 'Loại 0: If + S + V(hiện tại đơn), S + V(hiện tại đơn). Loại 1: If + S + V(hiện tại đơn), S + will/can/may + V(nguyên mẫu).',
    structure_form: 'If + S + V(present simple), S + will/can + V-inf',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Điều kiện Loại 0: Chân lý & Quy luật tự nhiên (Type 0)',
        pattern: 'If/When + S + V(s/es), S + V(s/es)',
        explanation: 'Cả hai mệnh đề đều chia ở thì Hiện tại đơn.',
        examples: [
          { sentence_en: 'If temperature reaches one hundred degrees Celsius, water boils under standard atmospheric pressure.', sentence_vi: 'Nếu nhiệt độ đạt đến 100 độ C, nước sôi dưới áp suất khí quyển tiêu chuẩn.', highlight: 'reaches ... boils' },
          { sentence_en: 'When inventory levels drop below twenty units, the warehouse management system generates an automatic purchase order.', sentence_vi: 'Khi lượng hàng tồn kho giảm xuống dưới hai mươi chiếc, hệ thống quản lý kho sẽ tạo đơn đặt hàng tự động.', highlight: 'drop ... generates' },
          { sentence_en: 'If employees log into corporate networks from outside the office, the security gateway requires two-factor verification.', sentence_vi: 'Nếu nhân viên đăng nhập vào mạng doanh nghiệp từ bên ngoài văn phòng, cổng bảo mật sẽ yêu cầu xác minh hai bước.', highlight: 'log ... requires' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Điều kiện Loại 1 Khẳng định: Có thể xảy ra ở tương lai (Type 1)',
        pattern: 'If + S + V(s/es), S + will/can/may/should + V(nguyên mẫu)',
        explanation: 'Mệnh đề If chia hiện tại đơn, mệnh đề chính chia tương lai đơn hoặc modal verb.',
        examples: [
          { sentence_en: 'If you register for the digital symposium before midnight, you will receive an early-bird discount.', sentence_vi: 'Nếu bạn đăng ký hội nghị chuyên đề kỹ thuật số trước nửa đêm, bạn sẽ nhận được mức giảm giá cho người đăng ký sớm.', highlight: 'register ... will receive' },
          { sentence_en: 'If our regional sales division meets quarterly quotas, all team members will earn a financial bonus.', sentence_vi: 'Nếu bộ phận bán hàng khu vực đạt chỉ tiêu quý, tất cả các thành viên trong nhóm sẽ nhận được tiền thưởng tài chính.', highlight: 'meets ... will earn' },
          { sentence_en: 'If the client requests additional software modifications, our project timeline will extend by two weeks.', sentence_vi: 'Nếu khách hàng yêu cầu chỉnh sửa thêm phần mềm, tiến độ dự án của chúng ta sẽ kéo dài thêm hai tuần.', highlight: 'requests ... will extend' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Điều kiện Loại 1 Phủ định & Unless (= If not) (-)',
        pattern: 'Unless + S + V(s/es), S + will + V | If + S + don\'t/doesn\'t + V, S + will not + V',
        explanation: 'Unless có nghĩa là "trừ khi" hoặc "nếu không", bản thân Unless đã mang nghĩa phủ định nên mệnh đề theo sau chia khẳng định.',
        examples: [
          { sentence_en: 'Unless you preserve your original payment receipt, the department store will not issue a cash refund.', sentence_vi: 'Trừ khi bạn giữ lại biên lai thanh toán gốc, cửa hàng bách hóa sẽ không hoàn lại tiền mặt.', highlight: 'Unless you preserve ... will not issue' },
          { sentence_en: 'If the supplier does not deliver raw materials on schedule, factory production will halt temporarily.', sentence_vi: 'Nếu nhà cung cấp không giao nguyên liệu thô đúng tiến độ, hoạt động sản xuất của nhà máy sẽ tạm dừng.', highlight: 'does not deliver ... will halt' },
          { sentence_en: 'Unless the executive committee approves the expenditure, we cannot proceed with the vendor contract.', sentence_vi: 'Trừ khi ủy ban điều hành phê duyệt khoản chi, chúng tôi không thể tiến hành hợp đồng với nhà cung ứng.', highlight: 'Unless ... approves' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'If the flight is cancelled, the airline will provide overnight hotel accommodation.', sentence_vi: 'Nếu chuyến bay bị hủy, hãng hàng không sẽ cung cấp chỗ ở qua đêm tại khách sạn.' },
      { sentence_en: 'Unless we improve product reliability, we will lose market share to foreign competitors.', sentence_vi: 'Trừ khi chúng ta cải thiện độ tin cậy của sản phẩm, chúng ta sẽ mất thị phần vào tay các đối thủ cạnh tranh nước ngoài.' },
      { sentence_en: 'If you need any technical assistance during the workshop, our staff will gladly assist you.', sentence_vi: 'Nếu bạn cần bất kỳ sự hỗ trợ kỹ thuật nào trong buổi hội thảo, nhân viên của chúng tôi sẽ sẵn lòng giúp đỡ.' },
    ],
    common_mistakes: 'Dùng thì tương lai "will" ngay trong mệnh đề IF (Ví dụ sai: If it will rain, we will stay home -> đúng: If it RAINS, we will stay home). Dùng phủ định trong mệnh đề chứa Unless (Unless you don\'t come -> sai).',
    usage_notes: 'Quy tắc vàng TOEIC Part 5: Nếu thấy mệnh đề chính có "will/can + V", thì chỗ trống trong mệnh đề If chắc chắn chia thì Hiện tại đơn.',
    toeic_relevance: 0.96,
    practice_count: 360,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 24. CONDITIONAL SENTENCES: TYPE 2
  // ============================================================================
  {
    title_en: 'Conditional Sentences: Type 2 (Unreal Present)',
    title_vi: 'Câu điều kiện loại 2: Giả định trái ngược với thực tế ở hiện tại',
    slug: 'conditional-type-2',
    category: 'CONDITIONALS',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/conditional-type-2.jpg',
    description_en: 'Hypothetical situations that are contrary to current reality or unlikely to happen in the present.',
    description_vi: 'Diễn tả các giả định không có thật hoặc trái ngược với thực tế ở thời điểm hiện tại.',
    rule_vi: 'Mệnh đề If chia Quá khứ đơn (Past Simple, To be chia "were" cho tất cả các ngôi). Mệnh đề chính: would / could / might + V(nguyên mẫu).',
    structure_form: 'If + S + V2/ed (were), S + would/could + V-infinitive',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định điều kiện loại 2 (+)',
        pattern: 'If + S + V2/ed (were), S + would/could + V(nguyên mẫu)',
        explanation: 'Động từ to be trong văn viết chuẩn tắc luôn dùng "were" cho mọi chủ ngữ (kể cả I, He, She, It).',
        examples: [
          { sentence_en: 'If our budget were larger, we would invest in cutting-edge artificial intelligence analytics software.', sentence_vi: 'Nếu ngân sách của chúng ta lớn hơn, chúng ta sẽ đầu tư vào phần mềm phân tích trí tuệ nhân tạo tiên tiến.', highlight: 'were larger ... would invest' },
          { sentence_en: 'If I were in your position, I would discuss the relocation proposal with the human resources director.', sentence_vi: 'Nếu tôi ở vị trí của bạn, tôi sẽ thảo luận về đề xuất chuyển địa điểm làm việc với giám đốc nhân sự.', highlight: 'were in your position ... would discuss' },
          { sentence_en: 'If the company owned additional warehouse space, it could store excess inventory during peak holiday periods.', sentence_vi: 'Nếu công ty sở hữu thêm diện tích nhà kho, họ có thể lưu trữ lượng hàng tồn kho dư thừa trong các đợt cao điểm lễ.', highlight: 'owned ... could store' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định điều kiện loại 2 (-)',
        pattern: 'If + S + did not + V(nguyên mẫu) / were not, S + would not + V(nguyên mẫu)',
        explanation: 'Phủ định mệnh đề If mượn didn\'t hoặc were not (weren\'t). Mệnh đề chính dùng wouldn\'t / couldn\'t.',
        examples: [
          { sentence_en: 'If we did not offer flexible working hours, top software developers would not consider joining our firm.', sentence_vi: 'Nếu chúng tôi không đưa ra giờ làm việc linh hoạt, các lập trình viên phần mềm hàng đầu sẽ không cân nhắc gia nhập công ty.', highlight: 'did not offer ... would not consider' },
          { sentence_en: 'If the manufacturing plant were not fully automated, production costs would not remain this competitive.', sentence_vi: 'Nếu nhà máy sản xuất không được tự động hóa hoàn toàn, chi phí sản xuất sẽ không duy trì được mức cạnh tranh như thế này.', highlight: 'were not ... would not remain' },
          { sentence_en: 'If the consultant did not provide actionable insights, the board would not renew his advisory contract.', sentence_vi: 'Nếu chuyên gia tư vấn không cung cấp được những hiểu biết thực tế có thể hành động, hội đồng sẽ không gia hạn hợp đồng cố vấn.', highlight: 'did not provide ... would not renew' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn điều kiện loại 2 (?)',
        pattern: 'Would/Could + S + V(nguyên mẫu) + if + S + V2/ed (were)?',
        explanation: 'Hỏi xem đối phương sẽ hành động như thế nào trong tình huống giả định hiện tại.',
        examples: [
          { sentence_en: 'What corporate strategies would you implement if you were appointed chief executive tomorrow?', sentence_vi: 'Bạn sẽ thực hiện những chiến lược doanh nghiệp nào nếu bạn được bổ nhiệm làm tổng giám đốc điều hành vào ngày mai?', highlight: 'would you implement if you were appointed' },
          { sentence_en: 'Could the technical team resolve the system vulnerability faster if they had additional cloud computing resources?', sentence_vi: 'Đội ngũ kỹ thuật có thể giải quyết lỗ hổng hệ thống nhanh hơn nếu họ có thêm tài nguyên điện toán đám mây không?', highlight: 'Could ... resolve if they had' },
          { sentence_en: 'Would your company expand into Latin American markets if regulatory barriers were substantially reduced?', sentence_vi: 'Công ty của bạn có mở rộng sang các thị trường Mỹ Latinh nếu các rào cản pháp lý được giảm thiểu đáng kể không?', highlight: 'Would ... expand if ... were reduced' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'If I had more time, I would attend the international logistics convention in Singapore.', sentence_vi: 'Nếu tôi có nhiều thời gian hơn, tôi sẽ tham dự hội nghị logistics quốc tế tại Singapore.' },
      { sentence_en: 'If the office were located nearer to the metro terminal, commuting would be much more convenient.', sentence_vi: 'Nếu văn phòng nằm gần ga tàu điện ngầm hơn thì việc đi lại sẽ thuận tiện hơn rất nhiều.' },
      { sentence_en: 'If the product price were lower, customer adoption rates would accelerate rapidly.', sentence_vi: 'Nếu giá sản phẩm thấp hơn thì tỷ lệ đón nhận của khách hàng sẽ tăng tốc nhanh chóng.' },
    ],
    common_mistakes: 'Dùng "was" trong văn cảnh học thuật/TOEIC (TOEIC ưu tiên chọn "were" cho tất cả các ngôi trong câu điều kiện loại 2). Không dùng "would" ở mệnh đề If.',
    usage_notes: 'Lời khuyên giả định: "If I were you, I would..." là mẫu câu cực kỳ phổ biến trong Part 3 (Hội thoại) khi đồng nghiệp đưa ra lời khuyên cho nhau.',
    toeic_relevance: 0.91,
    practice_count: 270,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 25. CONDITIONAL SENTENCES: TYPE 3 & MIXED CONDITIONALS
  // ============================================================================
  {
    title_en: 'Conditional Sentences: Type 3 & Mixed Conditionals',
    title_vi: 'Câu điều kiện loại 3 & Câu điều kiện hỗn hợp: Giả định trái với quá khứ',
    slug: 'conditional-type-3-and-mixed',
    category: 'CONDITIONALS',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/conditional-type-3-and-mixed.jpg',
    description_en: 'Expresses regrets or hypothetical consequences of events that did not happen in the past (Type 3) or past actions affecting present reality (Mixed).',
    description_vi: 'Diễn tả sự tiếc nuối hoặc giả định trái ngược với những sự kiện đã diễn ra trong quá khứ (Loại 3), hoặc hành động trong quá khứ dẫn đến kết quả ở hiện tại (Hỗn hợp).',
    rule_vi: 'Loại 3: If + S + had + V3/ed, S + would/could have + V3/ed. Hỗn hợp (Quá khứ -> Hiện tại): If + S + had + V3/ed, S + would + V(nguyên mẫu) + NOW.',
    structure_form: 'If + S + had + V3/ed, S + would have + V3/ed',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Điều kiện Loại 3 Khẳng định (+)',
        pattern: 'If + S + had + V3/ed, S + would/could/might have + V3/ed',
        explanation: 'Giả định một hành động không có thật trong quá khứ và kết quả của nó cũng thuộc về quá khứ.',
        examples: [
          { sentence_en: 'If the procurement team had placed the components order earlier, the assembly line would not have halted.', sentence_vi: 'Nếu đội ngũ thu mua đặt đơn linh kiện sớm hơn, dây chuyền lắp ráp đã không bị dừng lại.', highlight: 'had placed ... would not have halted' },
          { sentence_en: 'If we had signed the partnership agreement with the distributor, our international sales would have tripled.', sentence_vi: 'Nếu chúng ta ký thỏa thuận hợp tác với nhà phân phối đó, doanh số quốc tế của chúng ta đã tăng gấp ba.', highlight: 'had signed ... would have tripled' },
          { sentence_en: 'If the airline had notified passengers promptly about the flight delay, they could have rescheduled their connecting flights.', sentence_vi: 'Nếu hãng hàng không thông báo kịp thời cho hành khách về việc hoãn chuyến bay, họ đã có thể sắp xếp lại các chuyến bay nối chuyến.', highlight: 'had notified ... could have rescheduled' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Điều kiện Loại 3 Phủ định (-)',
        pattern: 'If + S + had not + V3/ed, S + would not have + V3/ed',
        explanation: 'Phủ định had not (hadn\'t) và would not have (wouldn\'t have).',
        examples: [
          { sentence_en: 'If the financial controller had not discovered the accounting calculation error, the audit would have failed completely.', sentence_vi: 'Nếu kiểm soát viên tài chính không phát hiện ra lỗi tính toán kế toán, đợt kiểm toán đã thất bại hoàn toàn.', highlight: 'had not discovered ... would have failed' },
          { sentence_en: 'If the engineer had not adhered strictly to safety guidelines, severe workplace injuries would have occurred.', sentence_vi: 'Nếu kỹ sư không tuân thủ nghiêm ngặt các nguyên tắc an toàn, những tai nạn lao động nghiêm trọng đã xảy ra.', highlight: 'had not adhered ... would have occurred' },
          { sentence_en: 'If the company had not adapted to remote work tools, project deadlines would have been severely compromised.', sentence_vi: 'Nếu công ty không thích ứng với các công cụ làm việc từ xa, hạn chót dự án đã bị ảnh hưởng nghiêm trọng.', highlight: 'had not adapted ... would have been compromised' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Điều kiện Hỗn hợp (Past Action -> Present Result)',
        pattern: 'If + S + had + V3/ed, S + would + V(nguyên mẫu) + today/now',
        explanation: 'Giả định hành động trong quá khứ dẫn đến kết quả trái ngược ở thời điểm hiện tại (thường có trạng từ now, today, at present).',
        examples: [
          { sentence_en: 'If we had invested in renewable solar technology three years ago, our operating electricity bills would be lower today.', sentence_vi: 'Nếu chúng ta đầu tư vào công nghệ năng lượng mặt trời cách đây ba năm, hóa đơn tiền điện vận hành của chúng ta hôm nay đã thấp hơn.', highlight: 'had invested ... would be lower today' },
          { sentence_en: 'If he had accepted the regional manager position in London, he would live in the United Kingdom now.', sentence_vi: 'Nếu anh ấy chấp nhận vị trí giám đốc khu vực ở London, bây giờ anh ấy đã đang sống ở Vương quốc Anh.', highlight: 'had accepted ... would live ... now' },
          { sentence_en: 'If the university had offered software certification courses, our junior engineers would possess advanced programming credentials now.', sentence_vi: 'Nếu trường đại học cung cấp các khóa học chứng chỉ phần mềm, các kỹ sư mới vào nghề của chúng tôi hiện nay đã sở hữu các chứng chỉ lập trình nâng cao.', highlight: 'had offered ... would possess ... now' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'If I had known about the traffic closure on Route 9, I would have taken the express commuter train.', sentence_vi: 'Nếu tôi biết về việc cấm đường trên Quốc lộ 9, tôi đã đi tàu hỏa tốc hành đi làm.' },
      { sentence_en: 'If the property developer had obtained municipal construction permits, groundbreaking would have commenced last month.', sentence_vi: 'Nếu nhà phát triển bất động sản xin được giấy phép xây dựng đô thị, lễ khởi công đã diễn ra vào tháng trước.' },
      { sentence_en: 'If we had tested the web platform under heavy user load, the payment server would not have crashed during the sale.', sentence_vi: 'Nếu chúng tôi thử nghiệm nền tảng web dưới tải người dùng cao, máy chủ thanh toán đã không bị sập trong đợt giảm giá.' },
    ],
    common_mistakes: 'Dùng "would have" trong cả hai mệnh đề (Ví dụ sai: If I would have known, I would have called -> đúng: If I HAD KNOWN...).',
    usage_notes: 'Khi thấy "had + V3/ed" trong mệnh đề If, hãy quan sát đuôi câu: Nếu có "now/today" chọn "would + V", nếu không có trạng từ hiện tại thì chọn "would have + V3/ed".',
    toeic_relevance: 0.92,
    practice_count: 280,
    is_featured: false,
    is_published: true,
  },

  // ============================================================================
  // 26. INVERSION IN CONDITIONALS (SHOULD, WERE, HAD)
  // ============================================================================
  {
    title_en: 'Inversion in Conditionals (Should, Were, Had)',
    title_vi: 'Đảo ngữ trong câu điều kiện (Bỏ IF dùng Should, Were, Had)',
    slug: 'inversion-in-conditionals',
    category: 'CONDITIONALS',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/inversion-in-conditionals.jpg',
    description_en: 'Formal conditional structures without "if", widely used in business contracts, polite correspondence, and formal policies.',
    description_vi: 'Cấu trúc câu điều kiện đảo ngữ trang trọng bỏ "If", được sử dụng cực kỳ phổ biến trong các hợp đồng thương mại, thư tín công việc và thông báo chính sách.',
    rule_vi: 'Loại 1: Should + S + V(nguyên mẫu). Loại 2: Were + S + to V / Were + S + Adj. Loại 3: Had + S + V3/ed.',
    structure_form: 'Should + S + V-inf | Were + S + (to V) | Had + S + V3/ed',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Đảo ngữ Loại 1: Should + S + V(nguyên mẫu)',
        pattern: 'Should + S + V(nguyên mẫu), S + will/can/please + V',
        explanation: 'Thay thế cho "If + S + V(s/es)". Thường dùng để đưa ra đề nghị hoặc hướng dẫn khách hàng liên hệ khi có thắc mắc.',
        examples: [
          { sentence_en: 'Should you have any inquiries regarding the invoice terms, please contact our billing department promptly.', sentence_vi: 'Nếu quý khách có bất kỳ thắc mắc nào liên quan đến các điều khoản hóa đơn, vui lòng liên hệ ngay với bộ phận thanh toán của chúng tôi.', highlight: 'Should you have' },
          { sentence_en: 'Should flight operations be disrupted by weather conditions, passenger assistance vouchers will be distributed.', sentence_vi: 'Nếu các hoạt động chuyến bay bị gián đoạn do điều kiện thời tiết, phiếu hỗ trợ hành khách sẽ được phát.', highlight: 'Should flight operations be disrupted' },
          { sentence_en: 'Should any registered participant require dietary accommodations, please notify the event organizers in advance.', sentence_vi: 'Nếu có bất kỳ người tham dự đã đăng ký nào cần điều chỉnh chế độ ăn uống, vui lòng thông báo trước cho ban tổ chức sự kiện.', highlight: 'Should any registered participant require' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Đảo ngữ Loại 2: Were + S + (to V) / Were + S + Adj',
        pattern: 'Were + S + to V(nguyên mẫu) / Were + S + Adj/Noun, S + would + V',
        explanation: 'Thay thế cho "If + S + V2/ed" hoặc "If + S + were".',
        examples: [
          { sentence_en: 'Were the board to approve the proposal, initial construction work would commence early next quarter.', sentence_vi: 'Nếu hội đồng quản trị phê duyệt đề xuất, công tác xây dựng ban đầu sẽ bắt đầu vào đầu quý tới.', highlight: 'Were the board to approve' },
          { sentence_en: 'Were corporate revenues to drop further, management would be forced to cut non-essential expenditures.', sentence_vi: 'Nếu doanh thu tập đoàn giảm sâu hơn, ban giám đốc sẽ buộc phải cắt giảm các khoản chi không thiết yếu.', highlight: 'Were corporate revenues to drop' },
          { sentence_en: 'Were I in charge of international procurement, I would renegotiate raw material unit prices.', sentence_vi: 'Nếu tôi phụ trách việc thu mua quốc tế, tôi sẽ đàm phán lại đơn giá nguyên liệu thô.', highlight: 'Were I in charge' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Đảo ngữ Loại 3: Had + S + V3/ed',
        pattern: 'Had + S + V3/ed, S + would/could have + V3/ed',
        explanation: 'Thay thế cho "If + S + had + V3/ed". Phủ định: Had + S + not + V3/ed.',
        examples: [
          { sentence_en: 'Had the software engineers detected the critical flaw sooner, the product release would not have been postponed.', sentence_vi: 'Nếu các kỹ sư phần mềm phát hiện ra lỗi nghiêm trọng sớm hơn, đợt ra mắt sản phẩm đã không bị hoãn lại.', highlight: 'Had the engineers detected' },
          { sentence_en: 'Had we not implemented stringent cost-reduction measures, our enterprise would have suffered severe losses.', sentence_vi: 'Nếu chúng ta không thực hiện các biện pháp cắt giảm chi phí nghiêm ngặt, doanh nghiệp của chúng ta đã chịu tổn thất nặng nề.', highlight: 'Had we not implemented' },
          { sentence_en: 'Had the courier delivered the legal documents before five o\'clock, the contract could have been finalized today.', sentence_vi: 'Nếu nhân viên chuyển phát giao các tài liệu pháp lý trước năm giờ, hợp đồng đã có thể được hoàn tất trong ngày hôm nay.', highlight: 'Had the courier delivered' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Should you experience any login difficulties, our technical help desk is available twenty-four hours a day.', sentence_vi: 'Nếu bạn gặp bất kỳ khó khăn đăng nhập nào, bàn trợ giúp kỹ thuật của chúng tôi luôn sẵn sàng 24 giờ một ngày.' },
      { sentence_en: 'Were consumer demand to surge unexpectedly, the factory could quickly activate secondary assembly shifts.', sentence_vi: 'Nếu nhu cầu của người tiêu dùng tăng đột biến ngoài dự kiến, nhà máy có thể nhanh chóng kích hoạt các ca lắp ráp phụ.' },
      { sentence_en: 'Had the client provided all account specifications in writing, the dispute would have been resolved immediately.', sentence_vi: 'Nếu khách hàng cung cấp toàn bộ các thông số kỹ thuật tài khoản bằng văn bản, vụ tranh chấp đã được giải quyết ngay lập tức.' },
    ],
    common_mistakes: 'Sau "Should + S" lại chia động từ thêm s/es hoặc V2 (Sai: Should he arrives -> đúng: Should he ARRIVE nguyên mẫu).',
    usage_notes: 'Bí quyết 3 giây TOEIC Part 5: Nếu thấy đầu câu có chỗ trống đứng trước chủ ngữ và động từ nguyên mẫu ("_____ you have any questions..."), 100% điền từ SHOULD.',
    toeic_relevance: 0.98,
    practice_count: 420,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 27. RELATIVE CLAUSES: DEFINING & NON-DEFINING
  // ============================================================================
  {
    title_en: 'Relative Clauses: Defining & Non-Defining',
    title_vi: 'Mệnh đề quan hệ: Xác định và Không xác định',
    slug: 'relative-clauses-defining-non-defining',
    category: 'RELATIVE_CLAUSES',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/relative-clauses-defining-non-defining.jpg',
    description_en: 'Clauses that provide essential or supplementary information about nouns using who, whom, whose, which, that, where, and when.',
    description_vi: 'Mệnh đề bổ nghĩa cho danh từ đứng trước, phân biệt giữa thông tin bắt buộc (xác định, không có dấu phẩy) và thông tin phụ bổ sung (không xác định, có dấu phẩy).',
    rule_vi: 'Who (người - chủ ngữ), Whom (người - tân ngữ), Whose (sở hữu), Which (vật), That (thay cho who/which trong mệnh đề xác định). KHÔNG dùng "that" sau dấu phẩy hoặc giới từ.',
    structure_form: 'Noun + who/whom/whose/which/that/where/when + clause',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Mệnh đề quan hệ xác định (Defining - Không có dấu phẩy)',
        pattern: 'Noun + who/which/that + V + O | Noun + who/whom/which/that + S + V',
        explanation: 'Cung cấp thông tin bắt buộc để xác định danh từ là ai/cái gì. Nếu bỏ đi thì câu không hoàn chỉnh nghĩa.',
        examples: [
          { sentence_en: 'Candidates who demonstrate outstanding communication skills will be invited for a second interview.', sentence_vi: 'Những ứng viên thể hiện kỹ năng giao tiếp xuất sắc sẽ được mời tham dự vòng phỏng vấn thứ hai.', highlight: 'who demonstrate' },
          { sentence_en: 'The executive committee approved the technological proposal that offered the highest return on investment.', sentence_vi: 'Ủy ban điều hành đã phê duyệt đề xuất công nghệ mang lại tỷ suất hoàn vốn cao nhất.', highlight: 'that offered' },
          { sentence_en: 'The software architect whose application won the regional innovation award was promoted to director.', sentence_vi: 'Kiến trúc sư phần mềm có ứng dụng đoạt giải thưởng đổi mới sáng tạo khu vực đã được thăng chức giám đốc.', highlight: 'whose application won' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Mệnh đề quan hệ không xác định (Non-defining - Có dấu phẩy)',
        pattern: 'Noun (tên riêng/đã xác định), who/which/whose + clause, + Main clause',
        explanation: 'Cung cấp thông tin bổ sung cho danh từ riêng hoặc danh từ đã xác định rõ. Tuyệt đối KHÔNG dùng "that".',
        examples: [
          { sentence_en: 'Ms. Rebecca Vance, who joined our corporate legal department last year, has been appointed senior counsel.', sentence_vi: 'Bà Rebecca Vance, người đã gia nhập bộ phận pháp lý của tập đoàn chúng ta vào năm ngoái, đã được bổ nhiệm làm cố vấn cấp cao.', highlight: ', who joined ...,' },
          { sentence_en: 'Our flagship Tokyo office, which was opened in 2018, generated forty percent of total Asian revenue.', sentence_vi: 'Văn phòng đại diện Tokyo của chúng tôi, nơi được khai trương vào năm 2018, đã tạo ra 40% tổng doanh thu châu Á.', highlight: ', which was opened ...,' },
          { sentence_en: 'The annual corporate shareholder summit, which will be held in Zurich next month, will address sustainability.', sentence_vi: 'Hội nghị thượng đỉnh cổ đông doanh nghiệp hàng năm, sự kiện sẽ được tổ chức tại Zurich vào tháng tới, sẽ bàn về tính bền vững.', highlight: ', which will be held ...,' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Mệnh đề quan hệ đi kèm Giới từ (Preposition + whom/which)',
        pattern: 'Noun + preposition + whom (người) / which (vật) + S + V',
        explanation: 'Khi đưa giới từ lên trước đại từ quan hệ, chỉ được dùng WHOM (với người) hoặc WHICH (với vật).',
        examples: [
          { sentence_en: 'The keynote speaker to whom the audience gave a standing ovation delivered an inspiring address.', sentence_vi: 'Diễn giả chính, người mà khán giả đã đứng lên vỗ tay tán thưởng, đã có một bài phát biểu đầy cảm hứng.', highlight: 'to whom the audience' },
          { sentence_en: 'The international compliance standards with which all exporters must comply are outlined in the brochure.', sentence_vi: 'Các tiêu chuẩn tuân thủ quốc tế mà mọi nhà xuất khẩu phải tuân theo được nêu khái quát trong tập tài liệu quảng cáo.', highlight: 'with which all exporters must comply' },
          { sentence_en: 'The meeting room in which the critical trade negotiations took place was equipped with soundproof walls.', sentence_vi: 'Phòng họp nơi diễn ra các cuộc đàm phán thương mại quan trọng được trang bị các bức tường cách âm.', highlight: 'in which the critical trade negotiations took place' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The technician who repaired our company network server works for a reputable telecommunications firm.', sentence_vi: 'Kỹ thuật viên sửa chữa máy chủ mạng công ty chúng tôi làm việc cho một công ty viễn thông có uy tín.' },
      { sentence_en: 'Dr. Harrison, whose groundbreaking medical research was published yesterday, will lead the clinical trial.', sentence_vi: 'Tiến sĩ Harrison, người có nghiên cứu y học đột phá được xuất bản ngày hôm qua, sẽ chủ trì thử nghiệm lâm sàng.' },
      { sentence_en: 'The project management methodology on which this team relies emphasizes iterative agile delivery.', sentence_vi: 'Phương pháp quản lý dự án mà nhóm này dựa vào chú trọng việc bàn giao lặp đi lặp lại theo mô hình linh hoạt.' },
    ],
    common_mistakes: 'Dùng "that" sau dấu phẩy (Ví dụ sai: Apple Inc, that was founded in 1976... -> đúng: Apple Inc, WHICH was founded...). Dùng "that" sau giới từ (sai: in that -> đúng: in which).',
    usage_notes: 'Bẫy đề thi TOEIC: Nếu sau danh từ là dấu phẩy hoặc giới từ -> LOẠI NGAY đáp án "THAT". Nếu sau chỗ trống là một danh từ thuộc quyền sở hữu của đối tượng trước đó -> CHỌN "WHOSE".',
    toeic_relevance: 0.97,
    practice_count: 410,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 28. REDUCED RELATIVE CLAUSES (V-ING, V3/ED, TO-V)
  // ============================================================================
  {
    title_en: 'Reduced Relative Clauses (V-ing, V3/ed, To-V)',
    title_vi: 'Rút gọn mệnh đề quan hệ (V-ing, V3/ed, To-V)',
    slug: 'reduced-relative-clauses',
    category: 'RELATIVE_CLAUSES',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/reduced-relative-clauses.jpg',
    description_en: 'Shortening relative clauses into present participles (active), past participles (passive), or infinitives to create concise, professional sentences.',
    description_vi: 'Rút gọn mệnh đề quan hệ thành dạng phân từ hiện tại (chủ động V-ing), quá khứ phân từ (bị động V3/ed) hoặc động từ nguyên mẫu (To-V) để câu văn súc tích, chuyên nghiệp.',
    rule_vi: 'Chủ động rút thành V-ing. Bị động rút thành V3/ed. Có từ chỉ số thứ tự (first, second, last, only, so sánh nhất) rút thành To-V.',
    structure_form: 'Noun + V-ing (active) | Noun + V3/ed (passive) | Noun + to-V (the first/last/only)',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Rút gọn Chủ động (Active -> V-ing)',
        pattern: 'Noun + V-ing + Object',
        explanation: 'Bỏ đại từ quan hệ và to be, chuyển động từ chính sang dạng V-ing khi mang nghĩa chủ động.',
        examples: [
          { sentence_en: 'Delegates attending the international climate symposium must collect their registration badges at the lobby.', sentence_vi: 'Các đại biểu tham dự hội nghị thượng đỉnh khí hậu quốc tế phải nhận thẻ đăng ký của họ tại sảnh.', highlight: 'Delegates attending (= who attend)' },
          { sentence_en: 'The automated monitoring software detecting security vulnerabilities operates continuously around the clock.', sentence_vi: 'Phần mềm giám sát tự động phát hiện các lỗ hổng bảo mật hoạt động liên tục 24/7.', highlight: 'software detecting (= which detects)' },
          { sentence_en: 'Any employee experiencing persistent hardware malfunctions should open an internal technical support ticket.', sentence_vi: 'Bất kỳ nhân viên nào gặp phải sự cố phần cứng kéo dài nên mở một yêu cầu hỗ trợ kỹ thuật nội bộ.', highlight: 'employee experiencing (= who experiences)' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Rút gọn Bị động (Passive -> V3/ed)',
        pattern: 'Noun + V3/ed (+ by Agent / preposition)',
        explanation: 'Bỏ đại từ quan hệ và to be, chỉ giữ lại quá khứ phân từ V3/ed khi mang nghĩa bị động.',
        examples: [
          { sentence_en: 'Financial statements audited by independent accounting specialists will be presented to the board.', sentence_vi: 'Các báo cáo tài chính được kiểm toán bởi các chuyên gia kế toán độc lập sẽ được trình lên hội đồng quản trị.', highlight: 'statements audited by (= which were audited)' },
          { sentence_en: 'Electronic merchandise purchased during our holiday promotional campaign is eligible for free thirty-day returns.', sentence_vi: 'Hàng hóa điện tử được mua trong đợt chiến dịch khuyến mãi dịp lễ đủ điều kiện được đổi trả miễn phí trong 30 ngày.', highlight: 'merchandise purchased (= which is purchased)' },
          { sentence_en: 'The newly constructed bridge connecting the corporate business park to the airport opened ahead of schedule.', sentence_vi: 'Cây cầu mới xây dựng nối khu phức hợp doanh nghiệp với sân bay đã khánh thành trước thời hạn.', highlight: 'bridge connecting / constructed' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Rút gọn với Thứ tự & So sánh nhất (The first/last/only/best -> To-V)',
        pattern: 'The first / the second / the last / the only / superlative + Noun + To-V',
        explanation: 'Khi danh từ đi liền trước có các từ như the first, the second, the last, the only, so sánh nhất thì rút gọn thành To-V.',
        examples: [
          { sentence_en: 'Dr. Evans was the first female scientist to lead the pharmaceutical clinical research division.', sentence_vi: 'Tiến sĩ Evans là nhà khoa học nữ đầu tiên dẫn dắt bộ phận nghiên cứu lâm sàng dược phẩm.', highlight: 'the first female scientist to lead' },
          { sentence_en: 'This local enterprise is the only regional supplier to receive international ISO environmental certification.', sentence_vi: 'Doanh nghiệp địa phương này là nhà cung cấp khu vực duy nhất nhận được chứng nhận môi trường ISO quốc tế.', highlight: 'the only regional supplier to receive' },
          { sentence_en: 'Our senior partner was the last executive to leave the emergency financial crisis meeting.', sentence_vi: 'Đối tác cấp cao của chúng tôi là giám đốc điều hành cuối cùng rời khỏi cuộc họp khủng hoảng tài chính khẩn cấp.', highlight: 'the last executive to leave' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The legal regulations governing cross-border intellectual property rights were revised recently.', sentence_vi: 'Các quy định pháp lý chi phối quyền sở hữu trí tuệ xuyên biên giới đã được sửa đổi gần đây.' },
      { sentence_en: 'Documents submitted after the five o\'clock deadline will not be evaluated until the following business day.', sentence_vi: 'Các tài liệu được nộp sau thời hạn năm giờ sẽ không được đánh giá cho đến ngày làm việc tiếp theo.' },
      { sentence_en: 'He was the youngest software developer ever to win the global technology hackathon championship.', sentence_vi: 'Anh là lập trình viên trẻ tuổi nhất từng giành chức vô địch cuộc thi hackathon công nghệ toàn cầu.' },
    ],
    common_mistakes: 'Nhầm lẫn giữa rút gọn chủ động (V-ing) và bị động (V3/ed) khi phía sau danh từ có tân ngữ (Nếu có tân ngữ nhận tác động -> CHỌN V-ing; nếu theo sau là giới từ by/at/in/for -> CHỌN V3/ed).',
    usage_notes: 'Bẫy kinh điển TOEIC Part 5: "The proposal _____ by Mr. Park will be reviewed." Câu đã có vị ngữ chính "will be reviewed", do đó chỗ trống là phân từ rút gọn -> CHỌN "prepared" (V3/ed), không được chọn "was prepared" hay "prepares".',
    toeic_relevance: 0.99,
    practice_count: 480,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 29. GERUNDS AND INFINITIVES (V-ING VS TO-V)
  // ============================================================================
  {
    title_en: 'Gerunds and Infinitives (V-ing vs To-V)',
    title_vi: 'Danh động từ (V-ing) và Động từ nguyên mẫu có To (To-V)',
    slug: 'gerunds-and-infinitives',
    category: 'VERB_PATTERNS',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/gerunds-and-infinitives.jpg',
    description_en: 'Rules governing which verbs are followed by gerunds (-ing) or infinitives (to + base form) in corporate communications.',
    description_vi: 'Các quy tắc xác định động từ nào bắt buộc theo sau bởi Danh động từ (V-ing) hay Động từ nguyên mẫu (To-V).',
    rule_vi: 'Sau giới từ luôn dùng V-ing. Các động từ đi với V-ing: enjoy, avoid, consider, suggest, postpone, recommend, mind. Các động từ đi với To-V: want, hope, decide, plan, promise, agree, refuse, manage, aim, afford.',
    structure_form: 'V + V-ing | V + to-V | Prep + V-ing',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Động từ bắt buộc đi với V-ing (Gerund)',
        pattern: 'S + avoid / consider / suggest / postpone / recommend / finish + V-ing',
        explanation: 'Diễn tả hành động đang hoặc đã xảy ra, hoặc một thói quen, trải nghiệm.',
        examples: [
          { sentence_en: 'The executive committee considered postponing the public product launch due to market volatility.', sentence_vi: 'Ủy ban điều hành đã cân nhắc việc hoãn ra mắt sản phẩm ra công chúng do thị trường biến động.', highlight: 'considered postponing' },
          { sentence_en: 'We strongly recommend backing up all cloud enterprise data before installing system updates.', sentence_vi: 'Chúng tôi đặc biệt khuyến nghị sao lưu tất cả dữ liệu doanh nghiệp trên đám mây trước khi cài đặt các bản cập nhật hệ thống.', highlight: 'recommend backing up' },
          { sentence_en: 'Our legal department advised avoiding signing ambiguous contractual agreements without thorough consultation.', sentence_vi: 'Bộ phận pháp lý của chúng tôi khuyên nên tránh ký các thỏa thuận hợp đồng mơ hồ mà không có sự tư vấn kỹ lưỡng.', highlight: 'avoiding signing' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Động từ bắt buộc đi với To-V (Infinitive)',
        pattern: 'S + decide / plan / refuse / agree / hope / fail / afford + to V(nguyên mẫu)',
        explanation: 'Diễn tả hành động hướng tới tương lai, dự định hoặc mục tiêu.',
        examples: [
          { sentence_en: 'The shareholders voted unanimously to expand business operations into Southeast Asian territories.', sentence_vi: 'Các cổ đông đã biểu quyết nhất trí mở rộng hoạt động kinh doanh sang các vùng lãnh thổ Đông Nam Á.', highlight: 'voted ... to expand' },
          { sentence_en: 'Our enterprise cannot afford to overlook customer feedback regarding mobile application stability.', sentence_vi: 'Doanh nghiệp của chúng tôi không thể đủ khả năng phớt lờ phản hồi của khách hàng về độ ổn định của ứng dụng di động.', highlight: 'afford to overlook' },
          { sentence_en: 'The engineering team failed to meet the initial prototype delivery milestone because of chip shortages.', sentence_vi: 'Nhóm kỹ thuật đã không đạt được mốc bàn giao mẫu thử nghiệm ban đầu vì tình trạng thiếu chip.', highlight: 'failed to meet' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Giới từ theo sau bởi V-ing (Preposition + Gerund)',
        pattern: 'Preposition (in/on/at/of/for/about/without/by) + V-ing',
        explanation: 'Mọi động từ đứng ngay sau giới từ đều phải biến thành danh động từ đuôi -ing.',
        examples: [
          { sentence_en: 'The team succeeded in reducing server latency by optimizing relational database queries.', sentence_vi: 'Nhóm đã thành công trong việc giảm độ trễ máy chủ bằng cách tối ưu hóa các truy vấn cơ sở dữ liệu quan hệ.', highlight: 'succeeded in reducing ... by optimizing' },
          { sentence_en: 'Employees are responsible for safeguarding corporate data against unauthorized network intrusion.', sentence_vi: 'Nhân viên chịu trách nhiệm bảo vệ dữ liệu doanh nghiệp chống lại sự xâm nhập mạng trái phép.', highlight: 'responsible for safeguarding' },
          { sentence_en: 'You should not sign the commercial partnership agreement without examining all termination clauses.', sentence_vi: 'Bạn không nên ký thỏa thuận hợp tác thương mại nếu chưa xem xét toàn bộ các điều khoản chấm dứt.', highlight: 'without examining' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The marketing manager looks forward to collaborating with your creative advertising agency.', sentence_vi: 'Trưởng phòng tiếp thị rất mong đợi được hợp tác với công ty quảng cáo sáng tạo của bạn.' },
      { sentence_en: 'We decided to hire an external consultant to conduct a comprehensive security assessment.', sentence_vi: 'Chúng tôi quyết định thuê một chuyên gia tư vấn bên ngoài để tiến hành đánh giá bảo mật toàn diện.' },
      { sentence_en: 'By analyzing monthly consumer spending habits, retailers can predict seasonal demand patterns.', sentence_vi: 'Bằng cách phân tích thói quen chi tiêu hàng tháng của người tiêu dùng, các nhà bán lẻ có thể dự đoán các xu hướng nhu cầu theo mùa.' },
    ],
    common_mistakes: 'Dùng To-V sau giới từ (Sai: by to optimize -> đúng: by OPTIMIZING). Quên rằng cụm "look forward to", "be used to", "object to" có "to" là giới từ nên bắt buộc đi với V-ING.',
    usage_notes: 'Cụm từ siêu kinh điển trong TOEIC: look forward to + V-ING; committed to + V-ING; dedicated to + V-ING; in addition to + V-ING.',
    toeic_relevance: 0.99,
    practice_count: 470,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // 30. VERBS FOLLOWED BY BOTH GERUND AND INFINITIVE WITH MEANING CHANGE
  // ============================================================================
  {
    title_en: 'Verbs Followed by Both Gerund and Infinitive (Meaning Change)',
    title_vi: 'Động từ đi với cả V-ing và To-V đổi nghĩa (Remember, Forget, Stop, Try, Regret)',
    slug: 'verbs-followed-by-both-gerund-infinitive',
    category: 'VERB_PATTERNS',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/verbs-followed-by-both-gerund-infinitive.jpg',
    description_en: 'Key verbs that change their fundamental meaning depending on whether they are paired with a gerund (-ing) or an infinitive (to + verb).',
    description_vi: 'Các động từ trọng điểm thay đổi hoàn toàn ý nghĩa ngữ nghĩa tùy thuộc vào việc theo sau là Danh động từ (V-ing) hay Động từ nguyên mẫu (To-V).',
    rule_vi: 'Remember/Forget/Regret + To-V (nhớ/quên/tiếc phải làm việc trong tương lai) vs + V-ing (nhớ/quên/tiếc việc đã làm trong quá khứ). Stop + To-V (dừng lại ĐỂ làm) vs + V-ing (dừng hẳn VIỆC ĐANG LÀM). Try + To-V (cố gắng) vs + V-ing (thử nghiệm).',
    structure_form: 'remember / forget / regret / stop / try + to-V vs V-ing',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Remember / Forget: To-V (Tương lai) vs V-ing (Quá khứ)',
        pattern: 'Remember/Forget + to V (nhớ/quên phải làm gì) | Remember/Forget + V-ing (nhớ/quên đã làm gì)',
        explanation: 'To-V hướng về phía trước (nhiệm vụ cần thực hiện); V-ing nhìn về quá khứ (kỷ niệm hoặc việc đã diễn ra).',
        examples: [
          { sentence_en: 'Please remember to attach the certified tax balance sheet before emailing the proposal.', sentence_vi: 'Xin hãy nhớ đính kèm bảng cân đối thuế đã được chứng thực trước khi gửi email đề xuất.', highlight: 'remember to attach' },
          { sentence_en: 'The senior account manager clearly remembers discussing the pricing structure during the initial summit.', sentence_vi: 'Người quản lý tài khoản cấp cao nhớ rất rõ việc đã thảo luận về cơ cấu giá trong hội nghị thượng đỉnh ban đầu.', highlight: 'remembers discussing' },
          { sentence_en: 'Do not forget to lock the confidential records cabinet before leaving the office for the evening.', sentence_vi: 'Đừng quên khóa tủ hồ sơ mật trước khi rời văn phòng vào buổi tối.', highlight: 'forget to lock' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Stop: To-V (Dừng lại để làm gì) vs V-ing (Dừng hẳn hành động)',
        pattern: 'Stop + to V (tạm dừng việc đang làm để làm việc khác) | Stop + V-ing (từ bỏ, dừng hẳn)',
        explanation: 'Stop to-V là dừng lại với mục đích làm gì. Stop V-ing là chấm dứt hành động đó.',
        examples: [
          { sentence_en: 'The project engineering team stopped to review the safety protocols before starting the machinery.', sentence_vi: 'Nhóm kỹ sư dự án đã dừng lại để xem lại các quy trình an toàn trước khi khởi động máy móc.', highlight: 'stopped to review' },
          { sentence_en: 'The automotive corporation stopped manufacturing the fuel-inefficient sedan model due to declining customer sales.', sentence_vi: 'Tập đoàn ô tô đã dừng hẳn việc sản xuất mẫu xe sedan tiêu tốn nhiều nhiên liệu do doanh số bán cho khách hàng sụt giảm.', highlight: 'stopped manufacturing' },
          { sentence_en: 'We must stop wasting corporate financial resources on underperforming digital marketing channels.', sentence_vi: 'Chúng ta phải dừng ngay việc lãng phí tài nguyên tài chính doanh nghiệp vào các kênh tiếp thị số hoạt động kém hiệu quả.', highlight: 'stop wasting' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Try & Regret: Cố gắng/Thử & Lấy làm tiếc/Tiếc nuối',
        pattern: 'Try to V (nỗ lực làm) vs Try V-ing (thử nghiệm) | Regret to V (lấy làm tiếc thông báo) vs Regret V-ing (tiếc vì đã làm)',
        explanation: 'Regret to inform/announce là câu mở đầu thư từ chối kinh điển trong TOEIC.',
        examples: [
          { sentence_en: 'We regret to inform you that your application for the commercial loan has been declined.', sentence_vi: 'Chúng tôi rất lấy làm tiếc phải thông báo rằng đơn xin vay vốn thương mại của bạn đã bị từ chối.', highlight: 'regret to inform' },
          { sentence_en: 'The former chief executive regretted selling corporate shares right before the unexpected market boom.', sentence_vi: 'Cựu tổng giám đốc điều hành đã vô cùng hối tiếc vì đã bán cổ phần công ty ngay trước đợt bùng nổ thị trường bất ngờ.', highlight: 'regretted selling' },
          { sentence_en: 'Our technical support department tried rebooting the mainframe server, but the database connection was still unresponsive.', sentence_vi: 'Bộ phận hỗ trợ kỹ thuật của chúng tôi đã thử khởi động lại máy chủ chính, nhưng kết nối cơ sở dữ liệu vẫn không phản hồi.', highlight: 'tried rebooting' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Please remember to submit your signed travel expense voucher to accounting by Friday afternoon.', sentence_vi: 'Vui lòng nhớ nộp phiếu chi phí đi lại có chữ ký cho phòng kế toán trước chiều thứ Sáu.' },
      { sentence_en: 'We regret to announce that the annual charity gala will be postponed until the next quarter.', sentence_vi: 'Chúng tôi rất tiếc phải thông báo rằng dạ tiệc từ thiện hàng năm sẽ bị hoãn lại cho đến quý tới.' },
      { sentence_en: 'The software startup tried to incorporate machine learning algorithms to automate invoice classification.', sentence_vi: 'Công ty khởi nghiệp phần mềm đã cố gắng tích hợp các thuật toán học máy để tự động hóa việc phân loại hóa đơn.' },
    ],
    common_mistakes: 'Dùng "regret informing" khi thông báo tin xấu (Sai: We regret informing you that... -> đúng là: We REGRET TO INFORM you that...).',
    usage_notes: 'Bẫy đề thi TOEIC: Cụm "regret to inform / regret to announce" xuất hiện cực kỳ thường xuyên trong các bức thư từ chối ứng viên (Rejection letter) ở Part 7.',
    toeic_relevance: 0.95,
    practice_count: 370,
    is_featured: false,
    is_published: true,
  },
];


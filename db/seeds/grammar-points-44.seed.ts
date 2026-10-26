/**
 * @file grammar-points-44.seed.ts
 * @description Bộ dữ liệu hạt giống 44 Chủ điểm Ngữ pháp Tiếng Anh & TOEIC trọng điểm toàn diện.
 * Mỗi chủ điểm bóc tách chi tiết từng thể: Khẳng định (+), Phủ định (-), Nghi vấn (?)
 * và mỗi thể đều có đúng 3 câu ví dụ song ngữ Anh - Việt có highlight.
 */

import { MongoClient } from 'mongodb';
import { GRAMMAR_PART2_DATA } from './grammar-data/grammar-part2';
import { GRAMMAR_PART3_DATA } from './grammar-data/grammar-part3';

export interface GrammarFormulaDetail {
  form_type: 'AFFIRMATIVE' | 'NEGATIVE' | 'INTERROGATIVE' | 'WH_QUESTION' | 'SPECIAL';
  form_label: string;
  pattern: string;
  explanation?: string;
  examples: Array<{
    sentence_en: string;
    sentence_vi: string;
    highlight?: string;
  }>;
}

export interface GrammarPointSeedItem {
  title_en: string;
  title_vi: string;
  slug: string;
  category: string;
  cefr_level: string;
  image_url: string;
  description_en: string;
  description_vi: string;
  rule_vi: string;
  structure_form: string;
  formula_details: GrammarFormulaDetail[];
  examples: Array<{
    sentence_en: string;
    sentence_vi: string;
    explanation?: string;
  }>;
  common_mistakes: string;
  usage_notes: string;
  toeic_relevance: number;
  practice_count: number;
  is_featured: boolean;
  is_published: boolean;
}

const GRAMMAR_POINTS_PART1_DATA: GrammarPointSeedItem[] = [
  // ============================================================================
  // NHÓM 1: 12 THÌ TIẾNG ANH (TENSES - 12 BÀI)
  // ============================================================================
  {
    title_en: 'Present Simple Tense',
    title_vi: 'Thì Hiện tại đơn',
    slug: 'present-simple-tense',
    category: 'TENSES',
    cefr_level: 'A1',
    image_url: '/vocabulary/grammar/present-simple-tense.jpg',
    description_en: 'Used to express habits, general truths, repeated actions, and fixed schedules.',
    description_vi: 'Dùng để diễn tả thói quen, chân lý/sự thật hiển nhiên, hành động lặp đi lặp lại hoặc lịch trình cố định.',
    rule_vi: 'Động từ thường thêm -s hoặc -es khi chủ ngữ là ngôi thứ 3 số ít (He, She, It, Danh từ số ít). Động từ to be chia thành am/is/are.',
    structure_form: 'S + V(s/es) | S + am/is/are + O/Adj',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + V(s/es) + O | S + am/is/are + O/Adj',
        explanation: 'Chủ ngữ I/You/We/They đi với V nguyên mẫu. He/She/It đi với V-s/es.',
        examples: [
          { sentence_en: 'The marketing manager reviews the sales report every Monday morning.', sentence_vi: 'Trưởng phòng tiếp thị xem lại báo cáo bán hàng vào mỗi sáng thứ Hai.', highlight: 'reviews' },
          { sentence_en: 'Our company provides free transportation for all factory employees.', sentence_vi: 'Công ty chúng tôi cung cấp phương tiện đi lại miễn phí cho tất cả nhân viên nhà máy.', highlight: 'provides' },
          { sentence_en: 'The flight to Tokyo departs at exactly 7:30 AM tomorrow.', sentence_vi: 'Chuyến bay tới Tokyo khởi hành chính xác vào lúc 7:30 sáng mai.', highlight: 'departs' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + do/does + not + V(nguyên mẫu) | S + am/is/are + not + O/Adj',
        explanation: 'Mượn trợ động từ do/does và thêm not. Động từ chính đưa về nguyên thể.',
        examples: [
          { sentence_en: 'The supervisor does not approve vacation requests submitted on short notice.', sentence_vi: 'Người giám sát không phê duyệt các yêu cầu nghỉ phép nộp gấp.', highlight: 'does not approve' },
          { sentence_en: 'They do not operate on weekends and official national holidays.', sentence_vi: 'Họ không hoạt động vào các ngày cuối tuần và ngày lễ quốc gia chính thức.', highlight: 'do not operate' },
          { sentence_en: 'The regional branch is not responsible for international delivery issues.', sentence_vi: 'Chi nhánh khu vực không chịu trách nhiệm về các sự cố giao hàng quốc tế.', highlight: 'is not' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Do/Does + S + V(nguyên mẫu)? | Am/Is/Are + S + O/Adj?',
        explanation: 'Đảo trợ động từ Do/Does hoặc To be lên trước chủ ngữ. Trả lời Yes, S + do/does hoặc No, S + don\'t/doesn\'t.',
        examples: [
          { sentence_en: 'Does the warranty cover accidental liquid damage to the screen?', sentence_vi: 'Chính sách bảo hành có chi trả cho việc màn hình bị hư hại do chất lỏng không?', highlight: 'Does ... cover' },
          { sentence_en: 'Do all new staff members complete the mandatory compliance training?', sentence_vi: 'Tất cả nhân viên mới có hoàn thành khóa đào tạo tuân thủ bắt buộc không?', highlight: 'Do ... complete' },
          { sentence_en: 'Is the keynote speaker ready to begin the presentation in room 402?', sentence_vi: 'Diễn giả chính đã sẵn sàng bắt đầu bài thuyết trình ở phòng 402 chưa?', highlight: 'Is ... ready' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The train to Chicago departs from platform 3 every two hours.', sentence_vi: 'Tàu đi Chicago rời ga từ sân ga số 3 mỗi 2 giờ một lần.' },
      { sentence_en: 'Water freezes at zero degrees Celsius under normal atmospheric pressure.', sentence_vi: 'Nước đóng băng ở 0 độ C dưới áp suất khí quyển tiêu chuẩn.' },
      { sentence_en: 'Our human resources department always verifies references before sending an offer.', sentence_vi: 'Phòng nhân sự của chúng tôi luôn xác minh người tham chiếu trước khi gửi thư mời nhận việc.' },
    ],
    common_mistakes: 'Học viên hay quên thêm s/es cho ngôi thứ ba số ít hoặc vẫn thêm s/es vào động từ sau khi đã mượn does/doesn\'t (VD sai: He doesn\'t works here -> đúng: He doesn\'t work here).',
    usage_notes: 'Dấu hiệu nhận biết: always, usually, often, frequently, rarely, every day/month, once a week. Trong TOEIC Part 5 thường xuất hiện trong mệnh đề trạng ngữ chỉ thời gian (sau when, as soon as, before, after) thay thế cho thì tương lai.',
    toeic_relevance: 0.95,
    practice_count: 320,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Present Continuous Tense',
    title_vi: 'Thì Hiện tại tiếp diễn',
    slug: 'present-continuous-tense',
    category: 'TENSES',
    cefr_level: 'A1',
    image_url: '/vocabulary/grammar/present-continuous-tense.jpg',
    description_en: 'Expresses actions happening right now, temporary situations, or near future arrangements.',
    description_vi: 'Diễn tả hành động đang diễn ra tại thời điểm nói, tình huống tạm thời hoặc kế hoạch chắc chắn trong tương lai gần.',
    rule_vi: 'Chia to be (am/is/are) theo chủ ngữ + V-ing. Chú ý các động từ chỉ tri giác/sở hữu (know, like, belong, understand) thường không chia tiếp diễn.',
    structure_form: 'S + am/is/are + V-ing',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + am/is/are + V-ing + O',
        explanation: 'I đi với am, He/She/It đi với is, We/You/They đi với are, theo sau là V-ing.',
        examples: [
          { sentence_en: 'The maintenance technicians are inspecting the central heating system right now.', sentence_vi: 'Các kỹ thuật viên bảo trì đang kiểm tra hệ thống sưởi trung tâm ngay lúc này.', highlight: 'are inspecting' },
          { sentence_en: 'She is currently preparing a detailed budget proposal for next quarter.', sentence_vi: 'Cô ấy hiện đang chuẩn bị bản đề xuất ngân sách chi tiết cho quý tới.', highlight: 'is currently preparing' },
          { sentence_en: 'We are expanding our retail network into three Southeast Asian countries this year.', sentence_vi: 'Chúng tôi đang mở rộng mạng lưới bán lẻ sang ba quốc gia Đông Nam Á trong năm nay.', highlight: 'are expanding' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + am/is/are + not + V-ing + O',
        explanation: 'Thêm not ngay sau to be (am not, isn\'t, aren\'t) rồi đến V-ing.',
        examples: [
          { sentence_en: 'The accounting team is not accepting reimbursement forms until next week.', sentence_vi: 'Đội ngũ kế toán đang không nhận các biểu mẫu hoàn trả chi phí cho đến tuần tới.', highlight: 'is not accepting' },
          { sentence_en: 'They are not working on the server upgrade during peak trading hours.', sentence_vi: 'Họ không tiến hành nâng cấp máy chủ trong giờ giao dịch cao điểm.', highlight: 'are not working' },
          { sentence_en: 'I am not attending the afternoon conference session due to an urgent client meeting.', sentence_vi: 'Tôi không tham gia phiên họp hội nghị buổi chiều vì có cuộc họp khách hàng khẩn cấp.', highlight: 'am not attending' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Am/Is/Are + S + V-ing + O?',
        explanation: 'Đưa to be lên trước chủ ngữ. Trả lời Yes, S + to be hoặc No, S + to be + not.',
        examples: [
          { sentence_en: 'Are the contractors renovating the second-floor executive boardroom today?', sentence_vi: 'Các nhà thầu có đang cải tạo phòng họp ban giám đốc ở tầng hai hôm nay không?', highlight: 'Are ... renovating' },
          { sentence_en: 'Is the chief financial officer reviewing the updated quarterly audit figures?', sentence_vi: 'Giám đốc tài chính có đang xem xét các số liệu kiểm toán quý đã cập nhật không?', highlight: 'Is ... reviewing' },
          { sentence_en: 'Are you planning to relocate to the new headquarters in Singapore next month?', sentence_vi: 'Bạn có đang lên kế hoạch chuyển sang trụ sở mới ở Singapore vào tháng sau không?', highlight: 'Are you planning' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The IT specialists are installing the latest security patch across all workstations.', sentence_vi: 'Các chuyên gia công nghệ thông tin đang cài đặt bản vá bảo mật mới nhất trên tất cả máy trạm.' },
      { sentence_en: 'Due to severe weather conditions, flights are experiencing extensive delays today.', sentence_vi: 'Do điều kiện thời tiết xấu, các chuyến bay đang gặp phải tình trạng hoãn kéo dài hôm nay.' },
      { sentence_en: 'The design team is finalizing the mockups for the new mobile banking interface.', sentence_vi: 'Đội ngũ thiết kế đang hoàn thiện các bản mẫu cho giao diện ngân hàng di động mới.' },
    ],
    common_mistakes: 'Dùng thì tiếp diễn với các Stative Verbs như: belong, seem, prefer, understand, believe (VD sai: I am understanding the problem -> đúng: I understand the problem).',
    usage_notes: 'Dấu hiệu nhận biết: now, right now, at present, currently, at the moment. Rất hay xuất hiện trong TOEIC Listening Part 1 mô tả hành động nhân vật trong ảnh.',
    toeic_relevance: 0.95,
    practice_count: 290,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Present Perfect Tense',
    title_vi: 'Thì Hiện tại hoàn thành',
    slug: 'present-perfect-tense',
    category: 'TENSES',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/present-perfect-tense.jpg',
    description_en: 'Connects past actions with the present; expresses experiences, recent events, and unfinished situations.',
    description_vi: 'Diễn tả hành động xảy ra trong quá khứ nhưng để lại kết quả ở hiện tại, trải nghiệm cuộc sống, hoặc hành động bắt đầu trong quá khứ kéo dài đến hiện tại.',
    rule_vi: 'Chủ ngữ + have/has + V3/ed. Have đi với I/You/We/They; Has đi với He/She/It/Danh từ số ít.',
    structure_form: 'S + have/has + V3/ed',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + have/has + V3/ed + O',
        explanation: 'Dùng have (I/We/You/They) hoặc has (He/She/It) đi cùng Quá khứ phân từ (Past Participle - V3/ed).',
        examples: [
          { sentence_en: 'Our legal department has drafted the final employment contract for the new director.', sentence_vi: 'Phòng pháp chế của chúng tôi đã soạn thảo xong hợp đồng lao động cuối cùng cho giám đốc mới.', highlight: 'has drafted' },
          { sentence_en: 'They have successfully launched four innovative software products this year.', sentence_vi: 'Họ đã ra mắt thành công bốn sản phẩm phần mềm đổi mới trong năm nay.', highlight: 'have successfully launched' },
          { sentence_en: 'Mr. Davis has worked as a senior financial consultant for more than fifteen years.', sentence_vi: 'Ông Davis đã làm việc với vai trò cố vấn tài chính cấp cao trong hơn 15 năm.', highlight: 'has worked' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + have/has + not + V3/ed + O',
        explanation: 'Thêm not sau have/has (haven\'t / hasn\'t), theo sau là V3/ed. Thường đi kèm với yet ở cuối câu.',
        examples: [
          { sentence_en: 'The warehouse team has not received the international shipment from Germany yet.', sentence_vi: 'Đội kho bãi vẫn chưa nhận được lô hàng quốc tế gửi từ Đức.', highlight: 'has not received' },
          { sentence_en: 'We have not finalized the venue arrangements for the annual shareholder banquet.', sentence_vi: 'Chúng tôi vẫn chưa chốt địa điểm tổ chức buổi tiệc cổ đông thường niên.', highlight: 'have not finalized' },
          { sentence_en: 'The client has not responded to our revised price quotation despite two follow-up emails.', sentence_vi: 'Khách hàng vẫn chưa phản hồi báo giá đã sửa đổi mặc dù đã có hai email nhắc nhở.', highlight: 'has not responded' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Have/Has + S + V3/ed + O?',
        explanation: 'Đảo Have/Has lên trước chủ ngữ. Thường dùng ever trong câu hỏi trải nghiệm.',
        examples: [
          { sentence_en: 'Have you ever conducted a comprehensive market feasibility study before?', sentence_vi: 'Bạn đã từng tiến hành một nghiên cứu khả thi thị trường toàn diện trước đây chưa?', highlight: 'Have you ever conducted' },
          { sentence_en: 'Has the executive board approved the capital expenditure budget for this quarter?', sentence_vi: 'Hội đồng quản trị đã thông qua ngân sách chi tiêu vốn cho quý này chưa?', highlight: 'Has the executive board approved' },
          { sentence_en: 'Have all the invited guests confirmed their attendance at the product showcase?', sentence_vi: 'Tất cả khách mời đã xác nhận việc tham dự buổi giới thiệu sản phẩm chưa?', highlight: 'Have ... confirmed' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'LingoSphere has expanded its interactive language curriculum to over twenty countries.', sentence_vi: 'LingoSphere đã mở rộng giáo trình ngôn ngữ tương tác tới hơn 20 quốc gia.' },
      { sentence_en: 'Dr. Watson has published several influential research papers on artificial intelligence.', sentence_vi: 'Tiến sĩ Watson đã xuất bản một số bài báo nghiên cứu có sức ảnh hưởng về trí tuệ nhân tạo.' },
      { sentence_en: 'The customer service department has resolved ninety-eight percent of support tickets today.', sentence_vi: 'Bộ phận chăm sóc khách hàng đã xử lý xong 98% phiếu hỗ trợ trong ngày hôm nay.' },
    ],
    common_mistakes: 'Nhầm lẫn giữa thì Hiện tại hoàn thành và Quá khứ đơn: Nếu câu có mốc thời gian xác định trong quá khứ (yesterday, in 2020, 2 weeks ago) bắt buộc phải dùng Quá khứ đơn, không dùng Hiện tại hoàn thành.',
    usage_notes: 'Dấu hiệu nhận biết: already, yet, just, recently, lately, since + mốc thời gian, for + khoảng thời gian, so far, up to now. Trong TOEIC, cụm "over/in/during the past/last + thời gian" luôn chia thì Hiện tại hoàn thành.',
    toeic_relevance: 0.98,
    practice_count: 350,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Present Perfect Continuous',
    title_vi: 'Thì Hiện tại hoàn thành tiếp diễn',
    slug: 'present-perfect-continuous',
    category: 'TENSES',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/present-perfect-continuous.jpg',
    description_en: 'Emphasizes the duration or continuity of an activity that began in the past and is still ongoing or just finished.',
    description_vi: 'Nhấn mạnh tính liên tục và độ dài thời gian của hành động bắt đầu trong quá khứ, tiếp diễn liên tục đến hiện tại và có thể kéo dài sang tương lai.',
    rule_vi: 'S + have/has + been + V-ing. Khác với HTHT nhấn mạnh kết quả, HTHTTD nhấn mạnh quá trình liên tục.',
    structure_form: 'S + have/has + been + V-ing',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + have/has + been + V-ing + O',
        explanation: 'have been / has been + V-ing đi kèm for/since hoặc all day/all morning.',
        examples: [
          { sentence_en: 'The software engineers have been developing this mobile platform for over six months.', sentence_vi: 'Các kỹ sư phần mềm đã và đang phát triển nền tảng di động này liên tục hơn 6 tháng nay.', highlight: 'have been developing' },
          { sentence_en: 'She has been working tirelessly on the financial restructuring audit all morning.', sentence_vi: 'Cô ấy đã làm việc không mệt mỏi với cuộc kiểm toán tái cơ cấu tài chính suốt cả buổi sáng.', highlight: 'has been working' },
          { sentence_en: 'They have been negotiating the terms of the merger agreement since early January.', sentence_vi: 'Họ đã và đang đàm phán các điều khoản của thỏa thuận sáp nhập kể từ đầu tháng Giêng.', highlight: 'have been negotiating' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + have/has + not + been + V-ing + O',
        explanation: 'Thêm not giữa have/has và been (haven\'t been / hasn\'t been).',
        examples: [
          { sentence_en: 'The network server has not been functioning properly since the power surge yesterday.', sentence_vi: 'Máy chủ mạng đã không hoạt động bình thường kể từ đợt sụt áp hôm qua.', highlight: 'has not been functioning' },
          { sentence_en: 'We have not been receiving customer feedback through the online portal lately.', sentence_vi: 'Dạo gần đây chúng tôi không nhận được phản hồi của khách hàng qua cổng thông tin trực tuyến.', highlight: 'have not been receiving' },
          { sentence_en: 'The marketing team has not been spending their monthly budget as originally projected.', sentence_vi: 'Đội ngũ tiếp thị đã không chi tiêu ngân sách hàng tháng như dự tính ban đầu.', highlight: 'has not been spending' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Have/Has + S + been + V-ing + O?',
        explanation: 'Đảo Have/Has lên đầu câu trước chủ ngữ, giữ nguyên been + V-ing.',
        examples: [
          { sentence_en: 'How long have you been studying English with our interactive language application?', sentence_vi: 'Bạn đã học tiếng Anh với ứng dụng ngôn ngữ tương tác của chúng tôi được bao lâu rồi?', highlight: 'have you been studying' },
          { sentence_en: 'Has the research committee been testing the new pharmaceutical compound recently?', sentence_vi: 'Ủy ban nghiên cứu có tiến hành thử nghiệm hợp chất dược phẩm mới này gần đây không?', highlight: 'Has ... been testing' },
          { sentence_en: 'Have the sales representatives been meeting their monthly acquisition quotas?', sentence_vi: 'Các đại diện bán hàng có đạt chỉ tiêu phát triển khách hàng hàng tháng không?', highlight: 'Have ... been meeting' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'He is exhausted because he has been driving across the state for twelve consecutive hours.', sentence_vi: 'Anh ấy kiệt sức vì đã lái xe liên tục 12 tiếng qua khắp tiểu bang.' },
      { sentence_en: 'Our customer support hotline has been ringing non-stop since the product recall announcement.', sentence_vi: 'Đường dây nóng chăm sóc khách hàng của chúng tôi đã đổ chuông liên tục kể từ khi có thông báo thu hồi sản phẩm.' },
      { sentence_en: 'Scientists have been warning about rising global temperatures for several decades.', sentence_vi: 'Các nhà khoa học đã liên tục cảnh báo về nhiệt độ toàn cầu tăng lên trong nhiều thập kỷ qua.' },
    ],
    common_mistakes: 'Không dùng thì này với các động từ chỉ nhận thức, cảm xúc hoặc trạng thái tĩnh (know, believe, understand). Dùng "I have known him for years", không dùng "I have been knowing him".',
    usage_notes: 'Dấu hiệu nhận biết: How long...?, all day, all morning, for the past few hours, since 8 AM. Rất hay xuất hiện trong bài đọc TOEIC Part 7 khi nói về thời gian diễn ra của một dự án hoặc quá trình nghiên cứu.',
    toeic_relevance: 0.88,
    practice_count: 210,
    is_featured: false,
    is_published: true,
  },
  {
    title_en: 'Past Simple Tense',
    title_vi: 'Thì Quá khứ đơn',
    slug: 'past-simple-tense',
    category: 'TENSES',
    cefr_level: 'A1',
    image_url: '/vocabulary/grammar/past-simple-tense.jpg',
    description_en: 'Describes finished actions, events, or states in the past with a specific point in time.',
    description_vi: 'Dùng để diễn tả hành động đã xảy ra và kết thúc hoàn toàn trong quá khứ tại một thời điểm xác định.',
    rule_vi: 'Động từ thường có quy tắc thêm -ed (V-ed), động từ bất quy tắc tra cột 2 (V2). Động từ to be chia thành was (số ít) hoặc were (số nhiều).',
    structure_form: 'S + V2/ed | S + was/were + O/Adj',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + V2/ed + O | S + was/were + O/Adj',
        explanation: 'Động từ thường thêm ed hoặc chia V2. I/He/She/It đi với was; We/You/They đi với were.',
        examples: [
          { sentence_en: 'The shareholders approved the multi-million dollar acquisition at yesterday\'s meeting.', sentence_vi: 'Các cổ đông đã thông qua thương vụ mua lại trị giá nhiều triệu đô la trong cuộc họp hôm qua.', highlight: 'approved' },
          { sentence_en: 'Ms. Jenkins submitted her resignation letter to the executive director last Friday.', sentence_vi: 'Cô Jenkins đã nộp đơn từ chức lên giám đốc điều hành vào thứ Sáu tuần trước.', highlight: 'submitted' },
          { sentence_en: 'The technical support team was extremely helpful in resolving the software glitch.', sentence_vi: 'Đội ngũ hỗ trợ kỹ thuật đã cực kỳ nhiệt tình trong việc khắc phục sự cố phần mềm.', highlight: 'was' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + did + not + V(nguyên mẫu) | S + was/were + not + O/Adj',
        explanation: 'Mượn trợ động từ did và thêm not (didn\'t), động từ chính trở về dạng nguyên mẫu.',
        examples: [
          { sentence_en: 'The logistics supplier did not deliver the raw materials on schedule last week.', sentence_vi: 'Nhà cung cấp vận tải đã không giao nguyên vật liệu đúng tiến độ vào tuần trước.', highlight: 'did not deliver' },
          { sentence_en: 'The original contract did not include clauses regarding international shipping insurance.', sentence_vi: 'Hợp đồng gốc đã không bao gồm các điều khoản liên quan đến bảo hiểm vận chuyển quốc tế.', highlight: 'did not include' },
          { sentence_en: 'The applicants were not qualified for the advanced database administration position.', sentence_vi: 'Các ứng viên đã không đủ tiêu chuẩn cho vị trí quản trị cơ sở dữ liệu nâng cao.', highlight: 'were not' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Did + S + V(nguyên mẫu)? | Was/Were + S + O/Adj?',
        explanation: 'Đảo Did hoặc Was/Were lên trước chủ ngữ. Động từ chính giữ nguyên mẫu.',
        examples: [
          { sentence_en: 'Did the auditor detect any discrepancies in the annual corporate expense accounts?', sentence_vi: 'Kiểm toán viên có phát hiện ra bất kỳ điểm sai lệch nào trong các tài khoản chi tiêu doanh nghiệp không?', highlight: 'Did ... detect' },
          { sentence_en: 'Did you receive the courier package containing the confidential patent documents?', sentence_vi: 'Bạn đã nhận được bưu kiện chuyển phát nhanh chứa các tài liệu bằng sáng chế bảo mật chưa?', highlight: 'Did you receive' },
          { sentence_en: 'Were all attendees satisfied with the workshop facilities provided at the hotel?', sentence_vi: 'Tất cả người tham dự có hài lòng với cơ sở vật chất hội thảo được cung cấp tại khách sạn không?', highlight: 'Were ... satisfied' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The airline established a direct non-stop flight between Hanoi and San Francisco in 2021.', sentence_vi: 'Hãng hàng không đã thiết lập đường bay thẳng trực tiếp giữa Hà Nội và San Francisco vào năm 2021.' },
      { sentence_en: 'Our enterprise generated record revenues during the final quarter of the fiscal year.', sentence_vi: 'Doanh nghiệp của chúng tôi đã tạo ra mức doanh thu kỷ lục trong quý cuối của năm tài chính.' },
      { sentence_en: 'The keynote speaker delivered an inspiring speech on renewable energy solutions.', sentence_vi: 'Diễn giả chính đã có một bài phát biểu đầy cảm hứng về các giải pháp năng lượng tái tạo.' },
    ],
    common_mistakes: 'Sau trợ động từ did/didn\'t, học viên hay quên đưa động từ về dạng nguyên mẫu mà vẫn để ở quá khứ (VD sai: Did you called him? -> đúng: Did you call him?).',
    usage_notes: 'Dấu hiệu nhận biết: yesterday, ago (two days ago), last (last night/week/month/year), in + năm trong quá khứ (in 1999). Xuất hiện với tần suất cực cao trong TOEIC Part 5 & Part 6.',
    toeic_relevance: 0.98,
    practice_count: 360,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Past Continuous Tense',
    title_vi: 'Thì Quá khứ tiếp diễn',
    slug: 'past-continuous-tense',
    category: 'TENSES',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/past-continuous-tense.jpg',
    description_en: 'Describes actions that were in progress at a specific moment in the past, or an action interrupted by another.',
    description_vi: 'Diễn tả hành động đang diễn ra tại một thời điểm xác định trong quá khứ, hoặc một hành động đang xảy ra thì có hành động khác xen vào.',
    rule_vi: 'S + was/were + V-ing. Kết hợp với When (hành động ngắn chen ngang chia QKĐ) và While (hành động dài đang xảy ra chia QKTD).',
    structure_form: 'S + was/were + V-ing',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + was/were + V-ing + O',
        explanation: 'was (I/He/She/It) hoặc were (You/We/They) + V-ing.',
        examples: [
          { sentence_en: 'The lead architect was presenting the blueprint when the power outage occurred.', sentence_vi: 'Kiến trúc sư trưởng đang thuyết trình bản vẽ thiết kế thì sự cố mất điện xảy ra.', highlight: 'was presenting' },
          { sentence_en: 'At 10:30 AM yesterday, the audit committee was reviewing confidential balance sheets.', sentence_vi: 'Lúc 10:30 sáng hôm qua, ban kiểm toán đang xem xét các bảng cân đối kế toán bảo mật.', highlight: 'was reviewing' },
          { sentence_en: 'While we were negotiating the contract in Geneva, our partners were drafting the addendum.', sentence_vi: 'Trong khi chúng tôi đang đàm phán hợp đồng ở Geneva, các đối tác đang soạn thảo phụ lục.', highlight: 'were negotiating' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + was/were + not + V-ing + O',
        explanation: 'Thêm not sau was/were (wasn\'t / weren\'t).',
        examples: [
          { sentence_en: 'The security guard was not monitoring the video surveillance feed when the breach happened.', sentence_vi: 'Nhân viên an ninh đã không theo dõi luồng camera giám sát khi vụ đột nhập xảy ra.', highlight: 'was not monitoring' },
          { sentence_en: 'Employees were not following the standardized safety guidelines during the emergency drill.', sentence_vi: 'Nhân viên đã không tuân thủ các quy định an toàn tiêu chuẩn trong buổi diễn tập khẩn cấp.', highlight: 'were not following' },
          { sentence_en: 'The machinery was not operating at full capacity during the preliminary test phase.', sentence_vi: 'Máy móc đã không vận hành hết công suất trong giai đoạn thử nghiệm sơ bộ.', highlight: 'was not operating' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Was/Were + S + V-ing + O?',
        explanation: 'Đảo Was/Were lên đầu câu trước chủ ngữ.',
        examples: [
          { sentence_en: 'What were you discussing with the regional director when I walked into the office?', sentence_vi: 'Bạn đang thảo luận điều gì với giám đốc khu vực khi tôi bước vào văn phòng?', highlight: 'were you discussing' },
          { sentence_en: 'Was the marketing team testing the promotional campaign at 9 PM last night?', sentence_vi: 'Đội ngũ tiếp thị có đang chạy thử nghiệm chiến dịch quảng bá vào 9 giờ tối qua không?', highlight: 'Was ... testing' },
          { sentence_en: 'Were the technicians installing the fiber-optic cabling throughout the entire afternoon?', sentence_vi: 'Các kỹ thuật viên có lắp đặt cáp quang trong suốt cả buổi chiều không?', highlight: 'Were ... installing' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'While Mr. Tanaka was traveling abroad, his deputy handled all official communications.', sentence_vi: 'Trong khi ông Tanaka đang đi công tác nước ngoài, cấp phó của ông đã xử lý mọi liên lạc chính thức.' },
      { sentence_en: 'The data analyst was compiling the quarterly performance metrics at midnight.', sentence_vi: 'Chuyên viên phân tích dữ liệu đang tổng hợp các chỉ số hiệu suất hàng quý vào lúc nửa đêm.' },
      { sentence_en: 'Pedestrians were waiting patiently at the crosswalk when the siren sounded.', sentence_vi: 'Người đi bộ đang kiên nhẫn chờ ở lối sang đường thì tiếng còi xe cấp cứu vang lên.' },
    ],
    common_mistakes: 'Dùng nhầm thì Quá khứ đơn thay cho Quá khứ tiếp diễn khi có thời điểm chính xác trong quá khứ (VD: At 8 PM yesterday I was studying, không dùng I studied).',
    usage_notes: 'Dấu hiệu nhận biết: at + giờ cụ thể + thời gian quá khứ (at 7 PM yesterday), at that time, while, when. Thường xuất hiện trong câu ghép với liên từ While/When trong TOEIC Part 5 & Part 6.',
    toeic_relevance: 0.9,
    practice_count: 240,
    is_featured: false,
    is_published: true,
  },
  {
    title_en: 'Past Perfect Tense',
    title_vi: 'Thì Quá khứ hoàn thành',
    slug: 'past-perfect-tense',
    category: 'TENSES',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/past-perfect-tense.jpg',
    description_en: 'Describes an action completed before another action or a specific point in time in the past.',
    description_vi: 'Diễn tả một hành động đã xảy ra và hoàn tất trước một hành động khác hoặc trước một mốc thời gian trong quá khứ.',
    rule_vi: 'S + had + V3/ed. Dùng để xác định thứ tự trước - sau trong quá khứ: Hành động xảy ra trước chia QKHT (had + V3), hành động xảy ra sau chia QKĐ (V2/ed).',
    structure_form: 'S + had + V3/ed',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + had + V3/ed + O',
        explanation: 'had + V3/ed áp dụng cho mọi ngôi chủ ngữ.',
        examples: [
          { sentence_en: 'The flight had already departed by the time the foreign delegation arrived at the boarding gate.', sentence_vi: 'Chuyến bay đã cất cánh trước khi phái đoàn nước ngoài kịp đến cửa lên máy bay.', highlight: 'had already departed' },
          { sentence_en: 'She had completed the detailed market feasibility analysis before the investment board convened.', sentence_vi: 'Cô ấy đã hoàn thành bài phân tích khả thi thị trường chi tiết trước khi hội đồng đầu tư nhóm họp.', highlight: 'had completed' },
          { sentence_en: 'By the end of last year, the company had established ten new international branches.', sentence_vi: 'Tính đến cuối năm ngoái, công ty đã thành lập được 10 chi nhánh quốc tế mới.', highlight: 'had established' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + had + not + V3/ed + O',
        explanation: 'Thêm not sau had (had not / hadn\'t).',
        examples: [
          { sentence_en: 'The client had not signed the nondisclosure agreement before the technical demo began.', sentence_vi: 'Khách hàng đã chưa ký thỏa thuận bảo mật trước khi buổi demo kỹ thuật bắt đầu.', highlight: 'had not signed' },
          { sentence_en: 'We had not anticipated such a drastic currency fluctuation prior to entering the foreign market.', sentence_vi: 'Chúng tôi đã không lường trước sự biến động tiền tệ mạnh như vậy trước khi bước vào thị trường nước ngoài.', highlight: 'had not anticipated' },
          { sentence_en: 'The software had not undergone rigorous load testing before its nationwide public release.', sentence_vi: 'Phần mềm đã chưa trải qua bài kiểm tra tải nghiêm ngặt trước khi phát hành rộng rãi trên toàn quốc.', highlight: 'had not undergone' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Had + S + V3/ed + O?',
        explanation: 'Đảo Had lên trước chủ ngữ.',
        examples: [
          { sentence_en: 'Had the building management inspected the fire suppression valves before issuing the permit?', sentence_vi: 'Ban quản lý tòa nhà đã kiểm tra các van dập lửa trước khi cấp giấy phép chưa?', highlight: 'Had ... inspected' },
          { sentence_en: 'Had you ever collaborated with that software development vendor before this project?', sentence_vi: 'Bạn đã từng hợp tác với nhà cung cấp phát triển phần mềm đó trước dự án này bao giờ chưa?', highlight: 'Had you ever collaborated' },
          { sentence_en: 'Had all attendees registered online prior to entering the executive seminar hall?', sentence_vi: 'Tất cả người tham dự đã đăng ký trực tuyến trước khi bước vào hội trường hội thảo chuyên đề chưa?', highlight: 'Had all attendees registered' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The committee discovered that the treasurer had altered financial records over several months.', sentence_vi: 'Ủy ban phát hiện ra rằng thủ quỹ đã chỉnh sửa các hồ sơ tài chính trong nhiều tháng trước đó.' },
      { sentence_en: 'By the time the emergency technicians arrived, the facility staff had resolved the power glitch.', sentence_vi: 'Trước khi các kỹ thuật viên khẩn cấp đến nơi, nhân viên cơ sở đã xử lý xong sự cố điện.' },
      { sentence_en: 'She had worked as an editor for seven years before joining the corporate communications firm.', sentence_vi: 'Cô ấy đã làm việc với tư cách biên tập viên 7 năm trước khi gia nhập công ty truyền thông doanh nghiệp.' },
    ],
    common_mistakes: 'Dùng Quá khứ hoàn thành khi chỉ có 1 hành động duy nhất trong quá khứ mà không có mốc so sánh (VD sai: Yesterday I had bought a car -> đúng: Yesterday I bought a car).',
    usage_notes: 'Dấu hiệu nhận biết: By the time + mốc QK, Before + QKĐ, After + QKHT, by + mốc thời gian quá khứ (by 2020, by last month). Cấu trúc kinh điển trong bài thi TOEIC: "By the time S + V(quá khứ đơn), S + had + V3/ed".',
    toeic_relevance: 0.95,
    practice_count: 280,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Past Perfect Continuous',
    title_vi: 'Thì Quá khứ hoàn thành tiếp diễn',
    slug: 'past-perfect-continuous',
    category: 'TENSES',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/past-perfect-continuous.jpg',
    description_en: 'Emphasizes the duration of an action that was in progress before another past action or event occurred.',
    description_vi: 'Nhấn mạnh khoảng thời gian kéo dài liên tục của một hành động đang diễn ra trước khi một hành động khác xảy ra trong quá khứ.',
    rule_vi: 'S + had + been + V-ing. Khác với QKHT chỉ chú trọng việc hoàn thành, QKHTTD nhấn mạnh tính liên tục của hành động cho đến khi có sự kiện khác ngắt quãng.',
    structure_form: 'S + had + been + V-ing',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + had + been + V-ing + O',
        explanation: 'had been + V-ing đi kèm for/since và một mốc quá khứ.',
        examples: [
          { sentence_en: 'The research scientists had been testing the pharmaceutical compound for years before it received approval.', sentence_vi: 'Các nhà khoa học nghiên cứu đã thử nghiệm hợp chất dược phẩm trong nhiều năm trước khi nó được cấp phép.', highlight: 'had been testing' },
          { sentence_en: 'He had been serving as interim general director for ten months when the board announced a permanent hire.', sentence_vi: 'Ông ấy đã giữ chức tổng giám đốc lâm thời liên tục 10 tháng khi hội đồng công bố tuyển dụng chính thức.', highlight: 'had been serving' },
          { sentence_en: 'The engines had been making strange rattling noises before the aircraft made an unscheduled landing.', sentence_vi: 'Các động cơ đã phát ra những tiếng kêu lạch cạch kỳ lạ trước khi máy bay hạ cánh ngoài lịch trình.', highlight: 'had been making' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + had + not + been + V-ing + O',
        explanation: 'Thêm not giữa had và been (had not been / hadn\'t been).',
        examples: [
          { sentence_en: 'The company had not been generating substantial profit before the launch of their digital service line.', sentence_vi: 'Công ty đã không tạo ra lợi nhuận đáng kể nào trước khi ra mắt dòng dịch vụ số.', highlight: 'had not been generating' },
          { sentence_en: 'Employees had not been receiving regular safety training prior to the occupational accident.', sentence_vi: 'Người lao động đã không được nhận các khóa đào tạo an toàn định kỳ trước khi xảy ra tai nạn lao động.', highlight: 'had not been receiving' },
          { sentence_en: 'She had not been feeling well for several days before she finally consulted a physician.', sentence_vi: 'Cô ấy đã cảm thấy không khỏe trong nhiều ngày trước khi cuối cùng quyết định đi khám bác sĩ.', highlight: 'had not been feeling' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Had + S + been + V-ing + O?',
        explanation: 'Đảo Had lên trước chủ ngữ.',
        examples: [
          { sentence_en: 'How long had they been negotiating the joint venture deal before talks collapsed completely?', sentence_vi: 'Họ đã đàm phán thỏa thuận liên doanh được bao lâu trước khi các cuộc đàm phán sụp đổ hoàn toàn?', highlight: 'had they been negotiating' },
          { sentence_en: 'Had the software development team been working overtime before the final product release?', sentence_vi: 'Đội ngũ phát triển phần mềm có làm thêm giờ liên tục trước đợt phát hành sản phẩm cuối cùng không?', highlight: 'Had ... been working' },
          { sentence_en: 'Had the passenger been waiting at the incorrect terminal before the gate closed?', sentence_vi: 'Hành khách có đợi ở nhầm nhà ga trong suốt thời gian trước khi cổng đóng không?', highlight: 'Had the passenger been waiting' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The ground was muddy because it had been raining heavily throughout the previous night.', sentence_vi: 'Mặt đất lầy lội vì trời đã mưa rất to trong suốt đêm trước đó.' },
      { sentence_en: 'They had been collaborating on architectural projects long before founding their own firm.', sentence_vi: 'Họ đã cùng nhau cộng tác trong các dự án kiến trúc từ rất lâu trước khi tự thành lập công ty riêng.' },
      { sentence_en: 'The printer had been malfunctioning intermittently for weeks before it broke down completely.', sentence_vi: 'Máy in đã chập chờn ngắt quãng trong nhiều tuần trước khi hỏng hẳn.' },
    ],
    common_mistakes: 'Dùng cho các động từ chỉ nhận thức, trạng thái hoặc sở hữu (know, have, believe). Phải dùng "He had owned the property for decades", không dùng "had been owning".',
    usage_notes: 'Dấu hiệu nhận biết: for + khoảng thời gian + before + QKĐ, until then. Ít gặp hơn QKHT trong Part 5 nhưng thường xuất hiện trong các đoạn văn kể chuyện hoặc giải thích nguyên nhân trong Part 7.',
    toeic_relevance: 0.82,
    practice_count: 160,
    is_featured: false,
    is_published: true,
  },
  {
    title_en: 'Future Simple & Be Going To',
    title_vi: 'Tương lai đơn & Tương lai gần',
    slug: 'future-simple-and-be-going-to',
    category: 'TENSES',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/future-simple-and-be-going-to.jpg',
    description_en: 'Expresses predictions, instant decisions, offers, promises (Will) vs planned intentions and evidence-based forecasts (Be going to).',
    description_vi: 'Dùng để diễn tả quyết định tức thì, lời hứa, đề nghị (Will) so với dự định đã lên kế hoạch từ trước hoặc dự đoán có bằng chứng hiện tại (Be going to).',
    rule_vi: 'Will + V(nguyên mẫu). Be going to (am/is/are + going to + V-inf). Will thể hiện quyết định ngay lúc nói; Be going to thể hiện kế hoạch đã dự tính.',
    structure_form: 'S + will + V-inf | S + am/is/are + going to + V-inf',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + will + V-inf | S + am/is/are + going to + V-inf',
        explanation: 'Will đi với mọi ngôi. Be going to chia to be (am/is/are) theo chủ ngữ.',
        examples: [
          { sentence_en: 'The company will reimburse all approved travel expenses within two business days.', sentence_vi: 'Công ty sẽ thanh hoàn tất cả các chi phí đi lại đã được phê duyệt trong vòng hai ngày làm việc.', highlight: 'will reimburse' },
          { sentence_en: 'We are going to open a flagship store in downtown Tokyo next month.', sentence_vi: 'Chúng tôi dự định sẽ mở một cửa hàng biểu tượng ở trung tâm Tokyo vào tháng tới.', highlight: 'are going to open' },
          { sentence_en: 'I will assist you with the digital invoice setup right after this call.', sentence_vi: 'Tôi sẽ hỗ trợ bạn thiết lập hóa đơn điện tử ngay sau cuộc gọi này.', highlight: 'will assist' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + will not (won\'t) + V-inf | S + am/is/are + not + going to + V-inf',
        explanation: 'will not viết tắt là won\'t. Be not going to.',
        examples: [
          { sentence_en: 'The board of directors will not approve any budgetary increases without justification.', sentence_vi: 'Hội đồng quản trị sẽ không phê duyệt bất kỳ khoản tăng ngân sách nào nếu không có lý do xác đáng.', highlight: 'will not approve' },
          { sentence_en: 'We are not going to renew our lease contract at the current corporate facility.', sentence_vi: 'Chúng tôi không có kế hoạch gia hạn hợp đồng thuê cơ sở doanh nghiệp hiện tại.', highlight: 'are not going to renew' },
          { sentence_en: 'The courier service will not deliver parcels on designated national public holidays.', sentence_vi: 'Dịch vụ chuyển phát nhanh sẽ không giao bưu kiện vào các ngày nghỉ lễ quốc gia theo quy định.', highlight: 'will not deliver' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Will + S + V-inf? | Am/Is/Are + S + going to + V-inf?',
        explanation: 'Đảo Will hoặc Am/Is/Are lên trước chủ ngữ.',
        examples: [
          { sentence_en: 'Will the keynote speaker provide digital copies of her presentation slides?', sentence_vi: 'Diễn giả chính sẽ cung cấp bản mềm các trang trình chiếu bài nói của mình chứ?', highlight: 'Will the keynote speaker provide' },
          { sentence_en: 'Are you going to attend the upcoming trade expo in Frankfurt next weekend?', sentence_vi: 'Bạn có dự định tham dự hội chợ triển lãm thương mại sắp tới tại Frankfurt vào cuối tuần tới không?', highlight: 'Are you going to attend' },
          { sentence_en: 'When will the human resources department publish the revised promotion criteria?', sentence_vi: 'Khi nào phòng nhân sự sẽ công bố các tiêu chí thăng chức đã sửa đổi?', highlight: 'will ... publish' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'According to weather forecasts, heavy rainfall is going to affect regional logistics tomorrow.', sentence_vi: 'Theo dự báo thời tiết, mưa lớn chắc chắn sẽ ảnh hưởng đến hoạt động hậu cần khu vực vào ngày mai.' },
      { sentence_en: 'I promise our technical crew will rectify the server latency issue by noon.', sentence_vi: 'Tôi xin hứa đội ngũ kỹ thuật của chúng tôi sẽ khắc phục sự cố độ trễ máy chủ trước buổi trưa.' },
      { sentence_en: 'The airline is going to replace its aging regional turboprop fleet with eco-friendly jets.', sentence_vi: 'Hãng hàng không dự định thay thế đội bay phản lực cánh quạt khu vực cũ bằng máy bay phản lực thân thiện với môi trường.' },
    ],
    common_mistakes: 'Dùng will trong các mệnh đề trạng ngữ chỉ thời gian bắt đầu bằng when, while, before, after, as soon as, until (VD sai: When he will arrive, we will start -> đúng: When he arrives, we will start).',
    usage_notes: 'Dấu hiệu nhận biết: tomorrow, next week/month, soon, in the future, upcoming. Trong đề thi TOEIC, câu điều kiện loại 1 (If + Hiện tại đơn, S + will + V-inf) là dạng bài cực kỳ phổ biến.',
    toeic_relevance: 0.95,
    practice_count: 310,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Future Continuous Tense',
    title_vi: 'Thì Tương lai tiếp diễn',
    slug: 'future-continuous-tense',
    category: 'TENSES',
    cefr_level: 'B1',
    image_url: '/vocabulary/grammar/future-continuous-tense.jpg',
    description_en: 'Describes actions that will be in progress at a specific time in the future, or routine future events.',
    description_vi: 'Diễn tả hành động sẽ đang diễn ra tại một thời điểm xác định trong tương lai, hoặc các sự việc diễn ra theo thông lệ/lịch trình thông thường.',
    rule_vi: 'S + will + be + V-ing. Dùng khi muốn nhấn mạnh hành động đang diễn ra tại một mốc cụ thể trong tương lai.',
    structure_form: 'S + will + be + V-ing',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + will + be + V-ing + O',
        explanation: 'will be + V-ing áp dụng cho mọi ngôi chủ ngữ.',
        examples: [
          { sentence_en: 'At 10:00 AM tomorrow, our executives will be hosting an international media briefing.', sentence_vi: 'Lúc 10:00 sáng mai, ban điều hành của chúng tôi sẽ đang chủ trì một buổi họp báo quốc tế.', highlight: 'will be hosting' },
          { sentence_en: 'The engineering crew will be performing system upgrades throughout the weekend.', sentence_vi: 'Đội ngũ kỹ thuật sẽ tiến hành nâng cấp hệ thống liên tục trong suốt cả cuối tuần.', highlight: 'will be performing' },
          { sentence_en: 'This time next week, delegates will be arriving at the exhibition convention center.', sentence_vi: 'Vào thời điểm này tuần tới, các đại biểu sẽ đang đến trung tâm hội nghị triển lãm.', highlight: 'will be arriving' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + will not (won\'t) + be + V-ing + O',
        explanation: 'Thêm not sau will (won\'t be + V-ing).',
        examples: [
          { sentence_en: 'The branch manager will not be working at the downtown office during the audit week.', sentence_vi: 'Giám đốc chi nhánh sẽ không làm việc tại văn phòng trung tâm trong tuần kiểm toán.', highlight: 'will not be working' },
          { sentence_en: 'Our technicians won\'t be taking service calls during the scheduled power interruption.', sentence_vi: 'Các kỹ thuật viên của chúng tôi sẽ không nhận cuộc gọi dịch vụ trong thời gian mất điện theo kế hoạch.', highlight: 'won\'t be taking' },
          { sentence_en: 'The research laboratory will not be processing routine blood samples tomorrow afternoon.', sentence_vi: 'Phòng thí nghiệm nghiên cứu sẽ không xử lý các mẫu máu định kỳ vào chiều mai.', highlight: 'will not be processing' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Will + S + be + V-ing + O?',
        explanation: 'Đảo Will lên trước chủ ngữ.',
        examples: [
          { sentence_en: 'Will you be using the main conference room between two and four o\'clock this afternoon?', sentence_vi: 'Bạn có sử dụng phòng hội thảo chính trong khoảng thời gian từ 2 đến 4 giờ chiều nay không?', highlight: 'Will you be using' },
          { sentence_en: 'Will the company be providing shuttle bus service during the public transit strike?', sentence_vi: 'Công ty có cung cấp dịch vụ xe buýt đưa đón trong đợt đình công của phương tiện công cộng không?', highlight: 'Will the company be providing' },
          { sentence_en: 'What topics will the panel be discussing during the afternoon breakout sessions?', sentence_vi: 'Ban hội thẩm sẽ thảo luận những chủ đề gì trong các phiên thảo luận chuyên đề buổi chiều?', highlight: 'will the panel be discussing' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Please don\'t call the client between 1 PM and 3 PM as she will be conducting interviews.', sentence_vi: 'Xin đừng gọi cho khách hàng trong khoảng từ 1h đến 3h chiều vì lúc đó cô ấy sẽ đang phỏng vấn.' },
      { sentence_en: 'By noon tomorrow, thousands of runners will be participating in the corporate charity marathon.', sentence_vi: 'Trước buổi trưa mai, hàng nghìn vận động viên sẽ đang tham gia giải marathon từ thiện của doanh nghiệp.' },
      { sentence_en: 'Our sales director will be traveling across Europe to meet strategic distribution partners next month.', sentence_vi: 'Giám đốc bán hàng của chúng tôi sẽ đi khắp châu Âu để gặp các đối tác phân phối chiến lược vào tháng tới.' },
    ],
    common_mistakes: 'Nhầm lẫn giữa Tương lai đơn (sự kiện chung chung) và Tương lai tiếp diễn (hành động đang diễn ra tại một mốc giờ cụ thể ở tương lai: at this time tomorrow, at 8 AM next Monday).',
    usage_notes: 'Dấu hiệu nhận biết: at this time tomorrow, at + giờ + ngày mai, in the next few hours. Thường dùng trong giao tiếp thương mại trang trọng để hỏi lịch trình lịch sự thay vì gặng hỏi ý định trực tiếp.',
    toeic_relevance: 0.85,
    practice_count: 190,
    is_featured: false,
    is_published: true,
  },
  {
    title_en: 'Future Perfect Tense',
    title_vi: 'Thì Tương lai hoàn thành',
    slug: 'future-perfect-tense',
    category: 'TENSES',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/future-perfect-tense.jpg',
    description_en: 'Describes an action that will be completed before a specific point in time or event in the future.',
    description_vi: 'Diễn tả một hành động sẽ được hoàn tất trước một thời điểm hoặc trước một hành động khác trong tương lai.',
    rule_vi: 'S + will + have + V3/ed. Bắt buộc phải có mốc thời gian trước tương lai (By + mốc tương lai, By the time + HTĐ).',
    structure_form: 'S + will + have + V3/ed',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Thể Khẳng định (+)',
        pattern: 'S + will + have + V3/ed + O',
        explanation: 'will have + V3/ed áp dụng cho mọi ngôi chủ ngữ.',
        examples: [
          { sentence_en: 'By next Friday, the renovation contractors will have finished the executive floor remodeling.', sentence_vi: 'Trước thứ Sáu tuần tới, các nhà thầu cải tạo sẽ hoàn thành xong việc tu sửa tầng điều hành.', highlight: 'will have finished' },
          { sentence_en: 'Our accounting department will have finalized the annual tax audit before the statutory deadline.', sentence_vi: 'Phòng kế toán của chúng tôi sẽ hoàn tất việc kiểm toán thuế hàng năm trước thời hạn luật định.', highlight: 'will have finalized' },
          { sentence_en: 'By the time Mr. Gomez retires next spring, he will have served the firm for thirty years.', sentence_vi: 'Vào thời điểm ông Gomez nghỉ hưu vào mùa xuân tới, ông ấy sẽ đã phục vụ công ty tròn 30 năm.', highlight: 'will have served' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Thể Phủ định (-)',
        pattern: 'S + will not (won\'t) + have + V3/ed + O',
        explanation: 'Thêm not sau will (won\'t have + V3/ed).',
        examples: [
          { sentence_en: 'The development team won\'t have resolved all critical software bugs before the beta launch date.', sentence_vi: 'Đội phát triển sẽ chưa thể khắc phục hết tất cả các lỗi phần mềm nghiêm trọng trước ngày ra mắt bản beta.', highlight: 'won\'t have resolved' },
          { sentence_en: 'We will not have obtained the overseas regulatory clearance by the end of this calendar month.', sentence_vi: 'Chúng tôi sẽ chưa có được giấy phép phê duyệt của cơ quan quản lý nước ngoài trước cuối tháng này.', highlight: 'will not have obtained' },
          { sentence_en: 'The logistics provider will not have restored full shipping operations prior to the holiday peak.', sentence_vi: 'Nhà cung ứng hậu cần sẽ chưa khôi phục toàn bộ hoạt động vận chuyển trước đợt cao điểm ngày lễ.', highlight: 'will not have restored' },
        ],
      },
      {
        form_type: 'INTERROGATIVE',
        form_label: 'Thể Nghi vấn (?)',
        pattern: 'Will + S + have + V3/ed + O?',
        explanation: 'Đảo Will lên trước chủ ngữ.',
        examples: [
          { sentence_en: 'Will the construction team have paved the airport access road before the tourist season opens?', sentence_vi: 'Đội thi công sẽ trải nhựa xong đường vào sân bay trước khi mùa du lịch mở cửa chứ?', highlight: 'Will ... have paved' },
          { sentence_en: 'Will you have compiled all quarterly departmental expense receipts by tomorrow afternoon?', sentence_vi: 'Bạn sẽ tổng hợp xong tất cả các biên lai chi tiêu của phòng ban quý này trước chiều mai chứ?', highlight: 'Will you have compiled' },
          { sentence_en: 'How many customer accounts will the sales team have onboarded by the close of the fiscal year?', sentence_vi: 'Đội ngũ bán hàng sẽ tiếp nhận thành công bao nhiêu tài khoản khách hàng trước khi năm tài chính kết thúc?', highlight: 'will ... have onboarded' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'By the end of this decade, artificial intelligence will have transformed global supply chains.', sentence_vi: 'Trước cuối thập kỷ này, trí tuệ nhân tạo sẽ làm thay đổi hoàn toàn chuỗi cung ứng toàn cầu.' },
      { sentence_en: 'The airline will have phased out its older aircraft models by the fourth quarter of next year.', sentence_vi: 'Hãng hàng không sẽ loại bỏ dần các mẫu máy bay cũ hơn trước quý 4 năm sau.' },
      { sentence_en: 'By the time you return from leave, we will have implemented the upgraded security protocols.', sentence_vi: 'Trước khi bạn quay trở lại làm việc sau kỳ nghỉ, chúng tôi sẽ hoàn tất việc triển khai các giao thức bảo mật nâng cấp.' },
    ],
    common_mistakes: 'Sau "By the time", mệnh đề đi kèm phải chia ở thì Hiện tại đơn (By the time he arrives), học viên hay nhầm chia thì Tương lai đơn (By the time he will arrive).',
    usage_notes: 'Dấu hiệu nhận biết: By + thời gian tương lai (by tomorrow, by next year), By the time + S + V(hiện tại đơn). Cực kỳ phổ biến trong TOEIC Part 5 & Part 6 khi nói về hạn chót deadline dự án.',
    toeic_relevance: 0.94,
    practice_count: 270,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Sequence of Tenses in Complex Sentences',
    title_vi: 'Sự phối hợp thì trong câu phức',
    slug: 'sequence-of-tenses',
    category: 'TENSES',
    cefr_level: 'B2',
    image_url: '/vocabulary/grammar/sequence-of-tenses.jpg',
    description_en: 'Rules governing how tenses in subordinate clauses must harmonize with the tense of the main clause.',
    description_vi: 'Quy tắc phối hợp giữa thì của mệnh đề chính và mệnh đề phụ (chỉ thời gian, nguyên nhân, nhượng bộ, câu tường thuật).',
    rule_vi: 'Mệnh đề chính ở Hiện tại/Tương lai -> Mệnh đề phụ chia ở thì tương ứng (Hiện tại/Tương lai/QK hoàn thành). Mệnh đề chính ở Quá khứ -> Mệnh đề phụ lùi thì về Quá khứ.',
    structure_form: 'Main Clause (Tense 1) + Conjunction + Subordinate Clause (Tense 2)',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Phối hợp Hiện tại - Tương lai',
        pattern: 'Main: S + will + V-inf + when/as soon as/after + Sub: S + V(hiện tại đơn/hoàn thành)',
        explanation: 'Mệnh đề trạng ngữ chỉ thời gian không dùng will, phải dùng thì hiện tại đơn hoặc hiện tại hoàn thành.',
        examples: [
          { sentence_en: 'The distribution supervisor will release the shipment as soon as the invoice is settled.', sentence_vi: 'Giám sát viên phân phối sẽ xuất lô hàng ngay khi hóa đơn được thanh toán xong.', highlight: 'will release ... is settled' },
          { sentence_en: 'We will notify all short-listed candidates once the final panel interview has concluded.', sentence_vi: 'Chúng tôi sẽ thông báo cho tất cả ứng viên trong danh sách rút gọn khi cuộc phỏng vấn cuối cùng kết thúc.', highlight: 'will notify ... has concluded' },
          { sentence_en: 'Mr. Vance will review the commercial lease agreement before he signs the binding contract.', sentence_vi: 'Ông Vance sẽ xem lại hợp đồng thuê thương mại trước khi ký hợp đồng có tính ràng buộc.', highlight: 'will review ... signs' },
        ],
      },
      {
        form_type: 'SPECIAL',
        form_label: 'Phối hợp Quá khứ - Quá khứ hoàn thành',
        pattern: 'Main: S + V2/ed + after/before/because + Sub: S + had + V3/ed',
        explanation: 'Hành động xảy ra trước chia Quá khứ hoàn thành, hành động xảy ra sau chia Quá khứ đơn.',
        examples: [
          { sentence_en: 'The executive committee approved the expansion after they had reviewed the feasibility study.', sentence_vi: 'Ban điều hành đã phê duyệt việc mở rộng sau khi họ đã xem xét kỹ bản nghiên cứu khả thi.', highlight: 'approved ... had reviewed' },
          { sentence_en: 'He realized that he had left his identification credentials inside the airport taxi.', sentence_vi: 'Anh ấy nhận ra rằng mình đã để quên giấy tờ tùy thân bên trong chiếc taxi ở sân bay.', highlight: 'realized ... had left' },
          { sentence_en: 'The flight departed shortly after the maintenance crew had completed all diagnostic tests.', sentence_vi: 'Chuyến bay đã cất cánh ngay sau khi đội bảo trì hoàn tất mọi bài kiểm tra chẩn đoán.', highlight: 'departed ... had completed' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Lùi thì trong câu gián tiếp (-)',
        pattern: 'S + said / told that + S + had not / would not / was not...',
        explanation: 'Khi động từ trần thuật ở quá khứ (said, confirmed, reported), mệnh đề sau phải lùi thì tương ứng.',
        examples: [
          { sentence_en: 'The contractor confirmed that the building materials had not arrived on schedule.', sentence_vi: 'Nhà thầu xác nhận rằng các vật liệu xây dựng đã không đến đúng tiến độ.', highlight: 'confirmed ... had not arrived' },
          { sentence_en: 'She stated that she would not participate in the overseas product launch due to personal reasons.', sentence_vi: 'Cô ấy thông báo rằng cô sẽ không tham gia đợt ra mắt sản phẩm ở nước ngoài vì lý do cá nhân.', highlight: 'stated ... would not participate' },
          { sentence_en: 'The supplier explained that they were not responsible for damages during international transit.', sentence_vi: 'Nhà cung cấp giải thích rằng họ không chịu trách nhiệm đối với những hư hại trong quá trình vận chuyển quốc tế.', highlight: 'explained ... were not' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'As soon as the client signs the contract, our engineering team will initiate deployment.', sentence_vi: 'Ngay khi khách hàng ký hợp đồng, đội ngũ kỹ thuật của chúng tôi sẽ bắt đầu triển khai.' },
      { sentence_en: 'The auditor concluded that the branch had maintained accurate financial records throughout the year.', sentence_vi: 'Kiểm toán viên kết luận rằng chi nhánh đã duy trì hồ sơ tài chính chính xác trong suốt cả năm.' },
      { sentence_en: 'When the regional director visited the plant, workers were assembling the new prototype.', sentence_vi: 'Khi giám đốc khu vực đến thăm nhà máy, các công nhân đang lắp ráp mẫu thử nghiệm mới.' },
    ],
    common_mistakes: 'Lỗi chọn "will" trong mệnh đề đi sau when, until, before, as soon as (VD sai: I will call you when I will arrive -> đúng: I will call you when I arrive).',
    usage_notes: 'Đây là dạng câu hỏi xuất hiện liên tục trong Part 5 & Part 6 của đề thi TOEIC. Luôn tìm mốc thì của mệnh đề đã cho trước để suy ra thì của mệnh đề trống còn lại.',
    toeic_relevance: 0.98,
    practice_count: 380,
    is_featured: true,
    is_published: true,
  },

  // ============================================================================
  // NHÓM 2: TỪ LOẠI (PARTS OF SPEECH - 8 BÀI)
  // ============================================================================
  {
    title_en: 'Countable & Uncountable Nouns',
    title_vi: 'Danh từ đếm được & Không đếm được',
    slug: 'countable-and-uncountable-nouns',
    category: 'PARTS_OF_SPEECH',
    cefr_level: 'A1',
    image_url: '/vocabulary/grammar/countable-and-uncountable-nouns.jpg',
    description_en: 'Distinguishes between nouns that can be counted individually and those representing mass, concepts, or substances.',
    description_vi: 'Phân biệt danh từ đếm được (có dạng số ít/số nhiều) và danh từ không đếm được (không đi với a/an, không có đuôi -s/es).',
    rule_vi: 'Danh từ không đếm được phổ biến trong TOEIC: information, equipment, luggage, baggage, advice, furniture, news, merchandise, employment.',
    structure_form: 'Countable: a/an + N(ít), N-s/es | Uncountable: N (chia V số ít)',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Danh từ đếm được (Singular / Plural)',
        pattern: 'a/an/the + N(số ít) | many/several/few/numbers + N(số nhiều - s/es)',
        explanation: 'Danh từ số ít đếm được luôn phải có mạo từ (a/an/the) hoặc từ hạn định đi kèm. Số nhiều thêm s/es.',
        examples: [
          { sentence_en: 'A representative from the licensing bureau will visit our headquarters tomorrow morning.', sentence_vi: 'Một đại diện từ cục cấp phép sẽ đến thăm trụ sở của chúng tôi vào sáng mai.', highlight: 'A representative' },
          { sentence_en: 'The company installed several state-of-the-art surveillance cameras in the warehouse facility.', sentence_vi: 'Công ty đã lắp đặt vài camera giám sát hiện đại trong khuôn viên kho bãi.', highlight: 'several ... cameras' },
          { sentence_en: 'Every applicant must submit three personal references along with the employment resume.', sentence_vi: 'Mỗi ứng viên phải nộp 3 người tham chiếu cá nhân cùng với sơ yếu lý lịch xin việc.', highlight: 'three personal references' },
        ],
      },
      {
        form_type: 'SPECIAL',
        form_label: 'Danh từ không đếm được (Uncountable Nouns)',
        pattern: 'much / little / a piece of + N(không đếm được, không có -s) + V(số ít)',
        explanation: 'Không dùng mạo từ a/an, không thêm số nhiều -s/es. Động từ đi kèm luôn chia ở ngôi thứ 3 số ít.',
        examples: [
          { sentence_en: 'Detailed technical information regarding the software update is available on our intranet.', sentence_vi: 'Thông tin kỹ thuật chi tiết liên quan đến bản cập nhật phần mềm hiện có sẵn trên mạng nội bộ.', highlight: 'information ... is' },
          { sentence_en: 'The heavy manufacturing equipment requires routine maintenance every six months.', sentence_vi: 'Thiết bị sản xuất hạng nặng đòi hỏi phải bảo trì định kỳ mỗi 6 tháng một lần.', highlight: 'equipment requires' },
          { sentence_en: 'All damaged merchandise was returned to the wholesale distribution warehouse.', sentence_vi: 'Tất cả hàng hóa bị hư hại đã được gửi trả lại kho phân phối bán sỉ.', highlight: 'merchandise was' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Lưu ý từ chỉ lượng phủ định (-)',
        pattern: 'not much / little / not any + N(không đếm được)',
        explanation: 'Dùng little (rất ít, gần như không có) hoặc much trong câu phủ định.',
        examples: [
          { sentence_en: 'There is not much accommodation available in the downtown area during the trade fair.', sentence_vi: 'Không có nhiều chỗ ở còn trống tại khu vực trung tâm thành phố trong kỳ hội chợ thương mại.', highlight: 'not much accommodation' },
          { sentence_en: 'The research division received very little funding for solar energy exploration this year.', sentence_vi: 'Phòng nghiên cứu đã nhận được rất ít kinh phí cho việc thám hiểm năng lượng mặt trời năm nay.', highlight: 'little funding' },
          { sentence_en: 'We do not have any evidence suggesting unauthorized access to customer credit databases.', sentence_vi: 'Chúng tôi không có bất kỳ bằng chứng nào cho thấy có sự truy cập trái phép vào dữ liệu tín dụng khách hàng.', highlight: 'any evidence' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Our modern office features ergonomic furniture designed to improve worker posture.', sentence_vi: 'Văn phòng hiện đại của chúng tôi có đồ nội thất công thái học được thiết kế để cải thiện tư thế người lao động.' },
      { sentence_en: 'Passengers are permitted to bring two pieces of carry-on baggage into the airplane cabin.', sentence_vi: 'Hành khách được phép mang hai kiện hành lý xách tay vào khoang máy bay.' },
      { sentence_en: 'The financial consultant offered insightful advice on minimizing corporate tax liability.', sentence_vi: 'Chuyên viên tư vấn tài chính đã đưa ra lời khuyên sâu sắc về việc giảm thiểu nghĩa vụ thuế doanh nghiệp.' },
    ],
    common_mistakes: 'Thêm đuôi "s" vào các danh từ không đếm được như: informations, equipments, furnitures, luggages, advices (Đều là SAI hoàn toàn trong tiếng Anh!).',
    usage_notes: 'Bẫy cực kỳ kinh điển trong TOEIC Part 5: Đề bài cho chỗ trống cần điền danh từ sau "a/an" hoặc "many" để bẫy thí sinh chọn nhầm danh từ không đếm được.',
    toeic_relevance: 0.96,
    practice_count: 340,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Personal, Possessive & Reflexive Pronouns',
    title_vi: 'Đại từ nhân xưng, Sở hữu & Phản thân',
    slug: 'pronouns-personal-possessive-reflexive',
    category: 'PARTS_OF_SPEECH',
    cefr_level: 'A1',
    image_url: '/vocabulary/grammar/pronouns-personal-possessive-reflexive.jpg',
    description_en: 'Covers subject pronouns, object pronouns, possessive adjectives, possessive pronouns, and reflexive pronouns.',
    description_vi: 'Phân biệt và sử dụng chính xác Đại từ chủ ngữ (I, you, he), tân ngữ (me, him), tính từ sở hữu (my, his), đại từ sở hữu (mine, hers) và đại từ phản thân (myself, himself).',
    rule_vi: 'Tính từ sở hữu bắt buộc có Danh từ theo sau (my car). Đại từ sở hữu đứng độc lập thay thế cho cụm Tính từ sở hữu + N (mine = my car). Đại từ phản thân dùng khi chủ ngữ và tân ngữ là cùng 1 người hoặc để nhấn mạnh (by himself).',
    structure_form: 'Subject: S + V | Object: V/Prep + O | Possessive Adj: Adj + N | Reflexive: S + V + Reflexive / by + Reflexive',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Tính từ sở hữu vs Đại từ sở hữu',
        pattern: 'Possessive Adj + N | Possessive Pronoun (đứng độc lập làm S hoặc O)',
        explanation: 'my, your, his, her, its, our, their + Danh từ. Mine, yours, his, hers, ours, theirs đứng một mình.',
        examples: [
          { sentence_en: 'The regional marketing director presented her proposal, while we carefully evaluated ours.', sentence_vi: 'Giám đốc tiếp thị khu vực đã trình bày đề xuất của cô ấy, trong khi chúng tôi đánh giá cẩn thận đề xuất của chúng tôi.', highlight: 'her proposal ... ours' },
          { sentence_en: 'Each employee is strictly responsible for maintaining the confidentiality of their credentials.', sentence_vi: 'Mỗi nhân viên chịu trách nhiệm nghiêm ngặt trong việc bảo mật thông tin đăng nhập của họ.', highlight: 'their credentials' },
          { sentence_en: 'Her office is on the fourth floor, whereas his is situated on the executive penthouse suite.', sentence_vi: 'Văn phòng của cô ấy ở tầng bốn, trong khi văn phòng của anh ấy nằm ở tầng áp mái của ban giám đốc.', highlight: 'Her office ... his' },
        ],
      },
      {
        form_type: 'SPECIAL',
        form_label: 'Đại từ phản thân (Reflexive Pronouns)',
        pattern: 'S + V + Reflexive Pronoun | S + V + O + by + oneself',
        explanation: 'myself, yourself, himself, herself, itself, ourselves, yourselves, themselves. "by oneself" = tự mình (alone / without help).',
        examples: [
          { sentence_en: 'The senior graphic designer designed the entire corporate branding identity by herself.', sentence_vi: 'Nhà thiết kế đồ họa cấp cao đã tự mình thiết kế toàn bộ bộ nhận diện thương hiệu doanh nghiệp.', highlight: 'by herself' },
          { sentence_en: 'Employees who prepare themselves thoroughly for professional certifications achieve faster promotions.', sentence_vi: 'Những nhân viên tự chuẩn bị kỹ lưỡng cho các chứng chỉ nghề nghiệp sẽ đạt được thăng tiến nhanh hơn.', highlight: 'prepare themselves' },
          { sentence_en: 'The CEO himself delivered the opening address at the international technology summit.', sentence_vi: 'Đích thân Tổng giám đốc đã đọc bài phát biểu khai mạc tại hội nghị thượng đỉnh công nghệ quốc tế.', highlight: 'The CEO himself' },
        ],
      },
      {
        form_type: 'NEGATIVE',
        form_label: 'Tân ngữ sau Giới từ & Động từ',
        pattern: 'V / Preposition + Object Pronoun (me, him, her, it, us, them)',
        explanation: 'Sau động từ hoặc giới từ (to, for, with, between, about), bắt buộc phải dùng Đại từ tân ngữ, không dùng Đại từ chủ ngữ.',
        examples: [
          { sentence_en: 'The department head delegated the audit project to him and his designated assistant.', sentence_vi: 'Trưởng phòng đã giao phó dự án kiểm toán cho anh ấy và trợ lý được chỉ định của anh ấy.', highlight: 'to him' },
          { sentence_en: 'Management will discuss the proposed salary restructuring with us next Monday.', sentence_vi: 'Ban lãnh đạo sẽ thảo luận về đề xuất tái cơ cấu lương với chúng tôi vào thứ Hai tới.', highlight: 'with us' },
          { sentence_en: 'Between you and me, the company is preparing to announce a major overseas acquisition.', sentence_vi: 'Giữa bạn và tôi (nói riêng với bạn), công ty đang chuẩn bị công bố một thương vụ mua lại lớn ở nước ngoài.', highlight: 'Between you and me' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'All flight passengers must present their electronic boarding passes at the security checkpoint.', sentence_vi: 'Tất cả hành khách đi máy bay phải xuất trình thẻ lên máy bay điện tử của họ tại điểm kiểm tra an ninh.' },
      { sentence_en: 'Mr. Henderson resolved the software configuration issue himself without calling technical support.', sentence_vi: 'Ông Henderson đã tự mình xử lý xong sự cố cấu hình phần mềm mà không cần gọi cho bộ phận hỗ trợ kỹ thuật.' },
      { sentence_en: 'The quarterly sales figures for our branch were higher than those of theirs.', sentence_vi: 'Số liệu bán hàng quý của chi nhánh chúng tôi cao hơn số liệu của chi nhánh họ.' },
    ],
    common_mistakes: 'Dùng nhầm tính từ sở hữu đứng một mình mà không có danh từ (VD sai: This laptop is your -> đúng: This laptop is yours); dùng đại từ chủ ngữ sau giới từ (VD sai: between you and I -> đúng: between you and me).',
    usage_notes: 'Dạng bài Đại từ (Pronouns) chiếm trung bình 2 đến 3 câu trong mỗi đề thi TOEIC Part 5. Cứ thấy chỗ trống đứng trước Danh từ -> chọn Tính từ sở hữu; đứng sau Động từ/Giới từ -> chọn Tân ngữ; đứng cuối câu sau ngoại động từ đầy đủ tân ngữ -> chọn Đại từ phản thân (by oneself).',
    toeic_relevance: 0.98,
    practice_count: 370,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Adjectives & Word Order',
    title_vi: 'Tính từ & Vị trí tính từ trong câu',
    slug: 'adjectives-and-word-order',
    category: 'PARTS_OF_SPEECH',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/adjectives-and-word-order.jpg',
    description_en: 'Rules regarding the placement of adjectives before nouns, after linking verbs, and the OSASCOMP order for multiple adjectives.',
    description_vi: 'Quy tắc xác định vị trí của tính từ trước danh từ, sau động từ nối (Linking verbs: be, look, seem, remain) và trật tự tính từ OSASCOMP.',
    rule_vi: 'Vị trí tính từ: 1. Đứng trước Danh từ (Adj + N); 2. Đứng sau Linking Verbs (be, look, seem, appear, sound, taste, smell, become, remain + Adj); 3. Cấu trúc make/find/keep + O + Adj. Trật tự OSASCOMP: Opinion -> Size -> Age -> Shape -> Color -> Origin -> Material -> Purpose.',
    structure_form: 'Adj + N | Linking Verb + Adj | make/keep/find + O + Adj',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Tính từ đứng trước Danh từ (Attributive)',
        pattern: 'a/an/the + Adj + N',
        explanation: 'Tính từ bổ nghĩa cho danh từ đứng ngay sau nó.',
        examples: [
          { sentence_en: 'The marketing team executed a successful promotional campaign across multiple social platforms.', sentence_vi: 'Đội ngũ tiếp thị đã thực hiện một chiến dịch quảng bá thành công trên nhiều nền tảng mạng xã hội.', highlight: 'a successful promotional campaign' },
          { sentence_en: 'The human resources director introduced comprehensive safety guidelines for factory operators.', sentence_vi: 'Giám đốc nhân sự đã giới thiệu các hướng dẫn an toàn toàn diện cho các công nhân vận hành nhà máy.', highlight: 'comprehensive safety guidelines' },
          { sentence_en: 'Customers praised the exceptional customer service provided by the frontline staff.', sentence_vi: 'Khách hàng đã khen ngợi dịch vụ chăm sóc khách hàng xuất sắc do nhân viên tuyến đầu cung cấp.', highlight: 'exceptional customer service' },
        ],
      },
      {
        form_type: 'SPECIAL',
        form_label: 'Tính từ sau Động từ nối (Predicative)',
        pattern: 'S + be / seem / look / appear / remain / become + Adj',
        explanation: 'Các động từ nối không đi với trạng từ mà bắt buộc đi với tính từ để miêu tả trạng thái của chủ ngữ.',
        examples: [
          { sentence_en: 'Despite unexpected economic volatility, our company shares remained stable throughout the month.', sentence_vi: 'Bất chấp sự biến động kinh tế bất ngờ, cổ phiếu của công ty chúng tôi vẫn ổn định trong suốt cả tháng.', highlight: 'remained stable' },
          { sentence_en: 'The proposed corporate restructuring plan seems feasible and economically advantageous.', sentence_vi: 'Kế hoạch tái cơ cấu doanh nghiệp được đề xuất có vẻ khả thi và có lợi về mặt kinh tế.', highlight: 'seems feasible' },
          { sentence_en: 'The chief executive officer looked confident during the international press conference.', sentence_vi: 'Tổng giám đốc điều hành trông đầy tự tin trong cuộc họp báo quốc tế.', highlight: 'looked confident' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Cấu trúc make / keep / find / consider + O + Adj',
        pattern: 'S + make / keep / find / consider + Object + Adjective',
        explanation: 'Dùng tính từ bổ nghĩa cho tân ngữ (không dùng trạng từ!).',
        examples: [
          { sentence_en: 'The ergonomic office chairs make long working hours much more comfortable for employees.', sentence_vi: 'Những chiếc ghế văn phòng công thái học giúp những giờ làm việc dài trở nên thoải mái hơn nhiều cho nhân viên.', highlight: 'make ... comfortable' },
          { sentence_en: 'The digital password manager keeps your sensitive financial credentials secure.', sentence_vi: 'Trình quản lý mật khẩu số giữ cho thông tin xác thực tài chính nhạy cảm của bạn luôn an toàn.', highlight: 'keeps ... secure' },
          { sentence_en: 'The appraisal committee found her technical presentation extremely informative.', sentence_vi: 'Hội đồng thẩm định thấy bài thuyết trình kỹ thuật của cô ấy cực kỳ nhiều thông tin bổ ích.', highlight: 'found ... informative' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'The firm hired an energetic young bilingual consultant to lead the expansion into Vietnam.', sentence_vi: 'Công ty đã thuê một chuyên viên tư vấn song ngữ trẻ tuổi đầy nhiệt huyết để dẫn dắt việc mở rộng sang Việt Nam.' },
      { sentence_en: 'Air quality in the modernized manufacturing plant remains clean and strictly monitored.', sentence_vi: 'Chất lượng không khí trong nhà máy sản xuất hiện đại hóa vẫn sạch sẽ và được giám sát nghiêm ngặt.' },
      { sentence_en: 'Automated workflow software makes complex administrative tasks faster and more manageable.', sentence_vi: 'Phần mềm quy trình làm việc tự động giúp các công việc hành chính phức tạp trở nên nhanh chóng và dễ quản lý hơn.' },
    ],
    common_mistakes: 'Dùng trạng từ (-ly) sau các động từ nối như remain, seem, appear (VD sai: The prices remain stably -> đúng: The prices remain stable); hoặc dùng trạng từ trong cấu trúc keep O + Adj (VD sai: keep it safely -> đúng: keep it safe).',
    usage_notes: 'Trong TOEIC Part 5, cấu trúc "be/remain/seem + [chỗ trống] + Preposition" thì 90% đáp án là Tính từ (VD: be responsible for, be eligible for, be suitable for).',
    toeic_relevance: 0.96,
    practice_count: 330,
    is_featured: true,
    is_published: true,
  },
  {
    title_en: 'Adverbs of Manner, Frequency & Degree',
    title_vi: 'Trạng từ chỉ cách thức, tần suất, mức độ',
    slug: 'adverbs-manner-frequency-degree',
    category: 'PARTS_OF_SPEECH',
    cefr_level: 'A2',
    image_url: '/vocabulary/grammar/adverbs-manner-frequency-degree.jpg',
    description_en: 'Functions, formations, and positions of adverbs modifying verbs, adjectives, or entire clauses.',
    description_vi: 'Chức năng, cách thành lập đuôi -ly và các vị trí trọng yếu của trạng từ khi bổ nghĩa cho động từ, tính từ hoặc toàn bộ câu.',
    rule_vi: 'Vị trí trạng từ trong TOEIC: 1. Đứng giữa Trợ động từ và Động từ chính (have + Adv + V3); 2. Đứng trước Tính từ (Adv + Adj); 3. Đứng sau Ngoại động từ có tân ngữ (V + O + Adv); 4. Đứng đầu câu trước dấu phẩy bổ nghĩa cả câu.',
    structure_form: 'S + Adv + V | S + have/be + Adv + V3/ed | Adv + Adj + N | V + O + Adv',
    formula_details: [
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Trạng từ giữa Trợ động từ & Động từ chính',
        pattern: 'S + have/has/will/be + Adverb + V3/V-ing',
        explanation: 'Vị trí kẹp giữa trợ động từ và động từ chính luôn là trạng từ (-ly).',
        examples: [
          { sentence_en: 'The maintenance crew has successfully completed the structural inspection of the bridge.', sentence_vi: 'Đội bảo trì đã hoàn thành thành công cuộc kiểm tra kết cấu của cây cầu.', highlight: 'has successfully completed' },
          { sentence_en: 'The software will automatically back up all company databases at midnight.', sentence_vi: 'Phần mềm sẽ tự động sao lưu tất cả cơ sở dữ liệu của công ty vào lúc nửa đêm.', highlight: 'will automatically back up' },
          { sentence_en: 'The executive committee is currently evaluating three competing bids from general contractors.', sentence_vi: 'Ban điều hành hiện đang đánh giá ba hồ sơ dự thầu cạnh tranh từ các nhà thầu chung.', highlight: 'is currently evaluating' },
        ],
      },
      {
        form_type: 'SPECIAL',
        form_label: 'Trạng từ bổ nghĩa cho Tính từ (Adv + Adj)',
        pattern: 'extremely / highly / relatively / substantially + Adjective + N',
        explanation: 'Trạng từ chỉ mức độ đứng trước tính từ để bổ nghĩa mức độ cho tính từ đó.',
        examples: [
          { sentence_en: 'Our enterprise offers highly competitive compensation packages to attract top engineering talent.', sentence_vi: 'Doanh nghiệp của chúng tôi cung cấp các gói đãi ngộ có tính cạnh tranh cao để thu hút nhân tài kỹ thuật hàng đầu.', highlight: 'highly competitive' },
          { sentence_en: 'The newly hired chief technology officer is exceptionally skilled in cloud infrastructure design.', sentence_vi: 'Giám đốc công nghệ mới được tuyển dụng có tay nghề đặc biệt xuất sắc trong thiết kế hạ tầng đám mây.', highlight: 'exceptionally skilled' },
          { sentence_en: 'Operating expenses during the final quarter were relatively low compared to previous financial cycles.', sentence_vi: 'Chi phí hoạt động trong quý cuối tương đối thấp so với các chu kỳ tài chính trước đó.', highlight: 'relatively low' },
        ],
      },
      {
        form_type: 'AFFIRMATIVE',
        form_label: 'Trạng từ đứng cuối câu bổ nghĩa cho động từ',
        pattern: 'S + V + Object + Adverb',
        explanation: 'Trạng từ chỉ cách thức đứng sau tân ngữ để bổ nghĩa cho hành động.',
        examples: [
          { sentence_en: 'The customer service representative resolved the complex billing dispute efficiently.', sentence_vi: 'Đại diện chăm sóc khách hàng đã giải quyết tranh chấp thanh toán phức tạp một cách hiệu quả.', highlight: 'dispute efficiently' },
          { sentence_en: 'Staff members are expected to treat all confidential client files carefully.', sentence_vi: 'Nhân viên được kỳ vọng sẽ xử lý tất cả các hồ sơ khách hàng bảo mật một cách cẩn trọng.', highlight: 'files carefully' },
          { sentence_en: 'The keynote speaker delivered her presentation on artificial intelligence persuasively.', sentence_vi: 'Diễn giả chính đã trình bày bài nói về trí tuệ nhân tạo một cách đầy thuyết phục.', highlight: 'presentation persuasively' },
        ],
      },
    ],
    examples: [
      { sentence_en: 'Fortunately, the automated backup system prevented catastrophic loss of sensitive client records.', sentence_vi: 'May mắn thay, hệ thống sao lưu tự động đã ngăn chặn được việc mất mát thảm khốc các hồ sơ khách hàng nhạy cảm.' },
      { sentence_en: 'The sales performance indicators have improved dramatically since the product rebranding.', sentence_vi: 'Các chỉ số hiệu suất bán hàng đã cải thiện đáng kể kể từ khi tái định vị thương hiệu sản phẩm.' },
      { sentence_en: 'He speaks English fluently and negotiates multimillion-dollar contracts with international partners.', sentence_vi: 'Anh ấy nói tiếng Anh lưu loát và đàm phán các hợp đồng hàng triệu đô la với các đối tác quốc tế.' },
    ],
    common_mistakes: 'Đặt trạng từ xen vào giữa Động từ và Tân ngữ trực tiếp (VD sai: He speaks fluently English -> đúng: He speaks English fluently). Trạng từ không bao giờ đứng chen vào giữa V và O.',
    usage_notes: 'Quy tắc vàng 5 giây giải Part 5: Nếu 1 câu đã đầy đủ Chủ ngữ, Động từ và Tân ngữ mà vẫn chừa chỗ trống ở cuối câu hoặc trước động từ -> 99% chọn Trạng từ đuôi -ly.',
    toeic_relevance: 0.98,
    practice_count: 390,
    is_featured: true,
    is_published: true,
  },
];

export const GRAMMAR_POINTS_44_DATA: GrammarPointSeedItem[] = [
  ...GRAMMAR_POINTS_PART1_DATA,
  ...GRAMMAR_PART2_DATA,
  ...GRAMMAR_PART3_DATA,
];

export async function seedGrammarPoints44(uri: string, logger = console) {
  const client = new MongoClient(uri);
  try {
    await client.connect();
    logger.log(' Connected to MongoDB (vocabulary_db) for 44 Grammar Points seeding...');
    const db = client.db();
    const col = db.collection('grammar_points');

    let upsertedCount = 0;
    for (const item of GRAMMAR_POINTS_44_DATA) {
      await col.updateOne(
        { slug: item.slug },
        {
          $set: {
            ...item,
            updated_at: new Date(),
          },
          $setOnInsert: {
            created_at: new Date(),
            isDeleted: false,
          },
        },
        { upsert: true }
      );
      upsertedCount++;
    }

    logger.log(` Successfully seeded/upserted ${upsertedCount} detailed Grammar Points!`);
  } catch (err: any) {
    logger.error('❌ Error seeding 44 Grammar Points:', err);
    throw err;
  } finally {
    await client.close();
  }
}

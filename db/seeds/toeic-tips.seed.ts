/**
 * @file toeic-tips.seed.ts
 * @description Bộ dữ liệu hạt giống Mẹo và Chiến thuật làm bài thi TOEIC toàn diện cho tất cả các Part (Listening, Reading, Speaking, Writing).
 */

import { MongoClient } from 'mongodb';

export interface ToeicTipSeedItem {
  title: string;
  skill: 'LISTENING' | 'READING' | 'SPEAKING' | 'WRITING' | 'GENERAL';
  part?: string;
  summary: string;
  content_markdown: string;
  traps: string[];
  key_takeaways: string[];
  examples: Array<{
    question: string;
    options?: string[];
    correct_answer: string;
    explanation: string;
  }>;
  image_url?: string;
  order: number;
  is_published: boolean;
}

export const TOEIC_TIPS_DATA: ToeicTipSeedItem[] = [
  // ============================================================================
  // LISTENING TIPS
  // ============================================================================
  {
    title: 'Chiến thuật Part 1: Bí kíp mô tả tranh & Nhận diện bẫy "Being + V3"',
    skill: 'LISTENING',
    part: 'PART_1',
    summary: 'Nắm vững quy tắc quan sát tranh người vs tranh vật, nhận diện bẫy thì bị động tiếp diễn và từ gần âm.',
    content_markdown: `### 1. Phân loại tranh trong Part 1
- **Tranh có người là trọng tâm (80%):** Quan sát ngay hành động của tay, mắt (hướng nhìn), tư thế đứng/ngồi và trang phục.
- **Tranh chỉ có đồ vật / phong cảnh (20%):** Quan sát vị trí sắp xếp, trạng thái tĩnh của đồ vật (displayed, stacked, parked, unoccupied).

### 2. Hai quy tắc vàng
1. **Bẫy "Being + V3" (Bị động tiếp diễn):** Cấu trúc này diễn tả *một hành động đang được một người thực hiện lên đồ vật*. Nếu tranh **KHÔNG CÓ NGƯỜI**, loại ngay đáp án có "being"! (Ngoại trừ: *The goods are being displayed* khi đang nói về việc hàng được trưng bày trên kệ).
2. **Bẫy từ phát âm tương tự (Sound-alikes):** Đề thi hay dùng từ nghe náo náo nhau như *coffee / copy*, *walking / working*, *lake / rake*. Luôn đối chiếu với hành động trong tranh.`,
    traps: [
      'Bẫy "Being + V3" trong tranh hoàn toàn không có người.',
      'Bẫy hành động chưa xảy ra hoặc đã kết thúc (VD: đang mở cửa xe vs đã ngồi trong xe).',
      'Bẫy từ phát âm gần giống với các đồ vật trong phòng nhưng sai nghĩa.',
    ],
    key_takeaways: [
      'Tranh không người -> Loại ngay đáp án có "being".',
      'Ưu tiên hành động cụ thể của bàn tay (holding, typing, reaching) hơn là ngoại hình chung chung.',
      'Tập trung lắng nghe Chủ ngữ + Động từ chính của từng phương án A, B, C, D.',
    ],
    examples: [
      {
        question: 'Tranh chụp một phòng họp có dãy bàn ghế trống, không có người.',
        options: [
          '(A) Some chairs are being moved into the room.',
          '(B) A presentation is being given to the staff.',
          '(C) Chairs are arranged around a conference table.',
          '(D) People are leaving the meeting hall.',
        ],
        correct_answer: '(C) Chairs are arranged around a conference table.',
        explanation: 'Tranh không có bóng dáng người nào, do đó các câu có thì tiếp diễn hoặc chủ ngữ chỉ người (A, B, D) đều là bẫy bị động tiếp diễn. Câu (C) mô tả trạng thái tĩnh của đồ vật nên là đáp án chính xác.',
      },
    ],
    image_url: '/vocabulary/toeic-tips/part-1.jpg',
    order: 1,
    is_published: true,
  },
  {
    title: 'Chiến thuật Part 2: Quy tắc loại trừ Yes/No & Bẫy lặp từ (Same Word Trap)',
    skill: 'LISTENING',
    part: 'PART_2',
    summary: 'Phương pháp loại trừ siêu tốc cho 25 câu hỏi đáp: Nhận diện câu hỏi Wh-, bẫy từ đồng âm và câu trả lời gián tiếp.',
    content_markdown: `### 1. Quy tắc loại trừ thần tốc
- **Câu hỏi Wh- (Who, Where, When, Why, What, How):** 100% **KHÔNG BAO GIỜ** trả lời bằng *Yes, No, Sure, Of course, Maybe*. Nghe thấy Yes/No là loại ngay lập tức!
- **Bẫy lặp từ (Same Word / Sound-alike):** Nếu câu trả lời lặp lại y hệt một từ khóa trong câu hỏi hoặc dùng từ có âm phát âm na ná, 85% đó là đáp án bẫy!

### 2. Các dạng đáp án gián tiếp hay đúng
Trong đề thi TOEIC mới, các câu trả lời trực tiếp ngày càng ít đi, thay vào đó là câu trả lời gián tiếp:
- *Tôi không biết / Chưa có ai quyết định:* "I haven't checked yet", "It hasn't been decided yet", "Let me ask the manager".
- *Phản hồi bằng một câu hỏi ngược:* "Didn't they send you an email about that?"`,
    traps: [
      'Bẫy lặp từ: lặp lại từ trong câu hỏi với nghĩa hoàn toàn khác.',
      'Bẫy trả lời Yes/No cho câu hỏi Wh-words.',
      'Bẫy sai thì: câu hỏi hỏi quá khứ (Did you...) nhưng câu trả lời lại chia tương lai hoặc hiện tại không logic.',
    ],
    key_takeaways: [
      'Tập trung nghe 3 từ đầu tiên của câu hỏi (Từ để hỏi + Trợ động từ + Chủ ngữ).',
      'Loại ngay đáp án lặp từ nếu nghi ngờ bẫy.',
      'Học thuộc các cụm câu trả lời gián tiếp "thần thánh": haven\'t decided, check with, not sure yet.',
    ],
    examples: [
      {
        question: 'When is the quarterly budget report due?',
        options: [
          '(A) Yes, it was very informative.',
          '(B) Mr. Henderson in accounting would know.',
          '(C) I paid twenty dollars for the report.',
        ],
        correct_answer: '(B) Mr. Henderson in accounting would know.',
        explanation: 'Câu hỏi bắt đầu bằng "When" (hỏi thời gian). Phương án (A) dùng "Yes" -> loại ngay. Phương án (C) lặp lại từ "report" -> bẫy lặp từ. Phương án (B) là câu trả lời gián tiếp ("Hãy hỏi ông Henderson ở phòng kế toán") -> đáp án đúng.',
      },
    ],
    image_url: '/vocabulary/toeic-tips/part-2.jpg',
    order: 2,
    is_published: true,
  },
  {
    title: 'Chiến thuật Part 3: Kỹ thuật đọc trước câu hỏi & Bẫy chuyển hướng ý (However, But)',
    skill: 'LISTENING',
    part: 'PART_3',
    summary: 'Phương pháp tận dụng thời gian đọc trước 3 câu hỏi, quét từ khóa và bắt trọn thông tin khi người nói đổi ý.',
    content_markdown: `### 1. Chu trình làm bài 3 bước bất biến
1. **Trước khi audio chạy:** Đọc lướt 3 câu hỏi và gạch chân từ khóa chính (Who is the man?, What is the problem?, What will the woman do next?).
2. **Trong khi audio chạy:** Mắt nhìn câu hỏi, tai bắt từ khóa. Thông tin đáp án thường xuất hiện theo đúng thứ tự 1 -> 2 -> 3.
3. **Khi audio vừa dứt:** Tô ngay đáp án trong 10-12 giây và chuyển ngay sang đọc trước 3 câu hỏi của đoạn tiếp theo! Tuyệt đối không nấn ná nghe đoạn audio đọc lại câu hỏi.

### 2. Bẫy chuyển ý xoay 180 độ
Người nói thường đưa ra một thông tin ban đầu, sau đó dùng các từ nối: **"However", "Actually", "In fact", "Unfortunately", "But"** để lật ngược lại vấn đề. **Thông tin đứng sau các từ này mới là đáp án đúng!**`,
    traps: [
      'Nghe thấy từ khóa ở đầu câu vội chọn ngay mà không chờ từ nối "However / Actually".',
      'Bẫy nhầm lẫn giữa người nói nam (man) và người nói nữ (woman) trong câu hỏi.',
      'Mất tập trung ở 1 câu làm lỡ luôn cả 2 câu còn lại của đoạn.',
    ],
    key_takeaways: [
      'Luôn đọc trước câu hỏi trước khi băng phát.',
      'Chú ý từ nối đổi ý: However, But, Unfortunately, Actually.',
      'Câu hỏi kèm hình ảnh/biểu đồ: Nhìn vào câu hỏi để biết cần đối chiếu cột nào trong bảng.',
    ],
    examples: [
      {
        question: 'What time does the conference begin?',
        options: [
          '(A) At 8:00 AM',
          '(B) At 9:30 AM',
          '(C) At 10:00 AM',
          '(D) At 1:00 PM',
        ],
        correct_answer: '(B) At 9:30 AM',
        explanation: 'Trong bài nghe: "The schedule originally said 8:00 AM, but due to technical difficulties, we will actually start at 9:30 AM." -> Thông tin sau "but" và "actually" mới là đáp án chính xác (B).',
      },
    ],
    image_url: '/vocabulary/toeic-tips/part-3.jpg',
    order: 3,
    is_published: true,
  },
  {
    title: 'Chiến thuật Part 4: Nhận diện loại bài nói & Bắt mục đích ở 2 câu đầu tiên',
    skill: 'LISTENING',
    part: 'PART_4',
    summary: 'Bí kíp nghe bài nói độc thoại một người: Nhận biết thể loại thông báo, quảng cáo, tin nhắn thoại để suy luận bối cảnh nhanh chóng.',
    content_markdown: `### 1. Phân loại 5 dạng bài nói Part 4
1. **Thông báo công cộng (Public Announcements):** Ở sân bay, nhà ga, trung tâm mua sắm (chú ý số hiệu chuyến bay, cửa ra máy bay gate number, trễ giờ delay).
2. **Tin nhắn thoại (Telephone Voicemails):** Người gọi là ai, lý do gọi, yêu cầu gọi lại (call me back at...).
3. **Quảng cáo (Advertisements):** Khuyến mãi giảm giá (discount, special offer), sản phẩm mới, địa chỉ website.
4. **Bản tin phát thanh (News / Weather / Traffic Broadcasts):** Tình hình tắc đường, thời tiết mưa bão, tuyến đường thay thế (alternative route).
5. **Bài giới thiệu nhân vật / diễn giả (Introductions & Speeches):** Giới thiệu người đoạt giải, chào mừng nhân viên mới, giới thiệu diễn giả chính (keynote speaker).

### 2. Quy tắc 2 câu đầu tiên
Mục đích của bài nói (Purpose of the talk) và nghề nghiệp của người nói (Who is the speaker?) hầu như **luôn nằm ở 1 đến 2 câu mở đầu**. Hãy tập trung cao độ ngay từ giây đầu tiên!`,
    traps: [
      'Bẫy câu hỏi "What does the speaker imply": Đây là câu hỏi hàm ý, không được hiểu theo nghĩa đen mà phải căn cứ vào ngữ cảnh bài nói.',
      'Bẫy thông tin số liệu: ngày tháng, phần trăm, giá cả thường có nhiều số được nhắc tới, cần nghe kỹ số liệu gắn với danh từ nào.',
    ],
    key_takeaways: [
      'Nghe kỹ 2 câu đầu để chốt câu hỏi mục đích bài nói.',
      'Với bài nói có biểu đồ: Xác định trước thông tin câu hỏi cần tìm (tên sản phẩm -> nhìn giá tiền; mã chuyến bay -> nhìn cổng ra).',
      'Duy trì nhịp độ đọc trước câu hỏi cho đoạn tiếp theo.',
    ],
    examples: [
      {
        question: 'Who most likely is the speaker?',
        options: [
          '(A) An airline pilot',
          '(B) A tour guide',
          '(C) A museum curator',
          '(D) A bus driver',
        ],
        correct_answer: '(B) A tour guide',
        explanation: 'Câu đầu tiên của bài nói: "Welcome aboard everyone! As we head towards the historic city center, please keep your seatbelts fastened and look out the right window..." -> Người nói đang hướng dẫn đoàn khách trên xe du lịch -> Chọn ngay Tour guide (B).',
      },
    ],
    image_url: '/vocabulary/toeic-tips/part-4.jpg',
    order: 4,
    is_published: true,
  },

  // ============================================================================
  // READING TIPS
  // ============================================================================
  {
    title: 'Chiến thuật Part 5: Quy tắc 30 giây giải câu & Kỹ thuật xác định từ loại',
    skill: 'READING',
    part: 'PART_5',
    summary: 'Cách phân loại câu hỏi trong 3 giây đầu tiên, vị trí vàng của Từ loại (N, V, Adj, Adv) và phân biệt Giới từ vs Liên từ.',
    content_markdown: `### 1. Phân loại câu hỏi trong 3 giây đầu (Nhìn 4 đáp án trước!)
- **Nhóm 1 - Cùng gốc từ, khác đuôi (Grammar - Từ loại):** Ví dụ: *compete, competition, competitive, competitively*.
  -> **Không cần dịch câu!** Chỉ cần nhìn từ đứng ngay trước và ngay sau chỗ trống để xác định từ loại. (Mục tiêu: 10 - 15 giây/câu).
- **Nhóm 2 - 4 từ vựng hoàn toàn khác nhau (Vocabulary):**
  -> Cần đọc hiểu ngữ cảnh câu và tìm từ khóa đi kèm (Collocation). (Mục tiêu: 20 - 30 giây/câu).

### 2. Vị trí vàng của Từ loại
- **Danh từ (N):** Đứng sau mạo từ (a/an/the), tính từ sở hữu (my, his), từ chỉ lượng (many, some), hoặc đứng đầu câu làm chủ ngữ.
- **Tính từ (Adj):** Đứng trước Danh từ (Adj + N) hoặc đứng sau động từ to be / động từ nối (*be, look, seem, remain, become*).
- **Trạng từ (Adv):** 
  - Kẹp giữa trợ động từ và V chính: \`have + Adv + V3\`, \`will + Adv + V-inf\`.
  - Đứng trước tính từ: \`Adv + Adj + N\` (VD: *highly competitive salary*).
  - Đứng cuối câu sau khi câu đã đầy đủ S-V-O.

### 3. Phân biệt Giới từ vs Liên từ
- **Giới từ (Preposition):** Đi sau là **Cụm danh từ (Noun Phrase) hoặc V-ing**.
  - *Because of, Due to, Owing to, Despite, In spite of, Although (SAI - Although là liên từ)*.
- **Liên từ (Conjunction):** Đi sau là **Mệnh đề có đầy đủ Chủ ngữ + Động từ (S + V)**.
  - *Because, Since, Although, Even though, While, Whereas*.`,
    traps: [
      'Nhầm lẫn giữa Liên từ và Giới từ (VD: chọn Because thay vì Because of khi sau chỗ trống chỉ là một cụm danh từ).',
      'Bẫy Động từ chính vs Phân từ rút gọn: Chỗ trống nằm trong câu đã có động từ chính rồi thì phải chọn V-ing / V-ed rút gọn, không chia thì nữa.',
      'Chọn nhầm Tính từ đuôi -ing và -ed: -ing miêu tả tính chất vật/sự việc; -ed miêu tả cảm xúc con người.',
    ],
    key_takeaways: [
      'Luôn nhìn 4 đáp án trước khi đọc câu đề.',
      'Câu từ loại không cần dịch nghĩa, chỉ nhìn trước và sau chỗ trống.',
      'Giới từ + Noun/V-ing; Liên từ + Mệnh đề S-V.',
      'Phải hoàn thành Part 5 trong tối đa 10 - 12 phút (khoảng 30 giây/câu).',
    ],
    examples: [
      {
        question: 'The management decided to hire Mr. Park because he has a _______ background in financial auditing.',
        options: [
          '(A) strong',
          '(B) strongly',
          '(C) strength',
          '(D) strengthen',
        ],
        correct_answer: '(A) strong',
        explanation: 'Chỗ trống đứng sau mạo từ "a" và đứng trước danh từ "background". Vị trí trước danh từ cần một Tính từ bổ nghĩa -> Chọn ngay (A) strong.',
      },
    ],
    image_url: '/vocabulary/toeic-tips/part-5.jpg',
    order: 5,
    is_published: true,
  },
  {
    title: 'Chiến thuật Part 6: Xử lý câu hỏi chèn câu & Dấu hiệu liên kết đoạn văn',
    skill: 'READING',
    part: 'PART_6',
    summary: 'Phương pháp giải quyết 16 câu điền đoạn văn: Mẹo chèn câu văn hoàn chỉnh, đại từ liên kết và giữ sự nhất quán về thì.',
    content_markdown: `### 1. Dạng bài điền câu văn phù hợp (Sentence Insertion)
Mỗi đoạn văn trong Part 6 thường có 1 câu hỏi yêu cầu chọn cả một câu văn hoàn chỉnh để chèn vào chỗ trống.
- **Quy tắc đọc câu liền trước và liền sau:** Không đọc riêng lẻ chỗ trống. Đọc kỹ câu trước chỗ trống để hiểu chủ đề đang nói, và đọc câu sau chỗ trống để tìm từ nối.
- **Dấu hiệu từ khóa liên kết (Connecting Clues):**
  - **Đại từ thay thế:** *This, That, These, Such, It, They* -> Nếu câu chọn có "This decision", câu trước phải nhắc đến một quyết định nào đó.
  - **Liên từ logic:** *However (tuy nhiên), In addition (ngoài ra), Therefore (vì vậy), For example (ví dụ)*.

### 2. Sự nhất quán về thì trong toàn đoạn văn
Part 6 là một bức thư, email, thông báo hoặc bài báo hoàn chỉnh. Hãy để ý thì chung của các câu xung quanh:
- Nếu đoạn đang kể về sự kiện đã diễn ra tuần trước -> các câu chia Quá khứ đơn.
- Nếu đoạn đang thông báo kế hoạch tuần tới -> các câu chia Tương lai (will / be going to).`,
    traps: [
      'Chỉ đọc mỗi câu có chứa chỗ trống mà không đọc ngữ cảnh đoạn văn xung quanh.',
      'Chọn câu văn nghe có vẻ hay nhưng lạc đề, không liên kết với câu trước và câu sau.',
      'Bẫy chia thì không ăn nhập với thời gian của bức thư (nhìn ngày tháng gửi thư ở đầu email).',
    ],
    key_takeaways: [
      'Luôn chú ý ngày gửi email/bản tin ở dòng tiêu đề.',
      'Câu chèn văn bản phải có từ khóa bắc cầu (bridge words) nối câu trước với câu sau.',
      'Thời gian hoàn thành Part 6 lý tưởng: 6 - 8 phút.',
    ],
    examples: [
      {
        question: 'Dòng trước: "Our company recently opened a state-of-the-art logistics facility in Da Nang." [Chỗ trống] Dòng sau: "Therefore, shipping times to central provinces will be reduced by half."',
        options: [
          '(A) Unfortunately, sales have declined this quarter.',
          '(B) This expansion will significantly enhance our delivery speed.',
          '(C) We are looking for experienced software developers.',
          '(D) Please return the damaged items immediately.',
        ],
        correct_answer: '(B) This expansion will significantly enhance our delivery speed.',
        explanation: 'Câu trước nói về việc "opened a facility" (mở cơ sở mới) và câu sau kết luận "shipping times reduced" (thời gian giao hàng giảm). Câu (B) chứa đại từ "This expansion" (việc mở rộng này) và nói về "delivery speed", tạo sự kết nối logic hoàn hảo giữa hai câu.',
      },
    ],
    image_url: '/vocabulary/toeic-tips/part-6.jpg',
    order: 6,
    is_published: true,
  },
  {
    title: 'Chiến thuật Part 7: Phân bổ 50 phút vàng & Kỹ năng Skimming / Scanning đoạn đơn, kép, ba',
    skill: 'READING',
    part: 'PART_7',
    summary: 'Chiến lược quản lý thời gian sống còn cho 54 câu Part 7, kỹ thuật Paraphrasing và đọc đối chiếu chéo trong đoạn văn kép/ba.',
    content_markdown: `### 1. Phân bổ thời gian sống còn
Part 7 có 54 câu hỏi, chiếm 54% tổng điểm Reading. Bạn bắt buộc phải dành **tối thiểu 50 đến 55 phút** cho phần này:
- **Đoạn văn đơn (Single Passages - 29 câu):** Dành 25 phút (trung bình dưới 1 phút/câu).
- **Đoạn văn kép & ba (Double & Triple Passages - 25 câu):** Dành 25 - 30 phút.

### 2. Kỹ thuật Skimming & Scanning
1. **Đọc câu hỏi trước, xác định dạng câu:**
   - *Câu hỏi chi tiết (Fact):* Tìm từ khóa đặc biệt (Tên riêng viết hoa, số tiền, ngày tháng, mã sản phẩm) rồi scan nhanh bài đọc.
   - *Câu hỏi ý chính (Main idea / Purpose):* Đọc dòng tiêu đề (Subject line), 2 câu đầu và câu cuối của văn bản.
2. **Kỹ thuật đối chiếu chéo (Cross-referencing) trong đoạn kép / ba:**
   - Trong mỗi bài đọc đoạn đôi hoặc đoạn ba, luôn có **ít nhất 2 câu hỏi yêu cầu kết hợp thông tin từ 2 văn bản khác nhau**.
   - *Ví dụ:* Văn bản 1 là email đặt món đồ mã #A102; Văn bản 2 là bảng giá hiển thị món #A102 có giá 50$. Câu hỏi: "Người gửi phải trả bao nhiêu tiền?" -> Phải kết hợp cả 2 văn bản mới ra đáp án!

### 3. Nhận diện Paraphrasing (Từ đồng nghĩa)
Đáp án đúng trong Part 7 gần như **không bao giờ sao chép nguyên văn** từ bài đọc mà luôn được paraphrase:
- *repair / fix -> maintain / service*
- *free of charge -> complimentary / at no cost*
- *buy -> purchase / acquire*
- *cancel -> call off / discontinue*`,
    traps: [
      'Sa đà đọc dịch từng từ trong bài đọc dẫn đến hết giờ làm bài.',
      'Bẫy thông tin có thật trong đời sống nhưng không được nhắc tới trong bài đọc (chỉ chọn thông tin có căn cứ từ bài).',
      'Quên đối chiếu văn bản 2 khi làm đoạn kép/ba mà chỉ tìm kiếm ở văn bản 1.',
    ],
    key_takeaways: [
      '50 phút cho Part 7: Tuyệt đối không để câu nào chưa kịp tô đáp án.',
      'Đọc câu hỏi và gạch chân từ khóa trước khi đọc bài.',
      'Nhớ quy tắc Paraphrasing: Từ khóa trong câu hỏi sẽ đổi thành từ đồng nghĩa trong bài đọc.',
    ],
    examples: [
      {
        question: 'Văn bản ghi: "All seminar participants are invited to attend a complimentary dinner at 7 PM." Câu hỏi: What is provided to the attendees?',
        options: [
          '(A) Free transportation to the airport',
          '(B) A free evening meal',
          '(C) Discounted conference materials',
          '(D) Overnight hotel lodging',
        ],
        correct_answer: '(B) A free evening meal',
        explanation: 'Từ "complimentary dinner" (bữa tối miễn phí) trong bài đọc đã được paraphrase thành "A free evening meal" trong phương án (B).',
      },
    ],
    image_url: '/vocabulary/toeic-tips/part-7.jpg',
    order: 7,
    is_published: true,
  },

  // ============================================================================
  // SPEAKING & WRITING TIPS
  // ============================================================================
  {
    title: 'Chiến thuật Speaking: Công thức A-R-E & Kỹ năng phát âm đuôi chuẩn',
    skill: 'SPEAKING',
    part: 'SPEAKING',
    summary: 'Bộ khung trả lời 3 bước Answer - Reason - Example giúp phát triển câu trả lời tự nhiên, trôi chảy và đạt điểm cao tiêu chí ngữ điệu.',
    content_markdown: `### 1. Công thức trả lời A-R-E thần thánh
Khi gặp câu hỏi bày tỏ quan điểm hoặc miêu tả trong bài thi Speaking, hãy luôn áp dụng 3 bước:
- **A - Answer (Trả lời trực tiếp):** Trả lời thẳng vào trọng tâm câu hỏi trong 1 câu ngắn gọn.
  - *Ví dụ:* "In my opinion, working remotely is much more productive than working in a traditional office."
- **R - Reason (Giải thích lý do):** Đưa ra 1 hoặc 2 nguyên nhân giải thích cho quan điểm của bạn.
  - *Ví dụ:* "This is primarily because employees can save hours of commuting time each day and avoid workplace distractions."
- **E - Example / Elaboration (Ví dụ hoặc dẫn chứng thực tế):**
  - *Ví dụ:* "For instance, my brother has been working from home for two years, and his team's output increased significantly."

### 2. Mẹo câu giờ tự nhiên khi suy nghĩ
Nếu bạn cần vài giây để suy nghĩ ý tưởng, đừng nói "ờ... à...", hãy dùng các cụm từ nối đệm tự nhiên:
- *"Well, that's an interesting question. To be honest..."*
- *"From my personal perspective, I would say that..."*
- *"Speaking from my own experience as a student / professional..."*`,
    traps: [
      'Chỉ trả lời một câu cụt ngủn "Yes" hoặc "No" mà không triển khai lý do và ví dụ.',
      'Bỏ quên các âm đuôi cực kỳ quan trọng trong tiếng Anh (-s, -es, -ed, -t, -d).',
      'Nói quá nhanh dẫn đến nuốt âm và phát âm không rõ ràng.',
    ],
    key_takeaways: [
      'Khung A-R-E: Trả lời -> Nêu lý do -> Cho ví dụ.',
      'Phát âm rõ ràng các âm cuối (ending sounds).',
      'Sử dụng từ nối tự nhiên: Furthermore, On the other hand, As a result.',
    ],
    examples: [
      {
        question: 'Do you prefer shopping online or shopping at traditional retail stores?',
        options: [],
        correct_answer: 'Áp dụng A-R-E',
        explanation: '(A) I definitely prefer shopping online due to its unbeatable convenience. (R) The main reason is that I can compare prices across different merchants within minutes without traveling. (E) For example, last week I bought a laptop online and saved over twenty percent compared to store prices.',
      },
    ],
    image_url: '/vocabulary/toeic-tips/speaking.jpg',
    order: 8,
    is_published: true,
  },
  {
    title: 'Chiến thuật Writing: Khung mẫu Email thương mại & Bài luận quan điểm 4 đoạn PEEL',
    skill: 'WRITING',
    part: 'WRITING',
    summary: 'Bố cục chuẩn mực cho bài thi viết TOEIC Writing: Mẫu phản hồi email chuyên nghiệp và bài luận quan điểm chuẩn học thuật.',
    content_markdown: `### 1. Khung phản hồi Email thương mại (Part 2)
Một email thương mại đạt điểm tối đa cần có đủ 4 phần rõ ràng:
1. **Lời chào mở đầu (Greeting):** *Dear Mr. Smith, / Dear Ms. Davis,*
2. **Mục đích viết thư (Purpose):** *Thank you for contacting us regarding... / I am writing to respond to your inquiry about...*
3. **Nội dung chính (Body):** Trả lời đầy đủ 2 đến 3 câu hỏi được yêu cầu trong đề bài, chia thành các đoạn ngắn mạch lạc.
4. **Kết thư & Ký tên (Closing & Sign-off):** *If you have any further questions, please do not hesitate to reach out. Sincerely, [Your Name]*.

### 2. Cấu trúc bài luận 4 đoạn PEEL (Part 3)
Bài luận quan điểm (Opinion Essay) yêu cầu 300 từ trong 30 phút:
- **Đoạn 1 - Mở bài (Introduction):** Paraphrase lại đề bài + Khẳng định quan điểm của bạn (*Thesis statement*).
- **Đoạn 2 - Thân bài 1 (Body 1 theo PEEL):**
  - **P (Point):** Nêu luận điểm thứ nhất.
  - **E (Explanation):** Giải thích chi tiết vì sao.
  - **E (Example):** Dẫn chứng số liệu hoặc ví dụ cụ thể.
  - **L (Link):** Câu kết nối liên kết lại với luận điểm.
- **Đoạn 3 - Thân bài 2 (Body 2 theo PEEL):** Nêu luận điểm thứ hai tương tự.
- **Đoạn 4 - Kết bài (Conclusion):** Tóm tắt lại hai luận điểm chính và tái khẳng định quan điểm.`,
    traps: [
      'Không đọc kỹ yêu cầu đề bài email: quên trả lời 1 trong số các câu hỏi đề bài bắt buộc.',
      'Viết bài luận quá ngắn (dưới 250 từ) hoặc viết thành 1 khối văn bản dài không tách đoạn.',
      'Dùng từ vựng quá suồng sã hoặc viết tắt (*can\'t, won\'t, gonna* thay vì *cannot, will not*).',
    ],
    key_takeaways: [
      'Email: Chào hỏi trang trọng -> Nêu mục đích -> Trả lời đủ câu hỏi -> Kết thư lịch sự.',
      'Bài luận: Luôn chia thành 4 đoạn rõ ràng theo khung PEEL.',
      'Dành 3 phút cuối để soát lỗi chính tả, thì động từ và dấu câu.',
    ],
    examples: [
      {
        question: 'Write an opinion essay: Should companies allow employees to work flexible hours?',
        options: [],
        correct_answer: 'Dàn ý 4 đoạn PEEL',
        explanation: 'Mở bài: Khẳng định linh hoạt giờ làm việc mang lại nhiều lợi ích. Thân bài 1 (PEEL): Nâng cao hiệu suất lao động và giảm áp lực kẹt xe giờ cao điểm. Thân bài 2 (PEEL): Tăng sự gắn kết và giữ chân nhân tài lâu dài. Kết bài: Tóm tắt và khuyến nghị doanh nghiệp nên áp dụng linh hoạt.',
      },
    ],
    image_url: '/vocabulary/toeic-tips/writing.jpg',
    order: 9,
    is_published: true,
  },
];

export async function seedToeicTips(uri: string, logger = console) {
  const client = new MongoClient(uri);
  try {
    await client.connect();
    logger.log(' Connected to MongoDB (vocabulary_db) for TOEIC Tips seeding...');
    const db = client.db();
    const col = db.collection('toeic_tips');

    let upsertedCount = 0;
    for (const item of TOEIC_TIPS_DATA) {
      await col.updateOne(
        { title: item.title },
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

    logger.log(` Successfully seeded/upserted ${upsertedCount} comprehensive TOEIC Tips!`);
  } catch (err: any) {
    logger.error('❌ Error seeding TOEIC Tips:', err);
    throw err;
  } finally {
    await client.close();
  }
}


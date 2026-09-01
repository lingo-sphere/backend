export const INIT_TOEIC_EXAMS = [
  {
    _id: "665000000000000000000001",
    title: "ETS 2024 TOEIC Official Practice Test #01",
    slug: "ets-2024-toeic-official-practice-test-01",
    description: "Bộ đề thi thử chuẩn cấu trúc ETS 2024 gồm đầy đủ 200 câu hỏi (Part 1 - 7) kèm audio chuẩn giọng đọc Mỹ, Anh, Úc, Canada.",
    exam_type: "FULL_TEST",
    duration_minutes: 120,
    total_questions: 200,
    audio_full_url: "https://pub-a794580bc6064b75aa0f30b3543e24ca.r2.dev/toeic/audio_test_01.mp3",
    is_published: true,
    attempts_count: 1420,
    parts: [
      {
        part_number: 1,
        title: "Part 1: Photographs",
        question_count: 6,
        questions: [
          {
            question_number: 1,
            image_url: "https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=600",
            audio_url: "https://pub-a794580bc6064b75aa0f30b3543e24ca.r2.dev/toeic/q1.mp3",
            options: [
              { key: "A", text: "They are shaking hands in an office." },
              { key: "B", text: "They are looking at a laptop together." },
              { key: "C", text: "They are walking outside a building." },
              { key: "D", text: "They are writing on a whiteboard." },
            ],
            correct_answer: "B",
            explanation: "Trong hình ảnh, các đồng nghiệp đang cùng nhau nhìn vào màn hình máy tính xách tay (looking at a laptop together).",
          },
        ],
      },
      {
        part_number: 5,
        title: "Part 5: Incomplete Sentences",
        question_count: 30,
        questions: [
          {
            question_number: 101,
            question_text: "Ms. Tanaka requested that all department managers submit their quarterly budgets _______ Friday afternoon.",
            options: [
              { key: "A", text: "by" },
              { key: "B", text: "at" },
              { key: "C", text: "on" },
              { key: "D", text: "to" },
            ],
            correct_answer: "A",
            explanation: "Giới từ 'by' được sử dụng để chỉ hạn chót (deadline) trước một thời điểm cụ thể ('by Friday afternoon' = trước hoặc chậm nhất vào chiều thứ Sáu).",
          },
        ],
      },
    ],
  },
];

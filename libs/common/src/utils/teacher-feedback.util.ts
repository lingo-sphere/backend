export const TEACHER_FEEDBACK_CATALOG = [
  { code: 'sentence_structure', label: 'Sai cấu trúc câu', criteria: ['grammatical_accuracy'], comment: 'Cần sửa cấu trúc câu để diễn đạt rõ và đúng ngữ pháp.' },
  { code: 'verb_tense', label: 'Sai thì động từ', criteria: ['grammatical_accuracy'], comment: 'Cần dùng thì động từ nhất quán và phù hợp ngữ cảnh.' },
  { code: 'subject_verb_agreement', label: 'Sai hòa hợp chủ ngữ–động từ', criteria: ['grammatical_accuracy'], comment: 'Cần kiểm tra sự hòa hợp giữa chủ ngữ và động từ.' },
  { code: 'word_order', label: 'Sai trật tự từ', criteria: ['grammatical_accuracy'], comment: 'Cần điều chỉnh trật tự từ trong câu.' },
  { code: 'word_choice', label: 'Dùng từ chưa đúng', criteria: ['lexical_resource'], comment: 'Một số từ hoặc cụm từ chưa phù hợp nghĩa và ngữ cảnh.' },
  { code: 'repeated_words', label: 'Lặp từ nhiều', criteria: ['lexical_resource'], comment: 'Cần hạn chế lặp từ và diễn đạt đa dạng hơn.' },
  { code: 'unclear_organization', label: 'Ý sắp xếp chưa rõ', criteria: ['coherence', 'naturalness'], comment: 'Cần sắp xếp ý theo trình tự rõ ràng để người nghe hoặc người đọc dễ theo dõi.' },
  { code: 'weak_linking', label: 'Thiếu liên kết ý', criteria: ['coherence', 'naturalness'], comment: 'Cần nối các ý và câu chặt chẽ hơn.' },
  { code: 'unnatural_expression', label: 'Diễn đạt chưa tự nhiên', criteria: ['naturalness'], comment: 'Một số cách diễn đạt cần điều chỉnh để tự nhiên hơn.' },
  { code: 'inappropriate_register', label: 'Văn phong chưa phù hợp', criteria: ['register'], comment: 'Cần điều chỉnh văn phong cho phù hợp người nhận và mục đích giao tiếp.' },
  { code: 'pronunciation', label: 'Phát âm chưa rõ', criteria: ['pronunciation'], comment: 'Cần luyện các âm chưa rõ được xác nhận khi nghe bản thu gốc.' },
  { code: 'stress_intonation', label: 'Trọng âm/ngữ điệu chưa phù hợp', criteria: ['pronunciation'], comment: 'Cần cải thiện trọng âm và ngữ điệu theo các vị trí giáo viên xác nhận trong bản thu.' },
  { code: 'fluency', label: 'Ngập ngừng/ngắt nghỉ nhiều', criteria: ['fluency'], comment: 'Cần luyện nhịp nói và cách ngắt nghỉ để diễn đạt liền mạch hơn.' },
] as const;
export function teacherFeedbackOptions(applicable: readonly string[]) {
  return TEACHER_FEEDBACK_CATALOG.filter(item => item.criteria.some(key => applicable.includes(key)));
}

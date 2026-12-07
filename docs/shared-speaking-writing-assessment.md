# Đánh giá Speaking/Writing dùng chung — v2

Practice và kiểm tra khóa học dùng cùng nhánh AI chuyên biệt. Nguồn `PRACTICE`/`COURSE` dùng để lưu vết; không quyết định một rubric khác nhau. Speaking dùng audio thực tế, Writing dùng văn bản đã trích xuất. Không có nhánh tự tạo điểm Speaking khi AI lỗi.

## Quy tắc điểm

- `speaking-v2`: mặc định AI trả điểm tổng theo nhiệm vụ và phản hồi chẩn đoán. Backend kiểm tra đầu ra; không lấy điểm từ client, không áp dụng công thức WPM hay tỷ lệ khớp văn bản để thay điểm AI. Riêng bài Practice có rubric tùy chỉnh tổng 100, backend áp dụng trọng số lên tiêu chí AI có thể đánh giá, giữ điểm gốc trong `ai_overall_score` và lưu chính sách đã áp dụng. `overall_score` vẫn là phần trăm; `raw_score/max_score` thể hiện điểm bài. Xem [thiết lập Speaking](speaking-settings.md). Bài kiểm tra khóa học không thay đổi công thức.
- AI lỗi/timeout/quota hoặc JSON sai: chưa có điểm. Audio không giải mã được không được chuyển sang chấm transcript. Điểm 0 hợp lệ được giữ nguyên.
- Practical Speaking dùng thang nội bộ 0–100. Rubric tham chiếu TOEIC lưu điểm nhiệm vụ nguyên 0–3 hoặc 0–5 và thang gốc. Phần trăm hiển thị của band không phải điểm TOEIC 0–200.
- Writing tiếp tục dùng `writing-v2`: Practical tính điểm theo rubric đã xác định, TOEIC dùng band theo nhiệm vụ; điểm chẩn đoán và điểm nhiệm vụ độc lập.
- Đọc/lặp lại/shadowing có thể để ngữ pháp và từ vựng `null` (không áp dụng), không tự tạo điểm đánh giá khả năng sáng tạo ngôn ngữ.
- Không dùng quy tắc dưới 15 từ tự nhận 15 điểm; yêu cầu độ dài phụ thuộc dạng bài.

## Khóa học

`POST /progress/courses/:courseId/modules/:moduleId/session/start` tạo/khôi phục phiên thi. Server lấy đề, đáp án, rubric, thời gian, điểm đạt và thứ tự chương từ dữ liệu khóa học; đóng băng snapshot theo phiên. Đề trả về client không có đáp án hay bài mẫu dùng chấm.

Nộp Nói/Viết kèm `session_id`. Server lưu nội dung trước khi gọi AI. Khóa duy nhất `(user_id, session_id, skill)` bảo đảm retry cùng bài, không tạo lượt mới. Nội dung mới sau hết giờ bị từ chối; retry bài đã nộp vẫn được phép. Khi retry, nội dung request mới không thay bài đã khóa.

Trạng thái bài kỹ năng: `PENDING → PROCESSING → AI_GRADED` hoặc `GRADING_FAILED`, điểm lỗi bằng `null`. Chỉ bài chấm hợp lệ có sự kiện hoàn thành. Phúc khảo lưu cả điểm AI, điểm giáo viên và lịch sử; cập nhật điểm kỹ năng, kết quả tổng và lượt thi tương ứng.

Khi nộp tổng, đáp án quiz được khóa dù AI đang lỗi. Phiên `AWAITING_GRADING` chưa có điểm tổng, chưa xét đạt, chưa cập nhật hoàn thành hoặc XP bài thi. Sau khi chấm lại kỹ năng, nộp/cập nhật kết quả tổng trên cùng phiên. Các lời gọi lặp lại trả kết quả đã lưu. Không ghép best score từ phiên khác.

Mặc định bài 4 kỹ năng có trọng số bằng nhau. `assessment_config.weights` và `minimum_scores` cho phép cấu hình. Đây là quy định nội bộ, không phải quy tắc đỗ/trượt hoặc phép quy đổi của ETS. Bài 2 kỹ năng vẫn dùng tỷ lệ đúng toàn bài theo hành vi cũ.

## Soạn đề

Admin có trường cấu hình dạng bài, chuẩn chấm, CEFR mục tiêu, giới hạn từ, yêu cầu nội dung, từ khóa và trọng số/điểm tối thiểu từng kỹ năng. Cấu hình dùng cho final test đặt trên Course, cho challenge/post-mini đặt trên CourseModule, trường `assessment_config`.

Ví dụ cấu hình:

```json
{
  "speaking": { "exercise_type": "OPINION_RESPONSE", "grading_standard": "PRACTICAL", "cefr_level": "B1" },
  "writing": { "exercise_type": "WRITE_EMAIL", "grading_standard": "PRACTICAL", "writing_level": "B1", "task_requirements": ["Confirm the meeting time", "Ask for the agenda"] },
  "weights": { "LISTENING": 25, "READING": 25, "SPEAKING": 25, "WRITING": 25 },
  "minimum_scores": { "SPEAKING": 40, "WRITING": 40 }
}
```

Đề cũ chưa cấu hình mặc định là Practical nêu quan điểm, không tự suy đoán từ văn bản. Giáo viên cần chọn lại đúng dạng. Bài 4 kỹ năng thiếu đề Nói/Viết hoặc thiếu câu Nghe/Đọc sẽ bị từ chối mở phiên và có thông báo để sửa đề. Câu hỏi có `skill_type`; nếu thiếu thì audio riêng của câu gợi ý Listening, còn lại Reading. Với đề dùng audio chung cần gán `skill_type` rõ ràng.

Tranh và bảng thông tin cần có ngữ cảnh đủ để chấm trong đề/cấu hình; tài liệu đính kèm để học viên xem không tự trở thành nội dung AI đã đọc. Writing học viên nhận TXT/MD hoặc nhập trực tiếp; PDF/DOCX chưa có parser nên không nhận dạng giả bằng `readAsText`.

## Lưu bài và dữ liệu cũ

- Practice Speaking giữ request chưa chấm ở `speaking_grading_requests`, ngoài các collection điểm/analytics. Retry cùng `request_id` dùng bài và snapshot cũ. Chỉ tạo SpeakingAttempt/SpeakingAnalysis sau khi AI hợp lệ. Ghi âm upload sau khi có kết quả AI; khi kho media lỗi vẫn giữ audio trong bài nộp.
- Web lưu nháp bằng IndexedDB, mobile lưu nháp bài kiểm tra bằng AsyncStorage. Chuyển tab không unmount bài kỹ năng trên web. Nội dung Nói/Viết đã nộp cũng được giữ tại server để retry.
- Lịch sử v2 mang `grading_version`; điểm cũ giữ nguyên, hiển thị phiên bản cũ. Best attempt và hồ sơ điểm Speaking v2 chỉ so sánh bài cùng phiên bản; lịch sử cũ vẫn xem được. Không tự chấm lại dữ liệu cũ. Thống kê tích lũy chung từ trước v2 không phải tập dữ liệu đã được hiệu chuẩn lại.
- Điểm khóa học không còn tự nhân với điểm mục tiêu để ghi vào hồ sơ TOEIC.

## Kiểm chứng

```powershell
npx jest --runInBand --runTestsByPath libs/common/src/utils/speaking-grading.spec.ts libs/common/src/utils/writing-grading.spec.ts apps/progress-service/src/services/course-assessment.spec.ts apps/progress-service/src/services/skill-grading.integration.spec.ts apps/practice-service/src/modules/core/services/writing-grading.integration.spec.ts
```

Kiểm thử trình duyệt: `frontend-web/tests/course-assessment.test.cjs`, đặt `ASSESSMENT_WEB_URL`, `ASSESSMENT_PLAYWRIGHT_MODULE`, tùy chọn `ASSESSMENT_BROWSER_EXECUTABLE` rồi chạy `node --test tests/course-assessment.test.cjs`.

Kiểm thử sử dụng AI giả lập và MongoDB tách biệt, không khẳng định độ chính xác của model thật. Trước khi dùng điểm làm quyết định quan trọng, cần bộ bài giáo viên chấm độc lập theo dạng bài/trình độ, gồm bài ngắn, lạc đề, im lặng, nhiều accent và chất lượng mic. Đo sai lệch điểm, mức đồng thuận band, độ ổn định khi chấm lại và rà soát các trường hợp AI từ chối. Chưa có bộ chuẩn giáo viên thực tế trong repo.

## Tài liệu nghiệp vụ

- [ETS Examinee Handbook — Speaking and Writing](https://www.ets.org/content/dam/ets-org/fr/pdfs/toeic/toeic-speaking-writing-examinee-handbook.pdf)
- [IIBC — TOEIC S&W format and evaluation criteria](https://www.iibc-global.org/english/toeic/test/sw/about/format.html)
- [ETS — Speaking and Writing scores reported separately](https://www.ets.org/toeic/about/faq/product-specific-faq/toeic-speaking-writing.html)

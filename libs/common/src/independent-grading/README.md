# Chấm độc lập và đồng thuận giáo viên — v2

Cập nhật ngày 04/12/2026. Áp dụng cho luyện tập Speaking/Writing, bài kỹ năng trong khóa học và phần câu hỏi khách quan của bài kiểm tra khóa học.

## Quyền nhận bài và tính độc lập

- Mọi tài khoản INSTRUCTOR hoặc ADMIN được nhận bài chấm độc lập, kể cả không phải tác giả khóa học. Quyền sửa khóa học và các thao tác cũ vẫn giữ phân quyền riêng.
- Tab mặc định chỉ trả đề gốc, bài làm/audio/ảnh gốc và rubric cố định. Không trả điểm, nhận xét, bản sửa, ASR của AI, danh tính học viên hoặc phiếu người khác.
- Mỗi tài khoản chỉ nộp một phiếu cho một nguồn bài. Phải xác nhận đã xem/nghe bằng chứng gốc và khai báo chưa xem kết quả AI. Sau nộp được xem AI cùng phiếu của mình; sau chốt được xem đối chiếu toàn bộ.
- Người khai báo đã xem AI được loại khỏi danh sách người chấm bài đó. Backend kiểm soát cả các đường dẫn xem/sửa điểm cũ; không chỉ ẩn giao diện.
- `AI_HIDDEN_SELF_DECLARED` mô tả điều kiện giao diện và lời khai của giáo viên. Không chứng minh được người đó chưa từng biết điểm qua bên ngoài, có chuyên môn đã hiệu chuẩn hay độc lập về mặt nghiên cứu. Không tự coi phiếu phúc khảo lịch sử là phiếu chấm mù.

## Vòng đời và nhận bài đồng thời

`OPEN (0 phiếu) → IN_PROGRESS (1 phiếu) → FINALIZED`, hoặc `ADJUDICATION_REQUIRED (2 phiếu bất đồng) → FINALIZED (3 phiếu)`.

Hai chỗ nhận bài ban đầu; khi cần trọng tài chỉ mở một chỗ cho người thứ ba chưa chấm. Chỗ nhận bài có thời hạn 20 phút, được gia hạn khi đang mở phiếu. Token riêng ngăn tab cũ giải phóng chỗ của tab mới. Các lần nộp đồng thời dùng cập nhật nguyên tử theo revision, reviewer và trạng thái; không có phiếu thứ tư. Phiếu đầu chưa thay đổi điểm học viên. FINALIZED khóa vĩnh viễn và chặn luồng sửa điểm cũ.

## Đồng thuận trên thang 100

- Hai phiếu chênh không quá 10 điểm, không mâu thuẫn giữa nhóm ON_TASK/PARTIAL và OFF_TOPIC/UNGRADABLE: làm tròn trung bình; nhãn kết luận chọn mức nghiêm hơn.
- Chênh trên 10 hoặc mâu thuẫn nhóm kết luận: cần GV3.
- Ba phiếu: lấy trung bình cặp gần nhau nhất; nếu có nhiều cặp gần bằng nhau, lấy trung vị. Nhãn lấy đa số. Nếu cả ba nhãn khác nhau: chọn nhãn nghiêm hơn của cặp được chọn; trường hợp hòa khoảng cách lấy nhãn của phiếu trung vị, có thứ tự cố định để xử lý hòa.
- Kết luận cuối OFF_TOPIC/UNGRADABLE buộc điểm 0; PARTIAL áp lại trần 79 khi chính sách bật. Lưu cả điểm trước áp chính sách, phương pháp, phiếu được chọn và nhận xét gốc.
- Điểm nội bộ 100 và chuyển đổi về thang nguồn không phải bằng chứng hiệu chuẩn TOEIC chính thức.

## Rubric và dữ liệu thiếu

Rubric `independent-fixed-v2` không lấy điểm hoặc tiêu chí từ phản hồi AI. Writing hiển thị sáu tiêu chí; trọng số khác nhau giữa email và dạng mô tả/ý kiến. Speaking tự do dùng sáu tiêu chí; dạng đọc/lặp lại/shadowing dùng phát âm 50%, trôi chảy 30%, thực hiện nhiệm vụ 20%, các mục không áp dụng vẫn được nhận diện rõ.

Checklist dựa trên yêu cầu gốc. Reading aloud và các dạng có văn bản chuẩn cần tỷ lệ bao phủ 0–100; hội thoại có mục kiểm từng lượt USER. Trích dẫn Writing phải có trong bài gốc. Bằng chứng Speaking do giáo viên nghe và nhập, không coi ASR là lời nói chính xác tuyệt đối.

Đề gốc thiếu: hiển thị form cố định nhưng khóa nộp, chưa tạo lượt nhận bài. Có thể khôi phục từ đề hiện tại nếu bài cũ còn liên kết, có cảnh báo rõ đây không phải snapshot lịch sử. Không tự chế đề để cho phép chấm.

Phân biệt bài cố ý để trống/vô nghĩa đã được lưu với dữ liệu thất lạc. Lỗi kỹ thuật audio (`TECHNICAL_AUDIO`) khóa nộp để sửa bằng chứng, không tự chấm học viên 0. Bài thực sự trống/vô nghĩa (`EMPTY_OR_MEANINGLESS`) có thể chấm UNGRADABLE. Bài kiểm tra chỉ chứa bài con Speaking/Writing đóng vai trò trang điều hướng, không tạo thêm một phiếu cha trùng điểm; phần khách quan có câu hỏi mới có phiếu riêng.

## Hàng đợi ưu tiên

Backend lọc FINALIZED, người đã nộp phiếu và người đã khai báo xem AI trước khi trả dữ liệu. Thứ tự:

1. ADJUDICATION_REQUIRED, dành cho người chưa chấm.
2. IN_PROGRESS có `abs(GV1 - AI) > 10` hoặc khác nhãn kết luận: badge trung tính “Ưu tiên kiểm tra”.
3. IN_PROGRESS còn lại để hoàn tất cặp phiếu.
4. OPEN: bài có khiếu nại/bài kiểm tra khóa học trước luyện tập; trong cùng mức xếp bài chờ lâu trước.

Cờ chênh lệch và điểm nền AI chỉ lưu phía server; không trả điểm AI/GV1 trước nộp. Tuy nhiên chính việc ưu tiên theo bất đồng AI có thể làm mẫu nghiên cứu thiên lệch. Khi báo cáo cần tách mẫu hàng đợi có chủ đích với mẫu ngẫu nhiên và mô tả quy trình lấy mẫu.

## Lưu trữ và đồng bộ điểm

`independent_grading_cases` là nguồn chuẩn: một document cho mỗi `source_key`, chứa phiếu bất biến, rubric đóng băng, leases, người bị loại, AI baseline riêng, consensus và trạng thái giao kết quả. `independent_teacher_assessments` là bản chiếu kiểm toán từng giáo viên; có thể sửa lại bản chiếu từ phiếu chuẩn khi lỗi lưu riêng lẻ.

Kết quả đã chốt được giao qua trạng thái PENDING/APPLIED lưu bền; worker thử lại mỗi 15 giây, lease 60 giây và token chống worker cũ xác nhận nhầm. Sau khởi động lại tiếp tục PENDING. Không cần gọi lại AI. Chưa APPLIED thì có thể có độ trễ giữa trạng thái chốt và điểm chính thức; phần đối chiếu hiển thị riêng điểm chính thức.

Practice cập nhật kết quả, lịch sử, profile và thông báo trong MongoDB transaction; yêu cầu chấm lỗi có thể tạo kết quả giáo viên từ bài gốc. Canonical source key giữ nguyên khi chuyển yêu cầu lỗi thành kết quả, tránh mở vòng chấm thứ hai. Không tăng lượt làm hoặc XP do chấm lại. Cần MongoDB replica set hỗ trợ transaction.

Khóa học lưu riêng điểm AI gốc, điểm giáo viên, tổng hợp đồng thuận. Cập nhật kỹ năng, tổng điểm, Đạt/Chưa đạt và tiến độ qua luồng hiện có; khóa làm mới theo session ngăn ghi đè khi nhiều bài con chốt đồng thời. Phần khách quan tổng hợp quyết định từng câu theo cặp/trung vị được chọn rồi tính lại Reading/Listening, giữ nguyên điểm Speaking/Writing đang có.

## API

- Practice: `/practice/admin/submissions/:skill/:id/independent/:action`.
- Hàng đợi practice: `/practice/admin/independent-queue`.
- Kỹ năng khóa học: `/progress/teacher/independent/submissions/:id/:action`.
- Phần khách quan: `/progress/teacher/independent/courses/:courseId/sessions/:id/:action`.
- Hàng đợi khóa học toàn hệ thống: `/progress/teacher/independent/queue`.

Các action gồm open, submit, comparison, exposure, decline, release; preview dành cho nguồn hỗ trợ tính điểm rubric. Nộp phiếu cần source_hash, lease_token, feedback, evidence_confirmed và prior_ai_exposure=false. Vai trò và tài khoản lấy từ ngữ cảnh xác thực gateway, không lấy từ tài khoản do client tự khai.

## Triển khai và kiểm thử

Cập nhật api-gateway, practice-service, progress-service và frontend-admin cùng đợt. Không có migration tự đổi điểm học viên lịch sử. Nếu production tắt autoIndex, tạo index theo schema trước khi bật tính năng: unique source_key của case và unique (source_key, reviewer_id) của audit, trong database tương ứng từng service. Kiểm tra cấu hình replica set cho transaction practice. Không chỉnh sửa trực tiếp phiếu hoặc gỡ khóa FINALIZED để chấm lại.

Kiểm thử ngày 04/12/2026: 58 test đạt trong 5 suite, gồm MongoDB thật tạm thời/replica set, cạnh tranh nhận/nộp, đồng thuận, hàng đợi, khôi phục giao kết quả, giữ AI gốc, bài trống, đồng bộ điểm khóa học và quyền giáo viên toàn hệ thống. TypeScript practice/progress/api-gateway đạt. QA giao diện dùng server fixture cục bộ, kiểm tra ẩn điểm trước nộp, chỉ xem phiếu mình trước chốt, thứ tự ưu tiên, khóa bài và mobile 390px. Không gọi AI trả phí hoặc thay đổi bài học viên thật trong kiểm thử.

Lệnh kiểm thử:

```powershell
npx jest --runInBand --runTestsByPath libs/common/src/independent-grading/independent-grading.spec.ts apps/progress-service/src/services/independent-consensus.integration.spec.ts apps/practice-service/src/modules/core/services/independent-consensus.integration.spec.ts apps/progress-service/src/services/course-teacher-queue.integration.spec.ts libs/common/src/utils/teacher-speaking-rubric.spec.ts
```

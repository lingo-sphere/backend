# Giáo viên chấm độc lập — một giáo viên

Cập nhật 04/12/2026. Áp dụng cho luyện tập Speaking/Writing, phần kỹ năng và trắc nghiệm trong bài kiểm tra khóa học.

## Quy trình hiện tại

`OPEN → IN_PROGRESS (một giáo viên nhận bài) → FINALIZED (giáo viên nộp và chốt điểm)`.

- Mọi INSTRUCTOR/ADMIN được nhận bài độc lập. Quyền sửa nội dung khóa học không thay đổi.
- Mỗi bài chỉ có một suất chấm đang hoạt động, hạn 20 phút và gia hạn khi mở phiếu. Revision và token ngăn nhận trùng, nộp trùng hoặc tab cũ trả suất của tab mới.
- Phiếu đã nộp chốt điểm ngay bằng kết quả tính từ rubric của giáo viên khi chênh lệch không vượt ngưỡng lớn. Không đợi người thứ hai, không lấy trung bình và không yêu cầu trọng tài.
- **Cổng nhắc rà soát khi chênh lệch lớn (Option A)**: Khi độ lệch giữa giáo viên và AI vượt ngưỡng lớn (`> 15` điểm trên thang 100 cho Practical/Objective, `> 1` bậc raw cho TOEIC thang 0–3/0–5, hoặc ngược hẳn kết luận đáp ứng đề `ON_TASK` ↔ `OFF_TOPIC`/`UNGRADABLE`), lần bấm nộp đầu tiên không chốt ngay mà trả `recheck_required: true` kèm `recheck_token`, danh sách mục/tiêu chí/câu hỏi lệch trọng tâm `flagged_areas` để giáo viên nhảy thẳng tới đúng chỗ cần rà soát (tuyệt đối không lộ điểm AI hay hướng lệch để bảo toàn chấm mù) và tự động gia hạn suất chấm 20 phút. Giáo viên kiểm tra lại các mục được đánh dấu để chỉnh sửa phiếu hoặc tick xác nhận kèm lý do rà soát (tối thiểu 10 ký tự) để chốt lần cuối. Sau khi chốt, tab Đối chiếu AI hiển thị chi tiết chênh lệch từng tiêu chí `criteria_comparison` cùng dấu vết rà soát `discrepancy_recheck`; các bài lệch lớn từ 1 giáo viên được tự động đặt `is_active: false` ở `calibration_anchors` để tránh kéo lệch AI.
- Sau chốt, bài bị khóa để tránh ghi đè qua các API cũ. Tab AI dùng để đối chiếu kết quả sau chấm.
- Hàng đợi: bài chính bạn đang chấm, bài có khiếu nại, kiểm tra khóa học, luyện tập; cùng nhóm xếp bài chờ lâu trước. Ẩn bài đã chốt, bài người khác đang giữ suất và bài người chấm đã tiếp xúc AI.

## Người đang chấm và chế độ chỉ xem

Danh sách Speaking/Writing và kiểm tra khóa học trả `grading_claims`: mã/tên giáo viên từ tài khoản xác thực, thời hạn suất và cờ `is_mine`; không trả token giữ suất. Phiên khóa học tổng hợp cả suất của các phần con. Suất hết hạn không được hiển thị; UI tải lại danh sách mỗi 15 giây.

Khi bài đang được một giáo viên khác giữ suất, người mở bài vẫn được xem đề, bài làm/audio và tab AI. Người giữ suất tiếp tục bị ẩn AI trước khi nộp. Người chỉ xem không thấy bản nháp đánh giá của giáo viên đang chấm, không có form/nút lưu; API chặn preview, nộp phiếu và các đường sửa điểm cũ. Xem AI không trả hoặc thay đổi suất của người đang chấm.

Chế độ chỉ xem được lưu bằng `read_only` ở bản ghi kiểm toán và `view_only_reviewers` ở case, để refresh hoặc mất bản chiếu audit không tự chiếm suất khi người giữ suất hết hạn. Khi thực sự mở AI, hệ thống ghi nhận `ai_viewed`; người đã xem không được dùng làm người chấm mù của bài đó. Việc mở bài gốc ở chế độ chỉ xem chưa được ghi là đã xem AI.

## Phiếu không có AI

API trả danh sách trường cho phép: đề, ảnh/audio gốc, bài làm và rubric snapshot dùng chung với AI. Không trả điểm/nhận xét/bản sửa của AI, ASR, đáp án mẫu hoặc danh tính học viên. Điểm, kết luận và nhận xét trong form bắt đầu trống.

### Một rubric cho AI và người chấm

Kết quả AI mới lưu `rubric_snapshot` theo `assessment-rubric-v1`: tiêu chí, trọng số gốc và trọng số hiển thị, tiêu chí không áp dụng, chuẩn Practical/TOEIC, band, checklist và ngữ cảnh policy (gồm cap của bài khóa học). AI và người chấm cùng dùng bộ dựng snapshot, hàm weighted score và hàm áp policy. Người chấm tự nhập điểm/dẫn chứng; không kế thừa kết luận hoặc điểm AI.

Phiếu độc lập, phúc khảo luyện tập và phần kỹ năng khóa học ưu tiên snapshot này thay cho cấu hình hiện tại. Writing lịch sử đã lưu profile có thể khôi phục từ chính profile đó. Bài chỉ có snapshot đề được dựng lại theo helper chung và kiểm tra điểm trước policy khi có; bài đọc lịch sử còn naturalness hoặc không khớp phép tính sẽ bị chặn để khôi phục rubric gốc. Không lấy bài tập đang chỉnh sửa thay snapshot đã mất.

Đọc/nhại dùng điểm đáp ứng đề làm tỷ lệ hoàn thành văn bản và cap, không nhập thêm tỷ lệ thứ hai khác nghĩa. Audio lỗi kỹ thuật vẫn cần khôi phục, không chốt 0 cho học viên. TOEIC giữ holistic/band và thang tác vụ gốc.

Case FINALIZED giữ rubric và quyết định cũ. Case chưa chốt dùng `independent-fixed-v2` chỉ đổi sang rubric dùng chung nếu hash đề/bài làm/audio cũ vẫn khớp; snapshot, phiếu và trạng thái cũ được ghi vào `legacy_history`, suất cũ được hủy. Người chấm cần mở lại form và nhập phiếu theo rubric mới; tab cũ không thể lưu bằng hash/token cũ. Không tự tính lại các phiếu đã chốt để làm dữ liệu nghiên cứu trông đồng nhất.

Giáo viên nghe/đọc bài gốc, đánh giá từng tiêu chí và yêu cầu, nhập nhận xét và xác nhận chưa xem AI. Backend tính lại điểm và kiểm tra dẫn chứng Writing thuộc bài gốc. Với Speaking, dẫn chứng do người chấm nghe và nhập. Lỗi audio hoặc mất đề khóa nộp để khôi phục, không tự cho 0; bài thực sự trống đã lưu có thể nhận UNGRADABLE.

Người đang giữ suất chỉ được mở đối chiếu AI sau khi nộp. Người khác được mở AI trong chế độ chỉ xem như mô tả ở trên. Nếu người chấm khai đã xem AI, suất được trả và không dùng phiếu đó làm dữ liệu chấm mù. `AI_HIDDEN_SELF_DECLARED` chỉ mô tả giao diện và lời khai của người chấm, không chứng minh tính độc lập ngoài hệ thống. Phúc khảo đã xem AI không được tự chuyển thành bằng chứng chấm độc lập.

## Đồng bộ và lịch sử

Một quyết định `method=SINGLE_TEACHER`, `version=single-teacher-v1`, `score_source=TEACHER_INDEPENDENT`. Điểm và nhận xét AI gốc vẫn được lưu riêng.

Giữ các tên trường lưu trữ cũ `votes`, `consensus`, `teacher_consensus_summary`, `objective_consensus_by_skill` và giá trị lịch sử `TEACHER_CONSENSUS` để đọc dữ liệu đã có. Đây là tương thích dữ liệu; luồng mới luôn chỉ tạo một phiếu, không chạy thuật toán nhiều người chấm.

Bài cũ chưa chốt được chuyển khi mở hoặc tải hàng đợi: lưu đầy đủ phiếu và trạng thái trước đó vào `legacy_history`, hủy các suất cũ và về OPEN. Không tự chọn điểm cũ để chốt. Một giáo viên phải đọc bài, nhập phiếu và xác nhận lại. Kết quả FINALIZED lịch sử giữ nguyên, không tự tính lại hoặc xóa.

Kết quả giao qua trạng thái bền PENDING/APPLIED, worker thử lại mỗi 15 giây với khóa/token. Lỗi đồng bộ không làm mất phiếu hoặc đòi thêm giáo viên. UI hiển thị riêng việc phiếu đã lưu và việc điểm đã đồng bộ.

Practice dùng MongoDB transaction để cập nhật điểm, lịch sử, profile và thông báo; yêu cầu AI chấm lỗi được chấm từ bài nộp gốc, không tạo trùng lượt. Khóa học cập nhật kỹ năng, tổng điểm, đạt/chưa đạt và tiến độ; khóa theo session ngăn ghi đè khi nhiều phần kết thúc đồng thời. Phần trắc nghiệm dùng đánh giá đúng/sai từng câu của giáo viên để tính Reading/Listening. Trang cha không có trắc nghiệm chỉ điều hướng các phần, không tạo phiếu tổng trùng lặp.

## Triển khai và xác minh

Cập nhật practice-service, progress-service và frontend-admin cùng đợt; biên dịch kiểm tra api-gateway. Không cần gọi AI hoặc sửa bài thật để kiểm thử. MongoDB của practice cần replica set để hỗ trợ transaction. Giữ unique index `source_key` và `(source_key, reviewer_id)`; index chênh lệch AI cũ không còn được sử dụng.

```powershell
npx jest --runInBand --runTestsByPath libs/common/src/independent-grading/independent-grading.spec.ts apps/progress-service/src/services/independent-decision.integration.spec.ts apps/practice-service/src/modules/core/services/independent-decision.integration.spec.ts apps/progress-service/src/services/course-teacher-queue.integration.spec.ts libs/common/src/utils/teacher-speaking-rubric.spec.ts
```

Các test bao phủ một người chốt ngay, tranh chấp nhận/nộp, chống lộ AI, dữ liệu thiếu, lưu bài trống, chuyển bài cũ đang chờ, giữ lịch sử đã chốt, retry đồng bộ, điểm/tiến độ khóa học và quyền giáo viên.

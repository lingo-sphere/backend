# Log hiệu suất và kiểm chứng AI cho NCKH

Triển khai ngày 03/12/2026. Phiên bản dữ liệu: `ai-evidence-v1`.

## Vị trí sử dụng

Admin → Cài đặt → AI → **Hiệu suất & kiểm chứng AI**. Bảng quota và bảng Azure cũ vẫn phục vụ đối chiếu riêng. Các API đọc/xuất và nhập đối chứng tại gateway yêu cầu quyền ADMIN; API ghi từ các service được bảo vệ bằng InternalSecretGuard.

API: GET `/ai/admin/performance-logs`; POST `/ai/admin/performance-logs/:executionId/review`. Các bộ lọc gồm khoảng ngày ISO8601 có múi giờ, scope, source_service, skill, operation, status và mã liên kết/phiên bản. `export=1` lấy toàn bộ mẫu khớp trong giới hạn 10.000 dòng, không chỉ trang đang xem. Vượt giới hạn sẽ có `truncated=true`; chia nhỏ khoảng ngày để xuất đủ.

## Phạm vi đo và độ phủ

| Nguồn | Hoạt động được ghi |
|---|---|
| Practice Grammar | Nộp phiên và chấm theo đáp án; không giả lập một lượt AI |
| Practice Listening | Nộp phiên nghe chung, Part 1–4, dictation và luồng dictation cũ; chấm theo đáp án được ghi `ai_called=false` nếu không gọi AI |
| Practice Reading | Nộp bài theo đáp án và worker giải thích lỗi bằng AI |
| Practice Writing | Lượt worker chấm thực tế, gọi AI, kiểm chứng, chuẩn bị ảnh |
| Practice Speaking | Lượt chấm thực tế, lưu/lấy audio, Azure, model ngôn ngữ, lần sửa kết quả mâu thuẫn và provider dự phòng |
| Course | Challenge/post-mini/final trắc nghiệm; worker Speaking/Writing; AI giải thích lỗi; giáo viên duyệt điểm |
| Exam | Luồng nộp/chấm và từng yêu cầu AI Speaking/Writing đi qua AI service |
| AI service | Mỗi POST evaluate/explain-test-errors, kể cả dùng cache, quota bị từ chối trong handler, lỗi/timeout và kiểm chứng thất bại |

`AI_REQUEST` đo xử lý tại AI service. `WORKFLOW` đo phương thức nghiệp vụ tại service nguồn. Hai scope có cùng trace_id khi service nguồn gọi AI: không cộng hai thời gian và không đếm hai hàng là hai bài độc lập. Mỗi execution_id là một lần thực thi, không phải một người học/bài tập duy nhất. Retry có bản ghi mới; lưu quota cũ không làm ghi đè log thực thi trước.

Thời gian WORKFLOW của worker không bao gồm thời gian đã nằm trong hàng đợi trước khi worker nhận việc, thời gian người học thu âm, upload từ thiết bị, polling UI hoặc tác vụ nền không được await. Không gọi đây là thời gian từ lúc người dùng bấm nộp đến lúc thấy kết quả. Provider queue và Azure queue trong lượt đang chạy được đo bằng stage riêng.

Mốc bắt đầu được lưu với RUNNING, sau đó kết thúc thành SUCCESS/FAILED/PARTIAL/DENIED/CANCELLED. RUNNING còn lại sau khi process bị ngắt không bị giả định là thất bại hay được gán thời gian bằng timeout; duration vẫn null. Tỷ lệ thành công dùng các lượt đã kết thúc làm mẫu số. HTTP từ chối ở tầng đăng nhập/quyền trước khi handler AI chạy không thuộc mẫu AI_REQUEST này.

## Định nghĩa số đo

- Duration/offset của trace và stage dùng đồng hồ đơn điệu `performance.now()` trong cùng process, tránh sai số trừ hai đồng hồ máy khác nhau. Thời điểm lịch dùng ISO8601 để lọc/đối chiếu, hiển thị UTC+7.
- Các stage gồm xử lý model, verification, HTTP thực gửi provider, chờ permit, Azure decode/recognition, chuẩn bị ảnh và lưu/lấy audio. Stage có parent_id; có thể lồng nhau hoặc chạy song song. Không cộng các stage để suy tổng wall time.
- Chi phí/token của COMPLETION được tổng hợp một lần, không cộng lại số liệu cấp HTTP. Có cờ `tokens_estimated` và `cost_estimated`; null là chưa có, khác số 0. Chi phí Azure tách trong nhật ký Azure, không giả vờ tổng chi phí LLM là hóa đơn toàn bộ hệ thống.
- Số HTTP provider ghi từng lần thực gửi, gồm lỗi 429/503 và các lần đổi model/key dự phòng; không ghi key, URL chứa key hay response body. Azure SDK được nhận diện bằng stage riêng, không gọi là HTTP của LLM.
- Input metrics gồm loại bài, chuẩn chấm, CEFR nếu có, số từ tách theo khoảng trắng, số audio/byte base64 hợp lệ và số câu cần giải thích. Task hash chỉ băm định nghĩa đề, không phải nội dung người học. Audio duration sau khi Azure giải mã được ghi riêng, không lấy thời lượng client làm số đo chuẩn.
- Source rubric/version/model được lưu khi có dữ liệu thực. Rubric trống dùng mặc định của phiên bản trong mã nguồn; không điền giả một rubric khác. Cache có dấu riêng và không tự mang số lần gọi provider của bản gốc sang lượt hiện tại.
- Lưu tối đa 160 stage/lượt; số stage vượt giới hạn được ghi `stages_dropped`. Không lưu audio, bài viết, transcript, câu hỏi đầy đủ hay credential vào collection log hiệu suất.

## Confidence và đối chứng

1. `confidence.asr_mean/asr_min` là chỉ báo nhận dạng từ Azure, trung bình/nhỏ nhất của các bản thu có dữ liệu trong lượt. Không có dữ liệu thì null; không coi 0.9 là xác suất AI chấm đúng 90%. Microsoft phân biệt điểm confidence của bộ nhận dạng với xác suất đúng được hiệu chuẩn: [Microsoft Speech confidence](https://learn.microsoft.com/en-us/uwp/api/windows.media.speechrecognition.speechrecognitionresult.rawconfidence?view=winrt-28000). Tham khảo chức năng đo phát âm: [Azure pronunciation assessment](https://learn.microsoft.com/azure/ai-services/speech-service/how-to-pronunciation-assessment).
2. `confidence.grading_probability` luôn null với lý do `NOT_CALIBRATED_AGAINST_TEACHERS`. Không yêu cầu model tự bịa một phần trăm tin cậy. Cờ kiểm chứng nhiệm vụ, cảnh báo transcript và nguồn số đo là bằng chứng riêng, không phải xác suất độ chính xác.
3. Duyệt/giữ/điều chỉnh điểm trong luồng giáo viên được lưu là cặp đánh giá có xem kết quả AI, `independent=false`. Chỉ tính MAE độc lập khi có đối chứng khai báo được chấm trước khi giáo viên xem AI.
4. Mở một lượt AI chấm thành công → **Nhập điểm giáo viên đối chứng**. Nhập điểm trên cùng bài gốc và cùng rubric, chuẩn hóa 0–100. Đánh dấu độc lập chỉ khi đã có quy trình chấm mù hoặc phiếu lập trước đó. Log ghi `REVIEWER_DECLARED_BLIND`, không khẳng định hệ thống tự xác minh việc chấm mù. Điểm này bổ sung minh chứng, không đổi điểm học tập.
5. Mỗi người nhập có một cặp cho mỗi execution_id; nhập lại cùng dữ liệu là idempotent, khác dữ liệu bị từ chối để tránh ghi đè minh chứng. Các giáo viên khác nhau có thể tạo nhiều cặp; chúng không tự trở thành các quan sát độc lập. Chọn scope WORKFLOW, operation TEACHER_REVIEW để xem nhóm đối chứng.

MAE = mean(|AI − GV|), RMSE = sqrt(mean((AI − GV)^2)), bias = mean(AI − GV). Bias dương biểu thị AI cho điểm cao hơn giáo viên trong mẫu được chọn. Không gọi tương quan là độ đồng thuận, không tính MAE của điểm raw TOEIC lẫn điểm Practical chưa chuẩn hóa. Cặp không độc lập có MAE mô tả riêng; không trộn vào MAE độc lập.

## Thống kê và cách viết trong bài báo

Mean, median và P90/P95/P99 dùng các duration hợp lệ. Percentile dùng nội suy tuyến tính trên mẫu đã sắp xếp. CI95 cho mean là x̄ ± t(0.975,n−1)·s/√n, cần ít nhất hai quan sát; dùng bảng t cho df≤30 và xấp xỉ bậc cao cho df lớn hơn. Đây là khoảng ước lượng trung bình độ trễ dưới giả định quan sát độc lập và điều kiện phân phối phù hợp, không phải confidence của một điểm AI. Mẫu nhỏ/lệch mạnh và nhiều lần thử cùng người/bài cần kiểm tra riêng hoặc phân tích theo cụm. Nguồn công thức: [NIST — Confidence limits for the mean](https://itl.nist.gov/div898/handbook/eda/section3/eda352.htm).

Quy trình thu minh chứng:

1. Chọn riêng nguồn, kỹ năng, loại hoạt động, scope và phiên bản prompt. Tách cache và lần gọi mới khi phân tích; có cờ trong dữ liệu xuất.
2. Lập ma trận bài tốt/trung bình/nhiều lỗi/lệch đề/đầu vào không thể chấm; ghi loại bài, số từ/thời lượng, số người học và số bài duy nhất. Giữ một bộ đối chứng không dùng để chỉnh prompt.
3. Giáo viên dùng cùng rubric chấm độc lập trước khi xem AI; nếu có nhiều giáo viên, lưu từng reviewer và kiểm tra độ đồng thuận giữa họ ở phân tích ngoài hệ thống.
4. Xuất JSON làm bản dữ liệu đầy đủ, CSV để phân tích. Manifest có bộ lọc, thời điểm xuất, phiên bản instrumentation, tổng mẫu, mẫu thống kê, giới hạn/truncation. Các định danh người/bài/nguồn/người nhập được giả danh HMAC; không gọi dữ liệu này là ẩn danh tuyệt đối. Khóa xuất ổn định dùng `AI_RESEARCH_EXPORT_SALT` nếu cấu hình, nếu không dùng bí mật nội bộ; đổi khóa sẽ đổi mã giả danh.
5. Báo cáo N đã hoàn tất/chưa hoàn tất, tỷ lệ lỗi/cache, mean/median/P95 và CI cùng điều kiện đo. Báo cáo MAE/RMSE/bias với N cặp độc lập và giới hạn chọn mẫu. Không kết luận hệ thống “chấm như giáo viên” chỉ từ hiệu suất hoặc confidence ASR.

Ví dụ mô tả phương pháp có chỗ trống để điền số thực: “Hệ thống ghi từng lần thực thi tại service AI và luồng xử lý nghiệp vụ, sử dụng đồng hồ đơn điệu để đo độ trễ. Nghiên cứu phân tích [N] lượt không dùng cache, báo cáo median/P95 và tỷ lệ hoàn tất; độ phù hợp điểm chấm được đối chiếu với [M] phiếu giáo viên chấm độc lập bằng MAE, RMSE và độ lệch có dấu. Điểm confidence nhận dạng giọng nói chỉ được dùng như chỉ báo chất lượng đầu vào.” Không thay [N]/[M] bằng số test phần mềm.

## Giới hạn vận hành và dữ liệu cũ

Không backfill số đo hoặc confidence không tồn tại. Log Azure cũ có thời gian âm được trả thời gian null và cảnh báo `LEGACY_CLOCK_SKEW`; lượt mới đã dùng mốc giờ nhất quán. Log cũ không được ghép với trace mới để tạo dữ liệu giả.

Log nguồn gửi theo best effort, không được làm thất bại việc chấm; lỗi ghi được báo `AI_TELEMETRY_START_FAILED/WRITE_FAILED`. Log tại AI service chờ ghi tối đa 100 ms mỗi mốc rồi tiếp tục xử lý trong nền, flush tối đa 2 giây khi shutdown; cơ sở dữ liệu mất kết nối hoặc process chết vẫn có thể làm mất bản ghi. Stage TELEMETRY_START_WRITE thể hiện chi phí ghi mốc đầu, nằm trong duration AI_REQUEST; chờ ghi mốc cuối không nằm trong duration đó nhưng nằm trong thời gian client đợi response. Cần đối chiếu trace nguồn và AI khi báo tỷ lệ bao phủ log. RUNNING không phải thời gian chấm bằng 0.

Nhật ký mới không có TTL tự xóa. Hạn chế kích thước từng trace và không sao chép audio/Base64; cần xuất/lưu snapshot nghiên cứu trước khi thay bộ lọc hoặc dọn dữ liệu. Bảng thống kê thường chỉ đọc metadata tổng hợp, không tải toàn bộ stage của 10.000 lượt vào RAM; bản xuất đầy đủ có thể lớn.

## Kiểm chứng triển khai

Test phần mềm dùng Mongo tạm và provider giả lập; dữ liệu xem thử UI có watermark và chỉ nằm trong adapter trình duyệt, không ghi vào database thật. API đọc local đã trả schema `ai-evidence-v1`; khi chưa có lượt thật, tổng mẫu bằng 0 là đúng. Không gọi nhà cung cấp AI có phí hay nộp bài thay người dùng để tạo số liệu nghiên cứu.

Kiểm tra: TypeScript của AI/Practice/Progress/Exam/Gateway và frontend-admin qua; ESLint các component/helper bị tác động qua. Bộ hồi quy 10 suite có 103 test qua, sau đó các test telemetry mới nhất được chạy riêng: 22 test qua. Năm test xuất CSV/thời gian phía admin qua. UI được kiểm tra bằng fixture trên desktop và viewport 390px: không tràn ngang toàn trang; mở chi tiết và nhập đối chứng hoạt động. Fixture và server xem thử đã được dọn, không thêm dữ liệu mẫu vào DB thật. Các số này là số test phần mềm, không phải số bài được AI/giáo viên đánh giá.

## Ước lượng tải theo cấu hình hiện tại

Đọc cấu hình ngày 03/12/2026: Practice có 6 worker Writing và 6 worker Speaking trên mỗi instance. Limiter Gemini cho 4 HTTP call đồng thời trên mỗi bucket provider/project/model, tối đa 50 request chờ, 15 request/phút và 250.000 input token/phút. Azure cho phép 4 bản thu đồng thời trong bộ kết nối hiện tại; hội thoại có thể gửi nhiều bản thu cho một bài.

Worker đang xử lý không đồng nghĩa mọi bài đều đang được model chấm: worker có thể chờ Azure, provider, media hoặc kiểm chứng. Writing/Speaking dùng cùng model phải chia sẻ 4 suất gọi model; không suy ra 4 Writing + 4 Speaking. Nếu model kiểm chứng là model khác, nó có bucket riêng nhưng vẫn chịu quota dự án/gói nhà cung cấp. Course có thêm bộ worker riêng giới hạn 3 trên mỗi instance, nhưng vẫn dùng chung tài nguyên AI đã giới hạn. Exam không tạo thêm quota provider.

15 request/phút là số lượt gọi, không phải số bài. Nếu mỗi bài dùng 2–3 lượt cùng bucket thì trần lý thuyết từ RPM chỉ khoảng 5–7,5 bài/phút; một lượt/bài là 15 bài/phút. Đây không phải throughput đã đo: latency, token, lượt kiểm chứng, retry, model khác nhau và giới hạn thực của tài khoản nhà cung cấp có thể làm thay đổi kết quả. Không dùng các con số cấu hình này để viết rằng hệ thống đã chứng minh phục vụ một số người dùng đồng thời. Cần load test có kiểm soát, báo số bài duy nhất, tỷ lệ hoàn tất và phân bố thời gian từ log thực.

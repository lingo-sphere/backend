# Ổn định chấm Speaking — web và backend

Ngày cập nhật: 04/12/2026. Mobile để đợt sau theo yêu cầu. Không tự chạy lại bài thật hoặc gọi AI trả phí để kiểm thử.

## Những điểm đã xác nhận

- Đường nộp JSON trên web đã có async, nhưng chỉ chờ foreground 60 giây; đường upload file chưa gửi async và chưa polling. Endpoint thực tế đang có là `/practice/speaking/grading/:requestId`, khác tên `/grading-status` trong bản yêu cầu; tiếp tục dùng endpoint đang hoạt động.
- Client/gateway có timeout 120 giây. Worker gọi AI với timeout 155 giây và deadline 150 giây. Không giải quyết bằng tăng timeout toàn bộ web; tách nộp bài nhanh khỏi chấm nền.
- Local `.env` đã có `AZURE_SPEECH_MAX_CONCURRENT=4`, `AZURE_SPEECH_TIMEOUT_MS=90000`; code fallback trước đây là 1. Không thay API key hay đọc/in khóa bí mật trong quá trình rà soát. Không có override FFMPEG_PATH trong `.env` local được kiểm tra; binary ffmpeg đi kèm chạy được lệnh version, exit 0.
- Middleware AI đã nhận `x-ai-deadline-at` từ discovery và giới hạn theo deadline caller. Vì vậy budget mới của multimodal không được kéo dài một request vốn có deadline ngắn hơn.

Các số 45,9% thành công/P95 114 giây lấy từ mô tả yêu cầu. Đợt này không truy vấn production để xác minh lại hoặc đo số sau nâng cấp.

## Luồng sau chỉnh sửa

1. Web gửi `async_grading: true` cho JSON và multipart. Với file, để browser tự đặt multipart boundary; chuyển đúng chuỗi boolean/thời lượng tại DTO và giữ MIME type audio upload.
2. Backend lưu request, trả trạng thái nhanh. Controller mặc định async nếu caller không truyền cờ; đường đồng bộ có truyền false vẫn được giữ tương thích.
3. Web polling mỗi 3 giây, chỉ một GET tại một thời điểm, tối đa 240 giây. Lỗi mạng tạm không nộp lại audio; kết quả điểm 0 hợp lệ vẫn nhận bình thường.
4. Hết thời gian foreground trả lại request đã lưu để giao diện chuyển lịch sử và tiếp tục chấm nền. FAILED hiện thông báo thất bại có kiểm soát. Không tự hủy job hoặc tự tạo điểm khi hết thời gian chờ.
5. `completed_turns`/`pending_turns` từ checkpoint được trả qua API trạng thái và hiển thị khi có. Đây là tiến độ đã lưu, có thể chỉ xuất hiện sau lần xử lý trước; không giả lập phần trăm tiến độ trực tiếp cho provider.

## Budget và concurrency

### Tách chấm Speaking/Writing khỏi tác vụ AI khác

```dotenv
# Nhóm chấm Speaking/Writing, bao gồm bài luyện tập/khóa học/exam cùng dạng
AI_GRADING_MAX_CONCURRENT=4
# Nhóm độc lập cho giải thích, chẩn đoán, chat và đánh giá các kỹ năng khác
AI_LIGHT_MAX_CONCURRENT=4
# Giới hạn tổng thực tế của provider; không kế thừa biến nhóm chấm
AI_GEMINI_MAX_CONCURRENT=4
AI_GROQ_MAX_CONCURRENT=4
```

Đã cập nhật `.env` local và `.env.example`, chỉ thay các mục cấu hình concurrency. Khóa API được giữ nguyên, không in ra khi kiểm tra. Mỗi nhóm có bộ đếm active và hàng đợi riêng trong cùng document admission provider. Nâng/hạ AI_GRADING_MAX_CONCURRENT không đổi giới hạn nhóm LIGHT hoặc giới hạn provider.

Server phân loại theo evaluation_type SPEAKING/WRITING, dùng AsyncLocalStorage để mọi bước chấm, repair và verification trong cùng yêu cầu giữ nhóm GRADING. Các tác vụ khác mặc định LIGHT. Client không được chọn nhóm hoặc tự khai báo vượt quyền admission.

Speaking và Writing dùng chung trần GRADING ở bước gọi LLM trong cùng provider/project/model. Worker Writing không còn số 6 cố định; lấy min(AI_GRADING_MAX_CONCURRENT, trần Gemini). Worker Speaking còn chịu trần Azure. Số lượt audio mỗi worker mặc định floor(Azure slots / Speaking worker), tối thiểu 1. Đây là giới hạn worker mỗi process và admission provider, không phải bảo đảm chỉ có tổng cộng bốn job đang xử lý ở mọi service.

Với env local hiện tại: 4 worker Speaking, 4 worker Writing, GRADING tối đa 4 lượt LLM trong cùng scope provider/model; LIGHT tối đa 4 lượt riêng; Azure 4 slots và 1 lượt audio/worker mỗi đợt. Tổng lượt LLM hai nhóm vẫn phải nằm trong trần provider 4. Khi LIGHT đang chờ, GRADING chừa lượt trống kế tiếp cho LIGHT, tránh việc một hàng đợi chấm đầy chặn cả việc cấp vé cho nhóm nhẹ. RPM/TPM và cooldown vẫn dùng chung theo provider/project/model, không nhân đôi quota.

Để tăng tổng số lượt đồng thời của cả hai nhóm cần quota provider tương ứng; không chỉ tăng biến LIGHT/GRADING. Nếu provider có quota concurrency thấp hơn, cấu hình AI_GEMINI_MAX_CONCURRENT/AI_GROQ_MAX_CONCURRENT đúng mức. Việc hạ worker theo quota chỉ điều chỉnh worker chấm; các tác vụ nhẹ vẫn giữ cấu hình nhóm riêng và cùng tuân thủ trần provider.

Azure có thể override bằng AZURE_SPEECH_MAX_CONCURRENT (tối đa 10). SPEAKING_GRADING_MAX_WORKERS và SPEAKING_AZURE_TURN_CONCURRENCY là tùy chọn chia tài nguyên giữa các bài. Nếu ưu tiên một hội thoại, đặt SPEAKING_GRADING_MAX_WORKERS=1 để bài đó có thể dùng bốn audio slots. Không tăng quota thật bằng cách sửa số trong env.

Log khởi động SPEAKING_CAPACITY và WRITING_CAPACITY cho biết worker hiệu lực. Các instance cần cùng env, cập nhật/restart ai-service và practice-service sau triển khai. Override cũ từ PM2/container vẫn có ưu tiên theo ConfigService.

Kiểm thử cho phân nhóm gồm MongoDB thật tạm thời: giảm GRADING không đổi LIGHT, LIGHT được cấp vé khi hàng đợi GRADING đầy, ưu tiên lượt trống cho LIGHT, rate limit vẫn dùng chung, giữ context qua async, định tuyến Speaking/Writing và cấu hình Writing worker. Mã cấu hình ở libs/config/src/ai-capacity.config.ts, ai-admission.config.ts, speaking-capacity.config.ts; phân loại tại libs/common/src/utils/ai-workload.util.ts.

Kết quả kiểm tra cuối cho đợt tách nhóm: **120/120 test đạt trong 9 suite**, gồm cả regression Writing/Speaking và hàng đợi nền. TypeScript toàn backend đạt; git diff kiểm tra whitespace đạt. Chưa triển khai/restart server.

Multimodal không có context caller: mặc định 120 giây. Mỗi HTTP provider tối đa 60 giây. Queue admission có timer riêng 60 giây; giải phóng timer queue sau khi nhận permit, tránh lấy thời gian xếp hàng trừ vào timeout HTTP. Cả hai vẫn chịu deadline/signal tổng của caller.

Azure mặc định 4, clamp trong khoảng 1–10, lease MongoDB chia sẻ giữa các process. Đây là **số lượt audio đồng thời**, không phải số bài Speaking hoàn chỉnh. Một hội thoại có thể dùng 4 lượt của cùng một bài; Gemini có limiter riêng. Config Azure phải giống nhau trên các instance dùng chung lease và phù hợp quota thực tế của tài khoản.

Các lượt Azure thành công vẫn được cache trước khi trả lỗi một lượt trong batch. Không xuất điểm tổng cho hội thoại thiếu lượt; retry tái sử dụng dữ liệu tốt đã lưu.

## Fallback và kiểm tra chất lượng

Fallback chỉ dành cho bài không dùng strictCourseGrading và các mã hạ tầng được liệt kê rõ: AZURE_TIMEOUT, AZURE_START_FAILED, AZURE_CANCEL_*, AZURE_PROVIDER_UNAVAILABLE, FFMPEG_UNAVAILABLE, AUDIO_DECODE_TIMEOUT. Whisper nếu được cấu hình chỉ hỗ trợ STT; multimodal vẫn phải nhận audio gốc, đủ lượt hội thoại và ảnh nhiệm vụ nếu có. Kết quả vẫn qua cùng bộ kiểm tra điểm/minh chứng hiện tại, ghi `provider_metrics.fallback_used=true`.

AUDIO_INVALID, AUDIO_SIZE_INVALID, AZURE_REFERENCE_REQUIRED, nhận dạng không chắc chắn cần giáo viên và phản hồi mâu thuẫn minh chứng không được dùng fallback để bỏ qua kiểm tra. Bài khóa học strict không mở fallback hạ tầng.

Với luyện tập, confidence 0,3 đến dưới 0,5 có thể tiếp tục nếu có lời nói, transcript và words; gắn transcription_warnings, không dùng transcript unreliable để kết luận lỗi ngôn ngữ. Dưới 0,3, NO_SPEECH, transcript/words rỗng vẫn chuyển kiểm tra, không tự cho 0. Khóa học giữ yêu cầu confidence từ 0,5 theo policy cũ. Web hiển thị cảnh báo nhận dạng chưa chắc chắn trên kết quả.

Model bỏ qua/null grammar_errors hoặc vocabulary_errors: chuẩn hóa về [] trước khi kiểm tra. Ghi dấu `diagnostics_normalized_fields` và log SPEAKING_DIAGNOSTICS_NORMALIZED, không coi đây là bằng chứng bài không có lỗi. Trường sai kiểu, thiếu tiêu chí/lượt thoại, điểm lệch band và trích dẫn không hợp lệ vẫn bị kiểm tra và repair có giới hạn.

## Retry nền

Lỗi RESULT_VALIDATION được retry khi background, tối đa 3 lần xử lý tổng cộng (2 lần thử lại), backoff khoảng 5 rồi 10 giây cộng jitter. Trước khi hết lượt không tạo support_review REQUESTED, vì worker sẽ bỏ qua bài đang chờ giáo viên. Khi hết lượt mới chuyển hỗ trợ giáo viên; bằng chứng chưa đáng tin hoặc input sai không tự retry để đoán điểm.

Giữ file gốc và checkpoint các lượt đã hợp lệ; không tạo scored attempt khi xử lý thất bại. Một số trường hợp xếp hàng/provider chậm cộng retry có thể vượt 4 phút; đây là giới hạn chờ giao diện, không phải SLA hoàn tất bài.

## Các file thay đổi trong đợt này

Backend:

- `libs/common/src/utils/request-budget.util.ts`: hằng budget/HTTP timeout.
- `libs/common/src/utils/speaking-grading-failure.util.ts`: retry cấu trúc có giới hạn ở background.
- `libs/common/src/utils/controlled-speaking-result.util.ts`: ngưỡng luyện tập và cảnh báo cho đọc/lặp lại.
- `apps/ai-service/src/services/ai-engine.service.ts`: budget multimodal, tách timer queue/HTTP.
- `apps/ai-service/src/services/azure-speech.service.ts`: concurrency mặc định 4, log decode/ffmpeg rõ mã lỗi, không log audio.
- `apps/ai-service/src/services/azure-speaking-grader.service.ts`: chuẩn hóa diagnostics, ngưỡng luyện tập, giữ kiểm tra đầy đủ các lượt.
- `apps/ai-service/src/services/ai-evaluation.service.ts`: fallback có allowlist, lấy acoustic confidence từ kết quả Azure thực tế cho telemetry.
- `apps/practice-service/src/practice-service.controller.ts`: mặc định async ở hai đường nộp.
- `apps/practice-service/src/modules/core/dto/speaking-exercise.dto.ts`: đọc boolean/thời lượng multipart đúng kiểu.
- `apps/practice-service/src/modules/core/services/speaking-practice.service.ts`: trả tiến độ, chỉ chuyển giáo viên sau hết retry, giữ MIME upload.
- `.env.example`: ghi cấu hình mẫu Azure 4/90 giây và hướng dẫn FFMPEG_PATH; không sửa `.env` thật.

Web:

- `src/services/api.client.ts`: helper postForm cho multipart boundary đúng.
- `src/features/practice/services/practice.service.ts`: async/polling thống nhất hai đường nộp Speaking.
- `src/features/practice/lib/wait-for-practice-grade.ts`: tùy chọn polling 3 giây, Speaking 240 giây, callback tiến độ; Writing giữ thời gian cũ.
- `src/features/practice/hooks/use.speaking.workspace.ts`: chuyển tiếp tiến độ, thông báo FAILED rõ ràng.
- `src/app/(study)/speaking/page.tsx` và components `speaking.workspace.tsx`, `speaking.dialogue.workspace.tsx`, `speaking.recorder.panel.tsx`, `ai.grading.modal.tsx`: truyền/hiện số lượt đã kiểm tra.
- `src/features/practice/types/speaking.ts` và component `speaking.result.tsx`: cảnh báo chất lượng nhận dạng.

Tests cập nhật trong ai-engine-budget, azure-admission, speaking-resilience, speaking-strict-grader, speaking-grading-payload, speaking-recording-persistence, practice-foreground-grading và fixture practice-background.integration.

## Kiểm tra và triển khai

Kết quả chạy cuối: **194/194 test đạt, 10/10 suite**, gồm các tình huống confidence, diagnostics thiếu/sai kiểu, fallback, khóa học strict, concurrency mặc định 4 và trần 10, budget, multipart, giữ audio, polling và retry nền. TypeScript web và toàn backend (`tsconfig.build.json`, noEmit) đạt.

Kiểm thử provider được stub, MongoDB integration dùng database tạm. Không dùng bài thật hoặc quota AI để chứng minh tỷ lệ thành công. Chi tiết kết quả tại file `.tmp/speaking-resilience-test-results.json` ở workspace; không đưa file kết quả tạm vào production.

TypeScript web và backend được kiểm tra bằng noEmit; lint web có lỗi tồn tại sẵn. Đối chiếu 11 file web với HEAD tại thời điểm kiểm tra: 45 lỗi baseline, 45 lỗi sau sửa, không tăng số lỗi theo rule. Không ghi nhận lint toàn dự án đã sạch.

Triển khai/restart ai-service, practice-service và frontend-web cùng đợt để dùng hành vi mới. Không cần nâng timeout chung client/gateway hoặc đổi schema lịch sử. Bài FAILED cũ đang chờ giáo viên không bị tự động chấm lại trong đợt sửa code này.

Sau triển khai, so sánh success rate, P50/P95, queue wait, fallback_used, số provider calls và lỗi cuối theo cùng loại bài/số lượt. Cần đo tải thật mới kết luận hiệu suất; không bảo đảm đồng thời 4 bài hoàn chỉnh chỉ từ cấu hình 4 Azure slots.

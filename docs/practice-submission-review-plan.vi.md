# Kế hoạch bài nộp và phúc khảo Speaking/Writing luyện tập

Kế hoạch ban đầu sau khi rà soát code ngày 27/10/2026. Luồng yêu cầu phúc khảo, hàng đợi ưu tiên và quyết định điểm tổng đã được triển khai; xem [hành vi thực tế và kiểm thử](practice-submission-review.md). Các đề xuất rộng hơn về sửa bằng chứng SRS cần nghiệp vụ riêng, không tự thực hiện khi chỉ điều chỉnh điểm tổng.

## 1. Ranh giới nghiệp vụ

- Dùng chung menu Chấm điểm & Phúc khảo, nhưng hai khu vực độc lập: Luyện tập và Bài kiểm tra khóa học.
- Luyện tập có trang Speaking/Writing riêng; không có danh sách hay số tổng gộp với khóa học.
- Practice-service sở hữu bài làm, yêu cầu chấm, đánh giá và quyết định phúc khảo luyện tập. Progress-service tiếp tục sở hữu bài kiểm tra khóa học.
- Không sao chép bài luyện tập vào user_skill_submissions, không yêu cầu course_id/module_id/course test session.
- Phúc khảo luyện tập không cập nhật điểm tổng bốn kỹ năng, mở khóa chương, đạt/trượt hay hoàn thành khóa học.

## 2. Hiện trạng đã xác nhận

### Speaking

- SpeakingPracticeService lưu speaking_grading_requests trước khi chấm, gồm input và exercise_snapshot.
- Request có PENDING/PROCESSING/FAILED/COMPLETED; lỗi giữ dữ liệu để chấm lại, chưa tạo speaking_attempts có điểm.
- Khi thành công, lưu speaking_attempts và speaking_analyses; liên kết request với attempt, xóa input của request.
- Retry cùng request sử dụng nội dung đã lưu; ghi âm mới phải là request mới. Có khóa chấm với thời gian thuê, cần bổ sung token để phân biệt worker cũ/mới khi hết hạn.
- Điểm ảnh hưởng hồ sơ kỹ năng, lần làm tốt nhất, mẫu audio, XP và SRS; audio có thông tin thời hạn lưu.
- Caller hiện không truyền grading_standard và validator dùng mặc định Practical. Không được coi mọi bài Speaking hiện tại là đã hỗ trợ TOEIC.
- Chưa có teacher review, final grade, lịch sử quyết định và API quản trị bài làm riêng.

### Writing

- WritingPracticeService đọc đề đang xuất bản, tạo task, gọi AI, xác thực kết quả rồi mới tạo writing_submissions.
- Nếu AI lỗi, chưa có bài nộp phía backend tương đương request thất bại của Speaking. AI service có thể còn log đánh giá; log đó không thay thế hồ sơ bài nộp quản trị.
- Có request_id để chống lưu trùng sau thành công, nhưng chưa khóa request trước khi gọi AI; hai request đồng thời vẫn có thể gọi AI hai lần.
- Client thông thường giữ nội dung lỗi trong state và request ID trong ref. Không được cam kết mọi bài nháp/lỗi đều khôi phục sau reload; luồng ôn Writing có cơ chế draft riêng.
- Có parent_submission_id, version_number; backend xác minh cha cùng người dùng và bài tập. Caller workspace thông thường hiện chưa truyền parent_submission_id khi nộp.
- writing_source/classification_snapshot chưa thay thế đầy đủ đề, rubric và yêu cầu tại thời điểm nộp; history populate đề hiện tại có thể khác đề lúc chấm.
- Có Practical/TOEIC, tiêu chí có thể null, nhóm thống kê theo chuẩn/loại bài/phiên bản. Writing SRS dùng bằng chứng ngôn ngữ và quan sát mục tiêu ôn, không chỉ điểm tổng.
- Chưa có luồng quản trị phúc khảo riêng.

### Admin hiện tại

- SubmissionsPage vẫn lấy dữ liệu qua hook và API bài nộp khóa học.
- Chưa có API danh sách/chi tiết/retry/review bài luyện tập trên trang này.
- Schema khóa học mặc định điểm 0 và không nhận null chưa phù hợp để dùng làm model luyện tập mới.

## 3. Quy tắc đánh giá

1. AI lỗi hoặc phản hồi không hợp lệ: chưa chấm được, điểm null, không tính lượt có điểm/XP/SRS/thống kê thành tích.
2. Điểm 0 từ một đánh giá hợp lệ khác hoàn toàn chưa có điểm.
3. Speaking phải có audio đủ làm căn cứ; transcript không thay thế bằng chứng phát âm/ngữ điệu/lưu loát.
4. Tiêu chí không áp dụng phải null/N/A. Không lấy tổng điểm điền cho tiêu chí thiếu.
5. Practical Writing giữ tổng hợp từ điểm tiêu chí AI hợp lệ theo rubric đã chốt. Đây là tổng hợp rubric, không phải công thức cứu điểm khi AI lỗi.
6. TOEIC đánh giá theo band của từng task; không tự đổi một bài luyện tập thành điểm thi chính thức /200 hoặc suy CEFR từ phần trăm.
7. Speaking đọc/nhại/shadow ưu tiên tính dễ hiểu, âm, trọng âm, ngữ điệu, nhịp và độ đầy đủ so với mẫu; không đánh giá sáng tạo từ vựng như bài nói tự do.
8. Speaking mô tả/trả lời/ý kiến cần xét đúng nhiệm vụ, mức triển khai, ngôn ngữ và độ dễ hiểu; hội thoại cần xem đúng lượt USER và ngữ cảnh AI, không chấm audio của AI như của người học.
9. Writing hoàn thành câu/mô tả ảnh/email/ý kiến dùng rubric tương ứng; không áp tiêu chí bài luận cho mọi câu ngắn.
10. Bật gợi ý, xem bài mẫu, nghe lại hoặc viết lại là dữ kiện luyện tập; không tự coi là gian lận bài thi. Chỉ lưu mức hỗ trợ đo được, không suy đoán từ văn phong.

## 4. Mô hình vòng đời

Tách ba trục độc lập:

- grading_status: RECEIVED → PROCESSING → GRADED hoặc GRADING_FAILED; INVALID_INPUT cho nội dung không thể đánh giá.
- review_status: NONE → REQUESTED → ASSIGNED → IN_REVIEW → RESOLVED; có WITHDRAWN/REJECTED và lý do.
- sync_status: PENDING/APPLIED/FAILED cho cập nhật dữ liệu học tập sau quyết định.

Không biến tất cả bài AI_GRADED thành hàng chờ giáo viên bắt buộc. Có thể xem mọi bài, nhưng hàng chờ xử lý gồm yêu cầu học viên, bài được phân công hoặc bài được chọn kiểm tra chất lượng.

Phân biệt ba thao tác:

- Chấm lại lỗi kỹ thuật: cùng request, cùng nội dung, cùng đề/rubric; không tạo lượt luyện tập mới.
- Đánh giá lại bằng AI sau khi đã có điểm: tạo evaluation revision mới, giữ lịch sử; không tự ghi đè quyết định giáo viên.
- Làm lại/viết lại: nội dung mới, request và lượt bài mới; có thể liên kết bản trước để so sánh.

Bài chưa có AI hợp lệ không được dùng API phúc khảo để cấp điểm. Nếu sau này cho chấm thủ công độc lập, đó phải là nghiệp vụ riêng với căn cứ, quyền và nhãn nguồn rõ ràng.

## 5. Dữ liệu cần bổ sung

- Thêm request bền vững cho Writing; giữ request Speaking hiện có qua adapter, tránh đổi collection hàng loạt.
- Lưu đề, instruction, nguồn/ảnh, reference, yêu cầu, rubric, grading standard/version, revision, mục tiêu ôn và mức hỗ trợ trong snapshot bất biến.
- Với Speaking lưu cả scenario, thứ tự lượt, audio reference và bản ghi người học. Audio gửi lên kho media có quyền truy cập; danh sách không trả base64.
- Mỗi request có content hash, result ID, số lần thử, processing token, lease, evaluation ID và lỗi an toàn cho người dùng.
- Bài thành công giữ original AI evaluation bất biến; bổ sung final evaluation/source/revision, không sửa raw AI payload để giả thành giáo viên.
- Hồ sơ phúc khảo riêng cho Practice: skill + bài gốc + request người học + người được giao + quyết định; không tái sử dụng hồ sơ khóa học.
- Lịch sử mỗi thay đổi ghi điểm/nhận xét trước–sau, tiêu chí, chứng cứ, lý do, người thao tác, thời gian và revision. Không chỉ ghi lại bản cũ.
- Metadata thang điểm phải đi cùng điểm; legacy không đủ dữ kiện được gắn nhãn, không chế tạo snapshot cũ từ đề hiện tại.

## 6. Giao diện

- /submissions/practice/speaking và /submissions/practice/writing; /submissions/courses dành cho bài kiểm tra khóa học. Giữ redirect tương thích /submissions và URL khóa học cũ.
- Khu luyện tập không hiển thị bộ lọc khóa học. Lọc theo người học, dạng bài, ngữ cảnh, CEFR mục tiêu, chuẩn chấm, ngày nộp, trạng thái chấm, phúc khảo, người phụ trách và phiên bản rubric.
- Phân trang, tìm kiếm, sắp xếp và thống kê ở server. Đếm theo hồ sơ bài, không đếm cả request và result thành hai bài.
- Hiển thị bài có điểm và bài chấm lỗi ở các nhóm/trạng thái rõ ràng; bài lỗi không có điểm giả.
- Speaking detail: đề gốc, audio, transcript, audio từng lượt hội thoại, rubric/feedback, timestamps có thật, lịch sử lần làm và thay đổi điểm.
- Writing detail: đề gốc/ảnh/email nguồn, toàn văn, yêu cầu, lỗi có chứng cứ, rubric, bản sửa gợi ý và cây phiên bản.
- Phân biệt so sánh bản AI–giáo viên trên cùng bài với so sánh hai lần người học làm lại.
- Form duyệt: giữ điểm AI, điều chỉnh có lý do/chứng cứ, N/A đúng tiêu chí, xem trước ảnh hưởng dữ liệu luyện tập. Không có ô đạt/trượt khóa học.
- Web/mobile học viên có yêu cầu phúc khảo, theo dõi trạng thái, xem điểm/feedback sau quyết định. Không cho gửi yêu cầu trùng đang mở.

## 7. API và quyền

API đề xuất dưới /practice/admin/submissions/:skill: danh sách, chi tiết, retry-grading, assign, review, review-history. API học viên cho yêu cầu phúc khảo nằm dưới /practice/submissions/:skill/:id/review-requests.

- Định danh skill và loại bản ghi rõ ràng; không dùng ID trần để suy loại bài hoặc nguồn khóa học/luyện tập.
- DTO class thực, kiểm tra kiểu số hữu hạn, thang điểm, N/A, revision, nội dung lý do và enum hành động.
- Admin được quản lý toàn bộ theo quyền; giảng viên chỉ xem/xử lý phạm vi học viên hoặc hồ sơ được phân công. Quyền biên soạn bài tập không mặc nhiên cấp quyền đọc mọi bài học viên.
- Người học chỉ đọc/nộp/yêu cầu phúc khảo bài của mình; danh tính reviewer lấy từ xác thực, không tin body.
- Thực thi quyền ở backend cho danh sách, chi tiết, audio, retry và sửa điểm. Bảo vệ service nội bộ qua cơ chế xác thực service của hệ thống, không chỉ ẩn menu.
- Giữ audio trong khi phúc khảo còn mở; nếu thiếu audio phải hiển thị thiếu căn cứ, không đánh giá phát âm bằng transcript.

## 8. Đồng bộ dữ liệu học tập sau quyết định

- Điểm hiệu lực = quyết định giáo viên còn hiệu lực; nếu chưa có thì kết quả AI hợp lệ được chọn; không có thì null.
- Giữ điểm AI và điểm hiệu lực là hai lớp dữ liệu để theo dõi chất lượng AI mà không trộn với thành tích cuối cùng.
- Thống kê, biểu đồ và bài tốt nhất dùng cùng chính sách điểm hiệu lực; nhóm so sánh theo dạng bài, chuẩn, rubric và điều kiện hỗ trợ tương thích.
- Phúc khảo không tăng số lượt làm, thời gian luyện tập, streak hoặc phát lại SPEAKING_COMPLETED/WRITING_COMPLETED để cộng XP lần hai.
- Giai đoạn này giữ XP đã phát của lần làm; thay đổi quy tắc thưởng nếu cần phải có ledger điều chỉnh riêng, không cộng/trừ ngầm.
- SRS không được chạy lại như một lần người học vừa ôn. Chỉnh sửa bằng chứng của bài nguồn; nếu ảnh hưởng lịch ôn, tái dựng theo chuỗi evidence và thời điểm gốc, giữ các lượt sau.
- Chỉ sửa tổng điểm không đủ để sửa bằng chứng ngữ pháp/từ vựng. Reviewer phải có thao tác xác nhận/bác lỗi cụ thể; nếu chưa có bằng chứng mới thì giữ evidence cũ và ghi rõ.
- Lưu quyết định, history và outbox nguyên tử; worker đồng bộ có idempotency theo review revision, retry và trạng thái hiển thị. Chống ghi đè bằng expected_revision.
- Thông báo có handler và link chính xác về bài luyện tập. Chỉ báo hoàn tất những bước đã hoàn tất thực tế.

## 9. Thứ tự triển khai và nghiệm thu

1. Nền dữ liệu: Writing request bền vững, snapshot, loại trạng thái, nullable scores, token chống worker cũ, adapter legacy. Nghiệm thu: AI lỗi vẫn có hồ sơ bài nhưng không có điểm/XP/SRS; retry không tạo bản trùng.
2. API quản trị: list/detail/filter/count và phân quyền riêng Practice, audio access. Nghiệm thu: tìm thấy cả bài thành công và lỗi; không rò dữ liệu giữa reviewer; không có bản ghi khóa học.
3. Admin: hai trang luyện tập và trang khóa học độc lập, detail theo dạng bài. Nghiệm thu: filter/URL/pagination đúng, không trộn điểm/count, lỗi tải khác danh sách rỗng.
4. Quyết định: phân công, giữ/sửa điểm, bằng chứng, history, concurrency và outbox. Nghiệm thu: giữ AI gốc, lý do bắt buộc khi thay đổi, 0 hợp lệ, null không thành 0, hai reviewer không ghi đè âm thầm.
5. Học viên: yêu cầu phúc khảo và nhận kết quả trên web/mobile. Nghiệm thu: ownership, chống yêu cầu trùng, thông báo đúng bài, reload vẫn còn bài lỗi/nháp đã lưu.
6. Đồng bộ: effective score, best attempt, profile, biểu đồ, so sánh phiên bản và SRS correction. Nghiệm thu: đổi điểm không thêm lượt/XP; không chạm course progress; đồng bộ lỗi có thể chạy lại an toàn.
7. Chuyển dữ liệu và phát hành: backfill metadata có thật, giữ legacy, tạo index sau rà soát trùng; feature flag theo khu luyện tập; smoke test staging và đối chiếu AI với bài được người chấm kiểm tra.

Kiểm thử bắt buộc: lỗi/timeout/malformed AI; cùng request hai lần; request ID dùng nội dung khác; sửa đề sau khi nộp; hết lease và worker cũ trả kết quả; Writing cha–con sai tài khoản; hội thoại nhiều audio; mất audio; điểm TOEIC sai band; N/A; sửa đồng thời; outbox/sync lỗi; yêu cầu phúc khảo trùng; điều chỉnh evidence khi đã có lượt SRS tiếp theo; phân quyền âm; legacy thiếu snapshot; tách biệt hoàn toàn kết quả khóa học.

## 10. Tài liệu tham khảo nghiệp vụ

- ETS TOEIC Speaking & Writing Examinee Handbook: https://www.ets.org/content/dam/ets-org/fr/pdfs/toeic/toeic-speaking-writing-examinee-handbook.pdf
- IIBC Test Format and Content: https://www.iibc-global.org/english/toeic/test/sw/about/format.html

Đây là hệ thống phản hồi luyện tập theo rubric tham khảo; không phải dịch vụ cấp điểm TOEIC chính thức của ETS.

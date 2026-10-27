# Đo tiến bộ khóa học và TOEIC ước tính

## Kết quả rà soát nghiệp vụ

Code cũ nhận baseline 0–990 từ client, lưu chung với điểm chương/cuối khóa 0–100 và trừ hai số để tính tăng trưởng. Biểu đồ dùng cùng trục cho các điểm chưa có metadata thang đo. Một số màn admin ghi “Thang điểm TOEIC” cho dữ liệu nội bộ và tự suy đạt từ ngưỡng 70. Điểm cao nhất cuối khóa đồng thời được dùng như điểm đo tiến bộ, gây thiên lệch khi thi nhiều lần.

ETS phân biệt Listening/Reading (mỗi kỹ năng 5–495, tổng 10–990) và Speaking/Writing (mỗi kỹ năng có kết quả riêng 0–200). Điểm raw/task và điểm scale là hai lớp khác nhau. Tài liệu ETS mô tả việc đưa điểm L&R về một thang chung và sai số khi so sánh các lần thi; S&W cũng có quy trình chấm và sai số riêng. Vì vậy, một tỷ lệ đúng hoặc một nhiệm vụ nói/viết đơn lẻ không tự trở thành điểm thi TOEIC toàn phần bằng nhân tuyến tính. Các thống kê sai số ETS không được áp dụng như khoảng tin cậy của mô hình AI trong ứng dụng.

Nguồn chính:

- [ETS Listening & Reading Score User Guide](https://www.ets.org/pdfs/toeic/toeic-listening-reading-score-user-guide.pdf)
- [ETS Speaking & Writing Score User Guide](https://www.ets.org/pdfs/toeic/toeic-speaking-writing-score-user-guide.pdf)
- [ETS TOEIC Speaking & Writing FAQ](https://www.ets.org/toeic/about/faq/product-specific-faq/toeic-speaking-writing.html)

## Thiết kế đã triển khai

1. Điểm xét đạt khóa học giữ thang 0–100, theo trọng số/điểm sàn của khóa học. Không có một tổng TOEIC chung cho bốn kỹ năng.
2. Báo cáo cá nhân đọc phiên thi hoàn tất có snapshot phiên bản `course-assessment-v2`. Bài chờ AI, điểm null, dữ liệu thiếu kỹ năng và legacy không có giao thức đo không bị gán 0.
3. Mốc kết quả là lần Final Test hoàn tất gần nhất; điểm cao nhất vẫn được giữ riêng cho kết quả học tập. Lần đánh giá đầu tiên trong khóa là `first checkpoint`, không mặc nhiên là pre-test trước học. Hiển thị lịch sử và điểm từng kỹ năng kể cả khi chưa đủ căn cứ tính chênh lệch.
4. Chỉ tính chênh lệch nội bộ khi hai bài thuộc cùng nhóm đề tương đương, cùng cấu trúc, thời lượng, rubric/chuẩn chấm và phiên bản giao thức. Việc khai báo nhóm tương đương là trách nhiệm học thuật của người biên soạn; cấu trúc giống nhau không tự chứng minh hai đề đã được equating thống kê.
5. TOEIC ước tính dùng `course_measurement_profiles`, không có bảng nhân điểm mặc định. Admin công bố phiên bản dựa trên dữ liệu đối chiếu, số mẫu, phương pháp điểm tham chiếu, ghi chú thẩm định và khoảng tham chiếu. Hồ sơ chỉ được tạo phiên bản mới, không có API sửa hồ sơ đã công bố.
6. Mỗi profile có blueprint, nhóm tương đương và các mốc điểm nội bộ → điểm TOEIC ước tính cho từng kỹ năng. Server kiểm tra kiểu dữ liệu, thang điểm, thứ tự đầu vào, chiều tăng của điểm và cận dưới/trên; chỉ nội suy trong miền đã có dữ liệu. Không ngoại suy. Việc xác minh chất lượng/thực nghiệm của dataset cần người phụ trách học thuật; kiểm tra cấu trúc không thay thế thẩm định khoa học.
7. Khi bắt đầu phiên thi, server đọc profile từ registry và đóng băng vào snapshot; client chỉ chỉ định ID qua cấu hình khóa học. Profile không khớp thì bài vẫn được chấm nội bộ nhưng chưa có ước tính TOEIC, kèm cảnh báo. Profile mới không âm thầm thay đổi ước tính của phiên cũ.
8. Báo cáo TOEIC tách L&R /990, Speaking /200 và Writing /200. Hai mốc cần cùng phương pháp và phiên bản hiệu chuẩn. Khoảng chênh lệch là cận bảo thủ từ các khoảng tham chiếu, không được gọi là khoảng tin cậy thống kê nếu chưa có nghiên cứu độ bao phủ.
9. Điểm âm và điểm 0 hợp lệ được giữ nguyên; không ép tăng trưởng thành số dương. Không trình bày phần trăm tăng trên điểm TOEIC scale như tỷ lệ năng lực tăng. Không kết luận toàn bộ thay đổi do khóa học gây ra hoặc dự đoán chắc chắn điểm thi tương lai.
10. Báo cáo đọc điểm hiện hành của session, nên phúc khảo khóa học được phản ánh ở lần tải tiếp theo. Các trường legacy `total_score_growth` và `total_growth_percentage` được vô hiệu hóa bằng null trong luồng mới, không tiếp tục phép trừ sai thang.

## Mốc đầu vào và độ tin cậy nguồn

- Nút ghi mốc ở dashboard web/mobile cho phép chọn bài thi thử của chính người học hoặc điểm tự khai.
- Với bài thi thử, backend lấy kết quả từ exam-service theo user đã xác thực; không dùng `baseline_score` hay điểm kỹ năng do client gửi. Cần FULL_TEST đã SUBMITTED, đủ 200 câu và hai phần 100 câu, tổng điểm khớp hai kỹ năng.
- Đây là điểm thi thử của ứng dụng, được gắn phương pháp `APP_MOCK_LR:<scoring_version>`, kể cả khi dữ liệu cũ đặt tên scoring_version giống một năm ETS. Nhãn đó không biến bảng ứng dụng thành bảng quy đổi chính thức.
- Điểm tự khai có thang TOEIC L&R 10–990 và nhãn chưa xác minh; không dùng để khẳng định tăng điểm.
- Mốc chỉ ghi một lần trước khi bắt đầu học/làm assessment. Quy tắc sản phẩm về độ mới: bài thi thử không cũ quá 90 ngày trước ghi danh. Đây là lựa chọn nghiệp vụ của ứng dụng, không phải quy định độ hiệu lực chứng chỉ ETS.
- Hồ sơ đầu vào bốn kỹ năng đầy đủ chưa được giả lập từ một tổng điểm L&R. Speaking/Writing có thể theo dõi từ checkpoint đầu; để đo trước–sau khóa học đúng nghĩa, cần bố trí assessment đầu vào cùng giao thức trước hoạt động học.

## Giao diện và vận hành

- Web: tab Tiến độ & Tăng trưởng của khóa học hiển thị ba khu ước tính TOEIC, biểu đồ nội bộ có chuyển kỹ năng, bảng mốc đầu/hiện tại, trạng thái có thể so sánh và gợi ý hai kỹ năng cần ưu tiên tương đối.
- Mobile: `/course/[courseId]/progress`, truy cập từ chi tiết khóa học đã ghi danh, dùng cùng API và quy tắc nguồn/thang đo.
- Admin: Thống kê dữ liệu → Hiệu chuẩn đánh giá. Form có nguồn dữ liệu, số mẫu, mô tả thẩm định, blueprint và các mốc cùng khoảng tham chiếu. Trong cấu hình assessment, giảng viên chọn hồ sơ đã công bố và nhóm đề tương đương.
- Analytics học viên dùng `measurement_summary`, không tự lấy final - baseline. Trung bình tăng trưởng chỉ lấy học viên có cặp tương đương; hiển thị số cặp. Đạt khóa học lấy kết quả server, không tự áp ngưỡng 70.
- Registry mới mặc định rỗng. **Không có dữ liệu hiệu chuẩn thực tế nào được chế tạo hoặc tự công bố trong thay đổi này.** Vì vậy các khóa chưa được thẩm định vẫn có tiến độ/kỹ năng nội bộ nhưng hiển thị “chưa đủ dữ liệu hiệu chuẩn” cho TOEIC ước tính.
- Cần chuẩn bị dataset đối chiếu đại diện, đánh giá chéo với người chấm, kiểm tra sai số trên tập độc lập và phê duyệt học thuật trước khi công bố hồ sơ cho người dùng. Không có khẳng định về độ chính xác AI từ các kiểm thử phần mềm.

## API và dữ liệu

- `GET/POST /progress/measurement-profiles`: registry; chỉ ADMIN công bố, INSTRUCTOR đọc để chọn.
- `POST /progress/courses/:id/baseline`: owner-only, `{baseline_source: PRE_TEST_2K, attempt_id}` hoặc `{baseline_source: SELF_DECLARED, baseline_score}`.
- `GET /progress/courses/:id/growth-chart`: `measurement_report` phân thang, baseline evidence và trạng thái.
- `GET detail` và danh sách học viên cung cấp report/summary tương ứng. Report được tính từ snapshot phiên thi, không ghi đè dữ liệu Practice hay điểm hồ sơ TOEIC cá nhân.

Schema bổ sung có tính cộng thêm, không đổi dữ liệu cũ thành điểm có nguồn xác minh. Profile và snapshot có version. Không chạy migration hay seed dữ liệu thật tự động. Các fixture có đường hiệu chuẩn trong kiểm thử là dữ liệu tổng hợp, không dùng cho production.

Blueprint còn giữ trọng số từng kỹ năng; thay trọng số thì không so sánh trực tiếp hai tổng điểm. Các rubric rỗng được giữ nguyên khi lưu MongoDB để snapshot có thể đối chiếu sau khi đọc lại.

## Kiểm chứng phần mềm

- Backend: `npm run test:course-measurement`, gồm kiểm thử nghiệp vụ, MongoDB tạm và hồi quy chấm/phúc khảo khóa học.
- Web: `npm run test:course-measurement` với `ASSESSMENT_WEB_URL`, `ASSESSMENT_PLAYWRIGHT_MODULE` và `ASSESSMENT_BROWSER_EXECUTABLE` nếu dùng browser đã cài. Hai kịch bản kiểm tra chưa có/có hồ sơ tổng hợp, thang điểm riêng và điểm Writing bằng 0.
- Các kiểm thử chỉ xác minh phần mềm, không xác nhận chất lượng thực nghiệm của đường hiệu chuẩn hay độ chính xác điểm AI.

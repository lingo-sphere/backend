# Rà soát và hiệu chuẩn Speaking — 03/12/2026

## Phạm vi và kết luận

Rà soát tĩnh luồng Practice/Course → AI → Azure Speech + mô hình ngôn ngữ, cùng luồng dự phòng nghe audio đa phương thức. Có rủi ro chấm rộng tay ở hướng dẫn ngôn ngữ và tính nhất quán giữa điểm, lỗi và mức đáp ứng đề. Chưa có bộ audio do giáo viên chấm độc lập để đo độ lệch thực tế; test phần mềm không chứng minh AI đã đạt độ chính xác của giáo viên.

## Các vấn đề xác nhận từ mã nguồn

1. Prompt ngữ pháp/từ vựng thiếu band mô tả rõ mức lỗi cơ bản lặp lại, lỗi trên hầu hết mệnh đề và lỗi riêng lẻ. Nhận xét có lỗi nhưng điểm rất cao vẫn có thể qua kiểm tra kiểu dữ liệu.
2. Prompt dự phòng dùng ví dụ JSON mang sẵn nhiều điểm 80–90 và lời khen. Đã bỏ ví dụ này để giảm gợi ý điểm cao không có căn cứ.
3. Practice chưa truyền `grading_standard` sang AI, trong khi phía nhận mặc định Practical. Đã truyền đúng chuẩn cùng instruction, source_text, task_requirements và phiên bản prompt.
4. Course đã có đối chiếu yêu cầu có trích dẫn; Practice bài đơn tự do chủ yếu dựa vào YES/PARTIAL/NO tự khai báo. Bài mới nay phải có task_assessment theo từng yêu cầu và trích lời gốc.
5. Luồng Azure đã khóa phát âm/lưu loát theo số đo thực; đây là điểm tốt cần giữ. Đọc/lặp mẫu không được coi lỗi văn bản mẫu là lỗi tự tạo ngữ pháp của người học.
6. Sau khi nâng phiên bản chấm, web/mobile có danh sách nhận diện thang điểm cũ cần bổ sung `speaking-v4`; đã bổ sung để tránh hiển thị nhầm thang 5 điểm.

## Thiết kế đã thực hiện

Chọn hiệu chuẩn prompt + kiểm tra nhất quán ở server. Không chọn giảm một tỷ lệ điểm chung vì không phản ánh tiêu chí nào sai. Không thêm lượt chấm độc lập bắt buộc cho mọi bài vì tăng thời gian và chi phí trước khi có dữ liệu đối chứng.

Một nguồn hướng dẫn hiệu chuẩn tại `libs/common/src/utils/speaking-calibration.util.ts`, phiên bản `speaking-evidence-v1-strict`. Bài mới lưu phiên bản này trong snapshot; đầu ra dùng `speaking-v4`. Mọi lượt chấm/chấm lại dùng duy nhất grader hiện tại. Snapshot bài đang chờ được cập nhật thông tin phiên bản khi chạy, giữ nguyên đề, rubric và audio. AI từ chối yêu cầu thiếu/sai phiên bản, không dùng cache hoàn tất của phiên bản cũ; quota đã giữ được tái sử dụng. Lịch sử điểm cũ chỉ để đọc, không được gán nhãn thành kết quả mới. Tuyến nội bộ GET `/ai/speaking/version` cho phép kiểm tra build đang chạy.

Hai tiêu chí ngôn ngữ trong bài tự nói có nhãn mức kiểm soát tương ứng với điểm:

| Nhãn | Điểm nội bộ | Ý nghĩa |
|---|---:|---|
| SUSTAINED_CONTROL | 95–100 | Đủ bằng chứng kiểm soát chính xác, không có lỗi chưa khắc phục được xác nhận |
| RARE_SLIPS | 85 đến dưới 95 | Kiểm soát tốt, lỗi thực sự riêng lẻ |
| LOCAL_WEAKNESSES | 70 đến dưới 85 | Phần lớn được kiểm soát, một số điểm yếu cục bộ |
| RECURRING_ERRORS | 50 đến dưới 70 | Lỗi cơ bản lặp lại, vẫn có nhiều phần đúng |
| PERVASIVE_ERRORS | 30 đến dưới 50 | Lỗi trên phần lớn mệnh đề, nghĩa còn có thể hiểu |
| BREAKDOWN | 0 đến dưới 30 | Khả năng diễn đạt bị gián đoạn nghiêm trọng |

Nhãn do AI đánh giá bằng chứng; server kiểm tra nhãn/điểm và trích dẫn, không tự suy mức độ lỗi từ số lượng từ hoặc tự trừ điểm cố định. Nhãn vẫn có thể bị AI chọn sai: cần dữ liệu giáo viên để hiệu chuẩn tiếp. Điểm rất cao không được đi kèm lỗi chưa khắc phục đã được xác nhận trong cùng tiêu chí. Trích dẫn phải thuộc đúng lời gốc và đúng lượt; các phần Azure nhận dạng quá yếu không dùng để kết luận lỗi ngôn ngữ. Lỗi bị bịa hoặc không khớp transcript bị lọc khỏi kết quả luyện tập.

Azure giữ cơ chế sửa kết quả mâu thuẫn tối đa một lượt ngôn ngữ; tái sử dụng kết quả Azure đã có. Nếu vẫn không nhất quán thì chưa ghi điểm, giữ audio để thử lại. Luồng đa phương thức dự phòng cũng phải qua hợp đồng này; lỗi kiểm chứng được ghi rõ thay vì lưu điểm cao không hợp lệ.

Feedback yêu cầu tiếng Việt có dấu, giải thích quy tắc/nghĩa và tác động, trích câu gốc và đưa một câu sửa hoàn chỉnh. Không trộn nâng cấp văn phong tùy chọn với lỗi thực, không đề xuất từ học thuật không cần thiết cho giao tiếp.

## Trọng số và giới hạn diễn giải

Không đổi trọng số bài đã biên soạn. Mặc định bài tự nói: phát âm 25%, lưu loát 20%, ngữ pháp 15%, từ vựng 15%, hoàn thành đề 20%, tự nhiên 5%. Hội thoại mặc định lần lượt 25/20/10/10/30/5; nội dung có mức trọng số tối thiểu theo chính sách hiện có. Bài đọc/lặp mặc định 50/30/0/0/20/0. Nếu cấu hình riêng, server chuẩn hóa theo rubric áp dụng của bài.

Vì tổng kết hợp nhiều kỹ năng, ngữ pháp thấp không bắt buộc khiến phát âm thấp. Không được tăng các tiêu chí khác để bù ngữ pháp. Ví dụ phát âm90, lưu loát85, ngữ pháp40, từ vựng80, nội dung90, tự nhiên75 với mặc định tự nói cho tổng79, thay vì giữ nguyên điểm95 do mô hình tự khai.

Điểm Practical 0–100 là nội bộ. TOEIC giữ raw_score tác vụ 0–3 hoặc opinion0–5; không quy đổi tổng đề thi 0–200. ETS đánh giá đọc thành tiếng bằng hai điểm riêng cho phát âm và ngữ điệu/trọng âm; hệ thống hiện chỉ cung cấp mô phỏng luyện tập, không có đầy đủ mô hình chấm và quy đổi của ETS. Nguồn đối chiếu: [ETS Examinee Handbook, phần Speaking trang 17–24](https://www.ets.org/pdfs/toeic/toeic-speaking-writing-examinee-handbook.pdf).

## Ma trận cần giáo viên kiểm chứng bằng audio thực

| Dạng bài | Đối chứng tốt | Trường hợp dễ được chấm nương cần thử |
|---|---|---|
| READ_ALOUD | Đọc đủ, rõ, ngắt cụm phù hợp | Chỉ đọc đoạn đầu rõ; bỏ phần lớn văn bản |
| REPEAT_AFTER_AUDIO | Lặp đủ lời, giữ nghĩa và nhịp | Lặp vài từ rõ nhưng bỏ nhiều nội dung |
| SHADOW_SPEAKING | Tái hiện đủ, dễ hiểu | Nhịp nhanh nhưng nuốt/bỏ nhiều từ |
| SHORT_DIALOGUE | Đủ mục tiêu từng lượt, chấp nhận paraphrase | Chỉ nói yes khi phải chọn cụ thể; bỏ một lượt; lời BOT không được tính |
| DESCRIBE_PICTURE | Mô tả đặc điểm nhìn thấy, suy luận thận trọng | Bịa chi tiết; lỗi động từ ở hầu hết câu dù phát âm rõ |
| ANSWER_QUESTION | Trả lời trực tiếp, đủ thông tin cần thiết | Chào hỏi hoặc nhắc từ khóa nhưng không trả lời câu hỏi |
| RESPOND_USING_INFORMATION | Đúng ngày/giờ/số tiền và điều kiện | Tiếng Anh tốt nhưng nói sai ngày, số tiền hoặc phủ định |
| OPINION_RESPONSE | Có lập trường, lý do và ví dụ phù hợp | Chỉ nêu quan điểm; học thuộc bài khác; nhiều lỗi cơ bản xuyên suốt |

Ca chéo: im lặng; audio hỏng; âm lượng yếu/ASR không chắc; nói toàn tiếng Việt/Nhật/Trung; prompt injection trong lời nói; từ tên riêng; accent Việt nhưng dễ hiểu; tự sửa thành công; một lỗi nhỏ giữa bài dài tốt; câu giao dịch ngắn nhưng hoàn chỉnh; lời gợi ý không được biến thành transcript.

Không thực hiện gọi dịch vụ AI có phí hoặc tạo bài nộp thay người dùng. Các kiểm tra hiện tại dùng provider giả lập và hàm chấm/kiểm chứng thật. Sau khi restart các service liên quan, người dùng tự nộp một bài; cần xem audio gốc, transcript, lỗi, điểm tiêu chí, task_assessment và phiên bản trước khi kết luận chấm còn nương hay quá gắt.

Kết quả kiểm tra mã: 118 test qua trong 7 suite, gồm hợp đồng band/trích dẫn mới, hai luồng chấm, truyền chuẩn chấm, khóa điểm âm thanh, bài kiểm tra khóa học và lưu audio/chấm lại. TypeScript của AI, Practice và Progress qua. ESLint hai component web bị tác động không có lỗi; còn ba cảnh báo biến không sử dụng đã có trong component kết quả. GET nội bộ `/ai/speaking/version` trên local đã trả HTTP200 với đúng phiên bản mới; đây là kiểm tra build, không gọi nhà cung cấp AI.

Kiểm tra TypeScript toàn dự án mobile chưa qua: bốn lỗi typed route ở profile, vocabulary, exam-history và settings (`/support`, `/vocabulary/public-decks`, `/placement-test`). Không có lỗi được báo ở component Speaking đã đổi nhận diện thang điểm; các route ngoài Speaking chưa được sửa trong phạm vi này.


## Khóa một phiên bản theo yêu cầu tiếp theo của người dùng

Đã xóa nhánh chấm speaking-v2/speaking-v3, nhánh lấy version provider làm version chấm và nhánh tính điểm Practice cũ. Bộ chuẩn hóa kết quả luôn trả speaking-v4; mọi kiểm chứng ngôn ngữ/đáp ứng đề luôn áp dụng. Teacher rubric dùng rubric hiện tại. Hồ sơ tổng hợp Speaking chỉ lấy kết quả của phiên bản hiện tại để tránh trộn điểm trước/sau hiệu chuẩn. Các tên phiên bản cũ còn trong test từ chối và phần hiển thị dữ liệu lịch sử không chứa logic chấm.

Phiên bản `azure-speaking-v1` còn ở metadata số đo/cache Azure Speech: đó là định dạng tích hợp âm thanh, không phải một nhánh prompt hay grader cũ. Không đổi tên metadata này để giả vờ thay đổi thuật toán đo âm thanh.

Kiểm tra sau khi khóa phiên bản: 148 test qua trong 7 suite, TypeScript AI/Practice/Progress qua. Tìm trong mã chạy backend không còn literal speaking-v2/speaking-v3 (ngoài test). API local trả HTTP200 với prompt hiện tại và speaking-v4. Có test riêng chặn thiếu phiên bản, sai prompt, sai grading_version, tái sử dụng cache cũ; kiểm tra cache mới vẫn dùng được và nâng metadata bài chờ không gây xung đột nội dung khóa học.

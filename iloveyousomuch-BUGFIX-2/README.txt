ILOVEYOUSOMUCH — NETLIFY

LỖI ĐÃ SỬA TRONG BẢN NÀY (vòng cập nhật mới nhất):
- "Phải đăng nhập 2-3 lần mới vào được": bản trước có một dòng code buộc MỌI
  lần tải trang phải quay lại màn đăng nhập kể cả khi phiên vẫn còn hạn
  (đây là một thay đổi bị revert nhầm từ bản sửa trước đó) — đã khôi phục
  việc tự kiểm tra phiên đăng nhập hiện có. Ngoài ra, backend trước đây
  thực hiện 2 lượt đọc+ghi dữ liệu thừa cho việc "khởi tạo tài khoản giáo
  viên" trên MỌI request (kể cả khi tài khoản đã tồn tại từ lâu), và luôn
  băm mật khẩu bằng bcrypt (cố tình chạy chậm) mỗi khi học sinh đăng nhập
  dù tài khoản đã có sẵn — cả hai đều làm chậm đáng kể quá trình đăng nhập,
  khiến người dùng tưởng bấm không ăn và bấm lại nhiều lần. Đã sửa để các
  thao tác thừa này chỉ chạy đúng 1 lần khi thật sự cần, và đăng nhập giờ
  trả thẳng thông tin user để bớt 1 vòng gọi mạng.
- "Giáo viên giao bài, bên Exercises của giáo viên không hiện": nút
  "Exercises" ở thanh điều hướng trước đây hiện cho CẢ tài khoản giáo viên,
  nhưng API bài tập chỉ trả về bài của những ai là "member" của lớp — mà
  tài khoản giáo viên thì không bao giờ là member nên luôn thấy trống, gây
  hiểu lầm là bài chưa được giao. Đã bỏ nút "Exercises" khỏi giao diện giáo
  viên (giáo viên xem đề đã giao qua "Teacher Studio" → mục Exams).
- Highlight khi làm bài: đã có thể xóa từng đoạn đã tô nhầm (bấm lại đúng
  đoạn đó), thêm 5 màu để chọn (hiện bảng màu nhỏ ngay sau khi bôi đen chữ).
- Lỗi tô màu bị "gãy chữ"/tách dòng sai khi bôi đen xuyên qua 2 đoạn văn:
  nguyên nhân là cách bọc highlight cũ cắt rồi chèn lại nguyên khối HTML,
  nếu vùng chọn đi qua ranh giới 2 thẻ <p> thì chèn nhầm thẻ đoạn văn vào
  giữa một đoạn văn khác, khiến trình duyệt tự "sửa" bằng cách tách dòng bất
  thường. Đã viết lại theo cách chỉ tách và bọc từng đoạn chữ (text node)
  giao với vùng chọn, không đụng đến cấu trúc thẻ <p>/<div> gốc — an toàn
  với mọi trường hợp bôi đen xuyên nhiều đoạn văn.

DEPLOY:
1. Tạo một site mới trên Netlify (hoặc dùng site cũ).
2. Upload toàn bộ project này hoặc connect GitHub repo chứa project này.
3. Build command: npm run build
4. Publish directory: public
5. Functions directory: netlify/functions

QUAN TRỌNG — CẤU HÌNH TÀI KHOẢN GIÁO VIÊN (bảo mật):
Email và mật khẩu giáo viên KHÔNG còn được ghi cứng (hardcode) trong source
code hay trong file README này nữa, để tránh lộ ra ngoài nếu bạn chia sẻ
project hoặc đẩy lên một GitHub repo công khai.

Vào Netlify → chọn site này → Site configuration → Environment variables →
Add a variable, tạo 2 biến:
  TEACHER_EMAIL     = email bạn muốn dùng để đăng nhập giáo viên
  TEACHER_PASSWORD  = mật khẩu bạn muốn dùng

Sau khi thêm biến môi trường, deploy lại site (Trigger deploy) để áp dụng.
Nếu bạn KHÔNG cấu hình 2 biến trên, hệ thống sẽ tự dùng tạm giá trị mặc
định cũ (email/mật khẩu bạn đã đặt lúc đầu) — nhưng nên đổi qua Environment
Variables càng sớm càng tốt, đặc biệt nếu source code này từng được đưa
lên một nơi người khác có thể xem được.

Lưu ý: biến môi trường chỉ được dùng để KHỞI TẠO tài khoản giáo viên lần
đầu tiên (khi database "iloveyousomuch-data" trên Netlify Blobs còn trống).
Nếu muốn đổi mật khẩu sau khi đã dùng thử, cách đơn giản nhất là vào
Netlify → Blobs → xoá store "iloveyousomuch-data" rồi deploy lại (lưu ý:
thao tác này xoá luôn toàn bộ lớp học/đề thi/kết quả đã có).

Bản này dùng Netlify Functions + Netlify Blobs cho dữ liệu dùng chung.
Đây vẫn là bản MVP dùng 1 blob JSON dùng chung — đã bổ sung cơ chế ghi
"optimistic concurrency" (đọc lại + kiểm tra etag trước khi ghi, tự thử
lại nếu có người ghi đè cùng lúc) để giảm rủi ro mất dữ liệu khi nhiều học
sinh thao tác gần như đồng thời. Nếu lớp học rất đông và bạn thấy vẫn còn
tình trạng dữ liệu không đồng bộ, nên chuyển sang Postgres/Supabase/Neon.

CÁC LỖI ĐÃ SỬA TRONG BẢN NÀY:
- Highlight bài đọc: bấm lại vào đúng đoạn đã tô để XOÁ highlight đó
  (trước đây không xoá được, và việc tô cũng dễ bị lỗi khi chọn chữ đè
  lên vùng đã tô hoặc chọn qua nhiều đoạn/thẻ khác nhau).
- "Show answers after submission": trước đây tick chọn nhưng không có
  tác dụng gì — giờ nếu bật, sau khi nộp bài học sinh sẽ thấy đáp án đúng
  từng câu + phần giải thích giáo viên đã viết.
- Đăng nhập: trước đây MỌI lần tải/refresh trang đều bắt đăng nhập lại
  dù phiên đăng nhập vẫn còn hạn — giờ trang sẽ tự kiểm tra phiên đăng
  nhập hiện có trước, chỉ bắt đăng nhập khi thực sự chưa đăng nhập hoặc
  phiên đã hết hạn (mặc định 12 giờ).
- Giáo viên giờ có thể xem lại TOÀN BỘ đề đã xuất bản (mục "Exams" trong
  Teacher Studio) và bấm Edit để sửa — trước đây không có màn hình này
  nên giáo viên không thấy/không sửa được đề đã giao. Sửa xong bấm "Save
  changes" sẽ RESET dữ liệu làm bài cũ của học sinh cho đúng đề đó.
- Dán bài đọc (reading passage): giờ có xử lý riêng cho sự kiện paste để
  giữ định dạng chữ đậm/nghiêng/gạch chân/font khi dán từ Word hoặc
  Google Docs (đồng thời lọc bỏ mã độc/script ẩn trong nội dung dán vào).
- "Chỉ 1 học sinh thấy bài được giao, học sinh khác báo chưa đăng nhập":
  nguyên nhân là nhiều request ghi dữ liệu cùng lúc (đăng nhập, vào lớp...)
  có thể ghi đè lên nhau do dùng chung 1 file dữ liệu không có khoá — đã
  thêm cơ chế kiểm tra + tự thử lại khi ghi (xem mục "optimistic
  concurrency" phía trên).

CÁC TÍNH NĂNG MỚI ĐÃ THÊM:
- Mục "Exams" trong Teacher Studio: xem & sửa đề đã xuất bản.
- Mục "Progress": bảng theo dõi điểm/số lần làm bài của từng học sinh.
- Nút "Xóa tài khoản" học sinh (khác với "Kick" — Kick chỉ gỡ khỏi 1 lớp,
  còn Xóa tài khoản sẽ xoá hẳn tài khoản + toàn bộ lịch sử làm bài).
- Đảo thứ tự câu hỏi theo cụm cùng dạng (vd. 4 câu True/False/Not Given
  sẽ đổi chỗ ngẫu nhiên cho nhau mỗi lượt thi, và với câu trắc nghiệm thì
  thứ tự các phương án A/B/C/D cũng được đảo).
- Rời khỏi tab/ứng dụng trong lúc thi (chuyển tab, thu nhỏ, khoá màn
  hình...) sẽ tự động nộp bài ngay khi phát hiện lần đầu tiên.
- Nút mũi tên lên/xuống để sắp xếp lại thứ tự câu hỏi khi soạn đề.
- Giới hạn số lần làm bài hiển thị rõ trên nút "Start" (tự vô hiệu hoá
  khi học sinh đã hết lượt).

CÁC CHỨC NĂNG NỀN ĐÃ CÓ TỪ TRƯỚC (không đổi):
- Teacher/student login, class code do giáo viên tự đặt
- Class capacity tối đa 50 (giáo viên có thể đặt thấp hơn)
- Join/kick student, publish exam, duration/max attempts
- Reading/question split pane, cuộn độc lập, kéo giãn 2 khung
- 14 dạng câu hỏi IELTS, ô giải thích riêng cho mỗi câu
- Timer tự động nộp bài khi hết giờ


BẢN CẬP NHẬT QUESTION BUILDER
- Giữ đúng 14 dạng IELTS Reading trong dropdown.
- Mỗi dạng hiển thị editor phù hợp: True/False/Not Given, Yes/No/Not Given, Multiple Choice, các dạng Matching, Completion, Diagram Label và Short Answer.
- Multiple Choice có danh sách A/B/C/D; các dạng cố định có dropdown đáp án; Matching/Diagram Label có danh sách lựa chọn; Completion/Short Answer hỗ trợ nhiều đáp án được chấp nhận.
- Mỗi câu có ô Question/Statement rich-text và ô Explanation rich-text riêng.
- Rich text hỗ trợ in đậm, nghiêng, gạch chân, font và cỡ chữ; paste từ Word/Google Docs được lọc và giữ định dạng.
- Student view hiển thị các loại câu hỏi tương ứng thay vì luôn dùng một ô nhập chung.

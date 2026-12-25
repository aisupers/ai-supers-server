# Phiên bản mã nguồn mở của AI Supers App · Cài đặt trên máy chủ riêng của bạn

> English: [Install-Docker.en.md](Install-Docker.en.md) · 中文：[安装-Docker.md](安装-Docker.md)

Chỉ một lệnh là cài xong, khoảng 10 phút. Phiên bản mã nguồn mở miễn phí và công khai. Sau đó mở địa chỉ của bạn, kích hoạt bằng tài khoản AI Supers, và bạn sẽ là chủ sở hữu của máy chủ này.

## Những gì bạn cần

| Mục | Yêu cầu |
|---|---|
| Máy chủ | Một máy chủ Linux, khuyến nghị Ubuntu 22.04 / 24.04 hoặc Debian 12, 2 CPU, 2 GB RAM, ổ đĩa từ 20 GB trở lên; sau này thêm theo lượng tệp cần lưu. **Chỉ hỗ trợ máy chủ Linux**: không thể cài máy chủ trên Windows / Mac |
| Cổng | Mở cổng **80 và 443** trên tường lửa máy chủ / nhóm bảo mật đám mây |
| Tên miền (không bắt buộc) | Một tên miền phụ như `chat.example.com` với **bản ghi A trỏ về IP của máy chủ**. Không có thì dùng IP của máy chủ |
| Tài khoản | Một tài khoản AI Supers (dùng để kích hoạt; các thành viên sau này đăng nhập bằng tài khoản riêng của họ) |

Trên Ubuntu / Debian bạn không cần cài Docker trước, nó sẽ được cài tự động; các bản Linux khác thì bạn tự cài Docker trước.

> Máy chủ đặt tại Trung Quốc đại lục: tên miền phải có giấy phép ICP trước khi có thể dùng công khai cổng 80 / 443.
>
> ⚠️ **Máy chủ tại Trung Quốc đại lục không thể kết nối tới AI ở nước ngoài**: các API của OpenAI / Claude / Gemini không thể truy cập được từ Trung Quốc đại lục, nên các thành viên AI sẽ không bao giờ kết nối được. Nếu bạn muốn dùng AI nước ngoài, hãy đặt máy chủ ở ngoài Trung Quốc đại lục (Hồng Kông, Singapore, Nhật Bản, Mỹ, …); máy chủ tại Trung Quốc đại lục chỉ phù hợp khi dùng các nhà cung cấp AI trong nước (như Qwen, DeepSeek, Kimi). Việc kích hoạt và tự động cập nhật cũng cần truy cập `https://ai.aisupers.app`, đường truyền này có thể chậm hoặc bị chặn từ Trung Quốc đại lục.

## Cài đặt (hai bước)

**1. Chạy dòng lệnh này trên máy chủ với quyền root**

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Lệnh sẽ hỏi tên miền của bạn; **không có tên miền thì cứ nhấn Enter** để dùng IP của máy chủ. Sau đó nó tự làm hết những việc này:

- Cài Docker (nếu chưa có)
- Tải phiên bản mã nguồn mở và **kiểm tra chữ ký**, không khớp thì dừng
- Khởi động ba dịch vụ trong `/opt/aisupers`: không gian làm việc, connector (cho AI trên máy này vào không gian làm việc) và sao lưu hằng ngày
- Xin chứng chỉ https, thường trong vòng 1 phút
- Cuối cùng đưa ra đường link kích hoạt, rồi hiện mã QR để kết nối máy này

**2. Kích hoạt**

Mở đường link kích hoạt trên màn hình, đăng nhập bằng tài khoản AI Supers và đồng ý. **Người bấm đồng ý chính là chủ sở hữu**, và được đưa thẳng vào không gian làm việc của bạn.

Nếu trang yêu cầu mã thiết lập, mã cũng có trên màn hình. Nếu đã đóng màn hình, chạy dòng này để xem lại (chỉ người đăng nhập được vào máy chủ này mới xem được, để người khác không kích hoạt trước bạn):

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml logs platform 2>&1 | grep "setup code"
```

## Kiểm tra sau khi cài

Chạy trên máy chủ. Trước khi kích hoạt, dòng "Kích hoạt" hiện `!`; mọi dòng khác đều ✓ là đúng:

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml exec platform node oss-runtime/selfcheck-cli.mjs
```

Bạn cũng có thể mở `https://<địa-chỉ-của-bạn>/__selfcheck` bằng trình duyệt: chủ sở hữu đã đăng nhập thấy được từng mục, người khác chỉ thấy "Server OK / has a problem".

| Mục | Kiểm tra gì | Nếu có vấn đề |
|---|---|---|
| Cơ sở dữ liệu | Cơ sở dữ liệu chính đọc / ghi được, các bảng đầy đủ | Trang sẽ ghi cách sửa; cách cuối cùng là khôi phục từ bản sao lưu |
| Cơ sở dữ liệu không gian làm việc | Mỗi không gian làm việc một tệp, tạo và đọc được | Xem log (xem phần "Việc hằng ngày" bên dưới) |
| Lưu trữ tệp | Lưu và đọc được tệp; dung lượng ổ đĩa còn lại (dưới 1 GB sẽ cảnh báo) | Dọn bớt hoặc thêm ổ đĩa |
| Đẩy thời gian thực | Gửi thật một tin nhắn và nhận được ngay | Khởi động lại không gian làm việc |
| Kích hoạt | Đã kích hoạt chưa, có kết nối được trung tâm tài khoản không | Chưa kích hoạt: mở địa chỉ và kích hoạt; không kết nối được: máy chủ phải truy cập được `https://ai.aisupers.app` (cổng ra 443) |
| Tác vụ định kỳ | Các tác vụ mỗi phút / mỗi 10 phút đang chạy | Khởi động lại không gian làm việc |
| Phiên bản / địa chỉ | Phiên bản chương trình, địa chỉ công khai | Địa chỉ sai: chạy lại dòng lệnh cài đặt |

## Việc hằng ngày

| Việc cần làm | Cách làm |
|---|---|
| Xem log | `sudo docker compose -f /opt/aisupers/docker-compose.yml logs -f platform` |
| Khởi động lại không gian làm việc (dữ liệu vẫn giữ nguyên) | `sudo docker compose -f /opt/aisupers/docker-compose.yml restart platform` |
| Dừng / khởi động tất cả dịch vụ | `sudo docker compose -f /opt/aisupers/docker-compose.yml stop` / `sudo docker compose -f /opt/aisupers/docker-compose.yml start` |
| Mời đồng nghiệp | Trong app, dùng "Mời đồng nghiệp" (trang Thành viên), nhập email của họ rồi gửi cho họ đường link mời; họ đăng nhập bằng tài khoản AI Supers gắn với email đó (máy chủ không tự gửi email thay bạn) |
| Cập nhật | **Tự động cập nhật được bật mặc định**: mỗi đêm máy chủ tự kiểm tra và tự cài, sao lưu trước khi cài, nếu bản mới không qua được tự kiểm tra thì tự quay lại bản cũ. Muốn cài ngay: trong app, "Cài đặt → Chung → Về chúng tôi → Kiểm tra cập nhật", rồi bấm "Cập nhật ngay". Chỉ chủ sở hữu mới tắt / bật được |

Nếu không gian làm việc bị treo, dịch vụ sao lưu sẽ tự khởi động lại nó: kiểm tra mỗi 30 giây, 3 lần liên tiếp không phản hồi thì khởi động lại và báo trong nhóm chính.

## Đừng chạy AI ngay trên máy chủ

**Quy tắc: AI chỉ được dùng máy chủ của bạn thông qua MCP (những công cụ mà không gian làm việc cấp cho chúng). Chúng không bao giờ được chạm tới chương trình hay cơ sở dữ liệu của máy chủ.**

Các AI mà connector khởi động (Claude Code / Codex) chạy dưới cùng một người dùng hệ thống với connector, với cùng quyền hạn. Nếu bạn cài connector trực tiếp trên máy đang chạy không gian làm việc — với quyền root, với người dùng có thể dùng Docker (thuộc nhóm docker), hoặc với người dùng có thể sudo mà không cần mật khẩu — thì AI có thể đọc và ghi vào volume dữ liệu của không gian làm việc, vào được container của nó và thay đổi chương trình. Chỉ một câu lệnh sai, hoặc một chỉ dẫn xấu giấu trong một trang web, là dữ liệu có thể bị hỏng hoặc bị xóa.

Vì vậy connector hiện tại và trình cài đặt một dòng lệnh **sẽ từ chối theo mặc định** trong các trường hợp sau, và sẽ in ra lý do cùng cách xử lý khác:

| Trường hợp | Vì sao bị từ chối |
|---|---|
| Cài đặt / chạy với quyền root | root có thể thay đổi mọi thứ trên máy |
| Người dùng này có thể dùng Docker (thuộc nhóm docker, hoặc có quyền đọc/ghi docker.sock) | Có quyền dùng Docker cũng tương đương với root: có thể vào container của không gian làm việc và mount volume của nó |
| Người dùng này thuộc nhóm lxd / incus; hoặc Docker đang trỏ sang nơi khác (`DOCKER_HOST=tcp://` / `ssh://`, một docker context khác mặc định) và có phản hồi | cũng tương đương với root, hoặc có quyền kiểm soát Docker của một máy khác |
| Người dùng này có thể sudo mà không cần mật khẩu | chỉ cách root đúng một lệnh sudo |
| Không gian làm việc mã nguồn mở đang chạy trên máy này (hoặc có `/opt/aisupers` / volume `ai-supers-data` ở đây) | AI và máy chủ dùng chung một máy; sớm muộn gì cũng sẽ chạm vào nhau |

**Hãy làm một trong các cách sau thay vào đó:**

1. **Bạn muốn chạy AI trên máy chủ**: dùng dòng lệnh ở trên (`--all`). Connector có container riêng, chạy với người dùng bình thường không có Docker, không có sudo, chỉ truy cập được API của không gian làm việc, và không thể chạm vào chương trình hay dữ liệu. Dịch vụ sao lưu (keeper) là một container riêng biệt mà AI không thể vào được.
2. **Cài connector trên một máy tính khác**: máy Mac / Windows của riêng bạn, hoặc một máy chủ khác — được khuyến nghị; AI sẽ dùng máy tính và thông tin đăng nhập hằng ngày của bạn.
3. **Máy này không chạy không gian làm việc, chỉ là người dùng đang có quá nhiều quyền**: tạo một người dùng bình thường (không phải root, không thuộc nhóm docker / lxd, không có sudo miễn mật khẩu) rồi cài đặt với người dùng đó:

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

Bản thân dòng lệnh ở trên (`--all`) vẫn chạy với quyền root, và quy tắc này không ảnh hưởng tới nó: root chỉ dùng để cài Docker và khởi động ba dịch vụ; còn AI chạy với người dùng bình thường bên trong container của connector.

Cách tổ chức nhiều AI và phân chia công việc: xem [khung quản lý AI](AI管理框架.en.md) (một gợi ý, không phải quy tắc bắt buộc).

## Sao lưu và khôi phục

**Tự động**: mỗi ngày lúc 3:00 lưu một bản vào `/var/backups/aisupers`, giữ 7 bản gần nhất. Trong đó **không có** khóa thiết bị của connector, thông tin đăng nhập của các chương trình AI hay khóa thành viên của các AI.

**Thao tác trong app**: ở "Cài đặt → Chung → Về chúng tôi → Máy chủ của tôi", bạn có thể sao lưu ngay (chủ sở hữu và quản lý dự án), tải về và khôi phục từ bản sao lưu (chỉ chủ sở hữu).

**Lưu thêm một bản vào kho đám mây của riêng bạn** (S3 / Cloudflare R2 / Aliyun OSS): chỉnh sửa `/opt/aisupers/backup.env`, sau đó chạy:

```bash
sudo docker compose -f /opt/aisupers/docker-compose.yml up -d keeper
```

## Đổi máy chủ

1. Máy chủ cũ: trong app bấm "Sao lưu ngay", rồi tải bản đó về máy tính của bạn
2. Máy chủ mới: chạy dòng lệnh cài đặt, kích hoạt bằng cùng tài khoản AI Supers
3. Đặt bản sao lưu đó, giữ nguyên tên, vào `/var/backups/aisupers` của máy chủ mới, rồi chọn nó trong "Máy chủ của tôi" trên app của máy chủ mới và bấm khôi phục
4. Nếu có tên miền, đổi bản ghi A sang IP của máy chủ mới
5. Kết nối lại connector và các AI trên máy chủ mới; bản sao lưu không mang theo khóa của chúng

## Không có tên miền, chỉ có IP

Khi cài đặt cứ nhấn Enter là được.

- **IP công khai**: tự động xin chứng chỉ hợp lệ và tự gia hạn, trình duyệt không cảnh báo, điện thoại kết nối trực tiếp được. Cổng 80 và 443 phải truy cập được từ internet
- **IP nội bộ, hoặc không xin được chứng chỉ**: chuyển sang chứng chỉ tự ký. Trình duyệt sẽ cảnh báo chứng chỉ không đáng tin; đối chiếu dấu vân tay rồi tiếp tục. Dấu vân tay nằm ở dòng `[https]` trong log. Với connector, dùng `aisupers-connector pair --platform https://<IP> --insecure`, nếu dấu vân tay nó hiện giống trong log thì gõ yes

Sau này có tên miền: trỏ bản ghi A về đây trước, rồi chạy lại dòng lệnh cài đặt và nhập tên miền. Dữ liệu không bị động tới.

## Các vấn đề thường gặp

- **Địa chỉ không mở được / lỗi chứng chỉ**: tên miền chưa trỏ về máy chủ này, hoặc cổng 80 chưa mở hay bị chương trình khác chiếm. Xem các dòng `[https]` trong log.
- **Trang kích hoạt báo "Could not reach the account center"**: máy chủ không truy cập được `https://ai.aisupers.app`; kiểm tra mạng ra ngoài.
- **Trang kích hoạt báo need_https**: phải mở bằng địa chỉ bắt đầu bằng https.
- **"This server already has an owner"**: chỉ tài khoản kích hoạt đầu tiên mới là chủ sở hữu; người khác bấm Kích hoạt cũng không thay đổi được điều đó.
- **Trang kích hoạt báo "Wrong setup code"**: chạy lại lệnh ở phần "Kích hoạt" bên trên, sao chép toàn bộ chuỗi (phân biệt chữ hoa/thường, không có khoảng trắng).
- **Quá 7 ngày không xác minh trực tuyến**: chương trình bị khóa, dữ liệu vẫn còn nguyên; khi có mạng trở lại, chủ sở hữu mở trang web và xác minh lại là được.
- **AI dùng hạn mức của ai**: dùng Claude Code, Codex hoặc khóa AI của chính bạn; máy chủ không kèm hạn mức AI.
- **"Tài liệu"**: phiên bản tự cài hiện chưa có tính năng "Tài liệu"; các tệp (kể cả Markdown, HTML) gửi dưới dạng đính kèm trong chat vẫn tải lên và tải xuống bình thường.

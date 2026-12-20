# Phiên bản mã nguồn mở của AI Supers App · Cài đặt trên máy chủ riêng của bạn bằng Docker

> English: [Install-Docker.en.md](Install-Docker.en.md) · 中文：[安装-Docker.md](安装-Docker.md)

Chỉ một lệnh (hoặc một lệnh `docker run`), khoảng 10 phút. Phiên bản mã nguồn mở miễn phí và công khai. Sau đó mở tên miền của bạn, kích hoạt bằng tài khoản AI Supers, và bạn sẽ là chủ sở hữu của máy chủ này.

## Những gì bạn cần

| Mục | Yêu cầu |
|---|---|
| Máy chủ | Một máy chủ Linux (Ubuntu / Debian / CentOS…), khuyến nghị 2 CPU và 2 GB RAM; dung lượng ổ đĩa tùy vào số lượng tệp bạn lưu giữ (đo thực tế: image nặng khoảng 550 MB, lần build đầu tiên còn tải thêm image gốc node:24-slim khoảng 330 MB; một volume dữ liệu mới chỉ vài MB, mỗi lần cập nhật tự động sẽ giữ lại một bản sao của chương trình mới khoảng 45 MB, cộng thêm một điểm khôi phục vài MB; sau đó dung lượng chủ yếu tăng theo các tệp được tải lên). **Chỉ hỗ trợ máy chủ Linux; chạy trên Windows / Mac cần bạn tự dựng máy ảo — không được hỗ trợ, không khuyến khích.** |
| Docker | Chưa cài thì chạy: `curl -fsSL https://get.docker.com \| sh` |
| Tên miền | Một tên miền phụ như `chat.example.com` với **bản ghi A trỏ về IP của máy chủ** (việc kích hoạt và đăng nhập cần https; container tự xin chứng chỉ) |
| Cổng | Mở cổng **80 và 443** trên tường lửa máy chủ / nhóm bảo mật đám mây (cổng 80 cần để xin chứng chỉ) |
| Tài khoản | Một tài khoản AI Supers (dùng để kích hoạt; các thành viên sau này đăng nhập bằng tài khoản riêng của họ) |

> Máy chủ đặt tại Trung Quốc đại lục: tên miền phải có giấy phép ICP trước khi có thể dùng công khai cổng 80 / 443.
>
> ⚠️ **Máy chủ tại Trung Quốc đại lục không thể kết nối tới AI ở nước ngoài**: các API của OpenAI / Claude / Gemini không thể truy cập được từ Trung Quốc đại lục, nên các thành viên AI sẽ không bao giờ kết nối được. Nếu bạn muốn dùng AI nước ngoài, hãy đặt máy chủ ở ngoài Trung Quốc đại lục (Hồng Kông, Singapore, Nhật Bản, Mỹ, …); máy chủ tại Trung Quốc đại lục chỉ phù hợp khi dùng các nhà cung cấp AI trong nước. Việc kích hoạt và tự động cập nhật cũng cần truy cập `https://ai.aisupers.app`, đường truyền này có thể chậm hoặc bị chặn từ Trung Quốc đại lục.

## Cài đặt (ba bước)

Phiên bản mã nguồn mở **công khai — không cần đăng nhập, không cần thanh toán**. Chọn một trong hai cách:

**1A. Một lệnh duy nhất (khuyến nghị)** — chạy với quyền root trên máy chủ Linux (lệnh sẽ tự cài Docker nếu cần và hỏi tên miền của bạn):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Lệnh sẽ: cài Docker → tải phiên bản mã nguồn mở về và **kiểm tra chữ ký** (dừng lại nếu không khớp) → khởi động ba dịch vụ: không gian làm việc (workspace), connector và sao lưu hằng ngày → cung cấp mã thiết lập để bạn kích hoạt → hiển thị mã QR để kết nối máy này. Xem phần "Cài đặt trên một máy duy nhất" bên dưới. Khi xong, chuyển sang bước 3, "Kích hoạt".

**1B. Chỉ dùng image Docker** — bạn đã dùng Docker và chỉ muốn chạy không gian làm việc: dùng image công khai chính thức, **không cần đăng nhập, không cần build** (thay `chat.example.com` bằng tên miền của bạn):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

Image có hai bản `linux/amd64` và `linux/arm64`; Docker sẽ tự chọn bản phù hợp. Các tag phiên bản khớp với bản phát hành chính thức của App (ví dụ `:1.1.830`); `latest` luôn là bản phát hành mới nhất.

> **Máy chủ tại Trung Quốc đại lục: hãy cấu hình mirror cho registry của Docker trước** (nếu không, việc pull image sẽ bị treo).
> Thêm đoạn sau vào `/etc/docker/daemon.json` (máy chủ Tencent Cloud: dùng mirror có sẵn `https://mirror.ccs.tencentyun.com`; Alibaba Cloud: dùng địa chỉ hiển thị trong Container Registry → Image Accelerator):
> ```json
> { "registry-mirrors": ["https://mirror.ccs.tencentyun.com"] }
> ```
> Sau đó chạy `sudo systemctl restart docker`. `ghcr.io` cũng có thể chậm từ Trung Quốc đại lục; nếu không pull được, hãy dùng máy chủ đặt ngoài Trung Quốc đại lục.

**2. Lần khởi động đầu tiên**

Ở lần khởi động đầu tiên, hệ thống sẽ tạo cơ sở dữ liệu, sinh ra các khóa riêng của máy chủ này và một **mã thiết lập**, đồng thời xin chứng chỉ https cho tên miền (thường trong vòng một phút).

**3. Kích hoạt**

Trước tiên hãy lấy mã thiết lập (chỉ ai đọc được log của container mới có, nên không ai khác có thể kích hoạt trước bạn):

```bash
docker logs ai-supers 2>&1 | grep "setup code"
```

Mở `https://chat.example.com` → trang kích hoạt → nhập mã thiết lập → nhấp "Kích hoạt bằng tài khoản AI Supers" → đăng nhập và đồng ý.
**Ai là người đồng ý sẽ trở thành chủ sở hữu**, và được đưa thẳng vào không gian làm việc của họ. Sau khi kích hoạt, mã này sẽ không còn được in ra trong log nữa (nó vẫn được giữ trong tệp `setup-code` của volume).

## Kiểm tra cài đặt

Chạy lệnh này trên máy chủ (kết quả đầy đủ; trước khi kích hoạt, dòng "Kích hoạt" sẽ hiện `!`, mọi dòng khác đều phải có dấu ✓):

```bash
docker exec ai-supers node oss-runtime/selfcheck-cli.mjs --en
```

Trên trình duyệt, `https://chat.example.com/__selfcheck` chỉ hiện cho khách "Server OK / has a problem"; còn chủ sở hữu, khi đã đăng nhập vào app, sẽ thấy đầy đủ từng dòng (phiên bản, dung lượng ổ đĩa v.v. không hiển thị cho người ngoài). Các dòng:

| Mục | Kiểm tra gì | Nếu không xanh thì làm sao |
|---|---|---|
| Cơ sở dữ liệu | Cơ sở dữ liệu chính đọc / ghi được, các bảng đầy đủ | Trang này sẽ chỉ cách khắc phục; giải pháp cuối cùng: khôi phục từ `/data/backups` |
| Cơ sở dữ liệu không gian làm việc | Mỗi không gian làm việc một tệp SQLite; tạo + đọc đều hoạt động | Xem `docker logs ai-supers` |
| Lưu trữ tệp | Tệp có thể lưu và đọc được; dung lượng trống (cảnh báo khi dưới 1 GB) | Dọn trống hoặc thêm dung lượng ổ đĩa |
| Đẩy trực tiếp (live push) | Một WebSocket thật được mở và tin nhắn thử đến ngay lập tức | Nếu bạn đặt reverse proxy riêng phía trước, nó phải chuyển tiếp WebSocket (xem "Đã chạy sẵn Nginx") |
| Kích hoạt | Đã kích hoạt hay chưa, lần xác minh gần nhất, trung tâm tài khoản có truy cập được không | Chưa kích hoạt: kích hoạt ở trang chủ; không truy cập được: máy chủ phải truy cập được `https://ai.aisupers.app` (cổng ra 443) |
| Tác vụ định kỳ | Các tác vụ chạy mỗi phút / mỗi 10 phút | Khởi động lại container |
| Phiên bản / địa chỉ | Phiên bản App, phiên bản Node, địa chỉ công khai | Không có địa chỉ: khởi động kèm `-e DOMAIN=…` |

Ngay sau khi cài đặt, trước khi kích hoạt, dòng "Kích hoạt" sẽ có màu hổ phách (nhắc nhở); nó sẽ chuyển sang xanh khi đã kích hoạt.

## Việc hằng ngày

| Việc cần làm | Lệnh |
|---|---|
| Xem log | `docker logs -f ai-supers` |
| Khởi động lại (dữ liệu vẫn giữ nguyên) | `docker restart ai-supers` |
| Dừng / khởi động | `docker stop ai-supers` / `docker start ai-supers` |
| Mời đồng nghiệp | Trong app: "Mời đồng nghiệp" (mục Thành viên) nhập email của họ → gửi cho họ đường link mời; họ đăng nhập bằng tài khoản AI Supers gắn với email đó (máy chủ không tự gửi email thay bạn) |
| Cập nhật | **Tự động cập nhật được bật mặc định**: mỗi khi app chính thức ra bản mới, phiên bản mã nguồn mở cũng ra cùng số phiên bản ngay trong ngày; máy chủ của bạn kiểm tra mỗi đêm (`DAILY_AT`, mặc định 03:17) và tự cài đặt — một điểm khôi phục sẽ được tạo trước, và nếu phiên bản mới không qua được tự kiểm tra thì sẽ tự động rollback. Công tắc này nằm trong app ở "Cài đặt → Chung → Giới thiệu → Kiểm tra cập nhật" (hoặc mở `https://chat.example.com/oss/updates`); chỉ chủ sở hữu mới tắt / bật được, và "Kiểm tra cập nhật" / "Cập nhật ngay" trên cùng trang sẽ cài ngay lập tức. Thủ công (nếu bạn cài bằng image Docker): `docker pull ghcr.io/aisupers/ai-supers-server:latest`, sau đó `docker rm -f ai-supers` rồi chạy lại đúng lệnh `docker run` cũ (vẫn cùng `-v ai-supers-data:/data`, dữ liệu không bị động tới) |

## Cài đặt trên một máy duy nhất: không gian làm việc + connector + sao lưu hằng ngày (một lệnh)

Để đưa luôn các AI của máy chủ này vào không gian làm việc và sao lưu mỗi ngày, hãy chạy lệnh này thay cho ba bước ở trên (Linux, với quyền root; sẽ cài Docker, dùng cổng 80 / 443):

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Lệnh sẽ: cho bạn biết máy này có thể chạy cùng lúc bao nhiêu AI → hỏi tên miền → tải về và kiểm tra chữ ký, build image ngay trên máy → khởi động ba dịch vụ trong `/opt/aisupers` (không gian làm việc / connector / dịch vụ sao lưu) → cấp mã thiết lập để bạn kích hoạt → hiện mã QR trên terminal để kết nối máy này từ App. Connector giao tiếp với không gian làm việc ngay trong máy; không có gì đi ra ngoài.

- Sao lưu: mỗi ngày lúc 03:00 vào `/var/backups/aisupers`, giữ 7 bản gần nhất; **không bao giờ** chứa khóa thiết bị của connector, thông tin đăng nhập của các chương trình AI hay khóa thành viên của các AI. App → Cài đặt → Chung → Giới thiệu → Máy chủ của tôi hiển thị ba dịch vụ, sao lưu ngay (chủ sở hữu và quản lý dự án), tải về và khôi phục (chỉ chủ sở hữu).
- Một bản sao trong kho lưu trữ đám mây của riêng bạn (S3 / Cloudflare R2 / Aliyun OSS): chỉnh sửa `/opt/aisupers/backup.env`, sau đó chạy `cd /opt/aisupers && docker compose up -d keeper`.
- Nếu không gian làm việc ngừng phản hồi: dịch vụ sao lưu kiểm tra mỗi 30 giây, khởi động lại sau 3 lần liên tiếp không phản hồi và báo việc này trong nhóm chính của không gian làm việc.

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

1. **Bạn muốn chạy AI trên máy chủ**: dùng cách cài đặt trên một máy duy nhất ở trên (`--all`). Connector có container riêng, chạy với người dùng bình thường không có Docker, không có sudo, chỉ truy cập được API của không gian làm việc, và không thể chạm vào chương trình hay dữ liệu. Dịch vụ sao lưu (keeper) là một container riêng biệt mà AI không thể vào được.
2. **Cài connector trên một máy tính khác**: máy Mac / Windows của riêng bạn, hoặc một máy chủ khác — được khuyến nghị; AI sẽ dùng máy tính và thông tin đăng nhập hằng ngày của bạn.
3. **Máy này không chạy không gian làm việc, chỉ là người dùng đang có quá nhiều quyền**: tạo một người dùng bình thường (không phải root, không thuộc nhóm docker / lxd, không có sudo miễn mật khẩu) rồi cài đặt với người dùng đó:

```bash
sudo adduser aiworker
su - aiworker
curl -fsSL https://aisupers.app/connect/install.sh | sh
```

Bản thân lệnh cài đặt trên một máy duy nhất (`--all`) vẫn chạy với quyền root: root chỉ dùng để cài Docker và khởi động ba dịch vụ; còn AI chạy với người dùng bình thường bên trong container của connector.

Cách tổ chức nhiều AI và phân chia công việc: xem [khung quản lý AI](AI管理框架.en.md) (một gợi ý, không phải quy tắc bắt buộc).

## Dữ liệu nằm ở đâu, và sao lưu

Mọi thứ đều nằm trong volume `ai-supers-data` (`/data` bên trong container):

| Đường dẫn | Là gì |
|---|---|
| `control.db` | Cơ sở dữ liệu chính (tài khoản, danh sách không gian làm việc, trạng thái kích hoạt) |
| `do/BoardWorkspaceDO/*.sqlite` | **Mỗi không gian làm việc một cơ sở dữ liệu** (tin nhắn, nhóm, thành viên, việc cần làm…) |
| `storage/` | Hình ảnh và tệp đã tải lên |
| `secrets.json` | Các khóa riêng của máy chủ này (được tạo ở lần khởi động đầu tiên). **Giữ bí mật**; nếu mất, mọi người sẽ phải đăng nhập lại |
| `setup-code` | Mã thiết lập (dùng để kích hoạt, được tạo ở lần khởi động đầu tiên) |
| `caddy/` | Chứng chỉ https |
| `backups/` | Các điểm khôi phục được tạo trước mỗi lần cập nhật tự động |

Sao lưu toàn bộ (dừng container trong chốc lát là cách an toàn nhất):

```bash
docker stop ai-supers
docker run --rm -v ai-supers-data:/data -v "$PWD":/backup busybox tar czf /backup/ai-supers-$(date +%F).tgz -C /data .
docker start ai-supers
```

Khôi phục: dừng container → giải nén tệp lưu trữ trở lại vào volume (`tar xzf … -C /data`) → khởi động container.

## Không có tên miền, chỉ có một IP

Hãy dùng `PUBLIC_IP` thay thế (cũng có thể đặt cùng với `DOMAIN`, khi đó cả IP lẫn tên miền đều hoạt động):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e PUBLIC_IP=203.0.113.10 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

Ở lần khởi động đầu tiên, một chứng chỉ tự ký sẽ được tạo cho IP đó (hạn 10 năm, được giữ trong volume dữ liệu tại `/data/tls`, dùng lại ở mỗi lần khởi động nên dấu vân tay (fingerprint) của nó không bao giờ đổi); dòng `[https]` trong `docker logs ai-supers` sẽ hiển thị dấu vân tay này.
Khi trình duyệt mở `https://203.0.113.10`, nó sẽ cảnh báo chứng chỉ không đáng tin: kiểm tra dấu vân tay rồi tiếp tục. Với connector: chạy `aisupers-connector pair --platform https://203.0.113.10 --insecure`, và gõ yes khi dấu vân tay nó hiển thị khớp với dòng trong log.
Đổi IP sẽ tạo chứng chỉ mới (dấu vân tay mới: phải pair lại connector với `--insecure`). Để chủ động thay chứng chỉ (ví dụ khi khóa có thể đã bị lộ): chạy `docker exec ai-supers rm -rf /data/tls && docker restart ai-supers`; log sẽ hiện dấu vân tay mới, sau đó trên mỗi connector chạy `aisupers-connector pair --again --platform https://<IP> --insecure` và kiểm tra lại.

## Đã chạy sẵn Nginx / https riêng của bạn

Bỏ qua https tích hợp sẵn: không đặt `DOMAIN`, chỉ mở cổng 8080 trên localhost, và cho nó biết địa chỉ công khai:

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -e BOARD_HOST=chat.example.com -e TRUST_PROXY=1 \
  -v ai-supers-data:/data ghcr.io/aisupers/ai-supers-server:latest
```

Nginx phải chuyển tiếp WebSocket (nếu không, tính năng đẩy trực tiếp sẽ không kết nối được và tin nhắn phải chờ polling):

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 200m;
    proxy_read_timeout 3600s;
}
```

Chỉ bật `TRUST_PROXY=1` khi proxy của bạn thực sự đứng phía trước (nó khiến app tin tưởng IP người truy cập mà proxy chuyển tới); đừng để cổng 8080 lộ ra internet.
Khi đã đặt `DOMAIN` / `PUBLIC_IP`, app chỉ lắng nghe trên 127.0.0.1:8080 bên trong container và chỉ tin IP người truy cập đến từ lớp https tích hợp sẵn, vì vậy đừng thêm `-p 8080:8080` vào kiểu cài đặt này (có thêm cũng không kết nối được).

## Cấu hình (`-e NAME=value`)

| Tên | Mặc định | Ý nghĩa |
|---|---|---|
| `DOMAIN` | rỗng | Tên miền công khai; khi đặt, chứng chỉ https sẽ được xin tự động và app chỉ phản hồi trên tên miền này |
| `ACME_EMAIL` | rỗng | Email dùng cho chứng chỉ (Let's Encrypt sẽ gửi thư nếu việc gia hạn cứ thất bại) |
| `PUBLIC_IP` | rỗng | IP của máy chủ này; khi đặt, https sẽ phục vụ trên IP đó bằng chứng chỉ tự ký (10 năm, lưu trong /data/tls) |
| `BOARD_HOST` | = `DOMAIN` (= `PUBLIC_IP` nếu không có tên miền) | Địa chỉ công khai (đặt mục này khi bạn tự xử lý https) |
| `TRUST_PROXY` | 1 khi đã đặt `DOMAIN` hoặc `PUBLIC_IP` | Có tin IP người truy cập do proxy phía trước chuyển tới hay không |
| `MAX_UPLOAD_MB` | 200 | Kích thước request lớn nhất tính bằng MB |
| `TZ` | UTC | Múi giờ, ví dụ `Europe/Berlin` |
| `DAILY_AT` | 03:17 | Giờ kiểm tra cập nhật mỗi ngày (cập nhật tự động) |

## Các vấn đề thường gặp

- **Lỗi chứng chỉ / tên miền không mở được**: tên miền chưa trỏ về máy chủ này, hoặc cổng 80 đang bị đóng / bị chương trình khác chiếm (xem các dòng `[https]` trong `docker logs ai-supers`).
- **Trang kích hoạt báo "Could not reach the account center"**: máy chủ không truy cập được `https://ai.aisupers.app`; kiểm tra mạng ra ngoài / proxy.
- **Trang kích hoạt báo need_https**: không thể kích hoạt từ `http://IP:8080`; hãy dùng tên miền https.
- **"This server already has an owner"**: chỉ tài khoản kích hoạt đầu tiên mới là chủ sở hữu; người khác bấm Kích hoạt cũng không thay đổi được điều đó.
- **Người khác đã kích hoạt trước** (mã thiết lập bị lộ): nếu bạn chưa có dữ liệu gì, cách đơn giản nhất là xóa volume rồi cài lại — `docker rm -f ai-supers && docker volume rm ai-supers-data`, sau đó làm lại bước 2 (một mã thiết lập mới sẽ được tạo).
- **Trang kích hoạt báo "Wrong setup code"**: hãy sao chép toàn bộ chuỗi từ `docker logs ai-supers 2>&1 | grep "setup code"` (phân biệt chữ hoa/thường, không có khoảng trắng).
- **Không xác minh trực tuyến trong 7 ngày**: app sẽ bị khóa, toàn bộ dữ liệu vẫn được giữ nguyên; khi kết nối mạng trở lại, chủ sở hữu mở trang web và xác minh lại là được.
- **Mô hình AI tích hợp sẵn**: Cloudflare Workers AI từ đám mây chính thức không khả dụng trên máy chủ tự host; các thành viên AI sẽ dùng khóa AI mà bạn tự thêm vào.
- **"Docs"**: phiên bản tự host hiện chưa có tính năng "Docs" (không có app như vậy trong console); các tệp (kể cả tệp Markdown và HTML) gửi dưới dạng đính kèm trong chat vẫn tải lên và tải xuống bình thường. Đây không phải mục màu đỏ trong tự kiểm tra.

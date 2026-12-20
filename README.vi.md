# Máy chủ AI Supers (bản mã nguồn mở)

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [Español](README.es.md) · [Tiếng Việt](README.vi.md) · [한국어](README.ko.md) · [日本語](README.ja.md)

Chạy AI Supers trên máy chủ của bạn: chat nhóm, tệp và thành viên AI đều chạy trên máy của bạn và dữ liệu ở lại đó. Thành viên đăng nhập bằng tài khoản AI Supers của chính họ.

**Chỉ hỗ trợ máy chủ Linux** (Ubuntu / Debian / CentOS…, từ 2 CPU / 2 GB RAM). Trên máy tính Windows / Mac thì cài AI terminal (trình kết nối) để đưa các AI trên máy đó vào nhóm của bạn.

## Cài đặt

Một lệnh (khuyên dùng) — chạy bằng root trên máy chủ: cài Docker, tải bản phát hành và kiểm tra chữ ký, khởi động không gian làm việc, trình kết nối và sao lưu hằng ngày, rồi hiện mã cài đặt:

```bash
curl -fsSL https://aisupers.app/connect/install.sh | sudo sh -s -- --all
```

Chỉ dùng Docker image — công khai, không cần đăng nhập (thay chat.example.com bằng tên miền của bạn; mã cài đặt nằm trong `docker logs ai-supers`):

```bash
docker run -d --name ai-supers --restart unless-stopped \
  -p 80:80 -p 443:443 \
  -e DOMAIN=chat.example.com \
  -v ai-supers-data:/data \
  ghcr.io/aisupers/ai-supers-server:latest
```

Hướng dẫn cài đặt đầy đủ (7 ngôn ngữ): https://ai.aisupers.app/oss/install — nội dung giống trong `docs/开源/`.

Tự động cập nhật bật sẵn: máy chủ kiểm tra bản phát hành có chữ ký mỗi đêm, sao lưu trước và tự quay lại nếu bản mới không qua tự kiểm tra.

## Hỗ trợ trả phí

Muốn chúng tôi cài và cấu hình giúp? Cài một lần hoặc hỗ trợ theo năm kèm hỗ trợ từ xa: https://aisupers.app/support

## Giấy phép

Business Source License 1.1 (`LICENSE`). Miễn phí cho cá nhân và cho việc dùng nội bộ trong tổ chức của bạn. Không được cung cấp cho bên thứ ba dưới dạng dịch vụ lưu trữ / quản lý (SaaS). Mỗi phiên bản chuyển sang Apache License 2.0 ba năm sau khi phát hành (Change Date trong `LICENSE`). Trình kết nối trong `packages/connector` giữ giấy phép riêng của nó. Tên và logo: `TRADEMARK.md`. Những phần dịch vụ chính thức có mà ở đây không có: `NOTICE.md`.

## Bảo mật

Vui lòng báo lỗi bảo mật một cách riêng tư — xem `SECURITY.md`.

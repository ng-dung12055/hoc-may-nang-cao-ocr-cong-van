# Vận hành hệ thống

Ghi lại những việc chỉ cần tới khi có sự cố — đúng lúc đó thì không ai còn thời
gian đi dựng lại câu lệnh từ đầu.

## Đổi mật khẩu người dùng

Trên giao diện : đăng nhập admin → Quản lý người dùng → sửa tài khoản.
Người dùng tự đổi: trang đăng nhập → "Quên mật khẩu?" → nhận OTP → đặt lại.

Đặt lại thủ công trên máy chủ (khi mất quyền vào giao diện):
```bash
ssh root@dia-chi-may-chu
docker exec -w /app qlcv_prod_api node -e "
  const bcrypt=require('bcryptjs'), pg=require('pg');
  (async()=>{
    const c=new pg.Client({connectionString:process.env.DATABASE_URL});
    await c.connect(); await c.query('SET search_path TO qlcv, public');
    await c.query('UPDATE users SET password_hash=\$1, failed_login_count=0, locked_until=NULL WHERE username=\$2',
      [bcrypt.hashSync('MAT_KHAU_MOI',10),'admin']);
    await c.end(); console.log('xong');
  })()"
```

Lệnh trên đặt lại mật khẩu VÀ gỡ khoá tài khoản (`failed_login_count`,
`locked_until`) — sai mật khẩu nhiều lần thì tài khoản bị khoá tạm, đổi mật khẩu
không thôi vẫn chưa vào được.

Mật khẩu của bản đang chạy thật nằm ngoài kho này, xem `TAI-KHOAN-VA-TRUY-CAP.md`
trên máy phát triển (tệp đó bị `.gitignore` chặn và sẽ không bao giờ lên GitHub).

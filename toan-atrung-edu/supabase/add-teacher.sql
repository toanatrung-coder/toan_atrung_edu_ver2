-- Chỉ dùng để tạo QUẢN TRỊ đầu tiên (hoặc khôi phục quyền). Giáo viên khác: thêm ngay trên web.
-- Thay email bên dưới bằng tài khoản đã tạo ở Authentication > Users, rồi Run.
insert into public.teachers (user_id, role)
select id, 'admin' from auth.users where email = 'EMAIL-CUA-BAN@example.com'
on conflict (user_id) do update set role = 'admin';

select u.email, t.role from public.teachers t join auth.users u on u.id = t.user_id order by t.role;

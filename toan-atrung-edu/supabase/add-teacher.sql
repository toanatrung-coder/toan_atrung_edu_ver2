-- Thay email bên dưới bằng email tài khoản giáo viên đã tạo ở Authentication > Users, rồi Run.
insert into public.teachers (user_id)
select id from auth.users where email = '2uangtrung6868@gmail.com'
on conflict do nothing;

-- Phải trả về 1 dòng. Nếu 0 dòng: email chưa đúng.
select u.email from public.teachers t join auth.users u on u.id = t.user_id;

-- QUANG TRUNG EDUCATION v5 — dán toàn bộ tệp này vào Supabase > SQL Editor rồi bấm Run.
-- Chạy lại nhiều lần được, không làm mất dữ liệu.
create extension if not exists pgcrypto with schema extensions;

create or replace function public.new_code(n int) returns text language sql volatile as $$
  -- bỏ các ký tự dễ nhầm: 0 O 1 I
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') from generate_series(1, n)
$$;

create table if not exists public.teachers (user_id uuid primary key);

create table if not exists public.classes (
  id text primary key default gen_random_uuid()::text,
  name text not null, grade text not null default '9', schedule text not null default '', room text not null default '', note text not null default '',
  "joinCode" text not null unique default public.new_code(6),
  created_at timestamptz not null default now()
);
create table if not exists public.students (
  id text primary key default gen_random_uuid()::text,
  code text not null unique, name text not null, "classId" text not null references public.classes(id),
  gender text not null default 'Nam', dob text not null default '', phone text not null default '', status text not null default 'active',
  created_at timestamptz not null default now()
);
create table if not exists public.student_secrets (
  student_id text primary key references public.students(id) on delete cascade,
  pin_hash text not null, failed int not null default 0, locked_until timestamptz
);
create table if not exists public.student_links (
  user_id uuid primary key, student_id text not null references public.students(id) on delete cascade
);
create table if not exists public.lessons (
  id text primary key default gen_random_uuid()::text,
  title text not null, grade text not null default '9', chapter text not null default '', content text not null default '',
  status text not null default 'draft', "classIds" jsonb not null default '[]', "updatedAt" text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.materials (
  id text primary key default gen_random_uuid()::text,
  title text not null, type text not null default 'document', grade text not null default '9', url text not null default '',
  "fileName" text not null default '', "fileData" text not null default '', description text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.assignments (
  id text primary key default gen_random_uuid()::text,
  title text not null, "classId" text not null references public.classes(id) on delete cascade,
  "dueDate" text not null, "maxScore" numeric not null default 10 check ("maxScore" > 0), description text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.submissions (
  id text primary key default gen_random_uuid()::text,
  "assignmentId" text not null references public.assignments(id) on delete cascade,
  "studentId" text not null references public.students(id) on delete cascade,
  score numeric, note text not null default '', "answerText" text not null default '', photos jsonb not null default '[]',
  "submittedAt" timestamptz, created_at timestamptz not null default now(),
  unique ("assignmentId", "studentId")
);
create table if not exists public.exams (
  id text primary key default gen_random_uuid()::text,
  title text not null, "classId" text not null references public.classes(id) on delete cascade,
  date text not null, duration int not null default 15 check (duration > 0),
  questions jsonb not null default '[]', "isOpen" boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public."examResults" (
  id text primary key default gen_random_uuid()::text,
  "examId" text not null references public.exams(id) on delete cascade,
  "studentId" text not null references public.students(id) on delete cascade,
  score numeric, source text not null default 'manual', note text not null default '',
  answers jsonb not null default '{}', photos jsonb not null default '[]', questions jsonb not null default '[]',
  "startedAt" timestamptz, "submittedAt" timestamptz, late boolean not null default false,
  created_at timestamptz not null default now(),
  unique ("examId", "studentId")
);
create table if not exists public.notifications (
  id text primary key default gen_random_uuid()::text,
  title text not null, body text not null default '', "classId" text not null default '',
  "createdAt" text not null default '', read boolean not null default false,
  created_at timestamptz not null default now()
);

-- v5.6: giám sát bài thi (số lần vào, nhật ký thoát khỏi bài) – thêm cột, giữ nguyên dữ liệu cũ
alter table public.exams add column if not exists "maxEntries" int not null default 3;
alter table public.exams drop constraint if exists exams_max_entries_ok;
alter table public.exams add constraint exams_max_entries_ok check ("maxEntries" between 1 and 20);
do $$ begin
  -- lần nâng cấp đầu: bài đã bắt đầu từ bản cũ được tính là đã vào 1 lần (chỉ làm một lần, không lặp khi chạy lại)
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'examResults' and column_name = 'entries') then
    alter table public."examResults" add column entries int not null default 0;
    update public."examResults" set entries = 1 where "startedAt" is not null;
  end if;
end $$;
alter table public."examResults" add column if not exists violations jsonb not null default '[]';
alter table public."examResults" add column if not exists "alertsSeen" int not null default 0;
-- v5.8: sau khi nộp bài làm, học sinh có 2 phút nộp ảnh/tệp rồi bấm "Hoàn thành bài thi"; mọi bước ghi vào events.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'examResults' and column_name = 'finishedAt') then
    alter table public."examResults" add column "finishedAt" timestamptz;
    update public."examResults" set "finishedAt" = "submittedAt" where "submittedAt" is not null;
  end if;
end $$;
alter table public."examResults" add column if not exists events jsonb not null default '[]';

-- v3: buổi học gồm nhiều phần + tiến độ (thêm cột/bảng, giữ nguyên dữ liệu cũ)
alter table public.lessons add column if not exists sections jsonb not null default '[]';
alter table public.lessons add column if not exists position int not null default 0;
create table if not exists public."lessonProgress" (
  id text primary key default gen_random_uuid()::text,
  "lessonId" text not null references public.lessons(id) on delete cascade,
  "studentId" text not null references public.students(id) on delete cascade,
  "sectionId" text not null,
  best int, done boolean not null default false, attempts int not null default 0,
  "updatedAt" timestamptz not null default now(), created_at timestamptz not null default now(),
  unique ("lessonId", "studentId", "sectionId")
);

-- v4: quản trị + giáo viên theo lớp
alter table public.teachers add column if not exists role text not null default 'teacher' check (role in ('admin', 'teacher'));
alter table public.teachers add column if not exists name text not null default '';
alter table public.teachers add column if not exists created_at timestamptz not null default now();
create table if not exists public.class_teachers (
  user_id uuid not null references public.teachers(user_id) on delete cascade,
  class_id text not null references public.classes(id) on delete cascade,
  primary key (user_id, class_id)
);
alter table public.lessons add column if not exists "ownerId" uuid default auth.uid();
alter table public.materials add column if not exists "ownerId" uuid default auth.uid();

-- v5: hai mảng (Toán / Coding & Robot). Dữ liệu cũ mặc định là Toán.
alter table public.classes add column if not exists subject text not null default 'math';
alter table public.lessons add column if not exists subject text not null default 'math';
alter table public.materials add column if not exists subject text not null default 'math';
do $$ declare t text; begin
  foreach t in array array['classes','lessons','materials'] loop
    if not exists (select 1 from pg_constraint where conname = t || '_subject_check') then
      execute format('alter table public.%I add constraint %I check (subject in (''math'', ''coding''))', t, t || '_subject_check');
    end if;
  end loop;
end $$;
-- v5.1: điểm danh (giáo viên lớp đó + quản trị) và học phí (CHỈ quản trị).
create table if not exists public.attendance (
  id text primary key default gen_random_uuid()::text,
  "classId" text not null references public.classes(id) on delete cascade,
  "studentId" text not null references public.students(id) on delete cascade,
  date text not null check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  status text not null check (status in ('present', 'late', 'excused', 'absent')),
  note text not null default '' check (length(note) <= 300),
  created_at timestamptz not null default now(),
  unique ("studentId", date)
);
create table if not exists public.class_fees (
  id text primary key references public.classes(id) on delete cascade,
  fee numeric not null default 0 check (fee >= 0),
  created_at timestamptz not null default now()
);
create table if not exists public.payments (
  id text primary key default gen_random_uuid()::text,
  "studentId" text not null references public.students(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  amount numeric not null check (amount > 0),
  "paidAt" text not null check ("paidAt" ~ '^\d{4}-\d{2}-\d{2}$'),
  method text not null default 'cash' check (method in ('cash', 'transfer')),
  note text not null default '' check (length(note) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists attendance_class_date on public.attendance ("classId", date);
create index if not exists payments_student_month on public.payments ("studentId", month);

-- v5.2: ảnh đề bài của bài tập (giáo viên / quản trị tải lên kho riêng tư, đường dẫn dạng task/<mã>.jpg).
create or replace function public.valid_task_images(p_images jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_images) = 'array' and jsonb_array_length(p_images) <= 5
    and not exists (select 1 from jsonb_array_elements(p_images) v where jsonb_typeof(v.value) <> 'string' or (v.value #>> '{}') !~ '^task/[A-Za-z0-9-]+\.jpg$')
$$;
alter table public.assignments add column if not exists images jsonb not null default '[]';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'assignments_images_check') then
    alter table public.assignments add constraint assignments_images_check check (public.valid_task_images(images));
  end if;
end $$;

-- v5.7: bài tập có giờ mở/hạn nộp, nháp/xuất bản, tệp đính kèm (PDF, Word, Excel, audio, video...).
create or replace function public.valid_task_files(p_files jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_files) = 'array' and jsonb_array_length(p_files) <= 5
    and not exists (select 1 from jsonb_array_elements(p_files) v
      where jsonb_typeof(v.value) <> 'object'
         or coalesce(v.value ->> 'path', '') !~ '^a/[A-Za-z0-9-]+\.(pdf|docx?|xlsx?|pptx?|mp3|m4a|wav|mp4|webm|zip|txt)$'
         or jsonb_typeof(v.value -> 'name') <> 'string' or length(v.value ->> 'name') > 150
         or jsonb_typeof(v.value -> 'size') <> 'number')
$$;
alter table public.assignments add column if not exists status text not null default 'published';
alter table public.assignments drop constraint if exists assignments_status_ok;
alter table public.assignments add constraint assignments_status_ok check (status in ('draft', 'published'));
alter table public.assignments add column if not exists "startAt" timestamptz;
alter table public.assignments add column if not exists "dueAt" timestamptz;
alter table public.assignments add column if not exists "allowLate" boolean not null default true;
alter table public.assignments add column if not exists files jsonb not null default '[]';
alter table public.assignments drop constraint if exists assignments_files_ok;
alter table public.assignments add constraint assignments_files_ok check (public.valid_task_files(files));

-- v6.0: giáo viên mở tài liệu (video, PDF, bài tập) theo từng lớp; bài tập về nhà của buổi học + bài nộp ảnh của học sinh.
alter table public.lessons add column if not exists "openClassIds" jsonb not null default '[]';
alter table public.lessons add column if not exists homework jsonb not null default '{}';
alter table public.lessons drop constraint if exists lessons_homework_ok;
alter table public.lessons add constraint lessons_homework_ok check (
  jsonb_typeof(homework) = 'object' and length(homework::text) < 12000
  and public.valid_task_files(coalesce(homework -> 'files', '[]'))
  and jsonb_typeof("openClassIds") = 'array');
create table if not exists public."lessonSubmissions" (
  id text primary key default gen_random_uuid()::text,
  "lessonId" text not null references public.lessons(id) on delete cascade,
  "studentId" text not null references public.students(id) on delete cascade,
  "answerText" text not null default '', photos jsonb not null default '[]',
  "submittedAt" timestamptz, late boolean not null default false,
  score numeric, note text not null default '',
  created_at timestamptz not null default now(),
  unique ("lessonId", "studentId")
);

-- Chưa có quản trị: chọn giáo viên có tài khoản được tạo SỚM NHẤT.
update public.teachers set role = 'admin'
 where not exists (select 1 from public.teachers where role = 'admin')
   and user_id = (select t.user_id from public.teachers t join auth.users u on u.id = t.user_id order by u.created_at, u.id limit 1);

------------------------------------------------------------------ Phân quyền
create or replace function public.is_teacher() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teachers where user_id = auth.uid())
$$;

create or replace function public.current_student_id() returns text
language sql stable security definer set search_path = '' as $$
  select s.id from public.student_links l join public.students s on s.id = l.student_id
  where l.user_id = auth.uid() and s.status = 'active'
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teachers where user_id = auth.uid() and role = 'admin')
$$;
create or replace function public.my_class(p_class text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (select 1 from public.class_teachers where user_id = auth.uid() and class_id = p_class)
$$;
create or replace function public.my_student(p_student text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (select 1 from public.students s where s.id = p_student and public.my_class(s."classId"))
$$;
create or replace function public.my_assignment(p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (select 1 from public.assignments a where a.id = p_id and public.my_class(a."classId"))
$$;
create or replace function public.my_exam(p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (select 1 from public.exams e where e.id = p_id and public.my_class(e."classId"))
$$;

-- v6.2: Bảng viết (QT Digital Teaching Workspace). Mỗi giáo viên một thư viện riêng; quản trị thấy tất cả.
create table if not exists public.boards (
  id text primary key default gen_random_uuid()::text,
  name text not null check (length(btrim(name)) > 0), subject text not null default 'math', folder text not null default '',
  "pageCount" int not null default 1, "schemaVersion" int not null default 1,
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) < 12582912),
  "updatedAt" text not null default '', "ownerId" uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists boards_owner on public.boards ("ownerId");

-- Học sinh KHÔNG được đọc/ghi thẳng bảng nào; mọi thứ đi qua các hàm bên dưới.
do $$
declare t text; p record;
begin
  foreach t in array array['teachers','class_teachers','classes','students','student_secrets','student_links','lessons','materials','assignments','submissions','exams','examResults','notifications','lessonProgress','lessonSubmissions','attendance','class_fees','payments','boards'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    if t not in ('teachers','class_teachers','student_secrets','student_links') then
      execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    end if;
  end loop;
end $$;

-- Lớp: giáo viên thấy và sửa lớp được giao; chỉ quản trị tạo / xóa.
create policy read on public.classes for select to authenticated using (public.my_class(id));
create policy add on public.classes for insert to authenticated with check (public.is_admin());
create policy edit on public.classes for update to authenticated using (public.my_class(id)) with check (public.my_class(id));
create policy del on public.classes for delete to authenticated using (public.is_admin());

create policy mine on public.students for all to authenticated using (public.my_class("classId")) with check (public.my_class("classId"));
-- Điểm danh: học sinh phải thuộc đúng lớp đang điểm danh.
create policy mine on public.attendance for all to authenticated using (public.my_class("classId"))
  with check (public.my_class("classId") and exists (select 1 from public.students s where s.id = "studentId" and s."classId" = attendance."classId"));
-- Học phí: chỉ quản trị (giáo viên không đọc được cả giá lẫn khoản thu).
create policy admin_only on public.class_fees for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_only on public.payments for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy mine on public.assignments for all to authenticated using (public.my_class("classId")) with check (public.my_class("classId"));
create policy mine on public.exams for all to authenticated using (public.my_class("classId")) with check (public.my_class("classId"));
create policy mine on public.submissions for all to authenticated
  using (public.my_assignment("assignmentId")) with check (public.my_assignment("assignmentId") and public.my_student("studentId"));
create policy mine on public."examResults" for all to authenticated
  using (public.my_exam("examId")) with check (public.my_exam("examId") and public.my_student("studentId"));
create policy mine on public."lessonProgress" for all to authenticated using (public.my_student("studentId")) with check (public.my_student("studentId"));
-- Bài nộp về nhà: giáo viên thấy học sinh thuộc lớp mình. Học sinh nộp qua submit_lesson_homework.
create policy mine on public."lessonSubmissions" for all to authenticated using (public.my_student("studentId")) with check (public.my_student("studentId"));

-- Bảng viết: riêng tư theo người tạo; quản trị toàn quyền.
create policy mine on public.boards for all to authenticated
  using (public.is_admin() or (public.is_teacher() and "ownerId" = auth.uid()))
  with check (public.is_admin() or (public.is_teacher() and "ownerId" = auth.uid()));

-- Thông báo chung: mọi giáo viên đọc, chỉ quản trị đăng / sửa.
create policy read on public.notifications for select to authenticated using (public.is_teacher() and ("classId" = '' or public.my_class("classId")));
create policy add on public.notifications for insert to authenticated with check (public.is_admin() or public.my_class("classId"));
create policy edit on public.notifications for update to authenticated using (public.is_admin() or public.my_class("classId")) with check (public.is_admin() or public.my_class("classId"));
create policy del on public.notifications for delete to authenticated using (public.is_admin() or public.my_class("classId"));

-- Bài giảng, học liệu: dùng chung để xem; chỉ người tạo (còn là giáo viên) và quản trị sửa / xóa.
do $$
declare t text;
begin
  foreach t in array array['lessons','materials'] loop
    execute format('create policy read on public.%I for select to authenticated using (public.is_teacher())', t);
    execute format('create policy add on public.%I for insert to authenticated with check (public.is_admin() or (public.is_teacher() and "ownerId" = auth.uid()))', t);
    execute format('create policy edit on public.%I for update to authenticated using (public.is_admin() or (public.is_teacher() and "ownerId" = auth.uid())) with check (public.is_admin() or (public.is_teacher() and "ownerId" = auth.uid()))', t);
    execute format('create policy del on public.%I for delete to authenticated using (public.is_admin() or (public.is_teacher() and "ownerId" = auth.uid()))', t);
  end loop;
end $$;

-- Giáo viên chỉ được thêm / bỏ LỚP CỦA MÌNH khỏi danh sách giao bài.
create or replace function public.guard_lesson_classes() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_old jsonb := case when tg_op = 'UPDATE' then old."classIds" else '[]'::jsonb end;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if exists (
    select 1 from (
      (select jsonb_array_elements_text(new."classIds") except select jsonb_array_elements_text(v_old))
      union all
      (select jsonb_array_elements_text(v_old) except select jsonb_array_elements_text(new."classIds"))
    ) changed(id) where not public.my_class(changed.id)
  ) then raise exception 'Bạn chỉ được giao bài cho lớp của mình.'; end if;
  return new;
end $$;
drop trigger if exists guard_lesson_classes on public.lessons;
create trigger guard_lesson_classes before insert or update on public.lessons for each row execute function public.guard_lesson_classes();

------------------------------------------------------------------ Hàm dùng chung
create or replace function public.who_am_i() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.is_teacher() then
    return json_build_object('role', 'teacher', 'admin', public.is_admin(), 'userId', auth.uid());
  end if;
  if public.current_student_id() is not null then return json_build_object('role', 'student'); end if;
  return json_build_object('role', null);
end $$;

------------------------------------------------------------------ Giáo viên
create or replace function public.set_student_pin(p_student_id text, p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_teacher() or not public.my_student(p_student_id) then raise exception 'Chỉ giáo viên của lớp được cấp PIN.'; end if;
  if p_pin !~ '^[0-9]{6}$' then raise exception 'PIN phải gồm 6 chữ số.'; end if;
  insert into public.student_secrets (student_id, pin_hash)
  values (p_student_id, extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (student_id) do update set pin_hash = excluded.pin_hash, failed = 0, locked_until = null;
  delete from public.student_links where student_id = p_student_id; -- đăng xuất các thiết bị cũ
end $$;

-- Mã học sinh là duy nhất toàn hệ thống, kể cả lớp mà giáo viên không thấy.
create or replace function public.next_student_code() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_teacher() then raise exception 'Không có quyền.'; end if;
  return (select 'HS' || case when n < 1000 then lpad(n::text, 3, '0') else n::text end
          from (select coalesce(max(substring(upper(code) from '^HS([0-9]{1,9})$')::int), 0) + 1 as n from public.students) x);
end $$;

-- Giao bài giảng (kể cả của người khác) cho lớp của mình; lớp của giáo viên khác giữ nguyên.
create or replace function public.assign_lesson(p_lesson text, p_class_ids jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_teacher() then raise exception 'Không có quyền.'; end if;
  if exists (select 1 from jsonb_array_elements_text(p_class_ids) c(id) where not public.my_class(c.id)) then
    raise exception 'Bạn chỉ được giao bài cho lớp của mình.';
  end if;
  update public.lessons l set "classIds" =
    (select coalesce(jsonb_agg(x.id), '[]') from (
       select jsonb_array_elements_text(l."classIds") as id) x where not public.my_class(x.id)) || p_class_ids
  where l.id = p_lesson;
end $$;

------------------------------------------------------------------ Quản trị
create or replace function public.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Chỉ quản trị được thực hiện.'; end if;
end $$;

create or replace function public.admin_list_teachers() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return (select coalesce(json_agg(json_build_object('userId', t.user_id, 'email', u.email, 'name', t.name, 'role', t.role,
      'classIds', (select coalesce(json_agg(c.class_id), '[]') from public.class_teachers c where c.user_id = t.user_id))
      order by t.role, t.created_at), '[]')
    from public.teachers t join auth.users u on u.id = t.user_id);
end $$;

-- Tài khoản (email, mật khẩu) tạo ở Supabase; hàm này cấp quyền giáo viên theo email.
create or replace function public.admin_add_teacher(p_email text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public.require_admin();
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then raise exception 'Chưa có tài khoản với email này. Hãy tạo ở Supabase > Authentication > Users trước.'; end if;
  insert into public.teachers (user_id, name) values (v_id, trim(p_name))
  on conflict (user_id) do update set name = excluded.name;
end $$;

create or replace function public.admin_set_classes(p_user uuid, p_class_ids jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if not exists (select 1 from public.teachers where user_id = p_user) then raise exception 'Không tìm thấy giáo viên.'; end if;
  delete from public.class_teachers where user_id = p_user;
  insert into public.class_teachers (user_id, class_id) select p_user, jsonb_array_elements_text(p_class_ids);
end $$;

create or replace function public.admin_remove_teacher(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if exists (select 1 from public.teachers where user_id = p_user and role = 'admin') then raise exception 'Không thể xóa tài khoản quản trị.'; end if;
  delete from public.teachers where user_id = p_user;
end $$;

------------------------------------------------------------------ Học sinh
-- Lỗi được TRẢ VỀ (không raise) để bộ đếm nhập sai không bị hoàn tác.
create or replace function public.join_class(p_class_code text, p_student_code text, p_pin text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  v_id text; v_secret public.student_secrets%rowtype;
  v_wrong json := json_build_object('error', 'Mã lớp, mã học sinh hoặc PIN không đúng.');
begin
  if auth.uid() is null then return json_build_object('error', 'Phiên đăng nhập không hợp lệ.'); end if;
  select s.id into v_id from public.students s join public.classes c on c.id = s."classId"
   where upper(c."joinCode") = upper(trim(p_class_code)) and upper(s.code) = upper(trim(p_student_code)) and s.status = 'active';
  if v_id is null then return v_wrong; end if;
  select * into v_secret from public.student_secrets where student_id = v_id for update;
  if not found then return v_wrong; end if;
  if v_secret.locked_until > now() then
    return json_build_object('error', 'Nhập sai quá nhiều lần. Hãy thử lại sau 15 phút.');
  end if;
  if extensions.crypt(p_pin, v_secret.pin_hash) <> v_secret.pin_hash then
    update public.student_secrets set
      failed = case when failed >= 4 then 0 else failed + 1 end,
      locked_until = case when failed >= 4 then now() + interval '15 minutes' else null end
    where student_id = v_id;
    return v_wrong;
  end if;
  update public.student_secrets set failed = 0, locked_until = null where student_id = v_id;
  insert into public.student_links (user_id, student_id) values (auth.uid(), v_id)
  on conflict (user_id) do update set student_id = excluded.student_id;
  return json_build_object('ok', true);
end $$;

create or replace function public.require_student() returns public.students
language plpgsql stable security definer set search_path = '' as $$
declare v public.students%rowtype;
begin
  select * into v from public.students where id = public.current_student_id();
  if not found then raise exception 'Bạn cần đăng nhập lại.'; end if;
  return v;
end $$;

-- Bỏ đáp án trước khi gửi cho học sinh
create or replace function public.public_sections(p_sections jsonb, p_open boolean default true) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg((case when p_open then s.value else s.value - 'video' - 'doc' end) || jsonb_build_object('questions',
    (select coalesce(jsonb_agg(q.value - 'answer' order by q.ordinality), '[]') from jsonb_array_elements(coalesce(s.value -> 'questions', '[]')) with ordinality q)) order by s.ordinality), '[]')
  from jsonb_array_elements(p_sections) with ordinality s
$$;

-- Bỏ đáp án của đề kiểm tra (cả câu trắc nghiệm lẫn từng ý đúng/sai) trước khi gửi cho học sinh
create or replace function public.strip_answers(p_questions jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(
    case when q.value ->> 'type' = 'tf' then
      (q.value - 'answer' - 'solution') || jsonb_build_object('statements',
        (select coalesce(jsonb_agg(st.value - 'answer' order by st.ordinality), '[]') from jsonb_array_elements(coalesce(q.value -> 'statements', '[]')) with ordinality st))
    else q.value - 'answer' - 'solution' end order by q.ordinality), '[]')
  from jsonb_array_elements(p_questions) with ordinality q
$$;

-- Điểm câu đúng/sai: đúng 4/4 ý = 1, 3 ý = 0,5, 2 ý = 0,25, 1 ý = 0,1. Số ý khác 4: theo tỉ lệ.
create or replace function public.tf_ratio(p_total int, p_right int) returns numeric
language sql immutable set search_path = '' as $$
  select case when p_total = 4 then (array[0, 0.1, 0.25, 0.5, 1])[least(greatest(p_right, 0), 4) + 1]
              when p_total > 0 then p_right::numeric / p_total else 0 end
$$;

create or replace function public.student_home() returns json
language plpgsql stable security definer set search_path = '' as $$
declare me public.students; cls public.classes%rowtype;
begin
  me := public.require_student();
  select * into cls from public.classes where id = me."classId";
  return json_build_object(
    'student', json_build_object('id', me.id, 'code', me.code, 'name', me.name, 'email', me.email),
    'class', json_build_object('id', cls.id, 'name', cls.name, 'schedule', cls.schedule, 'room', cls.room, 'subject', cls.subject, 'grade', cls.grade),
    'lessons', (select coalesce(json_agg((to_jsonb(l) - 'openClassIds' - 'homework') || jsonb_build_object(
        'sections', public.public_sections(l.sections, l."openClassIds" ? cls.id),
        'locked', not (l."openClassIds" ? cls.id),
        'homework', case when l."openClassIds" ? cls.id then l.homework else (l.homework - 'text' - 'link' - 'files') end) order by l.position, l.created_at, l.id), '[]') from public.lessons l where l.status = 'published' and l."classIds" ? cls.id),
    'lessonSubmissions', (select coalesce(json_agg(x), '[]') from public."lessonSubmissions" x where x."studentId" = me.id),
    'progress', (select coalesce(json_agg(p), '[]') from public."lessonProgress" p where p."studentId" = me.id),
    'materials', (select coalesce(json_agg(m order by m.created_at desc), '[]') from public.materials m where m.grade = cls.grade and m.subject = cls.subject),
    'assignments', (select coalesce(json_agg(a order by a."dueDate" desc), '[]') from public.assignments a where a."classId" = cls.id and a.status = 'published'),
    'submissions', (select coalesce(json_agg(s), '[]') from public.submissions s join public.assignments a on a.id = s."assignmentId" where s."studentId" = me.id and a."classId" = cls.id and a.status = 'published'),
    -- KHÔNG trả về questions (có đáp án)
    'exams', (select coalesce(json_agg(json_build_object('id', e.id, 'title', e.title, 'date', e.date, 'duration', e.duration, 'isOpen', e."isOpen", 'maxEntries', e."maxEntries", 'questionCount', jsonb_array_length(e.questions)) order by e.date desc), '[]') from public.exams e where e."classId" = cls.id),
    'examResults', (select coalesce(json_agg(json_build_object('examId', r."examId", 'score', r.score, 'note', r.note, 'startedAt', r."startedAt", 'submittedAt', r."submittedAt", 'entries', r.entries, 'finishedAt', r."finishedAt",
      'uploadLeft', case when r."submittedAt" is not null and r."finishedAt" is null then greatest(0, floor(120 - extract(epoch from now() - r."submittedAt")))::int else 0 end)), '[]') from public."examResults" r where r."studentId" = me.id),
    'notifications', (select coalesce(json_agg(n order by n."createdAt" desc, n.created_at desc), '[]') from public.notifications n where n."classId" in ('', cls.id))
  );
end $$;

create or replace function public.check_photos(p_photos jsonb, p_student text) returns void
language plpgsql immutable set search_path = '' as $$
declare v text;
begin
  if jsonb_typeof(p_photos) <> 'array' or jsonb_array_length(p_photos) > 15 then raise exception 'Tối đa 15 ảnh.'; end if;
  for v in select jsonb_array_elements_text(p_photos) loop
    if left(v, length(p_student) + 1) <> p_student || '/' or substr(v, length(p_student) + 2) !~ '^[A-Za-z0-9-]+\.jpg$' then
      raise exception 'Ảnh không hợp lệ.';
    end if;
  end loop;
end $$;

create or replace function public.submit_assignment(p_id text, p_text text, p_photos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.students; a public.assignments%rowtype;
begin
  me := public.require_student();
  select * into a from public.assignments where id = p_id and "classId" = me."classId" and status = 'published';
  if not found then raise exception 'Không tìm thấy bài tập.'; end if;
  if a."startAt" is not null and now() < a."startAt" then raise exception 'Bài tập chưa mở, em chưa nộp được.'; end if;
  if a."dueAt" is not null and now() > a."dueAt" and not a."allowLate" then raise exception 'Đã hết hạn nộp bài.'; end if;
  if exists (select 1 from public.submissions where "assignmentId" = p_id and "studentId" = me.id and score is not null) then
    raise exception 'Bài đã được chấm, không nộp lại được.';
  end if;
  perform public.check_photos(p_photos, me.id);
  if length(p_text) > 10000 then raise exception 'Bài làm quá dài.'; end if;
  if trim(p_text) = '' and jsonb_array_length(p_photos) = 0 then raise exception 'Hãy gõ câu trả lời hoặc thêm ảnh.'; end if;
  insert into public.submissions ("assignmentId", "studentId", "answerText", photos, "submittedAt")
  values (p_id, me.id, p_text, p_photos, now())
  on conflict ("assignmentId", "studentId") do update set "answerText" = excluded."answerText", photos = excluded.photos, "submittedAt" = now();
end $$;

create or replace function public.start_exam(p_id text) returns json
language plpgsql security definer set search_path = '' as $$
declare me public.students; ex public.exams%rowtype; r public."examResults"%rowtype; v_used int;
begin
  me := public.require_student();
  select * into ex from public.exams where id = p_id and "classId" = me."classId";
  if not found then raise exception 'Không tìm thấy bài kiểm tra.'; end if;
  select * into r from public."examResults" where "examId" = p_id and "studentId" = me.id for update;
  if r."submittedAt" is not null or r.score is not null then raise exception 'Em đã hoàn thành bài này.'; end if;
  if not ex."isOpen" then raise exception 'Bài kiểm tra chưa mở hoặc đã đóng.'; end if;
  if jsonb_array_length(ex.questions) = 0 then raise exception 'Bài chưa có câu hỏi.'; end if;
  if r.id is null then
    -- chụp lại đề tại thời điểm bắt đầu, giáo viên sửa đề sau đó không làm lệch điểm
    insert into public."examResults" ("examId", "studentId", source, questions, "startedAt", entries, events)
    values (p_id, me.id, 'online', ex.questions, now(), 1,
      jsonb_build_array(jsonb_build_object('at', now(), 'text', 'Bắt đầu làm bài')))
    on conflict ("examId", "studentId") do nothing;
    select * into r from public."examResults" where "examId" = p_id and "studentId" = me.id;
  else
    v_used := r.entries;
    if v_used >= ex."maxEntries" then
      raise exception 'Em đã dùng hết % lần vào làm bài. Hãy báo giáo viên nếu cần được vào lại.', ex."maxEntries";
    end if;
    update public."examResults" set entries = v_used + 1,
      violations = case when jsonb_array_length(violations) < 100
        then violations || jsonb_build_array(jsonb_build_object('at', now(), 'reason', 'Vào lại bài (lần ' || (v_used + 1) || ')')) else violations end
    where id = r.id;
    select * into r from public."examResults" where id = r.id;
  end if;
  return json_build_object(
    'title', ex.title,
    'secondsLeft', greatest(0, floor(extract(epoch from r."startedAt" + make_interval(mins => ex.duration) - now()))),
    'entries', r.entries, 'maxEntries', ex."maxEntries",
    'questions', public.strip_answers(r.questions));
end $$;

create or replace function public.submit_exam(p_id text, p_answers jsonb, p_photos jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare
  me public.students; ex public.exams%rowtype; r public."examResults"%rowtype;
  v_total int; v_essay int; v_correct numeric; v_wsum numeric; v_wcorrect numeric; v_score numeric; v_late boolean;
begin
  me := public.require_student();
  select * into r from public."examResults" where "examId" = p_id and "studentId" = me.id for update;
  if not found or r."startedAt" is null then raise exception 'Em chưa bắt đầu bài này.'; end if;
  if r."submittedAt" is not null or r.score is not null then raise exception 'Em đã nộp bài này.'; end if;
  select * into ex from public.exams where id = p_id;
  perform public.check_photos(p_photos, me.id);
  if jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 60000 then raise exception 'Bài làm không hợp lệ.'; end if;
  -- ratio = phần trăm đúng của từng câu (0..1); w = điểm của câu (nếu giáo viên đã chia điểm)
  select count(*), count(*) filter (where t = 'text'), coalesce(sum(ratio), 0), coalesce(sum(w), 0), coalesce(sum(w * ratio), 0)
    into v_total, v_essay, v_correct, v_wsum, v_wcorrect
  from (
    select coalesce(q ->> 'type', 'mc') as t,
      case when (q ->> 'points') ~ '^[0-9]+([.][0-9]+)?$' then (q ->> 'points')::numeric else 0 end as w,
      case coalesce(q ->> 'type', 'mc')
        when 'text' then 0
        when 'tf' then public.tf_ratio(jsonb_array_length(coalesce(q -> 'statements', '[]')),
          (select count(*)::int from jsonb_array_elements(coalesce(q -> 'statements', '[]')) with ordinality st(value, n)
            where jsonb_typeof(p_answers -> (q ->> 'id')) = 'array' and (p_answers -> (q ->> 'id')) -> (st.n::int - 1) = st.value -> 'answer'))
        else case when p_answers -> (q ->> 'id') = q -> 'answer' then 1 else 0 end end as ratio
    from jsonb_array_elements(r.questions) q) x;
  -- có câu tự luận thì chờ giáo viên chấm; đã chia điểm từng câu thì tính theo điểm, quy về thang 10
  v_score := case when v_essay = 0 and v_total > 0
    then round(case when v_wsum > 0 then v_wcorrect * 10.0 / v_wsum else v_correct * 10.0 / v_total end, 2) end;
  v_late := now() > r."startedAt" + make_interval(mins => ex.duration, secs => 60);
  update public."examResults" set answers = p_answers, photos = p_photos, score = v_score, late = v_late, "submittedAt" = now(),
    events = events || jsonb_build_array(jsonb_build_object('at', now(), 'text', case when v_late then 'Nộp bài làm (quá giờ)' else 'Nộp bài làm' end || ' — mở 2 phút nộp ảnh/tệp'))
    where id = r.id;
  return json_build_object('score', v_score, 'correct', v_correct, 'multipleChoice', v_total - v_essay, 'uploadSeconds', 120);
end $$;

-- Làm bài tập cuối phần (hoặc đánh dấu đã học nếu phần không có câu hỏi)
create or replace function public.submit_section(p_lesson text, p_section text, p_answers jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare
  me public.students; l public.lessons%rowtype; sec jsonb;
  v_total int; v_correct int; v_percent int; v_results json; v_best int; v_done boolean;
begin
  me := public.require_student();
  select * into l from public.lessons where id = p_lesson and status = 'published' and "classIds" ? me."classId";
  if not found then raise exception 'Không tìm thấy buổi học.'; end if;
  if jsonb_array_length(l.sections) = 0 and p_section = 'main' then
    sec := '{"id":"main","questions":[]}';
  else
    select value into sec from jsonb_array_elements(l.sections) where value ->> 'id' = p_section;
  end if;
  if sec is null then raise exception 'Không tìm thấy phần học.'; end if;
  if jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 5000 then raise exception 'Bài làm không hợp lệ.'; end if;
  select count(*), count(*) filter (where p_answers -> (q ->> 'id') = q -> 'answer'),
         coalesce(json_object_agg(q ->> 'id', coalesce(p_answers -> (q ->> 'id') = q -> 'answer', false)), '{}')
    into v_total, v_correct, v_results from jsonb_array_elements(coalesce(sec -> 'questions', '[]')) q;
  if v_total > 0 then v_percent := floor(v_correct * 100.0 / v_total); end if;
  v_done := v_total = 0 or v_percent >= 50;
  insert into public."lessonProgress" as p ("lessonId", "studentId", "sectionId", best, done, attempts)
  values (p_lesson, me.id, p_section, v_percent, v_done, 1)
  on conflict ("lessonId", "studentId", "sectionId") do update set
    best = greatest(p.best, excluded.best), done = p.done or excluded.done, attempts = p.attempts + 1, "updatedAt" = now()
  returning best, done into v_best, v_done;
  return json_build_object('total', v_total, 'correct', v_correct, 'percent', v_percent, 'best', v_best, 'done', v_done, 'results', v_results);
end $$;

-- Giáo viên mở / khóa tài liệu của một buổi học cho một lớp của mình (không cần là chủ bài giảng).
create or replace function public.set_lesson_open(p_lesson text, p_class text, p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_teacher() or not public.my_class(p_class) then raise exception 'Bạn chỉ được mở tài liệu cho lớp của mình.'; end if;
  update public.lessons l set "openClassIds" =
    (select coalesce(jsonb_agg(x.id), '[]') from (select distinct jsonb_array_elements_text(l."openClassIds") as id) x where x.id <> p_class)
    || case when p_open then to_jsonb(array[p_class]) else '[]'::jsonb end
  where l.id = p_lesson and l."classIds" ? p_class;
  if not found then raise exception 'Buổi học này chưa được giao cho lớp đó.'; end if;
end $$;

-- Học sinh nộp ảnh bài tập về nhà của buổi học (làm lại được cho đến khi giáo viên chấm).
create or replace function public.submit_lesson_homework(p_lesson text, p_text text, p_photos jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare me public.students; l public.lessons%rowtype; old public."lessonSubmissions"%rowtype; v_late boolean := false; v_due timestamptz;
begin
  me := public.require_student();
  select * into l from public.lessons where id = p_lesson and status = 'published' and "classIds" ? me."classId";
  if not found then raise exception 'Không tìm thấy buổi học.'; end if;
  if not (l."openClassIds" ? me."classId") then raise exception 'Giáo viên chưa mở bài tập của buổi này.'; end if;
  if jsonb_typeof(p_photos) <> 'array' or jsonb_array_length(p_photos) < 1 then raise exception 'Em cần tải ít nhất 1 ảnh bài làm.'; end if;
  if length(coalesce(p_text, '')) > 5000 then raise exception 'Ghi chú quá dài.'; end if;
  perform public.check_photos(p_photos, me.id);
  select * into old from public."lessonSubmissions" where "lessonId" = p_lesson and "studentId" = me.id;
  if found and old.score is not null then raise exception 'Bài đã được chấm, em không nộp lại được.'; end if;
  begin v_due := nullif(l.homework ->> 'dueAt', '')::timestamptz; exception when others then v_due := null; end;
  v_late := v_due is not null and now() > v_due;
  insert into public."lessonSubmissions" ("lessonId", "studentId", "answerText", photos, "submittedAt", late)
  values (p_lesson, me.id, coalesce(p_text, ''), p_photos, now(), v_late)
  on conflict ("lessonId", "studentId") do update set "answerText" = excluded."answerText", photos = excluded.photos, "submittedAt" = now(), late = excluded.late;
  return json_build_object('late', v_late, 'photos', jsonb_array_length(p_photos));
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('new_code','strip_answers','tf_ratio','is_teacher','current_student_id','who_am_i','set_student_pin','join_class','require_student','student_home','check_photos','submit_assignment','start_exam','submit_exam','public_sections','submit_section','is_admin','my_class','my_student','my_assignment','my_exam','guard_lesson_classes',
      'next_student_code','assign_lesson','valid_task_images','require_admin','admin_list_teachers','admin_add_teacher','admin_set_classes','admin_remove_teacher','save_push_subscription','remove_push_subscription','set_my_email','valid_exam_images','finish_exam','set_lesson_open','submit_lesson_homework','valid_task_files','log_exam_event','exam_alert_count','exam_alerts','exam_alerts_seen') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

------------------------------------------------------------------ v5.4: Nhắc hạn nộp bài (Web Push + Email)
alter table public.students add column if not exists email text not null default '';
alter table public.students drop constraint if exists students_email_ok;
alter table public.students add constraint students_email_ok check (email = '' or email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');

create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null, student_id text references public.students(id) on delete cascade,
  p256dh text not null, auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security;   -- không có policy: client không đọc/ghi trực tiếp
create index if not exists push_subscriptions_user on public.push_subscriptions(user_id);
create index if not exists push_subscriptions_student on public.push_subscriptions(student_id);

create table if not exists public.reminder_log (
  kind text not null, "assignmentId" text not null references public.assignments(id) on delete cascade,
  recipient text not null, sent_at timestamptz not null default now(),
  primary key (kind, "assignmentId", recipient)
);
alter table public.reminder_log enable row level security;

create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_teacher() or public.current_student_id() is not null) then raise exception 'Chưa đăng nhập'; end if;
  if coalesce(p_endpoint, '') !~ '^https://' or length(p_endpoint) > 1000 or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'Đăng ký nhận thông báo không hợp lệ';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, student_id, p256dh, auth)
  values (p_endpoint, auth.uid(), public.current_student_id(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, student_id = excluded.student_id, p256dh = excluded.p256dh, auth = excluded.auth;
  return true;
end $$;

create or replace function public.remove_push_subscription(p_endpoint text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
  return true;
end $$;

-- Học sinh tự khai email nhận nhắc (tùy chọn). Giáo viên sửa email trong form học sinh như các trường khác.
create or replace function public.set_my_email(p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare sid text := public.current_student_id();
begin
  if sid is null then raise exception 'Chỉ học sinh'; end if;
  update public.students set email = lower(btrim(coalesce(p_email, ''))) where id = sid;
  return true;
end $$;

-- Danh sách nhắc cần gửi. CHỈ service_role (Edge Function) được gọi.
-- Hạn nộp = hết ngày dueDate (23:59 giờ Việt Nam). Mốc: day_before [-30h,-6h), hours_before [-6h,0), teacher_due [0,+12h).
create or replace function public.pending_reminders(p_now timestamptz default now())
returns table (kind text, assignment_id text, title text, class_name text, due_date text,
               recipient text, recipient_type text, email text, subs jsonb, extra text)
language sql stable security definer set search_path = '' as $$
  with a as (
    select x.id, x.title, x."classId", x."dueDate", c.name as class_name,
           coalesce(x."dueAt", (x."dueDate" || ' 23:59')::timestamp at time zone 'Asia/Ho_Chi_Minh') as due_at
    from public.assignments x join public.classes c on c.id = x."classId"
    where x."dueDate" ~ '^\d{4}-\d{2}-\d{2}$' and x.status = 'published' and (x."startAt" is null or x."startAt" <= p_now)
  ), k as (
    select a.*, case
        when p_now >= due_at - interval '30 hours' and p_now < due_at - interval '6 hours' then 'day_before'
        when p_now >= due_at - interval '6 hours' and p_now < due_at then 'hours_before'
        when p_now >= due_at and p_now < due_at + interval '12 hours' then 'teacher_due' end as kind
    from a
  ), pending as (   -- học sinh chưa nộp
    select k.kind, k.id as aid, k.title, k.class_name, k."dueDate" as due, s.id as sid, s.email
    from k join public.students s on s."classId" = k."classId" and s.status = 'active'
    where k.kind is not null
      and not exists (select 1 from public.submissions u where u."assignmentId" = k.id and u."studentId" = s.id
                      and (u."submittedAt" is not null or u.score is not null))
  ), stu as (
    select p.kind, p.aid, p.title, p.class_name, p.due, p.sid as recipient, 'student'::text as rtype, p.email,
           coalesce((select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth))
                     from public.push_subscriptions ps where ps.student_id = p.sid), '[]'::jsonb) as subs,
           ''::text as extra
    from pending p where p.kind in ('day_before', 'hours_before')
  ), tch as (
    select p.kind, p.aid, p.title, p.class_name, p.due, t.user_id::text as recipient, 'teacher'::text as rtype,
           (select u.email::text from auth.users u where u.id = t.user_id) as email,
           coalesce((select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth))
                     from public.push_subscriptions ps where ps.user_id = t.user_id), '[]'::jsonb) as subs,
           (select count(*) || ' học sinh chưa nộp: ' || string_agg(st.name, ', ' order by st.name)
              from pending q join public.students st on st.id = q.sid
             where q.aid = p.aid) as extra
    from (select distinct kind, aid, title, class_name, due from pending where kind = 'teacher_due') p
    join public.assignments x on x.id = p.aid
    join public.teachers t on t.role = 'admin' or exists (select 1 from public.class_teachers ct where ct.user_id = t.user_id and ct.class_id = x."classId")
  )
  select r.* from (select * from stu union all select * from tch) r
  where (r.email <> '' or jsonb_array_length(r.subs) > 0)
    and not exists (select 1 from public.reminder_log l where l.kind = r.kind and l."assignmentId" = r.aid and l.recipient = r.recipient)
$$;
revoke execute on function public.pending_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.pending_reminders(timestamptz) to service_role;
revoke execute on function public.save_push_subscription(text, text, text), public.remove_push_subscription(text), public.set_my_email(text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text), public.remove_push_subscription(text), public.set_my_email(text) to authenticated;

------------------------------------------------------------------ v5.6: ảnh minh họa câu hỏi + cảnh báo thoát khỏi bài thi
-- Ảnh minh họa nằm trong từng câu hỏi (questions[].images), tối đa 3 ảnh/câu, đường dẫn task/<mã>.jpg trong kho riêng tư.
create or replace function public.valid_exam_images(p_questions jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p_questions) = 'array' and not exists (
    select 1 from jsonb_array_elements(p_questions) q
    where q.value ? 'images' and (
      jsonb_typeof(q.value -> 'images') <> 'array' or jsonb_array_length(q.value -> 'images') > 3
      or exists (select 1 from jsonb_array_elements(q.value -> 'images') v
                 where jsonb_typeof(v.value) <> 'string' or (v.value #>> '{}') !~ '^task/[A-Za-z0-9-]+\.jpg$')))
$$;
alter table public.exams drop constraint if exists exams_images_ok;
alter table public.exams add constraint exams_images_ok check (public.valid_exam_images(questions));

-- Học sinh báo: vừa rời / đã quay lại bài thi (thoát toàn màn hình, chuyển tab, mở ứng dụng khác).
create or replace function public.log_exam_event(p_id text, p_kind text, p_reason text default '', p_seconds int default 0) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me public.students; r public."examResults"%rowtype; n int;
begin
  me := public.require_student();
  select * into r from public."examResults" where "examId" = p_id and "studentId" = me.id for update;
  if not found or r."startedAt" is null or r."submittedAt" is not null or r.score is not null then return false; end if;
  n := jsonb_array_length(r.violations);
  if p_kind = 'leave' then
    if n >= 100 then return false; end if;
    update public."examResults" set violations = violations || jsonb_build_array(jsonb_build_object('at', now(), 'reason', left(coalesce(nullif(btrim(p_reason), ''), 'Rời khỏi bài thi'), 80)))
      where id = r.id;
  elsif p_kind = 'back' and n > 0 and not (r.violations -> (n - 1)) ? 'seconds' then
    update public."examResults" set violations = jsonb_set(violations, array[(n - 1)::text, 'seconds'], to_jsonb(least(greatest(coalesce(p_seconds, 0), 0), 86400)))
      where id = r.id;
  else return false; end if;
  return true;
end $$;

-- Cảnh báo cho quản trị và giáo viên được phân công lớp (my_class đã gồm quản trị).
create or replace function public.exam_alert_count() returns int
language sql stable security definer set search_path = '' as $$
  select case when public.is_teacher() then (
    select count(*)::int from public."examResults" r join public.exams e on e.id = r."examId"
    where jsonb_array_length(r.violations) + jsonb_array_length(r.events) > r."alertsSeen" and public.my_class(e."classId")) else 0 end
$$;

-- Giám sát thi: mọi diễn biến (bắt đầu, rời bài, nộp, nộp ảnh, hoàn thành) gửi tới quản trị và giáo viên phụ trách lớp.
create or replace function public.exam_alerts() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_teacher() then raise exception 'Chỉ giáo viên'; end if;
  return (select coalesce(json_agg(x order by x.last desc), '[]') from (
    select r.id, r."examId", e.title as "examTitle", s.name as "studentName", s.code as "studentCode", c.name as "className",
           r.entries, e."maxEntries", r.violations, r.events,
           (jsonb_array_length(r.violations) + jsonb_array_length(r.events) > r."alertsSeen") as unread,
           (r."submittedAt" is not null) as submitted,
           (r."finishedAt" is not null or (r."submittedAt" is not null and now() > r."submittedAt" + interval '130 seconds')) as finished,
           jsonb_array_length(r.photos) as "photoCount",
           greatest(
             (select max((v ->> 'at')::timestamptz) from jsonb_array_elements(r.violations) v),
             (select max((v ->> 'at')::timestamptz) from jsonb_array_elements(r.events) v), r."startedAt") as last
    from public."examResults" r join public.exams e on e.id = r."examId" join public.students s on s.id = r."studentId"
    join public.classes c on c.id = e."classId"
    where r."startedAt" is not null and public.my_class(e."classId")
    order by last desc limit 200) x);
end $$;

create or replace function public.exam_alerts_seen(p_result text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_teacher() then raise exception 'Chỉ giáo viên'; end if;
  update public."examResults" r set "alertsSeen" = jsonb_array_length(r.violations) + jsonb_array_length(r.events)
   where r.id = p_result and public.my_exam(r."examId");
  return true;
end $$;

-- Bấm "Hoàn thành bài thi": chốt ảnh/tệp. Chỉ nhận ảnh trong 2 phút (+10 giây dự phòng đường truyền) sau khi nộp bài làm.
create or replace function public.finish_exam(p_id text, p_photos jsonb) returns json
language plpgsql security definer set search_path = '' as $$
declare me public.students; r public."examResults"%rowtype; v_ok boolean; v_n int;
begin
  me := public.require_student();
  select * into r from public."examResults" where "examId" = p_id and "studentId" = me.id for update;
  if not found or r."submittedAt" is null then raise exception 'Em chưa nộp bài làm.'; end if;
  if r."finishedAt" is not null then return json_build_object('accepted', true, 'photos', jsonb_array_length(r.photos)); end if;
  perform public.check_photos(p_photos, me.id);
  v_ok := now() <= r."submittedAt" + interval '130 seconds';
  v_n := case when v_ok then jsonb_array_length(p_photos) else 0 end;
  update public."examResults" set "finishedAt" = now(),
    photos = case when v_ok then p_photos else photos end,
    events = events || jsonb_build_array(jsonb_build_object('at', now(), 'text',
      case when v_ok and v_n > 0 then 'Hoàn thành bài thi — đã nộp ' || v_n || ' ảnh/tệp'
           when v_ok then 'Hoàn thành bài thi — không nộp ảnh'
           when jsonb_array_length(p_photos) > 0 then 'Hết 2 phút — ảnh nộp muộn, không được nhận'
           else 'Hết 2 phút — tự hoàn thành, không có ảnh' end))
    where id = r.id;
  return json_build_object('accepted', v_ok, 'photos', v_n);
end $$;

revoke execute on function public.valid_exam_images(jsonb), public.log_exam_event(text, text, text, int), public.exam_alert_count(), public.exam_alerts(), public.exam_alerts_seen(text), public.finish_exam(text, jsonb), public.set_lesson_open(text, text, boolean), public.submit_lesson_homework(text, text, jsonb) from public, anon;
grant execute on function public.valid_exam_images(jsonb), public.log_exam_event(text, text, text, int), public.exam_alert_count(), public.exam_alerts(), public.exam_alerts_seen(text), public.finish_exam(text, jsonb), public.set_lesson_open(text, text, boolean), public.submit_lesson_homework(text, text, jsonb) to authenticated;

------------------------------------------------------------------ Kho ảnh bài làm (riêng tư)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work', 'work', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists work_upload on storage.objects;
create policy work_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'work' and ((storage.foldername(name))[1] = public.current_student_id()
    or ((storage.foldername(name))[1] = 'task' and public.is_teacher())));
drop policy if exists work_read on storage.objects;
create policy work_read on storage.objects for select to authenticated
  using (bucket_id = 'work' and ((public.is_teacher() and public.my_student((storage.foldername(name))[1])) or (storage.foldername(name))[1] = public.current_student_id()
    -- ảnh đề bài: giáo viên và học sinh đã đăng nhập đều xem được (tên tệp là mã ngẫu nhiên, học sinh chỉ nhận được đường dẫn của lớp mình)
    or ((storage.foldername(name))[1] = 'task' and (public.is_teacher() or public.current_student_id() is not null))));
drop policy if exists work_delete on storage.objects;
create policy work_delete on storage.objects for delete to authenticated
  using (bucket_id = 'work' and (public.is_admin() or ((storage.foldername(name))[1] = 'task' and public.is_teacher())));

------------------------------------------------------------------ v5.7: kho tệp đính kèm bài tập (riêng tư)
insert into storage.buckets (id, name, public, file_size_limit)
values ('attach', 'attach', false, 26214400)
on conflict (id) do update set file_size_limit = excluded.file_size_limit;

drop policy if exists attach_upload on storage.objects;
create policy attach_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'attach' and public.is_teacher() and name ~ '^a/[A-Za-z0-9-]+\.(pdf|docx?|xlsx?|pptx?|mp3|m4a|wav|mp4|webm|zip|txt)$');
drop policy if exists attach_read on storage.objects;
create policy attach_read on storage.objects for select to authenticated
  using (bucket_id = 'attach' and (public.is_teacher() or public.current_student_id() is not null));
drop policy if exists attach_delete on storage.objects;
create policy attach_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attach' and public.is_teacher());

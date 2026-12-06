import { html } from './core/html.js';
import { client } from './data/db.js';
import { me } from './data/session.js';

export async function currentRole() {
  if (!client.hasSession()) return null;
  const info = await client.rpc('who_am_i');
  Object.assign(me, { admin: Boolean(info.admin), userId: info.userId ?? null });
  return info.role;
}

export function showLogin(view, onDone) {
  view.innerHTML = String(html`<div class="login">
    <img class="login-logo" src="assets/img/logo.png" alt="Logo Quang Trung Education" width="180" height="180">
    <section class="card"><h2>Học sinh đăng nhập</h2>
      <form id="student">
        <label class="field">Mã lớp<input name="classCode" required autocapitalize="characters" autocomplete="off"></label>
        <label class="field">Mã học sinh<input name="studentCode" required autocapitalize="characters" autocomplete="username"></label>
        <label class="field">Mã PIN<input name="pin" type="password" inputmode="numeric" maxlength="6" required autocomplete="current-password"></label>
        <p class="form-error" role="alert"></p><button class="btn primary">Vào lớp</button>
      </form></section>
    <details class="card"><summary><b>Giáo viên đăng nhập</b></summary>
      <form id="teacher">
        <label class="field">Email<input name="email" type="email" required autocomplete="username"></label>
        <label class="field">Mật khẩu<input name="password" type="password" required autocomplete="current-password"></label>
        <p class="form-error" role="alert"></p><button class="btn primary">Đăng nhập</button>
      </form></details></div>`);

  const handle = (id, action) => {
    const form = view.querySelector(id);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button');
      const error = form.querySelector('.form-error');
      button.disabled = true;
      error.textContent = '';
      try {
        await action(Object.fromEntries(new FormData(form)));
        await onDone();
      } catch (e) {
        error.textContent = e.message === 'Invalid login credentials' ? 'Email hoặc mật khẩu không đúng.' : e.message;
        button.disabled = false;
      }
    });
  };

  handle('#student', async ({ classCode, studentCode, pin }) => {
    // Dùng lại phiên ẩn danh khi nhập sai để không tạo thêm tài khoản rác.
    if (!client.hasSession()) await client.signInAnonymously();
    const result = await client.rpc('join_class', { p_class_code: classCode, p_student_code: studentCode, p_pin: pin });
    if (result.error) throw new Error(result.error);
  });
  handle('#teacher', async ({ email, password }) => {
    await client.signInTeacher(email, password);
    if ((await currentRole()) !== 'teacher') {
      await client.signOut();
      throw new Error('Tài khoản này chưa được cấp quyền giáo viên (nhờ quản trị thêm ở mục Giáo viên).');
    }
  });
}

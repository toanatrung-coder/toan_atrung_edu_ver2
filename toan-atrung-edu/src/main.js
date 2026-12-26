import { html } from './core/html.js';
import { matchRoute } from './core/router.js';
import { db, client, isCloud } from './data/db.js';
import { DB_KEY } from './data/storageAdapter.js';
import { closeModals, empty, toast } from './ui/components.js';
import { alertCount } from './features/examAlerts.js';
import { routes as teacherRoutes } from './routes.js';
import { studentRoutes } from './student/pages.js';
import { currentRole, showLogin } from './auth.js';
import { me, canEditNotification } from './data/session.js';
import { startMath } from './ui/math.js';

const view = document.getElementById('view');
const nav = document.getElementById('nav');
const logout = document.getElementById('logout');
let role = isCloud ? null : 'teacher';
const localRoutes = teacherRoutes.filter((r) => !r.cloudOnly);
let routes = localRoutes;
let cleanups = [];
let lastAlerts = 0;
let renderId = 0;

const runCleanups = () => { cleanups.forEach((fn) => fn()); cleanups = []; };

async function drawNav(activePath) {
  const unread = role === 'teacher' ? (await db.list('notifications')).filter((n) => !n.read && canEditNotification(n)).length : 0;
  const alerts = role === 'teacher' && isCloud ? await alertCount() : 0;
  lastAlerts = alerts;
  const section = activePath.split('/')[0];
  nav.innerHTML = String(html`${routes.filter((r) => r.nav).map((r) => html`
    <a href="#/${r.path}" ${r.path === section ? html`aria-current="page"` : ''}><span class="nav-icon">${r.nav}</span>${r.title}${r.path === 'notifications' && unread ? html`<span class="nav-count">${unread}</span>` : ''}${r.path === 'exam-alerts' && alerts ? html`<span class="nav-count">${alerts}</span>` : ''}</a>`)}`);
}

async function render({ keepScroll = false } = {}) {
  if (!role) return;
  const id = ++renderId;
  const found = matchRoute(routes, location.hash);
  const localCleanups = [];
  const container = document.createElement('div');
  const scroll = window.scrollY;
  try {
    if (!found) container.innerHTML = String(empty('Không tìm thấy trang.'));
    else await found.route.page(container, {
      params: found.params,
      refresh: () => render({ keepScroll: true }),
      onCleanup: (fn) => localCleanups.push(fn),
    });
  } catch (error) {
    console.error(error);
    container.innerHTML = String(empty('Có lỗi xảy ra: ' + error.message));
  }
  if (id !== renderId) { localCleanups.forEach((fn) => fn()); return; }
  runCleanups();
  cleanups = localCleanups;
  view.replaceChildren(container);
  const title = found?.route.title ?? 'Không tìm thấy';
  document.getElementById('pageTitle').textContent = title;
  document.title = `${title} · QUANG TRUNG EDUCATION`;
  await drawNav(found?.route.path ?? '?').catch(console.error);
  window.scrollTo(0, keepScroll ? scroll : 0);
}

startMath();

// Giáo viên đang mở web: cứ 30 giây kiểm tra cảnh báo thi mới và nhắc ngay khi có thêm.
setInterval(async () => {
  if (role !== 'teacher' || !isCloud || document.hidden) return;
  const n = await alertCount();
  if (n > lastAlerts) toast(`Có ${n} diễn biến mới ở các bài thi (nộp bài, rời bài…). Mở mục "Giám sát thi" để xem.`, 'error');
  if (n !== lastAlerts) { lastAlerts = n; drawNav((location.hash.replace(/^#\/?/, '') || '').split('/')[0]).catch(() => {}); }
}, 30000);

async function start() {
  if (isCloud) {
    document.querySelector('.sidebar-foot').textContent = 'Dữ liệu dùng chung trên máy chủ';
    try {
      role = await currentRole();
    } catch (error) {
      view.innerHTML = String(empty(error.message));
      if (client.hasSession()) logout.hidden = false;
      return;
    }
    logout.hidden = !role;
    document.body.classList.toggle('signed-out', !role);
    if (!role) {
      document.getElementById('pageTitle').textContent = 'Đăng nhập';
      showLogin(view, async () => { history.replaceState(null, '', '#/'); await start(); });
      return;
    }
    routes = role === 'student' ? studentRoutes : teacherRoutes.filter((r) => me.admin || !r.adminOnly);
  }
  await render();
}

const setNav = (open) => document.body.classList.toggle('nav-open', open);
document.getElementById('menuBtn').addEventListener('click', () => setNav(true));
document.getElementById('overlay').addEventListener('click', () => setNav(false));
nav.addEventListener('click', () => setNav(false));
logout.addEventListener('click', async () => {
  await client.signOut();
  Object.keys(localStorage).filter((k) => k.startsWith('atrung-edu:draft:')).forEach((k) => localStorage.removeItem(k));
  location.hash = '#/';
  location.reload();
});
window.addEventListener('hashchange', () => { closeModals(); setNav(false); render(); });
if (!isCloud) {
  window.addEventListener('storage', (e) => {
    if (e.key === DB_KEY && !location.hash.endsWith('/take') && !document.querySelector('dialog[open]')) render({ keepScroll: true });
  });
}
document.getElementById('today').textContent = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full' }).format(new Date());
start();

// Thông báo đẩy trên trình duyệt/điện thoại (Web Push). Chỉ hoạt động ở chế độ dùng chung (Supabase)
// và khi config.js có VAPID_PUBLIC_KEY.
import * as config from '../../config.js';
import { html } from '../core/html.js';
import { client, isCloud } from '../data/db.js';
import { bindActions, toast } from './components.js';

const KEY = config.VAPID_PUBLIC_KEY || '';
const SW_URL = new URL('../../sw.js', import.meta.url);

export const pushConfigured = () => isCloud && Boolean(KEY);
export const pushSupported = () => pushConfigured() && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

export const b64urlToBytes = (s) => {
  const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
export const bytesToB64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function registration() {
  return navigator.serviceWorker.register(SW_URL, { scope: new URL('./', SW_URL).pathname });
}
async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration(new URL('./', SW_URL).pathname);
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enablePush() {
  if (Notification.permission === 'denied') throw new Error('Trình duyệt đang chặn thông báo của trang này. Hãy mở lại quyền trong cài đặt trình duyệt.');
  const reg = await registration();
  await navigator.serviceWorker.ready;
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Bạn chưa cho phép thông báo.');
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(KEY) }));
  const j = sub.toJSON();
  await client.rpc('save_push_subscription', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  try { await client.rpc('remove_push_subscription', { p_endpoint: sub.endpoint }); } finally { await sub.unsubscribe(); }
}

/** Vẽ thẻ "Nhắc nộp bài" vào container. Trả về false nếu tính năng chưa bật. */
export async function mountPushCard(container, { audience }) {
  if (!pushConfigured()) return false;
  const card = document.createElement('section');
  card.className = 'card';
  container.append(card);
  const who = audience === 'student' ? 'nhắc nộp bài tập' : 'báo khi đến hạn nộp bài và ai chưa nộp';
  const draw = async () => {
    let state = 'off', note = '';
    if (!pushSupported()) {
      state = 'unsupported';
      note = isIOS() && !isStandalone()
        ? 'Trên iPhone/iPad: mở trang này bằng Safari → nút Chia sẻ → "Thêm vào Màn hình chính", rồi mở ứng dụng từ biểu tượng đó và bật lại ở đây.'
        : 'Trình duyệt này không hỗ trợ thông báo đẩy. Hãy dùng Chrome/Edge/Firefox/Safari bản mới.';
    } else if (Notification.permission === 'denied') {
      state = 'denied';
    } else {
      state = (await currentSubscription().catch(() => null)) ? 'on' : 'off';
    }
    card.innerHTML = String(html`<h2>Thông báo ${audience === 'student' ? 'nhắc nộp bài' : 'hạn nộp bài'}</h2>
      <p>Bật để máy này tự nhận thông báo ${who}, kể cả khi không mở web.</p>
      ${state === 'on' ? html`<p><span class="badge success">Đang bật trên thiết bị này</span></p><button class="btn" data-action="off">Tắt thông báo</button>` : ''}
      ${state === 'off' ? html`<button class="btn primary" data-action="on">Bật thông báo</button>` : ''}
      ${state === 'denied' ? html`<p class="muted">Trình duyệt đang chặn thông báo của trang này. Hãy cho phép lại trong cài đặt trình duyệt rồi tải lại trang.</p>` : ''}
      ${state === 'unsupported' ? html`<p class="muted">${note}</p>` : ''}`);
  };
  bindActions(card, {
    on: async () => { try { await enablePush(); toast('Đã bật thông báo.'); } catch (e) { toast(e.message, 'error'); } await draw(); },
    off: async () => { try { await disablePush(); toast('Đã tắt thông báo.'); } catch (e) { toast(e.message, 'error'); } await draw(); },
  });
  await draw();
  return true;
}

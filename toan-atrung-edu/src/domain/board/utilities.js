// Logic thuần của tiện ích giảng dạy (dễ kiểm thử): đồng hồ đếm ngược, kiểm tra URL nhúng, cài đặt.
export class Countdown {
  constructor(now = () => Date.now()) { this.now = now; this.total = 0; this.left = 0; this.deadline = 0; this.state = 'idle'; } // idle | running | paused | done
  set(seconds) { const s = Math.floor(Number(seconds)); if (!Number.isFinite(s) || s < 0) throw new Error('Thời lượng không được âm.'); this.total = Math.min(s, 99 * 3600); this.reset(); return this.total; }
  start() { if (this.state === 'running' || this.total <= 0) return false; if (this.state === 'done') this.left = this.total; this.deadline = this.now() + this.left * 1000; this.state = 'running'; return true; }
  pause() { if (this.state !== 'running') return false; this.tick(); if (this.state === 'running') this.state = 'paused'; return true; }
  reset() { this.left = this.total; this.state = 'idle'; this.deadline = 0; }
  tick() { if (this.state !== 'running') return this.left; this.left = Math.max(0, Math.ceil((this.deadline - this.now()) / 1000)); if (this.left === 0) this.state = 'done'; return this.left; }
}
export const fmtTime = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; const p = (n) => String(n).padStart(2, '0'); return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`; };

/** TL-004: chỉ cho http/https; từ chối javascript:, data:, file:, blob:… */
export function checkEmbedUrl(input) {
  let text = String(input ?? '').trim(); if (!text) return { ok: false, error: 'Hãy nhập địa chỉ website.' };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = `https://${text}`;
  let u; try { u = new URL(text); } catch { return { ok: false, error: 'Địa chỉ không hợp lệ.' }; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return { ok: false, error: 'Chỉ cho phép địa chỉ bắt đầu bằng http:// hoặc https://.' };
  if (u.username || u.password) return { ok: false, error: 'Địa chỉ không được chứa tên đăng nhập / mật khẩu.' };
  return { ok: true, url: u.href, insecure: u.protocol === 'http:' };
}

const KEY = 'atrung-edu:board-settings';
export const DEFAULT_SETTINGS = { color: '#111111', width: 4, paper: 'inherit', warnUnload: true };
export function loadSettings(storage = localStorage) {
  try { const s = JSON.parse(storage.getItem(KEY) ?? '{}'); return sanitizeSettings(s); } catch { return { ...DEFAULT_SETTINGS }; }
}
export function sanitizeSettings(s = {}) {
  const paper = ['inherit', 'ruled', 'grid', 'dots', 'blank', 'blackboard'].includes(s.paper) ? s.paper : DEFAULT_SETTINGS.paper;
  return { color: /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color : DEFAULT_SETTINGS.color, width: [2, 4, 8, 14].includes(Number(s.width)) ? Number(s.width) : DEFAULT_SETTINGS.width, paper, warnUnload: s.warnUnload !== false };
}
export const saveSettings = (s, storage = localStorage) => { const v = sanitizeSettings(s); storage.setItem(KEY, JSON.stringify(v)); return v; };

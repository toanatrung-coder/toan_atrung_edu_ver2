// Giám sát khi học sinh làm bài thi: bắt buộc toàn màn hình (nếu thiết bị hỗ trợ), ghi nhận mỗi lần rời khỏi bài thi.
// Trình duyệt không thể CHẶN gian lận (ví dụ dùng thêm một điện thoại khác); chỉ phát hiện và báo khi học sinh
// thoát toàn màn hình, chuyển tab/ứng dụng hoặc rời cửa sổ bài thi.
import { html } from '../core/html.js';

const root = () => document.documentElement;
export const fullscreenSupported = () => Boolean(root().requestFullscreen || root().webkitRequestFullscreen);
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const requestFs = () => {
  try { return Promise.resolve(root().requestFullscreen ? root().requestFullscreen({ navigationUI: 'hide' }) : root().webkitRequestFullscreen()); }
  catch (e) { return Promise.reject(e); }
};
const exitFs = () => { try { if (fsElement()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch { /* đã thoát */ } };

/**
 * onLeave(reason) / onBack(seconds): báo về máy chủ. Gọi begin() ngay trong sự kiện bấm nút (cần thao tác của người dùng).
 */
export function createProctor({ onLeave, onBack }) {
  let armed = false, away = false, awayAt = 0, suppressUntil = 0, stopped = false, block = null, lastReason = '';
  const supported = fullscreenSupported();

  const ok = () => document.visibilityState === 'visible' && document.hasFocus() && (!supported || Boolean(fsElement()));
  const reasonNow = () => (document.visibilityState !== 'visible' ? 'Chuyển sang tab hoặc ứng dụng khác'
    : supported && !fsElement() ? 'Thoát khỏi chế độ toàn màn hình' : 'Rời khỏi cửa sổ bài thi');

  function showBlock(message, withButton = true) {
    if (!block) {
      block = document.createElement('div');
      block.className = 'exam-block';
      block.setAttribute('role', 'alertdialog');
      document.body.append(block);
    }
    block.innerHTML = String(html`<div><h2>Bài thi đang tạm dừng giám sát</h2><p>${message}</p>
      ${withButton ? html`<button type="button" class="btn primary" data-back>${supported ? 'Quay lại làm bài (toàn màn hình)' : 'Quay lại làm bài'}</button>` : ''}</div>`);
    block.querySelector('[data-back]')?.addEventListener('click', async () => {
      if (supported && !fsElement()) { try { await requestFs(); } catch { /* chưa vào được toàn màn hình */ } }
      if (!armed) { if (!supported || fsElement()) { armed = true; hideBlock(); } return; }
      check();
    });
  }
  const hideBlock = () => { block?.remove(); block = null; };

  function check() {
    if (!armed || stopped || Date.now() < suppressUntil) return;
    if (!away && !ok()) {
      away = true; awayAt = Date.now(); lastReason = reasonNow();
      showBlock('Em vừa rời khỏi bài thi. Việc này đã được ghi lại và báo cho giáo viên. Đồng hồ vẫn tiếp tục chạy.');
      Promise.resolve(onLeave(lastReason)).catch(() => {});
    } else if (away && ok()) {
      away = false;
      hideBlock();
      Promise.resolve(onBack(Math.round((Date.now() - awayAt) / 1000))).catch(() => {});
    } else if (away) {
      showBlock('Em vừa rời khỏi bài thi. Việc này đã được ghi lại và báo cho giáo viên. Đồng hồ vẫn tiếp tục chạy.');
    }
  }
  const later = () => setTimeout(check, 50);
  const onFocusBack = () => { suppressUntil = Math.min(suppressUntil, Date.now() + 1500); later(); };
  const events = [[document, 'fullscreenchange', later], [document, 'webkitfullscreenchange', later], [document, 'visibilitychange', later], [window, 'blur', later], [window, 'focus', onFocusBack]];

  return {
    supported,
    // Vào chế độ thi. Gọi trong sự kiện bấm. Nếu trình duyệt từ chối toàn màn hình, hiện màn chắn yêu cầu bấm lại.
    async begin() {
      document.body.classList.add('exam-mode');
      events.forEach(([t, n, f]) => t.addEventListener(n, f));
      if (supported) { try { await requestFs(); } catch { /* hiện màn chắn bên dưới */ } }
      if (supported && !fsElement()) showBlock('Hãy bấm nút bên dưới để vào chế độ toàn màn hình rồi làm bài.');
      else armed = true;
    },
    // Mở hộp chọn ảnh/máy ảnh làm trang tạm mất tiêu điểm: không tính là rời bài (tối đa 2 phút).
    suppress(ms = 120000) { suppressUntil = Date.now() + ms; },
    // Điều hướng ra khỏi trang thi mà chưa nộp: coi là rời bài.
    leaveNow(reason) { if (armed && !stopped && !away) { away = true; Promise.resolve(onLeave(reason)).catch(() => {}); } },
    stop() {
      stopped = true;
      events.forEach(([t, n, f]) => t.removeEventListener(n, f));
      hideBlock();
      document.body.classList.remove('exam-mode');
      exitFs();
    },
  };
}

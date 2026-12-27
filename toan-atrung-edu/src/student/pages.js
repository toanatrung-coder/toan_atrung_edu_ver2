// Giao diện học sinh. Chỉ gọi các hàm máy chủ (RPC), không đọc thẳng bảng.
import { html } from '../core/html.js';
import { client } from '../data/db.js';
import { formatDate, formatScore, toISODate } from '../domain/format.js';
import { studentSummary } from '../domain/grading.js';
import { badge, empty, table, bindActions, confirmDialog, toast } from '../ui/components.js';
import { materialButtons, openViewer } from '../ui/viewer.js';
import { roadmap, lessonPlayer, progressSummary } from '../ui/learning.js';
import { uploadPhotos, photoSlots, loadPhotos, photoTray } from '../ui/photos.js';
import { mountPushCard } from '../ui/push.js';
import { createProctor } from '../ui/proctor.js';
import { assignmentPhase, canSubmit, dueLabel, formatDateTime } from '../domain/assignmentWindow.js';
import { fileList, bindFiles } from '../ui/attachments.js';
import { richText } from '../ui/richtext.js';
import { answerInputs, collectAnswers, restoreAnswers, questionImages, questionTitle } from '../ui/examPaper.js';

const home = () => client.rpc('student_home');
const photoInput = html`<div class="field" id="photoTray"></div>`;

function assignmentState(a, sub) {
  if (sub?.score != null) return badge(`Điểm ${formatScore(sub.score)}/${a.maxScore}`, 'success');
  if (sub?.submittedAt) return badge('Đã nộp, chờ chấm', 'warning');
  const phase = assignmentPhase(a);
  if (phase === 'upcoming') return badge(`Mở lúc ${formatDateTime(a.startAt)}`, 'warning');
  return phase === 'overdue' ? badge('Quá hạn, chưa nộp', 'danger') : badge('Chưa nộp');
}
// Sau khi nộp bài làm, em có 2 phút nộp ảnh rồi bấm "Hoàn thành bài thi" (máy chủ tính giờ).
const uploading = (r) => Boolean(r?.submittedAt && !r.finishedAt && r.uploadLeft > 0);
function examState(e, r) {
  if (r?.score != null) return badge(`Điểm ${formatScore(r.score)}`, 'success');
  if (uploading(r)) return badge('Đang nộp ảnh', 'warning');
  if (r?.submittedAt) return badge('Đã nộp, chờ chấm', 'warning');
  if (e.isOpen) return badge(r?.startedAt ? 'Đang làm dở' : 'Đang mở');
  return badge('Chưa mở', 'neutral');
}
const assignmentRows = (d, list) => list.map((a) => html`<tr><td><a href="#/assignments/${a.id}">${a.title}</a></td><td>${dueLabel(a)}</td><td>${assignmentState(a, d.submissions.find((s) => s.assignmentId === a.id))}</td></tr>`);
const examAction = (e, r) => {
  const done = r?.submittedAt || r?.score != null;
  if (uploading(r)) return html`<a class="btn sm primary" href="#/exams/${e.id}">Nộp ảnh (còn ${r.uploadLeft} giây)</a>`;
  if (done) return html`<a class="btn sm" href="#/exams/${e.id}">Xem kết quả</a>`;
  if (e.isOpen) return html`<a class="btn sm primary" href="#/exams/${e.id}/start">${r?.startedAt ? 'Làm tiếp' : 'Làm bài'}</a>`;
  return html`<span class="muted">Chưa mở</span>`;
};
const examRows = (d, list) => list.map((e) => {
  const r = d.examResults.find((x) => x.examId === e.id);
  return html`<tr><td><a href="#/exams/${e.id}">${e.title}</a></td><td>${formatDate(e.date)} · ${e.duration} phút</td><td>${examState(e, r)}</td><td>${examAction(e, r)}</td></tr>`;
});

async function homePage(view) {
  const d = await home();
  const todo = d.assignments.filter((a) => !d.submissions.some((s) => s.assignmentId === a.id && (s.submittedAt || s.score != null)));
  const open = d.exams.filter((e) => e.isOpen && !d.examResults.some((r) => r.examId === e.id && (r.submittedAt || r.score != null)));
  view.innerHTML = String(html`
    <section class="card"><h2>Chào ${d.student.name}!</h2><div class="muted">${['Lớp ' + d.class.name, d.class.schedule, d.class.room].filter(Boolean).join(' · ')}</div></section>
    ${d.lessons.length ? html`<section class="card"><h2><a href="#/lessons">Lộ trình học của em →</a></h2>${progressSummary(d.lessons, d.progress ?? [])}</section>` : ''}
    <section class="card"><h2>Bài kiểm tra đang mở</h2>${table(['Bài', 'Thời gian', 'Trạng thái', ''], examRows(d, open), 'Không có bài kiểm tra đang mở.')}</section>
    <section class="card"><h2>Bài tập chưa nộp</h2>${table(['Bài', 'Hạn', 'Trạng thái'], assignmentRows(d, todo), 'Em đã nộp hết bài tập.')}</section>
    <section class="card"><h2>Thông báo mới</h2>${d.notifications.length ? html`<ul class="list">${d.notifications.slice(0, 3).map((n) => html`<li><a href="#/notifications">${n.title}</a><span class="muted">${formatDate(n.createdAt)}</span></li>`)}</ul>` : empty('Chưa có thông báo.')}</section>
    <div id="reminders"></div>`);
  const box = view.querySelector('#reminders');
  if (await mountPushCard(box, { audience: 'student' })) {
    box.insertAdjacentHTML('beforeend', String(html`<section class="card"><h2>Email nhận nhắc (không bắt buộc)</h2>
      <p class="muted">Nhập email của em hoặc của phụ huynh nếu muốn nhận thêm nhắc nộp bài qua email. Để trống = không nhận email. Chỉ dùng để gửi nhắc bài tập.</p>
      <form id="emailForm" class="actions"><input type="email" name="email" value="${d.student.email ?? ''}" placeholder="ten@gmail.com" autocomplete="email"><button class="btn primary">Lưu email</button></form></section>`));
    box.querySelector('#emailForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await client.rpc('set_my_email', { p_email: new FormData(e.target).get('email') }); toast('Đã lưu email.'); } catch (err) { toast(err.message.includes('students_email_ok') ? 'Email không hợp lệ.' : err.message, 'error'); }
    });
  }
}

async function assignmentsPage(view) {
  const d = await home();
  view.innerHTML = String(html`<section class="card">${table(['Bài tập', 'Hạn nộp', 'Trạng thái'], assignmentRows(d, d.assignments), 'Chưa có bài tập.')}</section>`);
}

async function assignmentPage(view, { params, refresh, onCleanup }) {
  const d = await home();
  const a = d.assignments.find((x) => x.id === params.id);
  if (!a) { view.innerHTML = String(empty('Không tìm thấy bài tập.')); return; }
  const sub = d.submissions.find((s) => s.assignmentId === a.id);
  const graded = sub?.score != null;
  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/assignments">← Bài tập</a></div>
    <section class="card"><h2>${a.title} ${assignmentState(a, sub)}</h2><div class="muted">${a.startAt ? `Mở nộp từ ${formatDateTime(a.startAt)} · ` : ''}Hạn nộp ${dueLabel(a)}</div><div class="prose">${richText(a.description)}</div>${photoSlots(a.images)}${fileList(a.files)}</section>
    ${sub?.note ? html`<section class="card"><h2>Nhận xét của thầy</h2><div class="prose">${sub.note}</div></section>` : ''}
    ${sub?.submittedAt ? html`<section class="card"><h2>Bài đã nộp</h2><div class="prose">${sub.answerText}</div>${photoSlots(sub.photos)}</section>` : ''}
    ${!graded && !canSubmit(a) ? html`<section class="card"><p class="muted">${assignmentPhase(a) === 'upcoming' ? `Bài tập chưa mở. Em nộp bài được từ ${formatDateTime(a.startAt)}.` : 'Đã hết hạn nộp bài, em không nộp thêm được. Hãy báo thầy cô nếu cần.'}</p></section>` : ''}
    ${graded || !canSubmit(a) ? '' : html`<section class="card"><h2>${sub?.submittedAt ? 'Nộp lại (thay bài cũ)' : 'Nộp bài'}</h2>
      <label class="field">Gõ câu trả lời<textarea id="text" rows="8" maxlength="10000">${sub?.answerText ?? ''}</textarea></label>
      ${photoInput}<div class="form-actions"><button class="btn primary" data-action="send">Nộp bài</button></div></section>`}`);
  loadPhotos(view, onCleanup);
  bindFiles(view, a.files ?? [], onCleanup);
  const tray = view.querySelector('#photoTray') ? photoTray(view.querySelector('#photoTray')) : null;
  if (tray) onCleanup(tray.destroy);
  bindActions(view, {
    send: async (_, button) => {
      if (tray.pending()) throw new Error('Còn ảnh đang quét hoặc chưa đạt (mờ, tối, thiếu góc). Hãy chụp lại hoặc bấm × để bỏ ảnh đó.');
      const files = tray.files();
      const text = view.querySelector('#text').value.trim();
      if (!text && !files.length) throw new Error('Hãy gõ câu trả lời hoặc thêm ảnh.');
      button.disabled = true;
      button.textContent = 'Đang gửi…';
      try {
        // Không chọn ảnh mới thì giữ ảnh đã nộp.
        const photos = files.length ? await uploadPhotos(d.student.id, files, (n, t) => { button.textContent = `Đang tải ảnh ${n}/${t}…`; }) : sub?.photos ?? [];
        await client.rpc('submit_assignment', { p_id: a.id, p_text: text, p_photos: photos });
      } finally {
        button.disabled = false;
        button.textContent = 'Nộp bài';
      }
      toast('Đã nộp bài.');
      refresh();
    },
  });
}

async function examsPage(view) {
  const d = await home();
  view.innerHTML = String(html`<section class="card">${table(['Bài kiểm tra', 'Ngày', 'Trạng thái', ''], examRows(d, d.exams), 'Chưa có bài kiểm tra.')}</section>`);
}

async function examPage(view, { params, refresh, onCleanup }, { auto = false } = {}) {
  const d = await home();
  const exam = d.exams.find((x) => x.id === params.id);
  if (!exam) { view.innerHTML = String(empty('Không tìm thấy bài kiểm tra.')); return; }
  const r = d.examResults.find((x) => x.examId === exam.id);
  const done = (r?.submittedAt || r?.score != null) && !uploading(r);
  view.innerHTML = String(html`
    <div class="toolbar exam-hide"><a class="btn" href="#/exams">← Kiểm tra</a></div>
    <section class="card exam-hide"><h2>${exam.title} ${examState(exam, r)}</h2><p>${exam.questionCount} câu · ${exam.duration} phút · được vào làm bài tối đa ${exam.maxEntries ?? 1} lần${r?.entries ? ` (em đã vào ${r.entries} lần)` : ''}</p>
      ${r?.note ? html`<p class="prose"><b>Nhận xét:</b> ${r.note}</p>` : ''}
      ${!done && exam.isOpen ? html`<p class="muted">Bài thi làm ở chế độ toàn màn hình. Đồng hồ chạy từ lúc bắt đầu, kể cả khi em thoát ra. Mỗi lần em thoát toàn màn hình, chuyển tab hoặc mở ứng dụng khác đều được ghi lại và báo cho thầy cô.</p><button class="btn primary" data-action="start">${r?.startedAt ? 'Làm tiếp' : 'Bắt đầu làm bài'}</button>` : ''}
    </section><div id="paper"></div>`);

  const paper = view.querySelector('#paper');
  const draftKey = `atrung-edu:draft:${d.student.id}:${exam.id}`;
  let timer = null, deadline = 0, questions = [], sending = false, uploaded = null, tray = null, finished = false, phase = 'exam';
  const proctor = createProctor({
    onLeave: (reason) => client.rpc('log_exam_event', { p_id: exam.id, p_kind: 'leave', p_reason: reason }),
    onBack: (seconds) => client.rpc('log_exam_event', { p_id: exam.id, p_kind: 'back', p_seconds: seconds }),
  });
  let live = false;
  onCleanup(() => {
    clearInterval(timer);
    tray?.destroy();
    if (live && !finished) proctor.leaveNow('Rời khỏi trang làm bài');
    proctor.stop();
  });

  const collect = () => collectAnswers(paper, questions);

  // Bước 1: nộp phần trả lời. Máy chủ chốt điểm và bắt đầu tính 2 phút nộp ảnh.
  async function submit() {
    if (sending) return;
    sending = true;
    clearInterval(timer);
    const button = paper.querySelector('[data-action=submit]');
    button.disabled = true;
    button.textContent = 'Đang nộp…';
    try {
      const res = await client.rpc('submit_exam', { p_id: exam.id, p_answers: collect(), p_photos: [] });
      localStorage.removeItem(draftKey);
      sending = false;
      toast('Đã nộp bài làm. Em có 2 phút để nộp ảnh bài làm.');
      showUpload(res?.uploadSeconds ?? 120);
    } catch (error) {
      sending = false;
      button.disabled = false;
      button.textContent = 'Nộp lại';
      throw new Error(`Chưa nộp được: ${error.message}`);
    }
  }

  // Bước 2: 2 phút để chụp/tải ảnh, rồi "Hoàn thành bài thi" (hết giờ thì tự hoàn thành).
  function showUpload(seconds) {
    phase = 'upload';
    clearInterval(timer);
    uploaded = null;
    paper.innerHTML = String(html`<section class="card"><div class="timer exam-clock" id="timer" aria-live="off"></div>
      <h2>Nộp ảnh bài làm</h2>
      <p>Phần trả lời của em đã được nộp. Em có <b>2 phút</b> để chụp hoặc tải ảnh bài làm (nếu có) rồi bấm <b>Hoàn thành bài thi</b>. Hết 2 phút bài tự hoàn thành, ảnh nộp sau đó sẽ không được nhận.</p>
      ${photoInput}<div class="form-actions"><button class="btn primary" data-action="finish">Hoàn thành bài thi</button></div></section>`);
    loadPhotos(paper, onCleanup);
    tray = photoTray(paper.querySelector('#photoTray'), { onChange: () => { uploaded = null; }, onPick: () => proctor.suppress() });
    deadline = Date.now() + seconds * 1000;
    timer = setInterval(tick, 500);
    tick();
  }

  async function finish(auto = false) {
    if (sending) return;
    sending = true;
    const button = paper.querySelector('[data-action=finish]');
    button.disabled = true;
    button.textContent = 'Đang gửi…';
    try {
      if (!auto && tray.pending()) { sending = false; button.disabled = false; button.textContent = 'Hoàn thành bài thi'; throw new Error('Còn ảnh đang quét hoặc chưa đạt (mờ, tối, thiếu góc). Hãy chụp lại hoặc bấm × để bỏ ảnh đó.'); }
      try {
        uploaded ??= await uploadPhotos(d.student.id, tray.files(), (n, t) => { button.textContent = `Đang tải ảnh ${n}/${t}…`; });
      } catch (error) {
        if (!auto) throw error;
        uploaded = [];
      }
      const res = await client.rpc('finish_exam', { p_id: exam.id, p_photos: uploaded });
      clearInterval(timer);
      finished = true;
      proctor.stop();
      toast(auto ? 'Hết 2 phút, bài thi đã hoàn thành.' : res?.accepted === false ? 'Quá 2 phút nên ảnh không được nhận. Bài thi đã hoàn thành.' : 'Đã hoàn thành bài thi.', res?.accepted === false ? 'error' : 'success');
      refresh();
    } catch (error) {
      sending = false;
      button.disabled = false;
      button.textContent = 'Hoàn thành bài thi';
      throw new Error(`Chưa gửi được: ${error.message}`);
    }
  }

  const tick = () => {
    const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
    const clock = paper.querySelector('#timer');
    clock.textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
    clock.classList.toggle('low', left <= 60);
    if (left === 0 && !sending) {
      clearInterval(timer);
      (phase === 'upload' ? finish(true) : submit()).catch((e) => toast(e.message, 'error'));
    }
  };

  bindActions(view, {
    start: async (_, button) => {
      // Vào toàn màn hình ngay trong lúc bấm nút (trình duyệt chỉ cho phép khi có thao tác của người dùng).
      const began = proctor.begin();
      let data;
      try {
        data = await client.rpc('start_exam', { p_id: exam.id });
      } catch (error) {
        proctor.stop();
        throw error;
      }
      await began;
      live = true;
      button.remove();
      questions = data.questions;
      paper.innerHTML = String(html`<section class="card"><div class="timer exam-clock" id="timer" aria-live="off"></div>
        ${questions.map((q, i) => html`<fieldset class="question"><legend class="prose">${questionTitle(q, i)} ${q.text}</legend>
          ${questionImages(q)}${answerInputs(q, i)}</fieldset>`)}
        <p class="muted">Bấm "Nộp bài" khi làm xong. Sau đó em có 2 phút để nộp ảnh bài làm và bấm "Hoàn thành bài thi".</p>
        <div class="form-actions"><button class="btn primary" data-action="submit">Nộp bài</button></div></section>`);
      let draft = {};
      try { draft = JSON.parse(localStorage.getItem(draftKey)) ?? {}; } catch { /* bỏ nháp hỏng */ }
      restoreAnswers(paper, questions, draft);
      paper.addEventListener('input', () => {
        try { localStorage.setItem(draftKey, JSON.stringify(collect())); } catch { /* bộ nhớ đầy */ }
      });
      loadPhotos(paper, onCleanup); // tải ảnh minh họa của câu hỏi
      deadline = Date.now() + data.secondsLeft * 1000;
      // Đã hết giờ khi mở lại: để em xem nháp và tự bấm nộp (sẽ ghi nhận trễ).
      if (data.secondsLeft > 0) { timer = setInterval(tick, 500); tick(); }
      else paper.querySelector('#timer').textContent = 'Hết giờ, hãy nộp ngay';
    },
    finish: () => finish(false),
    submit: async () => {
      if (await confirmDialog('Nộp bài làm? Sau khi nộp không sửa được câu trả lời, em sẽ có 2 phút để nộp ảnh.', 'Nộp bài')) await submit();
    },
  });

  // Đã nộp bài làm nhưng chưa hoàn thành và còn trong 2 phút (tải lại trang, vào lại từ danh sách): tiếp tục bước nộp ảnh.
  if (uploading(r)) { showUpload(r.uploadLeft); return; }

  // Bấm "Làm bài" ở danh sách: mở thẳng đề. Lần đầu hỏi lại vì đồng hồ bắt đầu chạy.
  const startButton = view.querySelector('[data-action=start]');
  if (auto && startButton) {
    // Đã vào bài trước đó (tải lại trang): phải bấm "Làm tiếp" để trình duyệt cho phép toàn màn hình và tính 1 lần vào.
    if (!r?.startedAt && (await confirmDialog(`Bắt đầu làm "${exam.title}"? Thời gian ${exam.duration} phút, đồng hồ chạy ngay và không dừng lại được. Bài thi mở toàn màn hình; em được vào tối đa ${exam.maxEntries ?? 1} lần, mỗi lần thoát ra ngoài sẽ báo cho thầy cô.`, 'Bắt đầu'))) startButton.click();
  }
}

async function lessonsPage(view) {
  const d = await home();
  view.innerHTML = String(roadmap(d.lessons, d.progress ?? [], d.lessonSubmissions ?? []));
}

async function lessonPage(view, { params }) {
  const d = await home();
  lessonPlayer(view, {
    lessons: d.lessons, lessonId: params.id, sectionId: params.sectionId, rows: d.progress ?? [], backHref: '#/lessons',
    homeworkHref: `#/lessons/${params.id}/homework`, submitted: (d.lessonSubmissions ?? []).some((x) => x.lessonId === params.id),
    submit: (sectionId, answers) => client.rpc('submit_section', { p_lesson: params.id, p_section: sectionId, p_answers: answers }),
  });
}

// Bài tập về nhà của buổi học: xem đề (khi giáo viên đã mở) rồi chụp ảnh bài làm nộp lên.
async function homeworkPage(view, { params, refresh, onCleanup }) {
  const d = await home();
  const l = d.lessons.find((x) => x.id === params.id);
  if (!l) { view.innerHTML = String(empty('Không tìm thấy buổi học.')); return; }
  const hw = l.homework ?? {};
  const sub = (d.lessonSubmissions ?? []).find((x) => x.lessonId === l.id);
  const graded = sub?.score != null;
  const late = hw.dueAt && Date.now() > Date.parse(hw.dueAt);
  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="#/lessons/${l.id}">← ${l.title}</a></div>
    <section class="card"><h2>Bài tập về nhà — ${l.title} ${sub ? badge(graded ? 'Đã chấm' : 'Đã nộp', graded ? 'success' : 'warning') : badge('Chưa nộp', 'neutral')}</h2>
      ${l.locked ? html`<p class="lock-note">🔒 Giáo viên chưa mở bài tập của buổi này. Khi thầy cô mở, em tải lại trang để xem đề và nộp bài.</p>` : html`
        <div class="muted">${hw.dueAt ? `Hạn nộp ${formatDateTime(hw.dueAt)}${late ? ' (đã quá hạn, nộp bây giờ sẽ tính là nộp trễ)' : ''}` : 'Không đặt hạn nộp'}</div>
        <div class="prose">${richText(hw.text ?? '')}</div>
        ${hw.link ? html`<p><a class="btn sm" href="${hw.link}" target="_blank" rel="noopener">Mở file bài tập</a></p>` : ''}${fileList(hw.files)}
        ${!hw.text && !hw.link && !hw.files?.length ? html`<p class="muted">Thầy cô chưa đăng đề. Em chụp ảnh bài làm trên lớp / ở nhà để nộp nhé.</p>` : ''}`}</section>
    ${sub?.note ? html`<section class="card"><h2>Nhận xét của thầy${graded ? html` · ${sub.score} điểm` : ''}</h2><div class="prose">${sub.note}</div></section>` : graded ? html`<section class="card"><h2>Điểm: ${sub.score}</h2></section>` : ''}
    ${sub ? html`<section class="card"><h2>Bài đã nộp</h2><p class="muted">Lúc ${new Date(sub.submittedAt).toLocaleString('vi-VN')}${sub.late ? ' · nộp trễ' : ''}</p>${sub.answerText ? html`<div class="prose">${sub.answerText}</div>` : ''}${photoSlots(sub.photos)}</section>` : ''}
    ${l.locked || graded ? '' : html`<section class="card"><h2>${sub ? 'Nộp lại (thay bài cũ)' : 'Nộp ảnh bài làm'}</h2>
      <p class="muted">Chụp rõ cả tờ giấy, đủ sáng, thấy đủ 4 góc. Ảnh được quét sang đen trắng tự động.</p>
      <label class="field">Ghi chú cho thầy (không bắt buộc)<textarea id="text" rows="3" maxlength="5000">${sub?.answerText ?? ''}</textarea></label>
      ${photoInput}<div class="form-actions"><button class="btn primary" data-action="send">Nộp bài tập</button></div></section>`}`);
  loadPhotos(view, onCleanup);
  bindFiles(view, hw.files ?? [], onCleanup);
  const tray = view.querySelector('#photoTray') ? photoTray(view.querySelector('#photoTray')) : null;
  if (tray) onCleanup(tray.destroy);
  bindActions(view, {
    send: async (_, button) => {
      if (tray.pending()) throw new Error('Còn ảnh đang quét hoặc chưa đạt (mờ, tối, thiếu góc). Hãy chụp lại hoặc bấm × để bỏ ảnh đó.');
      const files = tray.files();
      if (!files.length) throw new Error('Em cần tải ít nhất 1 ảnh bài làm.');
      button.disabled = true;
      button.textContent = 'Đang gửi…';
      try {
        const photos = await uploadPhotos(d.student.id, files, (n, t) => { button.textContent = `Đang tải ảnh ${n}/${t}…`; });
        await client.rpc('submit_lesson_homework', { p_lesson: l.id, p_text: view.querySelector('#text').value.trim(), p_photos: photos });
      } finally {
        button.disabled = false;
        button.textContent = 'Nộp bài tập';
      }
      toast('Đã nộp bài tập về nhà.');
      refresh();
    },
  });
}

async function materialsPage(view) {
  const d = await home();
  view.innerHTML = String(d.materials.length ? html`<div class="grid">${d.materials.map((m) => html`<article class="card"><h3>${m.title}</h3><div class="muted">${m.description}</div>
    <div class="actions">${materialButtons(m)}</div></article>`)}</div>` : empty('Chưa có học liệu.'));
  bindActions(view, { view: (id) => openViewer(d.materials.find((m) => m.id === id)) });
}

async function scoresPage(view) {
  const d = await home();
  const sid = d.student.id;
  const sum = studentSummary(sid, { assignments: d.assignments, submissions: d.submissions, examResults: d.examResults.map((r) => ({ ...r, studentId: sid })) });
  const rows = [
    ...d.submissions.filter((s) => s.score != null).map((s) => { const a = d.assignments.find((x) => x.id === s.assignmentId); return ['Bài tập', a.title, `${formatScore(s.score)}/${a.maxScore}`, s.note]; }),
    ...d.examResults.filter((r) => r.score != null).map((r) => ['Kiểm tra', d.exams.find((e) => e.id === r.examId)?.title, `${formatScore(r.score)}/10`, r.note]),
  ];
  const stat = (label, value) => html`<div class="stat"><span>${label}</span><strong>${value}</strong></div>`;
  view.innerHTML = String(html`<div class="stats">${stat('TB bài tập', formatScore(sum.assignmentAvg))}${stat('TB kiểm tra', formatScore(sum.examAvg))}${stat('Tổng kết', formatScore(sum.total))}${stat('Xếp loại', sum.level?.label ?? '—')}</div>
    <section class="card">${table(['Loại', 'Nội dung', 'Điểm', 'Nhận xét'], rows.map((r) => html`<tr>${r.map((v) => html`<td>${v}</td>`)}</tr>`), 'Chưa có điểm.')}</section>`);
}

async function notificationsPage(view) {
  const d = await home();
  view.innerHTML = String(d.notifications.length ? html`${d.notifications.map((n) => html`<article class="card notice"><h2>${n.title}</h2><div class="muted">${formatDate(n.createdAt)}</div><p class="prose">${n.body}</p></article>`)}` : empty('Chưa có thông báo.'));
}

export const studentRoutes = [
  { path: '', title: 'Trang của em', page: homePage, nav: '🏠' },
  { path: 'lessons', title: 'Lộ trình học', page: lessonsPage, nav: '📖' },
  { path: 'lessons/:id', title: 'Bài học', page: lessonPage },
  { path: 'lessons/:id/homework', title: 'Bài tập về nhà', page: homeworkPage },
  { path: 'lessons/:id/:sectionId', title: 'Bài học', page: lessonPage },
  { path: 'materials', title: 'Học liệu', page: materialsPage, nav: '🗂️' },
  { path: 'assignments', title: 'Bài tập', page: assignmentsPage, nav: '✏️' },
  { path: 'assignments/:id', title: 'Nộp bài tập', page: assignmentPage },
  { path: 'exams', title: 'Kiểm tra', page: examsPage, nav: '📝' },
  { path: 'exams/:id', title: 'Bài kiểm tra', page: examPage },
  { path: 'exams/:id/start', title: 'Làm bài kiểm tra', page: (view, ctx) => examPage(view, ctx, { auto: true }) },
  { path: 'results', title: 'Điểm của em', page: scoresPage, nav: '📊' },
  { path: 'notifications', title: 'Thông báo', page: notificationsPage, nav: '🔔' },
];

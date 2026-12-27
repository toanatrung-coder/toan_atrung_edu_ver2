// Giao diện lộ trình và trang xem bài, dùng chung cho học sinh và giáo viên xem thử.
import { html } from '../core/html.js';
import { sectionsOf, lessonStatus, starsFor } from '../domain/learning.js';
import { richContent } from './viewer.js';
import { badge, empty, bindActions, toast } from './components.js';

const LETTERS = ['A', 'B', 'C', 'D'];
const stars = (n, max = 3) => html`<span class="stars" aria-label="${n}/${max} sao">${'★'.repeat(n)}<span>${'★'.repeat(max - n)}</span></span>`;

export function progressSummary(lessons, rows) {
  const all = lessons.map((l) => lessonStatus(l, rows));
  const done = all.filter((s) => s.complete).length;
  const sum = (key) => all.reduce((n, s) => n + s[key], 0);
  const stat = (label, value) => html`<div class="stat"><span>${label}</span><strong>${value}</strong></div>`;
  return html`<div class="stats">${stat('Buổi đã hoàn thành', `${done}/${lessons.length}`)}${stat('Buổi còn lại', lessons.length - done)}${stat('Sao đã đạt', `★ ${sum('stars')}/${sum('maxStars')}`)}</div>
    <div class="bar progress" role="progressbar" aria-valuenow="${done}" aria-valuemax="${lessons.length}"><i style="width:${lessons.length ? (done / lessons.length) * 100 : 0}%"></i></div>`;
}

const hasHomework = (l) => Boolean(l.homework && (l.homework.text || l.homework.link || l.homework.files?.length || l.homework.dueAt));

export function roadmap(lessons, rows, subs = []) {
  if (!lessons.length) return empty('Chưa có buổi học nào.');
  return html`${progressSummary(lessons, rows)}<div class="grid">${lessons.map((l, i) => {
    const s = lessonStatus(l, rows);
    return html`<a class="card session ${s.complete ? 'done' : s.started ? 'doing' : ''}" href="#/lessons/${l.id}">
      <div class="session-head"><span class="pill">Buổi ${i + 1}${s.complete ? ' ✓' : ''}</span>${s.maxStars ? html`<span class="stars">★ <b>${s.stars}/${s.maxStars}</b></span>` : ''}</div>
      <h3>${l.title}</h3><div class="muted">${l.chapter}</div>
      ${l.locked ? html`<div class="muted">🔒 Giáo viên chưa mở video và tài liệu</div>` : ''}
      ${hasHomework(l) && !l.locked ? html`<div class="muted">📝 Bài tập về nhà: ${subs.some((x) => x.lessonId === l.id) ? '✓ đã nộp' : 'chưa nộp'}</div>` : ''}
      <div class="muted">${s.complete ? 'Đã hoàn thành' : s.started ? `Đang học: ${s.done}/${s.total} phần` : `${s.total} phần · chưa học`}</div></a>`;
  })}</div>`;
}

/**
 * Trang xem bài.
 * submit(sectionId, answers) -> {total, correct, percent, best, done, results}
 */
export function lessonPlayer(view, { lessons, lessonId, sectionId, rows, submit, backHref, preview = false, homeworkHref = '', submitted = false }) {
  const index = lessons.findIndex((l) => l.id === lessonId);
  const lesson = lessons[index];
  if (!lesson) { view.innerHTML = String(empty('Không tìm thấy buổi học.')); return; }
  const sections = sectionsOf(lesson);
  const status = lessonStatus(lesson, rows);
  const found = sections.findIndex((s) => s.id === sectionId);
  // Không chỉ định phần: mở phần đầu tiên chưa xong.
  const at = found >= 0 ? found : Math.max(0, sections.findIndex((s) => !status.bySection.get(s.id)?.done));
  const section = sections[at];
  const href = (l, s) => `#/lessons/${l.id}/${preview ? 'preview/' : ''}${s}`;
  const prev = at > 0 ? href(lesson, sections[at - 1].id) : index > 0 ? href(lessons[index - 1], sectionsOf(lessons[index - 1]).at(-1).id) : '';
  const next = at < sections.length - 1 ? href(lesson, sections[at + 1].id) : index < lessons.length - 1 ? href(lessons[index + 1], sectionsOf(lessons[index + 1])[0].id) : '';

  const sidebar = (st) => html`<h2>${lesson.title}</h2><div class="muted">Đã học ${st.done}/${st.total} phần${st.maxStars ? ` · ★ ${st.stars}/${st.maxStars}` : ''}</div>
    <ol class="sections">${sections.map((s, i) => {
      const p = st.bySection.get(s.id);
      return html`<li><a href="${href(lesson, s.id)}" ${s.id === section.id ? html`aria-current="true"` : ''}>
        <span class="mark ${p?.done ? 'done' : ''}">${p?.done ? '✓' : i + 1}</span>
        <span><b>${s.title}</b><span class="muted">${s.questions?.length ? `${s.questions.length} câu hỏi` : 'Bài đọc / video'}</span>${s.questions?.length ? stars(starsFor(p?.best)) : ''}</span></a></li>`;
    })}</ol>
    ${homeworkHref && hasHomework(lesson) ? html`<a class="btn ${submitted ? '' : 'primary'}" href="${homeworkHref}">📝 Bài tập về nhà ${submitted ? '✓' : ''}</a>` : ''}`;
  const quiz = section.questions?.length
    ? html`<section class="card" id="quiz"><h2>Bài tập của phần này</h2><p class="muted">Đạt từ 50% để hoàn thành. Được làm lại, lấy lần cao nhất.</p>
        ${section.questions.map((q, i) => html`<fieldset class="question" data-q="${q.id}"><legend class="prose">Câu ${i + 1}. ${q.text}</legend>
          ${q.options.map((o, j) => html`<label><input type="radio" name="q-${q.id}" value="${j}"> ${LETTERS[j]}. ${o}</label>`)}</fieldset>`)}
        <div id="result" role="status"></div><div class="form-actions"><button class="btn primary" data-action="check">Xem kết quả</button></div></section>`
    : html`<div class="form-actions" id="complete">${status.bySection.get(section.id)?.done ? badge('Đã học xong', 'success') : html`<button class="btn primary" data-action="finish">Đã học xong</button>`}</div>`;

  view.innerHTML = String(html`
    <div class="toolbar"><a class="btn" href="${backHref}">← ${preview ? 'Quay lại' : 'Lộ trình'}</a><span class="muted">Buổi ${index + 1} › ${section.title}</span><span class="spacer"></span>
      ${prev ? html`<a class="btn" href="${prev}">‹ Bài trước</a>` : ''}${next ? html`<a class="btn primary" href="${next}">Bài tiếp ›</a>` : ''}</div>
    ${preview ? html`<p class="muted">Đang xem thử: kết quả không được lưu.</p>` : ''}
    <div class="player">
      <aside class="card" id="side">${sidebar(status)}</aside>
      <div class="player-main">
        <section class="card"><h2>${section.title}</h2>
          ${lesson.locked && !preview ? html`<p class="lock-note" role="status">🔒 Giáo viên chưa mở <b>video bài giảng</b> và <b>tài liệu</b> của buổi này. Khi thầy cô mở, em tải lại trang để xem.</p>` : ''}
          ${section.video ? richContent(section.video) : ''}
          ${section.note ? richContent(section.note) : ''}
          ${section.doc ? richContent(section.doc) : ''}
          ${!section.video && !section.note && !section.doc && !(lesson.locked && !preview) ? empty('Phần này chưa có nội dung.') : ''}</section>
        ${quiz}
      </div>
    </div>`);

  const record = (result) => {
    const old = status.bySection.get(section.id);
    const best = result.best ?? (result.percent == null ? null : Math.max(result.percent, old?.best ?? 0));
    const row = { lessonId: lesson.id, sectionId: section.id, best, done: result.done || Boolean(old?.done) };
    const others = rows.filter((r) => !(r.lessonId === lesson.id && r.sectionId === section.id));
    rows = [...others, row];
    // Chỉ cập nhật danh sách bên trái, không vẽ lại cả trang để video không bị nạp lại.
    view.querySelector('#side').innerHTML = String(sidebar(lessonStatus(lesson, rows)));
  };

  bindActions(view, {
    finish: async (_, button) => {
      button.disabled = true;
      try { record(await submit(section.id, {})); } catch (error) { button.disabled = false; throw error; }
      view.querySelector('#complete').innerHTML = String(badge('Đã học xong', 'success'));
    },
    check: async (_, button) => {
      const box = view.querySelector('#quiz');
      const answers = {};
      for (const q of section.questions) {
        const picked = box.querySelector(`input[name="q-${q.id}"]:checked`);
        if (picked) answers[q.id] = Number(picked.value);
      }
      if (Object.keys(answers).length < section.questions.length) throw new Error('Em hãy trả lời hết các câu.');
      button.disabled = true;
      let result;
      try { result = await submit(section.id, answers); } finally { button.disabled = false; }
      record(result);
      for (const q of section.questions) {
        const field = box.querySelector(`[data-q="${q.id}"]`);
        field.querySelectorAll('label').forEach((label) => label.classList.remove('correct', 'wrong'));
        field.querySelector('input:checked').parentElement.classList.add(result.results[q.id] ? 'correct' : 'wrong');
      }
      box.querySelector('#result').innerHTML = String(html`<p><b>Đúng ${result.correct}/${result.total} câu (${result.percent}%)</b> ${stars(starsFor(result.percent))}
        ${result.percent >= 50 ? '' : ' — em xem lại bài rồi làm lại nhé.'}</p>`);
      button.textContent = 'Nộp lại';
      toast('Đã chấm bài.');
    },
  });
}

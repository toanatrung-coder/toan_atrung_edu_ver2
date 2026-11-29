// Quy tắc của lộ trình học. Máy chủ (submit_section) áp dụng cùng ngưỡng.
export const PASS = 50;
export const starsFor = (percent) => (percent == null ? 0 : percent >= 90 ? 3 : percent >= 70 ? 2 : percent >= PASS ? 1 : 0);

// Bài giảng cũ chưa chia phần được coi là một phần duy nhất.
export const sectionsOf = (lesson) => (lesson.sections?.length ? lesson.sections
  : [{ id: 'main', title: lesson.title, note: lesson.content, video: '', doc: '', questions: [] }]);

export const sortLessons = (lessons) => [...lessons].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
export const lessonsOfClass = (lessons, classId) => sortLessons(lessons.filter((l) => l.status === 'published' && l.classIds.includes(classId)));

// rows: tiến độ của MỘT học sinh.
export function lessonStatus(lesson, rows) {
  const sections = sectionsOf(lesson);
  const bySection = new Map(rows.filter((r) => r.lessonId === lesson.id).map((r) => [r.sectionId, r]));
  const done = sections.filter((s) => bySection.get(s.id)?.done).length;
  const quizzes = sections.filter((s) => s.questions?.length);
  return {
    bySection, done, total: sections.length,
    complete: done === sections.length,
    started: sections.some((s) => bySection.has(s.id)),
    stars: quizzes.reduce((sum, s) => sum + starsFor(bySection.get(s.id)?.best), 0),
    maxStars: quizzes.length * 3,
  };
}

export function gradeSection(questions, answers) {
  const results = Object.fromEntries(questions.map((q) => [q.id, answers[q.id] === q.answer]));
  const total = questions.length;
  const correct = Object.values(results).filter(Boolean).length;
  const percent = total ? Math.floor((correct * 100) / total) : null;
  return { total, correct, percent, results, done: !total || percent >= PASS };
}

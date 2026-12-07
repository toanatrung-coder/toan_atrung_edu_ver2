// Xóa kèm dữ liệu liên quan. Sau này Backend/Database (ON DELETE CASCADE) sẽ đảm nhận.
async function removeWhere(db, name, test) {
  for (const row of (await db.list(name)).filter(test)) await db.remove(name, row.id);
}

export async function removeStudent(db, id) {
  await removeWhere(db, 'submissions', (x) => x.studentId === id);
  await removeWhere(db, 'examResults', (x) => x.studentId === id);
  await removeWhere(db, 'lessonProgress', (x) => x.studentId === id);
  await removeWhere(db, 'attendance', (x) => x.studentId === id);
  await removeWhere(db, 'payments', (x) => x.studentId === id);
  await db.remove('students', id);
}

export async function removeAssignment(db, id) {
  await removeWhere(db, 'submissions', (x) => x.assignmentId === id);
  await db.remove('assignments', id);
}

export async function removeExam(db, id) {
  await removeWhere(db, 'examResults', (x) => x.examId === id);
  await db.remove('exams', id);
}

export async function removeClass(db, id) {
  if ((await db.list('students')).some((s) => s.classId === id)) {
    throw new Error('Lớp vẫn còn học sinh. Hãy chuyển hoặc xóa học sinh trước.');
  }
  for (const a of (await db.list('assignments')).filter((x) => x.classId === id)) await removeAssignment(db, a.id);
  for (const e of (await db.list('exams')).filter((x) => x.classId === id)) await removeExam(db, e.id);
  await removeWhere(db, 'notifications', (x) => x.classId === id);
  for (const l of await db.list('lessons')) {
    if (l.classIds.includes(id)) await db.update('lessons', l.id, { classIds: l.classIds.filter((c) => c !== id) });
  }
  await removeWhere(db, 'attendance', (x) => x.classId === id);
  await removeWhere(db, 'class_fees', (x) => x.id === id);
  await db.remove('classes', id);
}

export async function removeLesson(db, id) {
  await removeWhere(db, 'lessonProgress', (x) => x.lessonId === id);
  await db.remove('lessons', id);
}

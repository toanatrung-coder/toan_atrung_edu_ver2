export const GRADES = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
export const gradeOptions = GRADES.map((g) => [g, 'Khối ' + g]);
// Dữ liệu cũ có thể còn khối 10-12: vẫn hiện để không mất giá trị khi sửa.
const extra = (values) => [...new Set(values.map(String).filter((g) => g && !GRADES.includes(g)))].sort((a, b) => a - b);
export const gradeChoices = (current) => [...gradeOptions, ...extra([current ?? ''])].map((o) => (typeof o === 'string' ? [o, `Khối ${o} (cũ)`] : o));
export const gradeFilter = (items) => [...gradeOptions, ...extra(items.map((i) => i.grade)).map((g) => [g, `Khối ${g} (cũ)`])];

// Hai mảng của trung tâm.
export const SUBJECTS = [['math', 'Toán'], ['coding', 'Coding & Robot']];
export const subjectOf = (item) => (item?.subject === 'coding' ? 'coding' : 'math');
export const subjectName = (item) => SUBJECTS.find(([k]) => k === subjectOf(item))[1];
export const subjectTone = (item) => 'track-' + subjectOf(item);
export const subjectFilterOptions = [['', 'Cả 2 mảng'], ...SUBJECTS];

export const classOptions = (classes) => classes.map((c) => [c.id, c.name]);
export const classMap = (classes) => new Map(classes.map((c) => [c.id, c.name]));
export const requireClasses = (classes) => {
  if (!classes.length) throw new Error('Hãy tạo lớp học trước.');
};

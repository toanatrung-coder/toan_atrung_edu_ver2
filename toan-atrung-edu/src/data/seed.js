import { SCHEMA_VERSION } from './storageAdapter.js';
import { toISODate } from '../domain/format.js';

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toISODate(d);
};

export function seed() {
  const classes = [
    { id: 'c9', name: '9A1', subject: 'math', grade: '9', schedule: 'Thứ 2, 4 · 17:30', room: 'P.101', note: 'Ôn thi vào lớp 10' },
    { id: 'c10', name: '8A2', subject: 'math', grade: '8', schedule: 'Thứ 3, 5 · 17:30', room: 'P.102', note: '' },
    { id: 'c12', name: 'Robot 5A', subject: 'coding', grade: '5', schedule: 'Thứ 7, CN · 08:00', room: 'P.201', note: 'Lập trình Scratch và robot cơ bản' },
  ];
  const names = {
    c9: ['Nguyễn Minh Anh', 'Trần Gia Bảo', 'Lê Khánh Chi', 'Phạm Đức Duy', 'Hoàng Thu Hà', 'Vũ Quang Huy'],
    c10: ['Đặng Ngọc Lan', 'Bùi Tuấn Kiệt', 'Đỗ Phương Linh', 'Ngô Hải Nam', 'Dương Bảo Ngọc'],
    c12: ['Lý Thanh Phong', 'Mai Anh Quân', 'Phan Thảo Vy', 'Trịnh Quốc Việt', 'Cao Yến Nhi'],
  };
  let n = 0;
  const students = classes.flatMap((c) => names[c.id].map((name) => {
    n += 1;
    return { id: 's' + n, code: 'HS' + String(n).padStart(3, '0'), name, classId: c.id, gender: n % 2 ? 'Nữ' : 'Nam',
      dob: `${2026 - Number(c.grade) - 6}-0${(n % 9) + 1}-1${n % 9}`, phone: '', status: 'active' };
  }));

  const assignments = [
    { id: 'a1', title: 'Hệ phương trình bậc nhất hai ẩn', classId: 'c9', dueDate: day(-5), maxScore: 10, description: 'Làm bài 1–5 trong phiếu.' },
    { id: 'a2', title: 'Phương trình bậc hai', classId: 'c9', dueDate: day(4), maxScore: 10, description: 'Giải các phương trình và áp dụng hệ thức Vi-ét.' },
    { id: 'a3', title: 'Hằng đẳng thức đáng nhớ', classId: 'c10', dueDate: day(-3), maxScore: 10, description: '' },
    { id: 'a4', title: 'Scratch: vẽ hình vuông', classId: 'c12', dueDate: day(2), maxScore: 10, description: '' },
  ];
  const submissions = [];
  for (const a of assignments.filter((x) => x.dueDate < day(0))) {
    students.filter((s) => s.classId === a.classId).forEach((s, i) => {
      submissions.push({ id: `sub-${a.id}-${s.id}`, assignmentId: a.id, studentId: s.id, score: [8.5, 7, 9, 6, 4.5, 8][i % 6], note: '' });
    });
  }

  const q = (id, text, options, answer) => ({ id, text, options, answer });
  const exams = [
    { id: 'e1', title: 'Kiểm tra 15 phút: Phương trình bậc hai', classId: 'c9', date: day(-2), duration: 15, questions: [
      q('q1', 'Phương trình x² − 5x + 6 = 0 có tập nghiệm là', ['{2; 3}', '{−2; −3}', '{1; 6}', '{−1; 6}'], 0),
      q('q2', 'Biệt thức Δ của phương trình ax² + bx + c = 0 là', ['b² + 4ac', 'b² − 4ac', 'b − 4ac', 'a² − 4bc'], 1),
      q('q3', 'Tổng hai nghiệm của x² − 7x + 10 = 0 bằng', ['−7', '10', '7', '−10'], 2),
      q('q4', 'Phương trình x² + 1 = 0 có bao nhiêu nghiệm thực?', ['2', '1', 'Vô số', '0'], 3),
    ] },
    { id: 'e2', title: 'Kiểm tra: Làm quen lập trình', classId: 'c12', date: day(6), duration: 45, questions: [
      q('q1', 'Khối lệnh nào làm nhân vật di chuyển 10 bước?', ['di chuyển (10) bước', 'quay phải 10 độ', 'nói Xin chào', 'chờ 10 giây'], 0),
      q('q2', 'Vòng lặp dùng để', ['Lặp lại các lệnh nhiều lần', 'Xóa nhân vật', 'Đổi tên dự án', 'Tắt máy tính'], 0),
      { id: 'q3', type: 'tf', text: 'Với chương trình lặp 4 lần: di chuyển 100 bước, quay phải 90 độ, nhân vật vẽ ra:', statements: [{ text: 'Một hình vuông', answer: true }, { text: 'Một hình tam giác', answer: false }, { text: 'Góc quay mỗi lần là $90^\\circ$', answer: true }] },
    ] },
  ];
  const examResults = students.filter((s) => s.classId === 'c9').map((s, i) => (
    { id: 'r-' + s.id, examId: 'e1', studentId: s.id, score: [10, 7.5, 7.5, 5, 2.5, 7.5][i], source: 'manual' }
  ));

  return {
    version: SCHEMA_VERSION,
    classes, students, assignments, submissions, exams, examResults,
    lessonProgress: [],
    lessons: [
      { id: 'l1', title: 'Phương trình bậc hai một ẩn', subject: 'math', grade: '9', chapter: 'Đại số', status: 'published', classIds: ['c9'], updatedAt: day(-6),
        content: '1. Dạng tổng quát: ax² + bx + c = 0 (a ≠ 0)\n2. Biệt thức: Δ = b² − 4ac\n   • Δ > 0: hai nghiệm x = (−b ± √Δ) / 2a\n   • Δ = 0: nghiệm kép x = −b / 2a\n   • Δ < 0: vô nghiệm\n3. Hệ thức Vi-ét: x₁ + x₂ = −b/a ; x₁·x₂ = c/a' },
      { id: 'l2', title: 'Hằng đẳng thức đáng nhớ', subject: 'math', grade: '8', chapter: 'Đại số', status: 'published', classIds: ['c10'], updatedAt: day(-9),
        content: '1. $(a+b)^2 = a^2 + 2ab + b^2$\n2. $(a-b)^2 = a^2 - 2ab + b^2$\n3. $a^2 - b^2 = (a-b)(a+b)$' },
      { id: 'l3', title: 'Làm quen Scratch', subject: 'coding', grade: '5', chapter: 'Lập trình khối lệnh', status: 'draft', classIds: ['c12'], updatedAt: day(-1),
        content: 'Các bước: tạo nhân vật → kéo khối lệnh → bấm cờ xanh để chạy → sửa lỗi.' },
    ],
    materials: [
      { id: 'm1', title: 'Công thức Đại số lớp 9', type: 'document', subject: 'math', grade: '9', description: 'Bảng tóm tắt công thức.', url: '', fileName: 'cong-thuc-dai-so-9.txt',
        fileData: 'data:text/plain;charset=utf-8,' + encodeURIComponent('Δ = b² − 4ac\n(a + b)² = a² + 2ab + b²\n(a − b)(a + b) = a² − b²') },
      { id: 'm2', title: 'GeoGebra – vẽ đồ thị trực tuyến', type: 'link', subject: 'math', grade: '9', description: 'Công cụ minh họa hàm số.', url: 'https://www.geogebra.org/graphing', fileName: '', fileData: '' },
    ],
    notifications: [
      { id: 'n1', title: 'Lịch kiểm tra lớp Robot 5A', body: 'Lớp Robot 5A kiểm tra Làm quen lập trình vào tuần sau. Các em ôn tập kỹ.', classId: 'c12', createdAt: day(-1), read: false },
      { id: 'n2', title: 'Chào mừng đến với QUANG TRUNG EDUCATION', body: 'Đây là dữ liệu mẫu. Bạn có thể sửa, xóa hoặc thêm mới.', classId: '', createdAt: day(-7), read: false },
    ],
    attendance: [],
    class_fees: [{ id: 'c9', fee: 150000 }, { id: 'c10', fee: 150000 }, { id: 'c12', fee: 200000 }],
    payments: [],
    boards: [],
  };
}

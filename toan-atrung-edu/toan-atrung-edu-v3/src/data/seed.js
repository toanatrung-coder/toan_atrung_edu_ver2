import { SCHEMA_VERSION } from './storageAdapter.js';
import { toISODate } from '../domain/format.js';

const day = (offset) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toISODate(d);
};

export function seed() {
  const classes = [
    { id: 'c9', name: '9A1', grade: '9', schedule: 'Thứ 2, 4 · 17:30', room: 'P.101', note: 'Ôn thi vào lớp 10' },
    { id: 'c10', name: '10A2', grade: '10', schedule: 'Thứ 3, 5 · 17:30', room: 'P.102', note: '' },
    { id: 'c12', name: '12A1', grade: '12', schedule: 'Thứ 7, CN · 08:00', room: 'P.201', note: 'Luyện thi tốt nghiệp THPT' },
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
    { id: 'a3', title: 'Mệnh đề và tập hợp', classId: 'c10', dueDate: day(-3), maxScore: 10, description: '' },
    { id: 'a4', title: 'Khảo sát hàm số bậc ba', classId: 'c12', dueDate: day(2), maxScore: 10, description: '' },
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
    { id: 'e2', title: 'Kiểm tra: Đạo hàm và ứng dụng', classId: 'c12', date: day(6), duration: 45, questions: [
      q('q1', 'Đạo hàm của y = x³ là', ['3x²', 'x²', '3x', 'x⁴/4'], 0),
      q('q2', 'Hàm số y = x² − 2x đạt cực tiểu tại', ['x = 0', 'x = 1', 'x = 2', 'x = −1'], 1),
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
      { id: 'l1', title: 'Phương trình bậc hai một ẩn', grade: '9', chapter: 'Đại số', status: 'published', classIds: ['c9'], updatedAt: day(-6),
        content: '1. Dạng tổng quát: ax² + bx + c = 0 (a ≠ 0)\n2. Biệt thức: Δ = b² − 4ac\n   • Δ > 0: hai nghiệm x = (−b ± √Δ) / 2a\n   • Δ = 0: nghiệm kép x = −b / 2a\n   • Δ < 0: vô nghiệm\n3. Hệ thức Vi-ét: x₁ + x₂ = −b/a ; x₁·x₂ = c/a' },
      { id: 'l2', title: 'Mệnh đề toán học', grade: '10', chapter: 'Mệnh đề – Tập hợp', status: 'published', classIds: ['c10'], updatedAt: day(-9),
        content: 'Mệnh đề là một khẳng định đúng hoặc sai.\nMệnh đề phủ định của P kí hiệu là P̄.' },
      { id: 'l3', title: 'Ứng dụng đạo hàm khảo sát hàm số', grade: '12', chapter: 'Giải tích', status: 'draft', classIds: ['c12'], updatedAt: day(-1),
        content: 'Các bước: tập xác định → y′ → bảng biến thiên → đồ thị.' },
    ],
    materials: [
      { id: 'm1', title: 'Công thức Đại số lớp 9', type: 'document', grade: '9', description: 'Bảng tóm tắt công thức.', url: '', fileName: 'cong-thuc-dai-so-9.txt',
        fileData: 'data:text/plain;charset=utf-8,' + encodeURIComponent('Δ = b² − 4ac\n(a + b)² = a² + 2ab + b²\n(a − b)(a + b) = a² − b²') },
      { id: 'm2', title: 'GeoGebra – vẽ đồ thị trực tuyến', type: 'link', grade: '12', description: 'Công cụ minh họa hàm số.', url: 'https://www.geogebra.org/graphing', fileName: '', fileData: '' },
    ],
    notifications: [
      { id: 'n1', title: 'Lịch kiểm tra lớp 12A1', body: 'Lớp 12A1 kiểm tra Đạo hàm vào tuần sau. Các em ôn tập kỹ.', classId: 'c12', createdAt: day(-1), read: false },
      { id: 'n2', title: 'Chào mừng đến với TOÁN A.TRUNG EDU', body: 'Đây là dữ liệu mẫu. Bạn có thể sửa, xóa hoặc thêm mới.', classId: '', createdAt: day(-7), read: false },
    ],
  };
}

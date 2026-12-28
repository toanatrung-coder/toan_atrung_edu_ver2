import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSheets, transferNote, monthLabel } from '../src/domain/feeSheet.js';

const classes = [{ id: 'c1', name: '9A1' }];
const students = [{ id: 's1', name: 'Võ Mười', code: 'HS001', classId: 'c1', status: 'active' }, { id: 's2', name: 'Bình', code: 'HS002', classId: 'c1', status: 'active' }];
const fees = [{ id: 'c1', fee: 200000 }];
const day = (studentId, date, status) => ({ studentId, classId: 'c1', date, status });
const attendance = [day('s1', '2026-04-02', 'present'), day('s1', '2026-04-07', 'late'), day('s1', '2026-04-09', 'absent'), day('s1', '2026-05-01', 'present')];

test('phiếu học phí: số buổi, ngày đi học, tổng tiền; bỏ bạn không có buổi nào', () => {
  const sheets = buildSheets({ students, attendance, fees, payments: [], classes, month: '2026-04' });
  assert.equal(sheets.length, 1);
  const s = sheets[0];
  assert.equal(s.sessions, 2); assert.equal(s.due, 400000); assert.equal(s.owed, 400000);
  assert.deepEqual(s.days.map((d) => d.date), ['2026-04-02', '2026-04-07']);
  assert.equal(s.days[1].late, true);
});
test('đã đóng một phần thì còn lại đúng; chọn một học sinh vẫn có phiếu dù 0 buổi', () => {
  const payments = [{ studentId: 's1', month: '2026-04', amount: 150000 }];
  assert.equal(buildSheets({ students, attendance, fees, payments, classes, month: '2026-04' })[0].owed, 250000);
  assert.equal(buildSheets({ students, attendance, fees, payments: [], classes, month: '2026-04', studentId: 's2' }).length, 1);
});
test('nội dung chuyển khoản không dấu và nhãn tháng', () => {
  assert.equal(transferNote(students[0], '2026-04'), 'HOC PHI T4 VO MUOI HS001');
  assert.equal(monthLabel('2026-04'), 'Tháng 4/2026');
});

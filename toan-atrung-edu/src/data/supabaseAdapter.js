// Cùng giao diện với storageAdapter nên các trang giáo viên dùng lại nguyên vẹn.
import { COLLECTIONS, SCHEMA_VERSION, validateDb } from './storageAdapter.js';

const PAGE = 1000;
// Thứ tự khôi phục: bảng cha trước bảng con.
const IMPORT_ORDER = ['classes', 'students', 'lessons', 'materials', 'assignments', 'submissions', 'exams', 'examResults', 'notifications', 'lessonProgress', 'attendance', 'class_fees', 'payments', 'boards'];
const byId = (id) => 'id=eq.' + encodeURIComponent(id);
const returning = { Prefer: 'return=representation' };

export function createSupabaseAdapter(client) {
  const list = async (name, columns = '*') => {
    const rows = [];
    for (let offset = 0; ; offset += PAGE) {
      const part = await client.rest(`${name}?select=${columns}&order=created_at.asc,id.asc&limit=${PAGE}&offset=${offset}`);
      rows.push(...part);
      if (part.length < PAGE) return rows;
    }
  };
  return {
    list,
    async get(name, id) { return (await client.rest(`${name}?select=*&${byId(id)}`))[0] ?? null; },
    async create(name, data) { return (await client.rest(name, { method: 'POST', body: data, headers: returning }))[0]; },
    async update(name, id, patch) {
      const rows = await client.rest(`${name}?${byId(id)}`, { method: 'PATCH', body: patch, headers: returning });
      if (!rows.length) throw new Error('Không tìm thấy bản ghi hoặc không có quyền sửa.');
      return rows[0];
    },
    async remove(name, id) { await client.rest(`${name}?${byId(id)}`, { method: 'DELETE' }); },
    async exportAll() {
      const data = { version: SCHEMA_VERSION };
      for (const name of COLLECTIONS) data[name] = await list(name);
      return data;
    },
    // Gộp vào dữ liệu hiện có (thêm mới hoặc ghi đè theo id), không xóa gì.
    async importAll(data) {
      validateDb(data);
      for (const name of IMPORT_ORDER) {
        for (const row of data[name]) {
          await client.rest(`${name}?on_conflict=id`, { method: 'POST', body: row, headers: { Prefer: 'resolution=merge-duplicates' } });
        }
      }
    },
    async reset() { throw new Error('Không đặt lại được dữ liệu dùng chung.'); },
  };
}

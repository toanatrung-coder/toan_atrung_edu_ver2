// Adapter lưu trữ: NƠI DUY NHẤT chạm vào Local Storage.
// Khi có Backend, viết apiAdapter.js với cùng 7 hàm (async) và đổi 1 dòng trong db.js.
export const DB_KEY = 'atrung-edu:db';
export const SCHEMA_VERSION = 1;
export const COLLECTIONS = ['classes', 'students', 'lessons', 'materials', 'assignments', 'submissions', 'exams', 'examResults', 'notifications', 'lessonProgress', 'attendance', 'class_fees', 'payments', 'boards'];

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function validateDb(data) {
  if (!data || data.version !== SCHEMA_VERSION) throw new Error('Tệp dữ liệu không đúng định dạng hoặc phiên bản.');
  for (const name of ['lessonProgress', 'attendance', 'class_fees', 'payments', 'boards']) data[name] ??= []; // dữ liệu / bản sao lưu cũ chưa có bảng này
  for (const name of COLLECTIONS) {
    const rows = data[name];
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r.id !== 'string')) {
      throw new Error(`Dữ liệu "${name}" bị thiếu hoặc sai.`);
    }
  }
  return data;
}

export function createLocalAdapter(storage, seed) {
  const write = (db) => {
    try {
      storage.setItem(DB_KEY, JSON.stringify(db));
    } catch {
      throw new Error('Bộ nhớ trình duyệt đã đầy. Hãy xóa bớt tệp trong Kho học liệu.');
    }
  };
  const read = () => {
    const text = storage.getItem(DB_KEY);
    if (text) {
      try {
        return validateDb(JSON.parse(text));
      } catch {
        storage.setItem(DB_KEY + ':corrupt', text); // giữ lại bản hỏng để cứu dữ liệu
      }
    }
    const db = seed();
    write(db);
    return db;
  };

  return {
    async list(name) { return read()[name]; },
    async get(name, id) { return read()[name].find((r) => r.id === id) ?? null; },
    async create(name, data) {
      const db = read();
      const row = { ...data, id: data.id ?? newId() };
      db[name].push(row);
      write(db);
      return row;
    },
    async update(name, id, patch) {
      const db = read();
      const i = db[name].findIndex((r) => r.id === id);
      if (i < 0) throw new Error('Không tìm thấy bản ghi.');
      db[name][i] = { ...db[name][i], ...patch, id };
      write(db);
      return db[name][i];
    },
    async remove(name, id) {
      const db = read();
      db[name] = db[name].filter((r) => r.id !== id);
      write(db);
    },
    async exportAll() { return read(); },
    async importAll(data) { write(validateDb(data)); },
    async reset() { write(seed()); },
  };
}

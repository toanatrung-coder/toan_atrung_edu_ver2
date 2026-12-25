// Gọi API Supabase bằng fetch, không cần thư viện ngoài.
export function createClient({ url, key, storage, fetchFn = (...a) => fetch(...a) }) {
  const base = url.replace(/\/+$/, '');
  const SESSION = 'atrung-edu:session';
  const load = () => { try { return JSON.parse(storage.getItem(SESSION)); } catch { return null; } };
  const save = (s) => {
    if (!s) return storage.removeItem(SESSION);
    storage.setItem(SESSION, JSON.stringify({
      access_token: s.access_token, refresh_token: s.refresh_token,
      expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + s.expires_in,
    }));
  };

  async function send(path, { method = 'GET', body, headers = {}, token, raw = false } = {}) {
    const isBlob = typeof Blob !== 'undefined' && body instanceof Blob;
    let response;
    try {
      response = await fetchFn(base + path, {
        method,
        headers: {
          apikey: key,
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(body !== undefined ? { 'Content-Type': isBlob ? body.type : 'application/json' } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : isBlob ? body : JSON.stringify(body),
      });
    } catch {
      throw new Error('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.');
    }
    if (!response.ok) {
      const info = await response.json().catch(() => ({}));
      const friendly = { 23505: 'Dữ liệu bị trùng (mã học sinh hoặc mã lớp đã có).', 23503: 'Không thực hiện được vì còn dữ liệu liên quan.' }[info.code];
      const error = new Error(friendly || info.msg || info.message || info.error_description || info.error || `Lỗi máy chủ (${response.status}).`);
      error.status = response.status;
      error.code = info.code ?? info.error_code;
      throw error;
    }
    if (raw) return response.blob();
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  let refreshing = null;
  async function token() {
    const s = load();
    if (!s) throw new Error('Bạn chưa đăng nhập.');
    if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
    refreshing ??= send('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })
      .then((next) => { save(next); return next.access_token; })
      .catch((error) => {
        if (error.status === 400 || error.status === 401) { save(null); throw new Error('Phiên đăng nhập đã hết. Hãy tải lại trang.'); }
        throw error;
      })
      .finally(() => { refreshing = null; });
    return refreshing;
  }
  const authed = async (path, options = {}) => send(path, { ...options, token: await token() });
  const objectPath = (p) => p.split('/').map(encodeURIComponent).join('/');

  return {
    hasSession: () => Boolean(load()),
    async signInTeacher(email, password) {
      save(await send('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } }));
    },
    async signInAnonymously() {
      save(await send('/auth/v1/signup', { method: 'POST', body: { data: {} } }));
    },
    async signOut() {
      try { await authed('/auth/v1/logout?scope=local', { method: 'POST' }); } catch { /* vẫn xóa phiên trên máy */ }
      save(null);
    },
    rest: (path, options) => authed('/rest/v1/' + path, options),
    rpc: (fn, args = {}) => authed('/rest/v1/rpc/' + fn, { method: 'POST', body: args }),
    upload: (path, blob, bucket = 'work') => authed(`/storage/v1/object/${bucket}/` + objectPath(path), { method: 'POST', body: blob }),
    downloadPhoto: (path, bucket = 'work') => authed(`/storage/v1/object/authenticated/${bucket}/` + objectPath(path), { raw: true }),
  };
}

// Service worker: nhận thông báo đẩy khi web đang đóng.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'QUANG TRUNG EDUCATION', {
    body: d.body || '', tag: d.tag || undefined, icon: 'assets/img/logo.png', badge: 'assets/img/logo.png', data: { url: d.url || self.registration.scope },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || self.registration.scope, self.registration.scope).href;
  // Chỉ mở địa chỉ thuộc chính ứng dụng này.
  const target = url.startsWith(self.registration.scope) ? url : self.registration.scope;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.navigate?.(target); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});

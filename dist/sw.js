// PawHealth Service Worker for PWA & Background Due-Alert Checks
const ALERT_CACHE = 'pawhealth-alerts-v1';
const ALERT_URL = '/__pawhealth_alerts.json';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SYNC_ALERTS') {
    event.waitUntil(
      caches.open(ALERT_CACHE).then((cache) =>
        cache.put(ALERT_URL, new Response(JSON.stringify(event.data.payload || {}), {
          headers: { 'Content-Type': 'application/json' }
        }))
      )
    );
  }
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'pawhealth-due-check') {
    event.waitUntil(checkCachedAlertsAndNotify());
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) {
        return clients[0].focus();
      }
      return self.clients.openWindow('./#modal=calendar');
    })
  );
});

async function checkCachedAlertsAndNotify() {
  const cache = await caches.open(ALERT_CACHE);
  const res = await cache.match(ALERT_URL);
  if (!res) return;
  const payload = await res.json();
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) return;

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const dueNow = items.filter((item) => item.date && item.date <= todayStr);
  if (dueNow.length === 0) return;

  await self.registration.showNotification(`PawHealth Alert: ${payload.petName || 'Your pet'}`, {
    body: dueNow.slice(0, 3).map((a) => `${a.icon || ''} ${a.title} (${a.date})`).join(' · '),
    tag: `pawhealth-bg-${payload.petId || 'pet'}`
  });
}

/**
 * LeadForge — Service Worker (notificações push do sistema operacional).
 *
 * Permite exibir notificações do SO (computador e celular) mesmo quando a
 * aba do app está em segundo plano, usando a Notifications API.
 * O sino faz polling; quando chega uma venda nova, o cliente pede ao SW
 * para exibir a notificação nativa do SO.
 */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Notificação disparada pelo cliente (sino detectou uma venda nova).
self.addEventListener("message", (event) => {
  if (event.data?.type !== "SHOW_NOTIFICATION") return;
  const { title, body, tag, url } = event.data;
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: tag ?? `leadforge-${Date.now()}`,
      icon: "/icons/icon.png",
      badge: "/icons/icon.png",
      data: { url: url ?? "/notifications" },
      requireInteraction: true,
      vibrate: [200, 100, 200],
    })
  );
});

// Clique na notificação: foca a aba do app e abre a página de notificações.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url ?? "/notifications";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const existing = clients.find((c) => c.url.includes(self.location.origin));
        if (existing) {
          existing.focus();
          existing.navigate(targetUrl);
        } else {
          self.clients.openWindow(targetUrl);
        }
      })
  );
});

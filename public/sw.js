// marcapaxinas service worker: only push notifications (M5). No caching:
// every page comes from the server, already filtered.
//
// A push carries { title, body, tag, url } and never anything anyone
// wrote. The same tag replaces the previous notification (book news).

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "marcapaxinas", {
      body: data.body || "",
      tag: data.tag,
      renotify: Boolean(data.tag),
      icon: "/icons/icon-192.png",
      // White on transparent: Android draws only its shape in the status bar.
      badge: "/icons/badge-96.png",
      data: { url: data.url || "/" },
    }),
  );
});

// Tapping it opens its page, in an open window of the app if there is one.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Only this app's pages: a URL elsewhere (never sent by the server, but
  // the payload is just data) opens the home page instead.
  let url = self.location.origin + "/";
  try {
    const target = new URL(event.notification.data?.url || "/", self.location.origin);
    if (target.origin === self.location.origin) url = target.href;
  } catch {}
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && "focus" in client) {
          await client.focus();
          if ("navigate" in client) return client.navigate(url);
          return;
        }
      }
      return self.clients.openWindow(url);
    })(),
  );
});

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

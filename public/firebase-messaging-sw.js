/* eslint-disable no-undef */
/**
 * Firebase Cloud Messaging Background Service Worker.
 * Displays push notifications when the app tab is in the background or closed.
 *
 * Notice: To keep credentials out of version control, inject your public
 * Firebase config via your hosting build step (or serve dynamically from
 * /api/firebase-sw-config) before registering in production.
 */
importScripts("https://www.gstatic.com/firebasejs/11.0.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.0.2/firebase-messaging-compat.js");

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { notification: { title: "Subarray reminder", body: event.data.text() } };
  }

  const title = payload.notification?.title || payload.data?.title || "Subarray reminder";
  const body = payload.notification?.body || payload.data?.body || "";
  const targetUrl = payload.data?.url || "/upcoming";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icons/icon-192.svg",
      badge: "/icons/icon-192.svg",
      data: { url: targetUrl },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

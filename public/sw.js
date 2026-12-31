// TradeRight service worker: shows Web Push notifications and opens their link.
self.addEventListener("push", (event) => {
  const { title = "TradeRight", href = "/exchange" } = event.data ? event.data.json() : {};
  event.waitUntil(self.registration.showNotification(title, { data: { href }, icon: "/apple-icon" }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // resolved against our origin, so a payload can never open another site
  const url = new URL(event.notification.data?.href || "/exchange", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tab = tabs.find((c) => new URL(c.url).origin === url.origin);
    if (tab) return tab.focus().then((c) => c.navigate(url.href));
    return self.clients.openWindow(url.href);
  })());
});

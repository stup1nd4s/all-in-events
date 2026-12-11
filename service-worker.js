self.addEventListener('push', event => {
    let payload = {};
    try {
        payload = event.data ? event.data.json() : {};
    } catch (error) {
        payload = { body: event.data ? event.data.text() : '' };
    }

    const title = payload.title || 'All-In Events';
    const options = {
        body: payload.body || 'There is an update for an event you follow.',
        icon: new URL('assets/all-in-events-logo.png', self.registration.scope).href,
        data: { url: payload.url || '.' }
    };
    event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
    event.notification.close();
    const target = new URL(event.notification.data.url || '.', self.registration.scope).href;
    event.waitUntil(self.clients.openWindow(target));
});

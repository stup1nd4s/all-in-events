function base64UrlToBytes(value) {
    const padding = '='.repeat((4 - value.length % 4) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = window.atob(base64);
    return Uint8Array.from(raw, character => character.charCodeAt(0));
}

async function toggleEventPushNotifications(button, status) {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        status.textContent = 'This browser does not support push notifications.';
        return;
    }

    button.disabled = true;
    try {
        const permission = Notification.permission === 'default'
            ? await Notification.requestPermission()
            : Notification.permission;
        if (permission !== 'granted') {
            status.textContent = 'Allow notifications in your browser settings to receive event alerts.';
            return;
        }

        const registration = await navigator.serviceWorker.register('service-worker.js');
        const existingSubscription = await registration.pushManager.getSubscription();
        if (existingSubscription) {
            await removePushSubscription(existingSubscription.endpoint);
            await existingSubscription.unsubscribe();
            button.textContent = 'Enable push alerts';
            status.textContent = 'Push alerts are disabled on this browser.';
            return;
        }

        const config = await getPushConfiguration();
        if (!config.enabled || !config.publicKey) {
            throw new Error('Push notifications are not configured on the server yet.');
        }
        const subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: base64UrlToBytes(config.publicKey)
        });
        try {
            await savePushSubscription(subscription.toJSON());
        } catch (error) {
            try {
                await subscription.unsubscribe();
            } catch (cleanupError) {
                console.error('Could not undo the incomplete browser push subscription:', cleanupError);
            }
            throw error;
        }
        button.textContent = 'Disable push alerts';
        status.textContent = 'Push alerts are enabled for events you follow.';
    } catch (error) {
        status.textContent = error.message;
    } finally {
        button.disabled = false;
    }
}

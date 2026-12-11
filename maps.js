(function() {
    let googleMapsLoadPromise = null;

    window.loadGoogleMapsApi = function() {
        if (window.google && window.google.maps) return Promise.resolve();
        if (googleMapsLoadPromise) return googleMapsLoadPromise;

        const key = (window.ALL_IN_EVENTS_GOOGLE_MAPS_KEY || '').trim();
        if (!key) return Promise.reject(new Error('Google Maps browser key is not configured.'));

        googleMapsLoadPromise = new Promise((resolve, reject) => {
            let settled = false;
            const callbackName = '__allInEventsGoogleMapsLoaded';
            const script = document.createElement('script');
            const timeout = window.setTimeout(() => {
                if (settled) return;
                settled = true;
                reject(new Error('Google Maps did not finish loading.'));
            }, 15000);

            window[callbackName] = () => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timeout);
                resolve();
            };

            script.async = true;
            script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&callback=${callbackName}&loading=async&v=weekly`;
            script.onerror = () => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timeout);
                reject(new Error('Google Maps could not be downloaded.'));
            };
            document.head.appendChild(script);
        });

        return googleMapsLoadPromise;
    };
})();

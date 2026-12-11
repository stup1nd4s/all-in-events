// Main JavaScript for All-In Events
// Loads events from the GraphQL backend and drives search/filter

// Store all events fetched from the API so filters work on the full set
let allEvents = [];
let visibleEvents = [];
let eventMap;
let eventMarkersLayer;
let userLocationLayer;
let mapProvider = null;
let googleEventMarkers = [];
let googleUserLocationMarker = null;
let googleUserLocationCircle = null;
let userLocation = null;
let activeCategory = 'all';
let activeSearchTerm = '';
let activeDateFilter = 'any';
let activeCities = new Set();
let eventLoadError = '';
let locationMessage = '';

// SVG icon snippets reused across cards
const icons = {
    pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>'
};

document.addEventListener('DOMContentLoaded', function() {
    const categoryBtns = document.querySelectorAll('.category-btn');
    const dateBtns = document.querySelectorAll('.date-chip');
    const viewBtns = document.querySelectorAll('.view-btn');
    const searchInput = document.getElementById('searchInput');
    const searchForm = document.getElementById('homeSearchForm');
    const cityFilters = document.getElementById('cityFilters');
    const clearFiltersBtn = document.getElementById('clearFiltersBtn');
    const openMapBtn = document.getElementById('openMapBtn');
    const locationBtn = document.getElementById('locationBtn');
    const mapLocationBtn = document.getElementById('mapLocateBtn');
    const fitEventsBtn = document.getElementById('fitEventsBtn');
    const closeStoryDrawer = document.getElementById('closeEventStoryDrawer');

    // Load events from the API first
    loadEvents();

    // Category filtering
    if (categoryBtns.length > 0) {
        categoryBtns.forEach(btn => {
            btn.addEventListener('click', function() {
                categoryBtns.forEach(b => b.classList.remove('active'));
                this.classList.add('active');
                categoryBtns.forEach(b => b.setAttribute('aria-pressed', b === this ? 'true' : 'false'));
                filterEvents(this.dataset.category);
            });
        });
    }

    dateBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            dateBtns.forEach(dateBtn => {
                const isActive = dateBtn === this;
                dateBtn.classList.toggle('active', isActive);
                dateBtn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
            });
            activeDateFilter = this.dataset.dateFilter;
            applyEventFilters();
        });
    });

    if (cityFilters) {
        cityFilters.addEventListener('change', event => {
            const input = event.target;
            if (!input.matches('input[type="checkbox"]')) return;
            if (input.checked) activeCities.add(input.value);
            else activeCities.delete(input.value);
            applyEventFilters();
        });
    }

    if (clearFiltersBtn) clearFiltersBtn.addEventListener('click', clearEventFilters);

    // View toggle
    if (viewBtns.length > 0) {
        viewBtns.forEach(btn => {
            btn.addEventListener('click', function() {
                viewBtns.forEach(viewBtn => {
                    const isActive = viewBtn === this;
                    viewBtn.classList.toggle('active', isActive);
                    viewBtn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
                });
                switchEventView(this.dataset.view);
            });
        });
    }

    if (openMapBtn) {
        openMapBtn.addEventListener('click', () => {
            const mapButton = document.querySelector('.view-btn[data-view="map"]');
            if (!mapButton) return;
            mapButton.click();
            document.getElementById('eventsMapSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }

    // Search functionality
    if (searchInput) {
        searchInput.addEventListener('input', function(e) {
            filterEventsBySearch(e.target.value.toLowerCase());
        });
    }
    if (searchForm) {
        searchForm.addEventListener('submit', event => event.preventDefault());
    }

    if (locationBtn) locationBtn.addEventListener('click', requestUserLocation);
    if (mapLocationBtn) mapLocationBtn.addEventListener('click', requestUserLocation);
    if (fitEventsBtn) fitEventsBtn.addEventListener('click', fitMapToEvents);
    if (closeStoryDrawer) {
        closeStoryDrawer.addEventListener('click', () => {
            document.getElementById('eventStoryDrawer').classList.add('hidden');
        });
    }

    // Sign In button is handled by auth.js (login/signup modal)
});

async function loadEvents() {
    const grid = document.getElementById('eventsGrid');
    const loading = document.getElementById('eventsLoading');
    try {
        allEvents = await fetchAllEvents();
        renderCityFilters(allEvents);
        renderEvents(allEvents);
    } catch (err) {
        eventLoadError = err.message;
        if (loading) loading.remove();
        renderCityFilters([]);
        updateResultsCount('Events unavailable');
        grid.innerHTML = `<div class="events-loading">Could not load events.<br><small>${escapeHtml(err.message)}</small></div>`;
        updateMapStatus();
        console.error('Failed to load events:', err);
    }
}

function renderEvents(events) {
    const grid = document.getElementById('eventsGrid');
    visibleEvents = events || [];
    grid.innerHTML = '';
    updateResultsCount(visibleEvents.length);
    updateFilterControls();
    if (eventMap) updateEventMarkers();

    if (visibleEvents.length === 0) {
        grid.innerHTML = `
            <div class="events-empty-state">
                <h3>No matching events</h3>
                <p>Try changing your search or clearing one of the filters.</p>
                <button type="button" class="events-empty-reset">Show all events</button>
            </div>
        `;
        grid.querySelector('.events-empty-reset').addEventListener('click', clearEventFilters);
        return;
    }

    grid.appendChild(createEventCard(visibleEvents[0], true));
    if (visibleEvents.length > 1) {
        const cardGrid = document.createElement('div');
        cardGrid.className = 'discover-event-grid';
        visibleEvents.slice(1).forEach(event => cardGrid.appendChild(createEventCard(event, false)));
        grid.appendChild(cardGrid);
    }
}

function createEventCard(event, featured) {
    const card = document.createElement('a');
    const location = event.location || {};
    const category = event.category || 'Event';
    const title = event.title || 'Untitled event';
    const organizer = event.organizer ? event.organizer.fullName : 'Unknown organizer';
    const locationText = [location.address, location.city].filter(Boolean).join(', ') || 'Location to be announced';
    const timeText = [event.startTime, event.endTime].filter(Boolean).join(' - ');
    const dateTimeText = [formatEventDate(event.date), timeText].filter(Boolean).join(' · ');
    const image = event.image || 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=900&h=560&fit=crop';
    const price = event.price || 'Free';
    const availableSpots = Number.isFinite(Number(event.spotsAvailable))
        ? `${Number(event.spotsAvailable)} spots available`
        : '';

    card.className = featured ? 'event-card event-card-featured' : 'event-card';
    card.dataset.category = category;
    card.href = `event-details.html?id=${encodeURIComponent(event.id)}`;
    card.innerHTML = `
        <div class="event-card-image">
            <img src="${escapeHtml(image)}" alt="${escapeHtml(title)}" loading="lazy">
            <span class="event-category">${escapeHtml(category)}</span>
        </div>
        <div class="event-card-body">
            <div class="event-card-meta">
                <span>${escapeHtml(dateTimeText)}</span>
                <span class="event-price">${escapeHtml(price)}</span>
            </div>
            <h3>${escapeHtml(title)}</h3>
            ${featured && event.description
                ? `<p class="event-card-description">${escapeHtml(event.description)}</p>`
                : ''}
            <p class="event-card-location">${icons.pin}${escapeHtml(locationText)}</p>
            <div class="event-card-footer">
                <span>${escapeHtml(availableSpots)}</span>
                <span>by ${escapeHtml(organizer)}</span>
            </div>
        </div>
    `;
    return card;
}

function filterEvents(category) {
    activeCategory = category;
    applyEventFilters();
}

function filterEventsBySearch(searchTerm) {
    activeSearchTerm = searchTerm;
    applyEventFilters();
}

function applyEventFilters() {
    const filtered = allEvents.filter(event => {
        if (activeCategory !== 'all' && String(event.category || '').toLowerCase() !== activeCategory) return false;
        if (!matchesDateFilter(event.date)) return false;
        if (activeCities.size > 0) {
            const city = event.location && event.location.city ? event.location.city.trim() : '';
            if (!activeCities.has(city)) return false;
        }
        if (!activeSearchTerm) return true;

        const location = event.location || {};
        const searchText = [
            event.title,
            event.description,
            event.category,
            location.address,
            location.city,
            event.organizer ? event.organizer.fullName : ''
        ].join(' ').toLowerCase();
        return searchText.includes(activeSearchTerm);
    });
    renderEvents(filtered);
}

function matchesDateFilter(value) {
    if (activeDateFilter === 'any') return true;
    const eventDate = new Date(value);
    if (Number.isNaN(eventDate.getTime())) return false;

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const eventDay = new Date(eventDate.getFullYear(), eventDate.getMonth(), eventDate.getDate());

    if (activeDateFilter === 'today') return eventDay.getTime() === today.getTime();
    if (activeDateFilter === 'week') {
        const nextWeek = new Date(today);
        nextWeek.setDate(nextWeek.getDate() + 7);
        return eventDay >= today && eventDay < nextWeek;
    }
    if (activeDateFilter === 'weekend') {
        const daysUntilSaturday = now.getDay() === 0 ? -1 : 6 - now.getDay();
        const saturday = new Date(today);
        saturday.setDate(saturday.getDate() + daysUntilSaturday);
        const monday = new Date(saturday);
        monday.setDate(monday.getDate() + 2);
        return eventDay >= saturday && eventDay < monday;
    }
    return true;
}

function renderCityFilters(events) {
    const container = document.getElementById('cityFilters');
    if (!container) return;

    const cityCounts = new Map();
    events.forEach(event => {
        const city = event.location && event.location.city ? event.location.city.trim() : '';
        if (city) cityCounts.set(city, (cityCounts.get(city) || 0) + 1);
    });

    if (cityCounts.size === 0) {
        container.innerHTML = '<p class="filters-empty">No city information is available yet.</p>';
        return;
    }

    container.innerHTML = Array.from(cityCounts.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([city, count]) => `
            <label class="city-filter-option">
                <input type="checkbox" value="${escapeHtml(city)}" ${activeCities.has(city) ? 'checked' : ''}>
                <span>${escapeHtml(city)}</span>
                <span class="city-filter-count">${count}</span>
            </label>
        `).join('');
}

function updateFilterControls() {
    const clearButton = document.getElementById('clearFiltersBtn');
    const cityFilters = document.getElementById('cityFilters');
    if (cityFilters) {
        cityFilters.querySelectorAll('input[type="checkbox"]').forEach(input => {
            input.checked = activeCities.has(input.value);
        });
    }
    if (clearButton) {
        const hasActiveFilters = activeCategory !== 'all'
            || activeSearchTerm.length > 0
            || activeDateFilter !== 'any'
            || activeCities.size > 0;
        clearButton.classList.toggle('hidden', !hasActiveFilters);
    }
}

function clearEventFilters() {
    activeCategory = 'all';
    activeSearchTerm = '';
    activeDateFilter = 'any';
    activeCities.clear();

    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.value = '';
    document.querySelectorAll('.category-btn').forEach(button => {
        const isActive = button.dataset.category === 'all';
        button.classList.toggle('active', isActive);
        button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
    document.querySelectorAll('.date-chip').forEach(button => {
        const isActive = button.dataset.dateFilter === 'any';
        button.classList.toggle('active', isActive);
        button.setAttribute('aria-pressed', isActive ? 'true' : 'false');
    });
    applyEventFilters();
}

function switchEventView(view) {
    const eventsGrid = document.getElementById('eventsGrid');
    const mapSection = document.getElementById('eventsMapSection');
    if (view === 'map') {
        eventsGrid.classList.add('hidden');
        mapSection.classList.remove('hidden');
        initializeEventMap();
        if (eventMap && mapProvider === 'leaflet') {
            requestAnimationFrame(() => eventMap.invalidateSize());
        } else if (eventMap && mapProvider === 'google') {
            requestAnimationFrame(() => google.maps.event.trigger(eventMap, 'resize'));
        }
        return;
    }

    mapSection.classList.add('hidden');
    eventsGrid.classList.remove('hidden');
}

function initializeEventMap() {
    if (eventMap) return;
    const googleMapsKey = (window.ALL_IN_EVENTS_GOOGLE_MAPS_KEY || '').trim();
    if (googleMapsKey && typeof loadGoogleMapsApi === 'function') {
        loadGoogleMapsApi().then(initializeGoogleEventMap).catch(error => {
            console.error('Google Maps could not be loaded:', error);
            locationMessage = 'Google Maps is unavailable; showing the OpenStreetMap fallback.';
            initializeLeafletEventMap();
        });
        return;
    }

    locationMessage = 'Add a restricted Google Maps browser key in api-config.js; showing OpenStreetMap for now.';
    initializeLeafletEventMap();
}

function initializeGoogleEventMap() {
    if (eventMap || !window.google || !window.google.maps) return;
    mapProvider = 'google';
    eventMap = new google.maps.Map(document.getElementById('eventsMap'), {
        center: { lat: 12.8797, lng: 121.774 },
        zoom: 5,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: true
    });
    updateEventMarkers();
    updateUserLocationMarker();
    fitMapToEvents();
    requestAnimationFrame(() => google.maps.event.trigger(eventMap, 'resize'));
}

function initializeLeafletEventMap() {
    if (eventMap) return;
    if (!window.L) {
        locationMessage = 'The map library did not load. Check your connection and try again.';
        updateMapStatus();
        return;
    }

    mapProvider = 'leaflet';
    eventMap = L.map('eventsMap').setView([12.8797, 121.774], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 19
    }).addTo(eventMap);
    eventMarkersLayer = L.layerGroup().addTo(eventMap);
    userLocationLayer = L.layerGroup().addTo(eventMap);
    updateEventMarkers();
    updateUserLocationMarker();
    fitMapToEvents();
}

function hasValidCoordinates(coordinates) {
    return coordinates
        && Number.isFinite(coordinates.lat)
        && Number.isFinite(coordinates.lng)
        && Math.abs(coordinates.lat) <= 90
        && Math.abs(coordinates.lng) <= 180;
}

function updateEventMarkers() {
    if (mapProvider === 'google' && eventMap) {
        googleEventMarkers.forEach(marker => marker.setMap(null));
        googleEventMarkers = [];
        const groups = new Map();
        let mappedCount = 0;

        visibleEvents.forEach(event => {
            const coordinates = event.location && event.location.coordinates;
            if (!hasValidCoordinates(coordinates)) return;
            mappedCount += 1;
            const key = `${coordinates.lat.toFixed(5)},${coordinates.lng.toFixed(5)}`;
            if (!groups.has(key)) {
                groups.set(key, { point: { lat: coordinates.lat, lng: coordinates.lng }, events: [] });
            }
            groups.get(key).events.push(event);
        });

        groups.forEach(group => {
            const marker = new google.maps.Marker({
                map: eventMap,
                position: group.point,
                title: group.events.length === 1
                    ? group.events[0].title
                    : `${group.events.length} events at this location`
            });
            marker.addListener('click', () => showMapEventStories(group.events));
            googleEventMarkers.push(marker);
        });

        updateMapStatus(mappedCount);
        return;
    }
    if (!eventMarkersLayer) return;

    eventMarkersLayer.clearLayers();
    const groups = new Map();
    let mappedCount = 0;

    visibleEvents.forEach(event => {
        const coordinates = event.location && event.location.coordinates;
        if (!hasValidCoordinates(coordinates)) return;

        mappedCount += 1;
        const key = `${coordinates.lat.toFixed(5)},${coordinates.lng.toFixed(5)}`;
        if (!groups.has(key)) {
            groups.set(key, { point: [coordinates.lat, coordinates.lng], events: [] });
        }
        groups.get(key).events.push(event);
    });

    groups.forEach(group => {
        const marker = L.marker(group.point)
            .bindPopup(createEventPopup(group.events))
            .addTo(eventMarkersLayer);
        marker.on('click', () => showMapEventStories(group.events));
    });

    updateMapStatus(mappedCount);
}

function createEventPopup(events) {
    const popup = document.createElement('div');
    popup.className = 'event-map-popup';

    const location = events[0].location;
    const address = document.createElement('strong');
    address.textContent = [location.address, location.city].filter(Boolean).join(', ');
    popup.appendChild(address);

    events.forEach(event => {
        const item = document.createElement('div');
        item.className = 'event-map-popup-item';

        const link = document.createElement('a');
        link.href = `event-details.html?id=${encodeURIComponent(event.id)}`;
        link.textContent = event.title;
        item.appendChild(link);

        const detail = document.createElement('span');
        const eventDate = new Date(event.date);
        const dateText = Number.isNaN(eventDate.getTime())
            ? ''
            : eventDate.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
        detail.textContent = [event.category, dateText, event.startTime].filter(Boolean).join(' · ');
        item.appendChild(detail);
        popup.appendChild(item);
    });

    return popup;
}

function showMapEventStories(events) {
    const drawer = document.getElementById('eventStoryDrawer');
    const content = document.getElementById('eventStoryContent');
    if (!drawer || !content || typeof renderEventStoryPanel !== 'function') return;

    drawer.classList.remove('hidden');
    content.replaceChildren();
    let panelMount = content;
    if (events.length > 1) {
        const label = document.createElement('label');
        label.className = 'event-story-event-picker';
        label.textContent = 'Events at this address';
        const selector = document.createElement('select');
        events.forEach((event, index) => {
            const option = document.createElement('option');
            option.value = String(index);
            option.textContent = event.title;
            selector.appendChild(option);
        });
        label.appendChild(selector);
        content.appendChild(label);
        panelMount = document.createElement('div');
        content.appendChild(panelMount);
        selector.addEventListener('change', () => {
            renderEventStoryPanel(events[Number(selector.value)], panelMount, { compact: true });
        });
    }
    renderEventStoryPanel(events[0], panelMount, { compact: true });
}

function requestUserLocation() {
    locationMessage = '';
    if (!navigator.geolocation) {
        locationMessage = 'Your browser does not support location access.';
        setLocationStatus(locationMessage);
        updateMapStatus();
        return;
    }

    setLocationButtonsDisabled(true);
    locationMessage = 'Requesting your location...';
    setLocationStatus(locationMessage);
    updateMapStatus();
    navigator.geolocation.getCurrentPosition(position => {
        userLocation = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy
        };
        locationMessage = 'Your location is shown on the map.';
        setLocationStatus('Your location is ready to view on the map.');
        setLocationButtonsDisabled(false);
        updateMapStatus();

        if (eventMap) {
            updateUserLocationMarker();
            if (mapProvider === 'google') {
                eventMap.setCenter({ lat: userLocation.lat, lng: userLocation.lng });
                eventMap.setZoom(Math.max(eventMap.getZoom(), 14));
            } else {
                eventMap.setView([userLocation.lat, userLocation.lng], Math.max(eventMap.getZoom(), 14));
            }
        }
    }, error => {
        const messages = {
            1: 'Location permission was denied. Allow location access in your browser settings to show your position.',
            2: 'Your location is currently unavailable. Check your device location settings and try again.',
            3: 'The location request timed out. Please try again.'
        };
        locationMessage = messages[error.code] || 'Could not get your location. Please try again.';
        setLocationStatus(locationMessage);
        setLocationButtonsDisabled(false);
        updateMapStatus();
    }, {
        enableHighAccuracy: true,
        maximumAge: 60000,
        timeout: 15000
    });
}

function setLocationStatus(message) {
    const status = document.getElementById('locationStatus');
    if (status) status.textContent = message;
}

function setLocationButtonsDisabled(disabled) {
    ['locationBtn', 'mapLocateBtn'].forEach(id => {
        const button = document.getElementById(id);
        if (button) button.disabled = disabled;
    });
}

function updateUserLocationMarker() {
    if (!eventMap || !userLocation) return;

    if (mapProvider === 'google') {
        if (googleUserLocationMarker) googleUserLocationMarker.setMap(null);
        if (googleUserLocationCircle) googleUserLocationCircle.setMap(null);
        googleUserLocationMarker = new google.maps.Marker({
            map: eventMap,
            position: { lat: userLocation.lat, lng: userLocation.lng },
            title: 'Your location',
            icon: {
                path: google.maps.SymbolPath.CIRCLE,
                scale: 8,
                fillColor: '#2563eb',
                fillOpacity: 1,
                strokeColor: '#ffffff',
                strokeWeight: 3
            }
        });
        if (Number.isFinite(userLocation.accuracy) && userLocation.accuracy > 0) {
            googleUserLocationCircle = new google.maps.Circle({
                map: eventMap,
                center: { lat: userLocation.lat, lng: userLocation.lng },
                radius: userLocation.accuracy,
                strokeColor: '#2563eb',
                strokeOpacity: 0.8,
                strokeWeight: 1,
                fillColor: '#3b82f6',
                fillOpacity: 0.12
            });
        }
        return;
    }
    if (!userLocationLayer) return;

    userLocationLayer.clearLayers();
    if (Number.isFinite(userLocation.accuracy) && userLocation.accuracy > 0) {
        L.circle([userLocation.lat, userLocation.lng], {
            radius: userLocation.accuracy,
            color: '#2563eb',
            fillColor: '#3b82f6',
            fillOpacity: 0.12,
            weight: 1
        }).addTo(userLocationLayer);
    }
    L.circleMarker([userLocation.lat, userLocation.lng], {
        radius: 8,
        color: '#ffffff',
        weight: 3,
        fillColor: '#2563eb',
        fillOpacity: 1
    })
        .bindPopup('Your location (approximate)')
        .addTo(userLocationLayer);
}

function fitMapToEvents() {
    if (!eventMap) return;

    if (mapProvider === 'google') {
        const bounds = new google.maps.LatLngBounds();
        let pointCount = 0;
        visibleEvents.forEach(event => {
            const coordinates = event.location && event.location.coordinates;
            if (!hasValidCoordinates(coordinates)) return;
            bounds.extend({ lat: coordinates.lat, lng: coordinates.lng });
            pointCount += 1;
        });
        if (userLocation) {
            bounds.extend({ lat: userLocation.lat, lng: userLocation.lng });
            pointCount += 1;
        }
        if (pointCount === 0) {
            eventMap.setCenter({ lat: 12.8797, lng: 121.774 });
            eventMap.setZoom(5);
        } else if (pointCount === 1) {
            eventMap.setCenter(bounds.getCenter());
            eventMap.setZoom(14);
        } else {
            eventMap.fitBounds(bounds, 48);
            google.maps.event.addListenerOnce(eventMap, 'bounds_changed', () => {
                if (eventMap.getZoom() > 14) eventMap.setZoom(14);
            });
        }
        return;
    }

    const points = visibleEvents
        .map(event => event.location && event.location.coordinates)
        .filter(hasValidCoordinates)
        .map(coordinates => [coordinates.lat, coordinates.lng]);
    if (userLocation) points.push([userLocation.lat, userLocation.lng]);

    if (points.length === 0) {
        eventMap.setView([12.8797, 121.774], 5);
    } else if (points.length === 1) {
        eventMap.setView(points[0], 14);
    } else {
        eventMap.fitBounds(L.latLngBounds(points).pad(0.12), { maxZoom: 14 });
    }
}

function updateMapStatus(mappedCount) {
    const status = document.getElementById('eventsMapStatus');
    if (!status) return;
    if (eventLoadError) {
        status.textContent = `Events unavailable: ${eventLoadError}`;
        return;
    }

    const mapped = Number.isInteger(mappedCount)
        ? mappedCount
        : visibleEvents.filter(event => {
            const coordinates = event.location && event.location.coordinates;
            return hasValidCoordinates(coordinates);
        }).length;
    const withoutCoordinates = visibleEvents.length - mapped;
    const summary = `${mapped} of ${visibleEvents.length} event${visibleEvents.length === 1 ? '' : 's'} shown on the map.`;
    const missingPins = withoutCoordinates > 0
        ? ` ${withoutCoordinates} event${withoutCoordinates === 1 ? ' has' : 's have'} no saved map pin.`
        : '';
    status.textContent = `${summary}${missingPins} ${locationMessage}`.trim();
}

function updateResultsCount(count) {
    const resultsCount = document.getElementById('resultsCount');
    if (resultsCount) {
        resultsCount.textContent = typeof count === 'number'
            ? `${count} event${count !== 1 ? 's' : ''} found`
            : count;
    }
}

// Main JavaScript for All-In Events
// Loads events from the GraphQL backend and drives search/filter

// Store all events fetched from the API so filters work on the full set
let allEvents = [];
let visibleEvents = [];
let eventMap;
let eventMarkersLayer;
let userLocationLayer;
let userLocation = null;
let activeCategory = 'all';
let activeSearchTerm = '';
let eventLoadError = '';
let locationMessage = '';

// SVG icon snippets reused across cards
const icons = {
    calendar: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    clock: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    users: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>'
};

document.addEventListener('DOMContentLoaded', function() {
    const categoryBtns = document.querySelectorAll('.category-btn');
    const viewBtns = document.querySelectorAll('.view-btn');
    const searchInput = document.getElementById('searchInput');
    const locationBtn = document.getElementById('locationBtn');
    const mapLocationBtn = document.getElementById('mapLocateBtn');
    const fitEventsBtn = document.getElementById('fitEventsBtn');

    // Load events from the API first
    loadEvents();

    // Category filtering
    if (categoryBtns.length > 0) {
        categoryBtns.forEach(btn => {
            btn.addEventListener('click', function() {
                categoryBtns.forEach(b => b.classList.remove('active'));
                this.classList.add('active');
                filterEvents(this.dataset.category);
            });
        });
    }

    // View toggle
    if (viewBtns.length > 0) {
        viewBtns.forEach(btn => {
            btn.addEventListener('click', function() {
                viewBtns.forEach(b => b.classList.remove('active'));
                this.classList.add('active');
                switchEventView(this.dataset.view);
            });
        });
    }

    // Search functionality
    if (searchInput) {
        searchInput.addEventListener('input', function(e) {
            filterEventsBySearch(e.target.value.toLowerCase());
        });
    }

    if (locationBtn) locationBtn.addEventListener('click', requestUserLocation);
    if (mapLocationBtn) mapLocationBtn.addEventListener('click', requestUserLocation);
    if (fitEventsBtn) fitEventsBtn.addEventListener('click', fitMapToEvents);

    // Sign In button is handled by auth.js (login/signup modal)
});

async function loadEvents() {
    const grid = document.getElementById('eventsGrid');
    const loading = document.getElementById('eventsLoading');
    try {
        allEvents = await fetchAllEvents();
        renderEvents(allEvents);
    } catch (err) {
        eventLoadError = err.message;
        if (loading) loading.remove();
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
    if (eventMap) updateEventMarkers();

    if (visibleEvents.length === 0) {
        grid.innerHTML = '<div class="events-loading">No events found.</div>';
        return;
    }

    visibleEvents.forEach(event => {
        const card = document.createElement('a');
        card.className = 'event-card';
        card.dataset.category = event.category;
        card.href = `event-details.html?id=${event.id}`;

        const organizer = event.organizer ? event.organizer.fullName : 'Unknown';
        const locationText = event.location.address + (event.location.city ? ', ' + event.location.city : '');

        card.innerHTML = `
            <div class="event-image">
                <img src="${escapeHtml(event.image)}" alt="${escapeHtml(event.title)}" loading="lazy">
                <div class="event-badges">
                    <span class="event-category">${escapeHtml(event.category)}</span>
                </div>
                <span class="event-price">${escapeHtml(event.price)}</span>
            </div>
            <div class="event-content">
                <h3 class="event-title">${escapeHtml(event.title)}</h3>
                <div class="event-details">
                    <div class="event-detail">
                        ${icons.calendar} ${formatEventDate(event.date)}
                    </div>
                    <div class="event-detail">
                        ${icons.clock} ${escapeHtml(event.startTime)} - ${escapeHtml(event.endTime)}
                    </div>
                    <div class="event-detail">
                        ${icons.pin} ${escapeHtml(locationText)}
                    </div>
                    <div class="event-detail">
                        ${icons.users} ${event.spotsAvailable} spots
                    </div>
                    <p class="event-organizer">by ${escapeHtml(organizer)}</p>
                </div>
            </div>
        `;
        grid.appendChild(card);
    });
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
        if (activeCategory !== 'all' && event.category !== activeCategory) return false;
        if (!activeSearchTerm) return true;

        const searchText = [
            event.title,
            event.description,
            event.category,
            event.location.address,
            event.location.city,
            event.organizer ? event.organizer.fullName : ''
        ].join(' ').toLowerCase();
        return searchText.includes(activeSearchTerm);
    });
    renderEvents(filtered);
}

function switchEventView(view) {
    const eventsGrid = document.getElementById('eventsGrid');
    const mapSection = document.getElementById('eventsMapSection');
    if (view === 'map') {
        eventsGrid.classList.add('hidden');
        mapSection.classList.remove('hidden');
        initializeEventMap();
        if (eventMap) requestAnimationFrame(() => eventMap.invalidateSize());
        return;
    }

    mapSection.classList.add('hidden');
    eventsGrid.classList.remove('hidden');
}

function initializeEventMap() {
    if (eventMap) return;
    if (!window.L) {
        locationMessage = 'The map library did not load. Check your connection and try again.';
        updateMapStatus();
        return;
    }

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
        L.marker(group.point)
            .bindPopup(createEventPopup(group.events))
            .addTo(eventMarkersLayer);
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

function requestUserLocation() {
    locationMessage = '';
    if (!navigator.geolocation) {
        locationMessage = 'Your browser does not support location access.';
        updateMapStatus();
        return;
    }

    setLocationButtonsDisabled(true);
    locationMessage = 'Requesting your location...';
    updateMapStatus();
    navigator.geolocation.getCurrentPosition(position => {
        userLocation = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            accuracy: position.coords.accuracy
        };
        locationMessage = 'Your location is shown on the map.';
        setLocationButtonsDisabled(false);
        updateMapStatus();

        if (eventMap) {
            updateUserLocationMarker();
            eventMap.setView([userLocation.lat, userLocation.lng], Math.max(eventMap.getZoom(), 14));
        }
    }, error => {
        const messages = {
            1: 'Location permission was denied. Allow location access in your browser settings to show your position.',
            2: 'Your location is currently unavailable. Check your device location settings and try again.',
            3: 'The location request timed out. Please try again.'
        };
        locationMessage = messages[error.code] || 'Could not get your location. Please try again.';
        setLocationButtonsDisabled(false);
        updateMapStatus();
    }, {
        enableHighAccuracy: true,
        maximumAge: 60000,
        timeout: 15000
    });
}

function setLocationButtonsDisabled(disabled) {
    ['locationBtn', 'mapLocateBtn'].forEach(id => {
        const button = document.getElementById(id);
        if (button) button.disabled = disabled;
    });
}

function updateUserLocationMarker() {
    if (!userLocationLayer || !userLocation) return;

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

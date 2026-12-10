// Main JavaScript for All-In Events
// Loads events from the GraphQL backend and drives search/filter

// Store all events fetched from the API so filters work on the full set
let allEvents = [];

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
                if (this.dataset.view === 'map') {
                    alert('Map view coming soon!');
                }
            });
        });
    }

    // Search functionality
    if (searchInput) {
        searchInput.addEventListener('input', function(e) {
            filterEventsBySearch(e.target.value.toLowerCase());
        });
    }

    // Location button
    if (locationBtn) {
        locationBtn.addEventListener('click', function() {
            if (navigator.geolocation) {
                this.disabled = true;
                this.innerHTML = `${icons.pin} Getting location...`;
                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        this.disabled = false;
                        this.innerHTML = `${icons.pin} Location Set`;
                        this.style.background = '#000';
                        this.style.color = 'white';
                        console.log('Location:', position.coords.latitude, position.coords.longitude);
                    },
                    (error) => {
                        this.disabled = false;
                        this.innerHTML = `${icons.pin} Use My Location`;
                        alert('Unable to get your location. Please enable location services.');
                    }
                );
            } else {
                alert('Geolocation is not supported by your browser.');
            }
        });
    }

    // Sign In button is handled by auth.js (login/signup modal)
});

async function loadEvents() {
    const grid = document.getElementById('eventsGrid');
    const loading = document.getElementById('eventsLoading');
    try {
        allEvents = await fetchEvents();
        renderEvents(allEvents);
    } catch (err) {
        if (loading) loading.remove();
        updateResultsCount('Events unavailable');
        grid.innerHTML = `<div class="events-loading">Could not load events.<br><small>${escapeHtml(err.message)}</small></div>`;
        console.error('Failed to load events:', err);
    }
}

function renderEvents(events) {
    const grid = document.getElementById('eventsGrid');
    grid.innerHTML = '';

    if (!events || events.length === 0) {
        grid.innerHTML = '<div class="events-loading">No events found.</div>';
        updateResultsCount(0);
        return;
    }

    events.forEach(event => {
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

    updateResultsCount(events.length);
}

function filterEvents(category) {
    let visibleCount = 0;
    allEvents.forEach(event => {
        const show = category === 'all' || event.category === category;
        // render only matching cards by toggling
    });

    // Re-render with filtered set for simplicity
    const filtered = category === 'all' ? allEvents : allEvents.filter(e => e.category === category);
    renderEvents(filtered);
}

function filterEventsBySearch(searchTerm) {
    if (!searchTerm) {
        renderEvents(allEvents);
        return;
    }
    const filtered = allEvents.filter(e => {
        const text = [
            e.title,
            e.description,
            e.category,
            e.location.address,
            e.location.city,
            e.organizer ? e.organizer.fullName : ''
        ].join(' ').toLowerCase();
        return text.includes(searchTerm);
    });
    renderEvents(filtered);
}

function updateResultsCount(count) {
    const resultsCount = document.getElementById('resultsCount');
    if (resultsCount) {
        resultsCount.textContent = typeof count === 'number'
            ? `${count} event${count !== 1 ? 's' : ''} found`
            : count;
    }
}

// Event Details Page JavaScript
// Loads event data from the GraphQL backend (falls back gracefully if the API is down)

// Module-level reference so button handlers can access the loaded event
let currentEvent = null;

// Get event ID from URL (MongoDB ObjectId coming from the API)
function getEventId() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('id');
}

// Load event details from the API
async function loadEvent(eventId) {
    const event = await fetchEvent(eventId);
    if (!event) throw new Error('Event not found');
    currentEvent = event;

    // Update page content
    document.getElementById('eventTitle').textContent = event.title;
    document.getElementById('eventCategory').textContent = event.category;
    document.getElementById('eventOrganizer').textContent = `Organized by ${event.organizer ? event.organizer.fullName : 'Unknown'}`;
    document.getElementById('eventDate').textContent = formatEventDate(event.date);
    document.getElementById('eventTime').textContent = `${event.startTime} - ${event.endTime}`;
    document.getElementById('eventPrice').textContent = event.price;
    document.getElementById('eventDescription').textContent = event.description;

    const locationText = event.location.address + (event.location.city ? `, ${event.location.city}` : '');
    document.getElementById('eventLocation').textContent = event.location.address;
    document.getElementById('eventLocationFull').textContent = locationText;
    document.getElementById('eventImage').src = event.image;
    document.getElementById('eventImage').alt = event.title;

    const attendeeCount = event.attendees ? event.attendees.length : 0;
    document.getElementById('attendeeCount').textContent = attendeeCount;
    document.getElementById('spotsAvailable').textContent = `${event.spotsAvailable} spots`;

    document.title = `${event.title} | All-In Events`;

    // Render attendees
    const attendeesList = document.getElementById('attendeesList');
    attendeesList.innerHTML = '';
    (event.attendees || []).slice(0, 12).forEach(attendee => {
        const initial = attendee.fullName.charAt(0).toUpperCase();
        attendeesList.innerHTML += `
            <div class="attendee">
                <div class="attendee-avatar">${escapeHtml(initial)}</div>
                <span class="attendee-name">${escapeHtml(attendee.fullName)}</span>
            </div>
        `;
    });

    // Initialize map
    const locationCoordinates = event.location.coordinates;
    const coords = locationCoordinates
        && Number.isFinite(locationCoordinates.lat)
        && Number.isFinite(locationCoordinates.lng)
        ? [locationCoordinates.lat, locationCoordinates.lng]
        : null;
    if (coords) {
        initMap(coords, event.location.address);
    } else {
        const mapContainer = document.getElementById('map');
        mapContainer.textContent = 'Map coordinates are unavailable. Ask the organizer to update this event location.';
        mapContainer.style.height = 'auto';
    }

    const storiesMount = document.getElementById('eventStoriesMount');
    if (storiesMount && typeof renderEventStoryPanel === 'function') {
        renderEventStoryPanel(event, storiesMount);
    }

    return event;
}

// Load event details
document.addEventListener('DOMContentLoaded', async function() {
    const eventId = getEventId();

    if (!eventId) {
        document.getElementById('eventDescription').textContent = 'No event selected. Go back to the Discover page.';
        return;
    }

    try {
        await loadEvent(eventId);
    } catch (err) {
        console.error('Failed to load event:', err);
        document.getElementById('eventTitle').textContent = 'Event unavailable';
        document.getElementById('eventCategory').textContent = '';
        document.getElementById('eventOrganizer').textContent = '';
        document.getElementById('eventDate').textContent = '-';
        document.getElementById('eventTime').textContent = '-';
        document.getElementById('eventPrice').textContent = '-';
        document.getElementById('attendeeCount').textContent = '0';
        document.getElementById('spotsAvailable').textContent = '-';
        document.getElementById('attendeesList').innerHTML = '';
        document.getElementById('eventDescription').textContent =
            `Could not load this event (${err.message}).`;
    }

    // RSVP button - connected to the backend
    const rsvpBtn = document.querySelector('.btn-rsvp');
    if (rsvpBtn) {
            const eventId = getEventId();

            const heartSvg = (filled) => `
                <svg width="20" height="20" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2">
                    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
                </svg>`;

            function setUserRsvpState(isGoing) {
                if (isGoing) {
                    rsvpBtn.classList.add('rsvped');
                    rsvpBtn.innerHTML = `${heartSvg(true)} You're Going!`;
                    rsvpBtn.style.background = '#28a745';
            } else {
                    rsvpBtn.classList.remove('rsvped');
                    rsvpBtn.innerHTML = `${heartSvg(false)} RSVP Now`;
                    rsvpBtn.style.background = 'var(--primary-color)';
                }
            }

            // Show RSVP state for the logged-in user on load
            const me = getCurrentUser();
            if (me && currentEvent && currentEvent.attendees) {
                const going = currentEvent.attendees.some(a => a.id === me.id);
                setUserRsvpState(going);
            }

            rsvpBtn.addEventListener('click', async function() {
                if (!isLoggedIn()) {
                    alert('Sign in to RSVP to events!');
                    showAuthModal();
                    return;
                }
                if (!currentEvent) {
                    alert('This event has not loaded yet. Please refresh the page.');
                    return;
                }

                const isRsvped = this.classList.contains('rsvped');
                const meNow = getCurrentUser();
                const wasGoing = isRsvped || currentEvent.attendees.some(a => a.id === meNow.id);
                this.disabled = true;
                try {
                    const result = wasGoing ? await cancelRsvp(eventId) : await rsvpEvent(eventId);
                    setUserRsvpState(!wasGoing);
                    document.getElementById('attendeeCount').textContent = result.attendees ? result.attendees.length : result.spotsAvailable;
                    document.getElementById('spotsAvailable').textContent = `${result.spotsAvailable} spots`;
                } catch (err) {
                    alert(err.message);
                } finally {
                    this.disabled = false;
            }
        });
    }

    // Add to Calendar button
    const calendarBtn = document.querySelector('.btn-calendar');
    if (calendarBtn) {
        calendarBtn.addEventListener('click', function() {
            alert('Calendar integration coming soon! You can manually add this event to your calendar.');
        });
    }

    // Share button
    const shareBtn = document.querySelector('.share-btn');
    if (shareBtn) {
        shareBtn.addEventListener('click', function() {
            const shareTitle = currentEvent ? currentEvent.title : document.title;
            if (navigator.share) {
                navigator.share({
                    title: shareTitle,
                    text: `Check out this event: ${shareTitle}`,
                    url: window.location.href
                }).catch(err => console.log('Error sharing:', err));
            } else {
                // Fallback: copy to clipboard
                navigator.clipboard.writeText(window.location.href).then(() => {
                    alert('Link copied to clipboard!');
                });
            }
        });
    }
});

// Initialize Leaflet map
function initMap(coordinates, locationName) {
    const key = (window.ALL_IN_EVENTS_GOOGLE_MAPS_KEY || '').trim();
    if (key && typeof loadGoogleMapsApi === 'function') {
        loadGoogleMapsApi().then(() => {
            const mapContainer = document.getElementById('map');
            const map = new google.maps.Map(mapContainer, {
                center: { lat: coordinates[0], lng: coordinates[1] },
                zoom: 15,
                mapTypeControl: false,
                streetViewControl: false
            });
            new google.maps.Marker({
                map,
                position: { lat: coordinates[0], lng: coordinates[1] },
                title: locationName
            });
            mapContainer.style.height = '300px';
        }).catch(error => {
            console.error('Google Maps could not be loaded:', error);
            initLeafletMap(coordinates, locationName, 'Google Maps is unavailable; showing the OpenStreetMap fallback.');
        });
        return;
    }

    initLeafletMap(coordinates, locationName, 'Add a restricted Google Maps browser key in api-config.js; showing OpenStreetMap for now.');
}

function initLeafletMap(coordinates, locationName, fallbackMessage) {
    const mapContainer = document.getElementById('map');
    
    try {
        if (!window.L) throw new Error('The map library did not load.');
        // Create map
        const map = L.map('map').setView(coordinates, 15);

        // Add OpenStreetMap tiles
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
            maxZoom: 19
        }).addTo(map);

        // Add marker
        const marker = L.marker(coordinates).addTo(map);
        const popupContent = document.createElement('b');
        popupContent.textContent = locationName;
        marker.bindPopup(popupContent).openPopup();

        // Add custom styling to map container
        mapContainer.style.height = '300px';
        if (fallbackMessage) {
            const mapNotice = document.createElement('p');
            mapNotice.className = 'event-map-fallback-notice';
            mapNotice.textContent = fallbackMessage;
            mapContainer.insertAdjacentElement('beforebegin', mapNotice);
        }
    } catch (error) {
        console.error('Error initializing map:', error);
        mapContainer.innerHTML = '<p style="text-align: center; padding: 2rem;">Map view unavailable</p>';
    }
}

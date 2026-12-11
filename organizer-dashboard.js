onAuthSuccess = () => window.location.reload();

document.addEventListener('DOMContentLoaded', async function() {
    const status = document.getElementById('organizerDashboardStatus');

    if (!isLoggedIn()) {
        status.textContent = 'Sign in with an approved organizer account to manage your events.';
        showAuthModal();
        return;
    }

    try {
        const user = await refreshCurrentUser();
        if (!user || user.accountType !== 'organizer') {
            status.textContent = 'Only approved organizers can manage events.';
            return;
        }

        await loadOrganizerDashboard();
    } catch (error) {
        status.textContent = error.message;
    }
});

async function loadOrganizerDashboard() {
    const status = document.getElementById('organizerDashboardStatus');
    status.textContent = 'Loading your events...';

    const events = await fetchMyEvents();
    const now = Date.now();
    const upcomingEvents = events
        .filter(event => new Date(event.date).getTime() >= now
            && !['cancelled', 'completed'].includes(event.status))
        .sort((a, b) => new Date(a.date) - new Date(b.date));
    const pastEvents = events
        .filter(event => new Date(event.date).getTime() < now
            || ['cancelled', 'completed'].includes(event.status))
        .sort((a, b) => new Date(b.date) - new Date(a.date));
    const pastRsvps = pastEvents.reduce((total, event) => total + (event.attendees || []).length, 0);

    document.getElementById('metricTotalEvents').textContent = events.length;
    document.getElementById('metricUpcomingEvents').textContent = upcomingEvents.length;
    document.getElementById('metricPastEvents').textContent = pastEvents.length;
    document.getElementById('metricPastRsvps').textContent = pastRsvps;
    document.getElementById('upcomingEventCount').textContent = upcomingEvents.length;
    document.getElementById('pastEventCount').textContent = pastEvents.length;
    document.getElementById('organizerDashboardContent').classList.remove('hidden');

    renderEventList(upcomingEvents, document.getElementById('upcomingEventsList'), 'No upcoming events yet.');
    renderEventList(pastEvents, document.getElementById('pastEventsList'), 'Past events will appear here after they finish.');
    status.textContent = `Showing ${events.length} event${events.length === 1 ? '' : 's'}. RSVP totals reflect current registrations, not checked-in attendance.`;
}

function renderEventList(events, container, emptyMessage) {
    container.innerHTML = '';
    if (!events.length) {
        container.innerHTML = `<p class="dashboard-empty">${escapeHtml(emptyMessage)}</p>`;
        return;
    }

    events.forEach(event => container.appendChild(createEventCard(event)));
}

function createEventCard(event) {
    const card = document.createElement('article');
    card.className = 'dashboard-event-card';
    const rsvpCount = (event.attendees || []).length;
    const capacity = Number(event.totalSpots) || 0;
    const fillRate = capacity ? Math.min(100, Math.round(rsvpCount / capacity * 100)) : 0;
    const location = [event.location.address, event.location.city].filter(Boolean).join(', ');
    const image = event.image || 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=600&h=400&fit=crop';
    const coordinates = event.location.coordinates;
    const hasCoordinates = coordinates
        && Number.isFinite(coordinates.lat)
        && Number.isFinite(coordinates.lng);

    card.innerHTML = `
        <img class="dashboard-event-image" src="${escapeHtml(image)}" alt="" loading="lazy">
        <div class="dashboard-event-body">
            <div class="dashboard-event-heading">
                <div>
                    <span class="event-category">${escapeHtml(event.category)}</span>
                    <h3>${escapeHtml(event.title)}</h3>
                </div>
                <span class="dashboard-event-status">${escapeHtml(event.status)}</span>
            </div>
            <p class="dashboard-event-date">${escapeHtml(formatEventDate(event.date))} · ${escapeHtml(event.startTime)} - ${escapeHtml(event.endTime)}</p>
            <p class="dashboard-event-location">${escapeHtml(location)}</p>
            <div class="dashboard-event-stats">
                <span><strong>${rsvpCount}</strong> RSVPs</span>
                <span><strong>${capacity}</strong> spots</span>
                <span><strong>${fillRate}%</strong> capacity filled</span>
            </div>
            <div class="dashboard-event-actions">
                <a href="event-details.html?id=${encodeURIComponent(event.id)}">View event</a>
                <button type="button" data-action="edit">Edit</button>
                <button type="button" class="dashboard-delete-button" data-action="delete">Delete</button>
            </div>
            <form class="app-form dashboard-edit-form hidden">
                <h4>Edit event</h4>
                <label>Title<input name="title" maxlength="200" value="${escapeHtml(event.title)}" required></label>
                <label>Description<textarea name="description" maxlength="5000" required>${escapeHtml(event.description)}</textarea></label>
                <label>Category
                    <select name="category" required>
                        ${renderCategoryOptions(event.category)}
                    </select>
                </label>
                <label>Date and time<input name="date" type="datetime-local" value="${toLocalDateTime(event.date)}" required></label>
                <div class="form-row">
                    <label>Start time<input name="startTime" value="${escapeHtml(event.startTime)}" required></label>
                    <label>End time<input name="endTime" value="${escapeHtml(event.endTime)}" required></label>
                </div>
                <label>Address<input name="address" value="${escapeHtml(event.location.address)}" required></label>
                <label>City<input name="city" value="${escapeHtml(event.location.city || '')}"></label>
                <p class="location-picker-note">If the address lookup misses this venue, click the map or drag the pin to its exact location.</p>
                <div class="form-row">
                    <label>Latitude<input name="latitude" type="number" step="any" min="-90" max="90" value="${hasCoordinates ? coordinates.lat : ''}"></label>
                    <label>Longitude<input name="longitude" type="number" step="any" min="-180" max="180" value="${hasCoordinates ? coordinates.lng : ''}"></label>
                </div>
                <div class="dashboard-location-map" aria-label="Click the map to set the event pin"></div>
                <div class="form-row">
                    <label>Price<input name="price" value="${escapeHtml(event.price || 'Free')}" required></label>
                    <label>Total spots<input name="totalSpots" type="number" min="${rsvpCount}" value="${capacity}" required></label>
                </div>
                <label>Image URL<input name="image" type="url" value="${escapeHtml(event.image || '')}"></label>
                <p class="form-status" role="status"></p>
                <div class="dashboard-edit-actions">
                    <button class="dashboard-primary-button" type="submit">Save changes</button>
                    <button type="button" data-action="cancel-edit">Cancel</button>
                </div>
            </form>
        </div>
    `;

    const editForm = card.querySelector('.dashboard-edit-form');
    let locationMap;
    let locationMarker;
    let locationPicker;
    card.querySelector('[data-action="edit"]').addEventListener('click', () => {
        editForm.classList.toggle('hidden');
        if (!editForm.classList.contains('hidden')) {
            if (!locationMap) {
                locationPicker = initializeLocationMap(editForm, event, point => {
                    editForm.elements.latitude.value = point.lat.toFixed(6);
                    editForm.elements.longitude.value = point.lng.toFixed(6);
                }, marker => {
                    locationMarker = marker;
                }, () => {
                    locationMarker = null;
                });
                locationMap = locationPicker.map;
            }
            requestAnimationFrame(() => locationMap.invalidateSize());
        }
    });
    card.querySelector('[data-action="cancel-edit"]').addEventListener('click', () => {
        editForm.classList.add('hidden');
    });
    editForm.addEventListener('submit', eventSubmit => saveEventChanges(eventSubmit, event, editForm));
    editForm.elements.latitude.addEventListener('change', () => updateLocationMarker());
    editForm.elements.longitude.addEventListener('change', () => updateLocationMarker());
    card.querySelector('[data-action="delete"]').addEventListener('click', () => removeEvent(event));

    function updateLocationMarker() {
        const latitudeText = editForm.elements.latitude.value.trim();
        const longitudeText = editForm.elements.longitude.value.trim();
        if (!latitudeText || !longitudeText) {
            if (locationPicker) locationPicker.clearMarker();
            return;
        }
        if (!window.L || !locationMap) return;

        const latitude = Number(latitudeText);
        const longitude = Number(longitudeText);
        if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
            || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return;

        const point = [latitude, longitude];
        if (!locationMarker) {
            locationMarker = L.marker(point, { draggable: true }).addTo(locationMap);
            locationMarker.on('dragend', () => {
                const markerPoint = locationMarker.getLatLng();
                editForm.elements.latitude.value = markerPoint.lat.toFixed(6);
                editForm.elements.longitude.value = markerPoint.lng.toFixed(6);
            });
        } else {
            locationMarker.setLatLng(point);
        }
        locationMap.setView(point, Math.max(locationMap.getZoom(), 15));
    }

    return card;
}

function initializeLocationMap(form, event, onPlaceMarker, onCreateMarker, onRemoveMarker) {
    if (!window.L) {
        form.querySelector('.location-picker-note').textContent =
            'Map picker unavailable. Enter latitude and longitude manually, or leave them blank to retry address lookup.';
        return { map: { invalidateSize() {} }, clearMarker() {} };
    }

    const savedCoordinates = event.location.coordinates;
    const hasCoordinates = savedCoordinates
        && Number.isFinite(savedCoordinates.lat)
        && Number.isFinite(savedCoordinates.lng);
    const isDavao = /davao/i.test(event.location.city || '');
    const initialCenter = hasCoordinates
        ? [savedCoordinates.lat, savedCoordinates.lng]
        : isDavao ? [7.0731, 125.6128] : [0, 0];
    const map = L.map(form.querySelector('.dashboard-location-map')).setView(
        initialCenter,
        hasCoordinates ? 16 : isDavao ? 13 : 2
    );
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 19
    }).addTo(map);

    let marker;
    const placeMarker = point => {
        if (!marker) {
            marker = L.marker(point, { draggable: true }).addTo(map);
            marker.on('dragend', () => onPlaceMarker(marker.getLatLng()));
            onCreateMarker(marker);
        } else {
            marker.setLatLng(point);
        }
        onPlaceMarker(point);
    };

    if (hasCoordinates) placeMarker(initialCenter);
    map.on('click', eventClick => placeMarker(eventClick.latlng));
    return {
        map,
        clearMarker() {
            if (marker) {
                map.removeLayer(marker);
                marker = null;
            }
            onRemoveMarker();
        }
    };
}

function renderCategoryOptions(selectedCategory) {
    const categories = ['music', 'sports', 'arts', 'food', 'tech', 'business', 'health', 'education', 'social', 'outdoor'];
    return categories.map(category => `
        <option value="${category}" ${category === selectedCategory ? 'selected' : ''}>
            ${category.charAt(0).toUpperCase() + category.slice(1)}
        </option>
    `).join('');
}

function toLocalDateTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
}

async function saveEventChanges(submitEvent, originalEvent, form) {
    submitEvent.preventDefault();
    const submitButton = form.querySelector('button[type="submit"]');
    const status = form.querySelector('.form-status');
    const values = new FormData(form);
    const totalSpots = Number(values.get('totalSpots'));
    const latitudeValue = values.get('latitude').trim();
    const longitudeValue = values.get('longitude').trim();
    if (!Number.isInteger(totalSpots) || totalSpots < (originalEvent.attendees || []).length) {
        status.textContent = 'Total spots cannot be less than the current RSVP count.';
        return;
    }
    if ((latitudeValue && !longitudeValue) || (!latitudeValue && longitudeValue)) {
        status.textContent = 'Enter both map coordinates, or leave both blank for address lookup.';
        return;
    }

    const location = {
        address: values.get('address').trim(),
        city: values.get('city').trim()
    };
    if (latitudeValue && longitudeValue) {
        location.coordinates = {
            lat: Number(latitudeValue),
            lng: Number(longitudeValue)
        };
    }

    submitButton.disabled = true;
    status.textContent = latitudeValue
        ? 'Saving your event and map pin...'
        : 'Looking up the address and saving changes...';
    try {
        const updatedEvent = await updateEvent(originalEvent.id, {
            title: values.get('title').trim(),
            description: values.get('description').trim(),
            category: values.get('category'),
            date: new Date(values.get('date')).toISOString(),
            startTime: values.get('startTime').trim(),
            endTime: values.get('endTime').trim(),
            location,
            price: values.get('price').trim(),
            totalSpots,
            image: values.get('image').trim() || null
        });
        await loadOrganizerDashboard();
        if (!updatedEvent.location.coordinates) {
            document.getElementById('organizerDashboardStatus').textContent =
                'Event saved, but no pin was found. Edit again and click the map or enter coordinates.';
        }
    } catch (error) {
        status.textContent = error.message;
        submitButton.disabled = false;
    }
}

async function removeEvent(event) {
    if (!window.confirm(`Delete "${event.title}"? This cannot be undone.`)) return;
    const status = document.getElementById('organizerDashboardStatus');
    status.textContent = `Deleting "${event.title}"...`;
    try {
        await deleteEvent(event.id);
        await loadOrganizerDashboard();
    } catch (error) {
        status.textContent = error.message;
    }
}

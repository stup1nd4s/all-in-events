// Event Details Page JavaScript

// Sample event data (in a real app, this would come from a backend)
const eventData = {
    1: {
        title: "Midterm Party",
        category: "social",
        organizer: "Kharland Quiza",
        date: "Sep 25, 2026",
        time: "20:00 - 00:00",
        price: "Free",
        description: "Join us for an epic midterm celebration! Let's unwind after all those exams with music, food, and great company. DWIGHT IS IN THE HOUSE!",
        location: "Peoples park",
        locationFull: "Peoples park, Davao City",
        image: "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=1200&h=400&fit=crop",
        attendees: 100,
        spots: 100,
        coordinates: [7.0731, 125.6128], // Davao City coordinates
        attendeesList: [
            { name: "Kharland Quiza", initial: "K" },
            { name: "DWIGHT R. ANTONIANO", initial: "D" },
            { name: "Maria Santos", initial: "M" },
            { name: "Juan Dela Cruz", initial: "J" }
        ]
    },
    2: {
        title: "Party bday",
        category: "education",
        organizer: "Ruel Jacosalem",
        date: "Feb 18, 2026",
        time: "14:00 - 15:00",
        price: "Free",
        description: "No description provided.",
        location: "Balite calinan",
        locationFull: "Balite, Calinan, Davao City",
        image: "https://images.unsplash.com/photo-1530103862676-de8c9debad1d?w=1200&h=400&fit=crop",
        attendees: 2,
        spots: 50,
        coordinates: [7.1833, 125.4500],
        attendeesList: [
            { name: "DWIGHT R. ANTONIANO", initial: "D" },
            { name: "Kharland Quiza", initial: "K" }
        ]
    }
};

// Get event ID from URL
function getEventId() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('id') || '2';
}

// Load event details
document.addEventListener('DOMContentLoaded', function() {
    const eventId = getEventId();
    const event = eventData[eventId];

    if (event) {
        // Update page content
        document.getElementById('eventTitle').textContent = event.title;
        document.getElementById('eventCategory').textContent = event.category;
        document.getElementById('eventOrganizer').textContent = `Organized by ${event.organizer}`;
        document.getElementById('eventDate').textContent = event.date;
        document.getElementById('eventTime').textContent = event.time;
        document.getElementById('eventPrice').textContent = event.price;
        document.getElementById('eventDescription').textContent = event.description;
        document.getElementById('eventLocation').textContent = event.location;
        document.getElementById('eventLocationFull').textContent = event.locationFull;
        document.getElementById('eventImage').src = event.image;
        document.getElementById('eventImage').alt = event.title;
        document.getElementById('attendeeCount').textContent = event.attendees;
        document.getElementById('spotsAvailable').textContent = `${event.spots} spots`;

        // Update page title
        document.title = `${event.title} | All-In Events`;

        // Render attendees
        const attendeesList = document.getElementById('attendeesList');
        attendeesList.innerHTML = '';
        event.attendeesList.forEach(attendee => {
            const attendeeDiv = document.createElement('div');
            attendeeDiv.className = 'attendee';
            attendeeDiv.innerHTML = `
                <div class="attendee-avatar">${attendee.initial}</div>
                <span class="attendee-name">${attendee.name}</span>
            `;
            attendeesList.appendChild(attendeeDiv);
        });

        // Initialize map
        initMap(event.coordinates, event.location);
    }

    // RSVP button
    const rsvpBtn = document.querySelector('.btn-rsvp');
    if (rsvpBtn) {
        rsvpBtn.addEventListener('click', function() {
            const isRsvped = this.classList.contains('rsvped');
            
            if (isRsvped) {
                this.classList.remove('rsvped');
                this.innerHTML = `
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
                    </svg>
                    RSVP Now
                `;
                this.style.background = 'var(--primary-color)';
            } else {
                this.classList.add('rsvped');
                this.innerHTML = `
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2">
                        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
                    </svg>
                    You're Going!
                `;
                this.style.background = '#28a745';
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
            if (navigator.share) {
                navigator.share({
                    title: event.title,
                    text: `Check out this event: ${event.title}`,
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
    const mapContainer = document.getElementById('map');
    
    try {
        // Create map
        const map = L.map('map').setView(coordinates, 15);

        // Add OpenStreetMap tiles
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors',
            maxZoom: 19
        }).addTo(map);

        // Add marker
        const marker = L.marker(coordinates).addTo(map);
        marker.bindPopup(`<b>${locationName}</b>`).openPopup();

        // Add custom styling to map container
        mapContainer.style.height = '300px';
    } catch (error) {
        console.error('Error initializing map:', error);
        mapContainer.innerHTML = '<p style="text-align: center; padding: 2rem;">Map view unavailable</p>';
    }
}

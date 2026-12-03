# All-In Events Website

A modern event discovery platform built from a Brave prototype. Find and explore local events, concerts, meetups, and more happening in your area.

## Features

### 🏠 Home/Discover Page (index.html)
- **Hero Section** with search functionality
- **Location-based search** with geolocation support
- **Category Filters**: Music, Sports, Arts, Food, Tech, Business, Health, Education, Social, Outdoor
- **Event Cards** displaying:
  - Event images
  - Category badges
  - Distance indicators
  - Price information
  - Date, time, and location
  - Available spots
  - Organizer information
- **List/Map View** toggle
- **Search functionality** by event name, location, or organizer

### 📰 Feed Page (feed.html)
- Social feed with event-related posts
- Like and comment functionality
- Event tags on posts
- User avatars and timestamps

### 📅 Event Details Page (event-details.html)
- Full event information display
- Interactive map with location markers (using Leaflet.js)
- RSVP functionality
- Add to calendar option
- Attendees list
- Share functionality
- Back navigation

## Technologies Used

- **HTML5** - Semantic markup
- **CSS3** - Modern styling with CSS Grid and Flexbox
- **JavaScript** - Interactive functionality
- **Leaflet.js** - Interactive maps
- **Google Fonts** - Inter font family
- **Unsplash** - Sample event images

## File Structure

```
All-In-Events/
├── index.html              # Home/Discover page
├── feed.html              # Social feed page
├── event-details.html     # Event details page
├── styles.css             # Global styles
├── script.js              # Home page functionality
├── event-details.js       # Event details page functionality
└── README.md              # This file
```

## Getting Started

1. **Open the website**:
   - Simply open `index.html` in any modern web browser
   - No server or build process required!

2. **Navigate between pages**:
   - Use the navigation bar to switch between Discover and Feed
   - Click on any event card to view details
   - Use the back button to return to the home page

## Features Guide

### Search Events
- Type in the search box to filter events by name, location, or organizer
- Results update in real-time as you type

### Filter by Category
- Click any category button (Music, Sports, Arts, etc.) to filter events
- Click "All Events" to show all events again

### Location Services
- Click "Use My Location" to enable location-based event discovery
- Browser will request permission to access your location
- Location is used to show nearby events (feature can be expanded)

### RSVP to Events
- On the event details page, click "RSVP Now"
- Button changes to "You're Going!" when RSVPed
- Click again to cancel your RSVP

### Share Events
- Click the share button on event details page
- If your browser supports it, native share dialog will appear
- Otherwise, link will be copied to clipboard

## Customization

### Adding New Events
Edit the event cards in `index.html` or add event data in `event-details.js`:

```javascript
const eventData = {
    3: {
        title: "Your Event Name",
        category: "music",
        organizer: "Your Name",
        date: "Dec 25, 2026",
        time: "18:00 - 22:00",
        price: "$10",
        description: "Event description...",
        location: "Venue Name",
        coordinates: [latitude, longitude],
        // ... more properties
    }
};
```

### Changing Colors
Edit CSS variables in `styles.css`:

```css
:root {
    --primary-color: #000000;
    --text-primary: #000000;
    --background: #ffffff;
    /* ... more variables */
}
```

## Browser Support

- ✅ Chrome/Edge (latest)
- ✅ Firefox (latest)
- ✅ Safari (latest)
- ✅ Mobile browsers

## Future Enhancements

- Backend integration with database
- User authentication and profiles
- Real-time event updates
- Payment integration for paid events
- Advanced filtering (date range, price range)
- Map view for event listings
- Event creation interface
- Comments and reviews system
- Email notifications
- Calendar integration (Google Calendar, Apple Calendar)

## Credits

**Built by Kharland Quiza**

Based on the Brave prototype design by Kharland Quiza.

## License

This is a personal project. Feel free to use and modify as needed.

---

**Note**: This is a static website prototype. For production use, you'll need to integrate with a backend API for dynamic event data, user authentication, and database storage.

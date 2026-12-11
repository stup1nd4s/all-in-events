# All-In Events Backend

GraphQL API backend for the All-In Events platform. Built with Node.js, Express, Apollo Server, MongoDB, and Socket.io for real-time features.

## Features

- 🔐 **Authentication**: JWT-based auth with bcrypt password hashing
- 📅 **Event Management**: Create, update, delete events with RSVP functionality
- 👥 **User Profiles**: Follow users, update profiles, upload avatars
- 📝 **Social Feed**: Create posts, like, comment, and share
- 🔔 **Real-time Notifications**: WebSocket-based live updates
- 🔍 **Search & Filters**: Advanced event search with category, location, and date filters
- 📁 **File Uploads**: Image upload with Multer (up to 5MB)
- 📷 **Event Stories**: 24-hour event-linked photo/video stories stored in Cloudinary
- 🔔 **Browser Push**: Web Push alerts for followed-event stories, organizer features, and event updates
- 🔌 **GraphQL Subscriptions**: Real-time updates for posts, events, and notifications

## Tech Stack

- **Runtime**: Node.js 18+
- **Framework**: Express.js
- **API**: GraphQL (Apollo Server)
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: JWT (jsonwebtoken)
- **Real-time**: graphql-ws for subscriptions
- **File Upload**: Multer
- **Security**: Helmet, CORS
- **Dev Tools**: Nodemon for hot reload

## Account Types

New accounts are regular users by default. A signup can request organizer access, but the account remains a user until the configured approver accepts the request. Approved organizers can create events and publish feed posts; all signed-in users can RSVP, like, and comment.

Set `ORGANIZER_ADMIN_EMAIL` in Render to the email address of the trusted approver account. That account can approve requests and promote existing users from the **Manage organizer accounts** menu. Existing accounts without an assigned type are treated as regular users.

## Event map locations

When an organizer creates an event or changes its address, the backend looks up coordinates using the configurable `NOMINATIM_URL` endpoint and stores them with the event. The public event address is sent to OpenStreetMap Nominatim for this lookup. Successful lookups are cached, and requests are serialized with a minimum 1.1-second interval to respect the public service's rate limit. Unmatched addresses can still be saved; organizers can place the exact pin in the event editor on the dashboard. Unmatched lookups are cached for five minutes. The Discover and event-detail maps use Google Maps when a restricted browser key is configured; OpenStreetMap is used as a fallback.

The default public Nominatim service is intended for moderate, user-triggered use. Do not use it for autocomplete or scale the backend horizontally without a shared rate limiter; switch `NOMINATIM_URL` to another compatible service or a self-hosted instance if usage grows. See the [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/).

## Event stories, featuring, and push

Signed-in users can post one photo or video to a published event. Stories expire after 24 hours; photos/videos are limited to 25 MB and videos to 30 seconds. Organizers can feature stories for their own events in the Feed, with original-creator attribution. Stories and event details are available from the Discover map markers and event-details page. Following an event is separate from RSVP.

Configure these backend environment variables locally and in Render:

- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` for durable story media storage.
- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` for browser push. Generate a key pair with `npx web-push generate-vapid-keys`; use a valid `mailto:` subject (or an HTTPS contact URL). Push requires HTTPS in production; localhost is supported for development.

Configure the frontend Google Maps JavaScript API key in `window.ALL_IN_EVENTS_GOOGLE_MAPS_KEY` in the root `api-config.js`. Enable Maps JavaScript API and restrict the browser key to the app's HTTP referrers. This key is public by design; do not put Cloudinary or VAPID secrets in frontend files. If the Google key is blank or cannot load, maps fall back to OpenStreetMap.

On Render, `render.yaml` declares the Cloudinary and VAPID variables as unsynchronized values; add the corresponding credentials in the service's environment settings. Expired stories are cleaned up every 15 minutes, including their Cloudinary media.

## Prerequisites

- Node.js 18+ installed
- MongoDB installed and running locally (or MongoDB Atlas account)
- npm or yarn package manager

## Installation

1. **Install dependencies**:
   ```bash
   cd backend
   npm install
   ```

2. **Set up environment variables**:
   ```bash
   cp .env.example .env
   ```

3. **Configure `.env`** with your settings:
   ```env
   NODE_ENV=development
   PORT=4000
   MONGO_URI=mongodb://localhost:27017/all-in-events
   JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
   JWT_EXPIRES_IN=7d
   NOMINATIM_URL=https://nominatim.openstreetmap.org/search
   CLIENT_URL=http://localhost:5500
   ```

## Running the Server

### Development Mode (with hot reload)
```bash
npm run dev
```

### Production Mode
```bash
npm start
```

The server will start at `http://localhost:4000`

## Database Setup

### Start MongoDB (if running locally)
```bash
# macOS (with Homebrew)
brew services start mongodb-community

# Windows
net start MongoDB

# Linux
sudo systemctl start mongod
```

### Seed the Database
Populate the database with sample users, events, and posts:
```bash
npm run seed
```

**Sample Login Credentials** (after seeding):
- Email: `sarah@example.com`
- Password: `password123`

The seed creates:
- 4 sample users
- 6 events across different categories
- 4 posts with likes and comments
- Follower relationships and RSVPs

## API Endpoints

### GraphQL Playground
- **URL**: `http://localhost:4000/graphql`
- Interactive GraphQL IDE for testing queries and mutations

### REST Endpoints

#### Health Check
```
GET /health
```
Returns server status

#### File Upload
```
POST /upload
Content-Type: multipart/form-data
Body: { file: <image file> }
```
Uploads an image and returns the URL

#### Story media upload
```
POST /upload/story
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: multipart/form-data
Body: { eventId, caption, file }
```
Uploads a supported image/video to Cloudinary and creates an event story.

#### Browser push
```
GET /push/config
POST /push/subscriptions
DELETE /push/subscriptions
```
Subscription changes require a bearer token. The frontend asks for browser permission only after a user action.

#### Static Files
```
GET /uploads/:filename
```
Serves uploaded images

## GraphQL API

### Authentication

#### Signup
```graphql
mutation {
  signup(
    username: "johndoe"
    email: "john@example.com"
    password: "password123"
    fullName: "John Doe"
  ) {
    token
    user {
      id
      username
      email
      fullName
    }
  }
}
```

#### Login
```graphql
mutation {
  login(email: "john@example.com", password: "password123") {
    token
    user {
      id
      username
      fullName
      avatar
    }
  }
}
```

**Using the token**: Add to HTTP headers:
```
Authorization: Bearer YOUR_JWT_TOKEN
```

### User Queries

#### Get Current User
```graphql
query {
  me {
    id
    username
    fullName
    email
    bio
    avatar
    eventsCreated {
      id
      title
    }
    eventsAttending {
      id
      title
    }
    followersCount
    followingCount
  }
}
```

#### Search Users
```graphql
query {
  users(search: "sarah") {
    id
    username
    fullName
    avatar
  }
}
```

### Event Queries

#### Get All Events (with filters)
```graphql
query {
  events(
    filters: {
      category: "Technology"
      search: "networking"
      dateFrom: "2026-12-10T00:00:00Z"
    }
    limit: 20
    skip: 0
  ) {
    id
    title
    description
    category
    date
    location {
      address
      coordinates {
        latitude
        longitude
      }
    }
    imageUrl
    organizer {
      fullName
      avatar
    }
    totalSpots
    spotsAvailable
    price
    attendees {
      id
      fullName
    }
  }
}
```

#### Get Single Event
```graphql
query {
  event(id: "EVENT_ID") {
    id
    title
    description
    organizer {
      id
      fullName
    }
    attendees {
      id
      fullName
    }
  }
}
```

### Event Mutations

#### Create Event
```graphql
mutation {
  createEvent(
    input: {
      title: "React Workshop"
      description: "Learn React from scratch"
      category: "Technology"
      date: "2026-12-15T18:00:00Z"
      location: {
        address: "123 Tech St, SF, CA"
        coordinates: { latitude: 37.7749, longitude: -122.4194 }
      }
      imageUrl: "https://example.com/image.jpg"
      totalSpots: 30
      price: 50
    }
  ) {
    id
    title
    spotsAvailable
  }
}
```

#### RSVP to Event
```graphql
mutation {
  rsvpEvent(eventId: "EVENT_ID") {
    id
    spotsAvailable
    attendees {
      id
      fullName
    }
  }
}
```

#### Cancel RSVP
```graphql
mutation {
  cancelRsvp(eventId: "EVENT_ID") {
    id
    spotsAvailable
  }
}
```

### Post Queries & Mutations

#### Get Posts Feed
```graphql
query {
  posts(limit: 20, skip: 0) {
    id
    content
    imageUrl
    author {
      fullName
      avatar
    }
    event {
      title
    }
    likesCount
    commentsCount
    likes {
      id
      fullName
    }
    comments {
      id
      author {
        fullName
      }
      content
      createdAt
    }
    createdAt
  }
}
```

#### Create Post
```graphql
mutation {
  createPost(
    input: {
      content: "Excited for the event!"
      eventId: "EVENT_ID"
      imageUrl: "https://example.com/photo.jpg"
    }
  ) {
    id
    content
    author {
      fullName
    }
  }
}
```

#### Like Post
```graphql
mutation {
  likePost(postId: "POST_ID") {
    id
    likesCount
  }
}
```

#### Comment on Post
```graphql
mutation {
  commentOnPost(postId: "POST_ID", content: "Great post!") {
    id
    commentsCount
    comments {
      author {
        fullName
      }
      content
    }
  }
}
```

### Notifications

#### Get Notifications
```graphql
query {
  notifications(limit: 20) {
    id
    type
    message
    sender {
      fullName
      avatar
    }
    event {
      title
    }
    read
    createdAt
  }
}
```

#### Mark Notification as Read
```graphql
mutation {
  markNotificationRead(id: "NOTIFICATION_ID") {
    id
    read
  }
}
```

### Subscriptions (Real-time)

#### Subscribe to Notifications
```graphql
subscription {
  notificationAdded(userId: "USER_ID") {
    id
    message
    sender {
      fullName
    }
    createdAt
  }
}
```

#### Subscribe to New Posts
```graphql
subscription {
  newPost {
    id
    content
    author {
      fullName
    }
  }
}
```

#### Subscribe to Event Updates
```graphql
subscription {
  eventUpdated(eventId: "EVENT_ID") {
    id
    title
    spotsAvailable
  }
}
```

## Project Structure

```
backend/
├── src/
│   ├── models/           # Mongoose models
│   │   ├── User.js       # User model with auth
│   │   ├── Event.js      # Event model
│   │   ├── Post.js       # Post model
│   │   └── Notification.js
│   ├── graphql/
│   │   ├── typeDefs.js   # GraphQL schema
│   │   └── resolvers.js  # GraphQL resolvers
│   ├── middleware/
│   │   └── auth.js       # JWT authentication
│   ├── utils/
│   │   ├── db.js         # MongoDB connection
│   │   └── seed.js       # Database seeding
│   └── server.js         # Main server file
├── uploads/              # Uploaded files
├── .env                  # Environment variables
├── .env.example          # Example env file
├── package.json
└── README.md
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment (development/production) | development |
| `PORT` | Server port | 4000 |
| `MONGO_URI` | MongoDB connection string | mongodb://localhost:27017/all-in-events |
| `JWT_SECRET` | Secret key for JWT signing | (required) |
| `JWT_EXPIRES_IN` | JWT expiration time | 7d |
| `ORGANIZER_ADMIN_EMAIL` | Email allowed to approve organizer access and manage account types | unset |
| `CLIENT_URL` | Frontend URL for CORS | http://localhost:3000 |

## Security Best Practices

1. **Change JWT Secret**: Use a strong random secret in production
2. **Use HTTPS**: Enable HTTPS in production
3. **Environment Variables**: Never commit `.env` to version control
4. **Input Validation**: All inputs are validated before processing
5. **Rate Limiting**: Consider adding rate limiting for production
6. **File Upload Limits**: Max 5MB per file, images only

## Error Handling

All GraphQL errors return in this format:
```json
{
  "errors": [
    {
      "message": "Not authenticated",
      "code": "UNAUTHENTICATED",
      "path": ["me"]
    }
  ]
}
```

Common error codes:
- `UNAUTHENTICATED`: User not logged in
- `FORBIDDEN`: User not authorized for this action
- `BAD_USER_INPUT`: Invalid input data
- `INTERNAL_SERVER_ERROR`: Server error

## Testing with cURL

### Upload a file
```bash
curl -X POST http://localhost:4000/upload \
  -F "file=@/path/to/image.jpg"
```

### GraphQL query
```bash
curl -X POST http://localhost:4000/graphql \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{"query":"{ events { id title } }"}'
```

## Deployment

### MongoDB Atlas (Cloud Database)
1. Create account at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas)
2. Create cluster and get connection string
3. Update `MONGO_URI` in `.env`

### Deploy the API to Render

The repository includes a root-level `render.yaml` Blueprint for this API.

1. In Render, choose **New → Blueprint** and connect this GitHub repository.
2. Render will create the `all-in-events-api` web service from the `backend` directory.
3. In the service's environment settings, set `MONGO_URI` to your MongoDB Atlas connection string. Keep this secret in Render; never commit it.
4. Set `ORGANIZER_ADMIN_EMAIL` to the email of the trusted account that will approve organizer requests.
5. Deploy and wait for `GET /health` to return `{"status":"ok",...}`.
6. Copy the Render service's HTTPS URL and set `window.ALL_IN_EVENTS_API_URL` in the root `api-config.js` to its GraphQL endpoint, for example `https://all-in-events-api.onrender.com/graphql`.
7. Deploy the frontend to Cloudflare again.

The Cloudflare frontend must use a public HTTPS API URL. `localhost` only refers to the visitor's own device, so the frontend intentionally uses localhost only when opened on a local development hostname.

## Troubleshooting

### MongoDB Connection Error
```
Error: connect ECONNREFUSED 127.0.0.1:27017
```
**Solution**: Make sure MongoDB is running locally or check your connection string

### JWT Error
```
Error: jwt malformed
```
**Solution**: Include valid JWT token in Authorization header

### File Upload Error
```
Error: File too large
```
**Solution**: Reduce file size to under 5MB or update limit in `server.js`

## Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## License

MIT License - feel free to use this project for learning or commercial purposes.

## Support

For issues or questions:
- Open an issue on GitHub
- Check existing documentation
- Review GraphQL schema in Playground

---

**Happy Coding! 🚀**

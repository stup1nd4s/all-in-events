# Quick Start Guide - All-In Events Backend

## 🚀 Current Status

✅ **Backend code is complete!**
- All GraphQL resolvers implemented
- Authentication middleware ready
- File upload configured
- Real-time subscriptions set up
- Database seed script ready
- All dependencies installed (272 packages)

❌ **MongoDB needs to be set up**

---

## Next Steps to Get Running

### Option 1: MongoDB Atlas (Recommended - 5 minutes) ☁️

**Best for**: Quick testing, no local installation

1. **Create free MongoDB Atlas account**:
   - Visit: https://www.mongodb.com/cloud/atlas/register
   - Sign up with email or Google
   - Choose "Free" tier (M0 Sandbox)

2. **Create a cluster**:
   - Click "Build a Database"
   - Choose "FREE" (M0) option
   - Select a cloud provider and region (choose one close to you)
   - Click "Create Cluster" (takes 1-3 minutes)

3. **Set up database access**:
   - Go to "Database Access" in left menu
   - Click "Add New Database User"
   - Create username and password (save these!)
   - Set role to "Read and write to any database"

4. **Set up network access**:
   - Go to "Network Access" in left menu
   - Click "Add IP Address"
   - Click "Allow Access from Anywhere" (for development)
   - Confirm

5. **Get connection string**:
   - Go back to "Database" (Clusters)
   - Click "Connect" on your cluster
   - Choose "Connect your application"
   - Copy the connection string
   - It looks like: `mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`

6. **Update your .env file**:
   ```env
   MONGO_URI=mongodb+srv://your-username:your-password@cluster0.xxxxx.mongodb.net/all-in-events?retryWrites=true&w=majority
   ```
   Replace:
   - `your-username` with your database username
   - `your-password` with your database password
   - Add `/all-in-events` before the `?` to specify the database name

7. **Start the backend**:
   ```bash
   cd C:\All-In-Events\backend
   npm run dev
   ```

8. **Seed the database** (in a new terminal):
   ```bash
   cd C:\All-In-Events\backend
   npm run seed
   ```

---

### Option 2: Install MongoDB Locally (Windows)

**Best for**: Local development, offline work

1. **Download MongoDB**:
   - Visit: https://www.mongodb.com/try/download/community
   - Select:
     - Version: Latest (8.0+)
     - Platform: Windows x64
     - Package: MSI

2. **Install MongoDB**:
   - Run the downloaded `.msi` file
   - Choose "Complete" installation
   - Install as a Windows Service (checked by default)
   - Install MongoDB Compass (GUI tool) - optional but recommended
   - Click "Install"

3. **Verify installation**:
   ```powershell
   mongod --version
   ```
   Should show version info

4. **MongoDB runs automatically** as a Windows service on port 27017

5. **Your .env is already configured** for localhost:
   ```env
   MONGO_URI=mongodb://localhost:27017/all-in-events
   ```

6. **Start the backend**:
   ```bash
   cd C:\All-In-Events\backend
   npm run dev
   ```

7. **Seed the database**:
   ```bash
   cd C:\All-In-Events\backend
   npm run seed
   ```

---

### Option 3: Use Docker

**Best for**: If you already have Docker installed

```bash
docker run -d -p 27017:27017 --name mongodb mongo:latest
```

Then follow steps 6-7 from Option 2.

---

## After MongoDB is Running

### 1. Start the Backend Server

```bash
cd C:\All-In-Events\backend
npm run dev
```

You should see:
```
✅ MongoDB connected successfully
🚀 Apollo Server starting...
🎉 Server ready at http://localhost:4000/graphql
🔌 WebSocket server ready at ws://localhost:4000/graphql
📁 File uploads available at http://localhost:4000/uploads
```

### 2. Seed Sample Data

Open a **new terminal** and run:
```bash
cd C:\All-In-Events\backend
npm run seed
```

This creates:
- 4 sample users (sarah, mike, emily, david)
- 6 events across different categories
- 4 social posts with likes/comments
- Follower relationships and RSVPs

**Sample login**:
- Email: `sarah@example.com`
- Password: `password123`

### 3. Test the API

**Open GraphQL Playground**:
http://localhost:4000/graphql

**Try this query**:
```graphql
query {
  events {
    id
    title
    category
    date
    organizer {
      fullName
    }
  }
}
```

**Try logging in**:
```graphql
mutation {
  login(email: "sarah@example.com", password: "password123") {
    token
    user {
      id
      fullName
      email
    }
  }
}
```

Copy the `token` from the response!

**Try an authenticated query** (add token to HTTP headers):
```
{
  "Authorization": "Bearer YOUR_TOKEN_HERE"
}
```

Then query:
```graphql
query {
  me {
    id
    fullName
    email
    eventsCreated {
      title
    }
    followersCount
  }
}
```

---

## Troubleshooting

### "ECONNREFUSED 127.0.0.1:27017"
**Problem**: MongoDB isn't running
**Solution**: 
- Check if MongoDB service is running: `net start MongoDB`
- Or restart: `net stop MongoDB` then `net start MongoDB`
- Or use MongoDB Atlas instead

### "JWT Error" or "Not authenticated"
**Problem**: Missing or invalid auth token
**Solution**: 
- Login first to get a token
- Add token to HTTP headers: `Authorization: Bearer YOUR_TOKEN`

### "Module not found"
**Problem**: Dependencies not installed
**Solution**: 
```bash
cd C:\All-In-Events\backend
npm install
```

### Port 4000 already in use
**Solution**: Change `PORT=4001` in `.env` file

---

## What's Included

### ✅ Complete Features
- User authentication (signup, login, JWT)
- Event CRUD (create, read, update, delete)
- RSVP system with spot tracking
- Social feed (posts, likes, comments)
- User profiles and following
- Real-time notifications
- File uploads (images)
- Search and filtering
- GraphQL API with subscriptions

### 📁 File Structure
```
backend/
├── src/
│   ├── models/          # Database models
│   │   ├── User.js
│   │   ├── Event.js
│   │   ├── Post.js
│   │   └── Notification.js
│   ├── graphql/
│   │   ├── typeDefs.js  # GraphQL schema
│   │   └── resolvers.js # Business logic
│   ├── middleware/
│   │   └── auth.js      # JWT authentication
│   ├── utils/
│   │   ├── db.js        # Database connection
│   │   └── seed.js      # Sample data
│   └── server.js        # Main server
├── uploads/             # Uploaded images
├── .env                 # Your config
└── README.md           # Full API documentation
```

---

## Next: Connect Frontend to Backend

Once the backend is running, you'll need to update the frontend to call the API instead of using hardcoded data.

Key files to update:
- `index.html` - Fetch events from `/graphql`
- `feed.html` - Fetch posts from `/graphql`
- `event-details.js` - Replace hardcoded events with API calls

Would you like help connecting the frontend to the backend API?

---

## Support

- **Full API docs**: See `backend/README.md`
- **GraphQL Playground**: http://localhost:4000/graphql (once running)
- **Health check**: http://localhost:4000/health

**Choose your MongoDB option above and get started! 🚀**

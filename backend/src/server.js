require('dotenv').config();
const express = require('express');
const { ApolloServer } = require('apollo-server-express');
const http = require('http');
const { WebSocketServer } = require('ws');
const { useServer } = require('graphql-ws/use/ws');
const { makeExecutableSchema } = require('@graphql-tools/schema');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const multer = require('multer');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

const connectDB = require('./utils/db');
const auth = require('./middleware/auth');
const typeDefs = require('./graphql/typeDefs');
const { resolvers, pubsub, createNotification } = require('./graphql/resolvers');
const Event = require('./models/Event');
const Story = require('./models/Story');
const User = require('./models/User');
const { uploadStoryMedia, deleteStoryMedia } = require('./utils/mediaStorage');
const { isPushConfigured, getPublicKey } = require('./utils/pushNotifications');
const { startStoryCleanup } = require('./utils/storyCleanup');

// Initialize Express app
const app = express();

// Create HTTP server
const httpServer = http.createServer(app);

// Middleware
app.use(cors({
  origin(origin, callback) {
    // Allow same-origin (requests with no Origin header) and any localhost
    if (!origin) return callback(null, true);
    if (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
      return callback(null, true);
    }
    if (process.env.CLIENT_URL && origin === process.env.CLIENT_URL) {
      return callback(null, true);
    }
    // GitHub Pages deployment
    if (origin === 'https://stup1nd4s.github.io') {
      return callback(null, true);
    }
    return callback(null, false);
  },
  credentials: true
}));
app.use(helmet({
  contentSecurityPolicy: process.env.NODE_ENV === 'production' ? undefined : false,
  crossOriginEmbedderPolicy: false
}));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve uploaded files statically
app.use('/uploads', express.static(uploadsDir));

// Configure Multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only image files (jpeg, jpg, png, gif, webp) are allowed'));
    }
  }
});

const maxStoryFileSize = 25 * 1024 * 1024;
const allowedStoryMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/quicktime',
  'video/webm'
]);
const storyUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxStoryFileSize },
  fileFilter: (req, file, cb) => {
    if (allowedStoryMimeTypes.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Stories support JPEG, PNG, or WebP photos and MP4, MOV, or WebM videos.'));
    }
  }
});

function isSupportedPushEndpoint(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return false;
  let url;
  try {
    url = new URL(endpoint);
  } catch (error) {
    return false;
  }
  const hostname = url.hostname.toLowerCase();
  return url.protocol === 'https:'
    && !url.username
    && !url.password
    && (!url.port || url.port === '443')
    && (
      hostname === 'fcm.googleapis.com'
      || hostname === 'updates.push.services.mozilla.com'
      || hostname === 'push.services.mozilla.com'
      || hostname === 'web.push.apple.com'
      || hostname === 'notify.windows.com'
      || hostname.endsWith('.notify.windows.com')
    );
}

// File upload endpoint
app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
  res.json({ url: fileUrl, filename: req.file.filename });
});

app.post('/upload/story', (req, res) => {
  const user = auth(req);
  if (!user) return res.status(401).json({ error: 'Sign in to upload a story.' });

  storyUpload.single('file')(req, res, async uploadError => {
    if (uploadError) {
      const status = uploadError.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: uploadError.message });
    }

    let uploadedMedia = null;
    let storySaved = false;
    try {
      if (!req.file) return res.status(400).json({ error: 'Choose a photo or video to upload.' });
      if (!mongoose.Types.ObjectId.isValid(req.body.eventId)) {
        return res.status(400).json({ error: 'Choose a valid event for this story.' });
      }

      const caption = String(req.body.caption || '').trim();
      if (caption.length > 300) {
        return res.status(400).json({ error: 'Story captions are limited to 300 characters.' });
      }

      const [event, account] = await Promise.all([
        Event.findById(req.body.eventId),
        User.findById(user.id).select('accountType')
      ]);
      if (!event || event.status !== 'published') {
        return res.status(404).json({ error: 'Published event not found.' });
      }
      if (!account) return res.status(401).json({ error: 'Your account could not be found. Sign in again.' });
      if (account.accountType === 'organizer' && event.organizer.toString() !== user.id) {
        return res.status(403).json({ error: 'Organizers can only post stories to their own events.' });
      }

      uploadedMedia = await uploadStoryMedia(req.file.buffer, user.id);
      if (!['image', 'video'].includes(uploadedMedia.resource_type)) {
        await deleteStoryMedia({
          mediaPublicId: uploadedMedia.public_id,
          mediaType: uploadedMedia.resource_type
        });
        uploadedMedia = null;
        return res.status(400).json({ error: 'The uploaded file is not a supported photo or video.' });
      }
      if (uploadedMedia.bytes > maxStoryFileSize) {
        await deleteStoryMedia({
          mediaPublicId: uploadedMedia.public_id,
          mediaType: uploadedMedia.resource_type
        });
        uploadedMedia = null;
        return res.status(413).json({ error: 'Stories must be 25 MB or smaller.' });
      }
      if (uploadedMedia.resource_type === 'video'
        && (!Number.isFinite(uploadedMedia.duration) || uploadedMedia.duration > 30)) {
        await deleteStoryMedia({
          mediaPublicId: uploadedMedia.public_id,
          mediaType: uploadedMedia.resource_type
        });
        uploadedMedia = null;
        return res.status(400).json({ error: 'Story videos must be 30 seconds or shorter.' });
      }

      const story = await Story.create({
        author: user.id,
        event: event.id,
        mediaUrl: uploadedMedia.secure_url,
        mediaPublicId: uploadedMedia.public_id,
        mediaType: uploadedMedia.resource_type,
        durationSeconds: uploadedMedia.duration || null,
        caption,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      });
      storySaved = true;
      await story.populate('author');
      await story.populate('event');

      const followers = (event.followers || []).filter(followerId => followerId.toString() !== user.id);
      for (let index = 0; index < followers.length; index += 20) {
        await Promise.all(followers.slice(index, index + 20).map(async followerId => {
          try {
            await createNotification(
              followerId,
              user.id,
              'event_story',
              `${story.author.fullName} shared a story for "${event.title}"`,
              event.id,
              null,
              story.id
            );
          } catch (error) {
            console.error('Could not notify an event follower about a new story:', {
              eventId: event.id,
              message: error.message
            });
          }
        }));
      }

      await pubsub.publish('NEW_STORY', { newStory: story, eventId: event.id.toString() });
      return res.status(201).json({
        story: {
          id: story.id,
          mediaUrl: story.mediaUrl,
          mediaType: story.mediaType,
          caption: story.caption,
          durationSeconds: story.durationSeconds,
          expiresAt: story.expiresAt,
          createdAt: story.createdAt,
          author: {
            id: story.author.id,
            fullName: story.author.fullName,
            avatar: story.author.avatar,
            accountType: story.author.accountType
          },
          event: { id: event.id, title: event.title }
        }
      });
    } catch (error) {
      console.error('Story upload failed:', error);
      if (uploadedMedia && !storySaved) {
        try {
          await deleteStoryMedia({
            mediaPublicId: uploadedMedia.public_id,
            mediaType: uploadedMedia.resource_type
          });
        } catch (cleanupError) {
          console.error('Could not remove an orphaned story upload:', cleanupError);
        }
      }
      const status = Number.isInteger(error.statusCode) ? error.statusCode : 500;
      const message = status >= 500 ? 'Story upload is temporarily unavailable.' : error.message;
      return res.status(status).json({ error: message });
    }
  });
});

app.get('/push/config', (req, res) => {
  res.json({ enabled: isPushConfigured(), publicKey: getPublicKey() });
});

app.post('/push/subscriptions', async (req, res) => {
  const user = auth(req);
  if (!user) return res.status(401).json({ error: 'Sign in to enable push notifications.' });
  if (!isPushConfigured()) {
    return res.status(503).json({ error: 'Browser push is not configured on the backend yet.' });
  }

  const subscription = req.body || {};
  const endpoint = subscription.endpoint;
  const keys = subscription.keys || {};
  if (!isSupportedPushEndpoint(endpoint)
    || typeof keys.p256dh !== 'string'
    || !/^[A-Za-z0-9_-]{20,}$/.test(keys.p256dh)
    || typeof keys.auth !== 'string'
    || !/^[A-Za-z0-9_-]{10,}$/.test(keys.auth)) {
    return res.status(400).json({ error: 'The browser returned an invalid push subscription.' });
  }

  try {
    await User.updateOne(
      { _id: user.id },
      { $pull: { pushSubscriptions: { endpoint } } }
    );
    const result = await User.updateOne(
      { _id: user.id },
      { $push: { pushSubscriptions: { endpoint, keys, createdAt: new Date() } } }
    );
    if (result.matchedCount === 0) return res.status(404).json({ error: 'User not found.' });
    return res.status(201).json({ enabled: true });
  } catch (error) {
    console.error('Could not save a push subscription:', error);
    return res.status(500).json({ error: 'Could not save this browser’s push subscription.' });
  }
});

app.delete('/push/subscriptions', async (req, res) => {
  const user = auth(req);
  if (!user) return res.status(401).json({ error: 'Sign in to manage push notifications.' });
  const endpoint = req.body && req.body.endpoint;
  if (!isSupportedPushEndpoint(endpoint)) {
    return res.status(400).json({ error: 'The browser returned an invalid push endpoint.' });
  }
  try {
    await User.updateOne(
      { _id: user.id },
      { $pull: { pushSubscriptions: { endpoint } } }
    );
    return res.json({ enabled: false });
  } catch (error) {
    console.error('Could not remove a push subscription:', error);
    return res.status(500).json({ error: 'Could not disable push notifications on this browser.' });
  }
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Create executable schema
const schema = makeExecutableSchema({
  typeDefs,
  resolvers
});

// Initialize Apollo Server
const apolloServer = new ApolloServer({
  schema,
  context: ({ req }) => {
    const user = auth(req);
    return { user };
  },
  formatError: (error) => {
    console.error('GraphQL Error:', error);
    return {
      message: error.message,
      code: error.extensions?.code,
      path: error.path
    };
  },
  plugins: [
    {
      async serverWillStart() {
        console.log('🚀 Apollo Server starting...');
      },
      async drainServer() {
        await serverCleanup.dispose();
      }
    }
  ]
});

// WebSocket server for GraphQL subscriptions
const wsServer = new WebSocketServer({
  server: httpServer,
  path: '/graphql'
});

const serverCleanup = useServer(
  {
    schema,
    context: async (ctx) => {
      // Extract token from connection params
      const token = ctx.connectionParams?.authorization?.replace('Bearer ', '');
      if (token) {
        try {
          const jwt = require('jsonwebtoken');
          const decoded = jwt.verify(token, process.env.JWT_SECRET);
          return { user: { id: decoded.id } };
        } catch (error) {
          return { user: null };
        }
      }
      return { user: null };
    }
  },
  wsServer
);

// Start server
async function startServer() {
  try {
    // Connect to MongoDB
    await connectDB();
    startStoryCleanup();

    // Start Apollo Server
    await apolloServer.start();
    apolloServer.applyMiddleware({ 
      app, 
      path: '/graphql',
      cors: false // We handle CORS above
    });

    const PORT = process.env.PORT || 4000;
    
    httpServer.listen(PORT, () => {
      console.log(`\n🎉 Server ready at http://localhost:${PORT}${apolloServer.graphqlPath}`);
      console.log(`🔌 WebSocket server ready at ws://localhost:${PORT}/graphql`);
      console.log(`📁 File uploads available at http://localhost:${PORT}/uploads`);
      console.log(`\n📚 Available endpoints:`);
      console.log(`   - GraphQL Playground: http://localhost:${PORT}${apolloServer.graphqlPath}`);
      console.log(`   - Health Check: http://localhost:${PORT}/health`);
      console.log(`   - File Upload: http://localhost:${PORT}/upload\n`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await serverCleanup.dispose();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await serverCleanup.dispose();
  process.exit(0);
});

// Start the server
startServer();

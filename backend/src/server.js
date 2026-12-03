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
const path = require('path');
const fs = require('fs');

const connectDB = require('./utils/db');
const auth = require('./middleware/auth');
const typeDefs = require('./graphql/typeDefs');
const { resolvers } = require('./graphql/resolvers');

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

// File upload endpoint
app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const fileUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
  res.json({ url: fileUrl, filename: req.file.filename });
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

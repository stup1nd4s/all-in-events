require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const Event = require('../models/Event');
const Post = require('../models/Post');

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ MongoDB connected');
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    process.exit(1);
  }
};

const seedDatabase = async () => {
  try {
    console.log('🌱 Starting database seed...\n');

    // Clear existing data
    console.log('🧹 Clearing existing data...');
    await User.deleteMany({});
    await Event.deleteMany({});
    await Post.deleteMany({});
    console.log('✅ Existing data cleared\n');

    // Create sample users
    console.log('👥 Creating sample users...');
    const users = await User.create([
      {
        username: 'sarahj',
        email: 'sarah@example.com',
        password: 'password123',
        fullName: 'Sarah Johnson',
        bio: 'Event organizer and community builder. Love bringing people together! 🎉',
        avatar: 'https://i.pravatar.cc/150?img=1'
      },
      {
        username: 'mikec',
        email: 'mike@example.com',
        password: 'password123',
        fullName: 'Mike Chen',
        bio: 'Tech enthusiast and networking pro. Always up for a good meetup!',
        avatar: 'https://i.pravatar.cc/150?img=12'
      },
      {
        username: 'emilyr',
        email: 'emily@example.com',
        password: 'password123',
        fullName: 'Emily Rodriguez',
        bio: 'Fitness lover and wellness advocate. Let\'s stay active together! 💪',
        avatar: 'https://i.pravatar.cc/150?img=5'
      },
      {
        username: 'davidk',
        email: 'david@example.com',
        password: 'password123',
        fullName: 'David Kim',
        bio: 'Foodie and cooking enthusiast. Life is too short for boring meals!',
        avatar: 'https://i.pravatar.cc/150?img=15'
      }
    ]);
    console.log(`✅ Created ${users.length} users\n`);

    // Create sample events
    console.log('📅 Creating sample events...');
    const events = await Event.create([
      {
        title: 'Tech Networking Mixer',
        description: 'Join us for an evening of networking with fellow tech professionals. Meet developers, designers, and entrepreneurs in a casual setting.',
        category: 'tech',
        date: new Date('2026-12-15T18:00:00Z'),
        startTime: '6:00 PM',
        endTime: '9:00 PM',
        location: {
          address: '123 Tech Hub',
          city: 'San Francisco',
          coordinates: { lat: 37.7749, lng: -122.4194 }
        },
        image: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800',
        organizer: users[1]._id,
        totalSpots: 50,
        spotsAvailable: 50,
        price: 'Free',
        status: 'published',
        tags: ['networking', 'developers', 'meetup']
      },
      {
        title: 'Morning Yoga in the Park',
        description: 'Start your day right with a relaxing yoga session in Golden Gate Park. All levels welcome! Bring your own mat.',
        category: 'health',
        date: new Date('2026-12-10T07:00:00Z'),
        startTime: '7:00 AM',
        endTime: '8:30 AM',
        location: {
          address: 'Golden Gate Park',
          city: 'San Francisco',
          coordinates: { lat: 37.7694, lng: -122.4862 }
        },
        image: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=800',
        organizer: users[2]._id,
        totalSpots: 30,
        spotsAvailable: 30,
        price: '$15',
        status: 'published',
        tags: ['yoga', 'wellness', 'morning']
      },
      {
        title: 'Italian Cooking Workshop',
        description: 'Learn to make authentic Italian pasta from scratch! This hands-on workshop covers pasta dough, sauces, and classic techniques.',
        category: 'food',
        date: new Date('2026-12-20T14:00:00Z'),
        startTime: '2:00 PM',
        endTime: '5:00 PM',
        location: {
          address: '456 Culinary Center',
          city: 'San Francisco',
          coordinates: { lat: 37.7849, lng: -122.4094 }
        },
        image: 'https://images.unsplash.com/photo-1556761175-4b46a572b786?w=800',
        organizer: users[3]._id,
        totalSpots: 20,
        spotsAvailable: 20,
        price: '$75',
        status: 'published',
        tags: ['cooking', 'italian', 'workshop']
      },
      {
        title: 'Live Jazz Night',
        description: 'Experience world-class jazz in an intimate setting. Featuring the Mike Johnson Quartet performing classics and originals.',
        category: 'music',
        date: new Date('2026-12-18T20:00:00Z'),
        startTime: '8:00 PM',
        endTime: '11:00 PM',
        location: {
          address: 'Blue Note Jazz Club',
          city: 'San Francisco',
          coordinates: { lat: 37.7899, lng: -122.3994 }
        },
        image: 'https://images.unsplash.com/photo-1415201364774-f6f0bb35f28f?w=800',
        organizer: users[0]._id,
        totalSpots: 100,
        spotsAvailable: 100,
        price: '$25',
        status: 'published',
        tags: ['jazz', 'live music']
      },
      {
        title: 'Startup Pitch Competition',
        description: 'Watch innovative startups pitch their ideas to a panel of investors. Networking session and refreshments included.',
        category: 'business',
        date: new Date('2026-12-22T17:00:00Z'),
        startTime: '5:00 PM',
        endTime: '8:00 PM',
        location: {
          address: 'Innovation Hub',
          city: 'San Francisco',
          coordinates: { lat: 37.7949, lng: -122.3994 }
        },
        image: 'https://images.unsplash.com/photo-1559136555-9303baea8ebd?w=800',
        organizer: users[1]._id,
        totalSpots: 80,
        spotsAvailable: 80,
        price: '$20',
        status: 'published',
        tags: ['startups', 'pitching', 'investors']
      },
      {
        title: 'Photography Walk: Urban Landscapes',
        description: 'Join fellow photographers for a guided walk through the city. Learn composition techniques and discover new perspectives.',
        category: 'arts',
        date: new Date('2026-12-12T09:00:00Z'),
        startTime: '9:00 AM',
        endTime: '12:00 PM',
        location: {
          address: 'Ferry Building',
          city: 'San Francisco',
          coordinates: { lat: 37.7956, lng: -122.3933 }
        },
        image: 'https://images.unsplash.com/photo-1452587925148-ce544e77e70d?w=800',
        organizer: users[0]._id,
        totalSpots: 15,
        spotsAvailable: 15,
        price: 'Free',
        status: 'published',
        tags: ['photography', 'walk', 'outdoors']
      }
    ]);
    console.log(`✅ Created ${events.length} events\n`);

    // Add some RSVPs
    console.log('🎟️ Adding sample RSVPs...');
    events[0].attendees.push(users[0]._id, users[2]._id);
    events[0].spotsAvailable -= 2;
    await events[0].save();

    events[1].attendees.push(users[1]._id, users[3]._id);
    events[1].spotsAvailable -= 2;
    await events[1].save();

    users[0].eventsAttending.push(events[0]._id);
    users[0].eventsCreated.push(events[3]._id, events[5]._id);
    await users[0].save();

    users[1].eventsAttending.push(events[1]._id);
    users[1].eventsCreated.push(events[0]._id, events[4]._id);
    await users[1].save();

    users[2].eventsAttending.push(events[0]._id);
    users[2].eventsCreated.push(events[1]._id);
    await users[2].save();

    users[3].eventsAttending.push(events[1]._id);
    users[3].eventsCreated.push(events[2]._id);
    await users[3].save();

    console.log('✅ RSVPs added\n');

    // Create sample posts
    console.log('📝 Creating sample posts...');
    const posts = await Post.create([
      {
        author: users[0]._id,
        content: 'So excited for the Jazz Night next week! Who else is coming? 🎷🎵',
        event: events[3]._id,
        image: null,
        likes: [users[1]._id, users[2]._id],
        comments: [
          {
            author: users[1]._id,
            content: 'Count me in! Love jazz!',
            createdAt: new Date()
          }
        ]
      },
      {
        author: users[2]._id,
        content: 'Amazing morning yoga session today! Feeling refreshed and ready for the day. 🧘‍♀️ Join us next time!',
        event: events[1]._id,
        image: 'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=800',
        likes: [users[0]._id, users[3]._id],
        comments: []
      },
      {
        author: users[1]._id,
        content: 'Great turnout at last night\'s tech mixer! Made some amazing connections. Thanks to everyone who came out! 🚀',
        event: events[0]._id,
        image: null,
        likes: [users[0]._id],
        comments: [
          {
            author: users[0]._id,
            content: 'Thanks for organizing! It was fantastic.',
            createdAt: new Date()
          }
        ]
      },
      {
        author: users[3]._id,
        content: 'Pro tip: When making pasta, use 100g flour per egg. The dough should feel like your earlobe! 👨‍🍳',
        event: null,
        image: 'https://images.unsplash.com/photo-1621996346565-e3dbc646d9a9?w=800',
        likes: [users[0]._id, users[1]._id, users[2]._id],
        comments: [
          {
            author: users[1]._id,
            content: 'Can\'t wait for the workshop!',
            createdAt: new Date()
          }
        ]
      }
    ]);
    console.log(`✅ Created ${posts.length} posts\n`);

    // Add some follows
    console.log('👥 Creating follower relationships...');
    users[0].following.push(users[1]._id, users[2]._id);
    users[1].followers.push(users[0]._id);
    users[2].followers.push(users[0]._id);
    
    users[1].following.push(users[0]._id, users[3]._id);
    users[0].followers.push(users[1]._id);
    users[3].followers.push(users[1]._id);

    await Promise.all(users.map(u => u.save()));
    console.log('✅ Follower relationships created\n');

    console.log('✨ Database seed completed successfully!\n');
    console.log('📊 Summary:');
    console.log(`   - Users: ${users.length}`);
    console.log(`   - Events: ${events.length}`);
    console.log(`   - Posts: ${posts.length}\n`);
    console.log('🔑 Sample login credentials:');
    console.log('   Email: sarah@example.com');
    console.log('   Password: password123\n');

  } catch (error) {
    console.error('❌ Error seeding database:', error);
  } finally {
    await mongoose.connection.close();
    console.log('👋 Database connection closed');
  }
};

// Run the seed
connectDB().then(() => {
  seedDatabase();
});

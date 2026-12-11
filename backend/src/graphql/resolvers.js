const User = require('../models/User');
const Event = require('../models/Event');
const Post = require('../models/Post');
const Notification = require('../models/Notification');
const Story = require('../models/Story');
const jwt = require('jsonwebtoken');
const { GraphQLScalarType } = require('graphql');
const { PubSub } = require('graphql-subscriptions');
const geocoder = require('../utils/geocode');
const { sendPushToUser } = require('../utils/pushNotifications');

const pubsub = new PubSub();

function hasCoordinates(coordinates) {
  return coordinates
    && Number.isFinite(coordinates.lat)
    && Number.isFinite(coordinates.lng);
}

// Date scalar type
const dateScalar = new GraphQLScalarType({
  name: 'Date',
  description: 'Date custom scalar type',
  serialize(value) {
    return value.getTime();
  },
  parseValue(value) {
    return new Date(value);
  },
  parseLiteral(ast) {
    if (ast.kind === 'IntValue') {
      return new Date(parseInt(ast.value, 10));
    }
    return null;
  },
});

// Helper function to create notification
async function createNotification(recipientId, senderId, type, message, eventId = null, postId = null, storyId = null) {
  const notification = await Notification.create({
    recipient: recipientId,
    sender: senderId,
    type,
    message,
    event: eventId,
    post: postId,
    story: storyId
  });
  
  await notification.populate(['sender', 'event', 'post', 'story']);
  
  // Publish notification for real-time updates
  pubsub.publish('NOTIFICATION_ADDED', {
    notificationAdded: notification,
    userId: recipientId.toString()
  });
  
  if (['event_story', 'story_featured', 'event_update'].includes(type)) {
    try {
      await sendPushToUser(recipientId, {
        title: type === 'story_featured' ? 'Your story was featured' : 'All-In Events',
        body: message,
        url: eventId ? `event-details.html?id=${encodeURIComponent(eventId.toString())}` : '.'
      });
    } catch (error) {
      console.error('Could not send Web Push notification:', {
        recipientId: recipientId.toString(),
        type,
        message: error.message
      });
    }
  }

  return notification;
}

async function requireOrganizer(authUser, action) {
  if (!authUser) throw new Error('Not authenticated');

  const account = await User.findById(authUser.id).select('accountType');
  if (!account || (account.accountType || 'user') !== 'organizer') {
    throw new Error(`Only approved organizers can ${action}`);
  }
}

async function requireOrganizerApprover(authUser) {
  if (!authUser) throw new Error('Not authenticated');

  const approverEmail = (process.env.ORGANIZER_ADMIN_EMAIL || '').trim().toLowerCase();
  if (!approverEmail) {
    throw new Error('Organizer approval is not configured. Set ORGANIZER_ADMIN_EMAIL in the backend environment.');
  }

  const account = await User.findById(authUser.id).select('email');
  if (!account || account.email.toLowerCase() !== approverEmail) {
    throw new Error('Not authorized to manage organizer accounts');
  }
}

const resolvers = {
  Date: dateScalar,

  Query: {
    // User queries
    me: async (_, __, { user }) => {
      if (!user) throw new Error('Not authenticated');
      return await User.findById(user.id)
        .populate('eventsCreated')
        .populate('eventsAttending')
        .populate('notifications')
        .populate('following')
        .populate('followers');
    },

    user: async (_, { id }) => {
      return await User.findById(id)
        .populate('eventsCreated')
        .populate('eventsAttending')
        .populate('following')
        .populate('followers');
    },

    users: async (_, { search }) => {
      const query = search
        ? {
            $or: [
              { username: { $regex: search, $options: 'i' } },
              { fullName: { $regex: search, $options: 'i' } }
            ]
          }
        : {};
      return await User.find(query).limit(20);
    },

    organizerAdminUsers: async (_, __, { user }) => {
      await requireOrganizerApprover(user);
      return User.find({})
        .select('username email fullName accountType organizerRequestStatus createdAt')
        .sort({ createdAt: -1 });
    },

    // Event queries
    events: async (_, { filters = {}, limit = 50, skip = 0 }) => {
      const query = { status: 'published' };
      
      if (filters.category) query.category = filters.category;
      if (filters.search) {
        query.$or = [
          { title: { $regex: filters.search, $options: 'i' } },
          { description: { $regex: filters.search, $options: 'i' } }
        ];
      }
      if (filters.dateFrom) query.date = { $gte: filters.dateFrom };
      if (filters.dateTo) query.date = { ...query.date, $lte: filters.dateTo };
      if (filters.location) {
        query['location.address'] = { $regex: filters.location, $options: 'i' };
      }

      return await Event.find(query)
        .sort({ date: 1, _id: 1 })
        .limit(limit)
        .skip(skip)
        .populate('organizer')
        .populate('attendees');
    },

    event: async (_, { id }) => {
      return await Event.findById(id)
        .populate('organizer')
        .populate('attendees');
    },

    myEvents: async (_, __, { user }) => {
      await requireOrganizer(user, 'manage events');
      return await Event.find({ organizer: user.id })
        .sort({ date: -1 })
        .populate('organizer')
        .populate('attendees');
    },

    attendingEvents: async (_, __, { user }) => {
      if (!user) throw new Error('Not authenticated');
      return await Event.find({ attendees: user.id })
        .sort({ date: 1 })
        .populate('organizer')
        .populate('attendees');
    },

    storiesForEvent: async (_, { eventId, limit = 100, skip = 0 }) => {
      const event = await Event.findById(eventId).select('_id');
      if (!event) throw new Error('Event not found');
      return await Story.find({ event: eventId, expiresAt: { $gt: new Date() } })
        .sort({ featuredAt: -1, createdAt: -1, _id: -1 })
        .limit(Math.min(Math.max(limit, 1), 100))
        .skip(Math.max(skip, 0))
        .populate('author')
        .populate({ path: 'event', populate: 'organizer' })
        .populate('featuredBy');
    },

    // Post queries
    posts: async (_, { limit = 20, skip = 0 }) => {
      return await Post.find()
        .sort({ createdAt: -1 })
        .limit(limit)
        .skip(skip)
        .populate('author')
        .populate('event')
        .populate({ path: 'story', populate: ['author', { path: 'event', populate: 'organizer' }, 'featuredBy'] })
        .populate('likes')
        .populate('comments.author');
    },

    post: async (_, { id }) => {
      return await Post.findById(id)
        .populate('author')
        .populate('event')
        .populate({ path: 'story', populate: ['author', { path: 'event', populate: 'organizer' }, 'featuredBy'] })
        .populate('likes')
        .populate('comments.author');
    },

    userPosts: async (_, { userId }) => {
      return await Post.find({ author: userId })
        .sort({ createdAt: -1 })
        .populate('author')
        .populate('event')
        .populate({ path: 'story', populate: ['author', { path: 'event', populate: 'organizer' }, 'featuredBy'] })
        .populate('likes')
        .populate('comments.author');
    },

    // Notification queries
    notifications: async (_, { limit = 20 }, { user }) => {
      if (!user) throw new Error('Not authenticated');
      return await Notification.find({ recipient: user.id })
        .sort({ createdAt: -1 })
        .limit(limit)
        .populate('sender')
        .populate('event')
        .populate('post')
        .populate('story');
    },

    unreadNotificationsCount: async (_, __, { user }) => {
      if (!user) throw new Error('Not authenticated');
      return await Notification.countDocuments({ recipient: user.id, read: false });
    }
  },

  Mutation: {
    // Auth mutations
    signup: async (_, { username, email, password, fullName, requestOrganizer = false }) => {
      const existingUser = await User.findOne({ $or: [{ email }, { username }] });
      if (existingUser) {
        throw new Error('User already exists with that email or username');
      }

      const user = new User({
        username,
        email,
        password,
        fullName,
        accountType: 'user',
        organizerRequestStatus: requestOrganizer ? 'pending' : 'none'
      });
      const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d'
      });

      await user.save();
      return { token, user };
    },

    requestOrganizerAccess: async (_, __, { user }) => {
      if (!user) throw new Error('Not authenticated');
      const account = await User.findById(user.id);
      if (!account) throw new Error('User not found');
      if ((account.accountType || 'user') === 'organizer') {
        throw new Error('This account is already an organizer');
      }
      if (account.organizerRequestStatus === 'pending') {
        throw new Error('An organizer request is already pending');
      }

      account.organizerRequestStatus = 'pending';
      await account.save();
      return account;
    },

    setUserAccountType: async (_, { userId, accountType }, { user }) => {
      await requireOrganizerApprover(user);
      if (!['user', 'organizer'].includes(accountType)) {
        throw new Error('Account type must be user or organizer');
      }

      const target = await User.findById(userId);
      if (!target) throw new Error('User not found');

      target.accountType = accountType;
      target.organizerRequestStatus = accountType === 'organizer'
        ? 'approved'
        : target.organizerRequestStatus === 'pending' ? 'rejected' : 'none';
      await target.save();
      return target;
    },

    login: async (_, { email, password }) => {
      const user = await User.findOne({ email });
      if (!user) {
        throw new Error('Invalid email or password');
      }

      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        throw new Error('Invalid email or password');
      }

      const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d'
      });

      return { token, user };
    },

    // User mutations
    updateProfile: async (_, { fullName, bio, avatar }, { user }) => {
      if (!user) throw new Error('Not authenticated');
      
      const updates = {};
      if (fullName) updates.fullName = fullName;
      if (bio !== undefined) updates.bio = bio;
      if (avatar) updates.avatar = avatar;

      return await User.findByIdAndUpdate(user.id, updates, { new: true });
    },

    followUser: async (_, { userId }, { user }) => {
      if (!user) throw new Error('Not authenticated');
      if (user.id === userId) throw new Error('Cannot follow yourself');

      const targetUser = await User.findById(userId);
      if (!targetUser) throw new Error('User not found');

      await User.findByIdAndUpdate(user.id, { $addToSet: { following: userId } });
      await User.findByIdAndUpdate(userId, { $addToSet: { followers: user.id } });

      await createNotification(
        userId,
        user.id,
        'new_follower',
        `${(await User.findById(user.id)).fullName} started following you`
      );

      return await User.findById(user.id).populate('following').populate('followers');
    },

    unfollowUser: async (_, { userId }, { user }) => {
      if (!user) throw new Error('Not authenticated');

      await User.findByIdAndUpdate(user.id, { $pull: { following: userId } });
      await User.findByIdAndUpdate(userId, { $pull: { followers: user.id } });

      return await User.findById(user.id).populate('following').populate('followers');
    },

    // Event mutations
    createEvent: async (_, { input }, { user }) => {
      await requireOrganizer(user, 'create events');

      const location = { ...input.location };
      if (!hasCoordinates(location.coordinates)) {
        location.coordinates = await geocoder.geocodeAddress(location.address, location.city);
      }

      const event = await Event.create({
        ...input,
        location,
        organizer: user.id,
        spotsAvailable: input.totalSpots,
        attendees: []
      });

      await User.findByIdAndUpdate(user.id, { $push: { eventsCreated: event.id } });

      return await event.populate('organizer');
    },

    updateEvent: async (_, { id, input }, { user }) => {
      await requireOrganizer(user, 'manage events');

      const event = await Event.findById(id);
      if (!event) throw new Error('Event not found');
      if (event.organizer.toString() !== user.id) {
        throw new Error('Not authorized to update this event');
      }

      const eventInput = { ...input };
      if (input.location) {
        const location = { ...input.location };
        const previousLocation = event.location || {};
        const addressChanged = location.address.trim().toLowerCase()
          !== (previousLocation.address || '').trim().toLowerCase()
          || (location.city || '').trim().toLowerCase()
          !== (previousLocation.city || '').trim().toLowerCase();

        if (!hasCoordinates(location.coordinates)) {
          location.coordinates = addressChanged || !hasCoordinates(previousLocation.coordinates)
            ? await geocoder.geocodeAddress(location.address, location.city)
            : previousLocation.coordinates;
        }
        if (!hasCoordinates(location.coordinates)) location.coordinates = null;
        eventInput.location = location;
      }

      if (eventInput.totalSpots !== undefined) {
        const rsvpCount = (event.attendees || []).length;
        if (eventInput.totalSpots < rsvpCount) {
          throw new Error('Total spots cannot be less than the current RSVP count');
        }
        event.spotsAvailable = eventInput.totalSpots - rsvpCount;
      }

      Object.assign(event, eventInput);
      await event.save();

      const recipients = new Map();
      [...(event.attendees || []), ...(event.followers || [])].forEach(recipientId => {
        const recipientKey = recipientId.toString();
        if (recipientKey !== user.id) recipients.set(recipientKey, recipientId);
      });

      for (const recipientId of recipients.values()) {
        await createNotification(
          recipientId,
          user.id,
          'event_update',
          `Event "${event.title}" has been updated`,
          event.id
        );
      }

      pubsub.publish('EVENT_UPDATED', { eventUpdated: event, eventId: id });

      return await Event.findById(event.id).populate('organizer').populate('attendees');
    },

    deleteEvent: async (_, { id }, { user }) => {
      await requireOrganizer(user, 'manage events');

      const event = await Event.findById(id);
      if (!event) throw new Error('Event not found');
      if (event.organizer.toString() !== user.id) {
        throw new Error('Not authorized to delete this event');
      }

      await Event.findByIdAndDelete(id);
      await User.findByIdAndUpdate(user.id, { $pull: { eventsCreated: id } });

      return true;
    },

    rsvpEvent: async (_, { eventId }, { user }) => {
      if (!user) throw new Error('Not authenticated');

      const event = await Event.findById(eventId);
      if (!event) throw new Error('Event not found');
      if (event.spotsAvailable <= 0) throw new Error('Event is full');
      if (event.attendees.includes(user.id)) throw new Error('Already RSVPed to this event');

      event.attendees.push(user.id);
      event.spotsAvailable -= 1;
      await event.save();

      await User.findByIdAndUpdate(user.id, { $push: { eventsAttending: eventId } });

      await createNotification(
        event.organizer,
        user.id,
        'event_rsvp',
        `${(await User.findById(user.id)).fullName} RSVPed to your event "${event.title}"`,
        eventId
      );

      return await Event.findById(event.id).populate('organizer').populate('attendees');
    },

    cancelRsvp: async (_, { eventId }, { user }) => {
      if (!user) throw new Error('Not authenticated');

      const event = await Event.findById(eventId);
      if (!event) throw new Error('Event not found');
      if (!event.attendees.includes(user.id)) throw new Error('Not RSVPed to this event');

      event.attendees = event.attendees.filter(id => id.toString() !== user.id);
      event.spotsAvailable += 1;
      await event.save();

      await User.findByIdAndUpdate(user.id, { $pull: { eventsAttending: eventId } });

      return await Event.findById(event.id).populate('organizer').populate('attendees');
    },

    followEvent: async (_, { eventId }, { user }) => {
      if (!user) throw new Error('Not authenticated');
      const event = await Event.findOneAndUpdate(
        { _id: eventId, status: 'published' },
        { $addToSet: { followers: user.id } },
        { new: true }
      ).populate('organizer').populate('attendees');
      if (!event) throw new Error('Event not found');
      return event;
    },

    unfollowEvent: async (_, { eventId }, { user }) => {
      if (!user) throw new Error('Not authenticated');
      const event = await Event.findByIdAndUpdate(
        eventId,
        { $pull: { followers: user.id } },
        { new: true }
      ).populate('organizer').populate('attendees');
      if (!event) throw new Error('Event not found');
      return event;
    },

    // Post mutations
    createPost: async (_, { input }, { user }) => {
      await requireOrganizer(user, 'create feed posts');

      const post = await Post.create({
        ...input,
        author: user.id,
        event: input.eventId || null
      });

      await post.populate('author');
      await post.populate('event');

      pubsub.publish('NEW_POST', { newPost: post });

      return post;
    },

    deletePost: async (_, { id }, { user }) => {
      await requireOrganizer(user, 'manage feed posts');

      const post = await Post.findById(id);
      if (!post) throw new Error('Post not found');
      if (post.author.toString() !== user.id) {
        throw new Error('Not authorized to delete this post');
      }

      await Post.findByIdAndDelete(id);
      return true;
    },

    likePost: async (_, { postId }, { user }) => {
      if (!user) throw new Error('Not authenticated');

      const post = await Post.findById(postId);
      if (!post) throw new Error('Post not found');
      if (post.likes.includes(user.id)) throw new Error('Already liked this post');

      post.likes.push(user.id);
      await post.save();

      if (post.author.toString() !== user.id) {
        await createNotification(
          post.author,
          user.id,
          'post_like',
          `${(await User.findById(user.id)).fullName} liked your post`,
          null,
          postId
        );
      }

      return await Post.findById(post.id).populate('author').populate('event').populate('likes').populate('comments.author');
    },

    unlikePost: async (_, { postId }, { user }) => {
      if (!user) throw new Error('Not authenticated');

      const post = await Post.findById(postId);
      if (!post) throw new Error('Post not found');

      post.likes = post.likes.filter(id => id.toString() !== user.id);
      await post.save();

      return await Post.findById(post.id).populate('author').populate('event').populate('likes').populate('comments.author');
    },

    commentOnPost: async (_, { postId, content }, { user }) => {
      if (!user) throw new Error('Not authenticated');

      const post = await Post.findById(postId);
      if (!post) throw new Error('Post not found');

      post.comments.push({
        author: user.id,
        content,
        createdAt: new Date()
      });
      await post.save();

      if (post.author.toString() !== user.id) {
        await createNotification(
          post.author,
          user.id,
          'post_comment',
          `${(await User.findById(user.id)).fullName} commented on your post`,
          null,
          postId
        );
      }

      return await Post.findById(post.id).populate('author').populate('event').populate('likes').populate('comments.author');
    },

    deleteComment: async (_, { postId, commentId }, { user }) => {
      if (!user) throw new Error('Not authenticated');

      const post = await Post.findById(postId);
      if (!post) throw new Error('Post not found');

      const comment = post.comments.id(commentId);
      if (!comment) throw new Error('Comment not found');
      if (comment.author.toString() !== user.id && post.author.toString() !== user.id) {
        throw new Error('Not authorized to delete this comment');
      }

      comment.remove();
      await post.save();

      return await Post.findById(post.id).populate('author').populate('event').populate('likes').populate('comments.author');
    },

    featureStory: async (_, { storyId }, { user }) => {
      await requireOrganizer(user, 'feature event stories');

      const story = await Story.findOne({ _id: storyId, expiresAt: { $gt: new Date() } })
        .populate('event')
        .populate('author');
      if (!story) throw new Error('Story not found or has expired');
      if (story.event.organizer.toString() !== user.id) {
        throw new Error('Only the event organizer can feature this story');
      }
      if (story.featuredAt) throw new Error('This story is already featured');

      story.featuredAt = new Date();
      story.featuredBy = user.id;
      await story.save();

      const post = await Post.create({
        author: user.id,
        content: `Featured a story from ${story.author.fullName} at ${story.event.title}`,
        event: story.event.id,
        story: story.id
      });

      if (story.author.id !== user.id) {
        await createNotification(
          story.author.id,
          user.id,
          'story_featured',
          `Your story was featured by the organizer of "${story.event.title}"`,
          story.event.id,
          post.id,
          story.id
        );
      }

      await post.populate('author');
      await post.populate('event');
      await post.populate({ path: 'story', populate: ['author', { path: 'event', populate: 'organizer' }, 'featuredBy'] });
      pubsub.publish('NEW_POST', { newPost: post });

      return post;
    },

    unfeatureStory: async (_, { storyId }, { user }) => {
      await requireOrganizer(user, 'remove featured stories');

      const story = await Story.findOne({ _id: storyId, expiresAt: { $gt: new Date() } })
        .populate('event');
      if (!story) throw new Error('Story not found or has expired');
      if (story.event.organizer.toString() !== user.id) {
        throw new Error('Only the event organizer can unfeature this story');
      }

      await Post.deleteMany({ story: story.id });
      story.featuredAt = null;
      story.featuredBy = null;
      await story.save();
      return true;
    },

    // Notification mutations
    markNotificationRead: async (_, { id }, { user }) => {
      if (!user) throw new Error('Not authenticated');

      const notification = await Notification.findOneAndUpdate(
        { _id: id, recipient: user.id },
        { read: true },
        { new: true }
      ).populate('sender').populate('event').populate('post').populate('story');

      if (!notification) throw new Error('Notification not found');
      return notification;
    },

    markAllNotificationsRead: async (_, __, { user }) => {
      if (!user) throw new Error('Not authenticated');
      await Notification.updateMany({ recipient: user.id }, { read: true });
      return true;
    },

    deleteNotification: async (_, { id }, { user }) => {
      if (!user) throw new Error('Not authenticated');
      
      const notification = await Notification.findOneAndDelete({ _id: id, recipient: user.id });
      if (!notification) throw new Error('Notification not found');
      
      return true;
    }
  },

  Subscription: {
    notificationAdded: {
      subscribe: (_, { userId }) => pubsub.asyncIterator(['NOTIFICATION_ADDED']),
      resolve: (payload, { userId }) => {
        if (payload.userId === userId) {
          return payload.notificationAdded;
        }
        return null;
      }
    },

    eventUpdated: {
      subscribe: (_, { eventId }) => pubsub.asyncIterator(['EVENT_UPDATED']),
      resolve: (payload, { eventId }) => {
        if (payload.eventId === eventId) {
          return payload.eventUpdated;
        }
        return null;
      }
    },

    newStory: {
      subscribe: (_, { eventId }) => pubsub.asyncIterator(['NEW_STORY']),
      resolve: (payload, { eventId }) => {
        if (payload.eventId === eventId) return payload.newStory;
        return null;
      }
    },

    newPost: {
      subscribe: () => pubsub.asyncIterator(['NEW_POST'])
    }
  },

  // Field resolvers
  User: {
    id: (user) => (user.id || (user._id ? user._id.toString() : null)),
    accountType: (user) => user.accountType || 'user',
    organizerRequestStatus: (user) => user.organizerRequestStatus
      || (user.accountType === 'organizer' ? 'approved' : 'none'),
    isOrganizerApprover: (user, _, { user: authUser }) => {
      const configuredEmail = (process.env.ORGANIZER_ADMIN_EMAIL || '').trim().toLowerCase();
      const userId = user.id || (user._id && user._id.toString());
      return !!configuredEmail
        && !!authUser
        && authUser.id === userId
        && (user.email || '').toLowerCase() === configuredEmail;
    }
  },
  Event: {
    id: (event) => (event.id || (event._id ? event._id.toString() : null)),
    followersCount: (event) => (event.followers || []).length,
    isFollowing: (event, _, { user }) => !!user
      && (event.followers || []).some(follower => follower.toString() === user.id)
  },
  Post: {
    id: (post) => (post.id || (post._id ? post._id.toString() : null)),
    likesCount: (post) => post.likes.length,
    commentsCount: (post) => post.comments.length
  },
  Story: {
    id: (story) => (story.id || (story._id ? story._id.toString() : null))
  },
  Comment: {
    id: (comment) => (comment.id || (comment._id ? comment._id.toString() : null))
  }
};

module.exports = { resolvers, pubsub, createNotification };

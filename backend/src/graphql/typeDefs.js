const { gql } = require('apollo-server-express');

const typeDefs = gql`
  scalar Date

  type User {
    id: ID!
    username: String!
    email: String!
    fullName: String!
    accountType: String!
    organizerRequestStatus: String!
    isOrganizerApprover: Boolean!
    avatar: String
    bio: String
    eventsCreated: [Event!]
    eventsAttending: [Event!]
    following: [User!]
    followers: [User!]
    notifications: [Notification!]
    createdAt: Date!
  }

  type Event {
    id: ID!
    title: String!
    description: String!
    category: String!
    image: String!
    location: Location!
    date: Date!
    startTime: String!
    endTime: String!
    price: String!
    totalSpots: Int!
    spotsAvailable: Int!
    organizer: User!
    attendees: [User!]
    followersCount: Int!
    isFollowing: Boolean!
    tags: [String!]
    status: String!
    distance: Float
    createdAt: Date!
    updatedAt: Date!
  }

  type Location {
    address: String!
    city: String
    coordinates: Coordinates
  }

  type Coordinates {
    lat: Float
    lng: Float
  }

  type Post {
    id: ID!
    author: User!
    content: String!
    event: Event
    story: Story
    image: String
    likes: [User!]
    comments: [Comment!]
    likesCount: Int!
    commentsCount: Int!
    createdAt: Date!
  }

  type Comment {
    id: ID!
    author: User!
    content: String!
    createdAt: Date!
  }

  type Notification {
    id: ID!
    recipient: User!
    sender: User!
    type: String!
    event: Event
    post: Post
    story: Story
    message: String!
    read: Boolean!
    createdAt: Date!
  }

  type Story {
    id: ID!
    author: User!
    event: Event!
    mediaUrl: String!
    mediaType: String!
    caption: String!
    durationSeconds: Float
    featuredAt: Date
    featuredBy: User
    expiresAt: Date!
    createdAt: Date!
  }

  type AuthPayload {
    token: String!
    user: User!
  }

  input LocationInput {
    address: String!
    city: String
    coordinates: CoordinatesInput
  }

  input CoordinatesInput {
    lat: Float!
    lng: Float!
  }

  input CreateEventInput {
    title: String!
    description: String!
    category: String!
    image: String
    location: LocationInput!
    date: Date!
    startTime: String!
    endTime: String!
    price: String
    totalSpots: Int!
    tags: [String!]
  }

  input UpdateEventInput {
    title: String
    description: String
    category: String
    image: String
    location: LocationInput
    date: Date
    startTime: String
    endTime: String
    price: String
    totalSpots: Int
    tags: [String]
    status: String
  }

  input CreatePostInput {
    content: String!
    eventId: ID
    image: String
  }

  input EventFilters {
    category: String
    search: String
    dateFrom: Date
    dateTo: Date
    priceMax: Float
    location: String
  }

  type Query {
    # User queries
    me: User
    user(id: ID!): User
    users(search: String): [User!]!
    organizerAdminUsers: [User!]!

    # Event queries
    events(filters: EventFilters, limit: Int, skip: Int): [Event!]!
    event(id: ID!): Event
    myEvents: [Event!]!
    attendingEvents: [Event!]!
    storiesForEvent(eventId: ID!, limit: Int, skip: Int): [Story!]!

    # Post queries
    posts(limit: Int, skip: Int): [Post!]!
    post(id: ID!): Post
    userPosts(userId: ID!): [Post!]!

    # Notification queries
    notifications(limit: Int): [Notification!]!
    unreadNotificationsCount: Int!
  }

  type Mutation {
    # Auth mutations
    signup(username: String!, email: String!, password: String!, fullName: String!, requestOrganizer: Boolean = false): AuthPayload!
    login(email: String!, password: String!): AuthPayload!
    requestOrganizerAccess: User!
    setUserAccountType(userId: ID!, accountType: String!): User!

    # User mutations
    updateProfile(fullName: String, bio: String, avatar: String): User!
    followUser(userId: ID!): User!
    unfollowUser(userId: ID!): User!

    # Event mutations
    createEvent(input: CreateEventInput!): Event!
    updateEvent(id: ID!, input: UpdateEventInput!): Event!
    deleteEvent(id: ID!): Boolean!
    rsvpEvent(eventId: ID!): Event!
    cancelRsvp(eventId: ID!): Event!
    followEvent(eventId: ID!): Event!
    unfollowEvent(eventId: ID!): Event!

    # Post mutations
    createPost(input: CreatePostInput!): Post!
    deletePost(id: ID!): Boolean!
    likePost(postId: ID!): Post!
    unlikePost(postId: ID!): Post!
    commentOnPost(postId: ID!, content: String!): Post!
    deleteComment(postId: ID!, commentId: ID!): Post!
    featureStory(storyId: ID!): Post!
    unfeatureStory(storyId: ID!): Boolean!

    # Notification mutations
    markNotificationRead(id: ID!): Notification!
    markAllNotificationsRead: Boolean!
    deleteNotification(id: ID!): Boolean!
  }

  type Subscription {
    notificationAdded(userId: ID!): Notification!
    eventUpdated(eventId: ID!): Event!
    newPost: Post!
    newStory(eventId: ID!): Story!
  }
`;

module.exports = typeDefs;

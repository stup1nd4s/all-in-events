const assert = require('node:assert/strict');
const test = require('node:test');
const jwt = require('jsonwebtoken');
const { extendSchema, graphql, parse } = require('graphql');
const { makeExecutableSchema } = require('@graphql-tools/schema');
const Event = require('../src/models/Event');
const Notification = require('../src/models/Notification');
const User = require('../src/models/User');
const geocoder = require('../src/utils/geocode');
const { resolvers } = require('../src/graphql/resolvers');
const typeDefs = require('../src/graphql/typeDefs');

test('event coordinates may be omitted', async () => {
  const schema = extendSchema(
    makeExecutableSchema({ typeDefs, resolvers }),
    parse('extend type Query { coordinatesForTest: Coordinates }')
  );
  const result = await graphql({
    schema,
    source: '{ coordinatesForTest { lat lng } }',
    rootValue: { coordinatesForTest: {} }
  });

  assert.equal(result.errors, undefined);
  assert.deepEqual(
    JSON.parse(JSON.stringify(result.data)),
    { coordinatesForTest: { lat: null, lng: null } }
  );
});

async function withAccountType(accountType, callback) {
  const originalFindById = User.findById;
  User.findById = () => ({
    select: async () => ({ accountType })
  });
  try {
    await callback();
  } finally {
    User.findById = originalFindById;
  }
}

test('signup requests keep the account regular until organizer approval', async () => {
  const originalFindOne = User.findOne;
  const originalSave = User.prototype.save;
  const originalSecret = process.env.JWT_SECRET;
  const originalExpiry = process.env.JWT_EXPIRES_IN;
  User.findOne = async () => null;
  User.prototype.save = async function() { return this; };
  process.env.JWT_SECRET = 'test-secret';
  delete process.env.JWT_EXPIRES_IN;

  try {
    const result = await resolvers.Mutation.signup(null, {
      username: 'test-organizer',
      email: 'test-organizer@example.com',
      password: 'password123',
      fullName: 'Test Organizer',
      requestOrganizer: true
    });

    assert.equal(result.user.accountType, 'user');
    assert.equal(result.user.organizerRequestStatus, 'pending');
    assert.equal(jwt.verify(result.token, 'test-secret').id, result.user.id);
  } finally {
    User.findOne = originalFindOne;
    User.prototype.save = originalSave;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
    if (originalExpiry === undefined) delete process.env.JWT_EXPIRES_IN;
    else process.env.JWT_EXPIRES_IN = originalExpiry;
  }
});

test('regular accounts cannot create events', async () => {
  await withAccountType('user', async () => {
    await assert.rejects(
      resolvers.Mutation.createEvent(null, { input: {} }, { user: { id: 'user-id' } }),
      /Only approved organizers can create events/
    );
  });
});

test('regular accounts cannot list organizer events', async () => {
  await withAccountType('user', async () => {
    await assert.rejects(
      resolvers.Query.myEvents(null, {}, { user: { id: 'user-id' } }),
      /Only approved organizers can manage events/
    );
  });
});

test('approved organizers can create events', async () => {
  const originalFindById = User.findById;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const originalCreate = require('../src/models/Event').create;
  User.findById = () => ({
    select: async () => ({ accountType: 'organizer' })
  });
  User.findByIdAndUpdate = async () => null;
  require('../src/models/Event').create = async input => ({
    id: 'new-event',
    ...input,
    populate: async function() { return this; }
  });

  try {
    const event = await resolvers.Mutation.createEvent(
      null,
      {
        input: {
          title: 'Organizer event',
          totalSpots: 10,
          location: { address: 'Test venue', city: 'Test city', coordinates: { lat: 1, lng: 2 } }
        }
      },
      { user: { id: 'organizer-id' } }
    );
    assert.equal(event.id, 'new-event');
    assert.equal(event.organizer, 'organizer-id');
  } finally {
    User.findById = originalFindById;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
    require('../src/models/Event').create = originalCreate;
  }
});

test('creating an event stores geocoded coordinates', async () => {
  const originalFindById = User.findById;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const originalEventCreate = Event.create;
  const originalGeocodeAddress = geocoder.geocodeAddress;
  let createdInput;
  User.findById = () => ({
    select: async () => ({ accountType: 'organizer' })
  });
  User.findByIdAndUpdate = async () => null;
  Event.create = async input => {
    createdInput = input;
    return { id: 'geocoded-event', ...input, populate: async function() { return this; } };
  };
  geocoder.geocodeAddress = async (address, city) => {
    assert.equal(address, '123 Example Street');
    assert.equal(city, 'Example City');
    return { lat: 10, lng: 20 };
  };

  try {
    await resolvers.Mutation.createEvent(
      null,
      {
        input: {
          title: 'Geocoded event',
          totalSpots: 10,
          location: { address: '123 Example Street', city: 'Example City' }
        }
      },
      { user: { id: 'organizer-id' } }
    );
    assert.deepEqual(createdInput.location.coordinates, { lat: 10, lng: 20 });
  } finally {
    User.findById = originalFindById;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
    Event.create = originalEventCreate;
    geocoder.geocodeAddress = originalGeocodeAddress;
  }
});

test('creating an event without a geocoding match still saves without a pin', async () => {
  const originalFindById = User.findById;
  const originalFindByIdAndUpdate = User.findByIdAndUpdate;
  const originalEventCreate = Event.create;
  const originalGeocodeAddress = geocoder.geocodeAddress;
  let createdInput;
  User.findById = () => ({
    select: async () => ({ accountType: 'organizer' })
  });
  User.findByIdAndUpdate = async () => null;
  Event.create = async input => {
    createdInput = input;
    return { id: 'unmatched-event', ...input, populate: async function() { return this; } };
  };
  geocoder.geocodeAddress = async () => null;

  try {
    await resolvers.Mutation.createEvent(
      null,
      {
        input: {
          title: 'Unmatched event',
          totalSpots: 10,
          location: { address: 'Unlisted venue', city: 'Example City' }
        }
      },
      { user: { id: 'organizer-id' } }
    );
    assert.equal(createdInput.location.coordinates, null);
  } finally {
    User.findById = originalFindById;
    User.findByIdAndUpdate = originalFindByIdAndUpdate;
    Event.create = originalEventCreate;
    geocoder.geocodeAddress = originalGeocodeAddress;
  }
});

test('updating event capacity preserves current RSVPs', async () => {
  const originalFindById = User.findById;
  const originalEventFindById = Event.findById;
  const originalNotificationCreate = Notification.create;
  let eventLookups = 0;
  let saveCount = 0;
  const event = {
    id: 'event-id',
    organizer: { toString: () => 'organizer-id' },
    attendees: ['attendee-one', 'attendee-two'],
    totalSpots: 4,
    spotsAvailable: 2,
    save: async function() { saveCount += 1; }
  };
  User.findById = () => ({
    select: async () => ({ accountType: 'organizer' })
  });
  Event.findById = () => {
    eventLookups += 1;
    if (eventLookups === 1) return event;
    return { populate: () => ({ populate: async () => event }) };
  };
  Notification.create = async () => ({ populate: async () => null });

  try {
    await resolvers.Mutation.updateEvent(
      null,
      { id: 'event-id', input: { totalSpots: 5 } },
      { user: { id: 'organizer-id' } }
    );
    assert.equal(event.totalSpots, 5);
    assert.equal(event.spotsAvailable, 3);
    assert.equal(saveCount, 1);

    Event.findById = () => event;
    await assert.rejects(
      resolvers.Mutation.updateEvent(
        null,
        { id: 'event-id', input: { totalSpots: 1 } },
        { user: { id: 'organizer-id' } }
      ),
      /Total spots cannot be less than the current RSVP count/
    );
    assert.equal(saveCount, 1);
  } finally {
    User.findById = originalFindById;
    Event.findById = originalEventFindById;
    Notification.create = originalNotificationCreate;
  }
});

test('legacy accounts without a role cannot create feed posts', async () => {
  await withAccountType(undefined, async () => {
    await assert.rejects(
      resolvers.Mutation.createPost(null, { input: {} }, { user: { id: 'legacy-user-id' } }),
      /Only approved organizers can create feed posts/
    );
  });
});

test('regular accounts cannot manage organizer roles', async () => {
  const originalFindById = User.findById;
  const originalApproverEmail = process.env.ORGANIZER_ADMIN_EMAIL;
  User.findById = () => ({
    select: async () => ({ email: 'user@example.com' })
  });
  process.env.ORGANIZER_ADMIN_EMAIL = 'approver@example.com';

  try {
    await assert.rejects(
      resolvers.Mutation.setUserAccountType(
        null,
        { userId: 'target-id', accountType: 'organizer' },
        { user: { id: 'user-id' } }
      ),
      /Not authorized to manage organizer accounts/
    );
  } finally {
    User.findById = originalFindById;
    if (originalApproverEmail === undefined) delete process.env.ORGANIZER_ADMIN_EMAIL;
    else process.env.ORGANIZER_ADMIN_EMAIL = originalApproverEmail;
  }
});

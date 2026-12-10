const assert = require('node:assert/strict');
const test = require('node:test');
const jwt = require('jsonwebtoken');
const { extendSchema, graphql, parse } = require('graphql');
const { makeExecutableSchema } = require('@graphql-tools/schema');
const User = require('../src/models/User');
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
      { input: { title: 'Organizer event', totalSpots: 10 } },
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

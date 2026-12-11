const assert = require('node:assert/strict');
const test = require('node:test');
const Event = require('../src/models/Event');
const Story = require('../src/models/Story');
const User = require('../src/models/User');
const { resolvers } = require('../src/graphql/resolvers');

test('event stories query excludes expired stories and caps results', async () => {
  const originalEventFindById = Event.findById;
  const originalStoryFind = Story.find;
  let storyFilter;
  let resultLimit;
  let resultSkip;
  let populateCount = 0;
  const stories = [{ id: 'active-story' }];
  Event.findById = () => ({ select: async () => ({ id: 'event-id' }) });
  Story.find = filter => {
    storyFilter = filter;
    return {
      sort() { return this; },
      limit(value) {
        resultLimit = value;
        return this;
      },
      skip(value) {
        resultSkip = value;
        return this;
      },
      populate() {
        populateCount += 1;
        return populateCount === 3 ? Promise.resolve(stories) : this;
      }
    };
  };

  try {
    const result = await resolvers.Query.storiesForEvent(null, {
      eventId: 'event-id',
      limit: 500,
      skip: 25
    });
    assert.deepEqual(result, stories);
    assert.equal(storyFilter.event, 'event-id');
    assert.ok(storyFilter.expiresAt.$gt instanceof Date);
    assert.equal(resultLimit, 100);
    assert.equal(resultSkip, 25);
  } finally {
    Event.findById = originalEventFindById;
    Story.find = originalStoryFind;
  }
});

test('only the event owner may feature a story', async () => {
  const originalUserFindById = User.findById;
  const originalStoryFindOne = Story.findOne;
  const story = {
    id: 'story-id',
    event: { organizer: { toString: () => 'another-organizer' } },
    author: { fullName: 'Story author' }
  };
  User.findById = () => ({ select: async () => ({ accountType: 'organizer' }) });
  Story.findOne = () => ({
    populate() { return this; },
    then(resolve) { resolve(story); }
  });

  try {
    await assert.rejects(
      resolvers.Mutation.featureStory(null, { storyId: 'story-id' }, { user: { id: 'organizer-id' } }),
      /Only the event organizer can feature this story/
    );
  } finally {
    User.findById = originalUserFindById;
    Story.findOne = originalStoryFindOne;
  }
});

test('following an event adds the user to the explicit follower list', async () => {
  const originalFindOneAndUpdate = Event.findOneAndUpdate;
  const event = { id: 'event-id', followers: ['user-id'] };
  let update;
  Event.findOneAndUpdate = (filter, changes) => {
    update = { filter, changes };
    return {
      populate() { return this; },
      then(resolve) { resolve(event); }
    };
  };

  try {
    const result = await resolvers.Mutation.followEvent(
      null,
      { eventId: 'event-id' },
      { user: { id: 'user-id' } }
    );
    assert.equal(result, event);
    assert.deepEqual(update.filter, { _id: 'event-id', status: 'published' });
    assert.deepEqual(update.changes, { $addToSet: { followers: 'user-id' } });
  } finally {
    Event.findOneAndUpdate = originalFindOneAndUpdate;
  }
});

const Post = require('../models/Post');
const Story = require('../models/Story');
const { deleteStoryMedia } = require('./mediaStorage');

async function cleanupExpiredStories() {
  const expiredStories = await Story.find({ expiresAt: { $lte: new Date() } }).limit(100);

  for (const story of expiredStories) {
    try {
      await deleteStoryMedia(story);
    } catch (error) {
      console.error('Could not delete expired story media:', {
        storyId: story.id,
        message: error.message
      });
      continue;
    }

    await Post.deleteMany({ story: story.id });
    await Story.deleteOne({ _id: story.id });
  }
}

function startStoryCleanup() {
  const runCleanup = () => {
    cleanupExpiredStories().catch(error => {
      console.error('Expired story cleanup failed:', error);
    });
  };

  runCleanup();
  const interval = setInterval(runCleanup, 15 * 60 * 1000);
  if (typeof interval.unref === 'function') interval.unref();
}

module.exports = { cleanupExpiredStories, startStoryCleanup };

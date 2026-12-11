const webPush = require('web-push');
const User = require('../models/User');

function isPushConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);
}

function getPublicKey() {
  return isPushConfigured() ? process.env.VAPID_PUBLIC_KEY : null;
}

async function sendPushToUser(recipientId, notification) {
  if (!isPushConfigured()) return;

  webPush.setVapidDetails(
    process.env.VAPID_SUBJECT,
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  const user = await User.findById(recipientId).select('pushSubscriptions');
  if (!user || !user.pushSubscriptions || user.pushSubscriptions.length === 0) return;

  await Promise.all(user.pushSubscriptions.map(async subscription => {
    try {
      await webPush.sendNotification(
        { endpoint: subscription.endpoint, keys: subscription.keys },
        JSON.stringify(notification)
      );
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await User.updateOne(
          { _id: recipientId },
          { $pull: { pushSubscriptions: { endpoint: subscription.endpoint } } }
        );
        return;
      }

      console.error('Web Push delivery failed:', {
        recipientId: recipientId.toString(),
        statusCode: error.statusCode || null,
        message: error.message
      });
    }
  }));
}

module.exports = { isPushConfigured, getPublicKey, sendPushToUser };

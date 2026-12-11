const crypto = require('crypto');
const cloudinary = require('cloudinary').v2;

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME
    && process.env.CLOUDINARY_API_KEY
    && process.env.CLOUDINARY_API_SECRET
  );
}

function configureCloudinary() {
  if (!isCloudinaryConfigured()) {
    const error = new Error('Story uploads are not configured. Set the Cloudinary environment variables.');
    error.statusCode = 503;
    throw error;
  }

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
}

function uploadStoryMedia(buffer, userId) {
  configureCloudinary();

  return new Promise((resolve, reject) => {
    const upload = cloudinary.uploader.upload_stream({
      resource_type: 'auto',
      folder: 'all-in-events/stories',
      public_id: `${userId}/${crypto.randomUUID()}`,
      overwrite: false,
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov', 'webm']
    }, (error, result) => {
      if (error) {
        reject(error);
        return;
      }
      if (!result || !result.secure_url || !result.public_id) {
        reject(new Error('Cloudinary returned an incomplete upload result.'));
        return;
      }
      resolve(result);
    });

    upload.end(buffer);
  });
}

async function deleteStoryMedia(story) {
  configureCloudinary();
  const result = await cloudinary.uploader.destroy(story.mediaPublicId, {
    resource_type: story.mediaType,
    invalidate: true
  });
  if (!result || !['ok', 'not found'].includes(result.result)) {
    throw new Error(`Cloudinary did not delete expired story media (${result && result.result || 'unknown result'}).`);
  }
}

module.exports = {
  isCloudinaryConfigured,
  uploadStoryMedia,
  deleteStoryMedia
};

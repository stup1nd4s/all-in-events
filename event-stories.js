async function renderEventStoryPanel(event, mount, options = {}) {
    if (!event || !mount) return;
    const eventId = event.id || event._id;
    mount.replaceChildren();

    const panel = document.createElement('div');
    panel.className = 'event-story-panel';
    const heading = document.createElement(options.compact ? 'h3' : 'h2');
    heading.className = 'event-story-title';
    heading.textContent = event.title || 'Event stories';
    panel.appendChild(heading);

    const location = event.location || {};
    const locationLine = document.createElement('p');
    locationLine.className = 'event-story-location';
    locationLine.textContent = [location.address, location.city].filter(Boolean).join(', ');
    if (locationLine.textContent) panel.appendChild(locationLine);

    if (eventId) {
        const eventLink = document.createElement('a');
        eventLink.className = 'event-story-event-link';
        eventLink.href = `event-details.html?id=${encodeURIComponent(eventId)}`;
        eventLink.textContent = 'View event details';
        panel.appendChild(eventLink);
    }

    const status = document.createElement('p');
    status.className = 'event-story-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    panel.appendChild(status);

    const controls = document.createElement('div');
    controls.className = 'event-story-controls';
    panel.appendChild(controls);

    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
    if (user && eventId) {
        const followButton = document.createElement('button');
        followButton.type = 'button';
        followButton.className = 'event-story-action';
        const setFollowLabel = () => {
            followButton.textContent = event.isFollowing
                ? `Following · ${event.followersCount || 0}`
                : `Follow event · ${event.followersCount || 0}`;
        };
        setFollowLabel();
        followButton.addEventListener('click', async () => {
            followButton.disabled = true;
            try {
                const updated = event.isFollowing
                    ? await unfollowEvent(eventId)
                    : await followEvent(eventId);
                event.isFollowing = updated.isFollowing;
                event.followersCount = updated.followersCount;
                setFollowLabel();
            } catch (error) {
                status.textContent = error.message;
            } finally {
                followButton.disabled = false;
            }
        });
        controls.appendChild(followButton);

        if (typeof toggleEventPushNotifications === 'function') {
            const pushButton = document.createElement('button');
            pushButton.type = 'button';
            pushButton.className = 'event-story-action event-story-action-secondary';
            pushButton.textContent = 'Enable push alerts';
            if ('serviceWorker' in navigator && 'PushManager' in window) {
                navigator.serviceWorker.getRegistration().then(async registration => {
                    if (!registration) return;
                    const subscription = await registration.pushManager.getSubscription();
                    if (subscription) pushButton.textContent = 'Disable push alerts';
                }).catch(error => console.error('Could not inspect push subscription:', error));
            }
            pushButton.addEventListener('click', () => toggleEventPushNotifications(pushButton, status));
            controls.appendChild(pushButton);
        }

        const uploadForm = document.createElement('form');
        uploadForm.className = 'event-story-upload';
        uploadForm.innerHTML = `
            <label>
                <span>Share a story for this event</span>
                <input type="file" name="storyFile" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" required>
            </label>
            <label>
                <span>Caption (optional)</span>
                <textarea name="caption" maxlength="300" rows="2" placeholder="Add a caption"></textarea>
            </label>
            <p class="event-story-upload-note">Photos or videos up to 25 MB; videos up to 30 seconds. Stories disappear after 24 hours.</p>
            <button type="submit" class="event-story-action">Share story</button>
        `;
        uploadForm.addEventListener('submit', async submitEvent => {
            submitEvent.preventDefault();
            const fileInput = uploadForm.elements.storyFile;
            const file = fileInput.files && fileInput.files[0];
            if (!file) return;
            if (file.size > 25 * 1024 * 1024) {
                status.textContent = 'Stories must be 25 MB or smaller.';
                return;
            }
            const allowedTypes = new Set([
                'image/jpeg', 'image/png', 'image/webp',
                'video/mp4', 'video/quicktime', 'video/webm'
            ]);
            if (!allowedTypes.has(file.type)) {
                status.textContent = 'Choose a photo or video file.';
                return;
            }

            const submitButton = uploadForm.querySelector('button[type="submit"]');
            submitButton.disabled = true;
            status.textContent = 'Uploading story...';
            try {
                await uploadEventStory(eventId, file, uploadForm.elements.caption.value.trim());
                await renderEventStoryPanel(event, mount, options);
            } catch (error) {
                status.textContent = error.message;
            } finally {
                submitButton.disabled = false;
            }
        });
        panel.appendChild(uploadForm);
    } else {
        const signInButton = document.createElement('button');
        signInButton.type = 'button';
        signInButton.className = 'event-story-action';
        signInButton.textContent = 'Sign in to follow or share a story';
        signInButton.addEventListener('click', () => {
            if (typeof showAuthModal === 'function') showAuthModal();
        });
        controls.appendChild(signInButton);
    }

    const storyList = document.createElement('div');
    storyList.className = 'event-story-list';
    storyList.textContent = 'Loading stories...';
    panel.appendChild(storyList);
    mount.appendChild(panel);

    try {
        const stories = await fetchEventStories(eventId);
        storyList.replaceChildren();
        if (!stories || stories.length === 0) {
            storyList.textContent = 'No active stories for this event yet.';
            return;
        }

        stories.forEach(story => storyList.appendChild(createEventStoryCard(story, event, status, options)));
    } catch (error) {
        storyList.textContent = `Stories could not be loaded: ${error.message}`;
    }
}

function createEventStoryCard(story, event, status, options) {
    const card = document.createElement('article');
    card.className = 'event-story-card';

    const media = story.mediaType === 'video'
        ? document.createElement('video')
        : document.createElement('img');
    media.className = 'event-story-media';
    media.src = story.mediaUrl;
    if (story.mediaType === 'video') {
        media.controls = true;
        media.playsInline = true;
        media.preload = 'metadata';
        media.setAttribute('aria-label', `Story video from ${story.author.fullName}`);
    } else {
        media.alt = `Story photo from ${story.author.fullName}`;
        media.loading = 'lazy';
    }
    card.appendChild(media);

    const details = document.createElement('div');
    details.className = 'event-story-card-details';
    const author = document.createElement('strong');
    author.textContent = story.author.fullName || 'Event attendee';
    details.appendChild(author);
    const posted = document.createElement('span');
    posted.textContent = ` · ${formatStoryAge(story.createdAt)}`;
    details.appendChild(posted);

    if (story.caption) {
        const caption = document.createElement('p');
        caption.textContent = story.caption;
        details.appendChild(caption);
    }
    if (story.featuredAt && story.featuredBy) {
        const attribution = document.createElement('p');
        attribution.className = 'event-story-featured-label';
        attribution.textContent = `Featured by ${story.featuredBy.fullName}`;
        details.appendChild(attribution);
    }

    const user = typeof getCurrentUser === 'function' ? getCurrentUser() : null;
    const organizerId = event.organizer && event.organizer.id;
    if (user && user.accountType === 'organizer' && organizerId === user.id) {
        const featureButton = document.createElement('button');
        featureButton.type = 'button';
        featureButton.className = 'event-story-action event-story-feature-button';
        featureButton.textContent = story.featuredAt ? 'Remove from feed' : 'Feature in feed';
        featureButton.addEventListener('click', async () => {
            featureButton.disabled = true;
            try {
                if (story.featuredAt) await unfeatureEventStory(story.id);
                else await featureEventStory(story.id);
                await renderEventStoryPanel(event, card.parentElement.parentElement, options);
            } catch (error) {
                status.textContent = error.message;
                featureButton.disabled = false;
            }
        });
        details.appendChild(featureButton);
    }

    card.appendChild(details);
    return card;
}

function formatStoryAge(value) {
    const date = new Date(value);
    const elapsedMinutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
    if (elapsedMinutes < 60) return `${elapsedMinutes}m ago`;
    const elapsedHours = Math.floor(elapsedMinutes / 60);
    if (elapsedHours < 24) return `${elapsedHours}h ago`;
    return date.toLocaleDateString();
}

// Feed page JavaScript - loads posts from the GraphQL backend

const heartIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
const commentIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
const chevronDown = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>';
const chevronUp = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"/></svg>';

let allFeedPosts = [];
let activeFeedFilter = 'all';

onAuthSuccess = () => window.location.reload();

document.addEventListener('DOMContentLoaded', async function() {
    const container = document.getElementById('feedPosts');
    const composer = document.getElementById('postComposer');
    const composerStatus = document.getElementById('postComposerStatus');

    setupFeedFilters(container);

    if (isLoggedIn()) {
        try {
            const user = await refreshCurrentUser();
            if (user && user.accountType === 'organizer') {
                composer.classList.remove('hidden');
            }
        } catch (err) {
            console.error('Failed to load account permissions:', err);
        }
    }

    if (composer) {
        composer.addEventListener('submit', async event => {
            event.preventDefault();
            const submitButton = composer.querySelector('button[type="submit"]');
            submitButton.disabled = true;
            composerStatus.textContent = '';
            try {
                const user = await refreshCurrentUser();
                if (!user || user.accountType !== 'organizer') {
                    throw new Error('Only approved organizers can publish feed posts.');
                }
                await createFeedPost({
                    content: document.getElementById('postContent').value.trim(),
                    image: document.getElementById('postImage').value.trim() || null
                });
                composer.reset();
                composerStatus.textContent = 'Your post is live.';
                await loadFeed(container);
            } catch (err) {
                composerStatus.textContent = err.message;
            } finally {
                submitButton.disabled = false;
            }
        });
    }

    await loadFeed(container);
});

function setupFeedFilters(container) {
    document.querySelectorAll('[data-feed-filter]').forEach(button => {
        button.addEventListener('click', () => {
            activeFeedFilter = button.dataset.feedFilter;
            document.querySelectorAll('[data-feed-filter]').forEach(filterButton => {
                const isActive = filterButton === button;
                filterButton.classList.toggle('active', isActive);
                filterButton.setAttribute('aria-pressed', String(isActive));
            });
            renderPosts(allFeedPosts, container);
        });
    });
}

async function loadFeed(container) {
    try {
        allFeedPosts = await fetchPosts(30);
        renderFeedOverview(allFeedPosts);
        renderPosts(allFeedPosts, container);
    } catch (err) {
        allFeedPosts = [];
        renderFeedOverview(allFeedPosts);
        const count = document.getElementById('feedCount');
        if (count) count.textContent = 'Feed unavailable';
        container.innerHTML = `<div class="feed-posts-loading">Could not load feed.<br><small>${escapeHtml(err.message)}</small></div>`;
        console.error('Failed to load posts:', err);
    }
}

function renderFeedOverview(posts) {
    const feedPosts = Array.isArray(posts) ? posts : [];
    const eventPosts = feedPosts.filter(post => post.event).length;
    const postCount = document.getElementById('feedPostCount');
    const eventCount = document.getElementById('feedEventCount');
    const noteCount = document.getElementById('feedNoteCount');

    if (postCount) postCount.textContent = feedPosts.length;
    if (eventCount) eventCount.textContent = eventPosts;
    if (noteCount) noteCount.textContent = feedPosts.length - eventPosts;

    const hostsContainer = document.getElementById('activeHostsList');
    if (!hostsContainer) return;

    const hosts = new Map();
    feedPosts.forEach(post => {
        const author = post.author;
        if (!author || author.accountType !== 'organizer') return;

        const id = author.id || author.fullName;
        if (!id) return;

        const host = hosts.get(id) || { author, postCount: 0 };
        host.postCount += 1;
        hosts.set(id, host);
    });

    const activeHosts = Array.from(hosts.values())
        .sort((a, b) => b.postCount - a.postCount ||
            String(a.author.fullName || '').localeCompare(String(b.author.fullName || '')))
        .slice(0, 5);

    if (activeHosts.length === 0) {
        hostsContainer.innerHTML = '<p class="feed-sidebar-empty">No organizer updates in this feed yet.</p>';
        return;
    }

    hostsContainer.innerHTML = activeHosts.map(({ author, postCount: count }) => {
        const name = author.fullName || 'Event organizer';
        const initial = name.charAt(0).toUpperCase();
        const avatar = author.avatar
            ? `<img src="${escapeHtml(author.avatar)}" alt="" loading="lazy">`
            : `<span>${escapeHtml(initial)}</span>`;
        const updateLabel = count === 1 ? 'update' : 'updates';

        return `
            <div class="active-host">
                <div class="active-host-avatar">${avatar}</div>
                <div class="active-host-info">
                    <strong>${escapeHtml(name)}</strong>
                    <span>${count} ${updateLabel}</span>
                </div>
            </div>
        `;
    }).join('');
}

function renderPosts(posts, container) {
    const feedPosts = Array.isArray(posts) ? posts : [];
    const visiblePosts = feedPosts.filter(post => {
        if (activeFeedFilter === 'events') return !!post.event;
        if (activeFeedFilter === 'notes') return !post.event;
        return true;
    });

    const count = document.getElementById('feedCount');
    if (count) {
        const visibleLabel = `${visiblePosts.length} ${visiblePosts.length === 1 ? 'update' : 'updates'}`;
        count.textContent = activeFeedFilter === 'all'
            ? visibleLabel
            : `${visibleLabel} · ${feedPosts.length} total`;
    }

    if (feedPosts.length === 0) {
        container.innerHTML = '<div class="feed-posts-loading">No updates yet. Check back soon for news from event organizers.</div>';
        return;
    }

    if (visiblePosts.length === 0) {
        const emptyMessage = activeFeedFilter === 'events'
            ? 'No event updates in this feed yet.'
            : 'No community notes in this feed yet.';
        container.innerHTML = `<div class="feed-posts-loading">${emptyMessage}</div>`;
        return;
    }

    container.innerHTML = '';
    visiblePosts.forEach(post => {
        const author = post.author || {};
        const name = author.fullName || 'Event organizer';
        const initial = name.charAt(0).toUpperCase();
        const authorAvatar = author.avatar
            ? `<img src="${escapeHtml(author.avatar)}" alt="" loading="lazy">`
            : `<span>${escapeHtml(initial)}</span>`;
        const time = timeAgo(post.createdAt);
        const postType = post.event ? 'Event update' : 'Community note';
        const likesCount = Number.isFinite(post.likesCount) ? post.likesCount : (post.likes || []).length;
        const commentsCount = Number.isFinite(post.commentsCount)
            ? post.commentsCount
            : (post.comments || []).length;
        const commentsLabel = commentsCount > 0 ? `Comments (${commentsCount})` : 'Comments';
        const eventCard = post.event ? renderPostEvent(post.event) : '';
        const storyCard = post.story ? renderFeaturedStory(post.story, post.id) : '';

        const el = document.createElement('article');
        el.className = 'feed-post';
        el.innerHTML = `
            <div class="post-header">
                <div class="post-avatar">${authorAvatar}</div>
                <div class="post-info">
                    <p class="post-author">${escapeHtml(name)}</p>
                    <p class="post-time">${escapeHtml(time)}</p>
                </div>
                <span class="post-kind-badge">${postType}</span>
            </div>
            <p class="post-content">${escapeHtml(post.content)}</p>
            ${post.image ? `<img src="${escapeHtml(post.image)}" alt="Photo shared by ${escapeHtml(name)}" class="post-image" loading="lazy">` : ''}
            ${storyCard}
            ${eventCard}
            <div class="post-actions">
                <button class="post-action like-btn" type="button" data-post-id="${escapeHtml(post.id)}" aria-pressed="false" aria-label="Like this update">
                    ${heartIcon}
                    <span class="like-count">${likesCount}</span>
                </button>
                <button class="post-action toggle-comments" type="button" data-post-id="${escapeHtml(post.id)}" aria-expanded="false">
                    ${commentIcon}
                    <span class="comments-label">${commentsLabel}</span>
                    ${chevronDown}
                </button>
            </div>
            <div class="post-comments" data-comments-for="${escapeHtml(post.id)}">
                ${renderComments(post.comments)}
                <div class="comment-form">
                    <label class="sr-only" for="comment-${escapeHtml(post.id)}">Write a comment</label>
                    <input id="comment-${escapeHtml(post.id)}" type="text" class="comment-input" placeholder="Write a comment..." maxlength="500">
                    <button class="comment-submit" type="button">Post</button>
                </div>
            </div>
        `;

        const likeBtn = el.querySelector('.like-btn');
        let likedByMe = isPostLikedByMe(post);
        if (likedByMe) {
            likeBtn.classList.add('liked');
            likeBtn.setAttribute('aria-pressed', 'true');
            likeBtn.setAttribute('aria-label', 'Unlike this update');
        }
        likeBtn.addEventListener('click', async () => {
            if (!isLoggedIn()) {
                alert('Sign in to like posts!');
                showAuthModal();
                return;
            }
            likeBtn.disabled = true;
            try {
                const result = likedByMe ? await unlikePost(post.id) : await likePost(post.id);
                likedByMe = !likedByMe;
                likeBtn.classList.toggle('liked', likedByMe);
                likeBtn.setAttribute('aria-pressed', String(likedByMe));
                likeBtn.setAttribute('aria-label', likedByMe ? 'Unlike this update' : 'Like this update');
                likeBtn.querySelector('.like-count').textContent = result.likesCount;
            } catch (err) {
                alert(err.message);
            } finally {
                likeBtn.disabled = false;
            }
        });

        const removeFeatureButton = el.querySelector('.featured-story-remove');
        if (removeFeatureButton) {
            removeFeatureButton.addEventListener('click', async () => {
                removeFeatureButton.disabled = true;
                try {
                    await unfeatureEventStory(removeFeatureButton.dataset.storyId);
                    await loadFeed(container);
                } catch (error) {
                    alert(error.message);
                    removeFeatureButton.disabled = false;
                }
            });
        }

        const toggleBtn = el.querySelector('.toggle-comments');
        const commentsPanel = el.querySelector('.post-comments');
        commentsPanel.style.display = 'none';
        toggleBtn.addEventListener('click', () => {
            const isHidden = commentsPanel.style.display === 'none';
            commentsPanel.style.display = isHidden ? 'block' : 'none';
            toggleBtn.setAttribute('aria-expanded', String(isHidden));
            toggleBtn.innerHTML = `${commentIcon} <span class="comments-label">${escapeHtml(commentsLabel)}</span> ${isHidden ? chevronUp : chevronDown}`;
            if (isHidden) commentsPanel.querySelector('.comment-input').focus();
        });

        const form = el.querySelector('.comment-form');
        const input = form.querySelector('.comment-input');
        const submitBtn = form.querySelector('.comment-submit');

        const submitComment = async () => {
            const text = input.value.trim();
            if (!text) return;
            if (!isLoggedIn()) {
                alert('Sign in to comment!');
                showAuthModal();
                return;
            }
            submitBtn.disabled = true;
            input.disabled = true;
            try {
                const updated = await commentOnPost(post.id, text);
                renderCommentList(commentsPanel, updated.comments);
                updateCommentsBadge(el, updated.commentsCount);
                input.value = '';
            } catch (err) {
                alert(err.message);
            } finally {
                submitBtn.disabled = false;
                input.disabled = false;
                input.focus();
            }
        };

        submitBtn.addEventListener('click', submitComment);
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                submitComment();
            }
        });

        container.appendChild(el);
    });
}

function renderFeaturedStory(story, postId) {
    const media = story.mediaType === 'video'
        ? `<video src="${escapeHtml(story.mediaUrl)}" class="featured-story-media" controls playsinline preload="metadata"></video>`
        : `<img src="${escapeHtml(story.mediaUrl)}" alt="Story shared by ${escapeHtml(story.author.fullName)}" class="featured-story-media" loading="lazy">`;
    const attribution = story.featuredBy
        ? `<p class="featured-story-attribution">Featured by ${escapeHtml(story.featuredBy.fullName)} · Original story by ${escapeHtml(story.author.fullName)}</p>`
        : `<p class="featured-story-attribution">Original story by ${escapeHtml(story.author.fullName)}</p>`;
    const user = getCurrentUser();
    const canUnfeature = user
        && user.accountType === 'organizer'
        && story.event
        && story.event.organizer
        && story.event.organizer.id === user.id;
    const unfeatureControl = canUnfeature
        ? `<button class="featured-story-remove" type="button" data-story-id="${escapeHtml(story.id)}" data-post-id="${escapeHtml(postId)}">Remove feature</button>`
        : '';
    return `
        <div class="featured-story-card">
            ${media}
            ${story.caption ? `<p class="featured-story-caption">${escapeHtml(story.caption)}</p>` : ''}
            ${attribution}
            ${unfeatureControl}
        </div>
    `;
}

function renderPostEvent(event) {
    const date = event.date ? formatEventDate(event.date) : '';
    const location = event.location
        ? [event.location.city, event.location.address].filter(Boolean).join(' · ')
        : '';
    const metadata = [date, event.startTime].filter(Boolean).join(' · ');
    const image = event.image
        ? `<img src="${escapeHtml(event.image)}" alt="" loading="lazy">`
        : '';
    const eventUrl = `event-details.html?id=${encodeURIComponent(String(event.id))}`;

    return `
        <a class="feed-event-card" href="${escapeHtml(eventUrl)}">
            <div class="feed-event-image">${image}</div>
            <div class="feed-event-details">
                <span class="feed-event-eyebrow">From an event</span>
                <h2>${escapeHtml(event.title)}</h2>
                ${metadata ? `<p>${escapeHtml(metadata)}</p>` : ''}
                ${location ? `<p>${escapeHtml(location)}</p>` : ''}
            </div>
            <span class="feed-event-arrow" aria-hidden="true">↗</span>
        </a>
    `;
}

function renderComments(comments) {
    if (!comments || comments.length === 0) {
        return '<p class="comments-empty">No comments yet. Start the conversation!</p>';
    }
    return comments.map(comment => {
        const name = comment.author && comment.author.fullName ? comment.author.fullName : 'Community member';
        return `
            <div class="comment-item">
                <div class="comment-avatar">${escapeHtml(name.charAt(0).toUpperCase())}</div>
                <div class="comment-body">
                    <p class="comment-author">${escapeHtml(name)}</p>
                    <p class="comment-text">${escapeHtml(comment.content)}</p>
                    <span class="comment-time">${escapeHtml(timeAgo(comment.createdAt))}</span>
                </div>
            </div>
        `;
    }).join('');
}

function renderCommentList(panel, comments) {
    const form = panel.querySelector('.comment-form');
    panel.innerHTML = '';
    panel.insertAdjacentHTML('afterbegin', renderComments(comments));
    panel.appendChild(form);
}

function updateCommentsBadge(postEl, count) {
    const label = postEl.querySelector('.toggle-comments .comments-label');
    if (label) label.textContent = count > 0 ? `Comments (${count})` : 'Comments';
}

function isPostLikedByMe(post) {
    const me = getCurrentUser();
    return !!(me && post.likes && post.likes.some(like => like.id === me.id));
}

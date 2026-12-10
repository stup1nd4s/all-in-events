// Feed page JavaScript - loads posts from the GraphQL backend

const heartIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>';
const commentIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
const chevronDown = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>';
const chevronUp = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="18 15 12 9 6 15"/></svg>';

onAuthSuccess = () => window.location.reload();

document.addEventListener('DOMContentLoaded', async function() {
    const container = document.getElementById('feedPosts');
    const composer = document.getElementById('postComposer');
    const composerStatus = document.getElementById('postComposerStatus');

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

async function loadFeed(container) {
    try {
        const posts = await fetchPosts(30);
        renderPosts(posts, container);
    } catch (err) {
        container.innerHTML = `<div class="feed-posts-loading">Could not load feed.<br><small>${escapeHtml(err.message)}</small></div>`;
        console.error('Failed to load posts:', err);
    }
}

function renderPosts(posts, container) {
    container.innerHTML = '';

    if (!posts || posts.length === 0) {
        container.innerHTML = '<div class="feed-posts-loading">No posts yet. Be the first to share something!</div>';
        return;
    }

    posts.forEach(post => {
        const author = post.author ? post.author.fullName : 'Unknown';
        const initial = author.charAt(0).toUpperCase();
        const time = timeAgo(post.createdAt);
        const eventTag = post.event
            ? `<button class="post-event-tag">🎉 ${escapeHtml(post.event.title)}</button>`
            : '';

        const el = document.createElement('div');
        el.className = 'feed-post';
        el.innerHTML = `
            <div class="post-header">
                <div class="post-avatar">${escapeHtml(initial)}</div>
                <div class="post-info">
                    <p class="post-author">${escapeHtml(author)}</p>
                    <p class="post-time">${time}</p>
                    ${eventTag}
                </div>
            </div>
            <p class="post-content">${escapeHtml(post.content)}</p>
            ${post.image ? `<img src="${escapeHtml(post.image)}" alt="Post" class="post-image" loading="lazy">` : ''}
            <div class="post-actions">
                <button class="post-action like-btn" data-post-id="${post.id}">
                    ${heartIcon}
                    <span class="like-count">${post.likesCount}</span>
                </button>
                <button class="post-action toggle-comments" data-post-id="${post.id}">
                    ${commentIcon}
                    <span class="comments-label">Comments</span>
                    ${chevronDown}
                </button>
            </div>

            <div class="post-comments" data-comments-for="${post.id}">
                ${renderComments(post.comments)}
                <div class="comment-form">
                    <input type="text" class="comment-input" placeholder="Write a comment..." maxlength="500">
                    <button class="comment-submit" type="button">Post</button>
                </div>
            </div>
        `;

        // ---- Like button ----
        const likeBtn = el.querySelector('.like-btn');
        let likedByMe = isPostLikedByMe(post);
        if (likedByMe) likeBtn.classList.add('liked');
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
                likeBtn.querySelector('.like-count').textContent = result.likesCount;
            } catch (err) {
                alert(err.message);
            } finally {
                likeBtn.disabled = false;
            }
        });

        // ---- Toggle comments panel ----
        const toggleBtn = el.querySelector('.toggle-comments');
        const commentsPanel = el.querySelector('.post-comments');
        commentsPanel.style.display = 'none';
        toggleBtn.addEventListener('click', () => {
            const isHidden = commentsPanel.style.display === 'none';
            commentsPanel.style.display = isHidden ? 'block' : 'none';
            toggleBtn.innerHTML = `${commentIcon} <span class="comments-label">Comments</span> ${isHidden ? chevronUp : chevronDown}`;
            if (isHidden) commentsPanel.querySelector('.comment-input').focus();
        });

        // ---- Comment form ----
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
                el.querySelector('.comments-label').textContent = 'Comments';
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
        input.addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitComment();
            }
        });

        container.appendChild(el);
    });
}

function renderComments(comments) {
    if (!comments || comments.length === 0) {
        return '<p class="comments-empty">No comments yet. Start the conversation!</p>';
    }
    return comments.map(c => `
        <div class="comment-item">
            <div class="comment-avatar">${escapeHtml((c.author && c.author.fullName ? c.author.fullName : '?').charAt(0).toUpperCase())}</div>
            <div class="comment-body">
                <p class="comment-author">${escapeHtml(c.author ? c.author.fullName : 'Unknown')}</p>
                <p class="comment-text">${escapeHtml(c.content)}</p>
                <span class="comment-time">${timeAgo(c.createdAt)}</span>
            </div>
        </div>
    `).join('');
}

function renderCommentList(panel, comments) {
    // Replace everything above the comment form
    const form = panel.querySelector('.comment-form');
    panel.innerHTML = '';
    panel.insertAdjacentHTML('afterbegin', renderComments(comments));
    panel.appendChild(form);
}

function updateCommentsBadge(postEl, count) {
    // The Comments button label already says "Comments"; optionally show count
    const label = postEl.querySelector('.toggle-comments .comments-label');
    if (label) label.textContent = count > 0 ? `Comments (${count})` : 'Comments';
}

function isPostLikedByMe(post) {
    const me = getCurrentUser();
    return !!(me && post.likes && post.likes.some(l => l.id === me.id));
}

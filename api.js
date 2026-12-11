// Shared GraphQL API helper for the frontend
const configuredApiUrl = (window.ALL_IN_EVENTS_API_URL || '').trim();
const isLocalDevelopment = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const API_URL = configuredApiUrl || (isLocalDevelopment ? 'http://localhost:4000/graphql' : '');

async function graphql(query, variables = {}, token = null) {
    if (!API_URL) {
        throw new Error('The production API URL has not been configured yet. Set ALL_IN_EVENTS_API_URL in api-config.js to your Render GraphQL endpoint.');
    }

    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(API_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query, variables })
    });
    const json = await res.json();
    if (json.errors && json.errors.length > 0) {
        throw new Error(json.errors[0].message);
    }
    return json.data;
}

// Fetch events from the backend (optionally filtered)
async function fetchEvents(filters = {}, limit = 50, skip = 0) {
    const query = `
        query ($filters: EventFilters, $limit: Int, $skip: Int) {
            events(filters: $filters, limit: $limit, skip: $skip) {
                id
                title
                description
                category
                image
                location { address city coordinates { lat lng } }
                date
                startTime
                endTime
                price
                totalSpots
                spotsAvailable
                tags
                organizer { fullName avatar }
            }
        }
    `;
    const variables = { limit, skip };
    if (Object.keys(filters).length > 0) variables.filters = filters;
    const data = await graphql(query, variables);
    return data.events;
}

async function fetchAllEvents() {
    const pageSize = 50;
    const events = [];
    let skip = 0;

    while (true) {
        const page = await fetchEvents({}, pageSize, skip);
        events.push(...page);
        if (page.length < pageSize) return events;
        skip += pageSize;
    }
}

// Fetch a single event by its MongoDB ID
async function fetchEvent(id) {
    const query = `
        query ($id: ID!) {
            event(id: $id) {
                id
                title
                description
                category
                image
                location { address city coordinates { lat lng } }
                date
                startTime
                endTime
                price
                totalSpots
                spotsAvailable
                tags
                status
                organizer { fullName avatar }
                attendees { id fullName avatar }
            }
        }
    `;
    const data = await graphql(query, { id });
    return data.event;
}

// RSVP to an event (requires auth)
async function rsvpEvent(eventId) {
    const data = await graphql(
        `mutation ($eventId: ID!) { rsvpEvent(eventId: $eventId) { id spotsAvailable attendees { id fullName } } }`,
        { eventId },
        getToken()
    );
    return data.rsvpEvent;
}

// Cancel an RSVP (requires auth)
async function cancelRsvp(eventId) {
    const data = await graphql(
        `mutation ($eventId: ID!) { cancelRsvp(eventId: $eventId) { id spotsAvailable attendees { id fullName } } }`,
        { eventId },
        getToken()
    );
    return data.cancelRsvp;
}

// Like a post (requires auth)
async function likePost(postId) {
    const data = await graphql(
        `mutation ($postId: ID!) { likePost(postId: $postId) { id likesCount } }`,
        { postId },
        getToken()
    );
    return data.likePost;
}

// Unlike a post (requires auth)
async function unlikePost(postId) {
    const data = await graphql(
        `mutation ($postId: ID!) { unlikePost(postId: $postId) { id likesCount } }`,
        { postId },
        getToken()
    );
    return data.unlikePost;
}

// Add a comment to a post (requires auth) - returns the updated post
async function commentOnPost(postId, content) {
    const data = await graphql(
        `mutation ($postId: ID!, $content: String!) {
            commentOnPost(postId: $postId, content: $content) {
                id
                commentsCount
                comments { id author { fullName } content createdAt }
            }
        }`,
        { postId, content },
        getToken()
    );
    return data.commentOnPost;
}

// Fetch feed posts
async function fetchPosts(limit = 20) {
    const query = `
        query ($limit: Int) {
            posts(limit: $limit) {
                id
                content
                image
                author { id fullName avatar accountType }
                event {
                    id title image date startTime
                    location { address city }
                }
                likes { id }
                comments { id author { fullName } content createdAt }
                likesCount
                commentsCount
                createdAt
            }
        }
    `;
    const data = await graphql(query, { limit });
    return data.posts;
}

async function createFeedPost(input) {
    const data = await graphql(
        `mutation ($input: CreatePostInput!) {
            createPost(input: $input) {
                id content image createdAt
                author { id fullName avatar accountType }
                event {
                    id title image date startTime
                    location { address city }
                }
                likes { id }
                comments { id author { fullName } content createdAt }
                likesCount commentsCount
            }
        }`,
        { input },
        getToken()
    );
    return data.createPost;
}

async function createEvent(input) {
    const data = await graphql(
        `mutation ($input: CreateEventInput!) {
            createEvent(input: $input) { id title }
        }`,
        { input },
        getToken()
    );
    return data.createEvent;
}

async function fetchMyEvents() {
    const data = await graphql(
        `{
            myEvents {
                id title description category image
                location { address city coordinates { lat lng } }
                date startTime endTime price totalSpots spotsAvailable status
                attendees { id }
            }
        }`,
        {},
        getToken()
    );
    return data.myEvents;
}

async function updateEvent(id, input) {
    const data = await graphql(
        `mutation ($id: ID!, $input: UpdateEventInput!) {
            updateEvent(id: $id, input: $input) {
                id
                location { coordinates { lat lng } }
            }
        }`,
        { id, input },
        getToken()
    );
    return data.updateEvent;
}

async function deleteEvent(id) {
    const data = await graphql(
        `mutation ($id: ID!) { deleteEvent(id: $id) }`,
        { id },
        getToken()
    );
    return data.deleteEvent;
}

async function fetchOrganizerAdminUsers() {
    const data = await graphql(
        `{ organizerAdminUsers { id username email fullName accountType organizerRequestStatus createdAt } }`,
        {},
        getToken()
    );
    return data.organizerAdminUsers;
}

async function setUserAccountType(userId, accountType) {
    const data = await graphql(
        `mutation ($userId: ID!, $accountType: String!) {
            setUserAccountType(userId: $userId, accountType: $accountType) {
                id username email fullName accountType organizerRequestStatus createdAt
            }
        }`,
        { userId, accountType },
        getToken()
    );
    return data.setUserAccountType;
}

async function requestOrganizerAccess() {
    const data = await graphql(
        `mutation {
            requestOrganizerAccess {
                id accountType organizerRequestStatus
            }
        }`,
        {},
        getToken()
    );
    return data.requestOrganizerAccess;
}

// Format a GraphQL Date (unix ms) into a readable date
function formatEventDate(ms) {
    return new Date(ms).toLocaleDateString('en-US', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
}

// Relative time for feed posts
function timeAgo(ms) {
    const seconds = Math.floor((Date.now() - ms) / 1000);
    const units = [
        ['year', 31536000], ['month', 2592000], ['week', 604800],
        ['day', 86400], ['hour', 3600], ['minute', 60]
    ];
    for (const [name, val] of units) {
        const count = Math.floor(seconds / val);
        if (count >= 1) return `${count} ${name}${count > 1 ? 's' : ''} ago`;
    }
    return 'just now';
}

// Escape user content before inserting into innerHTML
function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
}

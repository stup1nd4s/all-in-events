// Shared authentication module - login/signup modal + token handling
// Depends on api.js (graphql helper)

const AUTH_KEY = 'allinevents_token';
const USER_KEY = 'allinevents_user';

function getToken() { return localStorage.getItem(AUTH_KEY); }

function getCurrentUser() {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
}

function isLoggedIn() { return !!getToken(); }

function clearSession() {
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(USER_KEY);
}

async function login(email, password) {
    const data = await graphql(
        `mutation ($email: String!, $password: String!) {
            login(email: $email, password: $password) {
                token
                user { id username fullName email avatar }
            }
        }`,
        { email, password }
    );
    localStorage.setItem(AUTH_KEY, data.login.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.login.user));
    return data.login.user;
}

async function signup(username, email, password, fullName) {
    const data = await graphql(
        `mutation ($username: String!, $email: String!, $password: String!, $fullName: String!) {
            signup(username: $username, email: $email, password: $password, fullName: $fullName) {
                token
                user { id username fullName email avatar }
            }
        }`,
        { username, email, password, fullName }
    );
    localStorage.setItem(AUTH_KEY, data.signup.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.signup.user));
    return data.signup.user;
}

// Inject the modal into the page (idempotent)
function ensureAuthModal() {
    if (document.getElementById('authModal')) return;

    const modal = document.createElement('div');
    modal.id = 'authModal';
    modal.className = 'auth-modal-overlay';
    modal.innerHTML = `
        <div class="auth-modal">
            <button class="auth-close" id="authClose" aria-label="Close">&times;</button>
            <div class="auth-tabs">
                <button class="auth-tab active" data-tab="login" id="tabLogin">Sign In</button>
                <button class="auth-tab" data-tab="signup" id="tabSignup">Sign Up</button>
            </div>
            <div class="auth-panel" id="loginPanel">
                <h2>Welcome back</h2>
                <input type="email" id="loginEmail" placeholder="Email" autocomplete="email">
                <input type="password" id="loginPassword" placeholder="Password" autocomplete="current-password">
                <button class="auth-submit" id="loginSubmit">Sign In</button>
            </div>
            <div class="auth-panel hidden" id="signupPanel">
                <h2>Create account</h2>
                <input type="text" id="signupUsername" placeholder="Username" minlength="3">
                <input type="text" id="signupFullName" placeholder="Full name">
                <input type="email" id="signupEmail" placeholder="Email" autocomplete="email">
                <input type="password" id="signupPassword" placeholder="Password (min 6 chars)" minlength="6">
                <button class="auth-submit" id="signupSubmit">Create Account</button>
            </div>
            <p class="auth-error hidden" id="authError"></p>
            <p class="auth-hint">Demo account: sarah@example.com / password123</p>
        </div>
    `;
    document.body.appendChild(modal);

    const close = () => hideAuthModal();
    document.getElementById('authClose').addEventListener('click', close);
    modal.addEventListener('click', e => { if (e.target === modal) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

    // Tab switching
    document.getElementById('tabLogin').addEventListener('click', () => switchTab('login'));
    document.getElementById('tabSignup').addEventListener('click', () => switchTab('signup'));

    // Login submit
    document.getElementById('loginSubmit').addEventListener('click', handleAuthSubmit);
    document.getElementById('loginPanel').addEventListener('submit', handleAuthSubmit);
    document.getElementById('signupSubmit').addEventListener('click', handleAuthSubmit);

    async function switchTab(tab) {
        document.querySelectorAll('.auth-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
        document.getElementById('loginPanel').classList.toggle('hidden', tab !== 'login');
        document.getElementById('signupPanel').classList.toggle('hidden', tab !== 'signup');
        hideAuthError();
    }

    async function handleAuthSubmit(e) {
        if (e && e.preventDefault) e.preventDefault();
        const isLogin = !document.getElementById('loginPanel').classList.contains('hidden');
        const errEl = document.getElementById('authError');
        hideAuthError();
        const btn = isLogin ? document.getElementById('loginSubmit') : document.getElementById('signupSubmit');
        btn.disabled = true;
        btn.textContent = 'Please wait...';
        try {
            let user;
            if (isLogin) {
                user = await login(
                    document.getElementById('loginEmail').value.trim(),
                    document.getElementById('loginPassword').value
                );
            } else {
                user = await signup(
                    document.getElementById('signupUsername').value.trim(),
                    document.getElementById('signupEmail').value.trim(),
                    document.getElementById('signupPassword').value,
                    document.getElementById('signupFullName').value.trim()
                );
            }
            close();
            updateAuthButtons();
            onAuthSuccess(user);
        } catch (err) {
            errEl.textContent = err.message || 'Something went wrong';
            errEl.classList.remove('hidden');
        } finally {
            btn.disabled = false;
            btn.textContent = isLogin ? 'Sign In' : 'Create Account';
        }
    }
}

function showAuthModal() {
    ensureAuthModal();
    document.getElementById('authModal').classList.add('open');
}

function hideAuthModal() {
    const m = document.getElementById('authModal');
    if (m) m.classList.remove('open');
}

function showAuthError(msg) {
    const errEl = document.getElementById('authError');
    if (!errEl) return;
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
}

function hideAuthError() {
    const errEl = document.getElementById('authError');
    if (errEl) errEl.classList.add('hidden');
}

// Build the user menu (dropdown) next to a signed-in button
function buildUserMenu(btn) {
    const user = getCurrentUser();
    const menu = document.createElement('div');
    menu.className = 'user-menu';
    menu.innerHTML = `
        <div class="user-menu-header">
            <div class="user-avatar">${escapeHtml((user.fullName || user.username || '?').charAt(0).toUpperCase())}</div>
            <div>
                <p class="menu-name">${escapeHtml(user.fullName || user.username)}</p>
                <p class="menu-email">${escapeHtml(user.email || '')}</p>
            </div>
        </div>
        <button class="menu-item" data-action="profile">${profileIcon} My Profile</button>
        <div class="menu-item menu-item-active" id="menuProfileDetails" style="display:none;"></div>
        <div class="menu-separator"></div>
        <button class="menu-item" data-action="switch">${switchIcon} Switch Account</button>
        <button class="menu-item menu-item-danger" data-action="signout">${signoutIcon} Sign Out</button>
    `;
    btn.parentElement.appendChild(menu);

    const closeMenu = () => {
        menu.classList.remove('open');
        document.removeEventListener('click', onOutsideClick, true);
        document.removeEventListener('keydown', onEsc, true);
    };
    const onOutsideClick = (e) => {
        if (!menu.contains(e.target) && !btn.contains(e.target)) closeMenu();
    };
    const onEsc = (e) => { if (e.key === 'Escape') closeMenu(); };

    // Sign out
    menu.querySelector('[data-action="signout"]').addEventListener('click', () => {
        closeMenu();
        clearSession();
        updateAuthButtons();
        if (onLogout) onLogout();
    });

    // Switch account -> reopen the sign-in modal
    menu.querySelector('[data-action="switch"]').addEventListener('click', () => {
        closeMenu();
        showAuthModal();
    });

    // My profile -> fetch and show a mini profile card
    menu.querySelector('[data-action="profile"]').addEventListener('click', async () => {
        const details = menu.querySelector('#menuProfileDetails');
        if (details.style.display !== 'none') {
            details.style.display = 'none';
            return;
        }
        details.style.display = 'block';
        details.innerHTML = '<span class="menu-loading">Loading...</span>';
        try {
            const data = await graphql(
                `{ me {
                    bio
                    eventsCreated { id }
                    eventsAttending { id }
                    following { id }
                    followers { id }
                } }`,
                {},
                getToken()
            );
            const me = data.me;
            details.innerHTML = `
                <p class="profile-bio">${escapeHtml(me.bio || 'No bio yet')}</p>
                <div class="profile-stats">
                    <div class="profile-stat"><span>${(me.eventsCreated || []).length}</span>Created</div>
                    <div class="profile-stat"><span>${(me.eventsAttending || []).length}</span>Attending</div>
                    <div class="profile-stat"><span>${(me.followers || []).length}</span>Followers</div>
                </div>
            `;
        } catch (err) {
            details.innerHTML = '<span class="menu-loading">Could not load profile</span>';
        }
    });

    // Expose closers so the toggle handler can add/remove document listeners
    menu._closeMenu = closeMenu;
    menu._onOutside = onOutsideClick;
    menu._onEsc = onEsc;
}

const profileIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>';
const switchIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>';
const signoutIcon = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';
const chevronDownIcon = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="user-menu-chevron"><polyline points="6 9 12 15 18 9"/></svg>';

// Update all .btn-signin buttons to reflect the current session
function updateAuthButtons() {
    const user = getCurrentUser();
    document.querySelectorAll('.btn-signin').forEach(btn => {
        // Clean up any previously built menu for this button
        const existing = btn.parentElement.querySelector('.user-menu');
        if (existing) existing.remove();

        if (user) {
            btn.className = 'btn-signin btn-user';
            btn.innerHTML = `
                <div class="user-chip">
                    <span class="user-avatar">${escapeHtml((user.fullName || user.username || '?').charAt(0).toUpperCase())}</span>
                    <span class="user-name">${escapeHtml(user.fullName || user.username)}</span>
                    ${chevronDownIcon}
                </div>
            `;
        } else {
            btn.className = 'btn-signin';
            btn.innerHTML = `
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>
                    <polyline points="10 17 15 12 10 7"/>
                    <line x1="15" y1="12" x2="3" y2="12"/>
                </svg>
                Sign In
            `;
        }
    });
}

// Toggle the user menu open/closed
function toggleUserMenu(btn) {
    let menu = btn.parentElement.querySelector('.user-menu');
    if (!menu) {
        buildUserMenu(btn);
        menu = btn.parentElement.querySelector('.user-menu');
    }
    const opening = !menu.classList.contains('open');
    // Close any other open menus first
    document.querySelectorAll('.user-menu.open').forEach(m => {
        if (m._closeMenu) m._closeMenu();
        else m.classList.remove('open');
    });
    if (opening) {
        menu.classList.add('open');
        document.addEventListener('click', menu._onOutside, true);
        document.addEventListener('keydown', menu._onEsc, true);
    }
}

document.addEventListener('DOMContentLoaded', function() {
    updateAuthButtons();
    document.querySelectorAll('.btn-signin').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            if (isLoggedIn()) {
                toggleUserMenu(btn);
            } else {
                showAuthModal();
            }
        });
    });
});

// Pages can override these to react to auth state
let onAuthSuccess = () => {};
let onLogout = () => {};

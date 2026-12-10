onAuthSuccess = () => window.location.reload();

document.addEventListener('DOMContentLoaded', async function() {
    const status = document.getElementById('organizerAdminStatus');
    const container = document.getElementById('organizerAdminUsers');

    if (!isLoggedIn()) {
        status.textContent = 'Sign in with the configured approver account to manage organizers.';
        showAuthModal();
        return;
    }

    try {
        const currentUser = await refreshCurrentUser();
        if (!currentUser || !currentUser.isOrganizerApprover) {
            status.textContent = 'This account is not the configured organizer approver. Set ORGANIZER_ADMIN_EMAIL in Render to the approver account email.';
            return;
        }
        await loadOrganizerAccounts(container, status);
    } catch (error) {
        status.textContent = error.message;
    }
});

async function loadOrganizerAccounts(container, status) {
    const users = await fetchOrganizerAdminUsers();
    container.innerHTML = '';

    if (users.length === 0) {
        status.textContent = 'There are no accounts to manage.';
        return;
    }

    status.textContent = `${users.filter(user => user.organizerRequestStatus === 'pending').length} organizer request(s) pending.`;
    users.forEach(user => {
        const card = document.createElement('article');
        card.className = 'admin-account';
        card.innerHTML = `
            <div class="admin-account-details">
                <strong>${escapeHtml(user.fullName)} (@${escapeHtml(user.username)})</strong>
                <p>${escapeHtml(user.email)}</p>
                <p>Account: ${escapeHtml(user.accountType || 'user')} · Request: ${escapeHtml(user.organizerRequestStatus || 'none')}</p>
            </div>
            <div class="admin-account-actions"></div>
        `;

        const actions = card.querySelector('.admin-account-actions');
        if (user.organizerRequestStatus === 'pending') {
            actions.append(
                createRoleButton('Approve organizer', user, 'organizer', container, status),
                createRoleButton('Reject request', user, 'user', container, status)
            );
        } else if (user.accountType === 'organizer') {
            actions.append(createRoleButton('Make regular user', user, 'user', container, status));
        } else {
            actions.append(createRoleButton('Promote to organizer', user, 'organizer', container, status));
        }
        container.appendChild(card);
    });
}

function createRoleButton(label, user, accountType, container, status) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', async () => {
        button.disabled = true;
        status.textContent = '';
        try {
            const updatedUser = await setUserAccountType(user.id, accountType);
            if (getCurrentUser().id === updatedUser.id) {
                localStorage.setItem('allinevents_user', JSON.stringify({
                    ...getCurrentUser(),
                    accountType: updatedUser.accountType,
                    organizerRequestStatus: updatedUser.organizerRequestStatus
                }));
                updateAuthButtons();
            }
            await loadOrganizerAccounts(container, status);
        } catch (error) {
            status.textContent = error.message;
            button.disabled = false;
        }
    });
    return button;
}

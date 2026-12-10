onAuthSuccess = () => window.location.reload();

document.addEventListener('DOMContentLoaded', async function() {
    const form = document.getElementById('createEventForm');
    const status = document.getElementById('createEventStatus');

    if (!isLoggedIn()) {
        status.textContent = 'Sign in with an approved organizer account to create an event.';
        showAuthModal();
        return;
    }

    let user;
    try {
        user = await refreshCurrentUser();
    } catch (error) {
        status.textContent = error.message;
        return;
    }

    if (!user || user.accountType !== 'organizer') {
        status.textContent = user && user.organizerRequestStatus === 'pending'
            ? 'Your organizer request is awaiting approval.'
            : 'Only approved organizers can create events.';
        return;
    }

    form.classList.remove('hidden');
    form.addEventListener('submit', async event => {
        event.preventDefault();
        const submitButton = form.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        status.textContent = '';

        try {
            const input = {
                title: document.getElementById('eventTitleInput').value.trim(),
                description: document.getElementById('eventDescriptionInput').value.trim(),
                category: document.getElementById('eventCategoryInput').value,
                date: new Date(document.getElementById('eventDateInput').value).toISOString(),
                startTime: document.getElementById('eventStartInput').value.trim(),
                endTime: document.getElementById('eventEndInput').value.trim(),
                location: {
                    address: document.getElementById('eventAddressInput').value.trim(),
                    city: document.getElementById('eventCityInput').value.trim()
                },
                price: document.getElementById('eventPriceInput').value.trim(),
                totalSpots: Number(document.getElementById('eventSpotsInput').value)
            };
            const image = document.getElementById('eventImageInput').value.trim();
            if (image) input.image = image;

            status.textContent = 'Locating the address and publishing your event...';
            const createdEvent = await createEvent(input);
            window.location.href = `event-details.html?id=${encodeURIComponent(createdEvent.id)}`;
        } catch (error) {
            status.textContent = error.message;
        } finally {
            submitButton.disabled = false;
        }
    });
});

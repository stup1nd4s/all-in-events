document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.mobile-nav-toggle').forEach(toggle => {
        const navigationId = toggle.getAttribute('aria-controls');
        const navigation = document.getElementById(navigationId);
        if (!navigation) {
            console.error(`Mobile navigation menu "${navigationId}" was not found.`);
            return;
        }

        const setOpen = open => {
            toggle.setAttribute('aria-expanded', String(open));
            toggle.setAttribute('aria-label', `${open ? 'Close' : 'Open'} navigation menu`);
            navigation.classList.toggle('mobile-nav-open', open);
        };

        toggle.addEventListener('click', () => {
            setOpen(toggle.getAttribute('aria-expanded') !== 'true');
        });

        navigation.addEventListener('click', event => {
            if (event.target instanceof Element && event.target.closest('a, .btn-signin')) {
                setOpen(false);
            }
        });

        document.addEventListener('click', event => {
            if (
                toggle.getAttribute('aria-expanded') === 'true' &&
                event.target instanceof Node &&
                !toggle.contains(event.target) &&
                !navigation.contains(event.target)
            ) {
                setOpen(false);
            }
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
                setOpen(false);
                toggle.focus();
            }
        });

        window.addEventListener('resize', () => {
            if (window.innerWidth > 600) {
                setOpen(false);
            }
        });
    });
});

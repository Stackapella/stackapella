// The shared demo slot's start (server/resources/views/components/site/demo.blade.php): one press
// only. The tap makes the AudioContext (as Safari asks), shows the loading state at once, loads the
// demo's own module (nothing before the tap), and hands it the stage: `mount(stage, { slot })`, which
// draws the live demo over the still frame and may return a promise. A demo that fails to load says
// so in its caption, plainly; the button never comes back for a second, overlapping start. Once it's
// live, the focus the start had moves to the demo's first control.

import { unlock } from './demo-player.js';

// The larger files a demo's press needs that nothing else on its page brings: asked for as the slot comes near, so the press
// never waits for them and a visit that never reaches the slot never pays (not on Save-Data: the press fetches them then).
const NEEDS = { '/js/public/demos/bullseye.js': ['/js/synth.js', '/js/dsp.js'] };
const coming = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        coming.unobserve(target);
        for (const href of NEEDS[target.dataset.demoSrc]) document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href }));
    }
}, { rootMargin: '600px 0px' });

for (const slot of document.querySelectorAll('[data-demo-src]')) {
    const button = slot.querySelector('[data-demo-start]');
    if (NEEDS[slot.dataset.demoSrc] && navigator.connection?.saveData !== true) coming.observe(slot);
    button?.addEventListener('click', async () => {
        if (slot.dataset.state !== 'idle') return;
        const had = document.activeElement === button; // before disabling it, which drops the focus
        slot.dataset.state = 'loading';
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        unlock();
        try {
            const demo = await import(new URL(slot.dataset.demoSrc, location.href).href);
            await demo.mount(slot.querySelector('[data-demo-stage]'), { slot });
            // The start is the row above the stage: it goes, and the page moves with it so the stage stays where it
            // was under the finger and the eye, rather than jumping up by the start's height.
            const stage = slot.querySelector('[data-demo-stage]');
            const top = stage.getBoundingClientRect().top;
            slot.dataset.state = 'live';
            button.remove();
            const moved = stage.getBoundingClientRect().top - top;
            if (moved) window.scrollBy({ top: moved, behavior: 'instant' });
            // The start had the focus: it goes to the demo's first control, not back to the top of the page.
            if (had) slot.querySelector('[data-demo-stage]').querySelector('button:not([disabled]), select, input, [tabindex="0"]')?.focus({ preventScroll: true });
        } catch (error) {
            console.error('The demo could not start', error);
            slot.dataset.state = 'failed';
            button.removeAttribute('aria-busy');
            slot.querySelector('[data-demo-caption]').textContent = slot.dataset.failed;
        }
    });
}

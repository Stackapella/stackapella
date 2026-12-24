// Fly the Song's page (/fly-the-song on the site). Its silent clip, or the whole film once it's on the site (data-sound), is fetched and played
// only when Watch is pressed (or asked for by the address, #watch: the game's way on for someone whose mic can't be used), over the still
// that holds its place, the tall one on a phone. The browser's own controls pause it. Without this, the link opens the clip. The verse
// (fly-verse.js) and the film are never heard together. And the harmony's parts to choose from.

import { mountVerse } from './fly-verse.js';

const clip = document.querySelector('[data-fly-clip]');
const watch = clip?.querySelector('[data-fly-watch]');
const stage = clip?.querySelector('[data-fly-stage]');
const day = document.querySelector('[data-fly-verse]');
const verse = day && mountVerse(day, { onStart: () => stage?.querySelector('video')?.pause() });

function film() {
    const video = Object.assign(document.createElement('video'), { muted: !('sound' in clip.dataset), playsInline: true, controls: true, preload: 'auto' });
    video.src = matchMedia('(max-width: 767px)').matches ? clip.dataset.tall : clip.dataset.wide;
    video.setAttribute('aria-label', clip.dataset.label);
    video.addEventListener('ended', () => {
        watch.querySelector('span').textContent = watch.dataset.again;
        delete stage.dataset.playing;
    });
    video.addEventListener('play', () => {
        verse?.stop();
        stage.dataset.playing = ''; // its own controls from here: the button is back at the end
    });
    video.addEventListener('playing', () => watch.removeAttribute('aria-busy'));
    // Not fetched or not playable here: the still stays, and the link opens the file itself.
    video.addEventListener('error', () => { video.remove(); location.assign(watch.href); });
    stage.append(video);
    return video;
}

watch?.addEventListener('click', (event) => {
    event.preventDefault();
    const video = stage.querySelector('video') ?? film();
    video.currentTime = 0;
    if (video.readyState < 3) watch.setAttribute('aria-busy', 'true');
    video.play().then(() => {
        if (stage.contains(document.activeElement)) video.focus({ preventScroll: true }); // the button it was on is out of sight now
    }, (error) => {
        watch.removeAttribute('aria-busy');
        console.info('The clip did not play', error?.message ?? error);
    });
    stage.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});

if (location.hash === '#watch') watch?.click();

/** The harmony: the chosen part's notes as rings, and its own two ways on. */
const harmony = document.querySelector('[data-fly-harmony]');
const picks = [...(harmony?.querySelectorAll('[data-pick]') ?? [])];

for (const pick of picks) {
    pick.addEventListener('click', () => {
        const part = pick.dataset.pick;
        for (const other of picks) other.setAttribute('aria-pressed', String(other === pick));
        for (const row of harmony.querySelectorAll('[data-row]')) row.toggleAttribute('data-chosen', row.dataset.row === part);
        for (const ways of harmony.querySelectorAll('[data-part]')) ways.hidden = ways.dataset.part !== part;
    });
}
if (picks.length > 1) harmony.querySelector('[data-harmony-pick]').hidden = false;

// Fly the Song's page (/games/fly-the-song): its silent clip, or the whole film once it's on the site (data-sound), fetched and
// played only when Watch is pressed (or asked for by the address, #watch: the game's way on for someone whose mic can't be used), over the still that holds its place, the tall one on a phone. The browser's own controls pause it. Without this, the link opens the clip.

const clip = document.querySelector('[data-fly-clip]');
const watch = clip?.querySelector('[data-fly-watch]');
const stage = clip?.querySelector('[data-fly-stage]');

function film() {
    const video = Object.assign(document.createElement('video'), { muted: !('sound' in clip.dataset), playsInline: true, controls: true, preload: 'auto' });
    video.src = matchMedia('(max-width: 767px)').matches ? clip.dataset.tall : clip.dataset.wide;
    video.setAttribute('aria-label', clip.dataset.label);
    video.addEventListener('ended', () => { watch.querySelector('span').textContent = watch.dataset.again; });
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
    video.play().catch((error) => {
        watch.removeAttribute('aria-busy'); // its own controls are there to press
        console.info('The clip did not play', error?.message ?? error);
    });
    stage.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});

if (location.hash === '#watch') watch?.click();

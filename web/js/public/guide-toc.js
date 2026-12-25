// "In this guide" (public/guide.blade.php), and a song's story's "On this page" (public/_song-story.blade.php): the section you're reading is marked in the list at the side. The links work without it.

const links = [...document.querySelectorAll(':is(.sr-gtoc, .st-toc) a[href^="#"]')];
const sections = links.map((link) => document.getElementById(decodeURIComponent(link.hash.slice(1))));

/** Mark the last heading that has reached the upper part of the screen, else the first. */
function mark() {
    const line = window.innerHeight * 0.3;
    const passed = sections.filter((section) => section && section.getBoundingClientRect().top <= line).length;
    const at = Math.max(0, passed - 1);
    links.forEach((link, i) => (i === at ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')));
}

if (links.length > 0) {
    // Each time a heading crosses that line, never on every scroll; above the screen counts as past it, so a jump to the top is seen too.
    const watch = new IntersectionObserver(mark, { rootMargin: '1000000px 0px -70% 0px' });
    for (const section of sections) if (section) watch.observe(section);
    mark();
}

// A song's own painting on its page in the app (js/song-painting.js), and the paper plane only where the game is (docs/design-rules.md,
// "The plane belongs to the game").
import { paintedImage, paintingOf } from '/js/song-painting.js';
import { assert, test } from './harness.js';

const files = { src: (size) => `/song-media/x/2-wc-${size}.webp`, focus: '62% 32%', wide: null };

test('song painting: the wide one where a song has it, else the ordinary one in two sizes', () => {
    const wide = paintedImage({ ...files, wide: '50% 20%' });
    assert(wide.src.endsWith('wide-960.webp') && wide.srcset === null && wide.focus === '50% 20%', JSON.stringify(wide));
    const plain = paintedImage(files);
    assert(plain.src.endsWith('wc-960.webp') && /480\.webp 480w, .*960\.webp 960w$/.test(plain.srcset) && plain.focus === '62% 32%', JSON.stringify(plain));
    const place = paintedImage({ ...files, tall: true });
    assert(!/960/.test(place.src + place.srcset) && /480\.webp 480w, .*1440\.webp 1440w$/.test(place.srcset), `a painted country has no 960: ${JSON.stringify(place)}`);
});

test('song painting: Fly the Song\'s list is asked, and a page without it has none', async () => {
    const was = window.stackapellaPaper;
    try {
        window.stackapellaPaper = { paintingOf: (id) => (id === 'x' ? files : null) };
        assert((await paintingOf('x')) === files, 'its painting');
        assert((await paintingOf('nobody')) === null, 'a song with none');
        window.stackapellaPaper = undefined;
        assert((await paintingOf('x')) === null, 'none known here');
    } finally {
        window.stackapellaPaper = was;
    }
});

test('the paper plane: on no screen of the app but the ways into Fly the Song', async () => {
    const css = await fetch('/css/painted.css').then((r) => r.text());
    const rules = css.replace(/\/\*[^]*?\*\//g, '').split('}').filter((rule) => rule.includes('plane'));
    for (const rule of rules) assert(/^\s*\.pa-plane \{/.test(rule) || /\.pa-fly .*\.pa-plane/.test(rule), `painted.css: ${rule.trim().slice(0, 120)}`);
    for (const file of ['lane-painter.js', 'components/exercise.js', 'components/lesson-ui.js', 'components/lesson-complete.js', 'components/home.js', 'components/course-map.js', 'components/painted.js', 'views/voice.js', 'views/template.js', 'views/learn.js', 'views/workout.js', 'views/sing.js', 'views/create.js', 'views/auth.js']) {
        const response = await fetch(`/js/${file}`);
        assert(response.ok, `${file} is there`);
        assert(!/pa-plane|plane\.(webp|avif)|name="plane"/.test(await response.text()), `${file} has the plane`);
    }
});

test('the game\'s own windows: the app\'s window rules stay out of them, for theirs is day paper at any hour', async () => {
    const css = (await fetch('/css/painted.css').then((r) => r.text())).replace(/\/\*[^]*?\*\//g, '');
    const rules = css.split('}').map((rule) => rule.split('{').at(-2) ?? '').filter((selector) => /^\s*:root(?::not\([^)]*\))? \[role='dialog'\]/.test(selector));
    assert(rules.length >= 4, `the window rules are found: ${rules.length}`);
    for (const selector of rules) assert(selector.includes(':not([data-skin=\'game\'], [data-paper])'), selector.trim());
});

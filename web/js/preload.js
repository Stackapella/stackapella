// Vue, lesson 1's modules and its words, fetched early on a visit the service worker doesn't control
// yet (the first). Without these the browser finds the modules one import at a time, a round trip
// for each level; with them it asks for all of them at once (no bundling: the files stay). With
// the service worker in control, the imports come from its cache, and a preload beside them would
// be a second fetch that's never used (Chrome: "cross-world service worker resource mismatch"). A
// classic script after the import map, so the preloads never come before it.
(() => {
    // Every module js/main.js imports, nearest first: written by tool/preload_list.py from the
    // import graph, and tool/test.sh fails when it's stale. main.js itself is the page's own script.
    // preload_list.py: begin
    const MODULES = [
        '/js/first-screen.js',
        '/js/errors.js',
        '/js/templates.js',
        '/js/api.js',
        '/js/db.js',
        '/js/i18n.js',
        '/js/storage.js',
        '/js/unit1-voices.js',
        '/js/welcome-back.js',
        '/js/words-mic.js',
        '/js/note-names.js',
        '/js/router.js',
        '/js/stores/session-live.js',
        '/js/components/ui.js',
        '/js/stores/plan.js',
        '/js/components/credit.js',
        '/js/components/version.js',
        '/js/game/fonts.js',
        '/js/version.js',
        '/js/sw-update.js',
        '/js/install-prompt.js',
        '/js/components/controls.js',
        '/js/face-refit.js',
        '/js/ai-choice.js',
        '/js/stores/account.js',
        '/js/stores/cloud.js',
        '/js/stores/appearance.js',
        '/js/colors.js',
        '/js/usage.js',
        '/js/tool-range.js',
        '/js/funnel.js',
        '/js/asks.js',
        '/js/lazy.js',
        '/js/components/account.js',
        '/js/components/lazy-results.js',
        '/js/lazy-stores.js',
        '/js/components/paper-opening.js',
        '/js/components/screen-loading.js',
        '/js/stores/learning.js',
        '/js/courses.js',
        '/js/screen-name.js',
        '/js/page-lesson.js',
        '/js/sentry-envelope.js',
        '/js/sound-log.js',
        '/js/first-phrase.js',
        '/js/theme.js',
        '/js/theory.js',
        '/js/api-mode.js',
        '/js/dsp.js',
        '/js/components/icon.js',
        '/js/stores/templates.js',
        '/js/practice.js',
        '/js/teams.js',
        '/js/audio.js',
        '/js/game/effects.js',
        '/js/game/arcade.js',
        '/js/wav.js',
        '/js/automated.js',
        '/js/experiments.js',
        '/js/ask-ledger.js',
        '/js/components/contact-link.js',
        '/js/daily-cap.js',
        '/js/already-sing.js',
        '/js/course.js',
        '/js/badges.js',
        '/js/sounds.js',
        '/js/game/modules.js',
        '/js/boss.js',
        '/js/first-week.js',
        '/js/course-parts.js',
        '/js/withheld.js',
        '/js/song-pieces.js',
        '/js/your-song-on.js',
        '/js/clip-lessons.js',
        '/js/staff-layout.js',
        '/js/logo-mark.js',
        '/js/public/season.js',
        '/engine/engine.js',
        '/js/mic-help.js',
        '/js/mic-choice.js',
        '/js/sing2.js',
        '/js/feedback.js',
        '/js/rehearsal-merge.js',
        '/js/progress-measures.js',
        '/js/chord-again.js',
        '/js/warmup.js',
        '/js/one-path-merge.js',
        '/js/stores/prefs.js',
        '/engine/clock.js',
    ];
    // preload_list.py: end
    // Fly the Song's own (its view, its painter, and what they import beyond main.js's list), written by the same tool.
    // preload_list.py: fly begin
    const FLY = [
        '/js/views/kite.js',
        '/js/kite-watercolor.js',
        '/js/flight-world/index.js',
        '/js/flight-world/life/life.js',
        '/js/drone.js',
        '/js/hosts.js',
        '/js/flight-ears.js',
        '/js/flight-trials.js',
        '/js/flight-waits.js',
        '/js/flight-pace.js',
        '/js/flight-harmony.js',
        '/js/flight-line.js',
        '/js/flight-music.js',
        '/js/flight-round.js',
        '/js/flight-pause.js',
        '/js/flight-replay.js',
        '/js/flight-share.js',
        '/js/flight-cards.js',
        '/js/flight-count.js',
        '/js/flight-praise.js',
        '/js/flight-wash.js',
        '/js/flight-birds.js',
        '/js/flight-film.js',
        '/js/flight-beside.js',
        '/js/flight-friend.js',
        '/js/flight-layers.js',
        '/js/flight-parts.js',
        '/js/flight-together.js',
        '/js/flight-take.js',
        '/js/game/badge-news.js',
        '/js/flight-again.js',
        '/js/flight-given.js',
        '/js/flight-found.js',
        '/js/flight-guide.js',
        '/js/flight-mics.js',
        '/js/flight-reach.js',
        '/js/components/flight-picker.js',
        '/js/components/flight-height.js',
        '/js/components/flight-keep.js',
        '/js/components/flight-stars.js',
        '/js/components/flight-look.js',
        '/js/components/flight-ways.js',
        '/js/components/flight-mic.js',
        '/js/components/flight-note.js',
        '/js/components/flight-words.js',
        '/js/flight-words.js',
        '/js/components/flight-watch.js',
        '/js/ai-mark.js',
        '/js/own-choir-state.js',
        '/js/flight-choir.js',
        '/js/flight-moment-sounds.js',
        '/js/flight-victory.js',
        '/js/flight-world/wonders/farewell.js',
        '/js/fly-song.js',
        '/js/flight-choice.js',
        '/js/flight-songs.js',
        '/js/kite-game.js',
        '/js/listen.js',
        '/js/flight-paper.js',
        '/js/mic-check.js',
        '/js/public/saved-range.js',
        '/js/stores/projects.js',
        '/js/stores/session.js',
        '/js/stores/sharing.js',
        '/js/flight-veil.js',
        '/js/song-versions.js',
        '/js/flight-camera.js',
        '/js/flight-frame.js',
        '/js/flight-hang.js',
        '/js/flight-held.js',
        '/js/flight-bangles.js',
        '/js/flight-middle.js',
        '/js/flight-hold.js',
        '/js/flight-next.js',
        '/js/flight-staff.js',
        '/js/flight-notes.js',
        '/js/flight-plane.js',
        '/js/flight-pair.js',
        '/js/flight-twine.js',
        '/js/flight-world/clouds.js',
        '/js/flight-world/opening.js',
        '/js/flight-world/start-lens.js',
        '/js/flight-world/line-lights.js',
        '/js/flight-world/northern.js',
        '/js/flight-world/passes.js',
        '/js/flight-world/wonders/finale.js',
        '/js/flight-world/wonders/moments.js',
        '/js/flight-world/worlds.js',
        '/js/flight-world/brush.js',
        '/js/flight-world/canyon.js',
        '/js/flight-world/close.js',
        '/js/flight-world/bake.js',
        '/js/flight-world/build.js',
        '/js/flight-world/falls.js',
        '/js/flight-world/land.js',
        '/js/flight-world/lay.js',
        '/js/flight-world/life/landmap.js',
        '/js/flight-world/life/listen.js',
        '/js/flight-world/life/meadow.js',
        '/js/flight-world/near.js',
        '/js/flight-world/light.js',
        '/js/flight-world/paint.js',
        '/js/flight-world/paper.js',
        '/js/flight-world/places.js',
        '/js/flight-world/range.js',
        '/js/flight-world/home.js',
        '/js/flight-world/mornings.js',
        '/js/flight-world/sky.js',
        '/js/flight-world/trees.js',
        '/js/flight-world/wander.js',
        '/js/flight-world/weather.js',
        '/js/flight-world/wonders/index.js',
        '/js/flight-world/wonders/when.js',
        '/js/flight-world/life/beasts.js',
        '/js/flight-world/life/footing.js',
        '/js/flight-world/life/birds.js',
        '/js/flight-world/life/cast.js',
        '/js/flight-world/life/rig.js',
        '/js/flight-world/life/spray.js',
        '/js/flight-world/life/train.js',
        '/js/flight-world/life/whale.js',
        '/js/ring.js',
        '/js/pitchtrack.js',
        '/js/flight-music-score.js',
        '/js/instruments.js',
        '/js/recorded-guides.js',
        '/js/guides.js',
        '/js/flight-bells.js',
        '/js/polish.js',
        '/js/share.js',
        '/js/public/flight-follow.js',
        '/js/group-songs.js',
        '/js/ai-voices.js',
        '/js/stores/catalogue.js',
        '/js/quality.js',
        '/js/report.js',
        '/js/scoring.js',
        '/js/flight-lyrics.js',
        '/js/flight-sign.js',
        '/js/flight-world/books.js',
        '/js/library-filter.js',
        '/js/song-titles.js',
        '/js/flight-wave.js',
        '/js/mic-level.js',
        '/js/choir-take-state.js',
        '/js/project-title.js',
        '/js/voice-day.js',
        '/js/band-style.js',
        '/js/synth.js',
        '/js/sync.js',
        '/js/patch.js',
        '/js/trim.js',
        '/js/soften-breaths.js',
        '/js/choir-steps.js',
        '/js/own-choir.js',
        '/js/unit-song.js',
        '/js/play-along.js',
        '/js/engrave-glyphs.js',
        '/js/flight-air.js',
        '/js/flight-ribbon.js',
        '/js/flight-world/wonders/lights.js',
        '/js/flight-world/wonders/rare-guests.js',
        '/js/flight-world/wonders/rare-house.js',
        '/js/flight-world/wonders/rare-sky.js',
        '/js/flight-world/passages.js',
        '/js/flight-world/rails.js',
        '/js/flight-world/railway.js',
        '/js/flight-world/wonders/flocks.js',
        '/js/flight-world/wonders/herds.js',
        '/js/flight-world/wonders/made.js',
        '/js/just.js',
        '/js/vibrato.js',
        '/js/notes.js',
        '/js/be-the-voice.js',
        '/js/flight-world/books/1.js',
        '/js/flight-world/books/2.js',
        '/js/flight-world/books/3.js',
        '/js/breaths.js',
        '/js/components/confirm.js',
        '/js/play-chords.js',
    ];
    // preload_list.py: fly end
    // The game's opening paints itself in as these arrive, on every visit (js/fly-paper.js).
    if (window.stackapellaPaper) window.stackapellaPaper.files = [...MODULES, ...FLY];
    if (navigator.serviceWorker?.controller) return;
    const preload = (href, extra = {}) => {
        const link = document.createElement('link');
        link.rel = 'modulepreload';
        link.href = href;
        Object.assign(link, extra);
        document.head.append(link);
        return link;
    };
    const vue = preload('https://cdn.jsdelivr.net/npm/vue@3.5.44/dist/vue.esm-browser.prod.js', { integrity: 'sha384-Yy+wUwjypE8OL2+tZ7lLLMsIVMFBXibFJCdzCWWWXnuVVdiuS3gViCyubnRyWnSP', crossOrigin: 'anonymous' });
    // Where the visit opens (js/i18n.js firstWordsFor): a lesson, Home, Fly the Song, or another screen, which starts with all the words.
    const opens = location.pathname === '/' ? 'home' : /^\/(learn\/[\w-]+|cooldown)\/?$/.test(location.pathname) ? 'lesson' : /^\/fly-the-song\/?$/.test(location.pathname) ? 'fly' : null;
    // That screen's own words (js/i18n.js fetches them on a first visit): asked for now, not after the modules.
    const WORDS = { lesson: 'lesson1', home: 'home1', fly: 'fly1' };
    preload(opens ? `/locales/${WORDS[opens]}/en.json` : '/locales/en.json', { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous' });
    // In a translated language, its words for that screen too (js/i18n.js loadLanguage), chosen as preferredLanguages()
    // does: ?lang= first, then this device's choice, the site's (sa_lang) and the browser's, if it's switched on.
    if (opens) {
        const TRANSLATED = ['es']; // the languages with first-words bundles (tool/preload_list.py: each .source.json)
        const live = (document.querySelector('meta[name="live-languages"]')?.content ?? '').split(',').map((lang) => lang.trim());
        let kept = null;
        try {
            kept = localStorage.getItem('stackapella.lang');
        } catch {
            kept = null; // no storage here: the address and the browser decide
        }
        const asked = new URLSearchParams(location.search).get('lang');
        const site = /(?:^|;\s*)sa_lang=([a-z]{2,3})(?:;|$)/.exec(document.cookie)?.[1];
        const base = (lang) => String(lang).split('-')[0];
        const lang = asked ? base(asked) : [kept, site, ...(navigator.languages ?? [navigator.language])].filter(Boolean).map(base).find((l) => l === 'en' || live.includes(l));
        if (TRANSLATED.includes(lang)) {
            for (const file of [`${lang}.json`, `${lang}.source.json`]) preload(`/locales/${WORDS[opens]}/${file}`, { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous' });
        }
    }
    // The courses (js/stores/learning.js fetches them as the app starts): lesson 1 can't draw without them, and asked for
    // only once every module had run, they came a round trip and a server's answer late (a slow 4G phone, 2026-11-08).
    preload('/course/course.json', { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous' });
    const first = [vue, ...MODULES.map((module) => preload(module))];

    // A lesson's own view (views/learn.js and what it imports beyond main.js's list, written by tool/preload_list.py), on a
    // visit that opens on a lesson: main.js loads it with import() (2026-11-12, the split), so Home never waits for it.
    // preload_list.py: learn begin
    const LEARN = [
        '/js/views/learn.js',
        '/js/turns.js',
        '/js/components/voice-care.js',
        '/js/skin.js',
        '/js/week-song.js',
        '/js/song-offer.js',
        '/js/components/account-wall.js',
        '/js/song-part.js',
        '/js/pitchtrack.js',
        '/js/listening.js',
        '/js/components/note-keyboard.js',
        '/js/components/lesson-ui.js',
        '/js/left-off.js',
        '/js/components/course-part.js',
        '/js/components/learn-visual.js',
        '/js/components/lazy-lesson.js',
        '/js/components/voice-capture.js',
        '/js/results.js',
        '/js/share-moment.js',
        '/js/song-course.js',
        '/js/under-mix.js',
        '/js/real-key.js',
        '/js/unit-song.js',
        '/js/lesson-steps.js',
        '/js/sharpen.js',
        '/js/flip-key.js',
        '/js/flip-rest.js',
        '/js/whistle.js',
        '/js/home-today.js',
        '/js/next-up.js',
        '/js/components/hear-first.js',
        '/js/components/voice-clips.js',
        '/js/voice-clips.js',
        '/js/singing-test/store.js',
        '/js/voice-day.js',
        '/js/your-song-parts.js',
        '/js/capture-scale.js',
        '/js/mic-check.js',
        '/js/listen.js',
        '/js/pitch-display.js',
        '/js/components/level-meter.js',
        '/js/components/mic.js',
        '/js/synth.js',
        '/js/notes.js',
        '/js/recorded-guides.js',
        '/js/two-phrases.js',
        '/js/course-clips.js',
        '/js/components/chord-moment.js',
        '/js/components/report-voice.js',
        '/js/singing-test/score.js',
        '/js/mic-level.js',
        '/js/soften-breaths.js',
        '/js/grand-chord.js',
        '/js/breaths.js',
    ];
    // preload_list.py: learn end
    if (opens === 'lesson') for (const module of LEARN) preload(module);

    // What a lesson draws once begun (js/components/lazy-lesson.js: the exercise, the results, the end), off lesson 1's
    // first screen: asked for all at once when the lesson is drawn, not found one import level at a time.
    // preload_list.py: lesson begin
    const LESSON = [
        '/js/components/exercise.js',
        '/js/components/results.js',
        '/js/components/lesson-complete.js',
        '/js/components/keep-song.js',
        '/js/components/boss.js',
        '/js/components/course-wall.js',
        '/js/components/song-moment.js',
        '/js/components/chord-again.js',
        '/js/components/then-and-now.js',
        '/js/components/voice-card.js',
        '/js/components/skill-line.js',
        '/js/components/plus-high.js',
        '/js/components/fact-card.js',
        '/js/components/tomorrow-calendar.js',
        '/js/components/ear-rounds.js',
        '/js/components/mic-help.js',
        '/js/stores/projects.js',
        '/js/stores/catalogue.js',
        '/js/camera.js',
        '/js/livevoice.js',
        '/js/scoring.js',
        '/js/components/gems.js',
        '/js/glass.js',
        '/js/components/dialogs.js',
        '/js/components/key-control.js',
        '/js/game/hud.js',
        '/js/game/popups.js',
        '/js/waitforme.js',
        '/js/lesson-scores.js',
        '/js/gem-spec.js',
        '/js/style-scores.js',
        '/js/harmony.js',
        '/js/tuning.js',
        '/js/ring.js',
        '/js/components/sing/ring-meter.js',
        '/js/creator-audio.js',
        '/js/keep-song.js',
        '/js/components/song-bars.js',
        '/js/day-one-note.js',
        '/js/harmony-line.js',
        '/js/workout.js',
        '/js/components/plus-moment.js',
        '/js/choir-take-state.js',
        '/js/project-title.js',
        '/js/ai-voices.js',
        '/js/components/form.js',
        '/js/timing-check.js',
        '/js/band-style.js',
        '/js/components/cloud.js',
        '/js/gift-kind.js',
        '/js/play-along.js',
        '/js/fly-song.js',
        '/js/song-titles.js',
        '/js/be-the-voice.js',
        '/js/own-choir-state.js',
        '/js/song-versions.js',
        '/js/game/combo.js',
        '/js/vibrato.js',
        '/js/pitch-skills.js',
        '/js/just.js',
        '/js/guide-voice.js',
        '/js/reading-lines.js',
        '/js/hosts.js',
        '/js/components/paused-note.js',
        '/js/components/private-plus.js',
        '/js/play-chords.js',
    ];
    // preload_list.py: lesson end
    // Home's own view on a first visit that opens the app at "/" (written by tool/preload_list.py: views/projects.js and what
    // it imports beyond main.js's and game mode's lists): asked for with Vue, not after it.
    if (opens === 'home') {
        // preload_list.py: home begin
    const HOME = [
        '/js/views/projects.js',
        '/js/components/plus-high.js',
        '/js/experiments/part1.js',
        '/js/harmony-line.js',
        '/js/next-part.js',
        '/js/two-phrases.js',
        '/js/components/cloud.js',
        '/js/hosts.js',
        '/js/home.js',
        '/js/stores/catalogue.js',
        '/js/ai-voices.js',
        '/js/own-choir-state.js',
        '/js/components/choir-panel.js',
        '/js/recorded-guides.js',
        '/js/stores/ideas.js',
        '/js/song-versions.js',
        '/js/components/home-song.js',
        '/js/components/welcome-back.js',
        '/js/song-thread.js',
        '/js/components/home.js',
        '/js/components/home-explore.js',
        '/js/one-path-on.js',
        '/js/components/director-choir.js',
        '/js/game/title-screen.js',
        '/js/skin.js',
        '/js/components/voice-care.js',
        '/js/components/install.js',
        '/js/components/account-wall.js',
        '/js/beta-status.js',
        '/js/components/form.js',
        '/js/components/theme-switch.js',
        '/js/home-today.js',
        '/js/home-today-store.js',
        '/js/song-news.js',
        '/js/group-songs.js',
        '/js/rehearsal.js',
        '/js/components/confirm.js',
        '/js/components/card-menu.js',
        '/js/components/library-filters.js',
        '/js/library-filter.js',
        '/js/be-the-voice.js',
        '/js/fly-song.js',
        '/js/components/fly-card.js',
        '/js/components/plus-moment.js',
        '/js/components/paused-note.js',
        '/js/components/private-plus.js',
        '/js/home-card-slot.js',
        '/js/components/ai-hide.js',
        '/js/soften-breaths.js',
        '/js/rehearsal-plan.js',
        '/js/voice-clips.js',
        '/js/components/voice-clips.js',
        '/js/singing-test/store.js',
        '/js/workout.js',
        '/js/reading-lines.js',
        '/js/results.js',
        '/js/components/course-card.js',
        '/js/song-shape.js',
        '/js/week-song.js',
        '/js/components/home-today-line.js',
        '/js/home-question.js',
        '/js/components/lazy-lesson.js',
        '/js/components/name-ask.js',
        '/js/components/also-started.js',
        '/js/gift-kind.js',
        '/js/play-along.js',
        '/js/voice-day.js',
        '/js/breaths.js',
        '/js/sing.js',
        '/js/course-clips.js',
        '/js/components/report-voice.js',
        '/js/singing-test/score.js',
        '/js/synth.js',
        '/js/whatsnext.js',
        '/js/left-off.js',
        '/js/lesson-steps.js',
        '/js/play-chords.js',
        '/js/notes.js',
    ];
    // preload_list.py: home end
        for (const module of HOME) preload(module);
    }
    // Fly the Song's own, and three.js, on its address alone: everything its first picture needs, asked for together, once Vue and main.js's own are in: those first, so who's here and which song are asked while these come (all at once, a
    // slow line shared itself among them, and the picture came two seconds later; 2026-12-23).
    if (opens === 'fly') {
        let here = 0;
        const rest = () => {
            here += 1;
            if (here !== first.length) return;
            for (const [file, integrity] of [['three.core.min.js', 'sha384-/2vXInuUL2LKgd3n86c5RIzG+YC7vk3zYPTknaEkF2H2sauHtaOrS8swZ+MURxU6'], ['three.module.min.js', 'sha384-35WaVqXNGvw49+RCXk67Ci9ebo55/5+CfirDbAVSG21KV8/7gO4xwIkhA5ZRcUHc']]) {
                preload(`https://cdn.jsdelivr.net/npm/three@0.184.0/build/${file}`, { integrity, crossOrigin: 'anonymous' });
            }
            for (const module of FLY) preload(module);
            for (const face of ['alegreya-latin-800', 'alegreya-sans-latin-700']) { // the start card's lettering
                document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous', href: `/fonts/${face}.woff2` }));
            }
        };
        for (const link of first) for (const end of ['load', 'error']) link.addEventListener(end, rest, { once: true });
    }
    let lessonAsked = false;
    window.stackapellaPreloadLesson = () => {
        if (lessonAsked) return;
        lessonAsked = true;
        // Never one the page has already asked for (game mode's list, preloaded as the page starts, shares a few).
        const asked = new Set([...document.querySelectorAll('link[rel=modulepreload]')].map((link) => link.getAttribute('href')));
        for (const module of LESSON) if (!asked.has(module)) preload(module);
    };
})();

// Game mode's own modules (js/game/modules.js imports them; serious mode never does), fetched as the page starts so
// they're in before the first game screen draws, with what they import (motion and the daily pick came a round trip
// late, 2026-11-08), and game mode's pixel type, which lesson 1's first screen is set in. Here, after the import map,
// never in theme-boot.js before it: Firefox ignores an import map that comes after a module load has begun, and the
// app never started (2026-11-02). With the service worker in control they come from its cache, as above.
(() => {
    if (navigator.serviceWorker?.controller) return;
    if (document.documentElement.dataset.skin !== 'game' || !document.querySelector('meta[name="stackapella-app"]')) return;
    // Written by tool/preload_list.py from js/game/modules.js and the import graph; tool/test.sh fails when it's stale.
    // preload_list.py: game begin
    const GAME = [
        '/js/game/chip.js',
        '/js/game/daily.js',
        '/js/game/ghost.js',
        '/js/game/title-card.js',
        '/js/game/tally.js',
        '/js/game/badge-news.js',
        '/js/game/stage-map.js',
        '/js/game/fresh.js',
        '/js/game/settings.js',
        '/js/components/boards.js',
        '/js/daily-pick.js',
        '/js/game/initials.js',
        '/js/game/motion.js',
        '/js/first-song.js',
        '/js/stores/projects.js',
        '/js/scoring.js',
        '/js/game/record.js',
        '/js/choir-take-state.js',
        '/js/project-title.js',
        '/js/song-titles.js',
    ];
    // preload_list.py: game end
    const asked = new Set([...document.querySelectorAll('link[rel=modulepreload]')].map((link) => link.getAttribute('href'))); // Fly the Song's list has a few of them
    for (const href of GAME) if (!asked.has(href)) document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href }));
    document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'font', type: 'font/woff2', crossOrigin: 'anonymous', href: '/fonts/stackapella-pixel.woff2' }));
})();

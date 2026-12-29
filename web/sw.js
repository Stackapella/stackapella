// Stackapella's service worker: lets the app install, and open without a connection.
//
// - Our own files: from this build's own cache (the whole app, precached as one build), the network only for a file it
//   doesn't hold (then kept). A page is served one build's files, never the next build's beside its own: a page left
//   open across a deploy got the new build's modules for whatever it imported next (the PWA update pass, 2026-11-14).
// - A new build's worker installs beside the running one and waits: it takes over when the page asks (Refresh in "A new
//   version is ready", or the app opened again before anything was done: js/sw-update.js), or when every page of the
//   old build has closed. Only a first install, with no worker before it, takes over at once.
// - Pinned CDN files (the version is in the URL, so they never change): cache first.
// - Everything else (fonts aside), including /api, passes through untouched.
//
// The kill switch: KILL = true, deployed, makes this worker take over at once, delete every cache of ours, unregister
// and reload every open page from the network (a worker that stranded installed users is undone by the next deploy:
// sw.js is never cached, at the origin or the edge). tests/flows/deploy.py proves it recovers a page stuck on a broken
// build. tool/serve.php sets it locally while tool/sw-kill.txt exists.
const KILL = false;

// One cache a build (the page registers /sw.js?build=<the server's build>): a new version installs a
// whole set of its own beside the running one's, never overwriting files the running one serves, and
// takes over only once all of it is in.
// A half-cached app is a choir missing its altos: keep the old voices singing until the new ones arrive.
const BUILD = new URL(self.location.href).searchParams.get('build') || 'dev';
const CACHE = `stackapella-v12-${BUILD}`;
const SHELL = [
    '/',
    '/index.html',
    '/css/app.css',
    '/css/painted.css', // the painted look; its paper and paintings (icons/app, icons/home) are kept as they're first drawn, plain color under them until then
    '/fonts/figtree-latin.woff2', // the reading face, offline too (the others are kept as they're first drawn)
    '/fonts/alegreya-latin-800.woff2', // every title
    '/fonts/noto-music-signs.woff2',
    '/manifest.webmanifest',
    '/icons/icon.svg',
    '/icons/favicon.svg',
    '/icons/santa-hat.svg',
    '/js/main.js',
    '/js/router.js',
    '/js/back-word.js',
    '/js/i18n.js',
    '/js/initials.js',
    '/js/levels.js',
    '/js/lazy.js',
    '/js/song-titles.js',
    '/js/song-versions.js',
    '/js/beta-status.js',
    '/js/screen-name.js',
    '/js/sw-update.js',
    '/js/automated.js',
    '/locales/en.json',
    '/js/audio.js',
    '/js/mic-choice.js',
    '/js/db.js',
    '/js/device.js',
    '/js/dsp.js',
    '/js/timing-check.js',
    '/js/mic-level.js',
    '/js/storage.js',
    '/js/theme.js',
    '/js/wav.js',
    '/js/ai-mark.js',
    '/js/stores/projects.js',
    '/js/stores/session.js',
    '/js/stores/session-live.js',
    '/js/pitchtrack.js',
    '/js/pitchtrack-worker.js',
    '/js/scoring.js',
    '/js/play-along-offered.js',
    '/js/recording-applies.js',
    '/js/chord-around.js',
    '/js/lesson-sums.js',
    '/js/sing-steps.js',
    '/js/song-key.js',
    '/js/sing.js',
    '/js/course.js',
    '/js/quality.js',
    '/js/mic-help.js',
    '/js/mic-advice.js',
    '/js/listening.js',
    '/js/celebrate.js',
    '/js/hosts.js',
    '/js/logo-mark.js',
    '/js/pitch-display.js',
    '/js/record-setup.js',
    '/js/api.js',
    '/js/request-line.js',
    '/js/silence.js',
    '/js/typed.js',
    '/js/one-run.js',
    '/js/api-mock.js',
    '/js/api-mode.js',
    '/js/schema.js',
    '/js/recorded-guides.js',
    '/js/breaths.js',
    '/js/soften-breaths.js',
    '/js/soften-worker.js',
    '/js/guide-voice.js',
    '/js/real-key.js',
    '/js/daily-cap.js',
    '/js/daily-pick.js',
    '/js/stores/catalogue.js',
    '/js/views/beta.js',
    '/js/beta.js',
    '/js/beta-outbox.js',
    '/js/earlier-takes.js',
    '/js/beta-drafts.js',
    '/js/feedback.js',
    '/js/beta-clip.js',
    '/js/components/beta.js',
    '/js/components/beta-clip.js',
    '/js/components/ai-licence.js',
    '/js/components/card-menu.js',
    '/js/components/contact-link.js',
    '/js/components/controls.js',
    '/js/components/count-in.js',
    '/js/game/effects.js',
    '/js/game/modules.js',
    '/js/game/combo.js',
    '/js/game/ghost.js',
    '/js/game/daily.js',
    '/js/game/badge-news.js',
    '/js/views/projects.js',
    '/js/views/studio.js',
    '/js/views/sing.js',
    '/js/views/print.js',
    '/js/views/score-sheet.js',
    '/js/sheet-files.js',
    '/js/paper-fit.js',
    '/js/views/read-lines.js',
    '/js/components/score-system.js',
    '/js/components/read-stave.js',
    '/js/views/learn.js',
    '/js/stores/learning.js',
    '/js/components/course-map.js',
    '/js/components/course-wall.js',
    '/js/components/course-part.js',
    '/js/components/fact-card.js',
    '/js/components/more-courses.js',
    '/js/components/course-card.js',
    '/js/components/bullseye.js',
    '/js/components/breath-hold.js',
    '/js/components/track-sheet.js',
    '/js/components/wave-lane.js',
    '/js/components/choose.js',
    '/js/components/selfcheck.js',
    '/js/lesson-steps.js',
    '/js/lesson-scores.js',
    '/js/courses.js',
    '/js/page-lesson.js',
    '/js/clip-lessons.js',
    '/js/under-mix.js',
    '/js/course-parts.js',
    '/js/sharpen.js',
    '/js/song-course.js',
    '/js/song-pieces.js',
    '/js/already-sing.js',
    '/js/song-offer.js',
    '/js/course-clips.js',
    '/js/vibrato.js',
    '/js/pitch-skills.js',
    '/js/ring.js',
    '/js/just.js',
    '/js/style-scores.js',
    '/js/flip-key.js',
    '/js/whistle.js',
    '/js/first-song.js',
    '/js/part-words.js',
    '/js/withheld.js',
    '/js/ear-rounds.js',
    '/js/flip-rest.js',
    '/js/harmony.js',
    '/js/keep-song.js',
    '/js/components/keep-song.js',
    '/js/views/plus-course.js',
    '/js/views/ideas.js',
    '/js/views/kite.js',
    '/js/flight-found.js',
    '/js/components/flight-note.js',
    '/js/kite-game.js',
    '/js/kite-watercolor.js',
    '/js/flight-choice.js',
    '/js/flight-ears.js',
    '/js/flight-pace.js',
    '/js/flight-plane.js',
    '/js/flight-praise.js',
    '/js/flight-friend.js',
    '/js/flight-parts.js',
    '/js/flight-pause.js',
    '/js/flight-line.js',
    '/js/flight-together.js',
    '/js/flight-both.js',
    '/js/flight-replay.js',
    '/js/flight-world/home.js',
    '/js/flight-world/index.js',
    '/js/flight-world/worlds.js',
    '/js/flight-world/books.js',
    '/js/flight-world/books/1.js',
    '/js/flight-world/books/2.js',
    '/js/flight-world/books/3.js',
    '/js/flight-world/books/4.js',
    '/js/flight-world/books/5.js',
    '/js/flight-world/books/6.js',
    '/js/flight-world/books/7.js',
    '/js/flight-world/books/8.js',
    '/js/flight-world/books/9.js',
    '/js/flight-world/books/10.js',
    '/js/flight-world/places.js',
    '/js/flight-world/wander.js',
    '/js/flight-world/passes.js',
    '/js/flight-world/words-way.js',
    '/js/flight-world/passages.js',
    '/js/flight-world/canyon.js',
    '/js/flight-world/formations.js',
    '/js/flight-world/skimmed.js',
    '/js/flight-world/ledges.js',
    '/js/flight-world/lay.js',
    '/js/flight-world/close.js',
    '/js/flight-world/land.js',
    '/js/flight-world/landing.js',
    '/js/flight-world/far-places.js',
    '/js/flight-world/scenery.js',
    '/js/flight-world/light.js',
    '/js/flight-world/mornings.js',
    '/js/flight-world/near.js',
    '/js/flight-world/lets-go.js',
    '/js/flight-world/line-lights.js',
    '/js/flight-world/northern.js',
    '/js/flight-world/tube-way.js',
    '/js/flight-world/opening.js',
    '/js/flight-world/start-lens.js',
    '/js/flight-world/sky.js',
    '/js/flight-world/range.js',
    '/js/flight-world/clouds.js',
    '/js/flight-world/falls.js',
    '/js/flight-world/trees.js',
    '/js/flight-world/build.js',
    '/js/flight-world/rails.js',
    '/js/flight-world/railway.js',
    '/js/flight-world/weather.js',
    '/js/flight-world/paper.js',
    '/js/flight-world/paint.js',
    '/js/flight-world/bake.js',
    '/js/flight-world/brush.js',
    '/js/flight-world/life/beasts.js',
    '/js/flight-world/life/birds.js',
    '/js/flight-world/life/cast.js',
    '/js/flight-world/life/footing.js',
    '/js/flight-world/life/landmap.js',
    '/js/flight-world/life/life.js',
    '/js/flight-world/life/listen.js',
    '/js/flight-world/life/meadow.js',
    '/js/flight-world/life/rig.js',
    '/js/flight-world/life/spray.js',
    '/js/flight-world/life/train.js',
    '/js/flight-world/life/whale.js',
    '/js/flight-world/wonders/index.js',
    '/js/flight-world/wonders/when.js',
    '/js/flight-world/wonders/moments.js',
    '/js/flight-world/wonders/rare-house.js',
    '/js/flight-world/wonders/rare-sky.js',
    '/js/flight-world/wonders/rare-guests.js',
    '/js/flight-world/wonders/flocks.js',
    '/js/flight-world/wonders/herds.js',
    '/js/flight-world/wonders/lights.js',
    '/js/flight-world/wonders/made.js',
    '/js/flight-world/wonders/farewell.js',
    '/js/flight-world/wonders/finale.js',
    '/js/flight-frame.js',
    '/js/flight-camera.js',
    '/js/flight-chimes.js', '/js/flight-choir.js',
    '/js/flight-beside.js',
    '/js/flight-layers.js',
    '/js/flight-offer.js',
    '/js/flight-air.js',
    '/js/flight-birds.js',
    '/js/flight-ribbon.js',
    '/js/flight-twine.js',
    '/js/flight-pair.js',
    '/js/flight-wave.js',
    '/js/flight-moment-sounds.js',
    '/js/flight-bells.js',
    '/js/flight-better.js',
    '/js/flight-advice.js',
    '/js/flight-today.js',
    '/js/flight-music.js',
    '/js/flight-music-score.js',
    '/js/flight-music-follow.js',
    '/js/flight-music-voice.js',
    '/js/flight-music-play.js',
    '/js/flight-music-worker.js',
    '/js/flight-victory.js',
    '/js/flight-lyrics.js',
    '/js/flight-paper.js',
    '/js/flight-cover.js',
    '/js/flight-next.js',
    '/js/flight-hold.js',
    '/js/flight-held.js',
    '/js/flight-hang.js',
    '/js/flight-advice.js',
    '/js/flight-again.js',
    '/js/flight-given.js',
    '/js/flight-taste.js',
    '/js/flight-unheard.js',
    '/js/flight-guide.js',
    '/js/flight-half-card.js',
    '/js/flight-harmony.js',
    '/js/flight-middle.js',
    '/js/flight-mics.js',
    '/js/flight-reach.js',
    '/js/flight-round.js',
    '/js/flight-notes.js',
    '/js/flight-written.js',
    '/js/flight-stand-in.js',
    '/js/flight-staff.js',
    '/js/flight-take.js',
    '/js/flight-film.js',
    '/js/flight-said.js',
    '/js/flight-share.js',
    '/js/flight-trials.js',
    '/js/flight-voice.js',
    '/js/flight-waits.js',
    '/js/flight-sign.js',
    '/js/flight-songs.js',
    '/js/components/flight-choir.js',
    '/js/components/flight-height.js',
    '/js/components/flight-keep.js',
    '/js/components/flight-lead.js',
    '/js/components/flight-look.js',
    '/js/flight-veil.js',
    '/js/components/flight-listen.js',
    '/js/components/flight-mic.js',
    '/js/components/flight-watch.js',
    '/js/components/flight-words.js',
    '/js/flight-words.js',
    '/js/components/flight-picker.js',
    '/js/components/flight-today.js',
    '/js/components/flight-share.js',
    '/js/components/flight-plus.js',
    '/js/plus-prices.js',
    '/js/components/flight-stars.js',
    '/js/components/flight-ways.js',
    '/js/views/requests.js',
    '/js/views/voices.js',
    '/js/views/own-choir.js',
    '/js/views/choir-together.js',
    '/js/stores/ideas.js',
    '/js/views/reset.js',
    '/js/voice-clips.js',
    '/js/voice-day.js',
    '/js/experiments.js',
    '/js/experiments/part1.js',
    '/js/components/voice-care.js',
    '/js/components/timing-line.js',
    '/js/components/credit.js',
    '/js/components/share-idea.js',
    '/js/components/idea-voice.js',
    '/js/components/exercise.js',
    '/course/course.json',
    '/course/cooldown.json',
    '/course/first-song.json',
    '/course/page-redirects.json',
    '/course/warmups.json',
    '/course/plus/courses.json',
    '/course/plus/vibrato/course.json',
    '/course/plus/folk/course.json',
    '/course/plus/pitch/course.json',
    '/course/plus/ear/course.json',
    '/course/plus/counterpoint/course.json',
    '/course/plus/improvising-harmony/course.json',
    '/course/plus/breath/course.json',
    '/course/plus/barbershop/course.json',
    '/js/views/auth.js',
    '/js/auth-next.js',
    '/js/views/settings.js',
    '/js/public/lang-menu.js',
    '/js/views/storage.js',
    '/js/views/voice.js',
    '/js/views/workout.js',
    '/js/views/rehearse.js',
    '/js/components/rehearsal-plans.js',
    '/js/stores/rehearsals.js',
    '/js/rehearsal-plan.js',
    '/js/rehearsal-merge.js',
    '/js/views/plus.js',
    '/js/views/reminders.js',
    '/js/views/school.js',
    '/js/components/report-voice.js',
    '/js/qr.js',
    '/js/reminders.js',
    '/js/stores/plan.js',
    '/js/components/cloud.js',
    '/js/components/trim.js',
    '/js/stores/account.js',
    '/js/components/account.js',
    '/js/turns.js',
    '/js/sing2.js',
    '/js/turnstile.js',
    '/js/components/install.js',
    '/js/install-prompt.js',
    '/js/components/account-wall.js',
    '/js/components/voice-note.js',
    '/js/components/home.js',
    '/js/components/home-song.js',
    '/js/components/home-question.js',
    '/js/components/home-today-line.js',
    '/js/components/confirm.js',
    '/js/listen.js',
    '/js/mic-check.js',
    '/js/next-up.js',
    '/js/be-the-voice.js',
    '/js/own-choir.js',
    '/js/choir-take-check.js',
    '/js/choir-take-tune.js',
    '/js/guided-capture.js',
    '/js/components/guided-notes.js',
    '/js/own-choir-state.js',
    '/js/own-choir-player.js',
    '/js/components/joined-choirs.js',
    '/js/components/choir-panel.js',
    '/js/ai-voices.js',
    '/js/ai-choice.js',
    '/js/progress-measures.js',
    '/js/ai-counts.js',
    '/js/components/ai-hide.js',
    '/js/components/ai-off.js',
    '/js/voice-take.js',
    '/js/components/share-voice.js',
    '/js/library-filter.js',
    '/js/components/library-filters.js',
    '/js/results.js',
    '/js/camera.js',
    '/js/gem-spec.js',
    '/js/glass.js',
    '/js/patch.js',
    '/js/notes.js',
    '/js/play-along.js',
    '/js/play-chords.js',
    '/js/note-names.js',
    '/js/song-news.js',
    '/js/unit-song.js',
    '/js/livevoice.js',
    '/js/kept-takes.js',
    '/js/sync.js',
    '/js/trim.js',
    '/js/polish.js',
    '/js/waitforme.js',
    '/js/report.js',
    '/js/badges.js',
    '/js/boss.js',
    '/js/workout.js',
    '/js/warmup.js',
    '/js/warmup-merge.js',
    '/js/song-shape.js',
    '/js/stores/warmups.js',
    '/js/views/warmup.js',
    '/js/views/warmup-builder.js',
    '/js/mp3.js',
    '/js/zip.js',
    '/js/whatsnext.js',
    '/js/share.js',
    '/js/transcribe.js',
    '/js/hum.js',
    '/js/midi.js',
    '/js/musicxml.js',
    '/js/sheet-import.js',
    '/js/print-score.js',
    '/js/score-pages.js',
    '/js/engrave.js',
    '/js/engrave-glyphs.js',
    '/js/note-values.js',
    '/js/staff-layout.js',
    '/js/spelling.js',
    '/js/song-credit.js',
    '/js/drone.js',
    '/js/tuning.js',
    '/js/reading-lines.js',
    '/js/lyrics.js',
    '/js/arrange.js',
    '/js/creator.js',
    '/js/stores/templates.js',
    '/js/creator-audio.js',
    '/js/views/create.js',
    '/js/views/template.js',
    '/js/views/join.js',
    '/js/views/early.js',
    '/js/views/groups.js',
    '/js/components/choir-plan.js',
    '/js/components/class-licence.js',
    '/js/views/practice-set.js',
    '/js/components/set-player.js',
    '/js/views/practise-away.js',
    '/js/practice-set.js',
    '/js/practice-set-render.js',
    '/js/practice-set-store.js',
    '/js/group-songs.js',
    '/js/rehearsal.js',
    '/js/share-moment.js',
    '/js/week-song.js',
    '/js/words-mic.js',
    '/js/unit1-voices.js',
    '/js/welcome-back.js',
    '/js/your-song-on.js',
    '/js/your-song.js',
    '/js/your-song-parts.js',
    '/js/song-part.js',
    '/js/song-thread.js',
    '/js/arrived-song.js', // the song someone arrived at as their song, loaded with Home's thread
    '/js/components/song-email.js',
    '/js/components/week-song.js',
    '/js/licence.js',
    '/js/components/together.js',
    '/js/components/tomorrow-calendar.js',
    '/js/components/stripe-link.js',
    '/js/components/studio.js',
    '/js/components/appearance.js',
    '/js/components/theme-switch.js',
    '/js/colors.js',
    '/js/theme-boot.js',
    '/js/fly-boot.js',
    '/js/fly-paper.js',
    '/js/fly-song-facts.js',
    '/js/fly-song-painting.js',
    '/js/flight-cards.js',
    '/js/flight-bangles.js',
    '/js/flight-count.js',
    '/js/flight-one-paper.js',
    '/js/flight-film-paper.js',
    '/js/flight-key.js',
    '/js/flight-star.js',
    '/js/flight-wash.js',
    '/js/components/paper-opening.js',
    '/js/preload.js',
    '/js/old-browser.js',
    '/js/boot-watch.js',
    '/js/stores/appearance.js',
    '/js/components/create/check.js',
    '/js/components/create/chords.js',
    '/js/components/create/chord-chart.js',
    '/js/components/create/chord-walk.js',
    '/js/components/playhead.js',
    '/js/lane-painter.js',
    '/js/song-painting.js',
    '/js/new-here.js',
    '/js/components/new-here.js',
    '/js/components/badges.js',
    '/js/components/initials.js',
    '/js/funnel.js',
    '/js/components/create/editor.js',
    '/js/components/create/from-project.js',
    '/js/components/create/parts.js',
    '/js/components/create/roll.js',
    '/js/components/create/save.js',
    '/js/components/create/setup.js',
    '/js/components/create/director-import.js',
    '/js/components/create/sheet-import.js',
    '/js/components/create/sing-line.js',
    '/js/stores/sharing.js',
    '/js/components/share.js',
    '/js/components/video-preview.js',
    '/js/components/gift-card.js',
    '/js/gift-kind.js',
    '/js/components/whatsnext.js',
    '/js/components/pitch-chart.js',
    '/js/stores/cloud.js',
    '/js/stores/prefs.js',
    '/js/components/mic.js',
    '/js/components/mic-help.js',
    '/js/components/chord-moment.js',
    '/js/home-card-slot.js',
    '/js/components/home-explore.js',
    '/js/fly-song.js',
    '/js/fly-news.js',
    '/js/components/fly-card.js',
    '/js/components/fly-news.js',
    '/js/components/news-ask.js',
    '/js/components/director-choir.js',
    '/js/components/name-ask.js',
    '/js/components/song-moment.js',
    '/js/held-note.js',
    '/js/song-line.js',
    '/js/components/song-line.js',
    '/js/components/chord-again.js',
    '/js/chord-again.js',
    '/js/chord-shapes.js',
    '/js/chord-diagram.js',
    '/js/components/chord-box.js',
    '/js/day-one-note.js',
    '/js/harmony-line.js',
    '/js/next-part.js',
    '/js/two-phrases.js',
    '/js/components/week-then-now.js',
    '/js/components/hear-first.js',
    '/js/components/ear-rounds.js',
    '/js/components/session-wrap.js',
    '/js/components/skill-line.js',
    '/js/asks.js',
    '/js/ask-ledger.js',
    '/js/news-emails.js',
    '/js/backup.js',
    '/js/components/screen-loading.js',
    '/js/components/then-and-now.js',
    '/js/components/voice-card.js',
    '/js/components/lesson-ui.js',
    '/js/components/note-keyboard.js',
    '/js/grand-chord.js',
    '/js/components/create/hum-tune.js',
    '/js/components/listening.js',
    '/js/components/voice-capture.js',
    '/js/components/first-note.js',
    '/js/components/choir-settings.js',
    '/js/components/choir-gallery-row.js',
    '/js/choir-gallery.js',
    '/js/choir-steps.js',
    '/js/choir-sample.js',
    '/js/choir-take-state.js',
    '/js/components/choir-guest.js',
    '/js/components/choir-head.js',
    '/js/components/choir-player.js',
    '/js/components/choir-waiting.js',
    '/js/components/sing/choir-review.js',
    '/js/you-choir-on.js',
    '/js/components/choir-banner.js',
    '/js/singing-test/store.js',
    '/js/singing-test/warmup.js',
    '/js/views/singing-test.js',
    '/js/components/already-sing-card.js',
    '/js/components/singing-test-card.js',
    '/js/components/singing-test-board.js',
    '/js/singing-test/items.js',
    '/js/singing-test/measure.js',
    '/js/singing-test/play.js',
    '/js/singing-test/run.js',
    '/js/singing-test/score.js',
    '/js/capture-scale.js',
    '/js/components/level-meter.js',
    '/js/components/mic-check.js',
    '/js/components/results.js',
    '/js/components/lesson-complete.js',
    '/js/components/song-bars.js',
    '/js/components/song-end.js',
    '/js/components/song-part-end.js',
    '/js/components/song-move.js',
    '/js/components/voice-clips.js',
    '/js/components/welcome-back.js',
    '/js/components/boss.js',
    '/js/components/plus-high.js',
    '/js/components/plus-moment.js',
    '/js/components/paused-note.js',
    '/js/components/private-plus.js',
    '/js/components/part-limit.js',
    '/js/components/early-access.js',
    '/js/components/emailed-note.js',
    '/js/components/learn-visual.js',
    '/js/home.js',
    '/js/home-question.js',
    '/js/home-today.js',
    '/js/home-today-store.js',
    '/js/left-off.js',
    '/js/countries.js',
    '/js/views/course.js',
    '/js/components/version.js',
    '/js/components/page.js',
    '/js/version.js',
    '/js/move.js',
    '/js/theory.js',
    '/js/bars.js',
    '/js/backing.js',
    '/js/accent-colours.js',
    '/js/views/moved.js',
    '/js/views/contact.js',
    '/js/views/notices.js',
    '/js/components/sing/choir-take.js',
    '/js/components/sing/chooser.js',
    '/js/components/sing/coach.js',
    '/js/components/sing/hearing.js',
    '/js/components/sing/frame.js',
    '/js/components/sing/sheets.js',
    '/js/components/sing/lane.js',
    '/js/components/sing/parts.js',
    '/js/components/sing/recorded.js',
    '/js/components/sing/resing.js',
    '/js/components/sing/stage.js',
    '/js/components/sing/chord-strip.js',
    '/js/components/sing/recording.js',
    '/js/components/sing/ring-meter.js',
    '/js/components/birth.js',
    '/js/sounds.js',
    '/sounds/stars-1.mp3',
    '/sounds/stars-2.mp3',
    '/sounds/stars-3.mp3',
    '/sounds/mic-ready.mp3',
    '/sounds/special.mp3',
    '/sounds/bird-trill.mp3',
    '/sounds/bird-reply.mp3',
    '/sounds/bird-chatter.mp3',
    '/sounds/bird-far.mp3',
    '/sounds/bird-call.mp3',
    '/sounds/bird-wren.mp3',
    '/js/components/sing/staff.js',
    '/js/components/icon.js',
    '/js/components/painted.js',
    '/js/public/season.js',
    '/js/components/ui.js',
    '/js/components/dialogs.js',
    '/js/components/song-sheet.js',
    '/js/components/headphones.js',
    '/js/components/not-saved.js',
    '/js/components/notes.js',
    '/js/components/practice.js',
    '/js/components/form.js',
    '/js/components/gems.js',
    '/js/components/invite-card.js',
    '/js/components/key-control.js',
    '/js/errors.js',
    '/js/first-screen.js',
    '/js/sentry-envelope.js',
    '/js/sound-log.js',
    '/js/notice-words.js',
    '/js/instruments.js',
    '/js/band.js',
    '/js/band-style.js',
    '/js/instrument-parts.js',
    '/js/usage.js',
    '/js/tool-range.js',
    '/js/teams.js',
    '/js/live-beat.js',
    '/js/tried-backfill.js',
    '/js/result-card.js',
    '/js/components/share-result.js',
    '/js/components/lazy-results.js',
    '/js/components/lazy-lesson.js',
    '/js/lazy-stores.js',
    '/js/project-title.js',
    '/js/components/daily-share.js',
    '/js/components/boards.js',
    '/js/views/challenge.js',
    '/js/practice.js',
    '/js/synth.js',
    '/js/synth-worker.js',
    '/js/guides.js',
    '/js/templates.js',
    '/js/first-phrase.js',
    '/js/opening.js',
    '/js/openings.js',
    '/js/components/lanes.js',
    '/js/first-week.js',
    '/js/one-path.js',
    '/js/one-path-merge.js',
    '/js/one-path-on.js',
    '/js/components/one-path.js',
    '/js/components/also-started.js',
    '/templates/index.json',
    '/templates/amazing-grace.json',
    '/templates/amazing-grace-line.json',
    '/templates/are-you-sleeping.json',
    '/templates/happy-birthday.json',
    '/templates/michael-row.json',
    '/templates/twinkle-twinkle-little-star.json',
    '/templates/row-row-row.json',
    '/templates/los-pollitos-dicen.json',
    '/engine/clock.js',
    '/engine/engine.js',
    '/engine/recorder-worklet.js',
    'https://cdn.jsdelivr.net/npm/vue@3.5.44/dist/vue.esm-browser.prod.js',
];

// The app's own addresses (every route in router.js; tests/sw-routes.test.js keeps them in step);
// every other page is the server's.
const APP_ROUTE = /^\/(?:$|index\.html$|p\/[\w-]+(?:\/(?:sing|print))?\/?$|styleguide(?:\/game)?\/?$|(?:record|beta)(?:\/[\w-]*)?\/?$|signin(?:\/link)?\/?$|settings(?:\/(?:reminders|classes))?\/?$|account\/(?:export|password)\/?$|class(?:\/[\w-]+)?\/?$|storage\/?$|voice(?:\/test(?:\/how)?)?\/?$|workout\/?$|rehearse\/[\w-]+\/[\w-]+\/?$|plus\/?$|learn(?:\/[cs])?(?:\/[\w-]+)?(?:\/lines)?\/?$|verify\/?$|reset\/?$|email\/(?:confirm|revert)\/?$|create(?:\/[\w-]+)?\/?$|t\/[\w-]+(?:\/(?:sheet|choir))?\/?$|(?:join|early|invite|choir|challenge)\/[\w-]+\/?$|choir\/join\/[\w-]+\/?$|groups(?:\/[\w-]+(?:\/set)?)?\/?$|ideas(?:\/[\w-]+)?\/?$|requests\/?$|voices\/?$|start-fresh\/?$|fly-the-song\/?$|cooldown\/?$|warmup\/?$|away\/?$|moved\/?$|contact\/?$|notices?\/?$|admin(?:\/(?!sign-in|sign-out|second-factor)[\w-]+(?:\/[\w-]+)?)?\/?$)/;

/**
 * Caches every file of the app, or none: a file that fails (a folder the server doesn't serve, say)
 * fails the install, so the version already running stays in charge and the app keeps working. The
 * open pages are told which files failed, and log it.
 */
async function precache() {
    const cache = await caches.open(CACHE);
    const results = await Promise.allSettled(SHELL.map(async (url) => {
        const response = await fetch(new Request(url, { cache: 'reload' }));
        if (!response.ok) throw new Error(`${response.status} ${url}`);
        return [url, response];
    }));
    const failed = results.filter((r) => r.status === 'rejected').map((r) => r.reason?.message ?? String(r.reason));
    if (failed.length) {
        for (const client of await self.clients.matchAll({ includeUncontrolled: true })) client.postMessage({ type: 'install-failed', failed });
        throw new Error(`The new version could not cache: ${failed.join(', ')}`);
    }
    await Promise.all(results.map((r) => cache.put(...r.value)));
}

// Refresh pressed while this build still precaches (js/sw-update.js) never waits on it: the install ends at once, this
// worker takes over, the files it doesn't hold yet come from the network (fromBuild keeps each), and the precache
// finishes behind it. Before, Refresh waited on the precache, seconds on a slow line (Hillel, 2026-11-14).
let installed = Promise.resolve();
let hurry;
const hurried = new Promise((resolve) => (hurry = resolve));

self.addEventListener('install', (event) => {
    if (KILL) {
        event.waitUntil(self.skipWaiting());
        return;
    }
    // From the network, not the browser's cache: a new version's files, never a mix with the old.
    // The carried files come over now, while the old version and its cache are still in charge.
    // A first install takes over at once; a new build waits for its pages to ask (or for the old build's to close).
    installed = precache()
        .then(() => caches.keys())
        .then((keys) => carryOver(keys.filter((key) => key.startsWith('stackapella-') && key !== CACHE)))
        .then(() => (self.registration.active ? null : self.skipWaiting()));
    event.waitUntil(Promise.race([installed, hurried]));
});

// A page asking the new build to take over, waiting or still installing (js/sw-update.js): it reloads once this worker
// is in charge. The rest of a hurried precache keeps the worker alive until it's done.
self.addEventListener('message', (event) => {
    if (event.data?.type !== 'skip-waiting') return;
    hurry();
    event.waitUntil(Promise.all([self.skipWaiting(), installed.catch((error) => console.warn('The precache behind a Refresh failed; files come from the network', error))]));
});

/**
 * Pinned files kept as they're used rather than precached (MP3 export's encoder, fetched only when
 * someone exports an MP3). Their address names the exact version, so they never change: a new
 * version copies them from the old cache as it installs, instead of losing them until the next time
 * online.
 */
const CARRIED = ['https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js', 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js', 'https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.min.js', 'https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.core.min.js'];

/** The CARRIED files the old caches hold, copied into this version's. */
async function carryOver(old) {
    const cache = await caches.open(CACHE);
    for (const key of old) {
        const before = await caches.open(key);
        for (const url of CARRIED) {
            const hit = (await cache.match(url)) ? null : await before.match(url);
            if (hit) await cache.put(url, hit);
        }
    }
}

self.addEventListener('activate', (event) => {
    if (KILL) {
        event.waitUntil(
            caches
                .keys()
                .then((keys) => Promise.all(keys.filter((key) => key.startsWith('stackapella-')).map((key) => caches.delete(key))))
                .then(() => self.registration.unregister())
                .then(() => self.clients.matchAll({ type: 'window' }))
                .then((pages) => Promise.all(pages.map((page) => page.navigate(page.url).catch(() => null)))),
        );
        return;
    }
    event.waitUntil(
        caches
            .keys()
            // Only the app's own old caches: on one origin (local, self-hosted) the free tools' worker
            // keeps its tools-* caches beside these (docs/tools-plan.md).
            .then((keys) => Promise.all(keys.filter((key) => key.startsWith('stackapella-') && key !== CACHE).map((key) => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

/**
 * /?landing: on one host, the landing for anyone (the app's logo), which the server renders, so a worker the app
 * installed must not answer it with the app shell (landing_audio's after-the-app step).
 */
function landing(url) {
    return url.pathname === '/' && url.searchParams.has('landing');
}

self.addEventListener('fetch', (event) => {
    if (KILL) return; // everything from the network while this worker unregisters
    const request = event.request;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.pathname.startsWith('/api/')) {
        return;
    }
    // A real instrument's version never changes (contract/instruments.md): kept for good once fetched.
    const instrumentFile = /\/instruments\/[a-z][a-z0-9-]+\/[^/]+\/./.test(url.pathname) && !url.pathname.endsWith('/index.json');
    const pinned = url.hostname === 'cdn.jsdelivr.net' || instrumentFile;
    if (pinned) {
        event.respondWith(caches.match(request).then((hit) => hit ?? fetchAndKeep(event, request)));
    } else if (url.origin === self.location.origin && url.pathname.startsWith('/js/admin/')) {
        // The admin's code is never kept: it's fetched fresh each time (docs/beta-singers-plan.md),
        // past the browser's own cache too, so a deploy shows at once.
        event.respondWith(fetch(fresh(request)));
    } else if (request.mode === 'navigate' && landing(url)) {
        // The landing is the server's; offline, the app's logo still opens the app rather than the browser's error page.
        event.respondWith(fetch(request).catch(() => fromBuild(event, request, '/index.html')));
    } else if (request.mode === 'navigate' && !APP_ROUTE.test(url.pathname)) {
        // A server page (sign-in, the second factor, public pages): never stored as the app shell.
    } else if (url.origin === self.location.origin && (request.mode === 'navigate' || APP_FILE.test(url.pathname))) {
        // An app address (like /p/123) is the app shell; the app's own files are this build's.
        const key = request.mode === 'navigate' ? '/index.html' : request;
        event.respondWith(fromBuild(event, request, key));
    }
    // Anything else of ours (/up, the build's own answer; media; the server's pages' files) passes through untouched.
});

// The app's own files, as the server serves them (WebAppController::SERVED): kept per build. Never /up, which says
// which build the server runs now, nor anything the server answers fresh. (contract/ and tests/fixtures/ are the local
// mock API's answers and sounds, which production never serves: kept so the flows' offline app still has them.)
const APP_FILE = /^\/(?:(?:js|engine|css|icons|sounds|fonts|templates|locales|course|contract|tests\/fixtures)\/|manifest\.webmanifest$|index\.html$)/;

let missed = false; // said once a worker: a file this build should hold wasn't there

/**
 * This build's copy, so a page gets one build's files; one it doesn't hold (or holds broken) from the network, kept, and
 * the cached copy (or any) when that fails too: never a blank page for a file the precache missed.
 */
async function fromBuild(event, request, key) {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(key);
    if (hit?.ok) return hit;
    if (hit && !missed) {
        missed = true;
        console.warn('A cached file was broken; asking the network', typeof key === 'string' ? key : key.url);
        // Counted once a worker (anonymous: sw_cache_broken), so how often a kept build breaks can be read.
        // Not for a robot (js/automated.js; a worker may lack navigator.webdriver, so its headless user agent too).
        if (!(self.navigator?.webdriver === true || /HeadlessChrome/.test(self.navigator?.userAgent ?? ''))) fetch('/api/counts', { method: 'POST', body: JSON.stringify({ events: [{ kind: 'sw_cache_broken' }], signedIn: false }), headers: { 'Content-Type': 'application/json' }, credentials: 'omit', keepalive: true }).catch(() => console.info('sw_cache_broken not counted'));
    }
    try {
        return await fetchAndKeep(event, request, key);
    } catch (error) {
        return hit ?? (await caches.match(key)) ?? Promise.reject(error);
    }
}

/**
 * The request, asking the server whether it changed (the browser's cache would otherwise answer for
 * a few minutes after a deploy, and old modules could load beside new ones). Unchanged, the server
 * answers 304 and nothing is downloaded again.
 */
function fresh(request) {
    if (request.mode === 'navigate') return new Request(request.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'follow' });
    return new Request(request, { cache: 'no-cache' });
}

/**
 * Answers from the network, and keeps a copy (the worker stays alive until it's kept). Not while a newer build's worker
 * is installing or waiting: the server then runs that build, so its file isn't this build's, and kept here it would be
 * served beside this build's own for good (Sentry JAVASCRIPT-G, 2026-11-29: a new dialogs.js beside an old plan.js).
 */
async function fetchAndKeep(event, request, key = request) {
    const sameOrigin = new URL(request.url).origin === self.location.origin;
    const response = await fetch(sameOrigin ? fresh(request) : request);
    const outdated = sameOrigin && !!(self.registration.installing || self.registration.waiting);
    if (response.ok && !outdated) {
        const copy = response.clone();
        const keeping =
            key === '/index.html'
                ? // Only the app's own shell is kept as the shell: a server page answering an app
                  // address (the coming-soon page at /) must never become what the app opens offline.
                  copy.text().then((html) => html.includes('<div id="app"></div>') && caches.open(CACHE).then((cache) => cache.put(key, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))))
                : caches.open(CACHE).then((cache) => cache.put(key, copy));
        event.waitUntil(keeping.catch((error) => console.warn('Not kept for offline use', key, error)));
    }
    return response;
}

// ---- Practice reminders (js/reminders.js; contract/api.md reminders.devices.*) --------------------

/** A value the app kept in IndexedDB's `meta` store, or null (the database is never made here). */
function kept(key) {
    return new Promise((resolve) => {
        const request = indexedDB.open('stackapella');
        request.onupgradeneeded = () => request.transaction.abort(); // no database yet: nothing kept
        request.onerror = () => resolve(null);
        request.onsuccess = () => {
            const database = request.result;
            if (!database.objectStoreNames.contains('meta')) {
                database.close();
                resolve(null);
                return;
            }
            const get = database.transaction('meta').objectStore('meta').get(key);
            get.onsuccess = () => {
                resolve(get.result ?? null);
                database.close();
            };
            get.onerror = () => {
                resolve(null);
                database.close();
            };
        };
    });
}

// Every push shows a notification (Safari ends a subscription that gets one without), worded in
// the learner's language from what the app kept; a tap opens the course (or the push's own url).
self.addEventListener('push', (event) => {
    event.waitUntil(
        (async () => {
            let data = {};
            try {
                data = event.data?.json() ?? {};
            } catch {
                data = {};
            }
            const words = (await kept('reminderWords')) ?? { title: 'Time to sing', body: 'A few minutes of practice keeps your weekly goal going.' };
            await self.registration.showNotification(words.title, { body: words.body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'practice', data: { url: data.url ?? '/learn' } });
        })(),
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const url = new URL(event.notification.data?.url ?? '/learn', self.location.origin);
    if (url.origin !== self.location.origin) return; // only ever our own pages
    event.waitUntil(
        (async () => {
            const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
            const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
            if (open) {
                // The app moves there itself (never mid-take): reloading the window could cut a recording.
                await open.focus();
                open.postMessage({ type: 'navigate', path: url.pathname + url.search });
            } else {
                await self.clients.openWindow(url.href);
            }
        })(),
    );
});

// The push service renewed the subscription: the account hears of it by the device's token alone.
self.addEventListener('pushsubscriptionchange', (event) => {
    event.waitUntil(
        (async () => {
            const device = await kept('reminderDevice');
            const key = event.oldSubscription?.options?.applicationServerKey;
            if (!device || !key) return;
            const subscription = event.newSubscription ?? (await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
            await fetch(`/api/reminders/devices/${encodeURIComponent(device.id)}`, {
                method: 'PUT',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Device-Token': device.token },
                body: JSON.stringify(subscription.toJSON()),
                credentials: 'omit',
            });
        })(),
    );
});

"""Hear yourself as a choir (track B, phase 3; docs/own-choir-app-plan.md; js/own-choir.js), on the mock with own_choir on
for the tab: the song's sheet has one row for it; the page asks for the terms once (English, one button); Start singing
opens Sing on a choir project; a take sent as the clip (its first 30 seconds from beat 0, a 16-bit WAV, the part) makes a
song that is on its way, then ready: Home's one quiet notice, the page's Listen, and the studio playing every part as
"AI voice made from your singing"; Delete and Stop in styled confirmations. Off, the sheet has no such row.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects, t  # noqa: E402
from first_week_a11y import check  # noqa: E402

SESSION = "(await import('/js/stores/session.js')).session"
LABEL = "AI voice made from your singing"



def checked(f, screen, failures):
    """first_week_a11y's check under prefers-reduced-motion, as new_screens_a11y runs it; then motion as before."""
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, screen, failures)
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})

def tab(f, on):
    f.run(f"sessionStorage.setItem('stackapella.mockOwnChoir', '{'1' if on else '0'}'); sessionStorage.setItem('stackapella.mockChoirState', 'fresh'); sessionStorage.removeItem('stackapella.mockChoir');")


def sheet(f, song="Amazing Grace"):
    card = f"[...document.querySelectorAll('#home-songs [data-song-card]')].find((c) => c.textContent.includes({json.dumps(song)}))"
    f.run("document.querySelector('[data-browse-all]')?.click()")
    f.wait(card, what=f"{song}'s card")
    f.run(f"{card}.querySelector('button').click()")
    f.wait(f"document.querySelector('[role=dialog]')?.innerText.includes({json.dumps(song)})", what="the song's sheet")


def journey(f):
    # A guest with the switch on: no choir to ask for, so no call (a 401 would be a page error on every guest page).
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('h1')")
    tab(f, True)
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]') || document.querySelector('h1')")
    f.wait("(await import('/js/stores/account.js')).account.config?.ownChoir === true", what="own_choir on")
    assert not f.js("(globalThis.mockCalls ?? []).some((op) => op.startsWith('ownChoir.'))"), "a guest's pages never ask for a choir"
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    tab(f, False)
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    clear_projects(f)
    sheet(f)
    assert not f.js("document.querySelector('[data-song-choir]')"), "no choir row while it's off"
    f.press("Escape")

    # On, with no saved voice yet: the sheet says nothing about it (Hillel, 2026-11-29: only when we have their voice model);
    # the choir page is the way in, then the terms once.
    tab(f, True)
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#home-songs [data-song-card]') || document.querySelector('[data-browse-all]')")
    f.wait("(await import('/js/stores/account.js')).account.config?.ownChoir === true", what="own_choir on")
    sheet(f)
    assert not f.js("document.querySelector('[data-song-choir], [data-song-voice-choice]')"), "a choir way in on the sheet with no saved voice"
    f.press("Escape")
    f.go("/t/amazing-grace/choir", "document.querySelector('[data-choir-agree]')")
    f.shot("terms")
    f.run("document.querySelector('[data-choir-agree]').click()")
    f.wait("document.querySelector('[data-choir-start]')", what="Start singing")
    assert "free" in f.js("document.querySelector('[data-choir-quota]')?.textContent ?? ''"), "the free one is said"
    f.no_sideways("the choir page")
    # Hillel's start design (2026-11-22): the song over the title, on the content's column; two steps, the first holding
    # the choices and the one main action; the free line in the footer under it.
    assert f.js("document.querySelector('[data-header-column] [data-header-eyebrow]')?.textContent.trim()") == "Amazing Grace", "the song isn't over the title"
    left = f.js("[document.querySelector('[data-header-column] h1'), document.querySelector('[data-choir-steps]')].map((e) => Math.round(e.getBoundingClientRect().left))")
    assert left[0] <= left[1] <= left[0] + 1, f"the header isn't on the content's column: {left}"
    assert f.js("document.querySelectorAll('[data-choir-step]').length") == 2
    assert f.js("document.querySelector('[data-choir-step=\"1\"] [data-choir-start]') && document.querySelectorAll('.btn-primary').length === 1"), "one main action, inside step 1"
    body = f.js("document.querySelector('[data-choir-step=\"1\"] [data-step-body]')?.textContent.trim() ?? ''")
    assert body == t(f, "ownChoir.intro.oneBody"), f"step 1's muted body, asking for the tune's notes: {body!r}"
    sent = f.js("(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()")
    assert "oc_step:headphones" in sent, f"the funnel's headphones step counted: {[k for k in sent if k.startswith('oc_')]}"
    assert f.js("!!document.querySelector('[data-choir-foot] [data-choir-quota]')"), "the free line isn't in the footer"
    assert f.js("document.querySelector('[data-choir-foot] [data-choir-help]')?.getAttribute('href')?.endsWith('/help/your-choir')"), "no help link in the footer"
    # The smallest words are 13 px (Hillel).
    small = f.js("[...document.querySelectorAll('[data-choir-page] *, [data-header-column] *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => getComputedStyle(e).fontSize + ' ' + e.tagName + '.' + e.className + ' ' + e.textContent.trim().slice(0, 30))")
    assert not small, f"words under 13 px: {small}"
    f.no_sideways("the choir's start")
    f.shot("start")

    # Hillel: four tunes to choose from for the 30 seconds; step 1 names the one chosen, and the choice is remembered. The
    # server's recommended slow tune comes first and is the default (Hillel, 2026-11-28: Happy Birthday sounds robotic),
    # tagged "Best for your voice", with why said once.
    assert f.js("document.querySelectorAll('[data-clip-song]').length") == 4
    assert f.js("document.querySelector('[data-clip-song=\"amazing-grace\"]').getAttribute('aria-checked')") == "true", "the recommended slow tune isn't the default"
    assert f.js("[...document.querySelectorAll('[data-clip-best]')].map((b) => b.closest('[data-clip-song]').dataset.clipSong).join()") == "amazing-grace", "one tag, on the recommended tune"
    assert f.js("document.querySelector('[data-clip-slow-line]').textContent.trim()") == t(f, "ownChoir.intro.slowLine")
    assert f.js("Math.round(document.querySelector('[data-clip-song]').getBoundingClientRect().height)") >= 60, "the tune cards are under 60 px"
    f.run("document.querySelector('[data-clip-song=\"amazing-grace\"]').click()")
    f.wait("document.querySelector('[data-clip-song=\"amazing-grace\"]').getAttribute('aria-checked') === 'true'", what="the tune chosen")
    f.shot("start-choice")
    f.go("/t/amazing-grace/choir?api=mock&scenario=&as=member", "document.querySelector('[data-clip-song]')")
    assert f.js("document.querySelector('[data-clip-song=\"amazing-grace\"]').getAttribute('aria-checked')") == "true", "the choice wasn't remembered"
    # Every visit starts on Amazing Grace (Hillel, 2026-12-20): a tune picked holds through a reload of this visit, while a
    # Happy Birthday remembered from before is dropped, and another song's page starts on Amazing Grace too.
    f.run("document.querySelector('[data-clip-song=\"voice-capture\"]').click()")
    f.go("/t/amazing-grace/choir?api=mock&scenario=&as=member", "document.querySelector('[data-clip-song]')")
    assert f.js("document.querySelector('[data-clip-song=\"voice-capture\"]').getAttribute('aria-checked')") == "true", "a pick lost on reload"
    f.run("sessionStorage.removeItem('stackapella.clipSong'); localStorage.setItem('stackapella.clipSong', 'voice-capture')")
    f.go("/t/silent-night/choir?api=mock&scenario=&as=member", "document.querySelector('[data-clip-song]')")
    assert f.js("document.querySelector('[data-clip-song=\"amazing-grace\"]').getAttribute('aria-checked')") == "true", "a new visit not on Amazing Grace"
    assert f.js("localStorage.getItem('stackapella.clipSong')") is None, "the old remembered tune kept"
    f.go("/t/amazing-grace/choir?api=mock&scenario=&as=member", "document.querySelector('[data-clip-song]')")
    # The free choir is the song they sing (Hillel): Happy Birthday's tune makes Happy Birthday, and the page says so.
    f.run("document.querySelector('[data-clip-song=\"voice-capture\"]').click()")
    f.wait("document.querySelector('[data-choir-quota]')?.textContent.includes('Happy Birthday')", what="the free choir named, once, under Start")
    f.run("document.querySelector('[data-clip-song=\"amazing-grace\"]').click()")
    f.wait("!document.querySelector('[data-choir-quota]')?.textContent.includes('Happy Birthday')", what="this page's song, sung")
    # Its own tune, with headphones: Sing the whole song (the take becomes the lead); not without headphones.
    f.run("document.querySelector('[data-headphones-pick] [role=radio]:nth-child(1)').click()")
    f.wait("document.querySelector('[data-you-choir-whole]')", what="Sing the whole song")
    f.run("document.querySelector('[data-headphones-pick] [role=radio]:nth-child(2)').click()")
    f.wait("!document.querySelector('[data-you-choir-whole]')", what="no whole song without headphones")
    # Headphones beside the tune (Hillel: "You make two choices and click sing to start"): without, nothing plays.
    assert not f.js("document.body.innerText.includes('Headphones on, so only your voice is recorded')"), "the old headphones line is back"
    f.run("document.querySelector('[data-headphones-pick] [role=radio]:nth-child(2)').click()")
    f.wait("document.querySelector('[data-headphones-pick]').dataset.answer === 'no'", what="no headphones chosen")
    f.run("document.querySelector('[data-headphones-pick]').scrollIntoView({ block: 'center' })")
    f.shot("start-picks")

    # Start singing: Sing on a choir project. A take (a steady tone, 20 s, from beat 0) goes as the clip, as Make my choir sends it.
    f.run("document.querySelector('[data-choir-start]').click()")
    # Hillel: first, the note they'd like to start on (the app's find-your-note), with Use the usual key.
    f.wait("document.querySelector('[data-first-note] [data-first-note-usual]')", what="the first-note step")
    f.shot("first-note")
    # The take's first frame is the take (Hillel's bug, 2026-11-23): every change to the page watched from the tap, and
    # the chooser never once in it.
    f.run("""window.sawChooser = false; window.chooserWatch?.disconnect();
        window.chooserWatch = new MutationObserver(() => { if (document.querySelector('[data-chooser]')) window.sawChooser = true; });
        window.chooserWatch.observe(document.documentElement, { childList: true, subtree: true });""")
    f.run("document.querySelector('[data-first-note-usual]').click()")
    f.wait("/^\\/p\\/[\\w-]+\\/sing$/.test(location.pathname)", what="Sing on the choir project")
    f.wait("(async () => (await import('/js/stores/session.js')).session.practice?.sing?.way === 'whole')()", what="the take's way set")
    f.run("await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));")
    f.run("window.chooserWatch.disconnect()")
    assert f.js("window.sawChooser") is False, "the way chooser showed before the choir take"
    clip_project = f.js("location.pathname.split('/')[2]")
    assert f.js(f"""(async () => {{ const s = await import('/js/stores/projects.js'); await s.loadProjects(); return s.projects.all.find((x) => x.id === {json.dumps(clip_project)})?.choir?.noHeadphones; }})()""") is True, "the no-headphones take isn't marked"
    # A silent run: nothing reaches the speakers (the play bus at 0 on the audio clock), and stopping puts it back.
    silent = f.js("""(async () => { const { engine, unlock } = await import('/js/audio.js'); await unlock();
        engine.play({ fromSeconds: 0, bpm: 90, silent: true }); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const off = engine.playBus.gain.value; await engine.stop(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return [off, engine.playBus.gain.value]; })()""")
    assert silent == [0, 1], f"silent run: {silent}"
    # The voice-capture song, whatever the song (Hillel, 2026-11-22): a project only for the take, for Amazing Grace.
    made = f.js(f"""(async () => {{ const s = await import('/js/stores/projects.js'); await s.loadProjects(); const p = s.projects.all.find((x) => x.id === {json.dumps(clip_project)});
        return {{ id: p.template.id, forId: p.choir?.forTemplateId }}; }})()""")
    assert made == {"id": "amazing-grace", "forId": "amazing-grace"}, made
    # The melody, the whole song, with no part picker and no voice type shown (any octave).
    f.wait("""(async () => { const { session } = await import('/js/stores/session.js'); const { tunePart } = await import('/js/own-choir.js');
        const focus = session.parts.find((p) => p.id === session.practice?.focus);
        return focus && focus.templatePartKey === tunePart(session.project.template) && session.practice?.sing?.way === 'whole'; })()""", what="Sing on the tune")
    f.wait("document.querySelector('[data-choir-ready]')", what="the take's screen")
    assert not f.js("document.querySelector('[data-sing-part-picker]') || document.querySelector('[data-sing-part-name]')"), "a voice type shown for the choir's take"
    key_word = f.js("(await import('/js/i18n.js')).t('studio.meta.key', { key: '' }).trim()")
    assert key_word not in f.js("document.querySelector('[data-choir-ready]').innerText"), "a key shown for the choir's take (its tune may change key)"
    f.shot("clip-sing")
    # Hillel: the clip's count-in is one bar of the song's metre, counted 1 2 3 (4), large and fading, then the singing.
    counted = f.js("""(async () => {
        const audio = await import('/js/audio.js'); await audio.unlock(); audio.engine.setLoopback(true);
        sessionStorage.setItem('stackapella.headphones', '1');
        const S = await import('/js/stores/session.js'); const seen = []; let big = false;
        await S.startRecording();
        const metre = S.session.countInBeats;
        for (let i = 0; i < 600 && S.session.countIn !== null; i++) {
            const n = S.session.countIn; if (n && seen[seen.length - 1] !== n) seen.push(n);
            big ||= !!document.querySelector('[data-count-big]');
            await new Promise((r) => requestAnimationFrame(r));
        }
        await S.finishRecording({ interrupted: true });
        return { seen, metre, big };
    })()""")
    beats = f.js("(async () => { const { session } = await import('/js/stores/session.js'); return Number(String(session.project.timeSignature || '4/4').split('/')[0]); })()")
    expected = list(range(1, (4 if beats == 2 else beats) + 1))
    assert counted["seen"] == expected and counted["metre"] == len(expected) and counted["big"], counted
    f.run("(await import('/js/stores/session.js')).startRecording()")
    f.wait("document.querySelector('[data-count-big] span')?.textContent.trim() === '2'", what="the count-in's 2")
    assert t(f, "ownChoir.take.getReady") in f.js("document.querySelector('[data-recording-stage]').innerText"), "when to sing isn't said"
    f.shot("count-in")
    f.run("await (await import('/js/stores/session.js')).finishRecording({ interrupted: true })")
    # As Make my choir sends it: Amazing Grace's own opening (the recommended tune), for Amazing Grace; then the take's project goes.
    tune = f.js("(async () => { const m = await import('/js/own-choir.js'); return m.tunePart(await m.clipTemplate()); })()")
    f.run("""const { sendClip } = await import('/js/own-choir.js');
        const samples = new Float32Array(48000 * 20).map((_, i) => 0.3 * Math.sin(i / 20));
        window.choirRequest = await sendClip({ templateId: 'amazing-grace', clipTemplateId: 'amazing-grace', partKey: (await import('/js/own-choir.js')).tunePart(await (await import('/js/own-choir.js')).clipTemplate()), samples, sampleRate: 48000, startSeconds: -0.5, guide: false });""")
    clip = f.js("globalThis.mockChoirClip")
    assert clip.get("guide") is False and clip["templateId"] == "amazing-grace" and clip["clipTemplateId"] == "amazing-grace" and clip["partKey"] == tune and clip["offsetFrames"] == 0 and clip["frames"] == 48000 * 20 - 24000 and len(clip["sha256"]) == 64, clip
    # The studio's project for the song, as the ready page makes one.
    project = f.js("""(async () => { const { startFromTemplate } = await import('/js/stores/projects.js'); const { loadTemplate } = await import('/js/templates.js');
        return (await startFromTemplate(await loadTemplate('amazing-grace'), { keyChosen: true, choir: { requestId: window.choirRequest.id } })).id; })()""")

    # Ready by the next look (the mock makes it at once): Home's notice first (opening the choir page would mark it heard),
    # then the page's Listen, the studio's parts made from their singing.
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('[data-choir-notice]')")
    f.shot("notice")
    f.run("document.querySelector('[data-choir-notice] button').click()")
    f.wait("document.querySelector('[data-choir-play]') && document.querySelector('[data-choir-learn-part]')", what="the ready song")
    assert not f.js("document.querySelector('[data-choir-progress]')"), "a count of none"
    assert f.js("!document.querySelector('[data-choir-learn-part]').classList.contains('btn-primary')"), "learning is a quiet option"
    # Hillel: "compare your original, to you with choir around, or full choir": Listen to, for everyone, remembered.
    f.wait("document.querySelector('[data-listen-to]')", what="Listen to")
    assert not f.js("document.querySelector('[data-choir-low-voice]')"), "a low-voice line on a song as written"
    options = f.js("[...document.querySelectorAll('[data-listen]')].map((b) => b.textContent.trim())")
    # Their recording of this song fits it, so they're heard in their choir too, though it isn't a whole-song take (js/you-choir-on.js).
    assert options == [t(f, "ownChoir.version.fullChoir"), t(f, "ownChoir.version.youChoir"), t(f, "ownChoir.version.justYou")], options
    f.shot("ready")
    # In their choir by their 30 seconds: Share still sends the full choir, their recording private, and it says so.
    f.run("await (await import('/js/audio.js')).unlock(); document.querySelector('[data-listen=withChoir]').click()")
    f.wait(f"document.querySelector('[data-share-full]')?.textContent.trim() === {json.dumps(t(f, 'ownChoir.share.fullOnly'))}", what="what Share sends, said")
    said = "document.querySelector('[data-choir-play]').textContent.trim() === " + json.dumps(t(f, "ownChoir.review.pause"))
    f.wait(f"{said}", timeout=30, what="them in their choir, playing on that one tap")
    f.run("document.querySelector('[data-choir-play]').click()")
    f.wait(f"!({said})", what="stopped")
    f.run("document.querySelector('[data-listen=recording]').click()")  # Just you
    f.run("document.querySelector('[data-choir-play]').click()")
    f.wait("(document.querySelector('[data-choir-play]').textContent.trim() === " + json.dumps(t(f, "ownChoir.review.pause")) + ")", what="their recording playing")
    f.run("document.querySelector('[data-choir-play]').click()")
    # With a whole-song take (mockChoirLead): You + choir, their take as the lead.
    f.run("sessionStorage.setItem('stackapella.mockChoirLead', '1'); await (await import('/js/own-choir.js')).loadOwnChoir({ force: true })")
    f.wait("(await import('/js/own-choir.js')).ownChoir.data && document.querySelectorAll('[data-listen]').length === 3", what="You + choir, now their whole take")
    f.run("document.querySelector('[data-listen=withChoir]').click()")  # them in it: one tap plays
    # In the mix whether it plays as parts or rendered in its room (Small room by default since 2026-11-24).
    f.wait("(async () => { const a = await import('/js/audio.js'); const p = await import('/js/own-choir-player.js'); return a.engine.playing && p.choirPlaying.heard.includes('lead-take'); })()", timeout=30, what="their take as the lead")
    f.run("document.querySelector('[data-choir-play]').click()")
    f.go("/t/amazing-grace/choir?api=mock&scenario=&as=member", "document.querySelector('[data-listen-to]')")
    assert f.js("document.querySelector('[data-listen=withChoir]').getAttribute('aria-pressed')") == "true", "Listen to wasn't remembered"
    f.shot("ready-you-choir")
    # Share follows it: You + choir shares their take as the lead, and the sheet says it's their own singing.
    f.run("document.querySelector('[data-choir-share]').click()")
    f.wait("/^\\/p\\/[\\w-]+$/.test(location.pathname) && document.querySelector('[data-share-real-voice]')", timeout=30, what="the share sheet with their own singing")
    assert f.js("(async () => (await import('/js/stores/session.js')).session.project?.choir?.lead)()") is True, "the shared project's lead isn't their take"
    f.shot("share-real-voice")
    f.press("Escape")
    # Your recording: Share shares the full choir, and says the recording stays private.
    f.go("/t/amazing-grace/choir?api=mock&scenario=&as=member", "document.querySelector('[data-listen-to]')")
    f.run("document.querySelector('[data-listen=recording]').click()")
    f.wait("document.querySelector('[data-share-full]')", what="the full choir is what's shared")
    f.run("document.querySelector('[data-listen=choir]').click()")  # back to the full choir
    f.run("sessionStorage.removeItem('stackapella.mockChoirLead'); await (await import('/js/own-choir.js')).loadOwnChoir({ force: true })")
    # A low voice's arrangement: one quiet line.
    f.run("sessionStorage.setItem('stackapella.mockChoirLow', '1'); await (await import('/js/own-choir.js')).loadOwnChoir({ force: true })")
    f.wait("document.querySelector('[data-choir-low-voice]')", what="the low-voice line")
    f.shot("ready-low-voice")
    f.run("sessionStorage.removeItem('stackapella.mockChoirLow'); await (await import('/js/own-choir.js')).loadOwnChoir({ force: true })")
    # A re-recording that made a weaker voice is never silently thrown away (mockVoiceKept): this song used the earlier
    # voice, said once, and the new one is a tap away for the next songs.
    assert not f.js("document.querySelector('[data-choir-voice-kept]')"), "a kept-voice line on a song made from its own take"
    f.run("sessionStorage.setItem('stackapella.mockVoiceKept', 'held'); await (await import('/js/own-choir.js')).loadOwnChoir({ force: true })")
    f.wait("document.querySelector('[data-choir-use-new]')", what="the earlier voice kept, the new one offered")
    assert f.js("document.querySelector('[data-choir-voice-kept] p').textContent.trim()") == t(f, "ownChoir.ready.keptClearer")
    assert f.js("document.querySelector('[data-choir-use-new]').textContent.trim()") == t(f, "ownChoir.ready.useNew")
    f.shot("ready-voice-kept")
    failures = []  # accessibility (first_week_a11y's check: names, AA contrast in every theme, focus, 44 px, reduced motion, reflow)
    checked(f, "own-choir-voice-kept", failures)
    assert not failures, "\n".join(failures)
    f.run("document.querySelector('[data-choir-use-new]').focus(); document.querySelector('[data-choir-use-new]').click()")
    f.wait("!document.querySelector('[data-choir-voice-kept]')", what="the new one taken, the line gone")
    f.wait("document.activeElement?.matches('[data-choir-ready-title]')", what="focus on the song's title, the line gone")
    assert f.js("(async () => (await import('/js/own-choir.js')).ownChoir.data.voice.held)()") is None, "the held voice is still held"
    f.wait(f"document.querySelector('[data-toasts]')?.textContent.includes({json.dumps(t(f, 'ownChoir.ready.usedNew'))})", what="the toast saying the next songs use it")
    f.run("(await import('/js/components/ui.js')).toasts.list = []")
    # A new take that couldn't be used: this song from the earlier voice, why, and nothing to choose.
    f.run("sessionStorage.setItem('stackapella.mockVoiceKept', 'quiet'); await (await import('/js/own-choir.js')).loadOwnChoir({ force: true })")
    f.wait("document.querySelector('[data-choir-voice-kept-why=quiet]')", what="the unusable take's line")
    line = f.js("document.querySelector('[data-choir-voice-kept] p').textContent.trim()")
    assert line == f"{t(f, 'ownChoir.ready.keptUnusable')} {t(f, 'ownChoir.failed.detail.quiet')}", line
    assert not f.js("document.querySelector('[data-choir-use-new]')"), "nothing to choose for an unusable take"
    f.shot("ready-voice-unusable")
    f.run("sessionStorage.removeItem('stackapella.mockVoiceKept'); await (await import('/js/own-choir.js')).loadOwnChoir({ force: true })")
    assert f.js("!!document.querySelector('[data-choir-share]')"), "Share beside Download"
    assert not f.js("document.querySelector('[data-choir-stop]')"), "no Stop on a ready song"
    # The finished track plays here, every part on the engine; a second press stops it.
    f.run("(await import('/js/audio.js')).unlock(); document.querySelector('[data-choir-play]').click()")
    f.wait("(async () => { const a = await import('/js/audio.js'); const p = await import('/js/own-choir-player.js'); return a.engine.playing && p.choirPlaying.parts.length === 4; })()", timeout=30, what="the finished track playing")
    # Tap a part to mute it, heard at once with nothing started again; one always stays on.
    heard = "(await import('/js/own-choir-player.js')).choirPlaying.heard"
    lane = "document.querySelector('[data-choir-lane-key={0}]')"
    started = f.js("(await import('/js/audio.js')).engine.playing.startTime")
    f.run(lane.format("alto") + ".click()")
    f.wait(f"(async () => {heard}.join() === 'soprano,tenor,bass')()", what="the alto muted")
    assert f.js("(await import('/js/audio.js')).engine.parts.get('choir:alto').mix.audible") is False, "the alto still sounds"
    assert f.js(lane.format("alto") + ".getAttribute('aria-pressed')") == "false" and f.js("document.querySelector('[data-choir-mode]').textContent.trim()") == t(f, "ownChoir.version.own")
    assert f.js("(await import('/js/audio.js')).engine.playing?.startTime ?? null") in (None, started), "muting started it again"
    for part in ("soprano", "tenor", "bass"):
        f.run(lane.format(part) + ".click()")
    assert f.js("document.querySelectorAll('[data-choir-lanes] [aria-pressed=true]').length") == 1, "every part muted"
    f.run("document.querySelector('[data-listen=choir]').click()")
    f.wait("document.querySelectorAll('[data-choir-lanes] [aria-pressed=true]').length === 4", what="the full choir again")
    f.run("if ((await import('/js/audio.js')).engine.playing) document.querySelector('[data-choir-play]').click()")
    f.wait("(async () => !(await import('/js/audio.js')).engine.playing)()", what="paused")
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('h1')")
    assert not f.js("document.querySelector('[data-choir-notice]')"), "seen: the notice is gone"
    f.go(f"/p/{project}", "document.querySelectorAll('canvas').length > 3")
    f.wait(f"{SESSION}.guidesVersion > 0 && !Object.values({SESSION}.guideVoices).some((v) => v?.loading)", timeout=30, what="the voices")
    assert f.js(f"Object.values({SESSION}.guideVoices).filter((v) => v?.kind === 'real' && v.choir).length") == 4, "four parts made from their singing"
    f.wait("document.querySelectorAll('[data-status] [data-ai-voice=tag]').length === 4", what="each row says AI")
    f.shot("studio")

    # Delete this choir, then Stop: styled confirmations naming what goes.
    f.go("/t/amazing-grace/choir?api=mock&scenario=&as=member", "document.querySelector('[data-choir-delete]')")
    f.run("document.querySelector('[data-choir-delete]').click()")
    f.wait("document.querySelector('[role=dialog] form .btn-danger')", what="the delete confirmation")
    assert "Amazing Grace" in f.js("document.querySelector('[role=dialog] h2').textContent")
    f.shot("delete")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    # The voice is kept (Hillel: "store a model to make it easier"): the next song is one tap, no singing.
    # Hillel's start design: a saved voice is step 1 done (a check), Make my choir its one action, Sing again instead a
    # link that opens the singing choices, with Use my saved voice to go back. The link never touches the button.
    f.wait("document.querySelector('[data-choir-again]') && document.querySelector('[data-choir-resing]')", what="Make my choir from the saved voice")
    assert not f.js("document.querySelector('[data-choir-start]') || document.querySelector('[data-clip-song]')"), "the singing choices beside a saved voice"
    assert f.js("document.querySelector('[data-choir-step-state]').dataset.choirStepState") == "saved", "step 1 isn't the saved voice"
    gap = f.js("(() => { const a = document.querySelector('[data-choir-again]').getBoundingClientRect(), b = document.querySelector('[data-choir-resing]').getBoundingClientRect(); return Math.max(b.left - a.right, b.top - a.bottom); })()")
    assert gap >= 8, f"the button and the link touch: {gap}"
    f.shot("again")
    f.run("document.querySelector('[data-choir-resing]').click()")
    f.wait("document.querySelector('[data-choir-start]') && document.querySelector('[data-choir-use-saved]') && document.querySelector('[data-clip-song]')", what="singing again, with Use my saved voice")
    f.shot("again-resing")
    f.run("document.querySelector('[data-choir-use-saved]').click()")
    f.wait("document.querySelector('[data-choir-again]') && !document.querySelector('[data-choir-start]')", what="back to the saved voice")
    # A voice made from the recommended slow tune itself: no "sing it slowly instead" (tests/own-choir-clip.test.js has the offer).
    assert not f.js("!!document.querySelector('[data-choir-better]')"), "a slow tune's voice offered the slow tune"
    # Hillel's 1b: while it's made, each part's real state and how many are ready (the mock holds it being made here).
    f.run("sessionStorage.setItem('stackapella.mockChoirMaking', '1')")
    f.run("document.querySelector('[data-choir-again]').click()")
    f.run("await (await import('/js/own-choir.js')).loadOwnChoir({ force: true })")
    f.wait("document.querySelectorAll('[data-choir-wait] [data-choir-part]').length === 4", what="each part's state while it's made")
    states = f.js("[...document.querySelectorAll('[data-choir-part]')].map((li) => li.dataset.choirPartStatus)")
    assert states == ["ready", "making", "waiting", "waiting"], states
    count = f.js("(await import('/js/i18n.js')).t('ownChoir.wait.partsReady', { n: 1, count: 4 })")
    assert f.js("document.querySelector('[data-choir-parts-count]').textContent.trim()") == count, count
    f.no_sideways("the parts while it's made")
    f.shot("waiting-parts")
    f.run("sessionStorage.removeItem('stackapella.mockChoirMaking')")
    # On its way (the mock makes it at the next look, so it may already be ready): either way it came from the saved voice.
    f.wait("document.querySelector('[data-choir-wait]') || document.querySelector('[data-choir-play]')", what="made from the saved voice")
    assert not f.js("globalThis.mockChoirClip?.sha256"), "no clip sent: the saved voice made it"
    # Settings shows the voice kept, and deletes it in a styled confirmation that names what goes and what stays.
    f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('[data-saved-voice]')")
    f.run("document.querySelector('[data-saved-voice-delete]').click()")
    f.wait("document.querySelector('[role=dialog] form .btn-danger')", what="the delete voice confirmation")
    body = f.js("document.querySelector('[role=dialog] form p').textContent")
    assert "Songs already made stay" in body, body
    f.shot("settings-voice")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait("!document.querySelector('[data-saved-voice]')", what="the voice gone from Settings")
    # The song made from the saved voice is ready, and a ready song's page has no Stop (it's off a celebratory screen):
    # it's deleted first, then Stop turns everything off.
    f.go("/t/amazing-grace/choir?api=mock&scenario=&as=member", "document.querySelector('[data-choir-delete]') || document.querySelector('[data-choir-stop]')")
    assert not f.js("document.querySelector('[data-choir-delete]') && document.querySelector('[data-choir-stop]')"), "no Stop beside a ready song"
    if f.js("!!document.querySelector('[data-choir-delete]')"):
        f.run("document.querySelector('[data-choir-delete]').click()")
        f.wait("document.querySelector('[role=dialog] form .btn-danger')", what="the delete confirmation")
        f.run("document.querySelector('[role=dialog] form').requestSubmit()")
        f.wait("document.querySelector('[data-choir-stop]')", what="Stop, once no song is ready")
    f.run("document.querySelector('[data-choir-stop]').click()")
    f.wait("document.querySelector('[role=dialog] form .btn-danger')", what="the stop confirmation")
    f.run("document.querySelector('[role=dialog] form').requestSubmit()")
    f.wait("location.pathname === '/'", what="home, everything deleted")
    clear_projects(f)


if __name__ == "__main__":
    run("own_choir", journey)

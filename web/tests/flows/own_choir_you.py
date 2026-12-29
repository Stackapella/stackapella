"""You + choir (js/you-choir-on.js; Hillel, 2026-12-08; on for everyone since 2026-12-29): with headphones on Amazing Grace the
whole song is offered, on; the take's screen says so and how long; and on the result the full choir is still first and the one
that plays, with the singer in it one tap away, free. Another song sung on its own page keeps its own switch, off until it's
chosen. The whole take is sung to its end and Make my choir pressed: the clip and the whole take beside it both go.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects, t  # noqa: E402
from own_choir_take import FLAGS, loopback, singing  # noqa: E402

WHOLE = "document.querySelector('[data-you-choir-whole]')"
PLAYING = "(async () => { const a = await import('/js/audio.js'); const p = await import('/js/own-choir-player.js'); return a.engine.playing ? p.choirPlaying.heard.join() : ''; })()"


def start(f, song="amazing-grace"):
    f.go("/settings?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.run(FLAGS + "localStorage.setItem('stackapella.clipHeadphones', 'yes'); sessionStorage.removeItem('stackapella.clipSong');")
    clear_projects(f)
    f.go(f"/t/{song}/choir?api=mock&scenario=&as=member", "document.querySelector('[data-choir-agree], [data-choir-start]')")
    f.run("document.querySelector('[data-choir-agree]')?.click()")
    f.wait("document.querySelector('[data-choir-start]')", what="Start singing")


def sing_it(f):
    """From the choir's page to the take's screen."""
    f.run("document.querySelector('[data-choir-start]').click()")
    f.wait("document.querySelector('[data-first-note-usual]')", what="the first-note step")
    f.run("document.querySelector('[data-first-note-usual]').click()")
    f.wait("document.querySelector('[data-choir-ready]')", what="the take's screen")


def journey(f):
    # Silent Night on its own page: its own switch, off until chosen, and never two.
    start(f, "silent-night")
    f.run("document.querySelector('[data-clip-song=silent-night]').click()")
    f.wait(f"document.querySelector('[data-clip-whole]') && !{WHOLE}", what="another song's own switch")
    assert f.js("(await import('/js/own-choir.js')).clipPick.whole") is False, "on without being chosen"
    start(f)
    f.wait(f"{WHOLE} && !document.querySelector('[data-clip-whole]')", what="the whole song offered, once")
    assert f.js(f"{WHOLE}.getAttribute('aria-checked') ?? {WHOLE}.querySelector('[role=switch]')?.getAttribute('aria-checked')") == "true", "not on"
    f.run(f"{WHOLE}.scrollIntoView({{ block: 'center' }})")
    f.shot("offer")
    # Not without headphones.
    f.run("document.querySelector('[data-headphones-pick] [role=radio]:nth-child(2)').click()")
    f.wait(f"!{WHOLE}", what="no whole song without headphones")
    f.run("document.querySelector('[data-headphones-pick] [role=radio]:nth-child(1)').click()")
    f.wait(f"{WHOLE}", what="offered again")
    sing_it(f)
    assert f.js("(await import('/js/stores/session.js')).session.project.choir.whole") is True, "not the whole song"
    assert f.js("document.querySelectorAll('[data-choir-word-line]').length") == 4, "not all of its lines"
    # The result: a choir with a whole take of theirs.
    f.run("sessionStorage.removeItem('stackapella.mockChoirMaking'); sessionStorage.setItem('stackapella.mockChoirLead', '1');")
    f.run("""const { sendClip, tunePart, clipTemplate } = await import('/js/own-choir.js');
        await sendClip({ templateId: 'amazing-grace', clipTemplateId: 'amazing-grace', partKey: tunePart(await clipTemplate()), samples: new Float32Array(48000 * 30).map((_, i) => 0.3 * Math.sin(i / 20)), sampleRate: 48000, startSeconds: 0 });""")
    f.go("/t/amazing-grace/choir?api=mock&scenario=&as=member", "document.querySelector('[data-listen-to]')")
    options = f.js("[...document.querySelectorAll('[data-listen]')].map((b) => [b.textContent.trim(), b.getAttribute('aria-pressed')])")
    assert [o[0] for o in options][:2] == [t(f, "ownChoir.version.fullChoir"), t(f, "ownChoir.version.youChoir")] and options[0][1] == "true", f"the full choir first: {options}"
    f.run("await (await import('/js/audio.js')).unlock(); document.querySelector('[data-choir-play]').click()")
    f.wait(f"{PLAYING}.then((p) => p && !p.includes('lead-take'))", timeout=30, what="the full choir playing first")
    f.run("document.querySelector('[data-choir-play]').click()")
    f.wait(f"{PLAYING}.then((p) => !p)", what="stopped")
    f.run("document.querySelector('[data-listen=withChoir]').click()")
    f.wait(f"{PLAYING}.then((p) => p.includes('lead-take') && p.split(',').length === 4)", timeout=30, what="them in it, in one tap: their take as the tune")
    assert f.js("document.querySelector('[data-choir-lane-key=you]').getAttribute('aria-pressed')") == "true", "their lane isn't on"
    f.no_sideways("You + choir")
    f.shot("you-choir")
    f.run("sessionStorage.removeItem('stackapella.mockChoirLead');")

    # Sung to its end (it stops by itself), and made into a choir: the 30 seconds' clip, with the whole take beside it, go out.
    start(f)
    f.wait(f"{WHOLE}", what="the whole song offered once more")
    sing_it(f)
    f.mic_checked()
    loopback(f)
    f.run("document.querySelector('[data-choir-record]').click()")
    singing(f)
    f.wait("document.querySelector('[data-choir-make]:enabled, [data-choir-force]:enabled')", timeout=75, what="the review, once the song has ended")
    assert f.js("globalThis.mockChoirClip ?? null") is None, "sent before they said so"
    f.run("document.querySelector('[data-choir-make]:enabled, [data-choir-force]:enabled').click()")
    f.wait("document.querySelector('[data-choir-wait]')", timeout=30, what="the choir being made from the whole take")
    clip, lead = f.js("[mockChoirClip, mockChoirLead]")
    assert clip["clipTemplateId"] == "amazing-grace" and lead and lead["frames"] > clip["frames"] > 0, (clip, lead)
    f.run("sessionStorage.removeItem('stackapella.mockChoirMaking'); sessionStorage.removeItem('stackapella.mockChoir');")
    clear_projects(f)


if __name__ == "__main__":
    run("own_choir_you", journey)

"""A take that can't be saved (js/stores/session.js, keepUnsaved): with the storage made to fail, as when a phone breaks a save off, the singing stays on the screen and is
said not to be saved, with Try again: on Just recorded, on the part's row in the studio, and on Fly the Song's end card, where no link is made of it either. Once the storage
is well again, Try again saves the whole of it, and nothing says it any more.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, ROOT, SING, lift_off  # noqa: E402
from resing import setup_dialogs  # noqa: E402

BROKEN = """window.realPut ??= IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'audio') throw new DOMException('Broken off', 'AbortError'); return window.realPut.apply(this, a); };"""
WELL = "IDBObjectStore.prototype.put = window.realPut"
UNSAVED = f"{SESSION}.session.parts.find((p) => p.unsaved)"
# How much of the part's take the device has, of what's on the screen.
KEPT = "(async () => {{ const s = await import('/js/stores/session.js'); const part = s.session.parts.find((p) => p.frames > 0); const there = await (await import('/js/db.js')).getAudio(part.id); return [there?.length ?? 0, s.takeOf(part).length]; }})()".replace("{{", "{").replace("}}", "}")


# The messages about it that show, and those only told to a screen reader.
# Where the song is, by the sound's own clock.
BEAT = f"((window.fakeSinger.c.currentTime - Number({ROOT}.dataset.kiteStart)) / Number({ROOT}.dataset.kiteSpb))"
SAID = "['[data-toasts] [data-toast-tone=error]:not([data-quiet])', '[data-toasts] [data-toast-tone=error][data-quiet]'].map((q) => document.querySelectorAll(q).length)"
BADGE = "(async () => (await import('/js/components/ui.js')).toasts.list.some((x) => x.tone === 'badge'))()"


def quiet(f):
    """Messages out of the way of what's looked at."""
    f.run("(await import('/js/components/ui.js')).toasts.list = []")


def journey(f):
    f.expected_errors.append("Saving failed")
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.mic_checked()
    clear_projects(f)
    unsaved = t(f, "studio.unsaved.message")

    song = f.js("""(async () => (await (await import('/js/stores/projects.js')).startFromTemplate(await (await import('/js/templates.js')).loadTemplate('amazing-grace'), { singers: 4 })).id)()""")
    f.go(f"/p/{song}/sing", "document.querySelector('h1')")
    alto = t(f, "parts.alto")
    f.run("document.querySelector('[data-way=parts]').click()")
    f.wait_text(t(f, "sing.chooser.yourPart"))
    f.run(f"[...document.querySelectorAll('main button, .card-interactive')].find((b) => b.textContent.includes({alto!r})).click()")
    f.wait_text(t(f, "sing.coach.skipToRecord"))
    f.click_t("sing.coach.skipToRecord")
    f.run(f"""const a = {AUDIO}; await a.unlock(); await a.openMic(); a.engine.setLoopback(true); sessionStorage.setItem('stackapella.headphones', '1');
        for (const route of ['speakers', 'wired', 'bluetooth']) localStorage.setItem(`stackapella.latency.${{a.audio.mic?.label ?? 'default'}}.${{route}}.${{a.engine.sampleRate}}`, '0');
        a.chooseRoute('wired');""")
    f.click_t("sing.coach.action.record", {"part": alto})
    setup_dialogs(f)
    f.wait(f"{AUDIO}.engine.positionInfo()?.position > 4", timeout=40, what="something sung")
    f.run(BROKEN)
    if f.size == "phone":
        f.click_t("sing.recordingStage.stopKeep")
    else:  # a call, say: it stops by itself, and nothing may say how much of it is saved
        f.run(f"{AUDIO}.engine.onInterrupt('audio')")
    f.wait("document.querySelector('[data-take-review] [data-not-saved] button')", what="Just recorded, not saved")
    f.wait(f"(async () => (await import('/js/components/ui.js')).toasts.list.some((x) => x.message === {unsaved!r} && x.actions.length))()", what="said, with Try again")
    stopped = t(f, "studio.takeKept", {"time": "~"}).split("~")[0].strip()
    assert stopped not in f.js("document.body.innerText"), "cut short, and said to be saved"
    # Said once: the line is on the screen, so no message stands over it, and a screen reader is told. Nor does a badge come with it.
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    assert f.js(SAID) == [0, 1], f"messages in sight, told unseen: {f.js(SAID)}"
    assert not f.js(BADGE), "a badge with bad news"
    assert not f.js("document.querySelector('[data-take-review] ol li.border-cream svg')"), "ticked, and not saved"
    f.shot("just-recorded-said")
    f.run("""const line = document.querySelector('[data-not-saved]');
        let box = line.parentElement;
        while (!(box.scrollHeight > box.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
        box.scrollTop += line.getBoundingClientRect().bottom;""")
    if f.size == "phone":  # a wide window has room for all of it, with nowhere to scroll the line to
        f.wait(f"({SAID})[0] === 1", what="the message, with its line scrolled away")
        f.shot("just-recorded-scrolled")
    f.run("document.querySelector('[data-not-saved]').scrollIntoView({ block: 'center' })")
    f.wait(f"({SAID})[0] === 0", what="and gone with the line back")
    quiet(f)
    f.run("await new Promise((r) => setTimeout(r, 400))")
    f.shot("just-recorded")
    assert f.js(KEPT)[0] == 0, "it was saved: nothing tried"
    assert t(f, "sing.review.saved") not in f.js("document.querySelector('[data-take-review]').innerText"), "and the same screen says it is"

    f.click_t("sing.openStudio")
    f.wait(f"{SESSION}.session.screen === 'studio' && document.querySelector('[data-pick]')", what="the studio")
    f.wait_text(t(f, "studio.unsaved.row"))
    assert not f.js("document.querySelector('[data-parts-progress] .pa-coin')"), "a gold tick on a part that isn't saved"
    assert f.js("document.querySelector('[data-song-meta]').innerText").endswith(t(f, "studio.unsaved.row")) and not f.js("document.querySelector('[data-song-meta] svg')"), "the song's own line says it's saved"
    f.shot("studio-row")
    f.run(f"const row = [...document.querySelectorAll('[data-tracks] button[aria-expanded]')].find((b) => b.closest('[data-tracks] > *').textContent.includes({t(f, 'studio.unsaved.row')!r})); row.click()")
    f.wait("document.querySelector('[data-row-open] [data-not-saved] button')", what="the open row's Try again")
    f.shot("studio-row-open")
    f.run(WELL)
    f.run("document.querySelector('[data-row-open] [data-not-saved] button').click()")
    f.wait("!document.querySelector('[data-not-saved]')", what="saved")
    f.wait("document.querySelector('[data-parts-progress] .pa-coin')", what="ticked, now it's kept")
    f.wait(BADGE, what="its badge, now it's kept")
    assert f.js(SAID)[1] == 0, "still told that it isn't saved"
    there, shown = f.js(KEPT)
    assert there == shown > 48000, f"{there} of {shown} samples on the device"
    assert t(f, "studio.unsaved.row") not in f.js("document.querySelector('[data-tracks]').innerText"), "the row still says so"
    f.wait(f"document.querySelector('[data-song-meta]').innerText.endsWith({t(f, 'common.saved')!r}) && document.querySelector('[data-song-meta] svg')", what="and the song's own line")
    f.run(f"{AUDIO}.engine.setLoopback(false)")

    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    # A flight: its end card says so in the place where it says where the recording is.
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    clear_projects(f)
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    f.js(SING)
    f.run(BROKEN)
    f.wait("document.querySelector('[data-kite-saved] [data-kite-save-again]')", timeout=90, what="the end card, not saved")
    f.wait("document.activeElement.closest('[data-kite-end]')", timeout=20, what="the card there")
    quiet(f)
    f.run("await new Promise((r) => setTimeout(r, 2500)); document.querySelector('[data-kite-saved]').scrollIntoView({ block: 'end' })")
    f.shot("end-card")
    f.run("document.querySelector('[data-kite-share]').click(); await new Promise((r) => setTimeout(r, 600))")
    assert not f.js("!!document.querySelector('[role=dialog]')"), "a link offered of a take that isn't saved"
    quiet(f)
    f.run(WELL)
    f.run("document.querySelector('[data-kite-save-again]').click()")
    f.wait("document.querySelector('[data-kite-saved]') && !document.querySelector('[data-kite-save-again]')", what="saved, and where it is said")
    there, shown = f.js(KEPT)
    assert there == shown > 48000 * 20, f"{there} of {shown} samples of the flight on the device"
    kept = f.js(f"(async () => {{ const p = {SESSION}.session.parts.find((x) => x.frames > 0); const row = await (await import('/js/db.js')).get('parts', p.id); return [row.takeId === row.flight?.takeId, row.score === null || row.score.takeId === row.takeId]; }})()")
    assert kept == [True, True], f"the flight kept with its take, and its score: {kept}"
    f.shot("end-card-saved")
    if f.size != "phone":
        return

    # One cut short, with no mic to go on with: the start card says that it isn't saved, with Try again, and never that it's kept.
    f.expected_errors.append("NotAllowedError")
    f.go("/fly-the-song?song=amazing-grace", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    lift_off(f)
    f.js(SING)
    f.wait(f"{BEAT} >= 8", what="the first phrase")
    f.run(BROKEN)
    f.run(f"{AUDIO}.engine.onInterrupt('audio')")
    f.wait("document.querySelector('[data-flight-held]')", what="stopped where it was")
    f.wait(UNSAVED, what="what was sung, not saved")
    f.run("await new Promise((r) => setTimeout(r, 500)); navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); }; document.querySelector('[data-flight-touch]').click()")
    f.wait(f"{PHASE} === 'refused'", timeout=15, what="no mic: the start card, and why")
    f.wait("document.querySelector('[data-kite-cut] [data-kite-save-again]')", what="and that it isn't saved")
    assert not f.js("document.querySelector('[data-kite-kept]')"), "said to be kept"
    f.wait(f"({SAID})[0] === 0", what="said once")
    f.run("await new Promise((r) => setTimeout(r, 1500))")
    assert f.js(SAID)[0] == 0, "a message over the line that says it"
    f.no_sideways("cut short, not saved")
    f.shot("cut-short")
    f.run(WELL)
    f.run("document.querySelector('[data-kite-cut] [data-kite-save-again]').click()")
    f.wait("document.querySelector('[data-kite-kept]')", what="kept now, and said so")
    there, shown = f.js(KEPT)
    assert there == shown > 48000, f"{there} of {shown} samples of the flight cut short on the device"


if __name__ == "__main__":
    run("take_not_saved", journey)

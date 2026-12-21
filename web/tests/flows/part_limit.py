"""Parts on your own songs: 2 free, unlimited with Plus (docs/plus-value-plan.md, feature 1; Hillel, 2026-12-21: "free
gets 2 tracks, plus is unlimited"; the part_limit switch, auth.config partLimit). On a free singer's own song the second
part recorded is a celebration; Record on a third, and Add track, show the Plus sheet (part_limit) before the mic opens:
its title the exact thing, the price, one primary, Not now, never a browser dialog or an error. Get Plus opens the Plus
page led by unlimited parts. Plus records a third part with no sheet. In Spanish too. Against the mock (on, as in
production); FLOW_SKINS=game,serious runs it in both skins.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, t  # noqa: E402

SHEET = "document.querySelector('[data-plus-moment][data-moment=part_limit]')"
RECORD = "document.querySelector('footer button[data-record], button[data-record]')"


def own_song(f, recorded):
    """A blank song of their own with `recorded` parts that have a take, made now: its id."""
    return f.js(f"""(async () => {{
        const store = await import('/js/stores/projects.js');
        const {{ peaks }} = await import('/js/dsp.js');
        const project = await store.createProject({{ title: 'Song for the Harbor', bpm: 96, timeSignature: '4/4' }});
        for (let i = 0; i < {recorded}; i++) {{
            const samples = new Float32Array(48000 * 4).map((_, n) => 0.25 * Math.sin((2 * Math.PI * (220 + 55 * i) * n) / 48000));
            await store.savePart({{ id: crypto.randomUUID(), projectId: project.id, name: 'Track ' + (i + 1), color: ['#f2a06b', '#6bb5f2'][i], order: i, volume: 1, pan: 0, muted: false, solo: false,
                createdAt: Date.now(), offsetSeconds: 0, nudgeSeconds: 0, sampleRate: 48000, frames: samples.length, framesPerPeak: 512, peaks: peaks(samples, 512), recordedAt: Date.now() }}, samples);
        }}
        return project.id;
    }})()""")


def open_studio(f, pid, parts, who="member", lang=""):
    f.go(f"/p/{pid}?api=mock&as={who}&scenario={lang}", "document.querySelector('#app')")
    f.wait(f"{SESSION}.session.parts.length === {parts} && {RECORD}", what="the studio")
    f.wait("(await import('/js/stores/account.js')).account.config?.partLimit !== undefined", what="auth.config's partLimit")


def recording(f, where):
    f.wait(f"{AUDIO}.engine.playing?.recording && {SESSION}.session.countIn === null && {SESSION}.session.position > {SESSION}.session.recordFrom + 0.3", timeout=30, what=f"{where}: recording past the count-in")


def stop(f):
    f.run("(document.querySelector('[data-stop]') ?? [...document.querySelectorAll('button')].find((b) => /stop/i.test(b.getAttribute('aria-label') ?? b.textContent)))?.click()")
    f.wait(f"!{SESSION}.session.recording", timeout=20, what="recording stopped")


def sheet_says(f, title, text):
    f.wait(SHEET, what="the Plus sheet (part_limit)")
    words = f.js(f"{SHEET}.closest('[role=dialog]').innerText")
    assert title in words and text in words, f"not the sheet's words: {words}"
    assert f.js(f"{SHEET}.querySelectorAll('.btn-primary').length") == 1, "one primary"
    assert f.js(f"!!{SHEET}.querySelector('[data-plus-go]')"), "Get Plus"
    assert not f.js("!!document.querySelector('[role=dialog] [role=alert]')"), "said as an error"
    assert not f.js(f"{SESSION}.session.recording || !!{AUDIO}.engine.playing?.recording"), "recording began behind the sheet"
    f.no_sideways("the Plus sheet")


def not_now(f):
    label = json.dumps(t(f, "common.notNow"))
    f.run(f"[...{SHEET}.querySelectorAll('button')].find((b) => b.textContent.includes({label})).click()")
    f.wait(f"!{SHEET}", what="Not now closes the sheet")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    f.mic_checked()
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run("sessionStorage.setItem('stackapella.headphones', '1')")
    # A timing already measured for this mic (the timing check has its own journeys).
    f.run(f"""const a = {AUDIO}; await a.openMic();
        for (const route of ['headphones', 'speakers', 'wired', 'bluetooth']) localStorage.setItem(`stackapella.latency.${{a.audio.mic?.label ?? 'default'}}.${{route}}.${{a.engine.sampleRate}}`, '0');
        a.chooseRoute(a.audio.route || 'headphones');""")
    clear_projects(f)
    # The alert, confirm and prompt the page might reach for: never (design rules, "Never").
    dialogs = "window.__dialogs = 0; for (const k of ['alert', 'confirm', 'prompt']) window[k] = () => { window.__dialogs++; return false; };"

    # One part recorded: the second is a celebration, never a warning about the third.
    song = own_song(f, 1)
    open_studio(f, song, 1)
    f.run(dialogs)
    assert not f.js(f"!!{SHEET}"), "the sheet before anything was pressed"
    f.run(f"{RECORD}.click()")
    recording(f, "the second part")
    f.js("new Promise((r) => setTimeout(r, 1500))")
    stop(f)
    name = f.js(f"{SESSION}.session.parts.at(-1).name")
    f.wait_text(t(f, "studio.recordedSecond", {"name": name}))
    assert not f.js(f"!!{SHEET}"), "the second part asked for Plus"
    assert f.js(f"{SESSION}.session.parts.filter((p) => p.frames > 0).length") == 2, "two parts with a take"
    f.shot("second-part")

    # Record on the third: the Plus sheet in its place, before the mic opens, its title the exact thing.
    f.run(f"{RECORD}.click()")
    sheet_says(f, t(f, "plus.parts.titleThird"), t(f, "plus.parts.text"))
    f.wait(f"{SHEET}.querySelector('[data-plus-price]')", what="the price on the sheet")
    f.shot("third-part-sheet")
    not_now(f)
    assert not f.js(f"{SESSION}.session.recording"), "Not now started a recording"

    # Add track: the same sheet, never a slot that can't be recorded.
    f.run("document.querySelector('[data-add-track]').click()")
    sheet_says(f, t(f, "plus.parts.titleThird"), t(f, "plus.parts.text"))
    not_now(f)
    # A retake of a part they have stays free (the app's rule, as takes.create's).
    retake = f.js(f"(await import('/js/stores/plan.js')).partLimitReached({SESSION}.session.project, {SESSION}.session.parts, {SESSION}.session.parts[0].id)")
    assert retake is None, f"a retake asked for Plus: {retake}"

    # Get Plus: the Plus page, saying why first and leading with unlimited parts, and the way back to the song.
    f.run(f"{RECORD}.click()")
    f.wait(SHEET, what="the sheet again")
    f.run(f"{SHEET}.querySelector('[data-plus-go]').click()")
    f.wait("location.pathname === '/plus' && location.search.includes('from=part_limit')", what="the Plus page from the sheet")
    f.wait_text(t(f, "plus.moment.partLimit"))
    f.wait_text(t(f, "plus.page.parts"))
    assert json.loads(f.js("sessionStorage.getItem('stackapella.plus.next')"))["path"] == f"/p/{song}", "the way back"
    f.shot("plus-page")
    assert f.js("window.__dialogs ?? 0") == 0, "a browser dialog"

    # In Spanish.
    open_studio(f, song, 2, lang="&lang=es")
    assert f.js("document.documentElement.lang") == "es", "in Spanish"
    f.run(f"{RECORD}.click()")
    sheet_says(f, t(f, "plus.parts.titleThird"), t(f, "plus.parts.text"))
    assert "Plus" in f.js(f"{SHEET}.closest('[role=dialog]').innerText") and "voz" in f.js(f"{SHEET}.closest('[role=dialog]').innerText"), "not Spanish words"
    f.shot("es-third-part-sheet")
    not_now(f)

    # Plus: a third part records, no sheet.
    open_studio(f, song, 2, who="plus")
    f.wait("(await import('/js/stores/plan.js')).isPlus()", what="Plus")
    f.run(f"{RECORD}.click()")
    recording(f, "Plus's third part")
    assert not f.js(f"!!{SHEET}"), "Plus was asked for Plus"
    stop(f)
    f.wait(f"{SESSION}.session.parts.filter((p) => p.frames > 0).length === 3", what="three parts with Plus")


if __name__ == "__main__":
    run("part_limit", journey)

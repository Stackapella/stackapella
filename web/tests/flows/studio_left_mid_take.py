"""Leaving the studio while a take is being finished (Sentry JAVASCRIPT-10, 2026-12-19; a sibling of JAVASCRIPT-Y): Stop,
then Home in the same moment. The take is kept by the store either way; the studio's own words after it ran on a project
that had closed with the page ("reading 'beta'" of null). Now the singer is told the take was kept, and nothing fails. The
same for the project opening again under a take being finished (another device's change, session.js reloadFromCloud).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, SESSION, clear_projects, new_song, t  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
# Stop, as the space bar does (the studio's own key), in the same moment as what follows it.
STOP = "document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }))"
# Once the store has the take (session.live cleared, past its own still-open check) and before the studio's words run on:
# then `what` happens, in the same moment (a synchronous watcher), as a tap on Home or another device's change would.
def kept_then(what):
    return f"""const {{ watch }} = await import('vue'); const s = {SESSION}.session;
        const off = watch(() => s.live, (live) => {{ if (live === null) {{ off(); {what}; }} }}, {{ flush: 'sync' }});
        {STOP};"""


# What the toasts said since the page loaded (the toast store, kept from the start of each case).
TOASTS = "(window.__said ?? []).join(' ')"
WATCH_TOASTS = "window.__said = []; const { toasts } = await import('/js/components/ui.js'); const { watch } = await import('vue'); watch(() => toasts.list.map((x) => x.message), (now) => window.__said.push(...now), { flush: 'sync' });"


def record_tenor(f, song):
    f.go(f"/p/{song}", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length > 3 && {SESSION}.session.screen === 'studio'", what="the studio")
    pick = f"document.querySelector(`[data-pick][aria-label=\"${{{I18N}.t('studio.pickNamed', {{ name: {I18N}.t('parts.tenor') }})}}\"]`)"
    f.run(f"{pick}.click(); {SESSION}.session.position = 0;")
    f.wait(f"{pick}.getAttribute('aria-pressed') === 'true'", what="the tenor picked")
    f.press("r")
    f.run(WATCH_TOASTS)
    # The timing check first, when this mic hasn't had one (as record_mix's heard_while_recording does).
    f.wait(f"document.querySelector('[role=dialog] select') || {AUDIO}.engine.playing?.recording", timeout=20, what="the timing check or recording")
    if f.js("!!document.querySelector('[role=dialog] select')"):
        f.click_t("timing.start")
        f.wait(f"document.body.innerText.includes({I18N}.t('timing.startRecording'))", timeout=40, what="the timing measured")
        f.click_t("timing.startRecording")
    f.wait(f"{AUDIO}.engine.playing?.recording && {SESSION}.session.countIn === null && {SESSION}.session.position > {SESSION}.session.recordFrom + 0.5", timeout=40, what="recording past the count-in")


def journey(f):
    f.go("/voice", "document.querySelector('#app header, #app main')")
    f.mic_checked()
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.run("sessionStorage.setItem('stackapella.headphones', '1')")
    f.run(f"""const a = {AUDIO}; await a.openMic();
        for (const route of ['headphones', 'speakers', 'wired', 'bluetooth']) localStorage.setItem(`stackapella.latency.${{a.audio.mic?.label ?? 'default'}}.${{route}}.${{a.engine.sampleRate}}`, '0');
        a.chooseRoute(a.audio.route || 'headphones');""")
    clear_projects(f)
    song = new_song(f)
    kept = t(f, "studio.takeKeptLeft")

    # Stop, and Home in the same moment.
    record_tenor(f, song)
    f.run("window.__nav = (await import('/js/router.js')).navigate")
    f.run(kept_then("window.__nav('/')"))
    f.wait("location.pathname === '/'", what="Home")
    f.wait(f"{TOASTS}.includes({kept!r})", timeout=20, what="told the take was kept")
    f.wait(f"(async () => (await import('/js/stores/projects.js')).projects.all.find((p) => p.id === {song!r})?.recordedCount === 1)()", timeout=20, what="the take kept")

    # Stop, and the project opening again meanwhile (another device's change).
    record_tenor(f, song)
    f.run(f"window.__open = {SESSION}.openSession")
    # At the store's next await, as a change from another device arrives (never between two of its lines).
    f.run(kept_then(f"queueMicrotask(() => window.__open({song!r}, {{ refresh: false }}))"))
    f.wait(f"{SESSION}.session.project && !{SESSION}.session.recording", timeout=20, what="the project open again")
    # Told either way: kept while it reopened, or the usual words once it's open again (never an error).
    tenor = t(f, "parts.tenor")
    f.wait(f"{TOASTS}.includes({kept!r}) || {TOASTS}.includes({tenor!r})", timeout=20, what="told the take was kept")


if __name__ == "__main__":
    run("studio_left_mid_take", journey)

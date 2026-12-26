"""Where a guest's take is (docs/guest-storage-plan.md): under Just recorded, a guest's first take says that it's on this device and that a free account
keeps a copy; the next one only where it is. "Free account" opens the sign-up, for the songs, and leads back here. The first line fits beside its buttons.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import AUDIO, choose_part, clear_projects, t  # noqa: E402
from resing import setup_dialogs  # noqa: E402

LINE = "document.querySelector('[data-review-saved]')"


def sung(f):
    setup_dialogs(f)
    f.wait(f"{AUDIO}.engine.positionInfo()?.position > 3", timeout=40, what="something sung")
    f.run(f"{AUDIO}.engine.onInterrupt('audio')")
    f.wait(LINE, timeout=30, what="Just recorded")


def pictures(f, name):
    f.run("(await import('/js/components/ui.js')).toasts.list = []")
    for scheme in ("light", "dark"):
        f.scheme(scheme).shot(f"{name}-{scheme}")


def two_takes(f, lang):
    """A guest's first take, then the next, in `lang`: what's said under each. The song's id."""
    f.go(f"/?api=mock&scenario=&as=signedOut&lang={lang}", f"document.querySelector('#app header') && document.documentElement.lang.startsWith({lang!r})")
    clear_projects(f)
    f.run("localStorage.removeItem('stackapella.saidAccountKeeps')")
    song = f.js("""(async () => (await (await import('/js/stores/projects.js')).startFromTemplate(await (await import('/js/templates.js')).loadTemplate('amazing-grace'), { singers: 4 })).id)()""")
    f.go(f"/p/{song}/sing?lang={lang}", "document.querySelector('h1')")
    alto = t(f, "parts.alto")
    f.run("document.querySelector('[data-way=parts]').click()")
    choose_part(f, "parts.alto")
    f.wait_text(t(f, "sing.coach.skipToRecord"))
    f.click_t("sing.coach.skipToRecord")
    f.run(f"""const a = {AUDIO}; await a.unlock(); await a.openMic(); a.engine.setLoopback(true); sessionStorage.setItem('stackapella.headphones', '1');
        for (const route of ['speakers', 'wired', 'bluetooth']) localStorage.setItem(`stackapella.latency.${{a.audio.mic?.label ?? 'default'}}.${{route}}.${{a.engine.sampleRate}}`, '0');
        a.chooseRoute('wired');""")
    f.click_t("sing.coach.action.record", {"part": alto})
    assert not f.js(f"!!{LINE}"), "nothing of it while they sing"
    sung(f)
    first = t(f, "sing.review.savedHereFirst").replace("**", "")
    f.wait(f"{LINE}.textContent.trim() === {first!r}", what="the first take's line")
    f.no_sideways("Just recorded, a guest's first take")
    box = f.js(f"(() => {{ const r = {LINE}.getBoundingClientRect(); return [r.top, r.bottom, innerHeight, r.width]; }})()")
    assert box[0] >= 0 and box[1] <= box[2] and box[3] > 250, f"on the screen, and not squeezed: {box}"
    # On a computer the bar stays one row, whatever the language.
    if f.js("innerWidth >= 1024"):
        tops = f.js("[...document.querySelectorAll('[data-review-foot] > button')].map((b) => Math.round(b.getBoundingClientRect().top))")
        assert max(tops) - min(tops) < 8, f"one row of buttons: {tops}"
    pictures(f, f"first-{lang}")
    f.click_t("sing.recorded.again")
    sung(f)
    f.wait(f"{LINE}.textContent.trim() === {t(f, 'sing.review.savedHere')!r} && !document.querySelector('[data-review-account]')", what="the next one's: only where")
    pictures(f, f"next-{lang}")
    return song


def journey(f):
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.mic_checked()
    for lang in ("es", "en"):
        song = two_takes(f, lang)

    # The link: the sign-up, for their songs, then back to this one.
    f.run("localStorage.removeItem('stackapella.saidAccountKeeps')")
    f.click_t("sing.recorded.again")
    sung(f)
    f.wait("document.querySelector('[data-review-account]')", what="the free account")
    f.run("document.querySelector('[data-review-account]').click()")
    f.wait(f"location.pathname === '/signin' && new URLSearchParams(location.search).get('next') === '/p/{song}/sing'", what="the sign-up, then back here")
    f.wait_text(t(f, "auth.reason.songs"))


if __name__ == "__main__":
    run("guest_saved_line", journey)

"""Accessibility of the first minute, where most new singers leave (ai-voice's pass, 2026-11-29): Home's Start on day
0, lesson 1 in both of mic2's arms (arm b's Hear it first, heard, and its Can't sing right now?), finding your note
while the mic listens, and the mic ask's refusal in each arm (the first session's wrap is checked in results.py). On each, first_week_a11y's
check under prefers-reduced-motion: names and roles, AA contrast in all eight themes, visible focus, 44 px targets, Tab
kept inside a sheet, Escape, reflow at 320 px, nothing moving. Plus: what's said aloud (Hear it first's line, the
note's state) is said once, from a region already on the page. Nothing here changes what mic2's arms compare.

    FLOW_SKINS=game,serious tool/flows.sh funnel_a11y
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_a11y import check  # noqa: E402

AUDIO = "(await import('/js/audio.js'))"
# A first visit: the browser hasn't been asked about the mic yet (the harness's Chrome allows it up front).
NOT_ASKED = r"""(() => {
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = async (d) => (d.name === 'microphone' ? { state: 'prompt', onchange: null } : query(d));
})()"""
# The browser says no to the mic.
BLOCK = r"""(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); };
})()"""


def checked(f, screen, failures):
    """first_week_a11y's check under prefers-reduced-motion, as new_screens_a11y runs it; then motion as before."""
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, screen, failures)
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})


def lesson_one(f, arm):
    """Lesson 1 from its first step (a lesson keeps its step for the tab), in mic2's `arm`."""
    f.run("sessionStorage.removeItem('stackapella.lesson.1-comfortable')")
    f.go(f"/learn/1-comfortable?x=mic2-{arm}", "document.querySelector('main h1')")


def journey(f):
    failures = []
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": NOT_ASKED})

    # Home on day 0: its Start.
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app main h1, #lead-title')")
    checked(f, "home-start", failures)

    # Lesson 1, arm a: the reading step and the mic ask.
    lesson_one(f, "a")
    f.wait("document.querySelector('[data-go-on]:not(:disabled)')", what="arm a's way on")
    checked(f, "lesson1-a", failures)

    # Arm b: Hear it first, heard, then Can't sing right now?.
    lesson_one(f, "b")
    f.wait("document.querySelector('[data-hear-first-play]')", what="Hear it first")
    checked(f, "lesson1-b", failures)
    f.run("document.querySelector('[data-hear-first-play]').focus(); document.querySelector('[data-hear-first-play]').click()")
    f.wait("document.querySelector('[data-hear-first]').dataset.heard === 'true'", timeout=20, what="the chord and its gap heard")
    if not f.js("!!document.querySelector('[data-hear-first-line]')?.closest('[role=status], [aria-live]')"):
        failures.append("lesson1-b: Hear it first's line isn't announced")
    if not f.js("document.activeElement && document.activeElement !== document.body"):
        failures.append("lesson1-b: focus lost to the page once Hear it first played")
    f.run("document.querySelector('[data-cant-sing-open]').click()")
    f.wait("document.querySelector('[data-cant-sing]')", what="Can't sing right now?")
    checked(f, "lesson1-b-cant-sing", failures)

    # Finding your note, the mic on and listening (arm a).
    lesson_one(f, "a")
    f.js(f"{AUDIO}.unlock()")
    f.go_on()
    f.wait("document.querySelector('[data-home-skip], [data-step-line]') && !document.querySelector('[data-mic-help]')", timeout=20, what="finding your note")
    checked(f, "find-note", failures)

    # The mic refused: arm a's help, then arm b's No problem.
    for arm in ("a", "b"):
        lesson_one(f, arm)
        f.wait("document.querySelector('[data-go-on]:not(:disabled)')", what=f"arm {arm}'s mic ask")
        f.run(BLOCK)
        f.js(f"{AUDIO}.unlock()")
        f.go_on()
        f.wait("document.querySelector('[data-mic-help]')", what=f"arm {arm}'s refusal")
        checked(f, f"refused-{arm}", failures)  # its Escape closes the help

    # The first session's wrap is checked in results.py, which reaches it through a sung lesson.

    assert not failures, "\n".join(failures)


if __name__ == "__main__":
    run("funnel_a11y", journey)

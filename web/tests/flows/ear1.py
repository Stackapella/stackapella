"""Experiment ear1's arm b (mic2's follow-up; docs/feature-ideas.md item 5), previewed with ?x=: on lesson 1, a quiet
"Can't sing right now?" opens Train your ear, three listening rounds answered by tapping (which voice moved, which chord
rings, which voice dropped out: the alto's place), each played on the audio clock, then Sing it tonight with a calendar
entry. A mic refusal offers Train your ear instead. Counted: ear_shown, ear_round:1 to 3, ear_done, ear_cal. Arm a is
today's lesson 1, with no link.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_a11y import check  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
AUDIO = "(await import('/js/audio.js'))"
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
# A first visit: the browser hasn't been asked about the mic yet (the harness's Chrome allows it up front).
NOT_ASKED = r"""(() => {
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = async (d) => (d.name === 'microphone' ? { state: 'prompt', onchange: null } : query(d));
})()"""
# The browser says no to the mic.
BLOCK = r"""(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); };
})()"""
# The calendar file is made, not downloaded, in the harness.
NO_DOWNLOAD = "HTMLAnchorElement.prototype.click = function () { if (!this.download) return HTMLElement.prototype.click.call(this); window.earFile = this.download; };"



def checked(f, screen, failures):
    """first_week_a11y's check under prefers-reduced-motion, as new_screens_a11y runs it; then motion as before."""
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, screen, failures)
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})

def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def fresh(f, arm="b", lang="en"):
    """Lesson 1 from its first step (a lesson keeps its step for the tab), in ear1's `arm`."""
    f.run("sessionStorage.removeItem('stackapella.lesson.1-comfortable')")
    f.go(f"/learn/1-comfortable?x=ear1-{arm}&lang={lang}", "document.querySelector('main h1')")


def text(f, selector):
    return f.js(f"document.querySelector({json.dumps(selector)})?.textContent.trim() ?? ''")


def round_through(f, n, choice, right):
    """Round `n`: the answers wait for a play; played, `choice` tapped; said right or not, in the round's words."""
    f.wait(f"document.querySelector('[data-ear]')?.dataset.earRound === '{n}'", what=f"round {n}")
    assert text(f, "[data-ear-progress]") == t(f, "ear.progress", {"n": n})
    assert f.js("[...document.querySelectorAll('[data-ear-choice]')].every((b) => b.disabled)"), "an answer before the round was played"
    f.run("document.querySelector('[data-ear-play]').click()")
    f.wait("![...document.querySelectorAll('[data-ear-choice]')].some((b) => b.disabled)", what=f"round {n} played, its answers open")
    f.run(f"document.querySelector('[data-ear-choice={choice}]').click()")
    f.wait("document.querySelector('[data-ear-said]')?.textContent.trim()", what=f"round {n} answered")
    assert f.js("document.activeElement?.matches('[data-ear-next]')"), "focus isn't on Next after an answer"
    assert f.js("document.querySelector('[data-ear-said]').getAttribute('role')") == "status", "the result isn't announced"
    assert f.js("document.querySelector('[data-ear-said]').dataset.earRight") == ("true" if right else "false")
    assert text(f, "[data-ear-said]") == t(f, f"ear.r{n}.{'yes' if right else 'no'}"), text(f, "[data-ear-said]")
    small = f.js("[...document.querySelectorAll('[data-ear] button')].filter((b) => b.getClientRects().length && b.getBoundingClientRect().height < 44).map((b) => b.textContent.trim().slice(0, 30))")
    assert not small, f"under 44 px: {small}"


def journey(f):
    failures = []  # accessibility (first_week_a11y's check: names, AA contrast in every theme, focus, 44 px, reduced motion, reflow)
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": NOT_ASKED})
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")

    # Arm b: a quiet Can't sing right now? where the mic is asked.
    fresh(f)
    f.wait("document.querySelector('[data-cant-sing-open]')", what="Can't sing right now?")
    assert f.js("document.querySelector('[data-cant-sing-open]').classList.contains('link')"), "Can't sing right now? isn't a text link"
    assert text(f, "[data-cant-sing-open]") == t(f, "mic2.cantSing")
    f.shot("ask")
    checked(f, "ear1-ask", failures)

    # Train your ear: three rounds, a wrong answer said kindly, then two right.
    f.run(NO_DOWNLOAD)
    f.run("document.querySelector('[data-cant-sing-open]').click()")
    f.wait("document.querySelector('[data-cant-sing] [data-ear]')", what="Train your ear")
    assert not f.js("!!document.querySelector('[data-cant-sing-open]')"), "the link once it's open"
    # One call at a time (the UX check, 2026-11-29): the mic's ask is a quiet link now, and its next line hides.
    assert not f.js("document.querySelector('[data-go-on]').classList.contains('btn-primary')"), "Turn on my mic still the loud button"
    assert not f.js("!!document.querySelector('[data-mic-next]')"), "the mic's next line beside Train your ear"
    lanes = f.js("[...document.querySelectorAll('[data-ear-choice]')].map((b) => b.dataset.earChoice)")
    assert lanes == ["top", "middle", "bottom"], lanes
    round_through(f, 1, "top", right=False)
    f.js("document.querySelector('[data-ear]').scrollIntoView({ block: 'center' })")
    f.shot("round-1")
    assert not f.js("document.querySelector('[data-ear-again]').hasAttribute('aria-disabled')"), "Hear it again dimmed while the chord plays"
    checked(f, "ear1-round", failures)
    f.run("document.querySelector('[data-ear-next]').click()")
    round_through(f, 2, "second", right=True)
    f.run("document.querySelector('[data-ear-next]').click()")
    round_through(f, 3, "second", right=True)
    lanes = f.js("[...document.querySelectorAll('[data-ear-choice]')].map((b) => b.dataset.earChoice)")
    assert lanes == ["top", "second", "third", "bottom"], lanes
    f.js("document.querySelector('[data-ear]').scrollIntoView({ block: 'center' })")
    f.shot("round-3")
    f.no_sideways("Train your ear")

    # Sing it tonight: the calendar entry for tonight (tomorrow evening once it's late), counted.
    f.run("document.querySelector('[data-ear-next]').click()")
    f.wait("document.querySelector('[data-ear-end]')", what="Sing it tonight")
    late = f.js("(async () => (await import('/js/next-up.js')).tonightAt().day > 0)()")
    assert text(f, "[data-ear-end]") == t(f, "ear.end.titleLate" if late else "ear.end.title")
    f.run("document.querySelector('[data-ear-calendar]').click()")
    f.wait("window.earFile === 'stackapella-tonight.ics' && document.querySelector('[data-ear-added]')?.textContent.trim()", what="tonight's calendar entry")
    sent = f.js(SENT)
    for kind in ["ear_shown", "ear_round:1", "ear_round:2", "ear_round:3", "ear_done", "ear_cal"]:
        assert kind in sent, f"{kind} not counted: {sent}"
    assert "l1_later_shown" not in sent, "mic2's count for ear1's panel"
    f.js("document.querySelector('[data-ear]').scrollIntoView({ block: 'center' })")
    f.shot("tonight")
    checked(f, "ear1-tonight", failures)

    # A refusal: No problem, with Train your ear instead.
    fresh(f)
    f.wait("document.querySelector('[data-cant-sing-open]')", what="Can't sing right now?")
    f.run(BLOCK)
    f.js(f"{AUDIO}.unlock()")
    f.go_on()
    f.wait("document.querySelector('[data-mic-refused-ear]')", what="Train your ear instead, in the refusal")
    assert text(f, "[data-mic-refused-listen]") == t(f, "ear.refused")
    assert text(f, "[data-mic-refused]") == t(f, "ear.refusedBody")
    f.shot("refused")
    f.run("document.querySelector('[data-mic-refused-listen]').click()")
    f.wait("!document.querySelector('[data-mic-help]') && document.querySelector('[data-cant-sing] [data-ear]')", what="Train your ear, from the refusal")

    # In Spanish.
    fresh(f, lang="es")
    f.wait("document.querySelector('[data-cant-sing-open]')", what="¿No puedes cantar ahora?")
    f.run("document.querySelector('[data-cant-sing-open]').click()")
    f.wait("document.querySelector('[data-ear-question]')", what="the first round, in Spanish")
    assert text(f, "[data-ear-question]") == "Dos acordes. ¿Qué voz se movió?", text(f, "[data-ear-question]")
    f.js("document.querySelector('[data-ear]').scrollIntoView({ block: 'center' })")
    f.shot("spanish")

    # Arm a: today's lesson 1, with no Can't sing right now?.
    fresh(f, "a")
    f.wait("document.querySelector('[data-step-line]')", what="lesson 1 as written")
    assert not f.js("!!document.querySelector('[data-cant-sing-open], [data-ear]')"), "arm a shows Train your ear"

    # The refusal sheet, checked last (the check's Escape closes it).
    fresh(f)
    f.wait("document.querySelector('[data-cant-sing-open]')", what="Can't sing right now?")
    f.run(BLOCK)
    f.js(f"{AUDIO}.unlock()")
    f.go_on()
    f.wait("document.querySelector('[data-mic-refused-ear]')", what="the refusal, for its check")
    checked(f, "ear1-refused", failures)
    assert not failures, "\n".join(failures)


if __name__ == "__main__":
    run("ear1", journey)

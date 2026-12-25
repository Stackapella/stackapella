"""New badges, said once (game/badge-news.js; docs/one-look-ux.md, section 4): lesson 1's end has its stars only (it can earn four badges
at once, and they wait on Your voice), with no badge toast over it or carried into lesson 2; a later lesson's end says its badges
in one line; outside a lesson a badge is one short toast. Your voice has them all: how many, the newest, the nearest three to earn,
and See all in place. With stars and badges off, none of it, and they're still earned.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from eight_themes import dark, every_theme, light  # noqa: E402
from journey_qa import AUDIO, t, tone  # noqa: E402

BADGE_TOAST = "document.querySelector('[data-toast-tone=badge]')"
LINE = "document.querySelector('[data-badge-line]')"


def badges_fit(f, where):
    """The page and the badges' card never scroll sideways (Your voice's range keyboard does on a phone, on purpose)."""
    over = f.js("""[document.documentElement, ...document.querySelectorAll('[data-badges], [data-badges] *')].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1 && (e === document.documentElement || getComputedStyle(e).overflowX !== 'visible') && !e.closest('.sr-only')).map((e) => e.className || e.tagName)""")
    assert not over, f"{where} scrolls sideways: {over}"


def journey(f):
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    # The page has read what it keeps on this device, so nothing reads it while it's cleared.
    f.wait("(await import('/js/stores/learning.js')).loadLearning().then((l) => l.loaded)", what="the device's own progress read")
    f.run("await new Promise((r) => { const q = indexedDB.deleteDatabase('stackapella'); q.onsuccess = q.onerror = q.onblocked = r; });")
    f.go("/learn/1-comfortable?api=mock&scenario=&as=signedOut", "document.querySelector('main h1')")
    f.js(f"{AUDIO}.unlock()")
    f.js(f"{AUDIO}.engine.setLoopback(true)")
    f.go_on()
    f.wait("['listening', 'hearing', 'holding'].includes(document.querySelector('[data-listening]')?.dataset.phase)", what="listening")
    tone(f, [{"beat": 0, "length": 6, "pitch": 57}])
    f.wait("document.querySelector('[data-note]')?.textContent === 'A3'", what="the note found")
    # The note is kept (First note earned): in a lesson, no toast.
    time.sleep(0.6)
    assert f.js(f"!{BADGE_TOAST}"), "no badge toast mid-lesson"
    finish = t(f, "course.finish")
    f.wait(f"[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === {finish!r} && !b.disabled)", what="Finish")
    f.click_t("course.finish")
    f.wait("document.querySelector('[data-note-result]')", what="lesson 1's result")
    f.wait("document.querySelector('[data-note-result] [data-reward-row]')", what="its stars")
    time.sleep(1.8)
    assert f.js(f"!{LINE} && !{BADGE_TOAST}"), "lesson 1's end: the stars only, no badge line, no toast"
    f.shot("lesson1-result")
    # Lesson 2: nothing carried in.
    f.click_t("course.next")
    f.wait("location.pathname.startsWith('/learn/1-match')", what="lesson 2")
    time.sleep(1.0)
    assert f.js(f"!{BADGE_TOAST} && !{LINE}"), "nothing carried into lesson 2"
    f.shot("lesson2")
    # Outside a lesson: one short toast, replacing any badge toast still up.
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("document.querySelector('#app header')", what="Home")
    f.run("const b = await import('/js/game/badge-news.js'); b.sayBadges(['One']); b.sayBadges(['Two', 'Three']);")
    f.wait(BADGE_TOAST, what="the toast")
    assert f.js("document.querySelectorAll('[data-toast-tone=badge]').length") == 1, "one badge toast at a time"
    f.wait(f"!{BADGE_TOAST}", timeout=6, what="gone after its 3 s")

    # A later lesson's end: the badges it earned, once, in one line that leads to Your voice.
    from lesson_complete import lesson_end
    lesson_end(f, "breath", 0, 1)
    assert f.js(f"!{LINE}"), "nothing new: no line"
    f.run("const b = await import('/js/game/badge-news.js'); b.sayBadges(['threeStars', 'weekGoal']);")
    f.wait(LINE, what="the badge line")
    assert f.js("document.querySelectorAll('[data-badge-line]').length") == 1, "one line"
    assert f.js(f"!{BADGE_TOAST}"), "and no toast beside it"
    f.no_sideways("a lesson's end with new badges")
    f.shot("lesson-end-badges")
    every_theme(f, "a lesson's end with new badges")
    light(f)
    f.shot("lesson-end-badges-light")
    dark(f)

    # Your voice: the card.
    f.run("""const { learning } = await import('/js/stores/learning.js'); const now = Date.now();
        learning.progress.badges = Object.fromEntries(['firstNote', 'firstLesson', 'threeStars', 'firstWorkout', 'firstHarmony', 'firstPart', 'octave'].map((id, i) => [id, now - i * 86400000]));
        (await import('/js/router.js')).navigate('/voice');""")
    f.wait("document.querySelector('[data-badges]')", what="the badges on Your voice")
    f.run("document.querySelector('[data-badges]').scrollIntoView({ block: 'center' })")
    assert f.js("document.querySelectorAll('[data-badges-earned] li').length") <= 6 and f.js("document.querySelectorAll('[data-badges-next] li').length") == 3, "the newest six and the nearest three"
    badges_fit(f, "Your voice with badges")
    f.shot("voice")
    every_theme(f, "Your voice with badges")
    f.run("document.querySelector('[data-badges-all]').click()")
    total = f.js("(await import('/js/badges.js')).BADGES.length")
    f.wait(f"document.querySelectorAll('[data-badges] li').length === {total}", what="See all: every badge, in place")
    badges_fit(f, "every badge")
    f.shot("voice-all")
    f.run("await (await import('/js/stores/appearance.js')).setRewards(false)")
    f.wait("!document.querySelector('[data-badges]')", what="off: no badges card")
    assert f.js("!!(await import('/js/stores/learning.js')).learning.progress.badges.threeStars"), "and they're still yours"
    f.run("localStorage.removeItem('stackapella.rewards')")


if __name__ == "__main__":
    run("badges", journey)

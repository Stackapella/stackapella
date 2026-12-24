"""The Share window's two looks (docs/design-rules.md, "The game's lettering"; Hillel, 2026-12-22: "go with font A, the paper cards, and the matching
Share window"). In the studio it's the app's own sheet, in calm and game mode alike as they were. What opens from Fly the Song is on the game's paper in
both skins: here a new badge's notice and a question, and in kite_share the Share window itself (paper_sheet, below). Leaving the game leaves the paper
there, and no page but the game's fetches its two faces. Run it with FLOW_SKINS=game,serious.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import clear_projects, guides_ready, new_song, sung_takes  # noqa: E402
from kite import PHASE  # noqa: E402
from share_update import open_share  # noqa: E402

PAPER = "rgb(248, 241, 226)"
LOOK = """((el) => { const s = getComputedStyle(el); const h = el.querySelector('h2'); const b = el.querySelector('.btn-primary') && getComputedStyle(el.querySelector('.btn-primary'));
    return { paper: s.backgroundColor, edge: s.borderImageSource, head: h && getComputedStyle(h).fontFamily.split(',')[0].replace(/["']/g, ''), button: b?.backgroundColor ?? null, words: b?.fontFamily.split(',')[0].replace(/["']/g, '') ?? null }; })"""
FACES = "[...document.fonts].filter((face) => /Alegreya/.test(face.family) && face.status !== 'unloaded').length"
# Every word on the paper against what's really behind it (the nearest solid ground), 4.5 to 1 or better; a control that's off is let be.
FAINT = r"""((root) => { const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const over = (layers) => { g.clearRect(0, 0, 1, 1); for (const c of layers) { g.fillStyle = c; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const light = (rgb) => rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    const out = []; const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) { const el = walk.currentNode.parentElement; if (!walk.currentNode.data.trim() || !el.getClientRects().length || el.closest(':disabled, .sr-only')) continue;
        const grounds = []; for (let e = el; e && root.contains(e); e = e.parentElement) grounds.unshift(getComputedStyle(e).backgroundColor);
        const [a, b] = [light(over([...grounds, getComputedStyle(el).color])), light(over(grounds))]; const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        if (ratio < 4.5) out.push(`${walk.currentNode.data.trim().slice(0, 30)}: ${ratio.toFixed(2)}`); }
    return out; })"""

# A button's words that go past its own edges: they're cut off there, and nothing scrolls to say so (a guest's "ake a free account to sha", 2026-12-24).
CUT = r"""((root) => [...root.querySelectorAll('.btn-primary, .btn-secondary, .fly-btn, .fly-tile')].filter((b) => b.getClientRects().length).flatMap((b) => { const box = b.getBoundingClientRect(); const words = document.createRange(); words.selectNodeContents(b);
    const past = [...words.getClientRects()].some((r) => r.width > 2 && (r.left < box.left + 4 || r.right > box.right - 4 || r.top < box.top - 1 || r.bottom > box.bottom + 1)); return past ? [b.innerText.trim()] : []; }))"""


def words_fit(f, where):
    """Every button in the sheet open now holds its words."""
    cut = f.js(f"{CUT}(document.querySelector('body > .fixed > [role=dialog]'))")
    assert not cut, f"{where}: cut off at the button's edge: {cut}"


def paper_sheet(f, where):
    """The sheet open now is the game's: its paper and edge, its lettering, the app's face on its buttons, every word readable."""
    f.wait("document.fonts.check('800 28px Alegreya')", what="the lettering")
    look = f.js(f"{LOOK}(document.querySelector('body > .fixed > [role=dialog]'))")
    assert look["paper"] == PAPER and ("paper-torn" if f.js("!!document.querySelector('[role=dialog] > :is([data-flight-share], [data-flight-plus])')") else "paper-edge") in look["edge"] and look["head"] == "Alegreya", f"{where}: {look}"
    assert look["button"] in (None, "rgb(59, 44, 42)") and look["words"] in (None, "Figtree"), f"{where}: {look}"
    faint = f.js(f"{FAINT}(document.querySelector('body > .fixed > [role=dialog]'))")
    assert not faint, f"{where}: under 4.5 to 1: {faint}"
    small = f.js("[...document.querySelectorAll('body > .fixed > [role=dialog]')].map((el) => el.getBoundingClientRect()).every((r) => r.left >= 8 && r.right <= innerWidth - 8 && r.top >= 8 && r.bottom <= innerHeight - 8)")
    assert small, f"{where}: a card with air round it"
    words_fit(f, where)


def journey(f):
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('h1')")
    clear_projects(f)
    song = new_song(f, "amazing-grace")
    f.go(f"/p/{song}?api=mock&scenario=&as=admin", "document.querySelectorAll('canvas').length > 3")
    sung_takes(f, ["soprano"])
    f.go(f"/p/{song}?api=mock&scenario=&as=admin", "document.querySelectorAll('canvas').length > 3")
    guides_ready(f)
    open_share(f)
    f.wait("document.querySelector('form[data-share]')", what="the share form")
    here = f.js(f"{LOOK}(document.querySelector('[role=dialog]'))")
    panel = f.js("(() => { const el = Object.assign(document.createElement('i'), { className: 'bg-panel' }); document.body.append(el); const c = getComputedStyle(el).backgroundColor; el.remove(); return c; })()")
    assert here["edge"] == "none" and here["paper"] != PAPER and here["head"] != "Alegreya", f"the studio's own sheet: {here}"
    assert f.skin == "game" or here["paper"] == panel, f"{here}, {panel}"
    assert f.js("document.documentElement.dataset.paper === undefined") and f.js(FACES) == 0, "the studio has the game's paper or faces"
    f.shot("studio")

    f.go("/fly-the-song?song=amazing-grace&land=77", f"{PHASE} === 'ready' || {PHASE} === 'noDrawing'")
    assert f.js("document.documentElement.dataset.gs === undefined"), "no arcade layer over the game"
    f.run("(await import('/js/components/ui.js')).toast('New badge: Lift off', { tone: 'badge', seconds: 60 })")
    f.wait("document.querySelector('[data-toast-tone=badge]')", what="the badge's notice")
    f.wait(f"{FACES} === 2", what="the game's two faces")
    notice = f.js("(() => { const s = getComputedStyle(document.querySelector('[data-toast-tone=badge]')); return [s.backgroundColor, s.borderImageSource, s.fontFamily.split(',')[0].replace(/[\"']/g, '')]; })()")
    assert notice[0] == PAPER and "paper-edge" in notice[1] and notice[2] == "Alegreya Sans", str(notice)
    assert not f.js(f"{FAINT}(document.querySelector('[data-toast-tone=badge]'))")
    f.shot("notice")
    f.run("window.asked = (await import('/js/components/confirm.js')).confirmAction({ title: 'Stop sharing Amazing Grace?', body: 'The link stops working for everyone.', action: 'Stop sharing', cancel: 'Keep it' }); void 0")
    f.wait("document.querySelector('body > .fixed > [role=dialog]')", what="a question")
    paper_sheet(f, "a question")
    f.no_sideways("a question")
    f.shot("question")
    f.click("Keep it")

    # Away from the game, the paper stays behind.
    f.run("(await import('/js/router.js')).navigate('/')")
    f.wait("!document.querySelector('[data-kite]') && document.querySelector('#app header')", what="Home")
    left = f.js(f"[document.documentElement.dataset.paper === undefined, (document.documentElement.dataset.gs === '') === {json.dumps(f.skin == 'game')}]")
    assert left == [True, True], f"left behind: {left}"
    clear_projects(f)


if __name__ == "__main__":
    run("share_looks", journey)

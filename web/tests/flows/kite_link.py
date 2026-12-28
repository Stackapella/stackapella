"""A flight's Create link (docs/design-rules.md, "Share and Plus, from a flight"; components/share.js), against the mock: what friends will see beside the title, the badge
for whom the setting is, one button for a first link or two for a song shared before, the link being made and one that failed, all on the game's paper, and the video with no link.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite import FAKE_MIC, HEADPHONES, PHASE, SING, WHOLE_ONLY, lift_off  # noqa: E402
from share_looks import paper_sheet  # noqa: E402

ACCOUNT = "const { account } = await import('/js/stores/account.js');"
API = "const { api } = await import('/js/api.js');"
FORM = "document.querySelector('form[data-share]')"
CARD = "document.querySelector('[data-share-card]')"
CREATE = "document.querySelector('[data-share-create]:not(:disabled)')"
UPDATE = "document.querySelector('[data-share-update]:not(:disabled)')"
SONG = "Twinkle, Twinkle, Little Star"


def open_share(f, plan, before):
    f.run(f"{ACCOUNT} account.me = {{ ...account.me, plan: '{plan}', isAdult: true, showPlusBadge: true }}; {API} api.harmonies.list = {'window.realList' if before else 'async () => ({ data: [] })'}; document.querySelector('[data-kite-share]').click()")
    f.wait(FORM, what="the window")
    f.wait(UPDATE if before else CREATE, what="its buttons")
    f.wait(f"{CARD}.querySelector('img')?.src.startsWith('blob:') && {CARD}.querySelector('img').complete", timeout=20, what="the flight's own picture")


def close(f):
    f.press("Escape")
    f.wait(f"!{CARD}", what="back at the end card")


def titled(f, words):
    f.run(f"const n = document.querySelector('#share-title'); n.value = {json.dumps(words)}; n.dispatchEvent(new Event('input')); await new Promise((r) => setTimeout(r, 60))")
    return f.js(f"{CARD}.querySelector('[data-share-card-title]').textContent")


def journey(f):
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": FAKE_MIC})
    f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": WHOLE_ONLY})
    f.go("/?api=mock&scenario=&as=admin", "document.querySelector('#app header')")
    f.go("/fly-the-song?song=twinkle-twinkle-little-star&land=77", f"{PHASE} === 'ready'")
    f.run(HEADPHONES)
    f.run(f"{ACCOUNT} account.config = {{ ...account.config, flightShares: true, plusTeams: true }}; {API} window.realList = api.harmonies.list; window.realCreate = api.harmonies.create; api.account.update = async (asked) => ({{ data: {{ ...account.me, ...asked }} }}); api.account.show = async () => ({{ data: {{ ...account.me }} }});")  # the plan given in open_share stays: the mock's own answers are somebody on another, and its plan, when it comes, has the account read again
    lift_off(f)
    f.js(SING)
    f.wait(f"{PHASE} === 'done'", timeout=80, what="the end of the song")
    f.wait("document.querySelector('[data-kite-watch]:not(:disabled)')", timeout=20, what="the take kept")
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); await db.put('projects', { ...p, version: session.project.version, notSaved: false });")

    # A first link, by a member and by someone who isn't: the badge's row and its mark are the member's alone, and nothing sells Plus in their place.
    open_share(f, "free", False)
    assert not f.js(f"!!{FORM}.querySelector('[data-share-badge]') || !!{CARD}.querySelector('[data-share-card-plus]')") and "Plus" not in f.js(f"{FORM}.innerText + {CARD}.innerText"), "Plus, named to someone without it"
    assert f.js(f"{FORM}.querySelectorAll('[data-share-create], [data-share-update]').length") == 1 and t(f, "share.createLink") in f.js(f"{CREATE}.textContent"), "one button for a first link"
    f.wait("document.querySelector('[data-share-just-video]')", timeout=30, what="the video, with no link")
    f.no_sideways("a first link")
    paper_sheet(f, "a first link")
    f.shot("first-free")
    close(f)
    open_share(f, "plus", False)
    f.wait("document.querySelector('[data-share-just-video]')", timeout=30, what="the video, with no link")
    f.shot("first-plus")
    f.run(f"{FORM}.querySelector('[data-share-badge]').click()")
    f.wait(f"!{CARD}.querySelector('[data-share-card-plus]')", what="the badge gone from the card as it's turned off")
    f.run(f"{FORM}.querySelector('[data-share-badge]').click()")
    f.wait(f"{CARD}.querySelector('[data-share-card-plus]')", what="and back")

    # The card follows the title, and an empty one is the song's name.
    assert titled(f, "  For Nana ") == "For Nana" and titled(f, "   ") == SONG, "the card doesn't say what the page will"
    long = titled(f, "Supercalifragilisticexpialidociously sung to the little ones")
    assert len(long) <= 60, long
    f.no_sideways("a long title")
    close(f)

    # Shared before: that link first, under its new title; a new one beside it.
    open_share(f, "free", True)
    f.wait("document.querySelector('[data-share-just-video]')", timeout=30, what="the video, with no link")
    f.shot("before-free")
    close(f)
    # The title begins as the earlier link's own, and the whole step fits a phone without scrolling.
    f.run(f"{API} const list = window.realList; window.realList = async (...a) => {{ const found = await list(...a); return {{ ...found, data: found.data.map((h) => ({{ ...h, title: 'For Grandpa' }})) }}; }};")
    open_share(f, "plus", True)
    f.wait("document.querySelector('[data-share-just-video]')", timeout=30, what="the video, with no link")
    f.wait(f"document.querySelector('#share-title').value === 'For Grandpa' && {CARD}.querySelector('[data-share-card-title]').textContent === 'For Grandpa'", what="the earlier link's title, to begin with")
    titled(f, SONG)
    tall = f.js("(() => { const d = document.querySelector('[data-flight-share]').closest('[role=dialog]'); return [d.scrollHeight, d.clientHeight, innerHeight]; })()")
    print(f"  {f.name} {f.size}: the fullest step is {tall[0]} px in {tall[1]}")
    assert f.size != "phone" or tall[0] <= tall[1], f"cut at the foot: {tall}"
    assert t(f, "kite.share.beforeWhat") in f.js(f"{FORM}.innerText") and t(f, "kite.share.newLink") in f.js(f"{CREATE}.textContent"), f.js(f"{FORM}.innerText")
    paper_sheet(f, "shared before")
    f.shot("before-plus")

    # The video alone: its panel, no link made, and the way back.
    f.run("globalThis.mockShareBody = null; document.querySelector('[data-share-just-video]').click()")
    f.wait("document.activeElement?.hasAttribute('data-save-video')", what="the video's button, ready to press")
    f.no_sideways("the video alone")
    f.shot("just-video")
    f.run("document.querySelector('[data-share-back]').click()")
    f.wait(FORM, what="back to the link")
    assert f.js("globalThis.mockShareBody") is None, "a link was made for a video"

    # While it's made: the step in words on the same paper. It fails: said there, and tried again, still for that link and that title.
    titled(f, "For Nana")
    f.run(f"{API} api.harmonies.create = () => new Promise((_, no) => (window.failNow = () => no(Object.assign(new Error('Slow'), {{ code: 'rate_limited' }}))));")
    f.expected_errors.append("Sharing failed")
    f.run(f"{UPDATE}.click()")
    f.wait("window.failNow && document.querySelector('[data-share-making] [role=status]')?.textContent.trim()", timeout=60, what="the step, in words")
    assert f.js("document.querySelector('[data-share-making] [role=status]').textContent.trim()") == t(f, "kite.share.making"), "the studio's words, in the game"
    f.no_sideways("the link being made")
    f.shot("making")
    f.run("window.failNow()")
    f.wait("document.querySelector('[data-share-failed] [role=alert]')?.textContent.trim()", what="what went wrong")
    f.no_sideways("a link that failed")
    paper_sheet(f, "a link that failed")
    f.shot("failed")
    f.run(f"{API} api.harmonies.create = window.realCreate; globalThis.mockShareBody = null; document.querySelector('[data-share-retry]').click()")
    f.wait("document.querySelector('[data-share-done]')", timeout=60, what="the link")
    body = f.js("globalThis.mockShareBody")
    assert body["title"] == "For Nana" and body.get("replaces"), {k: body.get(k) for k in ("title", "replaces")}
    close(f)

    # In Spanish, the fullest it is, on the smallest phone too.
    f.run("const { loadLanguage } = await import('/js/i18n.js'); await loadLanguage(['es']);")
    open_share(f, "plus", True)
    f.no_sideways("in Spanish")
    f.shot("spanish")
    close(f)


if __name__ == "__main__":
    run("kite_link", journey)

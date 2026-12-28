"""The short video beside a link (kite_short.py is the video itself): with an account the link comes first, and the video makes itself meanwhile and stands beside it, ready. Sent from there, that link
goes with it, as one thing to send. Once the free one was another flight's, nothing is made, and the button has Plus's mark.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402
from kite_guest_video import SAVE, VIDEO  # noqa: E402
from kite_saved import END  # noqa: E402
from kite_short import FILE, MAKING, SHORT, flown  # noqa: E402
from share_looks import paper_sheet, words_fit  # noqa: E402

ACCOUNT = "const { account } = await import('/js/stores/account.js');"


def journey(f):
    flown(f, 'member')
    f.run("const { session } = await import('/js/stores/session.js'); const db = await import('/js/db.js'); session.project.version = Math.max(1, session.project.version || 0); session.project.notSaved = false; const p = await db.get('projects', session.project.id); await db.put('projects', { ...p, version: Math.max(1, p.version || 0), notSaved: false });")
    f.run("document.querySelector('[data-kite-share]').click()")
    f.wait("document.querySelector('form[data-share] [data-share-create]:not(:disabled)')", what="the share sheet, the link first")
    f.run("document.querySelector('[data-share-create]').click()")
    f.wait("document.querySelector('[data-share-done]')", timeout=60, what="the link, made while the video is")
    f.wait(FILE, timeout=120, what="the short video beside it")
    f.no_sideways("the link, and the short video")
    paper_sheet(f, "the link, and the short video")
    words_fit(f, "the link, and the short video")
    f.shot("beside-link")
    f.run(f"navigator.share = async (what) => void window.handed.push([what.files.length, what.text]); [...{SHORT}.querySelectorAll('button')].find((b) => b.textContent.trim() === {json.dumps(t(f, 'share.video.share'))}).click()")
    f.wait("window.handed.length === 1", what="the video sent")
    files, text = f.js("window.handed[0]")
    assert files == 1 and f.js("document.querySelector('[data-share-address]').value") in text, f"its link with it: {text}"
    f.press("Escape")
    f.wait(f"{END} && !document.querySelector('[data-share-film]')", timeout=20, what="the end card")
    # Sending it spent the free one, and the account answers that it was this flight's: only after that is it said to be another's, or the answer would take it back.
    f.wait(f"(async () => {{ {ACCOUNT} return !localStorage.getItem('stackapella.flightVideoGiven') && !!account.config.flightVideo.take; }})()", what="the free one, told of and answered")
    f.run(f"{ACCOUNT} account.config = {{ ...account.config, flightVideo: {{ take: '00000000-0000-4000-8000-000000000001', limit: 1 }} }}; window.steps = {{}};")
    f.run("document.querySelector('[data-kite-share]').click()")
    f.wait(VIDEO, timeout=30, what="Share again")
    f.run(f"{VIDEO}.click()")
    f.wait(f"{SHORT} && {SAVE}?.textContent.includes({json.dumps(t(f, 'home.plus'))})", what="the short one, Plus's")
    assert not f.js(f"!!{MAKING}") and not f.js(f"!!{FILE}") and f.js("window.steps.recording") is None, "made, though it isn't theirs to have"
    f.shot("locked")


if __name__ == "__main__":
    run("kite_short_link", journey)

"""Tell us what happened where a thing failed (docs/feedback-plan.md, section 2; js/components/contact-link.js), with the
feedback2 switch on, against the mock, each failure forced:
- the song sheet's "The song didn't load" (templates.show refused): beside Try again, Tell us what happened opens Contact
  us on Something's broken with the song and the error's code going along, sent as moment `error`, and Done goes back;
- Be the voice's failed send (voices.share refused): under "That didn't send", Tell us what happened opens Contact us
  the same way, with `upload_failed`, and Done goes back to Sing.
Run in both skins (FLOW_SKINS=game,serious).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import SESSION, clear_projects, new_song, t  # noqa: E402

SENT = "(globalThis.mockBodies ?? []).filter((b) => b.operation === 'support.create')"
SONG = "silent-night"  # not among the app's own songs: its notes come from templates.show


def scenario(f, value):
    f.run(f"sessionStorage.setItem('stackapella.scenario', {json.dumps(value)})")


def query(href):
    from urllib.parse import parse_qs, urlparse
    return {k: v[0] for k, v in parse_qs(urlparse(href).query).items()}


def tell_us(f, link, code, back, song=None, label=""):
    """The link's address, the form it opens, what's sent with it, and Done back to where it came from."""
    href = f.js(f"document.querySelector({json.dumps(link)}).getAttribute('href')")
    q = query(href)
    assert q.get("moment") == "error" and q.get("topic") == "broken" and q.get("error") == code and q.get("from") == back, href
    if song:
        assert q.get("template") == song, href
    assert f.js(f"document.querySelector({json.dumps(link)}).textContent.trim()") == t(f, "contact.tellUs")
    assert f.js(f"document.querySelector({json.dumps(link)}).getBoundingClientRect().height") >= 44, "a 44 px target"
    f.run(f"document.querySelector({json.dumps(link)}).click()")
    f.wait("location.pathname === '/contact' && document.querySelector('[data-topic=broken][aria-checked=true]')", what="Contact us on Something's broken")
    f.wait("document.querySelector('[data-sent-summary]')", what="Sent with it")
    summary = f.js("document.querySelector('[data-sent-summary]').textContent")
    assert t(f, "contact.context.error") in summary, summary
    if song:
        assert t(f, "contact.context.song") in summary, summary
    f.type("[data-contact-message]", "It said it failed.")
    f.no_sideways(f"Contact us from {label}")
    f.shot(f"{label}-form")
    f.run("globalThis.mockBodies = []; document.querySelector('[data-contact-send]').click()")
    f.wait("document.querySelector('[data-contact-sent]')", what="sent")
    body = f.js(f"JSON.parse(JSON.stringify({SENT}.at(-1)?.body ?? null))")
    ctx = body["context"]
    assert body["moment"] == "error" and body["category"] == "bug" and ctx["errorCode"] == code, body
    if song:
        assert ctx["templateId"] == song, ctx
    f.run("document.querySelector('[data-contact-done]').click()")
    f.wait(f"location.pathname + location.search === {json.dumps(back)}", what="Done back where it failed")


def journey(f):
    # The scenario in the address: one set by script while the first page still has ?scenario= in it is put back by its
    # next call (js/api-mode.js reads the address on each).
    f.go("/?api=mock&scenario=templates.show:server_error&as=member", "document.querySelector('#app header, #app main')")
    f.run("sessionStorage.setItem('stackapella.mockFeedback2', '1')")

    # The song sheet: its notes refused, Tell us what happened beside Try again.
    f.expected_errors.append("The song did not load")
    f.go(f"/?song={SONG}", "document.querySelector('#app header, #app main')")
    f.wait("document.querySelector('[role=dialog] [data-song-load-failed] [data-contact-link]')", what="Tell us what happened on the sheet")
    assert t(f, "templates.loadFailed") in f.js("document.querySelector('[data-song-load-failed]').textContent")
    f.no_sideways("the song sheet, failed")
    f.shot("song-failed")
    back = f.js("location.pathname + location.search")
    tell_us(f, "[role=dialog] [data-song-load-failed] [data-contact-link]", "song_load_failed", back, song=SONG, label="song")
    scenario(f, "")

    # Be the voice: the send refused, Tell us what happened under it.
    clear_projects(f)
    song = new_song(f, "amazing-grace")
    scenario(f, "voices.share:server_error")
    f.expected_errors.append("The take was not shared")
    f.go(f"/p/{song}/sing?voice=tenor", "document.querySelector('#app header')")
    f.wait("document.querySelector('[data-share-voice]')", what="the share sheet")
    # The take as saved to the account (the sheet waits for that before Share it).
    f.run(f"const s = {SESSION}; const p = s.session.parts.find((x) => x.templatePartKey === 'tenor'); p.takeId = 'take-flow'; p.syncedTakeId = 'take-flow';")
    f.run("document.querySelector('[data-share-voice-adult]').click()")
    f.wait("!document.querySelector('[data-share-voice-send]').disabled", what="Share it")
    f.run("document.querySelector('[data-share-voice-send]').click()")
    f.wait("document.querySelector('[data-share-voice-failed]') && document.querySelector('[data-share-voice] [data-contact-link]')", what="Tell us what happened under the failed send")
    f.no_sideways("Be the voice, failed")
    f.shot("voice-failed")
    tell_us(f, "[data-share-voice] [data-contact-link]", "upload_failed", f"/p/{song}/sing", label="voice")
    scenario(f, "")
    clear_projects(f)
    f.run("sessionStorage.removeItem('stackapella.mockFeedback2')")


if __name__ == "__main__":
    run("tell_us", journey)

"""Settings' bio, typed and not saved (js/typed.js): there after a reload, gone once Settings is left, also after a Save
that had nothing to send. Against the mock.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

PROFILE = "document.querySelector('form#profile')"
BIO = "document.querySelector('form#profile textarea')"
KEPT = "sessionStorage.getItem('stackapella.typed') ?? ''"
GO = "(async () => (await import('/js/router.js')).navigate('%s'))()"


def journey(f):
    settings = "/settings?api=mock&scenario=&as=member"
    f.go(settings, PROFILE)
    f.type("form#profile textarea", "Alto, mostly on Tuesdays")
    f.go(settings, PROFILE)
    f.wait(f"{BIO}.value.includes('mostly on Tuesdays')", what="the bio after a reload")
    f.run(GO % "/")
    f.wait(f"!{PROFILE}", what="Settings left")
    assert "Tuesdays" not in f.js(KEPT), "left without saving: nothing is kept"
    f.run(GO % "/settings")
    f.wait(PROFILE, what="Settings again")
    assert "Tuesdays" not in f.js(f"{BIO}.value"), "nor shown"
    # Save with nothing changed sends nothing, so it's no send that failed.
    f.run(f"{PROFILE}.requestSubmit()")
    f.type("form#profile textarea", "Tenor on Fridays")
    f.run(GO % "/")
    f.wait(f"!{PROFILE}", what="Settings left again")
    assert "Fridays" not in f.js(KEPT), "a Save with nothing to send isn't a send"


if __name__ == "__main__":
    run("settings_bio", journey)

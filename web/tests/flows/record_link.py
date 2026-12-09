"""The singers' page is at /record, and the links already sent, to /beta, open it for ever (Hillel, 2026-12-08): an invite's
token is kept for the page and gone from the address, with its query; the page itself, signed in; the way back after signing in,
from a link to either; Back never lands on the old one. Nothing a singer reads there says beta, the tab included."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402

SAID = "(document.body.innerText + ' ' + document.title + ' ' + [...document.querySelectorAll('[aria-label]')].map((x) => x.ariaLabel).join(' '))"


def no_beta(f, where):
    said = f.js(SAID)
    assert "beta" not in said.lower().split(), f"{where} says beta: {said[:400]}"


def journey(f):
    # An invite sent before: its token is kept in the tab, and out of the address.
    f.go("/beta/demo-token?api=mock&scenario=&as=signedOut&lang=en", "document.querySelector('main h1')")
    f.wait("location.pathname === '/record'", what="the page's own address")
    assert f.js("sessionStorage.getItem('stackapella.invite')") == "demo-token", "the invite's token was lost"
    f.wait_text(t(f, "beta.welcome.title", {"name": "Sarah Kim"}))
    assert f.js("document.documentElement.dataset.skin") == "serious", "not calm"
    no_beta(f, "the invite")
    f.no_sideways("the invite")
    f.shot("old-invite")
    # One made now.
    f.run("sessionStorage.removeItem('stackapella.invite')")
    f.go("/record/new-token?api=mock&scenario=&as=signedOut", "document.querySelector('main h1')")
    f.wait("location.pathname === '/record' && sessionStorage.getItem('stackapella.invite') === 'new-token'", what="a new invite")
    f.run("sessionStorage.removeItem('stackapella.invite')")

    # The message's link, signed out: sign in, in its own words, and back here; the old one the same.
    for old in ("/record", "/beta"):
        f.go(f"{old}?api=mock&scenario=&as=signedOut", "document.querySelector('main h1')")
        f.wait("location.pathname === '/record'", what=old)
        f.wait_text(t(f, "beta.signIn.title"))
        no_beta(f, "signed out")
        f.click_t("auth.signIn", )
        f.wait("location.pathname === '/signin' && new URLSearchParams(location.search).get('next') === '/record'", what="signing in, then back")
        f.wait_text(t(f, "auth.singer.title"))
        assert f.js("document.documentElement.dataset.skin") == "serious", "signing in to record isn't calm"
    f.go("/signin?next=/beta&api=mock&scenario=&as=signedOut", "document.querySelector('h1')")
    f.wait_text(t(f, "auth.singer.title"))  # a tab left open on the old way back

    # The page, by an old link, signed in.
    f.go("/settings?api=mock&scenario=&as=singer", "document.querySelector('main h1')")
    f.run("(await import('/js/router.js')).navigate('/beta')")
    f.wait(f"location.pathname === '/record' && document.querySelector('main h1')?.textContent.trim() === {json.dumps(t(f, 'beta.parts.title'))}", what="My recordings")
    f.wait(f"document.title.startsWith({json.dumps(t(f, 'beta.parts.title'))})", what="the tab's name")
    no_beta(f, "My recordings")
    f.no_sideways("My recordings")
    f.shot("page")
    f.run("history.back()")
    f.wait("location.pathname === '/settings'", what="Back")
    f.run("history.forward()")
    f.wait("location.pathname === '/record'", what="Forward, to the page's own address")
    f.go("/beta?api=mock&scenario=&as=singer&lang=es", "document.querySelector('main h1')")
    f.wait(f"location.pathname === '/record' && document.querySelector('main h1').textContent.trim() === {json.dumps(t(f, 'beta.parts.title'))}", what="in Spanish")
    no_beta(f, "in Spanish")
    f.no_sideways("in Spanish")


if __name__ == "__main__":
    run("record_link", journey)

"""The email's link goes on to what the sign-up was for (js/auth-next.js; contract: auth.register's `intended`, kept by the
server with the link's token, and auth.verify's answer). The course wall's sign-up for lesson 2 sends its next; the
verification email opens in a new tab, which has none of its own, and Continue still lands on lesson 2. The sign-up's
own tab keeps its next as before; a sign-up for nothing goes Home; and a kept path that isn't one of the app's goes Home,
never to another site.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
KEPT = "stackapella.mockVerifyIntended"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def sign_up(f, query):
    """Sign-up as a guest in this tab, from `query` (the wall's ?mode=signup&for=course&next=...), to Check your email."""
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.go(f"/signin{query}", "document.querySelector('form input[type=email]')")
    f.type("input[autocomplete=name]", "Ana Ruiz")
    f.type("input[type=email]", "ana@example.com")
    f.type("input[autocomplete=new-password]", "a long enough password")
    f.run("const [m, y] = document.querySelectorAll('form fieldset select'); m.value = '4'; m.dispatchEvent(new Event('change')); y.value = '1990'; y.dispatchEvent(new Event('change'));")
    f.click_t("auth.createAccount")
    f.wait_text(t(f, "auth.sent.title"))
    return f.js("globalThis.mockIntendedSent")


def verify(f, new_tab=True):
    """The email's link: in a new tab (nothing of the sign-up's tab), or in the same one. Verified, then Continue."""
    if new_tab:
        # From a plain file, the app's page left first: still open, it went on without the mark for the mock, to a server that isn't there.
        f.go("/js/version.js", "document.readyState === 'complete' && location.pathname === '/js/version.js'")
        f.run("sessionStorage.clear()")
    f.go("/verify?token=demo-verify-token&api=mock&scenario=", "document.querySelector('h1')")
    f.wait_text(t(f, "auth.verified.title"))


def journey(f):
    f.go("/?api=mock&scenario=&as=signedOut", "document.querySelector('#app header')")
    f.run(f"localStorage.removeItem({KEPT!r})")

    # The course wall's sign-up: its next goes with it, and the email's link in a new tab lands on lesson 2.
    sent = sign_up(f, "?mode=signup&for=course&next=/learn/1-match")
    assert sent == "/learn/1-match", f"the sign-up sends where it was for: {sent}"
    f.shot("sent")
    verify(f)
    f.no_sideways("verified")
    f.shot("verified")
    # Continue is a link to there: a middle click opens it, and a screen reader says so.
    link = f.js("[...document.querySelectorAll('main a, #app a')].filter((a) => a.textContent.trim() === " + json.dumps(t(f, "auth.continue")) + ").map((a) => a.getAttribute('href'))")
    assert link == ["/learn/1-match"], f"Continue's address: {link}"
    f.click_t("auth.continue")
    f.wait("location.pathname === '/learn/1-match'", what="lesson 2, from a new tab")
    f.wait("!document.querySelector('[data-needs-account]') && !!document.querySelector('[data-go-on]')", timeout=20, what="lesson 2 open, no wall")
    f.shot("lesson2")

    # The sign-up's own tab: its next, as before.
    sign_up(f, "?mode=signup&for=course&next=/learn/1-match")
    verify(f, new_tab=False)
    f.click_t("auth.continue")
    f.wait("location.pathname === '/learn/1-match'", what="lesson 2, the same tab")

    # A sign-up for nothing in particular: nothing sent, Home after.
    sent = sign_up(f, "?mode=signup")
    assert sent is None, f"nothing sent for Home: {sent}"
    verify(f)
    f.click_t("auth.continue")
    f.wait("location.pathname === '/'", what="Home")

    # Never another site: a next that isn't an app path isn't sent, and a kept one that isn't goes Home.
    sent = sign_up(f, "?mode=signup&next=//evil.example/learn")
    assert sent is None, f"another site never sent: {sent}"
    for kept in ["//evil.example", "https://evil.example", "/\\\\evil.example", "/api/account"]:
        f.run(f"localStorage.setItem({KEPT!r}, {json.dumps(kept)})")
        verify(f)
        f.click_t("auth.continue")
        f.wait("location.pathname === '/' && location.origin === " + json.dumps(f.base), what=f"Home for a kept {kept!r}")


if __name__ == "__main__":
    run("verify_next", journey)

"""The two buttons in the account's emails that open Settings: "Your data is ready" (/account/export) and "A new sign-in"
(/account/password), on the mock. Each was sent Home until 2026-12-26.

Signed out, as on another device: the sign-in page, and from there the place itself. Signed in: it says whose account it is
before anything else, with the password's change open, and a way to the account the email was for. Someone without a password
(Google, Apple, a link by email) is offered signing out everywhere, and told which account to look at.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from accounts import t  # noqa: E402
from flow import run  # noqa: E402

ACCOUNT = "(await import('/js/stores/account.js')).account"
NOTE = {"password": "document.querySelector('[data-emailed=password]')", "data": "document.querySelector('[data-emailed=data]')"}
PATHS = {"password": "/account/password", "data": "/account/export"}


def in_place(f, kind, what):
    """The note is there, whole and in view, and names the account signed in."""
    f.wait(f"location.pathname + location.hash === '/settings#{kind}' && {NOTE[kind]}", timeout=20, what=f"{what}: Settings at {kind}")
    f.wait(f"(() => {{ const box = {NOTE[kind]}.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight; }})()", timeout=10, what=f"{what}: in view")
    email = f.js(f"{ACCOUNT}.me.email")
    assert email in f.js(f"{NOTE[kind]}.querySelector('[data-emailed-whose]').textContent"), f"{what}: whose account it is"
    f.no_sideways(what)


def journey(f):
    for kind, path in PATHS.items():
        # Another device, where no one is signed in: sign in, then there, not Home.
        f.go(f"{path}?api=mock&scenario=&as=signedOut", "document.querySelector('#app')")
        f.wait("location.pathname === '/signin'", timeout=20, what=f"{kind}: to sign in first")
        # It says what signing in is for there: nothing "optional" to someone worried about their account.
        f.wait("document.querySelector('[data-auth-emailed]')", what="what signing in is for")
        said = f.js("document.querySelector('[data-auth-emailed]').innerText.replace(/\\s+/g, ' ')")
        assert t(f, "auth.emailed.password" if kind == "password" else "auth.emailed.export") in said, said
        assert t(f, "auth.intro") not in f.js("document.body.innerText"), "optional"
        f.shot(f"{kind}-signed-out")
        f.type("input[type=email]", "ada@example.com")
        f.run("document.querySelector('form').requestSubmit()")
        f.wait("document.querySelector('input[autocomplete=current-password]')", what="the password step")
        f.type("input[autocomplete=current-password]", "demo-password-for-the-flows")
        f.run("document.querySelector('form').requestSubmit()")
        in_place(f, kind, f"{kind}, once signed in")
        # Signed in already: straight there.
        f.go(f"{path}?api=mock&scenario=&as=member", "document.querySelector('#app')")
        in_place(f, kind, f"{kind}, signed in")
        if kind == "password":
            f.wait("document.querySelector('[data-row=password] input[autocomplete=new-password]')", what="the password's change, open")
            assert t(f, "settings.emailed.password") in f.js(f"{NOTE[kind]}.textContent")
        f.shot(f"{kind}-signed-in")

    # No password to change: what helps is signing out everywhere, and the account they sign in with.
    f.go("/account/password?api=mock&scenario=&as=member", "document.querySelector('#app')")
    in_place(f, "password", "before")
    for ways, says in (
        ({"google": True}, t(f, "settings.emailed.noPassword", {"ways": "Google"})),
        ({"google": True, "apple": True}, None),
        ({}, t(f, "settings.emailed.byLink")),
    ):
        methods = {"google": False, "apple": False, "eventSchedule": False, "password": False, **ways}
        f.run(f"const account = {ACCOUNT}; account.me = {{ ...account.me, methods: {json.dumps(methods)} }};")
        f.wait(f"{NOTE['password']}?.querySelector('[data-emailed-everywhere]')", what=f"{ways}: sign out everywhere")
        said = f.js(f"{NOTE['password']}.textContent")
        assert (says in said) if says else ("Google" in said and "Apple" in said), f"{ways}: {said}"
        f.shot(f"password-{'-'.join(ways) or 'by-link'}")
    f.run("document.querySelector('[data-emailed-everywhere]').click()")
    f.wait(f"!{ACCOUNT}.me && location.pathname === '/'", what="signed out everywhere")

    # Someone else's account here: on to the one the email was for, and back to the same place.
    f.go("/account/password?api=mock&scenario=&as=member", "document.querySelector('#app')")
    in_place(f, "password", "another account")
    f.run("document.querySelector('[data-emailed-other]').click()")
    f.wait(f"!{ACCOUNT}.me && location.pathname === '/signin' && new URLSearchParams(location.search).get('next') === '/account/password'", what="signed out, to sign in as the other")


if __name__ == "__main__":
    run("emailed_links", journey)

"""The six digits in the sign-up email, on "Check your email" (docs/sign-up-code-plan.md; auth.verifyCode), against the mock (123456 is
right, 222222 used already). Pasted with a space it's checked by itself at the sixth digit, a wrong one is said plainly with the tries
left only when they are few, five end it, the same wrong code sent again costs nothing, a page loaded again still has its box, and the
right one goes straight to where the sign-up was for. A browser the server says can't type it keeps the link's words. The flight's own
way back is kite_guest.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import t  # noqa: E402

BOX = "document.querySelector('[data-auth-code] input')"
SAID = "(document.querySelector('[data-auth-code] .field-error')?.textContent.trim() ?? '')"
WATCH_CALLS = """const api = await import('/js/api.js'); const { mockFetch } = await import('/js/api-mock.js'); window.codes = [];
    api.useTransport(async (url, init = {}) => {
        if (init.operation === 'auth.verifyCode') window.codes.push(JSON.parse(init.body).code);
        const answer = await mockFetch(url, init);
        if (!window.noCode || init.operation !== 'auth.register') return answer;
        return new Response(JSON.stringify({ data: { status: 'check_email', code: false } }), { status: 202, headers: { 'Content-Type': 'application/json' } });
    });"""


def put(f, text):
    f.run(f"const box = {BOX}; box.value = {json.dumps(text)}; box.dispatchEvent(new Event('input', {{ bubbles: true }}));")


def said(f, words, what):
    f.wait(f"{SAID} === {json.dumps(words)}", timeout=10, what=what)


def sign_up(f, email="ana@example.com", then="/learn/1-match"):
    f.go(f"/signin?mode=signup&next={then}&api=mock&scenario=&as=signedOut", "document.querySelector('form input[type=email]')")
    f.run(WATCH_CALLS)
    fill(f, email)


def fill(f, email):
    f.type("input[autocomplete=name]", "Ana Ruiz")
    f.type("input[type=email]", email)
    f.type("input[autocomplete=new-password]", "a long enough password")
    f.run("const [m, y] = document.querySelectorAll('form fieldset select'); m.value = '4'; m.dispatchEvent(new Event('change')); y.value = '1990'; y.dispatchEvent(new Event('change'));")
    f.click_t("auth.createAccount")
    f.wait_text(t(f, "auth.sent.title"))


def journey(f):
    sign_up(f)
    f.wait(BOX, what="the code's box")
    look = f.js(f"(() => {{ const b = {BOX}; const l = document.querySelector(`label[for='${{b.id}}']`); return [b.autocomplete, b.inputMode, l?.textContent.trim()]; }})()")
    assert look == ["one-time-code", "numeric", t(f, "auth.code.label")], look
    body = f.js("document.body.innerText")
    assert t(f, "auth.sent.code", {"email": "ana@example.com"}) in body and t(f, "auth.sent.orLink") in body, body[:600]
    f.no_sideways("Check your email")
    f.shot("empty")

    # Letters and spaces never stay; five digits aren't checked.
    put(f, "12 34a5")
    assert f.js(f"{BOX}.value") == "12345" and f.js("window.codes.length") == 0

    # By the keyboard: into the box, six digits, nothing to press.
    f.run(f"{BOX}.focus(); {BOX}.select();")
    f.chrome.send("Input.insertText", {"text": "111 111"})
    said(f, t(f, "auth.code.wrong"), "a wrong code, said")
    assert f.js("window.codes") == ["111111"], f.js("window.codes")
    assert f.js(f"document.activeElement === {BOX} && {BOX}.getAttribute('aria-invalid') === 'true' && document.getElementById({BOX}.getAttribute('aria-describedby')).getAttribute('role') === 'alert'"), "a screen reader isn't told"
    f.shot("wrong")
    # The same one again (Enter) costs no try.
    f.run("document.querySelector('[data-auth-code]').requestSubmit()")
    assert f.js("window.codes.length") == 1
    put(f, "11111")
    put(f, "111112")
    f.wait("window.codes.length === 2", what="the second try")
    said(f, t(f, "auth.code.wrong"), "still no count")
    put(f, "111113")
    said(f, t(f, "auth.code.wrongFew", {"count": 2}), "two left")
    put(f, "111114")
    said(f, t(f, "auth.code.wrongFew", {"count": 1}), "one left")
    f.shot("one-left")
    put(f, "111115")
    said(f, t(f, "auth.code.ended"), "ended")
    f.no_sideways("a code that ended")
    f.shot("ended")

    # Loaded again while they were in their mail: the box, the address and the way out are there, and Send it again starts over.
    f.js("window.pageBefore = true")
    f.chrome.send("Page.reload")
    f.wait(f"!window.pageBefore && {BOX}", timeout=30, what="the box after the page loaded again")
    assert "ana@example.com" in f.js("document.body.innerText")
    assert "111115" not in f.js("JSON.stringify({ ...sessionStorage, ...localStorage })"), "a code kept"
    f.run(WATCH_CALLS)
    f.wait(f"[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === {json.dumps(t(f, 'auth.sent.resend'))} && !b.disabled)", timeout=80, what="Send it again")
    f.click_t("auth.sent.resend")
    f.wait_text(t(f, "auth.sent.again"))
    assert f.js(f"{BOX}.value + {SAID}") == ""
    put(f, "123 456")
    f.wait("location.pathname === '/learn/1-match'", what="straight to where the sign-up was for")
    assert f.js("window.codes") == ["123456"]
    # The lesson that needed the account opens, which says it: nothing lies over its title.
    f.wait("document.querySelector('[data-lesson-foot]')", what="the lesson")
    f.run("await new Promise((r) => setTimeout(r, 900))")
    assert t(f, "auth.verified.body") not in f.js("document.querySelector('[data-toasts]')?.textContent ?? ''"), "a message over the lesson's title"
    f.shot("back-in-the-lesson")
    assert not f.js("sessionStorage.getItem('stackapella.signUpSent')"), "still waiting for a code"

    # Used already, by the link in another browser: said, with Sign in, the address kept.
    sign_up(f, "bea@example.com")
    f.wait(BOX, what="the box")
    put(f, "222222")
    f.wait("document.querySelector('[data-auth-code-signin]')", what="Sign in")
    assert t(f, "auth.error.codeUsed") in f.js("document.body.innerText")
    f.no_sideways("a used code")
    f.shot("used")
    f.run("document.querySelector('[data-auth-code-signin]').click()")
    f.wait("document.querySelector('form input[type=email]')?.value === 'bea@example.com'", what="Sign in, the address there")

    # Wrong address: the form again, and it stays the form.
    sign_up(f, "cy@example.com")
    f.click_t("auth.sent.wrongAddress")
    f.wait("document.querySelector('form input[type=email]')", what="the form")
    f.js("window.pageBefore = true")
    f.chrome.send("Page.reload")
    f.wait("!window.pageBefore && document.querySelector('form input[type=email]')", timeout=30, what="the form, still")

    # A next elsewhere is Home, after a code as after a link.
    sign_up(f, "di@example.com", "https%3A%2F%2Fevil.example%2Fx")
    put(f, "123456")
    f.wait("location.pathname === '/' && location.origin === " + json.dumps(f.js("location.origin")), what="Home, never another site")
    f.wait_text(t(f, "auth.verified.body"))  # elsewhere, said

    # A forgotten password's link, sent again, is still that (until 2026-12-23 the button asked for a verification email instead).
    f.go("/signin?mode=forgot&api=mock&scenario=&as=signedOut", "document.querySelector('form input[type=email]')")
    f.run("""const api = await import('/js/api.js'); const { mockFetch } = await import('/js/api-mock.js'); window.asked = [];
        api.useTransport((url, init = {}) => { if (init.method !== 'GET') window.asked.push(init.operation); return mockFetch(url, init); });""")
    f.type("input[type=email]", "fay@example.com")
    f.click_t("auth.forgot.send")
    f.wait_text(t(f, "auth.sent.title"))
    assert not f.js(f"!!{BOX}"), "a code asked for a password's link"
    f.wait(f"[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === {json.dumps(t(f, 'auth.sent.resend'))} && !b.disabled)", timeout=80, what="Send it again")
    f.click_t("auth.sent.resend")
    f.wait_text(t(f, "auth.sent.again"))
    assert f.js("window.asked.filter((o) => o?.startsWith('auth.'))") == ["auth.password.forgot"] * 2, f.js("window.asked")

    # No code to type here, says the server: the link's own words, and no box.
    f.go("/signin?mode=signup&api=mock&scenario=&as=signedOut", "document.querySelector('form input[type=email]')")
    f.run(WATCH_CALLS + " window.noCode = true;")
    fill(f, "eve@example.com")
    assert not f.js(f"!!{BOX}") and t(f, "auth.sent.verify", {"email": "eve@example.com"}) in f.js("document.body.innerText")


if __name__ == "__main__":
    run("sign_up_code", journey)

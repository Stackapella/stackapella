"""Contact us (contract/api.md, support.create): from Settings, a message with what it's about and the
device's details (shown before sending), sent, then the thanks; signed out, an email to reply to is
asked for. And on a line that takes the message and answers nothing: "No answer yet" once, never "didn't send", Send stays
off, and the words are still there after Reload, until they're sent. Against the mock.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"


def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def journey(f):
    f.go("/settings?api=mock&as=member", "document.querySelector('#profile')")
    f.click(t(f, "contact.title"), "a")
    f.wait("location.pathname === '/contact' && document.querySelector('textarea')", what="Contact us")
    # What goes along is a tap away, and the device's details are on for a recording problem.
    f.click(t(f, "contact.seeSent"), "button")
    assert t(f, "contact.context.device") in f.js("document.querySelector('dl').innerText"), "the device's details are shown before sending"
    assert f.js("document.querySelector('button[type=submit]').disabled"), "Send waits for a message"
    f.type("textarea", "The click and my voice drift apart on my iPhone.")
    f.shot("contact")
    f.run("window.mockCalls = [];")
    f.click(t(f, "contact.send"), "button")
    f.wait_text(t(f, "contact.sentTitle", {"email": f.js("(await import('/js/stores/account.js')).account.me.email")}))
    assert "support.create" in f.js("window.mockCalls"), "sent"
    # Signed out: an email to reply to.
    f.go("/contact?api=mock&as=signedOut", "document.querySelector('textarea')")
    assert f.js("!!document.querySelector('input[type=email]:not([readonly])')"), "asks where to reply"
    # An idea leaves the device's details off.
    f.click(t(f, "contact.topic.idea"), "[role=radio]")
    assert f.js("document.querySelector('[role=switch]').getAttribute('aria-checked') === 'false'"), "an idea sends no device details"
    f.type("textarea", "A metronome that follows me.")
    f.wait_text(t(f, "contact.need.email"))
    f.shot("contact-signed-out")
    # A reload in the same visit: the message is still there, the email is asked for again; left and opened again, both are gone.
    f.type("input[type=email]:not([readonly])", "singer@example.com")
    f.go("/contact?api=mock&as=signedOut", "document.querySelector('textarea')?.value.length > 0")
    assert f.js("document.querySelector('input[type=email]:not([readonly])').value") == "", "an email is never kept"
    f.run("(async () => (await import('/js/router.js')).navigate('/settings'))()")
    f.wait("location.pathname === '/settings' && !document.querySelector('textarea[data-contact-message], #main textarea')", what="Contact left")
    assert "metronome" not in f.js("sessionStorage.getItem('stackapella.typed') ?? ''"), "left without sending: nothing is kept"
    # No answer at all (js/api.js PRESSED, shortened): said once, with Reload; the line giving up after it isn't called a failure.
    f.go("/contact?api=mock&as=member", "document.querySelector('textarea')")
    f.run("""(async () => {
        const api = await import('/js/api.js');
        const { mockFetch } = await import('/js/api-mock.js');
        api.PRESSED.after = 700;
        window.__sent = 0;
        api.useTransport((url, init) => init.operation !== 'support.create' ? mockFetch(url, init)
            : new Promise((_, reject) => { window.__sent += 1; window.__giveUp = () => reject(new TypeError('gone')); }));
    })()""")
    words = "My alto line is a third too high in the second verse."
    f.type("textarea", words)
    f.click(t(f, "contact.send"), "button")
    f.wait_text(t(f, "common.noAnswerYet"))
    f.shot("contact-no-answer")
    f.run("window.__giveUp()")
    f.run("new Promise((resolve) => setTimeout(resolve, 600))")
    assert t(f, "common.noAnswerYet") in f.js("document.body.innerText"), "the line stays"
    assert t(f, "common.unreached") not in f.js("document.body.innerText"), "never called a failure"
    assert f.js("document.querySelector('#main button[type=submit]').disabled && window.__sent === 1"), "Send stays off"
    f.run("window.__before = true")
    f.click(t(f, "common.reload"), "button")
    f.wait("!window.__before && document.querySelector('textarea')?.value.length > 0", what="the words are there after Reload")
    assert f.js("document.querySelector('textarea').value") == words, f.js("document.querySelector('textarea').value")
    f.click(t(f, "contact.send"), "button")
    f.wait_text(t(f, "contact.sentTitle", {"email": f.js("(await import('/js/stores/account.js')).account.me.email")}))
    f.go("/contact?api=mock&as=member", "document.querySelector('textarea')")
    assert f.js("document.querySelector('textarea').value") == "", "sent: nothing is kept"


if __name__ == "__main__":
    run("contact", journey)

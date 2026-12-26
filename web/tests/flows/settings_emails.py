"""Settings' Emails (Hillel, 2026-12-06: "check all emails have 'unsubscribe' links in the footers", after a singer asked
us to stop): in Account and device, under Account, a switch for each kind of email sent without being asked (sign-ins and
account changes, the next lesson, plan and payment reminders, account notices; the AI choir's and Ideas' while those are
on for the person), each with one line, saved at once and kept, and a note that what you ask for always comes. The choir
and ideas switches that came first live only here now. Signed out: no Emails.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
SETTINGS = "/settings?api=mock&scenario=&as={as_}"
ROWS = "[...document.querySelectorAll('#emails [data-email-kind]')].map((r) => r.dataset.emailKind)"


def t(f, key):
    return f.js(f"{I18N}.t({json.dumps(key)})")


def switch(kind):
    return f"document.querySelector('#emails [data-email-kind={kind}] [role=switch]')"


def on(f, kind):
    return f.js(f"{switch(kind)}.getAttribute('aria-checked')") == "true"


def journey(f):
    f.go(SETTINGS.format(as_="member"), "document.querySelector('[data-group=learning]')")
    f.run("for (const k of ['stackapella.mockEmails', 'stackapella.mockChoirEmail', 'stackapella.mockOwnChoir', 'stackapella.mockAiFeatures', 'stackapella.mockNewsEmails']) sessionStorage.removeItem(k);")
    f.go(SETTINGS.format(as_="member"), "document.querySelector('#emails [data-email-kind]')")
    # Where it sits: Account and device, right after Account.
    assert f.js("document.querySelector('#emails').closest('[data-group]').dataset.group") == "settings-account"
    assert f.js("document.querySelector('#account').nextElementSibling?.id") == "emails", "Emails isn't right under Account"
    rows = f.js(ROWS)
    # News, last, and the one that starts off: their yes is saved with the words' version, and one tap takes it back.
    assert rows.pop() == "news" and not on(f, "news"), "news is last, and off until they turn it on"
    f.run("const { api } = await import('/js/api.js'); const real = api.account.update; api.account.update = (body) => { (window.sentNews ??= []).push(body); return real(body); };")
    for tap, sent in (("true", {"newsEmails": {"on": True, "wording": f.js("(await import('/js/news-emails.js')).WORDING"), "place": "settings"}}), ("false", {"newsEmails": {"on": False, "place": "settings"}})):
        f.run(f"{switch('news')}.click()")
        f.wait(f"{switch('news')}.getAttribute('aria-checked') === '{tap}' && !{switch('news')}.disabled", what=f"news {tap}")
        assert f.js("window.sentNews.at(-1)") == sent, f.js("window.sentNews")
    assert rows[:2] == ["signIn", "lessons"] and rows[-2:] == ["billing", "notices"] and "choir" not in rows, rows
    for kind in rows:
        text = f.js(f"document.querySelector('#emails [data-email-kind={kind}]').innerText")
        assert t(f, f"settings.emails.{kind}.title") in text and t(f, f"settings.emails.{kind}.hint") in text, f"{kind}: {text}"
        assert on(f, kind), f"{kind} starts off"
    assert f.js("document.querySelector('[data-emails-asked]').textContent.trim()") == t(f, "settings.emails.asked")
    # One off: saved at once, and kept after a reload; the others untouched.
    f.run(f"{switch('lessons')}.click()")
    f.wait(f"{switch('lessons')}.getAttribute('aria-checked') === 'false'", what="lessons off")
    f.wait("JSON.parse(sessionStorage.getItem('stackapella.mockEmails') || '{}').lessons === false", what="sent to the account")
    f.go(SETTINGS.format(as_="member"), "document.querySelector('#emails [data-email-kind]')")
    assert not on(f, "lessons") and on(f, "signIn") and on(f, "billing"), "the switch wasn't kept"
    f.run("document.querySelector('#emails').scrollIntoView({ block: 'center' })")
    f.no_sideways("Settings' Emails")
    f.shot("emails")
    f.run(f"{switch('lessons')}.click()")
    f.wait(f"{switch('lessons')}.getAttribute('aria-checked') === 'true'", what="lessons on again")
    # With the AI choir on for them, its email is a row here, and the AI group has no card of its own for it.
    f.run("sessionStorage.setItem('stackapella.mockOwnChoir', '1'); sessionStorage.setItem('stackapella.mockAiFeatures', '1');")
    f.go(SETTINGS.format(as_="member"), "document.querySelector('#emails [data-email-kind=choir]')")
    assert f.js(ROWS).index("choir") == 2, f.js(ROWS)
    f.run(f"{switch('choir')}.click()")
    f.wait("sessionStorage.getItem('stackapella.mockChoirEmail') === '0'", what="the choir switch that came first follows")
    assert not f.js("!!document.querySelector('[data-group=ai] [role=switch][aria-label*=\"choir\" i]')"), "a second choir email switch"
    f.run("for (const k of ['stackapella.mockEmails', 'stackapella.mockChoirEmail', 'stackapella.mockOwnChoir', 'stackapella.mockAiFeatures']) sessionStorage.removeItem(k);")
    # Not offered (the news_emails switch off, or not known to be 18 or over): no row for it.
    f.run("sessionStorage.setItem('stackapella.mockNewsEmails', 'none')")
    f.go(SETTINGS.format(as_="member"), "document.querySelector('#emails [data-email-kind]')")
    assert "news" not in f.js(ROWS), "news offered to someone who mustn't be asked"
    f.run("sessionStorage.removeItem('stackapella.mockNewsEmails')")
    # Signed out: nothing to switch.
    f.go(SETTINGS.format(as_="signedOut"), "document.querySelector('[data-group=learning]')")
    assert not f.js("!!document.querySelector('#emails')"), "Emails for a guest"


if __name__ == "__main__":
    run("settings_emails", journey)

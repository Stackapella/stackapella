"""What should we call you? (Hillel, 2026-12-02: "Ask once, optional"): an account with no name, never asked, sees one
line on Home with a name field. Save sends the name with nameAsked; Not now sends nameAsked alone; either way it's gone
and, the account remembering, isn't asked again. An account with a name, or already asked, never sees it.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

HOME = "/?api=mock&scenario=&as=member"
CALLS = "globalThis.mockBodies = [];"  # the mock keeps what each operation was sent (js/api-mock.js)
UPDATES = "(globalThis.mockBodies ?? []).filter((c) => c.operation === 'account.update').map((c) => c.body)"


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def as_account(f, fields):
    """Home again with the mock's account as `fields` say (this tab only)."""
    f.run(f"sessionStorage.setItem('stackapella.mockAccount', {json.dumps(json.dumps(fields))})")
    # One card a visit (the Home redesign): Install and Remind me come before the name ask, so they're put away here.
    f.run("localStorage.setItem('stackapella.asks', JSON.stringify({ stopped: ['install', 'remind'] }))")
    f.go(HOME, "document.querySelector('#app header')")
    f.wait("(await import('/js/stores/account.js')).account.me", what="the account")


def journey(f):
    f.go(HOME, "document.querySelector('#app header')")
    # No name, never asked: the line, its field labelled.
    as_account(f, {"name": None, "nameAsked": False})
    f.wait("document.querySelector('[data-name-ask]')", what="What should we call you?")
    assert f.js("document.querySelector('[data-name-ask] label').textContent.trim()") == t(f, "home.nameAsk.title")
    assert f.js("document.querySelector('[data-name-ask-input]').labels.length") == 1, "the field isn't labelled"
    assert f.js("document.querySelector('[data-name-ask-save]').disabled"), "Save before a name"
    if f.size != "desktop":
        f.no_sideways("Home with the name ask")
    f.run("document.querySelector('[data-name-ask]').scrollIntoView({ block: 'center' })")
    f.shot("ask")
    # Save: the name and nameAsked together, then it's gone.
    f.run(CALLS)
    f.run("const i = document.querySelector('[data-name-ask-input]'); i.value = 'Maya'; i.dispatchEvent(new Event('input'));")
    f.run("document.querySelector('[data-name-ask-save]').click()")
    f.wait("!document.querySelector('[data-name-ask]')", what="the ask gone after Save")
    sent = f.js(UPDATES)
    assert any(u.get("name") == "Maya" and u.get("nameAsked") is True for u in sent), sent

    # Not now: nameAsked alone, and gone.
    as_account(f, {"name": None, "nameAsked": False})
    f.wait("document.querySelector('[data-name-ask-skip]')", what="the ask again, for Not now")
    f.run(CALLS)
    f.run("document.querySelector('[data-name-ask-skip]').click()")
    f.wait("!document.querySelector('[data-name-ask]')", what="the ask gone after Not now")
    f.wait(f"{UPDATES}.some((u) => u.nameAsked === true && !('name' in u))", what="nameAsked sent alone")

    # Asked before (the account remembers), or a name already: never asked.
    for fields in ({"name": None, "nameAsked": True}, {"name": "Sam", "nameAsked": False}):
        as_account(f, fields)
        f.js("new Promise((r) => setTimeout(r, 600))")
        assert not f.js("!!document.querySelector('[data-name-ask]')"), f"asked with {fields}"


if __name__ == "__main__":
    run("name_ask", journey)

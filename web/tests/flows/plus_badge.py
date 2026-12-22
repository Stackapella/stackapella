"""The Plus badge's switch and early access (docs/plus-value-plan.md, feature 11). Settings' Profile and the share sheet
have the same Show my Plus badge, on by default, for Plus only: off in one is off in the other, and kept. Never on the
free plan, under 18 or behind a hidden profile. Try new features early shows only while a feature is in early access: then
Plus switches it on and sees what's in it with a way to tell us, and a free singer gets the Plus sheet, only when they
press it. With nothing to try, only someone who has it on sees the row, to turn it off. In Spanish too. Against the mock;
FLOW_SKINS=game,serious runs it in both skins. The badge itself is on a shared song's page: share_page_integration.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from help_shots import SESSION, clear_projects, t  # noqa: E402
from part_limit import own_song  # noqa: E402

BADGE = "document.querySelector('[data-plus-badge-row] [role=switch]')"
SHARE_BADGE = "document.querySelector('[role=dialog] [data-share] button[data-share-badge]')"
EARLY = "document.querySelector('[data-early-access] [role=switch]')"
SHEET = "document.querySelector('[data-plus-moment][data-moment=early_access]')"
KEYS = ["mockAccount", "mockPlusBadge", "mockEarlyOn", "mockEarlyAccess", "mockHideProfile"]


def clear(f):
    f.run(f"for (const k of {json.dumps(KEYS)}) sessionStorage.removeItem('stackapella.' + k);")


def settings(f, who, lang="", early=False):
    """Settings, with a feature called new_thing in early access when `early` (none of ours is yet): the server's list has
    it from the start, and the app is told its name once the page is up."""
    names = json.dumps(json.dumps(["new_thing"] if early else []))
    f.run(f"sessionStorage.setItem('stackapella.mockEarlyAccess', {names})")
    # 18 or over, but for `young`: the badge is never offered to anyone else.
    f.run("sessionStorage.removeItem('stackapella.mockAccount')" if who == "young" else "sessionStorage.setItem('stackapella.mockAccount', JSON.stringify({ isAdult: true, birthGiven: true }))")
    f.go(f"/settings?api=mock&scenario=&as={who}{lang}", "document.querySelector('#plan')")
    f.wait("(await import('/js/stores/account.js')).account.config?.earlyAccess !== undefined", what="auth.config's earlyAccess")
    if early:
        f.run("(await import('/js/components/early-access.js')).EARLY_FEATURES.new_thing = 'singingTest.title'; const { account } = await import('/js/stores/account.js'); account.config = { ...account.config };")


def checked(f, which):
    return f.js(f"{which}.getAttribute('aria-checked')") == "true"


def flip(f, which, to, what):
    f.run(f"{which}.click()")
    f.wait(f"{which}?.getAttribute('aria-checked') === '{'true' if to else 'false'}' && !{which}.disabled", what=what)


def journey(f):
    f.go("/settings?api=mock&scenario=&as=plus", "document.querySelector('[data-group=learning]')")
    clear(f)
    # Settings: on by default, off at once, and kept.
    settings(f, "plus")
    f.wait(BADGE, what="Show my Plus badge in Settings")
    assert checked(f, BADGE), "off by default"
    row = f.js("document.querySelector('[data-plus-badge-row]').innerText")
    assert t(f, "badge.title") in row and t(f, "badge.hint") in row, row
    f.run("document.querySelector('[data-plus-badge-row]').scrollIntoView({ block: 'center' })")
    f.no_sideways("Settings' Plus badge")
    f.shot("settings-badge")
    flip(f, BADGE, False, "the badge off")
    f.wait("sessionStorage.getItem('stackapella.mockPlusBadge') === '0'", what="sent to the account")

    # Nothing in early access: nothing said of it.
    assert not f.js("!!document.querySelector('[data-early-access]')"), "early access offered with nothing to try"

    # Share: the same choice, there too.
    clear_projects(f)
    song = own_song(f, 2)
    f.go(f"/p/{song}?api=mock&scenario=&as=plus", "document.querySelector('#app')")
    f.wait(f"{SESSION}.session.parts.length === 2", what="the studio")
    f.run(f"const db = await import('/js/db.js'); const p = await db.get('projects', {json.dumps(song)}); await db.put('projects', {{ ...p, version: Math.max(1, p.version || 0), notSaved: false }});")
    f.go(f"/p/{song}", "document.querySelector('#app header')")
    f.wait(f"{SESSION}.session.parts.length === 2", what="the studio again")
    label = json.dumps(t(f, "share.title"))
    share = f"(document.querySelector('[data-studio-share]')?.getClientRects().length ? document.querySelector('[data-studio-share]') : [...document.querySelectorAll('#app header button')].find((b) => b.getClientRects().length && b.textContent.trim().endsWith({label})))"
    f.wait(share, what="Share")
    f.run(f"{share}.click()")
    f.wait(SHARE_BADGE, what="Show my Plus badge in Share")
    assert not checked(f, SHARE_BADGE), "Settings' choice wasn't kept"
    flip(f, SHARE_BADGE, True, "the badge on again")
    f.wait("sessionStorage.getItem('stackapella.mockPlusBadge') === '1'", what="saved from Share")
    f.no_sideways("Share's Plus badge")
    f.shot("share-badge")
    f.press("Escape")

    # Never where there's no badge to show: the free plan, a hidden profile.
    settings(f, "member")
    assert not f.js(f"!!{BADGE}"), "the badge offered on the free plan"
    f.run("sessionStorage.setItem('stackapella.mockHideProfile', '1')")
    settings(f, "plus")
    assert not f.js(f"!!{BADGE}"), "the badge offered to Anonymous"
    clear(f)

    # A feature in early access: Plus switches it on, and sees what it is and where to tell us.
    settings(f, "plus", early=True)
    f.wait(EARLY, what="Try new features early")
    assert not checked(f, EARLY), "on by default"
    flip(f, EARLY, True, "early access on")
    f.wait("document.querySelector('[data-early-features] [data-early-mark]')", what="the feature, marked")
    assert t(f, "earlyAccess.mark").lower() in f.js("document.querySelector('[data-early-features]').innerText").lower(), "not marked Early access"
    f.run("document.querySelector('[data-early-access]').scrollIntoView({ block: 'center' })")
    f.no_sideways("early access")
    f.shot("early-access")

    # Nothing left to try: still there for someone who has it on, saying so, and gone once it's off.
    settings(f, "plus")
    f.wait(EARLY, what="the way to turn it off")
    assert t(f, "earlyAccess.none") in f.js("document.querySelector('[data-early-access]').innerText"), "promises something"
    f.shot("early-access-none")
    f.run(f"{EARLY}.click()")
    f.wait("!document.querySelector('[data-early-access]')", what="gone once off")

    # The free plan: the Plus sheet when they press it, never before, and Not now leaves it off.
    settings(f, "member", early=True)
    f.wait(EARLY, what="the row on the free plan")
    assert not f.js(f"!!{SHEET}"), "asked for Plus unasked"
    f.run(f"{EARLY}.click()")
    f.wait(SHEET, what="the Plus sheet")
    words = f.js(f"{SHEET}.closest('[role=dialog]').innerText")
    assert t(f, "earlyAccess.plus") in words, words
    f.shot("early-access-sheet")
    not_now = json.dumps(t(f, "common.notNow"))
    f.run(f"[...{SHEET}.querySelectorAll('button')].find((b) => b.textContent.includes({not_now})).click()")
    f.wait(f"!{SHEET}", what="Not now closes it")
    assert not checked(f, EARLY), "on without Plus"

    # In Spanish.
    clear(f)
    settings(f, "plus", "&lang=es")
    assert f.js("document.documentElement.lang") == "es", "in Spanish"
    f.wait(BADGE, what="the badge's row in Spanish")
    assert "insignia" in f.js("document.querySelector('[data-plus-badge-row]').innerText").lower(), "not Spanish"
    f.run("document.querySelector('[data-plus-badge-row]').scrollIntoView({ block: 'center' })")
    f.no_sideways("Settings' Plus badge in Spanish")
    f.shot("es-settings-badge")
    clear(f)


if __name__ == "__main__":
    run("plus_badge", journey)

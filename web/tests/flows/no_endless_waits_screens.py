"""No endless waits, the screens (docs/decisions.md, 2026-12-27): on a connection that takes every question and answers none, each
screen says it couldn't reach Stackapella, with Try again, after one wait; never "not open", "closed", another screen or Loading for
ever. Once the line is back, Try again opens it. The limit (15 s of silence, js/silence.js) is shortened here.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

LIMIT = 1200
# Nothing is answered from here on. `config`: the settings weren't in yet either (an app just opened on a dead line). It's waited for (`await`), and what was
# asked before is answered first: a screen opened while the settings were still there, or a read of them that came in late, rightly believed them ("not
# open", or Home, 2026-12-28).
SILENT = """await (async () => {
    const { useTransport } = await import('/js/api.js');
    const { QUIET } = await import('/js/silence.js');
    const { account } = await import('/js/stores/account.js');
    const { ideas } = await import('/js/stores/ideas.js');
    QUIET.question = QUIET.outside = %d;
    window.__held = [];
    useTransport((url, init) => { window.__held.push(init.operation); return new Promise(() => {}); });
    await new Promise((resolve) => setTimeout(resolve, 600));
    if (%s) { account.config = null; ideas.open = null; }
})()"""
BACK = """(async () => {
    const { useTransport } = await import('/js/api.js');
    Object.assign((await import('/js/silence.js')).QUIET, { question: 15_000, outside: 65_000 }); // an answer takes its time on a busy Mac
    useTransport((await import('/js/api-mock.js')).mockFetch);
})()"""
GO = "(async () => (await import('/js/router.js')).navigate('%s'))()"
AGAIN = "[...document.querySelectorAll('#main button')].find((b) => b.getClientRects().length && b.textContent.trim() === %s)"

# The address, who's here, whether the settings are missing too, and what stands there once the line is back.
SCREENS = [
    ("/ideas", "member", True, "document.querySelector('[data-ideas-controls]')"),
    ("/requests", "admin", True, "document.querySelector('[data-requests-list], [data-requests-empty]')"),
    ("/voices", "member", True, "document.querySelector('[data-voices-off], [data-voices-join], [data-voices-split]')"),
    ("/t/silent-night/choir", "member", True, "!document.querySelector('[data-choir-off=offline]') && document.querySelector('#main h1')"),
    ("/choir/join/tok-2", "member", True, "document.querySelector('[data-join]') || document.querySelector('[data-choir-agree]')"),
    ("/away", "member", True, "!document.querySelector('[data-away-lost]') && document.querySelector('#main h1')"),
    ("/challenge/demo-token", "member", False, "document.querySelector('[data-challenge-accept]')"),
    ("/t/silent-night", "member", False, "!document.querySelector('[data-loading-block]') && document.querySelector('#main h1')"),
    ("/t/silent-night/sheet", "member", False, "document.querySelector('[data-print-system]')"),
    ("/rehearse/silent-night/alto", "member", False, "document.querySelector('[data-rehearse-title]')"),
    ("/record", "member", False, "!document.querySelector('#main [data-loading-block]') && document.querySelector('#main h1')"),
    ("/groups", "plus", False, "document.querySelector('#main a[href^=\"/groups/\"]')"),
    ("/storage", "member", False, "document.querySelector('[data-storage-hero] .text-3xl')"),
    ("/settings/reminders", "member", False, "document.querySelector('#main [role=switch]')"),
    ("/invite/Pq4Rt7Vb2Nx9", "signedOut", False, "document.querySelector('[data-guest]')"),
    ("/choir/Hk3nB8vQ2pL7sD5wR9tY1cX4", "member", False, "!document.querySelector('[data-link-retry]') && document.querySelector('#main h1')"),
]


def journey(f):
    f.expected_errors.append("beta.me.show: 0 offline")  # My recordings says in the console what couldn't be asked
    for path, who, config, after in SCREENS:
        f.go(f"/settings?api=mock&scenario=&as={who}", "document.querySelector('#main h1')")
        # An invite to sing in a friend's AI choir is answered only where the choir is on (js/api-mock.js).
        choir = "1" if path.startswith("/choir/join/") else ""
        f.run(f"sessionStorage.setItem('stackapella.mockOwnChoir', '{choir}'); sessionStorage.setItem('stackapella.mockTogether', '{choir}')")
        again = AGAIN % f.js("(async () => JSON.stringify((await import('/js/i18n.js')).t('common.tryAgain')))()")
        f.wait("(async () => { const { account } = await import('/js/stores/account.js'); return account.loaded && account.config && !account.configStale; })()", what="the settings are in")
        f.run(SILENT % (LIMIT, "true" if config else "false"))
        f.run(GO % path)
        # One wait, not one for each thing asked: the questions that hang are asked together.
        f.wait(again, timeout=15, what=f"{path}: Try again")
        assert f.js("location.pathname") == path, f"{path}: sent to {f.js('location.pathname')}"
        assert f.js("window.__held.length") > 0, f"{path}: nothing was asked"
        f.shot("lost" + path.split("?")[0].replace("/", "-"))
        f.run(BACK)
        f.run(f"{again}.click()")
        f.wait(after, timeout=20, what=f"{path}: open once the line is back")


if __name__ == "__main__":
    run("no_endless_waits_screens", journey)

"""The Plus page sells what someone came for, and paying can't fail silently (2026-12-07), against the mock. From a learning
track, tracks lead, the line says why, and the opening and Checkout both say `track`; each other way in leads with its own
point, four at most. In the installed app, a Stripe window that doesn't open leaves Continue to payment in the button's
place, focused; one that opens leaves it too; another choice brings the button back. The same for Manage, a choir plan and a
class licence. Stripe's error is said with the button ready again; prices that don't load offer Try again. Back from
Checkout unpaid, the price is there at once; from Confirming your payment there's a way to it; and if that Checkout was
paid after all, it's confirming again, never a second. A browser tab goes to Stripe itself, with no link.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

PLAN = "(await import('/js/stores/plan.js'))"
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
POINTS = "[...document.querySelectorAll('[data-plus-point]')].map((li) => li.dataset.plusPoint)"
BUY = "document.querySelector('[aria-labelledby=price-heading] button.btn-lg')"
LINK = "document.querySelector('[data-stripe-link]')"
GO = "document.querySelector('[data-stripe-go]')"
# As production is: tracks, the AI choir, teaming up and choir plans all on.
LIVE = """const { account, loadAuthConfig } = await import('/js/stores/account.js'); await loadAuthConfig();
    Object.assign(account.config, { tracksPlus: true, ownChoir: true, choirSeats: true }); const { teams } = await import('/js/teams.js'); teams.on = true; teams.private = true;"""
# The installed app, as iOS says it, from the next page on; its windows as the flow sets them (window.stripeWindow).
INSTALLED = """Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
    window.stripeOpens = []; window.stripeWindow = null; window.open = (...args) => { window.stripeOpens.push(args); return window.stripeWindow; };"""


def t(f, key, values=None):
    return f.js(f"(await import('/js/i18n.js')).t({json.dumps(key)}, {json.dumps(values or {})})")


def plus(f, query, who="member"):
    f.go(f"/plus?api=mock&scenario=&as={who}{query}", "document.querySelector('h1')")
    f.wait("(await import('/js/stores/account.js')).account.loaded && (await import('/js/stores/plan.js')).plan.loaded", what="the account and its plan")
    f.run(LIVE)


def buyable(f):
    f.wait(f"{BUY} && !{BUY}.disabled && {PLAN}.plan.prices", what="Get Plus, ready")


def in_view(f, what):
    f.run(f"{what}.scrollIntoView({{ block: 'center' }})")


def journey(f):
    # From a learning track: why, tracks first, then the rest in the site's order (unlimited parts leading them while
    # part_limit is on, then grid videos).
    plus(f, "&from=track")
    f.wait(f"{POINTS}.join() === 'tracks,parts,video,choir'", what="tracks, unlimited parts, grid videos, the AI choir")
    f.wait_text(t(f, "plus.moment.track"))
    f.no_sideways("the Plus page from a track")
    assert f.js("document.querySelectorAll('table tbody th[colspan]').length") == 0, "a group's heading in Only differences, its one group"
    f.shot("from-track")
    sent = f.js(SENT)
    assert sent.count("plus_page_shown:track") == 1, sent
    buyable(f)
    # A browser tab goes to Stripe itself, its Checkout from `track`; here the going is caught.
    f.run(f"window.went = null; {PLAN}.stripe.open = (url) => {{ window.went = url; return 'here'; }}; globalThis.mockBodies = [];")
    f.run(f"{BUY}.click()")
    f.wait("window.went?.startsWith('https://checkout.stripe.com/')", what="Stripe's page, in the tab")
    body = f.js("JSON.parse(JSON.stringify((globalThis.mockBodies ?? []).find((b) => b.operation === 'billing.checkout')?.body ?? null))")
    assert body["moment"] == "track", body
    assert not f.js(f"!!{LINK}"), "a link in a browser tab"

    # Every other way in: its own point leads, four at most, and the opening says where from.
    # With nothing to lead, unlimited parts leads (part_limit on, as in production).
    for came, lead in (("settings", "parts"), ("pricing-table", "parts"), ("choir_first", "choir"), ("choir_song", "choir"), ("invite_friend", "together"), ("mix_download", "mixes"), ("stems", "stems"), ("storage_limit", "storage"), ("private_shared", "private"), ("course_end", "tracks"), ("part_limit", "parts"), ("video_hd", "video"), ("video_mark", "video"), ("away", "parts"), ("nonsense", "parts"), ("", "parts")):
        plus(f, f"&from={came}" if came else "")
        f.wait(f"{POINTS}[0] === {json.dumps(lead)}", what=f"{lead} first, from {came or 'nowhere'}")
        points = f.js(POINTS)
        if came == "storage_limit":
            assert t(f, "plus.page.storageFiles") in f.js("document.querySelector('[data-plus-point=storage]').textContent"), "each part's files, with the storage"
        assert len(points) == 4 and len(set(points)) == 4, (came, points)
        said = {"nonsense": "other", "": "direct"}.get(came, came)
        assert f"plus_page_shown:{said}" in f.js(SENT), (came, f.js(SENT))
        assert f.js("!!document.querySelector('[data-plus-line]')") == (came not in ("settings", "pricing-table", "nonsense", "")), f"the line at the top, from {came}"
    # From a flight of Fly the Song: its own tile first with the grid video's away, and its rows lead the table, the first
    # video free; from anywhere else the rows are there and the tile isn't. With flights not shared, neither.
    plus(f, "&from=track")
    f.run("(await import('/js/stores/account.js')).account.config.flightShares = true")
    f.wait(f"document.querySelector('[data-plus-table]').textContent.includes({json.dumps(t(f, 'plus.row.flightVideo'))})", what="a flight's video in the table")
    assert "flights" not in f.js(POINTS), f.js(POINTS)
    for came in ("flight_friends", "video_flight"):
        plus(f, f"&from={came}")
        f.run("(await import('/js/stores/account.js')).account.config.flightShares = true")
        f.wait(f"{POINTS}[0] === 'flights'", what=f"Fly the Song first, from {came}")
        points = f.js(POINTS)
        assert len(points) == 4 and "video" not in points, points
        rows = f.js("[...document.querySelectorAll('[data-plus-table] tbody tr')].slice(0, 2).map((r) => [...r.children].map((c) => (c.tagName === 'TH' ? c.firstChild : c).textContent.trim()))")
        assert rows == [[t(f, "plus.row.flightVideo"), t(f, "plus.free.flightVideo"), t(f, "plus.plus.flightVideo")], [t(f, "plus.row.flightFriends"), t(f, "plus.notIncluded"), t(f, "plus.yes")]], rows
        assert f"plus_page_shown:{came}" in f.js(SENT), f.js(SENT)
    f.no_sideways("the Plus page from a flight")
    f.shot("from-flight")
    # A phone shows neither the tile nor the table's first rows without a scroll: each from its top.
    f.run("document.querySelector('[data-plus-point=flights]').scrollIntoView({ block: 'start' })")
    f.shot("from-flight-tile")
    f.run("document.querySelector('[data-plus-table]').scrollIntoView({ block: 'start' })")
    f.shot("from-flight-table")
    f.run("(await import('/js/stores/account.js')).account.config.flightShares = false")
    f.wait(f"!{POINTS}.includes('flights') && !document.querySelector('[data-plus-table]').textContent.includes({json.dumps(t(f, 'plus.row.flightVideo'))})", what="nothing of a flight while they aren't shared")
    # Back on Plus, the way on is named: their flight.
    f.run("sessionStorage.setItem('stackapella.plus.next', JSON.stringify({ path: '/fly-the-song?flown=x&share=1', from: 'video_flight' }))")
    plus(f, "&from=settings", "plus")
    f.wait(f"document.querySelector('[data-plus-next]')?.textContent.trim() === {json.dumps(t(f, 'plus.next.flight'))}", what="Back to your flight")
    gap = f.js("(() => { const [a, b] = [...document.querySelector('[data-plus-next]').parentElement.children].map((e) => e.getBoundingClientRect()); return Math.max(b.left - a.right, b.top - a.bottom); })()")
    assert gap >= 8, f"Back to your flight and Manage your plan are {gap} px apart"
    f.shot("back-to-flight")
    f.run("sessionStorage.removeItem('stackapella.plus.next')")
    # Someone on Plus isn't a sale to count.
    plus(f, "&from=settings", "plus")
    assert not [k for k in f.js(SENT) if k.startswith("plus_page_shown")], f.js(SENT)

    # Stripe's error: said, with the button ready again, and the next try goes through.
    plus(f, "&from=track")
    buyable(f)
    f.run("""const { api, ApiError } = await import('/js/api.js'); const real = api.billing.checkout; window.tries = 0;
        api.billing.checkout = (body) => (window.tries++ ? real(body) : Promise.reject(new ApiError({ status: 500, code: 'server_error', operation: 'billing.checkout' })));""")
    f.run(f"window.went = null; {PLAN}.stripe.open = (url) => {{ window.went = url; return 'here'; }};")
    f.run(f"{BUY}.click()")
    f.wait(f"document.querySelector('[role=alert]')?.textContent.includes({json.dumps(t(f, 'plus.failed'))})", what="Stripe's error, said")
    assert f.js(f"!{BUY}.disabled") and f.js("window.went") is None
    in_view(f, BUY)
    f.shot("stripe-error")
    f.run(f"{BUY}.click()")
    f.wait("window.went", what="the next try, through")

    # The prices not loading: Try again, which works.
    f.run(f"const p = {PLAN}; p.plan.prices = null; const {{ api }} = await import('/js/api.js'); const real = api.billing.prices; window.priceTries = 0; api.billing.prices = () => (window.priceTries++ ? real() : Promise.reject(new Error('down'))); const {{ navigate }} = await import('/js/router.js'); navigate('/settings'); await new Promise((r) => setTimeout(r, 300)); navigate('/plus?from=settings');")
    f.wait("document.querySelector('[data-plus-retry]') && !document.querySelector('[data-plus-retry]').disabled", what="Try again, for the prices")
    f.run("document.querySelector('[data-plus-retry]').click()")
    buyable(f)
    assert not f.js("!!document.querySelector('[role=alert]')"), "the error still said"

    # Back from Checkout unpaid: the price at once, though the server still says pending.
    pending = f"{PLAN}.plan.billing = {{ plan: 'free', status: 'pending', subscription: null }}"
    quiet = "const { api } = await import('/js/api.js'); api.billing.show = () => Promise.resolve({ data: { plan: 'free', status: 'pending', subscription: null } });"
    plus(f, "&checkout=cancelled")
    f.run(quiet + pending)
    buyable(f)
    assert t(f, "plus.status.pending") not in f.js("document.body.innerText"), "confirming a payment they cancelled"
    # Any other way back: confirming, with a way to the price; paid after all, it's confirming again, never a second.
    plus(f, "&from=track")
    f.run(quiet + pending)
    f.wait("document.querySelector('[data-plus-unpaid]')", what="Confirming, with a way back to the prices")
    in_view(f, "document.querySelector('[data-plus-unpaid]')")
    f.shot("confirming")
    f.run("document.querySelector('[data-plus-unpaid]').click()")
    buyable(f)
    f.run("const { api, ApiError } = await import('/js/api.js'); api.billing.checkout = () => Promise.reject(new ApiError({ status: 409, code: 'checkout_pending', operation: 'billing.checkout' }));")
    f.run(f"{BUY}.click()")
    f.wait("document.querySelector('[data-plus-unpaid]')", what="confirming the one that was paid")

    # The installed app, its window refused: Continue to payment in the button's place, focused, a link to Stripe.
    installed = f.chrome.send("Page.addScriptToEvaluateOnNewDocument", {"source": INSTALLED})["identifier"]
    plus(f, "&from=track")
    buyable(f)
    f.run(f"{BUY}.click()")
    f.wait(f"{LINK} && document.activeElement === {GO}", what="Continue to payment, focused")
    assert f.js("window.stripeOpens.length === 1 && window.stripeOpens[0][2] === undefined"), "opened once, with no noopener (it always answers null)"
    assert f.js(f"{GO}.href.startsWith('https://checkout.stripe.com/') && {GO}.target === '_blank' && {GO}.rel === 'noopener'")
    assert f.js(f"{GO}.textContent.trim()") == t(f, "plus.pay.toPayment")
    assert t(f, "plus.pay.ready") in f.js(f"{LINK}.textContent") and not f.js(f"!!{BUY}"), "the link in the button's place"
    assert "checkout_open:blocked" in f.js(SENT), f.js(SENT)
    # The server's pending never hides the link.
    f.run(quiet + pending)
    f.js("new Promise((r) => setTimeout(r, 300))")
    assert f.js(f"!!{LINK}"), "the link hidden by Confirming"
    f.no_sideways("Continue to payment")
    in_view(f, GO)
    f.shot("continue-to-payment")
    f.run(f"{GO}.addEventListener('click', (e) => e.preventDefault()); {GO}.click()")
    f.wait(f"{LINK}.textContent.includes({json.dumps(t(f, 'plus.pay.opened'))})", what="it says it opened")
    assert "checkout_open:link" in f.js(SENT), f.js(SENT)
    # Monthly instead: another Checkout, so the button again.
    f.run("document.querySelector('input[type=radio][value=month]').click()")
    f.wait(f"{BUY} && !{LINK}", what="the button again")
    # A window that opens: the link stays, for one that wasn't seen; its opener is cut.
    f.run("window.stripeWindow = { opener: window };")
    f.run(f"{BUY}.click()")
    f.wait(f"{LINK}?.textContent.includes({json.dumps(t(f, 'plus.pay.opened'))})", what="opened, with the link")
    assert f.js("window.stripeWindow.opener") is None

    # Manage, refused: Continue to billing. A failure says billing, not Checkout.
    plus(f, "", "plus")
    f.click_t("plus.manage")
    f.wait(f"{LINK} && {GO}.textContent.trim() === {json.dumps(t(f, 'plus.pay.toBilling'))}", what="Continue to billing")
    f.run("const { api, ApiError } = await import('/js/api.js'); api.billing.portal = () => Promise.reject(new ApiError({ status: 500, code: 'server_error', operation: 'billing.portal' }));")
    f.click_t("plus.manage")
    f.wait_text(t(f, "plus.pay.billingFailed"))

    # A choir plan's card, refused: the link in its place, gone with another plan.
    f.run("sessionStorage.setItem('stackapella.mockAccount', JSON.stringify({ isAdult: true })); sessionStorage.setItem('stackapella.mockChoirSeats', '1'); sessionStorage.setItem('stackapella.mockPlan', JSON.stringify({ state: 'trial' }));")
    f.go("/groups/Gp4rQs?plan=1&api=mock&scenario=&as=plus", "document.querySelector('[data-plan-sheet] [data-plan-card]')")
    f.wait("!document.querySelector('[data-plan-card]').disabled", what="Pay by card, ready")
    f.run("document.querySelector('[data-plan-card]').click()")
    f.wait(f"document.querySelector('[data-plan-sheet] [data-stripe-go]') && !document.querySelector('[data-plan-card]')", what="Continue to payment, for the choir plan")
    in_view(f, GO)
    f.shot("choir-plan-continue")
    f.run("document.querySelector('[data-plan-option=choir_60]').click()")
    f.wait("document.querySelector('[data-plan-card]') && !document.querySelector('[data-stripe-link]')", what="Pay by card again")
    f.run("sessionStorage.removeItem('stackapella.mockChoirSeats'); sessionStorage.removeItem('stackapella.mockPlan'); sessionStorage.removeItem('stackapella.mockAccount');")
    f.chrome.send("Page.removeScriptToEvaluateOnNewDocument", {"identifier": installed})


if __name__ == "__main__":
    run("plus_pay", journey)

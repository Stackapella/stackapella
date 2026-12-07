"""The class licence (docs/class-license-plan.md), on the contract's examples with `schools` and `classLicense` on: a
teacher's class codes page shows their licence, its renewal and their student places, with Billing for a card licence;
Buy a class licence opens a sheet in their currency; Pay by card goes to Stripe's Checkout; Pay by invoice sends the
billing fields and says the invoice is on its way; back from Checkout the page waits for the new licence and says so;
a teacher not yet approved is told why there's no Buy; a refusal is said plainly. Counted class_license_shown and
class_license_tap:card|invoice. Accessibility: first_week_a11y's check, the sheet open.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_a11y import check  # noqa: E402
from school_classes import ADULT, ANSWER, go_in_app, schools_on, t  # noqa: E402

PANEL = "document.querySelector('[data-licences]')"
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
EXAMPLE = json.loads((Path(__file__).parents[3] / "contract/examples/school.licenses.list.200.json").read_text())["data"]


def licences_on(f):
    """schools and classLicense on, the teacher an adult."""
    schools_on(f, " account.config = { ...account.config, classLicense: true };")
    f.run(ADULT)


def open_page(f, path="/settings/classes"):
    go_in_app(f, path)
    f.wait(f"{PANEL} && {PANEL}.querySelector('[data-licence-places]')", what="the licences and places")


def journey(f):
    f.go("/?api=mock&scenario=&as=member", "document.querySelector('#app header')")
    licences_on(f)
    open_page(f)
    # What they hold: the licence, when it renews, their places, and Billing (a card licence's way to cancel).
    said = f.js(f"{PANEL}.textContent")
    assert t(f, "school.licence.item", {"seats": 60}) in said, said
    assert "95" in f.js(f"{PANEL}.querySelector('[data-licence-places]').textContent") and "210" in said, said
    assert f.js(f"!!{PANEL}.querySelector('[data-licence-billing]')"), "no Billing for a card licence"
    f.wait(f"{SENT}.then((k) => k.includes('class_license_shown'))", what="the panel counted shown")
    f.run(f"{PANEL}.scrollIntoView({{ block: 'center' }})")
    f.shot("panel")

    # Buy: the price in a currency, Pay by card to Checkout, the licences held kept for the return.
    f.run("window.opened = []; (await import('/js/stores/plan.js')).stripe.open = (url) => window.opened.push(url);")
    f.run(f"{PANEL}.querySelector('[data-licence-buy]').click()")
    f.wait("document.querySelector('[data-licence-sheet] [data-licence-card]') && !document.querySelector('[data-licence-card]').disabled", what="the sheet, ready")
    assert f.js("document.querySelectorAll('[data-licence-currency]').length") == 3, "three currencies"
    assert f.js("document.querySelectorAll('[data-licence-currency][aria-checked=true]').length") == 1, "one currency chosen"
    f.shot("sheet")
    failures = []
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, "class-licence-sheet", failures)  # its Escape closes the sheet
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})
    assert not failures, "\n".join(failures)
    f.run(f"{PANEL}.querySelector('[data-licence-buy]').click()")
    f.wait("document.querySelector('[data-licence-card]') && !document.querySelector('[data-licence-card]').disabled", what="the sheet again")
    f.run("document.querySelector('[data-licence-card]').click()")
    f.wait("window.opened.length === 1", what="Stripe's Checkout")
    assert f.js("sessionStorage.getItem('stackapella.licenceHeld')") == "1", "the licences held not kept for the return"
    f.wait(f"{SENT}.then((k) => k.includes('class_license_tap:card'))", what="card counted")

    # In the installed app, Stripe's window refused: Continue to payment in the button's place, gone with another currency.
    f.run("(await import('/js/stores/plan.js')).stripe.open = () => 'blocked'; document.querySelector('[data-licence-card]').click()")
    f.wait("document.querySelector('[data-licence-sheet] [data-stripe-go]') && !document.querySelector('[data-licence-card]')", what="Continue to payment")
    f.run("document.querySelector('[data-licence-currency][aria-checked=false]').click()")
    f.wait("document.querySelector('[data-licence-card]') && !document.querySelector('[data-stripe-go]')", what="Pay by card again")

    # By invoice: the billing fields, sent as school.licenses.invoice takes them, then said.
    f.run("document.querySelector('[data-licence-invoice]').click()")
    f.wait("document.querySelector('[data-licence-invoice-form] [data-plan-billing-email]')", what="the invoice's fields")
    f.run("""const set = (sel, v) => { const el = document.querySelector(sel); el.value = v; el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input')); };
        set('[data-plan-organisation]', 'Hillside School'); set('[data-plan-country]', 'GB'); set('[data-plan-po]', 'PO-42');""")
    f.shot("invoice")
    f.run("globalThis.mockBodies = [];")
    f.run("document.querySelector('[data-licence-invoice-send]').click()")
    f.wait("!document.querySelector('[data-licence-sheet]')", what="the sheet closed once sent")
    body = f.js("JSON.parse(JSON.stringify((globalThis.mockBodies ?? []).find((b) => b.operation === 'school.licenses.invoice')?.body ?? null))")
    assert body and body["organisation"] == "Hillside School" and body["po"] == "PO-42" and body["billingAddress"]["country"] == "GB" and body["billingEmail"], body
    f.wait(f"{SENT}.then((k) => k.includes('class_license_tap:invoice'))", what="invoice counted")

    # Back from Checkout: the page reads the list until it holds one more licence, then says so.
    second = {**EXAMPLE["licences"][0], "id": 8, "createdAt": "2026-12-03T11:00:00Z"}
    f.run("sessionStorage.setItem('stackapella.licenceHeld', '1');")
    f.run(ANSWER % json.dumps({"school.licenses.list": {"data": EXAMPLE}}))
    go_in_app(f, "/settings")  # off the page first: Checkout's return is a fresh load of it
    f.wait("location.pathname === '/settings'", what="Settings")
    f.run("history.pushState(null, '', '/settings/classes?licence=bought'); dispatchEvent(new PopStateEvent('popstate'));")
    f.wait(f"{PANEL} && {PANEL}.querySelector('[data-licence-waiting]')", what="waiting for the new licence")
    f.run(f"window.answers['school.licenses.list'] = {{ data: {json.dumps({**EXAMPLE, 'licences': [EXAMPLE['licences'][0], second], 'holding': 2, 'seatAllowance': 270, 'licensedSeats': 120})} }};")
    f.wait(f"!{PANEL}.querySelector('[data-licence-waiting]') && {PANEL}.querySelectorAll('[data-licence]').length === 2", timeout=20, what="the new licence")
    f.wait_text(t(f, "school.licence.bought", {"seats": 60}))
    assert f.js("location.search") == "", "the ?licence= left in the address"

    # Not approved yet: no Buy, and why.
    f.run(f"window.answers['school.licenses.list'] = {{ data: {json.dumps({**EXAMPLE, 'licences': [], 'holding': 0, 'approved': False})} }};")
    go_in_app(f, "/settings")
    open_page(f)
    f.wait(f"{PANEL}.querySelector('[data-licence-not-approved]') && !{PANEL}.querySelector('[data-licence-buy]')", what="why there's no Buy")

    # A refusal, said plainly: buying paused until Stripe is set up.
    f.go("/settings/classes?api=mock&scenario=school.licenses.checkout:paused&as=member", "document.querySelector('#app header')")
    licences_on(f)
    open_page(f)
    f.run(f"{PANEL}.querySelector('[data-licence-buy]').click()")
    f.wait("document.querySelector('[data-licence-card]') && !document.querySelector('[data-licence-card]').disabled", what="the sheet")
    f.run("document.querySelector('[data-licence-card]').click()")
    f.wait(f"document.querySelector('[data-licence-sheet] [role=alert]')?.textContent.includes({json.dumps(t(f, 'school.licence.refused.paused'))})", what="the refusal said")


if __name__ == "__main__":
    run("class_licence", journey)

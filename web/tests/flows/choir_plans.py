"""Choir plans, the app's side (docs/plus-sales-plan.md sections 1 and 5; behind choir_seats), against the mock:
- A director in the trial sees the plan card: free until its date, why that date, the singers, and Choose a plan.
- The day after the rehearsal the server says a sheet is due: "Keep your choir going" opens by itself once, with the
  two plans and their prices, the plan that fits picked, card first and invoice beside it; Not now closes it and it
  doesn't come back. In the last 3 days it's "Your free trial ends <date>", counted by its surface.
- Pay by invoice asks for the billing email (a PO optional), then the plan shows invoiced.
- Pay by card goes to Checkout and back, where the card waits for Stripe's webhook and shows the plan; Choir 25 moves
  to Choir 60 after a styled confirmation (never a browser dialog).
- In the EU, EEA and UK, the start-now consent is ticked before paying.
- Paused: what it means, and a trial used with another group says which.
- Start a group (plus_teams on) asks for no Plus and says the trial, one a director, and both plans.
- The trial is said where it's set: the card's Set the rehearsal date opens the rehearsal sheet, which says what the
  date does to the trial, then the date it ends once set. The trial's sheets aren't held back by Plus's daily ask.
- An unconfirmed email sees Confirm your email to pay, with the link sent again, in place of the buttons.
- More than 60 singers links to Contact us on the choir plan topic.
- A member of a paused choir sees one calm line and its own song paused, the library song still opens, nothing to buy;
  so does one the server refuses. Joining a full choir says so plainly.
- In Spanish the card says it in Spanish. Switched off, none of it shows and Start a group is Plus's, as before.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from first_week_a11y import check  # noqa: E402

I18N = "(await import('/js/i18n.js'))"
GROUP = "/groups/Gp4rQs?api=mock&scenario=&as=plus"
CARD = "document.querySelector('[data-plan]')"
SHEET = "document.querySelector('[data-plan-sheet]')"
# Teaming up is Plus only while plus_teams is on (the mock's auth.config keeps it off): on in the page, as together_plus does.
TEAMS_ON = "await (await import('/js/stores/account.js')).loadAuthConfig(); (await import('/js/teams.js')).teams.on = true"
# What this page would have counted (usage.js keeps each batch for the flows), sent now.
SENT = "(async () => { (await import('/js/usage.js')).send(); return (globalThis.countsSent ?? []).flatMap((b) => b.events.map((e) => e.kind)); })()"
CHECKOUT = "(await import('/js/stores/plan.js')).stripe.open = (url) => location.assign(url);"



def checked(f, screen, failures):
    """first_week_a11y's check under prefers-reduced-motion, as new_screens_a11y runs it; then motion as before."""
    f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": "reduce"}]})
    try:
        check(f, screen, failures)
    finally:
        f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-reduced-motion", "value": ""}]})

def t(f, key, values=None):
    return f.js(f"{I18N}.t({json.dumps(key)}, {json.dumps(values or {})})")


def state(f, value):
    """Where the mock's plan stands for this tab; the asks ledger and the sheets shown on this device cleared."""
    f.run(f"sessionStorage.setItem('stackapella.mockPlan', JSON.stringify({json.dumps(value)})); Object.keys(localStorage).filter((k) => k.startsWith('stackapella.planOffer.') || k.startsWith('stackapella.asks')).forEach((k) => localStorage.removeItem(k));")


def status(f, want):
    f.wait(f"{CARD}?.dataset.planStatus === {json.dumps(want)}", what=f"the plan card, {want}")


def text(f, selector):
    return f.js(f"document.querySelector({json.dumps(selector)})?.textContent.trim() ?? ''")


def shot(f, name):
    """A shot with the toasts that came before it cleared (each said in its own step)."""
    f.run("(await import('/js/components/ui.js')).toasts.list = []")
    f.shot(name)


def press(f, selector):
    f.run(f"document.querySelector({json.dumps(selector)}).click()")


def usd(f, dollars):
    return f.js(f"{I18N}.formatNumber({dollars}, {{ style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }})")


def typed(f, selector, value):
    f.run(f"const e = document.querySelector({json.dumps(selector)}); e.value = {json.dumps(value)}; e.dispatchEvent(new Event('input'));")


def journey(f):
    failures = []  # accessibility (first_week_a11y's check: names, AA contrast in every theme, focus, 44 px, Escape, reflow)
    f.go(GROUP, "document.querySelector('h1')")
    f.run("sessionStorage.setItem('stackapella.mockAccount', JSON.stringify({ isAdult: true })); sessionStorage.setItem('stackapella.mockChoirSeats', '1');")

    # The trial: free until its date, why, the singers, and a quiet way to the plans; nothing pushed yet.
    state(f, {"state": "trial"})
    f.go(GROUP, "document.querySelector('[data-plan]')")
    status(f, "trial")
    assert text(f, "[data-plan-trial]").startswith(t(f, "groups.plan.trialUntil", {"date": "~"}).split("~")[0]), text(f, "[data-plan-trial]")
    assert text(f, "[data-plan-used]") == t(f, "groups.plan.singers", {"count": 2}), text(f, "[data-plan-used]")
    # The one reminder said up front: three days before the trial's end (the UX review, "help them say yes" 5).
    assert text(f, "[data-plan-remind]").startswith(t(f, "groups.plan.remindOn", {"date": "~"}).split("~")[0]), text(f, "[data-plan-remind]")
    f.js("new Promise((r) => setTimeout(r, 500))")
    assert not f.js(f"!!{SHEET}"), "no sheet before the rehearsal"
    f.run(f"{CARD}.scrollIntoView({{ block: 'start' }})")
    shot(f, "trial")
    checked(f, "plans-trial", failures)
    # Set the rehearsal date, from the card: the rehearsal sheet, saying what the date does to the trial.
    press(f, "[data-plan-set-rehearsal]")
    f.wait("document.querySelector('[data-rehearsal-form] [data-rehearsal-trial]')", what="the rehearsal sheet, from the card")
    assert text(f, "[data-rehearsal-trial]") == t(f, "groups.rehearsal.trial"), text(f, "[data-rehearsal-trial]")
    shot(f, "rehearsal-trial")
    checked(f, "plans-rehearsal-sheet", failures)  # its Escape closes the sheet
    f.wait("!document.querySelector('[data-rehearsal-form]')", what="the rehearsal sheet closed")
    # The trial's ending email (?plan=1&ref=trial-email): the plans' sheet opens at once, and the address is left clean.
    f.go(GROUP.replace("?", "?plan=1&ref=trial-email&"), "document.querySelector('[data-plan-sheet] [data-plan-option]')")
    f.wait("!new URLSearchParams(location.search).has('plan')", what="the address without plan=1")

    # The day after the rehearsal: Keep your choir going, by itself, once; both plans with their prices, Choir 25 picked.
    state(f, {"state": "rehearsal"})
    # Plus's high-intent ask already seen today: a billing notice for their own choir still shows (fix 10).
    f.run("(await import('/js/asks.js')).askSeen('plus_high')")
    f.go(GROUP, "document.querySelector('[data-plan-sheet] [data-plan-option]')")
    assert f.js(f"{SHEET}.dataset.planSurface") == "trial_rehearsal"
    assert t(f, "groups.plan.keepTitle") in f.js(f"{SHEET}.closest('[role=dialog]').textContent")
    f.wait("document.querySelectorAll('[data-plan-option] [data-plan-price]').length === 2", what="the two prices")
    prices = f.js("[...document.querySelectorAll('[data-plan-option] [data-plan-price]')].map((p) => p.textContent.trim())")
    assert prices == [t(f, "groups.plan.perYear", {"price": usd(f, 149)}), t(f, "groups.plan.perYear", {"price": usd(f, 249)})], prices
    f.wait("document.querySelector('[data-plan-option=choir_25]').getAttribute('aria-checked') === 'true'", what="the plan that fits, picked")
    assert "plan_offer_shown:trial_rehearsal" in f.js(SENT), "counted by its surface"
    shot(f, "sheet-rehearsal")
    press(f, "[data-plan-not-now]")
    f.wait(f"!{SHEET}", what="Not now")
    f.go(GROUP, "document.querySelector('[data-plan]')")
    f.js("new Promise((r) => setTimeout(r, 600))")
    assert not f.js(f"!!{SHEET}"), "once: not again after Not now"
    # The rehearsal set the end: the card has no Set the rehearsal date, and its sheet says the date the trial ends.
    assert not f.js("!!document.querySelector('[data-plan-set-rehearsal]')"), "Set the rehearsal date once it's set"
    press(f, "[data-rehearsal-row]")
    f.wait("document.querySelector('[data-rehearsal-trial]')", what="the trial's end in the rehearsal sheet")
    assert text(f, "[data-rehearsal-trial]").startswith(t(f, "groups.rehearsal.trialSet", {"date": "~"}).split("~")[0]), text(f, "[data-rehearsal-trial]")

    # The last 3 days: the trial's end, by itself; paid by invoice: the billing email (its own error first), a PO.
    state(f, {"state": "ending"})
    f.go(GROUP, "document.querySelector('[data-plan-sheet] [data-plan-option]')")
    assert f.js(f"{SHEET}.dataset.planSurface") == "trial_end"
    assert t(f, "groups.plan.endTitle", {"date": "~"}).split("~")[0] in f.js(f"{SHEET}.closest('[role=dialog]').textContent")
    # Under 49 hours from the trial's end, a plan chosen now starts its year today (contract/api.md, "Choosing a plan in the trial").
    assert text(f, "[data-plan-year-starts]") == t(f, "groups.plan.startsToday"), text(f, "[data-plan-year-starts]")
    assert text(f, "[data-plan-director-plus]") == t(f, "groups.plan.directorPlus"), "the director's own Plus, said on the sheet"
    # What the plan buys, above the plans, and how it renews and is cancelled, under the buttons.
    assert f.js("[...document.querySelectorAll('[data-plan-buys] li')].map((l) => l.textContent.trim())") == [t(f, "groups.plan." + k) for k in ("buysPractice", "buysSee", "buysTracks")]
    assert text(f, "[data-plan-renews]") == t(f, "groups.plan.renews"), text(f, "[data-plan-renews]")
    # What Not now means sits beside it, and the short lead keeps Pay by card above the fold on a phone (the UX second look).
    assert text(f, "[data-plan-end-pause]") == t(f, "groups.plan.pausedLead"), text(f, "[data-plan-end-pause]")
    if f.size == "phone":
        assert f.js("document.querySelector('[data-plan-card]').getBoundingClientRect().bottom <= innerHeight"), "Pay by card below the fold"
    shot(f, "sheet-ending")
    f.wait("!document.querySelector('[data-plan-invoice]').disabled", what="a plan picked")
    press(f, "[data-plan-invoice]")
    f.wait("document.querySelector('[data-plan-invoice-form]')", what="the invoice form")
    # The billing organisation's address (Hillel's A, 2026-11-30): the country is filled in for them, and a US address
    # can't be sent without its postal code.
    assert f.js("document.querySelector('[data-plan-country]').value") != "", "no country filled in"
    f.run("const c = document.querySelector('[data-plan-country]'); c.value = 'US'; c.dispatchEvent(new Event('change'));")
    f.wait("document.querySelector('[data-plan-invoice-send]').disabled", what="no postal code, no send")
    # The postal code's need is said where it's asked (the UX check).
    assert t(f, "groups.plan.postalHelp") in f.js("document.querySelector('[data-plan-postal]').closest('div').parentElement.textContent"), "the US postal code's hint"
    typed(f, "[data-plan-organisation]", "St Mary's Choir")
    typed(f, "[data-plan-postal]", "02139")
    typed(f, "[data-plan-line1]", "1 Choir Lane")
    typed(f, "[data-plan-city]", "Cambridge")
    typed(f, "[data-plan-billing-email]", "not-an-email")
    f.wait("!document.querySelector('[data-plan-invoice-send]').disabled", what="the address complete")
    press(f, "[data-plan-invoice-send]")
    f.wait("document.querySelector('[data-plan-invoice-form] .field-error, [data-plan-invoice-form] [role=alert]')", what="the email's own error")
    typed(f, "[data-plan-billing-email]", "office@example.com")
    typed(f, "[data-plan-po]", "PO-4471")
    # The email's error goes once it's changed (the UX check, 2026-11-29).
    assert not f.js("!!document.querySelector('[data-plan-invoice-form] .field-error')"), "the email's error under a good email"
    f.run("globalThis.mockBodies = [];")
    shot(f, "invoice")
    sent = f.js(SENT)
    assert "plan_offer_shown:trial_end" in sent and "plan_offer_tap:trial_end" in sent, sent
    press(f, "[data-plan-invoice-send]")
    f.wait("document.querySelector('[data-plan-invoiced]')", what="invoiced")
    # Sent to the billing contact (its email stays with Stripe), with the date it's due (the UX review, item 9).
    assert text(f, "[data-plan-invoiced]").startswith(t(f, "groups.plan.invoicedDue", {"date": "~"}).split("~")[0]), text(f, "[data-plan-invoiced]")
    body = f.js("JSON.parse(JSON.stringify((globalThis.mockBodies ?? []).find((b) => b.operation === 'groups.plan.invoice')?.body ?? null))")
    assert body and body["billingAddress"] == {"country": "US", "postalCode": "02139", "line1": "1 Choir Lane", "city": "Cambridge"}, body
    assert body["organisation"] == "St Mary's Choir", body
    f.wait_text(t(f, "groups.plan.invoiced", {"email": "office@example.com"}))
    assert not f.js("!!document.querySelector('[data-plan-up], [data-plan-billing]')"), "an invoiced plan changes through Contact us"
    f.run(f"{CARD}.scrollIntoView({{ block: 'start' }})")
    shot(f, "invoiced")

    # Paid by card: Checkout and back, where the card waits for the webhook; then Choir 25 to 60, confirmed.
    state(f, {"state": "trial"})
    f.go(GROUP, "document.querySelector('[data-plan-choose]')")
    f.run(CHECKOUT)
    press(f, "[data-plan-choose]")
    f.wait("document.querySelector('[data-plan-card]') && !document.querySelector('[data-plan-card]').disabled", what="the plans")
    # In the trial, nothing is charged before its end, when the paid year starts.
    assert text(f, "[data-plan-year-starts]").startswith(t(f, "groups.plan.nothingUntil", {"date": "~"}).split("~")[0]), text(f, "[data-plan-year-starts]")
    press(f, "[data-plan-card]")
    f.wait("location.search === ''", what="back from Checkout, the address made plain")
    status(f, "active")
    f.wait("document.querySelector('[data-plan] [data-plan-year-starts]')", what="the year's start on the card")
    assert text(f, "[data-plan] [data-plan-year-starts]").startswith(t(f, "groups.plan.yearStartsOn", {"date": "~"}).split("~")[0]), text(f, "[data-plan] [data-plan-year-starts]")
    f.wait_text(t(f, "groups.plan.ready"))
    assert text(f, "[data-plan-name]") == t(f, "groups.plan.name.choir_25")
    press(f, "[data-plan-up]")
    f.wait("document.querySelector('[role=dialog] form')", what="the move up, asked in the app's own sheet")
    assert usd(f, 249) in f.js("document.querySelector('[role=dialog]').textContent")
    f.run("document.querySelector('[role=dialog] form button[type=submit]').click()")
    f.wait_text(t(f, "groups.plan.movedUp"))
    f.wait("document.querySelector('[data-plan-name]')?.textContent.trim() === " + json.dumps(t(f, "groups.plan.name.choir_60")), what="Choir 60")
    assert not f.js("!!document.querySelector('[data-plan-up]')"), "nothing bigger to move to"
    f.run(f"{CARD}.scrollIntoView({{ block: 'start' }})")
    shot(f, "active")
    # A card plan in its year: when it renews, at what, plus tax in US dollars (the UX review, item 8).
    state(f, {"state": "active", "plan": "choir_60"})
    f.go(GROUP, "document.querySelector('[data-plan-renewal]')")
    assert text(f, "[data-plan-renewal]").startswith(t(f, "groups.plan.renewsOnTax", {"date": "~", "price": ""}).split("~")[0]), text(f, "[data-plan-renewal]")
    assert usd(f, 249) in text(f, "[data-plan-renewal]"), text(f, "[data-plan-renewal]")
    f.run(f"{CARD}.scrollIntoView({{ block: 'start' }})")
    shot(f, "renewal")

    # In the EU, EEA and UK: the consent to start at once, ticked before paying.
    f.run("sessionStorage.setItem('stackapella.mockStartNow', '1')")
    state(f, {"state": "trial"})
    f.go(GROUP, "document.querySelector('[data-plan-choose]')")
    press(f, "[data-plan-choose]")
    f.wait("document.querySelector('[data-plan-consent]') && document.querySelector('[data-plan-option]')", what="the consent")
    assert f.js("document.querySelector('[data-plan-card]').disabled"), "Pay by card before the tick"
    assert text(f, "[data-plan-consent]") == f.js("(await import('/js/stores/plan.js')).plan.prices.startNowWords.text")
    f.run("document.querySelector('[data-plan-consent] input').click()")
    f.wait("!document.querySelector('[data-plan-card]').disabled", what="Pay by card once ticked")
    f.run("sessionStorage.removeItem('stackapella.mockStartNow')")
    # More than 60 singers: Contact us, on the choir plan topic, back to the group.
    assert text(f, "[data-plan-larger]") == f"{t(f, 'groups.plan.larger')} {t(f, 'groups.plan.largerLink')}", text(f, "[data-plan-larger]")
    press(f, "[data-plan-larger-link]")
    f.wait("location.pathname === '/contact' && document.querySelector('[data-topic=choir_plan][aria-checked=true]')", what="Contact us on Choir plan")
    assert f.js("new URLSearchParams(location.search).get('from')") == "/groups/Gp4rQs"
    # Not confirmed yet: the plans, then Confirm your email to pay with the link sent again, in place of the buttons.
    f.run("sessionStorage.setItem('stackapella.mockUnverified', '1')")
    state(f, {"state": "trial"})
    f.go(GROUP, "document.querySelector('[data-plan-choose]')")
    press(f, "[data-plan-choose]")
    f.wait("document.querySelector('[data-plan-confirm]') && document.querySelector('[data-plan-option]')", what="Confirm your email to pay")
    assert not f.js("!!document.querySelector('[data-plan-card], [data-plan-invoice]')"), "the buttons before the email is confirmed"
    assert text(f, "[data-plan-confirm] p") == t(f, "groups.plan.confirmTitle")
    press(f, "[data-plan-confirm-send]")
    f.wait_text(t(f, "groups.plan.confirmSent", {"email": f.js("(await import('/js/stores/account.js')).account.me.email")}))
    shot(f, "confirm-email")
    checked(f, "plans-confirm-email", failures)
    f.run("sessionStorage.removeItem('stackapella.mockUnverified')")

    # Paused, and paused because the trial was used with another group.
    state(f, {"state": "paused"})
    f.go(GROUP, "document.querySelector('[data-plan]')")
    status(f, "paused")
    assert text(f, "[data-plan-paused]") == t(f, "groups.plan.pausedTitle")
    state(f, {"state": "usedWith"})
    f.go(GROUP, "document.querySelector('[data-plan]')")
    status(f, "paused")
    f.wait_text(t(f, "groups.plan.usedWith", {"name": "Thursday Singers"}))
    # Never running, so it needs a plan rather than being paused, with what that means for the singers (item 13).
    assert text(f, "[data-plan-paused]") == t(f, "groups.plan.needsTitle"), text(f, "[data-plan-paused]")
    assert t(f, "groups.plan.pausedLead") in f.js(f"{CARD}.textContent"), "what a plan-less choir means, under the title"
    f.run(f"{CARD}.scrollIntoView({{ block: 'start' }})")
    shot(f, "paused")

    # In Spanish.
    state(f, {"state": "trial"})
    f.go(GROUP + "&lang=es", "document.querySelector('[data-plan]')")
    f.wait("document.querySelector('#group-plan')?.textContent.trim() === 'Plan del coro'", what="the card in Spanish")
    f.run(f"{CARD}.scrollIntoView({{ block: 'start' }})")
    shot(f, "spanish")

    # Start a group, without Plus: no Plus moment, the trial and both plans instead.
    f.go("/groups?api=mock&scenario=&as=member&lang=en", "document.querySelector('h1')")
    f.run(TEAMS_ON)
    f.click_t("groups.start")
    f.wait("document.querySelector('[data-plan-start]')", what="the plans line before Start a group")
    assert not f.js("!!document.querySelector('[data-plus-moment]')"), "no Plus moment with plans on"
    line = text(f, "[data-plan-start]")
    assert usd(f, 149) in line and usd(f, 249) in line, line
    assert line.endswith(t(f, "groups.plan.oneTrial")), line
    # With plans on, the hint is the plans' one, never "free for you and all your singers" (the UX review, item 4).
    assert t(f, "groups.plan.startHint") in f.js("document.querySelector('[data-plan-start]').parentElement.textContent"), "the plans' start hint"
    assert "plan_offer_shown:group_new" in f.js(SENT)
    # Who groups are for, before the form (director path fix 14): 18 and over, and a class pointed to the licence.
    age = text(f, "[data-group-age]")
    assert age == f"{t(f, 'groups.age')} {t(f, 'groups.ageLink')}.", age
    href = f.js("document.querySelector('[data-group-age-link]').getAttribute('href')")
    assert href.endswith("/for/music-teachers") and "/es/" not in href, href
    shot(f, "start")
    # In Spanish, the line and the teachers' page in Spanish.
    f.go("/groups?api=mock&scenario=&as=member&lang=es", "document.querySelector('h1')")
    f.run(TEAMS_ON)
    f.click_t("groups.start")
    f.wait("document.querySelector('[data-group-age-link]')", what="the age line in Spanish")
    assert text(f, "[data-group-age]") == "¿Das clase? Mira la licencia para clases.", text(f, "[data-group-age]")
    href = f.js("document.querySelector('[data-group-age-link]').getAttribute('href')")
    assert href.endswith("/es/for/music-teachers"), href
    shot(f, "start-es")

    # A member of a paused choir: one calm line, its own song paused, the library's song still opens; nothing to buy.
    state(f, {"state": "paused"})
    f.run("sessionStorage.setItem('stackapella.mockChoirMember', '1')")
    f.go("/groups/Gp4rQs?api=mock&as=member&lang=en", "document.querySelector('[data-plan-ask]')")
    assert text(f, "[data-plan-ask]") == t(f, "groups.plan.ask", {"name": "Ana Ruiz"}), text(f, "[data-plan-ask]")
    assert f.js("document.querySelectorAll('[data-plan-waiting]').length") == 1, "the group's own song is paused"
    assert f.js("document.querySelectorAll('[data-group-song] button.order-last').length") == 1, "the library song still opens"
    assert not f.js("!!document.querySelector('[data-plan], [data-plan-sheet], [data-plus-moment]')"), "a card or anything to buy for a member"
    shot(f, "member-paused")
    checked(f, "plans-member-paused", failures)
    # The server says paused though the page thought otherwise: the same line, never an error.
    state(f, {"state": "trial"})
    f.run("sessionStorage.setItem('stackapella.mockSeatRefused', 'b2c3d4e5-6f70-4182-93a4-b5c6d7e8f901')")
    f.go("/groups/Gp4rQs?api=mock&as=member&lang=en", "document.querySelector('[data-group-song]')")
    f.wait("document.querySelector('[data-plan-ask]') && document.querySelectorAll('[data-plan-waiting]').length === 1", what="the line, from the server's refusal")
    f.run("sessionStorage.removeItem('stackapella.mockSeatRefused'); sessionStorage.removeItem('stackapella.mockChoirMember')")

    # Joining a full choir: the member's own words.
    f.go("/choir/Hk3nB8vQ2pL7sD5wR9tY1cX4?api=mock&scenario=groups.join:choir_full&as=member&lang=en", "document.querySelector('h1')")
    f.click_t("groups.join")
    f.wait_text(t(f, "groups.plan.full"))

    # Switched off: no card, and Start a group is Plus's as before.
    f.run("sessionStorage.removeItem('stackapella.mockChoirSeats')")
    f.go(GROUP, "document.querySelector('[data-group-song]')")
    f.wait_text("Sam Lee")
    assert not f.js("!!document.querySelector('[data-plan], [data-plan-sheet]')"), "plans with the switch off"
    f.go("/groups?api=mock&scenario=&as=member", "document.querySelector('h1')")
    f.run(TEAMS_ON)
    f.click_t("groups.start")
    f.wait("document.querySelector('[data-plus-moment]')", what="the Plus moment, as before")
    assert not f.js("!!document.querySelector('[data-plan-start]')")
    assert not failures, "\n".join(failures)


if __name__ == "__main__":
    run("choir_plans", journey)

"""Choir plans' screens for everyone (the a11y pass, 2026-12-01), on the mock: the trial, active, invoiced and paused cards,
the plan sheet and the trial's ending sheet, the invoice form with its errors, and Start a choir group. Each screen gets
first_week_a11y's check (names, AA contrast in every theme, visible focus, 44 px targets, Tab kept in a sheet, Escape,
320 px reflow, reduced motion), and these on top:
- the plans are one radio group: named, each choice read with its price and size, one checked, one Tab stop, and the
  arrow keys move and choose;
- a sheet opened from a button gives focus back to it when it closes;
- the invoice form: every field labelled, the required ones required, a refused field marked invalid and described by
  its error, and focus on it;
- text at 200% on a 390 px phone (WCAG 1.4.4): nothing scrolls sideways.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402
from choir_plans import CARD, GROUP, SHEET, TEAMS_ON, checked, press, state, status, t, typed  # noqa: E402

OPTIONS = "[...document.querySelectorAll('[data-plan-sheet] [data-plan-option]')]"
FORM = "document.querySelector('[data-plan-invoice-form]')"


def big_text(f, where, failures):
    """Text at 200% on a 390 px phone: nothing sideways (WCAG 1.4.4); the page as it was after."""
    size = f.js("[innerWidth, innerHeight]")
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 390, "height": 844, "deviceScaleFactor": 2, "mobile": True})
    f.run("document.documentElement.style.fontSize = '200%'")
    f.js("new Promise((r) => setTimeout(r, 400))")
    try:
        f.no_sideways(f"{where} at 200% text")
    except AssertionError as error:
        failures.append(str(error))
    finally:
        f.run("document.documentElement.style.fontSize = ''")
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": size[0], "height": size[1], "deviceScaleFactor": 2, "mobile": f.size == "phone"})
        f.js("new Promise((r) => setTimeout(r, 300))")


def radio_group(f, failures):
    """The plans as one radio group, read and moved through as one."""
    group = f.js("(() => { const g = document.querySelector('[data-plan-sheet] [role=radiogroup]'); return g ? (g.getAttribute('aria-label') || g.getAttribute('aria-labelledby') || '') : null; })()")
    if not group:
        failures.append(f"the plans' radio group has no name: {group!r}")
    radios = f.js(f"{OPTIONS}.map((b) => ({{ role: b.getAttribute('role'), name: b.textContent.replace(/\\s+/g, ' ').trim(), checked: b.getAttribute('aria-checked'), tab: b.tabIndex, plan: b.dataset.planOption, disabled: b.disabled }}))")
    if len(radios) != 2 or any(r["role"] != "radio" for r in radios):
        failures.append(f"two radios: {radios}")
    for r in radios:
        name = t(f, f"groups.plan.name.{r['plan']}")
        if not r["name"].startswith(name) or t(f, "groups.plan.perYear", {"price": "~"}).split("~")[1].strip() not in r["name"]:
            failures.append(f"a plan read without its name and price: {r['name']!r}")
    if [r["checked"] for r in radios].count("true") != 1:
        failures.append(f"one plan checked: {radios}")
    if [r["tab"] for r in radios].count(0) != 1:
        failures.append(f"one Tab stop in the radio group: {radios}")
    # The arrow keys move and choose; at the end they wrap.
    first = next(r for r in radios if r["tab"] == 0)
    f.run(f"document.querySelector('[data-plan-sheet] [data-plan-option=\"{first['plan']}\"]').focus()")
    f.press("ArrowRight")
    f.js("new Promise((r) => setTimeout(r, 200))")
    moved = f.js("(() => { const e = document.activeElement; return { plan: e?.dataset?.planOption ?? null, checked: e?.getAttribute('aria-checked') ?? null }; })()")
    other = next((r["plan"] for r in radios if r["plan"] != first["plan"] and not r["disabled"]), first["plan"])
    if moved != {"plan": other, "checked": "true"}:
        failures.append(f"ArrowRight from {first['plan']}: {moved}, wanted {other} checked")
    f.press("ArrowLeft")
    f.js("new Promise((r) => setTimeout(r, 200))")
    back = f.js("document.activeElement?.dataset?.planOption ?? null")
    if back != first["plan"]:
        failures.append(f"ArrowLeft back to {first['plan']}: {back}")


def journey(f):
    failures = []
    f.go(GROUP, "document.querySelector('h1')")
    f.run("sessionStorage.setItem('stackapella.mockAccount', JSON.stringify({ isAdult: true })); sessionStorage.setItem('stackapella.mockChoirSeats', '1');")

    # The trial card, then its plan sheet: the radio group, Escape, and focus back on Choose a plan.
    state(f, {"state": "trial"})
    f.go(GROUP, "document.querySelector('[data-plan]')")
    status(f, "trial")
    f.run(f"{CARD}.scrollIntoView({{ block: 'start' }})")
    checked(f, "a11y-trial-card", failures)
    big_text(f, "the trial card", failures)
    f.run("document.querySelector('[data-plan-choose]').focus()")
    f.press("Enter")
    f.wait(f"{SHEET} && {OPTIONS}.length === 2", what="the plan sheet, from the keyboard")
    radio_group(f, failures)
    big_text(f, "the plan sheet", failures)
    checked(f, "a11y-plan-sheet", failures)  # its Escape closes the sheet
    f.wait(f"!{SHEET}", what="the plan sheet closed")
    if not f.js("document.activeElement?.matches?.('[data-plan-choose]')"):
        failures.append(f"focus after the plan sheet closes: {f.js('document.activeElement?.outerHTML?.slice(0, 80) ?? null')}")

    # The trial's ending sheet, pushed: checked, then the invoice form and its errors.
    state(f, {"state": "ending"})
    f.go(GROUP, f"{SHEET} && {OPTIONS}.length === 2")
    big_text(f, "the ending sheet", failures)
    checked(f, "a11y-ending-sheet", failures)
    state(f, {"state": "ending"})
    f.go(GROUP, f"{SHEET} && {OPTIONS}.length === 2")
    f.wait("!document.querySelector('[data-plan-invoice]').disabled", what="a plan picked")
    press(f, "[data-plan-invoice]")
    f.wait(FORM, what="the invoice form")
    fields = f.js(f"""[...{FORM}.querySelectorAll('input, select')].map((e) => ({{ id: e.id, label: e.id ? (document.querySelector(`label[for="${{e.id}}"]`)?.textContent.replace(/\\s+/g, ' ').trim() ?? '') : '', required: e.required, field: Object.keys(e.dataset).find((k) => k.startsWith('plan')) ?? '' }}))""")
    for x in fields:
        if not x["label"]:
            failures.append(f"an invoice field with no label: {x}")
    required = {x["field"] for x in fields if x["required"]}
    if not {"planBillingEmail", "planCountry"} <= required:
        failures.append(f"the billing email and country required: {required}")
    f.run("const c = document.querySelector('[data-plan-country]'); c.value = 'GB'; c.dispatchEvent(new Event('change'));")
    typed(f, "[data-plan-billing-email]", "not-an-email")
    f.wait("!document.querySelector('[data-plan-invoice-send]').disabled", what="the form sendable")
    press(f, "[data-plan-invoice-send]")
    f.wait(f"{FORM}.querySelector('[aria-invalid=true]')", what="the refused field marked")
    bad = f.js(f"""(() => {{ const e = {FORM}.querySelector('[aria-invalid=true]'); const d = e.getAttribute('aria-describedby');
        return {{ field: Object.keys(e.dataset).find((k) => k.startsWith('plan')) ?? '', described: d ? (document.getElementById(d)?.textContent.trim() ?? '') : '', focused: document.activeElement === e }}; }})()""")
    if bad["field"] != "planBillingEmail" or not bad["described"] or not bad["focused"]:
        failures.append(f"the refused email: {bad}")
    big_text(f, "the invoice form", failures)
    checked(f, "a11y-invoice-errors", failures)

    # The cards: active by card, invoiced, and a second group that needs a plan.
    for name, value, want in (("active", {"state": "active", "plan": "choir_60"}, "active"), ("invoiced", {"state": "invoiced"}, "active"), ("needs-plan", {"state": "usedWith"}, "paused")):
        state(f, value)
        f.go(GROUP, "document.querySelector('[data-plan]')")
        status(f, want)
        f.run(f"{CARD}.scrollIntoView({{ block: 'start' }})")
        checked(f, f"a11y-{name}-card", failures)
        big_text(f, f"the {name} card", failures)

    # Start a choir group's sheet.
    f.go("/groups?api=mock&scenario=&as=member&lang=en", "document.querySelector('h1')")
    f.run(TEAMS_ON)
    f.click_t("groups.start")
    f.wait("document.querySelector('[data-plan-start]')", what="Start a choir group")
    big_text(f, "Start a choir group", failures)
    checked(f, "a11y-start", failures)

    f.run("sessionStorage.removeItem('stackapella.mockPlan'); sessionStorage.removeItem('stackapella.mockChoirSeats'); sessionStorage.removeItem('stackapella.mockAccount')")
    assert not failures, "\n".join(failures)


if __name__ == "__main__":
    run("choir_plans_a11y", journey)

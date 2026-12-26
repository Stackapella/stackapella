"""Contact us's chips at 360 px in Spanish (docs/feedback-plan.md: the longest words): the topics and the choir ask's
what's off wrap inside the card, each on screen whole, nothing sideways, with feedback2 on. Against the mock."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from feedback import BAR  # noqa: E402
from flow import run  # noqa: E402

FITS = """[...document.querySelectorAll('{sel}')].every((c) => {{ const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && c.scrollWidth <= c.clientWidth + 1; }})"""


def journey(f):
    f.go("/?api=mock&scenario=", "document.querySelector('#app header, #app main')")
    f.run("sessionStorage.setItem('stackapella.mockFeedback2', '1')")
    for lang in ("es", "en"):
        f.go(f"/?api=mock&scenario=&lang={lang}&as=signedOut", "document.querySelector('[data-guest-settings]')")
        f.wait(f"(await import('/js/i18n.js')).locale.lang === '{lang}'", what=lang)
        for width in (320, 340, 360, 374, 375, 390, 414, 430, 479, 480, 640, 768, 899, 900, 1024, 1440):
            f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": width, "height": 780, "deviceScaleFactor": 2, "mobile": width < 768})
            f.wait(f"innerWidth === {width}", what=f"{width} px")
            assert not f.js(BAR), f"{lang} at {width}: {f.js(BAR)}"
            # Its paper starts 7 px outside the row (8 on a computer), so the mark stands where the site's does (logo_match).
            mark = f.js("document.querySelector('#app .app-top [data-ui=logo]').firstElementChild.getBoundingClientRect().left")
            row = max(0, (f.js("document.getElementById('app').getBoundingClientRect().width") - 1248) / 2) + 24 if width >= 900 else 16  # a scrollbar's gutter aside
            assert abs(mark - row) <= 1, f"{lang} at {width}: the mark at {mark}, the site's {row}"
            if width in (320, 360, 390, 430, 1440):
                f.shot(f"home-guest-{lang}-{width}")
        f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 360, "height": 780, "deviceScaleFactor": 2, "mobile": True})
    f.go("/contact?from=/settings&moment=settings&api=mock&scenario=&lang=es&as=signedOut", "document.querySelector('[data-topic]')")
    f.wait("(await import('/js/i18n.js')).locale.lang === 'es'", what="Spanish")
    assert f.js("innerWidth") <= 360, f.js("innerWidth")
    assert f.js(FITS.format(sel="[data-topic]")), "a topic chip doesn't fit"
    f.run("document.querySelector('[data-topic=broken]').click()")
    f.wait("document.querySelector('[data-sent-summary]')", what="Va con el mensaje")
    f.no_sideways("Contacto, 360 px")
    f.shot("es-topics")
    f.go("/contact?from=/t/silent-night/choir&moment=choir_ask&ask=choir&choir=Cr8tYp&api=mock&scenario=&lang=es&as=member", "document.querySelector('[data-issue]')")
    assert f.js(FITS.format(sel="[data-issue]")), "a choir chip doesn't fit"
    f.no_sideways("the choir ask's form, 360 px")
    f.shot("es-choir")
    f.run("sessionStorage.removeItem('stackapella.mockFeedback2')")


if __name__ == "__main__":
    run("feedback_fit", journey, sizes=("narrow",))

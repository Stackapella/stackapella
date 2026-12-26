"""The press kit's pictures of the site itself (/press, "Screenshots"; web/icons/press/<id>-light.png and -dark.png): the
home page, a song's page and the courses, 1440 by 900, in light and dark, without the logo's Christmas hat, since they
stay up all year. Written by tool/shot_fit.py, no bigger than the ones they replace. The app's own screens there are the
guide's (help_shots.py). Runs against the server's own site, and writes into web/icons/press:

    python3 -I tests/flows/press_shots.py http://127.0.0.1:8422
"""
import base64
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

WEB = Path(__file__).resolve().parents[2]
PRESS = WEB / "icons" / "press"
PAGES = {"landing": "/", "song-page": "/songs/amazing-grace", "courses": "/courses"}
QUIET = "*, *::before, *::after { caret-color: transparent !important; scrollbar-width: none !important; } ::-webkit-scrollbar, .s-hat { display: none !important; }"


def journey(f):
    f.expected_errors.append("401")  # signed out
    f.chrome.send("Emulation.setDeviceMetricsOverride", {"width": 1440, "height": 900, "deviceScaleFactor": 1, "mobile": False})
    for mode in ("light", "dark"):
        for name, path in PAGES.items():
            f.go(path, "document.querySelector('header')")
            f.run(f"localStorage.setItem('stackapella.appearance', {json.dumps(json.dumps({'mode': mode, 'colour': None, 'at': 1}))})")
            f.chrome.send("Emulation.setEmulatedMedia", {"features": [{"name": "prefers-color-scheme", "value": mode}, {"name": "prefers-reduced-motion", "value": "reduce"}]})
            f.go(path, "document.querySelector('header')")
            f.wait(f"document.documentElement.dataset.theme.endsWith({json.dumps(mode)})", what=f"{name} in {mode}")
            f.run(f"const s = new CSSStyleSheet(); s.replaceSync({json.dumps(QUIET)}); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; await document.fonts.ready;")
            f.wait("[...document.images].filter((i) => i.getBoundingClientRect().top < 900 && i.getBoundingClientRect().width).every((i) => i.complete)", timeout=20, what="its pictures")
            time.sleep(2)  # what comes in as the page opens
            shot = base64.b64decode(f.chrome.send("Page.captureScreenshot", {"format": "png"})["data"])
            raw = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
            raw.write(shot)
            raw.close()
            subprocess.run(["python3", str(WEB / "tool" / "shot_fit.py")], input=json.dumps([[raw.name, str(PRESS / f"{name}-{mode}"), 1440, 900, [".png"]]]), text=True, check=True)
            print(f"     {name}-{mode}")


if __name__ == "__main__":
    run("press_shots", journey, sizes=("desktop",))

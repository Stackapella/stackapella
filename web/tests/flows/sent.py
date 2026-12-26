"""What a page's files weigh as production sends them, for the weight budgets of the site's audits (site_integration.py,
site_audit_integration.py): text gzipped, our scripts without their comments (web/tool/sent.php), pictures, fonts and sound as they are.
The local server sends everything whole, which counted a song hub's notes and our comments five times over."""
import json
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

PACKED = (".woff2", ".webp", ".avif", ".png", ".jpg", ".jpeg", ".mp3", ".m4a", ".mp4", ".ico")
_known = {}
missing = set()  # addresses a page asked for that aren't there: they weigh nothing, and are the audit's to name


def _fetch(address):
    # As a phone in the browser asks: a page that differs by device or language is weighed as the server's own default.
    with urllib.request.urlopen(urllib.request.Request(address, headers={"User-Agent": "Mozilla/5.0 (site audit)"}), timeout=60) as response:
        return response.read()


def sent(addresses):
    """Each address's bytes as sent, asked of the server once a run (whole addresses, without fragments)."""
    wanted = [a for a in dict.fromkeys(addresses) if a not in _known]
    texts = {}
    for address in wanted:
        try:
            body = _fetch(address)
        except urllib.error.HTTPError as error:
            if error.code != 404:
                raise
            missing.add(address)
            _known[address] = 0
            continue
        if address.split("?")[0].lower().endswith(PACKED):
            _known[address] = len(body)
        else:
            texts[address] = body
    if texts:
        # By path, which the step reads (preload.js keeps its comments); an address with a version keeps its own entry.
        paths = {a: "/" + a.split("?")[0].split("/", 3)[-1] if a.count("/") > 2 else "/" for a in texts}
        by_path = {paths[a]: texts[a].decode("utf-8", "replace") for a in texts}
        done = subprocess.run(["php", "-d", "memory_limit=1G", str(Path(__file__).resolve().parents[2] / "tool" / "sent.php")],
                              input=json.dumps(by_path), capture_output=True, text=True, check=True)
        sizes = json.loads(done.stdout)
        _known.update({a: sizes[paths[a]] for a in texts})
    return {a: _known[a] for a in dict.fromkeys(addresses)}


def kb(addresses):
    return sum(sent(addresses).values()) / 1024

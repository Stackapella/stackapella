"""A test browser leaves nothing in the Mac's temporary folder, however its run ends (tool/cdp.py, tool/chrome_folder.py):
well, by a failure, stopped half way, or killed outright, when its watchdog tidies. By 2026-12-29 runs had left 38,000
of the folder Chrome makes for itself. Each run here says its own folders' paths, and only those are looked for, as other
runs come and go beside it."""
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from flow import run  # noqa: E402

TOOL = Path(__file__).resolve().parents[2] / "tool"
START = f"""
import os, sys, time
sys.path.insert(0, {str(TOOL)!r})
import cdp
c = cdp.Chrome()
print(os.path.dirname(os.readlink(c.profile + "/SingletonSocket")), c.profile, c.downloads, c.stderr.name, sep="\\n", flush=True)
"""
ENDS = (
    ("closed", "c.close()", None),
    ("failed", "raise RuntimeError('on purpose')", None),
    ("stopped half way", "time.sleep(60)", signal.SIGTERM),
    ("killed outright", "time.sleep(60)", signal.SIGKILL),
)


def journey(f):
    if getattr(f.chrome, "name", "chrome") not in ("chrome", "cdp"):
        return  # Chrome's own folder, and its driver
    for how, then, stop in ENDS:
        child = subprocess.Popen([sys.executable, "-I", "-c", START + then], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
        made = [child.stdout.readline().strip() for _ in range(4)]
        assert all(made) and (stop is None or os.path.isdir(made[0])), f"{how}: Chrome's folders: {made}"
        if stop:
            child.send_signal(stop)
        child.wait(timeout=30)
        deadline = time.time() + 20  # (killed outright: the watchdog looks every two seconds)
        while (left := [path for path in made if os.path.lexists(path)]) and time.time() < deadline:
            time.sleep(0.2)
        assert not left, f"{how}: left behind: {left}"


if __name__ == "__main__":
    run("chrome_folders", journey, sizes=("phone",))

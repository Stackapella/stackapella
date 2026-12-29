"""The folder Chrome makes for itself in the Mac's temporary folder, taken away once that Chrome has ended.

    python3 -I tool/chrome_folder.py <Chrome's process id> <its profile> [a file or folder of the run's own, to delete too]...

Beside its profile, every Chrome makes a small folder there (com.google.Chrome.XXXXXX, the socket a second Chrome on the
same profile would find it by). It takes it away only when it closes by itself: ended by a signal, as cdp.py ends one, it
leaves it, and by 2026-12-29 this Mac had 38,000. The profile says which folder is its own (its SingletonSocket link) and
whose (SingletonLock: the machine and the process id), so exactly that one goes: never by a pattern, never one a browser
still runs on, and only the two links in it, then the folder if that leaves it empty. Every script here that starts
Chrome on a profile and stops it calls this.
"""
import os
import shutil
import sys


def running(pid):
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        pass  # there, but not ours to signal
    return True


def remove(profile, pid):
    """Takes away the folder that Chrome `pid`, now ended, made for `profile`. Call it before the profile itself goes."""
    try:
        owner = os.readlink(os.path.join(profile, "SingletonLock")).rpartition("-")[2]
        folder, name = os.path.split(os.readlink(os.path.join(profile, "SingletonSocket")))
    except OSError:
        return  # it closed by itself and took everything, or never came that far
    if owner != str(pid) or name != "SingletonSocket" or not os.path.isabs(folder) or running(pid):
        return
    for link in ("SingletonSocket", "SingletonCookie"):
        try:
            os.unlink(os.path.join(folder, link))
        except FileNotFoundError:
            pass
    try:
        os.rmdir(folder)
    except OSError as error:
        print(f"Chrome's folder {folder} stays: {error}", file=sys.stderr)


def main():
    pid, profile, *own = sys.argv[1:]
    if running(int(pid)):
        sys.exit(f"Chrome {pid} is still running: its folders stay")
    remove(profile, int(pid))
    for path in own:
        if os.path.isdir(path):
            shutil.rmtree(path, ignore_errors=True)
        elif os.path.exists(path):
            os.unlink(path)


if __name__ == "__main__":
    main()

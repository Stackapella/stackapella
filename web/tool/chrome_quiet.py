"""The flags that keep a test browser off the internet for itself: every script here that starts Chrome passes them.

A fresh Chrome profile fetches extras of Chrome's own as it starts (models for its suggestions, components, preinstalled
apps). Every run has a fresh profile, so every run paid it again: over a phone's hotspot too (2026-12-23).
On a blank page for two minutes: 42 MB without these, 0.02 MB with them. Chrome honors only the last --disable-features it's given, so a
script that turns off another feature adds it to FEATURES_OFF rather than passing the flag twice.
"""
# And the Mac's own play and pause: with these on, every test browser with a sound in it is one of the Mac's players, beside Music. A speaker that connected
# sent them all Pause, and four flights stood still in the middle of a song (2026-12-28); and the keys of whoever works at the Mac went to a test.
FEATURES_OFF = ["OptimizationHints", "OptimizationGuideModelDownloading", "HardwareMediaKeyHandling", "MediaSessionService"]
QUIET = [
    "--disable-component-update",
    "--disable-background-networking",
    "--disable-default-apps",
    "--disable-sync",
    "--disable-features=" + ",".join(FEATURES_OFF),
]

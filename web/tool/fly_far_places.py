"""Cuts the places on the horizon of Fly the Song (js/flight-world/scenery.js, far-places.js) out of the songs' watercolors, along their skylines:
web/icons/fly/far/<song>.webp, 16 KB at most each.

    /usr/bin/python3 tool/fly_far_places.py CONTENT [song ...]      # from /web, CONTENT the content repo's folder

Each song's marks, in shares of its painting: `crop` is left, top, right and the foot, where the world's horizon goes; above `sky` is surely sky and below `land`
surely land, and the skyline is found between the two, `on` the photo the painting was made from (its sky is plain) or on the painting itself. `slope` is how much of
each side slopes away to the horizon (or the left and the right), carved out of the painting, so nothing ends in an upright edge. `wide` is the picture's width. `cool`, for land painted in a
red sunset: how much of that light is taken out of it, as the flight has its own hours, and by day red hills look like bricks. It prints each size and horizon
for far-places.js. Look at every cut on a computer and a phone, by day, at sunset and by night. Amazing Grace's and Loch Lomond's, the first two, were marked by hand
and aren't here. A painting whose license asks for a credit is never cut: a saved video shows the horizon. Needs OpenCV, NumPy and Pillow.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / "icons/fly/far"
MOST = 16500  # bytes
MARKS = {
    "row-row-row": {"crop": (0.03, 0.39, 0.57, 0.56), "on": "painting", "wide": 900, "slope": 0.12,
        "sky": [(0, 0.405), (0.1, 0.41), (0.15, 0.425), (0.2, 0.455), (0.25, 0.47), (0.33, 0.468), (0.4, 0.44), (0.5, 0.465), (0.57, 0.485)],
        "land": [(0, 0.45), (0.1, 0.45), (0.15, 0.46), (0.2, 0.485), (0.25, 0.495), (0.33, 0.495), (0.4, 0.475), (0.5, 0.5), (0.57, 0.51)]},
    "michael-row": {"crop": (0, 0.33, 1, 0.445), "on": "photo", "wide": 1100, "slope": 0.12,
        "sky": [(0, 0.36), (0.2, 0.365), (0.35, 0.34), (0.5, 0.345), (0.65, 0.365), (0.75, 0.37), (1, 0.39)],
        "land": [(0, 0.4), (0.2, 0.4), (0.35, 0.375), (0.5, 0.385), (0.65, 0.41), (0.75, 0.405), (1, 0.425)]},
    "danny-boy": {"crop": (0, 0.08, 1, 0.56), "on": "painting", "wide": 900, "slope": 0.3,
        "sky": [(0, 0.21), (0.1, 0.22), (0.2, 0.29), (0.25, 0.35), (0.4, 0.33), (0.5, 0.28), (0.6, 0.17), (0.7, 0.15), (0.8, 0.14), (1, 0.08)],
        "land": [(0, 0.27), (0.1, 0.28), (0.2, 0.35), (0.27, 0.41), (0.4, 0.39), (0.5, 0.36), (0.6, 0.29), (0.7, 0.26), (0.78, 0.23), (1, 0.14)]},
    "greensleeves": {"crop": (0.27, 0.37, 0.97, 0.655), "on": "painting", "wide": 660, "slope": 0.1,
        "sky": [(0, 0.5), (0.12, 0.45), (0.3, 0.4), (0.32, 0.375), (0.38, 0.4), (0.45, 0.44), (0.6, 0.42), (0.7, 0.4), (0.75, 0.42), (0.8, 0.38), (0.83, 0.37), (0.87, 0.42), (0.93, 0.46), (1, 0.49)],
        "land": [(0, 0.58), (0.13, 0.53), (0.31, 0.48), (0.4, 0.5), (0.5, 0.49), (0.6, 0.47), (0.7, 0.47), (0.75, 0.49), (0.8, 0.47), (0.87, 0.47), (0.93, 0.52), (1, 0.54)]},
    "silent-night": {"crop": (0.45, 0.3, 0.84, 0.468), "on": "photo", "wide": 1120, "slope": 0.16,
        "sky": [(0.45, 0.355), (0.57, 0.375), (0.585, 0.3), (0.6, 0.3), (0.61, 0.375), (0.7, 0.38), (0.8, 0.375), (0.9, 0.365), (1, 0.37)],
        "land": [(0.45, 0.41), (0.58, 0.42), (0.592, 0.375), (0.6, 0.4), (0.7, 0.41), (0.8, 0.405), (0.9, 0.395), (1, 0.4)]},
    "deck-the-halls": {"crop": (0, 0.165, 1, 0.4), "on": "painting", "wide": 1000, "slope": 0.18,
        "sky": [(0, 0.225), (0.1, 0.24), (0.2, 0.255), (0.3, 0.23), (0.4, 0.2), (0.48, 0.165), (0.55, 0.18), (0.6, 0.2), (0.8, 0.205), (0.9, 0.215), (1, 0.235)],
        "land": [(0, 0.3), (0.1, 0.3), (0.2, 0.3), (0.3, 0.275), (0.4, 0.245), (0.48, 0.21), (0.6, 0.25), (0.8, 0.25), (0.9, 0.26), (1, 0.28)]},
    "good-king-wenceslas": {"crop": (0.15, 0.05, 0.93, 0.6), "on": "photo", "wide": 460, "slope": 0.06,
        "sky": [(0.15, 0.45), (0.18, 0.45), (0.2, 0.28), (0.21, 0.22), (0.24, 0.21), (0.255, 0.13), (0.275, 0.05), (0.29, 0.05), (0.3, 0.13), (0.32, 0.21), (0.35, 0.23), (0.365, 0.28), (0.37, 0.42), (0.42, 0.4), (0.5, 0.36), (0.52, 0.33), (0.595, 0.25), (0.61, 0.25), (0.67, 0.36), (0.72, 0.36), (0.75, 0.42), (0.85, 0.43), (0.9, 0.48), (0.93, 0.53)],
        "land": [(0.15, 0.62), (0.18, 0.56), (0.21, 0.36), (0.22, 0.31), (0.26, 0.26), (0.268, 0.17), (0.281, 0.13), (0.29, 0.17), (0.3, 0.26), (0.34, 0.31), (0.35, 0.5), (0.42, 0.5), (0.47, 0.46), (0.53, 0.42), (0.6, 0.31), (0.65, 0.42), (0.7, 0.45), (0.78, 0.54), (0.86, 0.56), (0.9, 0.58), (0.93, 0.6)]},
    "ding-dong-merrily-on-high": {"crop": (0.5, 0.18, 1, 0.445), "on": "painting", "wide": 700, "slope": 0.1,
        "sky": [(0.42, 0.345), (0.55, 0.355), (0.583, 0.37), (0.586, 0.28), (0.63, 0.28), (0.635, 0.355), (0.79, 0.34), (0.85, 0.32), (0.865, 0.18), (0.895, 0.18), (0.91, 0.33), (1, 0.345)],
        "land": [(0.42, 0.4), (0.55, 0.41), (0.59, 0.34), (0.625, 0.33), (0.63, 0.4), (0.79, 0.4), (0.855, 0.36), (0.873, 0.24), (0.882, 0.24), (0.9, 0.38), (1, 0.4)]},
    "brahms-lullaby": {"crop": (0.3, 0.375, 0.74, 0.475), "on": "photo", "wide": 634, "slope": 0.14,
        "sky": [(0.2, 0.41), (0.37, 0.395), (0.42, 0.37), (0.45, 0.37), (0.46, 0.41), (0.62, 0.4), (0.64, 0.37), (0.66, 0.37), (0.67, 0.41), (1, 0.41)],
        "land": [(0.2, 0.45), (0.42, 0.45), (0.441, 0.41), (0.45, 0.45), (0.64, 0.45), (0.648, 0.41), (0.655, 0.45), (1, 0.45)]},
    "hallelujah-chorus": {"crop": (0.03, 0.03, 0.99, 0.68), "on": "photo", "wide": 560, "slope": 0.05,
        "sky": [(0.03, 0.5), (0.1, 0.42), (0.15, 0.24), (0.22, 0.23), (0.27, 0.24), (0.285, 0.03), (0.315, 0.03), (0.335, 0.25), (0.45, 0.33), (0.62, 0.26), (0.66, 0.24), (0.74, 0.27), (0.75, 0.4), (0.97, 0.35), (0.99, 0.36)],
        "land": [(0.03, 0.62), (0.13, 0.6), (0.17, 0.46), (0.2, 0.4), (0.25, 0.34), (0.283, 0.22), (0.3, 0.1), (0.318, 0.22), (0.34, 0.36), (0.45, 0.42), (0.62, 0.33), (0.68, 0.33), (0.72, 0.46), (0.76, 0.46), (0.96, 0.41), (0.99, 0.45)]},
    "holy-holy-holy": {"crop": (0.0, 0.2, 0.535, 0.7), "on": "photo", "wide": 470, "slope": 0.05,
        "sky": [(0, 0.44), (0.08, 0.4), (0.135, 0.41), (0.15, 0.45), (0.156, 0.2), (0.33, 0.2), (0.335, 0.45), (0.5, 0.53), (0.54, 0.52), (0.6, 0.47), (0.67, 0.51)],
        "land": [(0, 0.62), (0.05, 0.56), (0.1, 0.5), (0.15, 0.56), (0.162, 0.25), (0.312, 0.25), (0.315, 0.5), (0.35, 0.55), (0.46, 0.57), (0.5, 0.64), (0.53, 0.67), (0.57, 0.58), (0.62, 0.56), (0.65, 0.66), (0.67, 0.68)]},
    "skye-boat-song": {"crop": (0, 0.02, 0.88, 0.65), "on": "photo", "wide": 520, "slope": 0.22,
        "sky": [(0, 0.02), (0.1, 0.02), (0.3, 0.05), (0.42, 0.11), (0.45, 0.12), (0.5, 0.13), (0.51, 0.21), (0.6, 0.19), (0.77, 0.21), (0.8, 0.33), (0.84, 0.36), (0.865, 0.5), (0.88, 0.62)],
        "land": [(0, 0.08), (0.1, 0.08), (0.3, 0.12), (0.43, 0.19), (0.46, 0.17), (0.49, 0.18), (0.51, 0.27), (0.6, 0.25), (0.76, 0.28), (0.79, 0.38), (0.82, 0.4), (0.845, 0.55), (0.85, 0.65), (0.88, 0.66)]},
    "the-water-is-wide": {"crop": (0.03, 0.03, 1, 0.55), "on": "photo", "wide": 520, "slope": 0.2,
        "sky": [(0, 0.58), (0.1, 0.51), (0.2, 0.425), (0.35, 0.375), (0.358, 0.24), (0.45, 0.23), (0.48, 0.26), (0.6, 0.27), (0.66, 0.27), (0.72, 0.19), (0.85, 0.08), (0.95, 0.03), (1, 0.03)],
        "land": [(0, 0.64), (0.1, 0.545), (0.2, 0.47), (0.355, 0.41), (0.375, 0.28), (0.4, 0.3), (0.43, 0.35), (0.5, 0.33), (0.6, 0.32), (0.67, 0.32), (0.74, 0.24), (0.86, 0.13), (0.96, 0.07), (1, 0.07)]},
    "all-through-the-night": {"crop": (0, 0.21, 1, 0.42), "on": "painting", "wide": 1000, "slope": 0.4,
        "sky": [(0, 0.285), (0.2, 0.275), (0.4, 0.26), (0.6, 0.265), (0.85, 0.27), (0.92, 0.22), (1, 0.22)],
        "land": [(0, 0.34), (0.2, 0.33), (0.4, 0.31), (0.6, 0.31), (0.85, 0.315), (0.92, 0.28), (1, 0.27)]},
    "thine-be-the-glory": {"crop": (0, 0.2, 1, 0.41), "on": "painting", "wide": 1000, "slope": 0.14,
        "sky": [(0, 0.2), (0.2, 0.22), (0.3, 0.27), (0.4, 0.36), (0.45, 0.385), (0.55, 0.36), (0.65, 0.29), (0.77, 0.25), (0.85, 0.23), (1, 0.2)],
        "land": [(0, 0.27), (0.2, 0.27), (0.3, 0.33), (0.4, 0.395), (0.5, 0.405), (0.58, 0.395), (0.65, 0.345), (0.77, 0.32), (0.88, 0.27), (1, 0.25)]},
    "now-thank-we-all-our-god": {"crop": (0.13, 0.33, 0.95, 0.84), "on": "photo", "wide": 580, "slope": 0.1,
        "sky": [(0.13, 0.57), (0.2, 0.53), (0.26, 0.47), (0.29, 0.43), (0.36, 0.43), (0.41, 0.34), (0.43, 0.33), (0.45, 0.37), (0.48, 0.38), (0.51, 0.42), (0.52, 0.52), (0.63, 0.52), (0.7, 0.52), (0.77, 0.57), (0.84, 0.62), (0.95, 0.75)],
        "land": [(0.13, 0.68), (0.2, 0.66), (0.27, 0.58), (0.3, 0.5), (0.39, 0.5), (0.41, 0.42), (0.425, 0.37), (0.45, 0.44), (0.49, 0.43), (0.5, 0.55), (0.55, 0.62), (0.62, 0.62), (0.65, 0.57), (0.73, 0.58), (0.8, 0.66), (0.88, 0.76), (0.95, 0.86)]},
    "coventry-carol": {"crop": (0.2, 0.29, 0.76, 0.6), "on": "painting", "wide": 680, "slope": 0.16,
        "sky": [(0, 0.49), (0.1, 0.49), (0.35, 0.48), (0.385, 0.33), (0.405, 0.33), (0.42, 0.45), (0.432, 0.29), (0.45, 0.29), (0.465, 0.48), (0.56, 0.49), (0.8, 0.485), (1, 0.47)],
        "land": [(0, 0.55), (0.1, 0.55), (0.38, 0.54), (0.392, 0.42), (0.4, 0.42), (0.41, 0.53), (0.425, 0.53), (0.436, 0.38), (0.446, 0.38), (0.46, 0.53), (0.58, 0.55), (0.8, 0.53), (1, 0.53)]},
    "jingle-bells": {"crop": (0.28, 0.12, 0.69, 0.6), "on": "painting", "wide": 820, "slope": 0.2,
        "sky": [(0.28, 0.5), (0.42, 0.49), (0.438, 0.4), (0.455, 0.3), (0.466, 0.12), (0.476, 0.12), (0.482, 0.3), (0.492, 0.4), (0.5, 0.49), (0.69, 0.49)],
        "land": [(0.28, 0.6), (0.42, 0.56), (0.445, 0.5), (0.46, 0.36), (0.4675, 0.18), (0.4745, 0.18), (0.48, 0.36), (0.49, 0.5), (0.51, 0.56), (0.69, 0.56)]},
    "come-ye-thankful-people": {"crop": (0, 0.08, 1, 0.41), "on": "photo", "wide": 900, "slope": 0.24,
        "sky": [(0, 0.1), (0.1, 0.1), (0.2, 0.115), (0.35, 0.165), (0.5, 0.22), (0.7, 0.315), (0.8, 0.295), (0.87, 0.325), (0.95, 0.365), (1, 0.37)],
        "land": [(0, 0.17), (0.1, 0.165), (0.2, 0.18), (0.35, 0.235), (0.5, 0.285), (0.7, 0.375), (0.8, 0.36), (0.87, 0.39), (0.95, 0.405), (1, 0.405)]},
    "riu-riu-chiu": {"crop": (0.06, 0.01, 1, 0.77), "on": "painting", "wide": 520, "slope": 0.05,
        "sky": [(0.06, 0.55), (0.2, 0.53), (0.5, 0.52), (0.62, 0.46), (0.635, 0.25), (0.66, 0.17), (0.69, 0.015), (0.72, 0.17), (0.75, 0.25), (0.76, 0.44), (1, 0.42)],
        "land": [(0.06, 0.65), (0.2, 0.61), (0.5, 0.6), (0.64, 0.52), (0.655, 0.3), (0.68, 0.2), (0.693, 0.09), (0.705, 0.2), (0.73, 0.3), (0.74, 0.5), (1, 0.5)]},
    "now-is-the-month-of-maying": {"crop": (0.26, 0.01, 0.88, 0.49), "on": "painting", "wide": 480, "slope": 0.1,
        "sky": [(0.26, 0.28), (0.33, 0.29), (0.45, 0.32), (0.5, 0.32), (0.505, 0.02), (0.63, 0.02), (0.635, 0.3), (0.7, 0.28), (0.8, 0.27), (0.85, 0.24), (0.88, 0.29)],
        "land": [(0.26, 0.4), (0.33, 0.4), (0.45, 0.42), (0.51, 0.42), (0.525, 0.08), (0.61, 0.08), (0.62, 0.42), (0.7, 0.4), (0.8, 0.4), (0.85, 0.39), (0.88, 0.42)]},
    "when-i-survey-the-wondrous-cross": {"crop": (0.335, 0.35, 0.62, 0.505), "on": "painting", "wide": 700, "slope": 0.14,
        "sky": [(0.335, 0.43), (0.38, 0.45), (0.403, 0.45), (0.407, 0.355), (0.465, 0.355), (0.475, 0.41), (0.495, 0.395), (0.515, 0.42), (0.53, 0.44), (0.62, 0.44)],
        "land": [(0.335, 0.475), (0.38, 0.475), (0.41, 0.475), (0.4135, 0.39), (0.45, 0.39), (0.475, 0.46), (0.495, 0.435), (0.505, 0.45), (0.52, 0.485), (0.62, 0.49)]},
    "abide-with-me": {"crop": (0.42, 0.32, 1, 0.45), "on": "photo", "wide": 760, "slope": 0.1,
        "sky": [(0.42, 0.4), (0.46, 0.39), (0.5, 0.37), (0.55, 0.34), (0.65, 0.325), (1, 0.32)],
        "land": [(0.42, 0.43), (0.46, 0.43), (0.5, 0.42), (0.55, 0.4), (0.65, 0.38), (1, 0.37)]},
    "away-in-a-manger": {"crop": (0.42, 0.26, 1, 0.44), "on": "photo", "wide": 835, "slope": 0.14,
        "sky": [(0.42, 0.32), (0.5, 0.31), (0.6, 0.295), (0.7, 0.28), (0.8, 0.27), (0.9, 0.265), (1, 0.28)],
        "land": [(0.42, 0.37), (0.5, 0.36), (0.6, 0.35), (0.7, 0.34), (0.8, 0.335), (0.9, 0.33), (1, 0.35)]},
    "jerusalem": {"crop": (0.435, 0.24, 0.755, 0.47), "on": "painting", "wide": 800, "slope": (0.12, 0.62),
        "sky": [(0.435, 0.29), (0.465, 0.325), (0.4755, 0.325), (0.478, 0.295), (0.484, 0.262), (0.491, 0.258), (0.499, 0.27), (0.502, 0.32), (0.505, 0.32), (0.6, 0.295), (0.755, 0.32)],
        "land": [(0.435, 0.38), (0.465, 0.35), (0.479, 0.325), (0.483, 0.29), (0.4905, 0.268), (0.4965, 0.28), (0.499, 0.32), (0.505, 0.345), (0.6, 0.35), (0.755, 0.38)]},
    "be-thou-my-vision": {"crop": (0.09, 0.1, 0.98, 0.75), "on": "painting", "wide": 520, "slope": 0.04,
        "sky": [(0.09, 0.6), (0.12, 0.4), (0.14, 0.14), (0.2, 0.12), (0.23, 0.11), (0.33, 0.17), (0.345, 0.5), (0.4, 0.55), (0.6, 0.555), (0.65, 0.57), (0.685, 0.597), (0.715, 0.6), (0.8, 0.6), (0.83, 0.52), (0.89, 0.47), (0.93, 0.5), (0.95, 0.6), (0.98, 0.66)],
        "land": [(0.09, 0.72), (0.13, 0.6), (0.155, 0.23), (0.2, 0.22), (0.24, 0.2), (0.31, 0.26), (0.325, 0.6), (0.4, 0.69), (0.6, 0.66), (0.7, 0.65), (0.8, 0.7), (0.86, 0.62), (0.89, 0.6), (0.92, 0.64), (0.95, 0.72), (0.98, 0.74)]},
    "balm-in-gilead": {"crop": (0.05, 0.1, 1, 0.78), "on": "painting", "wide": 900, "slope": 0.14,
        "sky": [(0.05, 0.6), (0.1, 0.57), (0.2, 0.5), (0.3, 0.42), (0.4, 0.37), (0.5, 0.35), (0.55, 0.27), (0.65, 0.22), (0.72, 0.17), (0.77, 0.16), (0.9, 0.17), (1, 0.13)],
        "land": [(0.05, 0.76), (0.1, 0.7), (0.2, 0.64), (0.3, 0.56), (0.4, 0.5), (0.5, 0.45), (0.55, 0.4), (0.65, 0.35), (0.72, 0.29), (0.77, 0.28), (0.9, 0.29), (1, 0.27)]},
    "la-paloma": {"crop": (0.26, 0.42, 0.735, 0.64), "on": "painting", "wide": 760, "slope": 0.08,
        "sky": [(0.26, 0.55), (0.33, 0.53), (0.337, 0.43), (0.352, 0.43), (0.362, 0.53), (0.44, 0.515), (0.49, 0.515), (0.5, 0.535), (0.82, 0.535), (0.835, 0.545)],
        "land": [(0.26, 0.62), (0.33, 0.6), (0.342, 0.47), (0.35, 0.47), (0.36, 0.58), (0.44, 0.565), (0.49, 0.565), (0.5, 0.57), (0.82, 0.575), (0.835, 0.6)]},
    "tzur-mishelo": {"crop": (0, 0.12, 1, 0.42), "on": "photo", "wide": 1000, "slope": 0.2,
        "sky": [(0, 0.2), (0.15, 0.21), (0.25, 0.185), (0.4, 0.18), (0.5, 0.165), (0.6, 0.14), (0.65, 0.135), (0.75, 0.145), (0.85, 0.14), (1, 0.19)],
        "land": [(0, 0.27), (0.15, 0.265), (0.25, 0.245), (0.4, 0.235), (0.5, 0.225), (0.6, 0.195), (0.65, 0.185), (0.75, 0.2), (0.85, 0.205), (1, 0.25)]},
    "locus-iste": {"crop": (0.2, 0.02, 0.81, 0.79), "on": "painting", "wide": 480, "slope": 0.05,
        "sky": [(0.2, 0.48), (0.26, 0.39), (0.36, 0.39), (0.418, 0.292), (0.428, 0.296), (0.438, 0.292), (0.48, 0.41), (0.65, 0.41), (0.66, 0.12), (0.67, 0.03), (0.7, 0.14), (0.74, 0.26), (0.78, 0.34), (0.8, 0.5), (0.81, 0.6)],
        "land": [(0.2, 0.62), (0.26, 0.47), (0.36, 0.47), (0.42, 0.36), (0.44, 0.36), (0.48, 0.48), (0.65, 0.48), (0.672, 0.22), (0.676, 0.1), (0.69, 0.22), (0.72, 0.34), (0.75, 0.44), (0.785, 0.6), (0.81, 0.74)]},
    "befiehl-du-deine-wege": {"crop": (0.5, 0.17, 0.97, 0.6), "on": "photo", "wide": 680, "slope": 0.12,
        "sky": [(0.5, 0.46), (0.64, 0.46), (0.65, 0.38), (0.665, 0.36), (0.68, 0.46), (0.72, 0.45), (0.75, 0.4), (0.775, 0.4), (0.79, 0.26), (0.805, 0.17), (0.82, 0.26), (0.835, 0.42), (0.85, 0.47), (0.97, 0.47)],
        "land": [(0.5, 0.56), (0.64, 0.55), (0.68, 0.55), (0.72, 0.52), (0.755, 0.48), (0.775, 0.47), (0.795, 0.4), (0.807, 0.28), (0.815, 0.4), (0.83, 0.5), (0.85, 0.55), (0.97, 0.55)]},
    "wer-hat-dich-so-geschlagen": {"crop": (0, 0.16, 1, 0.415), "on": "photo", "wide": 1000, "slope": 0.18,
        "sky": [(0, 0.21), (0.1, 0.255), (0.15, 0.282), (0.18, 0.293), (0.22, 0.285), (0.3, 0.262), (0.4, 0.2), (0.5, 0.17), (0.6, 0.185), (0.7, 0.205), (0.8, 0.185), (0.9, 0.165), (1, 0.16)],
        "land": [(0, 0.27), (0.1, 0.3), (0.18, 0.31), (0.23, 0.315), (0.3, 0.3), (0.4, 0.26), (0.5, 0.24), (0.6, 0.25), (0.7, 0.26), (0.8, 0.25), (0.9, 0.22), (1, 0.22)]},
    "wie-lieblich-sind-deine-wohnungen": {"crop": (0.24, 0.02, 0.9, 0.9), "on": "painting", "wide": 420, "slope": 0.02,
        "sky": [(0.24, 0.58), (0.7, 0.58), (0.75, 0.57), (0.75, 0.32), (0.78, 0.15), (0.815, 0.05), (0.825, 0.05), (0.86, 0.15), (0.895, 0.27), (0.9, 0.5)],
        "land": [(0.24, 0.65), (0.7, 0.66), (0.76, 0.65), (0.785, 0.35), (0.8, 0.22), (0.818, 0.12), (0.825, 0.12), (0.845, 0.22), (0.875, 0.35), (0.885, 0.6)]},
    "blow-boys-blow": {"crop": (0.3, 0.15, 1, 0.5), "on": "photo", "wide": 560, "slope": 0.12,
        "sky": [(0.3, 0.31), (0.36, 0.27), (0.42, 0.24), (0.5, 0.23), (0.53, 0.19), (0.55, 0.19), (0.6, 0.23), (0.66, 0.21), (0.73, 0.2), (0.74, 0.16), (0.8, 0.165), (0.82, 0.2), (0.9, 0.18), (1, 0.165)],
        "land": [(0.3, 0.42), (0.36, 0.33), (0.42, 0.3), (0.5, 0.29), (0.53, 0.27), (0.55, 0.27), (0.6, 0.28), (0.66, 0.26), (0.73, 0.255), (0.75, 0.23), (0.79, 0.23), (0.82, 0.25), (0.9, 0.25), (1, 0.23)]},
    "bully-in-the-alley": {"crop": (0, 0.12, 0.93, 0.48), "on": "photo", "wide": 580, "slope": 0.14,
        "sky": [(0, 0.17), (0.12, 0.13), (0.25, 0.15), (0.36, 0.14), (0.45, 0.15), (0.55, 0.18), (0.65, 0.23), (0.75, 0.26), (0.82, 0.31), (0.87, 0.35), (0.93, 0.4)],
        "land": [(0, 0.22), (0.12, 0.2), (0.25, 0.21), (0.36, 0.2), (0.45, 0.22), (0.55, 0.26), (0.65, 0.29), (0.75, 0.31), (0.82, 0.38), (0.87, 0.42), (0.93, 0.47)]},
    "once-in-royal-davids-city": {"crop": (0.5, 0.25, 1, 0.85), "on": "photo", "wide": 440, "slope": 0.02,
        "sky": [(0.5, 0.45), (0.6, 0.41), (0.62, 0.36), (0.64, 0.41), (0.86, 0.4), (0.885, 0.38), (0.89, 0.32), (0.91, 0.32), (0.92, 0.36), (0.93, 0.26), (0.99, 0.26), (1, 0.4)],
        "land": [(0.5, 0.55), (0.6, 0.52), (0.86, 0.52), (0.9, 0.42), (0.92, 0.43), (0.945, 0.37), (0.97, 0.37), (1, 0.55)]},
    "we-gather-together": {"crop": (0.08, 0.1, 0.92, 0.64), "on": "painting", "wide": 520, "slope": 0.03,
        "sky": [(0.08, 0.47), (0.13, 0.4), (0.15, 0.34), (0.2, 0.27), (0.22, 0.265), (0.43, 0.265), (0.44, 0.27), (0.64, 0.27), (0.645, 0.2), (0.66, 0.19), (0.68, 0.14), (0.72, 0.125), (0.77, 0.12), (0.81, 0.13), (0.84, 0.17), (0.865, 0.2), (0.875, 0.4), (0.89, 0.45), (0.92, 0.55)],
        "land": [(0.08, 0.56), (0.13, 0.5), (0.16, 0.4), (0.22, 0.31), (0.44, 0.32), (0.65, 0.32), (0.665, 0.24), (0.7, 0.17), (0.75, 0.15), (0.8, 0.17), (0.83, 0.21), (0.85, 0.25), (0.86, 0.45), (0.88, 0.55), (0.92, 0.62)]},
    "hey-ho-nobody-home": {"crop": (0.6, 0.14, 0.93, 0.39), "on": "painting", "wide": 620, "slope": 0.04,
        "sky": [(0.6, 0.24), (0.62, 0.22), (0.66, 0.195), (0.7, 0.2), (0.76, 0.23), (0.79, 0.24), (0.795, 0.18), (0.82, 0.17), (0.85, 0.145), (0.868, 0.145), (0.872, 0.29), (0.93, 0.31)],
        "land": [(0.6, 0.33), (0.62, 0.28), (0.66, 0.27), (0.7, 0.27), (0.76, 0.3), (0.79, 0.32), (0.81, 0.23), (0.84, 0.22), (0.855, 0.18), (0.862, 0.18), (0.866, 0.34), (0.93, 0.36)]},
    "will-ye-no-come-back-again": {"crop": (0.12, 0.1, 0.68, 0.43), "on": "painting", "wide": 620, "slope": (0.34, 0.14),
        "sky": [(0.12, 0.12), (0.18, 0.18), (0.23, 0.23), (0.3, 0.235), (0.4, 0.235), (0.45, 0.27), (0.5, 0.28), (0.55, 0.31), (0.6, 0.345), (0.68, 0.39)],
        "land": [(0.12, 0.22), (0.18, 0.26), (0.23, 0.3), (0.3, 0.3), (0.4, 0.3), (0.45, 0.34), (0.5, 0.355), (0.55, 0.38), (0.6, 0.405), (0.68, 0.425)]},
    "los-pollitos-dicen": {"crop": (0.38, 0.3, 0.92, 0.492), "on": "painting", "wide": 900, "slope": (0.14, 0.16), "cool": 0.62,
        "sky": [(0.38, 0.425), (0.41, 0.41), (0.46, 0.38), (0.52, 0.345), (0.555, 0.318), (0.58, 0.3), (0.62, 0.3), (0.66, 0.31), (0.72, 0.318), (0.755, 0.338), (0.785, 0.355), (0.83, 0.335), (0.865, 0.325), (0.92, 0.33)],
        "land": [(0.38, 0.47), (0.41, 0.462), (0.46, 0.435), (0.52, 0.4), (0.555, 0.37), (0.58, 0.342), (0.62, 0.342), (0.66, 0.355), (0.72, 0.36), (0.755, 0.385), (0.785, 0.395), (0.83, 0.378), (0.865, 0.368), (0.92, 0.375)]},
}


def pictures(media: Path, song: str, name: str):
    """The painting, and the photo it was made from laid exactly over it."""
    painting, photo = (cv2.imread(str(media / song / f"{name}{end}-1440.webp")) for end in ("-wc", ""))
    finder = cv2.SIFT_create(4000)
    (at, a), (to, b) = (finder.detectAndCompute(cv2.cvtColor(im, cv2.COLOR_BGR2GRAY), None) for im in (photo, painting))
    pairs = [m for m, n in cv2.BFMatcher().knnMatch(a, b, k=2) if m.distance < 0.75 * n.distance]
    move, _ = cv2.estimateAffinePartial2D(np.float32([at[m.queryIdx].pt for m in pairs]), np.float32([to[m.trainIdx].pt for m in pairs]), ransacReprojThreshold=4)
    return painting, cv2.warpAffine(photo, move, painting.shape[1::-1], borderMode=cv2.BORDER_REPLICATE)


def land(look, high, low):
    """Where the land is: 255, and 0 for the sky."""
    rows = np.arange(look.shape[0])[:, None]
    seeds = np.where(rows < (high + low)[None] / 2, cv2.GC_PR_BGD, cv2.GC_PR_FGD).astype("uint8")
    seeds[rows <= high[None]] = cv2.GC_BGD
    seeds[rows >= low[None]] = cv2.GC_FGD
    cv2.grabCut(look, seeds, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    cut = np.where((seeds == cv2.GC_FGD) | (seeds == cv2.GC_PR_FGD), 255, 0).astype("uint8")
    cut = cv2.morphologyEx(cut, cv2.MORPH_CLOSE, np.ones((3, 3)))
    _, parts, sizes, _ = cv2.connectedComponentsWithStats(cut, connectivity=4)
    cut = np.where(parts == 1 + np.argmax(sizes[1:, 4]), 255, 0).astype("uint8")  # one piece: nothing hangs in the sky
    count, parts, sizes, _ = cv2.connectedComponentsWithStats(255 - cut)
    for i in range(1, count):
        if sizes[i, 4] < 600 or sizes[i, 1] > 2:
            cut[parts == i] = 255
    return cv2.erode(cut, cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3)))


def bled(paint, cut):
    """The land's color run out past its edge, so no sky shows along it."""
    paint, known = paint.copy(), cut.copy()
    mean = paint[cut > 0].mean(0)
    for _ in range(16):
        wider = cv2.dilate(known, np.ones((3, 3)))
        ring = (wider > 0) & (known == 0)
        total = cv2.blur((paint * (known[..., None] > 0)).astype("float32"), (3, 3))
        share = cv2.blur((known > 0).astype("float32"), (3, 3))
        paint[ring] = (total / np.maximum(share, 1e-3)[..., None])[ring].clip(0, 255)
        known = wider
    paint[known == 0] = mean
    return paint


def cooled(paint, cut, much):
    """The sunset taken out of the land: its own lights and darks, a little clearer, in the blue violet of far hills, their tops still warm."""
    light = cv2.cvtColor(paint, cv2.COLOR_BGR2GRAY).astype("float32") / 255
    light = np.clip(light + 0.9 * (light - cv2.GaussianBlur(light, (0, 0), 24)), 0, 1)
    low, high = np.percentile(light[cut > 0], (3, 97))
    steps = np.float32([(104, 74, 78), (150, 112, 116), (178, 156, 172), (186, 196, 222)])  # blue, green, red
    share = np.clip((light - low) / (high - low), 0, 1) * (len(steps) - 1)
    far = np.dstack([np.interp(share, range(len(steps)), steps[:, i]) for i in range(3)])
    return np.clip(paint * (1 - much) + far * much, 0, 255).astype("uint8")


def finer(paint, cut, size):
    """A small place in a large painting, drawn larger: its washes keep their edges, and so does its skyline."""
    paint = cv2.bilateralFilter(cv2.resize(paint, size, interpolation=cv2.INTER_CUBIC), 9, 28, 5)
    paint = cv2.addWeighted(paint, 1.9, cv2.GaussianBlur(paint, (0, 0), 2.6), -0.9, 0)
    cut = cv2.GaussianBlur(cv2.resize(cut, size, interpolation=cv2.INTER_CUBIC), (0, 0), 1.2).astype("float32")
    return paint, ((cut - 128) * 3 + 128).clip(0, 255).astype("uint8")


def sloped(cut, foot, share):
    """The sides carved down to the horizon, a little rough, as a hill's are."""
    tall, wide = cut.shape
    x = np.arange(wide)
    top = np.where(cut.any(0), cut.argmax(0), foot).astype("float32")
    left, right = share if isinstance(share, tuple) else (share, share)
    side = np.clip(np.maximum(1 - x / (wide * left), 1 - (wide - 1 - x) / (wide * right)), 0, 1)
    side = side * side * (3 - 2 * side)
    over = int(wide * 0.06) | 1
    smooth = cv2.GaussianBlur(cv2.erode(top[None], np.ones((1, over))), (over, 1), 0)[0]
    roll = np.random.default_rng(7)
    rough = sum(np.interp(x, np.arange(0, wide + step, step), roll.uniform(-1, 1, len(np.arange(0, wide + step, step)))) * much for step, much in ((24, 0.02), (7, 0.008)))
    edge = np.where(side > 0, smooth + side * (foot + 4 - smooth).clip(0) + rough * tall * np.minimum(1, side * 6), -9)
    return np.minimum(cut, (np.clip((np.arange(tall)[:, None] - edge[None]) / 2.2 + 0.5, 0, 1) * 255).astype("uint8"))


def make(media: Path, song: str, name: str) -> None:
    marks = MARKS[song]
    painting, photo = pictures(media, song, name)
    tall, wide = painting.shape[:2]
    left, top, right, foot = marks["crop"]
    x0, x1, y0, y1 = int(left * wide), int(right * wide), max(0, int(top * tall) - 6), int(min(1, foot + 0.12 * (foot - top)) * tall)
    paint = painting[y0:y1, x0:x1]
    look = cv2.bilateralFilter(photo if marks["on"] == "photo" else painting, 7, 30, 5)[y0:y1, x0:x1]
    across = (np.arange(x1 - x0) + x0) / wide
    high, low = (np.interp(across, [x for x, _ in marks[line]], [y for _, y in marks[line]]) * tall - y0 for line in ("sky", "land"))
    cut = land(look, high, low)
    if marks.get("cool"):
        paint = cooled(paint, cut, marks["cool"])
    paint = bled(paint, cut)
    foot = foot * tall - y0
    if marks["slope"]:
        cut = sloped(cut, foot, marks["slope"])
    first = max(0, int(np.where(cut.any(1))[0][0]) - 4)
    paint, cut, foot = paint[first:], cut[first:], foot - first
    level = foot / cut.shape[0]
    size = (marks["wide"], round(cut.shape[0] * marks["wide"] / cut.shape[1]))
    paint, cut = finer(paint, cut, size) if size[0] > cut.shape[1] else (cv2.resize(paint, size, interpolation=cv2.INTER_AREA), cv2.resize(cv2.GaussianBlur(cut, (3, 3), 0), size, interpolation=cv2.INTER_AREA))
    done = np.dstack([paint[..., ::-1], cut])
    file = OUT / f"{song}.webp"
    for quality in range(80, 30, -4):
        Image.fromarray(done, "RGBA").save(file, quality=quality, alpha_quality=80, method=6)
        if file.stat().st_size <= MOST:
            break
    print(f"{song}: size: [{size[0]}, {size[1]}], horizon: {level:.3f}, {file.stat().st_size} bytes at quality {quality}")


if __name__ == "__main__":
    stories = Path(sys.argv[1]) / "templates/library/stories"
    paintings = json.loads((stories / "paintings.json").read_text())
    for song in sys.argv[2:] or MARKS:
        make(stories / "media", song, paintings[song]["picture"])

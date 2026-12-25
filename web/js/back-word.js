// The word on the way back (Hillel's learning screens, 2026-12-24): where it goes, "Home", "Course" or "Songs", when that's known,
// else Back. The page someone came from, never the one we'd guess (js/router.js backPath).

import { tk } from './i18n.js';
import { backPath } from './router.js';

const HOME = { word: tk('common.backHome'), label: tk('home.back') };
const SONGS = { word: tk('common.backSongs'), label: tk('common.backToSongs') };
const COURSE = { word: tk('common.backCourse'), label: tk('course.backToCourse') };
const BACK = { word: tk('common.back'), label: tk('common.back') };

/** The way back's word and its whole name, as t()'s keys. `fallback`: null where a screen has its own way out; `songs`: a song's page, where Home is where the songs are. Pure but for the history. */
export function backWord(fallback = '/', { songs = false } = {}) {
    if (fallback === null) return BACK;
    const path = backPath(fallback);
    if (path === '/') return songs ? SONGS : HOME;
    return /^\/learn\/?$|^\/learn\/c\//.test(path) ? COURSE : BACK;
}

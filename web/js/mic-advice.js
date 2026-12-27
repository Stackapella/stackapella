// "Let's get your mic working", its words: what each cause means and the steps for each browser and device. Loaded with the dialog
// that shows them (components/mic-help.js), as every first visit loads mic-help.js, which only knows what went wrong.

import { tk } from './i18n.js';
import { deviceOf, diagnose } from './mic-help.js';

/** Each cause: a heading and what it means, in plain words. */
export const CAUSES = {
    blocked: { title: tk('micHelp.cause.blocked'), body: tk('micHelp.cause.blockedBody'), short: tk('micHelp.cause.blockedShort') },
    notFound: { title: tk('micHelp.cause.notFound'), body: tk('micHelp.cause.notFoundBody') },
    inUse: { title: tk('micHelp.cause.inUse'), body: tk('micHelp.cause.inUseBody') },
    insecure: { title: tk('micHelp.cause.insecure'), body: tk('micHelp.cause.insecureBody') },
    inApp: { title: tk('micHelp.cause.inApp'), body: tk('micHelp.cause.inAppBody') },
    unsupported: { title: tk('micHelp.cause.unsupported'), body: tk('micHelp.cause.unsupportedBody') },
    other: { title: tk('micHelp.cause.other'), body: tk('micHelp.cause.otherBody') },
    macFirefox: { title: tk('micHelp.cause.macFirefox'), body: tk('micHelp.cause.macFirefoxBody') },
};

/**
 * The steps to allow the mic, per browser and device, short and numbered, with the menus' own
 * names (checked against current versions in October 2026). `browser` fills {browser} for the
 * iPhone browsers that share their steps.
 */
export const PLATFORMS = {
    iosSafari: { name: tk('micHelp.platform.iosSafari'), browser: 'Safari', steps: [tk('micHelp.steps.iosSafari.one'), tk('micHelp.steps.iosSafari.two'), tk('micHelp.steps.iosSafari.three'), tk('micHelp.steps.iosSafari.four')] }, // i18n-ignore: a product name
    iosChrome: { name: tk('micHelp.platform.iosChrome'), browser: 'Chrome', steps: [tk('micHelp.steps.iosBrowser.one'), tk('micHelp.steps.iosBrowser.two'), tk('micHelp.steps.iosBrowser.three')] }, // i18n-ignore: a product name
    iosFirefox: { name: tk('micHelp.platform.iosFirefox'), browser: 'Firefox', steps: [tk('micHelp.steps.iosBrowser.one'), tk('micHelp.steps.iosBrowser.two'), tk('micHelp.steps.iosBrowser.three')] }, // i18n-ignore: a product name
    iosEdge: { name: tk('micHelp.platform.iosEdge'), browser: 'Edge', steps: [tk('micHelp.steps.iosBrowser.one'), tk('micHelp.steps.iosBrowser.two'), tk('micHelp.steps.iosBrowser.three')] }, // i18n-ignore: a product name
    iosApp: { name: tk('micHelp.platform.iosApp'), browser: 'Stackapella', steps: [tk('micHelp.steps.iosApp.one'), tk('micHelp.steps.iosApp.two'), tk('micHelp.steps.iosApp.three')] }, // i18n-ignore: a product name
    iosOther: { name: tk('micHelp.platform.iosOther'), steps: [tk('micHelp.steps.iosOther.one'), tk('micHelp.steps.iosOther.two')] },
    androidChrome: { name: tk('micHelp.platform.androidChrome'), steps: [tk('micHelp.steps.androidChrome.one'), tk('micHelp.steps.androidChrome.two'), tk('micHelp.steps.androidChrome.three'), tk('micHelp.steps.androidChrome.four')] },
    samsung: { name: tk('micHelp.platform.samsung'), steps: [tk('micHelp.steps.samsung.one'), tk('micHelp.steps.samsung.two'), tk('micHelp.steps.samsung.three')] },
    androidFirefox: { name: tk('micHelp.platform.androidFirefox'), steps: [tk('micHelp.steps.androidFirefox.one'), tk('micHelp.steps.androidFirefox.two'), tk('micHelp.steps.androidFirefox.three')] },
    // On a computer, two steps (77.png): Try again, at the bottom, is the third.
    chrome: { name: tk('micHelp.platform.chrome'), steps: [tk('micHelp.steps.chrome.one'), tk('micHelp.steps.chrome.two')] },
    edge: { name: tk('micHelp.platform.edge'), steps: [tk('micHelp.steps.edge.one'), tk('micHelp.steps.edge.two')] },
    firefox: { name: tk('micHelp.platform.firefox'), steps: [tk('micHelp.steps.firefox.one'), tk('micHelp.steps.firefox.two')] },
    safari: { name: tk('micHelp.platform.safari'), steps: [tk('micHelp.steps.safari.one'), tk('micHelp.steps.safari.two')] },
};

/** "For Chrome on Mac": each platform's browser and device, in words. */
export const BROWSER_WORDS = {
    iosSafari: [tk('micHelp.browser.safari'), tk('micHelp.device.ios')],
    iosChrome: [tk('micHelp.browser.chrome'), tk('micHelp.device.ios')],
    iosFirefox: [tk('micHelp.browser.firefox'), tk('micHelp.device.ios')],
    iosEdge: [tk('micHelp.browser.edge'), tk('micHelp.device.ios')],
    iosApp: [tk('micHelp.browser.app'), tk('micHelp.device.ios')],
    iosOther: [tk('micHelp.browser.inApp'), tk('micHelp.device.ios')],
    androidChrome: [tk('micHelp.browser.chrome'), tk('micHelp.device.android')],
    samsung: [tk('micHelp.browser.samsung'), tk('micHelp.device.android')],
    androidFirefox: [tk('micHelp.browser.firefox'), tk('micHelp.device.android')],
    chrome: [tk('micHelp.browser.chrome'), null],
    edge: [tk('micHelp.browser.edge'), null],
    firefox: [tk('micHelp.browser.firefox'), null],
    safari: [tk('micHelp.browser.safari'), tk('micHelp.device.mac')],
};
export const DEVICE_WORDS = { mac: tk('micHelp.device.mac'), windows: tk('micHelp.device.windows'), ios: tk('micHelp.device.ios'), android: tk('micHelp.device.android'), other: tk('micHelp.device.computer') };

/** The small drawing beside the steps (77.png): the icon to click in the address bar, and the switch. */
export const DRAWINGS = {
    chrome: { icon: 'sliders', label: tk('micHelp.drawing.microphone') },
    edge: { icon: 'lock', label: tk('micHelp.drawing.microphone') },
    firefox: { icon: 'mic', label: tk('micHelp.drawing.microphone') },
    androidChrome: { icon: 'sliders', label: tk('micHelp.drawing.microphone') },
    androidFirefox: { icon: 'lock', label: tk('micHelp.drawing.microphone') },
};

/** A step's words in parts, **like this** in bold (the settings' own names), never as markup. */
export function boldParts(text) {
    return String(text).split(/\*\*(.+?)\*\*/).map((part, i) => ({ text: part, bold: i % 2 === 1 })).filter((p) => p.text);
}

/** The system's own switch, under the browser's steps, when the mic may be off for the whole browser. */
export const SYSTEMS = {
    mac: { name: tk('micHelp.system.mac'), steps: [tk('micHelp.steps.mac.one'), tk('micHelp.steps.mac.two')] },
    macFirefox: { name: tk('micHelp.platform.firefox'), steps: [tk('micHelp.steps.mac.one'), tk('micHelp.steps.macFirefox.two'), tk('micHelp.steps.macFirefox.three')] },
    windows: { name: tk('micHelp.system.windows'), steps: [tk('micHelp.steps.windows.one'), tk('micHelp.steps.windows.two')] },
};

/**
 * Everything the modal shows for `error` on this device: the cause, this browser's steps first,
 * the system's switch when it may be off, whether to offer Reload (iOS, where a change in Settings
 * or a stuck mic needs it) and Copy link (an app's own browser). Pure: tested per user agent.
 */
export function adviceFor(error, { userAgent, standalone = false, touchPoints = 0, secure = true, framed = false, hasMediaDevices = true } = {}) {
    const device = deviceOf(userAgent, { standalone, touchPoints });
    const said = diagnose(error, { inApp: device.inApp, secure, framed, hasMediaDevices });
    // Firefox on a Mac says "no mic" when the Mac itself keeps the mic from it (Hillel, 2026-12-23: Allow was tapped, and
    // the app said it couldn't find a mic). The Mac's own switch comes first there; it is still counted as notFound.
    const cause = said === 'notFound' && device.os === 'mac' && device.platform === 'firefox' ? 'macFirefox' : said;
    const platform = device.inApp && device.os === 'ios' ? 'iosOther' : device.platform;
    return {
        cause,
        device,
        platform,
        // The steps matter when something said no; when the mic is busy or missing, they're a fallback.
        showSteps: ['blocked', 'other', 'unsupported', 'macFirefox'].includes(cause),
        system: ['mac', 'windows'].includes(device.os) && ['blocked', 'notFound', 'other'].includes(cause) ? device.os : null,
        reload: device.os === 'ios' && cause !== 'inApp' && cause !== 'insecure',
        copyLink: cause === 'inApp' || cause === 'unsupported',
    };
}

// Where sign-in and sign-up go next (`?next=`), and where a verified sign-up goes when its email's link opens in another
// tab (contract: auth.register's and auth.verification.resend's `intended`, kept by the server with the link's token, and
// auth.verify's answer). A path in this app only, never another site: the server checks the same (IntendedUrl::app), and
// this checks again whatever it reads. Pure, no imports.

/** A path inside the app, else Home: never another site (`//`, a scheme, a backslash) and never a server address. */
export function safeNext(next) {
    return typeof next === 'string' && next.length <= 2000 && /^\/(?!\/)(?!(?:api|auth|dev)(?:[/?]|$))[\w\-/?=&%.]*$/.test(next) ? next : '/';
}

/** The body's `intended` for a sign-up or a verification resend: the tab's next, left out when it's only Home. */
export function intendedField(next) {
    const path = safeNext(next);
    return path === '/' ? {} : { intended: path };
}

/**
 * Where a verified sign-up goes on Continue: this tab's own next when it has one (the sign-up's own tab), else the path
 * the server kept with the link (the email opened in a new tab, which has no next of its own), checked again here.
 */
export function afterVerify(tabNext, kept) {
    const own = safeNext(tabNext);
    return own !== '/' ? own : safeNext(kept);
}

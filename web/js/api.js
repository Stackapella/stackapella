// The only module that calls /api (docs/parallel-agents-plan.md, "Testing the contract from both
// sides"). One function per contract operation, named after it (`api.admin.flags.update`), and the
// contract's general rules in one place (contract/api.md, "The general rules"):
// - JSON both ways, with `Accept` and `X-App-Version` on every call;
// - the session cookie, and Laravel's CSRF token (the `XSRF-TOKEN` cookie, sent back as
//   `X-XSRF-TOKEN`) on every change; a 419 refreshes it with a GET and retries once;
// - a refusal becomes an ApiError with the contract's stable `code`, which the screens word;
// - no answer at all ends too, as an ApiError `offline` (js/silence.js): a question after 15 s without a sign of life, and
//   what a run of the app's own saves asks after 60. A change someone pressed is never ended here: it may have reached the server.
//
// `?api=mock` on this machine answers from the contract's own examples (api-mock.js) instead of a
// server, so screens are built and tested against the same JSON the backend is checked against.

import { mockWanted } from './api-mode.js';
import { lastOnTheLine, onTheLine } from './request-line.js';
import { bodyOf, QUIET, sendFile, silence, uploadTime } from './silence.js';

/** The app's version, sent as X-App-Version; the server answers 426 when it's too old. */
export const APP_VERSION = '2026.10.26';

/** Each operation's method and path, as in contract/api.md's "Operations" table (a test compares them). The admin's come with its code (js/admin/operations.js). */
export const OPERATIONS = {
    // M2: the catalogue and the beta singers.
    'templates.catalogue': ['GET', '/api/templates'],
    'templates.openings': ['GET', '/api/templates/openings'],
    'beta.invite.show': ['GET', '/api/beta/invites/{token}'],
    'beta.invite.accept': ['POST', '/api/beta/invites/{token}/accept'],
    'beta.me.show': ['GET', '/api/beta/me'],
    'beta.agreement.show': ['GET', '/api/beta/agreement'],
    'beta.consent.create': ['POST', '/api/beta/consent'],
    'beta.credit.update': ['PUT', '/api/beta/credit'],
    'beta.aiLicence.show': ['GET', '/api/beta/ai-licence'],
    'ownChoir.show': ['GET', '/api/own-choir'],
    'ownChoir.consent': ['POST', '/api/own-choir/consent'],
    'ownChoir.requests.create': ['POST', '/api/own-choir/requests'],
    'ownChoir.requests.complete': ['POST', '/api/own-choir/requests/{id}/complete'],
    'ownChoir.requests.seen': ['POST', '/api/own-choir/requests/{id}/seen'],
    'singingTests.list': ['GET', '/api/singing-tests'],
    'singingTests.create': ['POST', '/api/singing-tests'],
    'singingTests.update': ['PATCH', '/api/singing-tests/{id}'],
    'singingTests.boards.show': ['GET', '/api/singing-tests/boards'],
    'ownChoir.requests.hold': ['POST', '/api/own-choir/requests/{id}/hold'],
    'ownChoir.requests.start': ['POST', '/api/own-choir/requests/{id}/start'],
    'ownChoir.requests.download': ['GET', '/api/own-choir/requests/{id}/download'],
    'ownChoir.requests.sound': ['PATCH', '/api/own-choir/requests/{id}/sound'],
    'ownChoir.requests.remake': ['POST', '/api/own-choir/requests/{id}/remake'],
    // The choir gallery (docs/choir-gallery-plan.md, behind choir_gallery): a ready song's share, heard by staff first.
    'ownChoir.gallery.add': ['POST', '/api/own-choir/requests/{id}/gallery'],
    'ownChoir.gallery.remove': ['DELETE', '/api/own-choir/requests/{id}/gallery'],
    'ownChoir.gallery.list': ['GET', '/api/own-choir/gallery'], // the site's (public)
    'ownChoir.gallery.show': ['GET', '/api/own-choir/gallery/{id}'], // the site's (public)
    // A choir with friends (docs/choir-together-plan.md, behind own_choir_together).
    'ownChoir.invites.create': ['POST', '/api/own-choir/requests/{id}/invites'],
    'ownChoir.invites.delete': ['DELETE', '/api/own-choir/invites/{id}'],
    'ownChoir.invites.show': ['GET', '/api/own-choir/join/{token}'],
    'ownChoir.invites.accept': ['POST', '/api/own-choir/join/{token}'],
    'ownChoir.members.complete': ['POST', '/api/own-choir/members/{id}/complete'],
    'ownChoir.members.delete': ['DELETE', '/api/own-choir/members/{id}'],
    'ownChoir.requests.delete': ['DELETE', '/api/own-choir/requests/{id}'],
    'ownChoir.delete': ['DELETE', '/api/own-choir'],
    'ownChoir.voice.delete': ['DELETE', '/api/own-choir/voice'],
    'ownChoir.voice.useNew': ['POST', '/api/own-choir/voice/use-new'],
    'beta.aiLicence.accept': ['POST', '/api/beta/ai-licence'],
    'beta.aiLicence.update': ['PATCH', '/api/beta/ai-licence'],
    'beta.aiLicence.withdraw': ['POST', '/api/beta/ai-licence/withdraw'],
    'beta.parts.list': ['GET', '/api/beta/parts'],
    // M6: sharing (contract/api.md, "Sharing: harmonies, videos and reports")
    'harmonies.create': ['POST', '/api/harmonies'],
    'harmonies.complete': ['POST', '/api/harmonies/{id}/complete'],
    'harmonies.list': ['GET', '/api/harmonies'],
    'harmonies.show': ['GET', '/api/harmonies/{id}'],
    'harmonies.update': ['PATCH', '/api/harmonies/{id}'],
    'harmonies.delete': ['DELETE', '/api/harmonies/{id}'],
    'videos.create': ['POST', '/api/harmonies/{id}/videos'],
    'videos.show': ['GET', '/api/videos/{id}'],
    'reports.create': ['POST', '/api/reports'],
    // M9: Event Schedule together (contract/api.md, "Event Schedule together")
    'eventSchedule.connection.show': ['GET', '/api/event-schedule/connection'],
    'eventSchedule.connect.create': ['POST', '/api/event-schedule/connect'],
    'eventSchedule.connect.finish': ['POST', '/api/event-schedule/connect/finish'],
    'eventSchedule.connect.key': ['POST', '/api/event-schedule/connect/key'],
    'eventSchedule.connection.update': ['PATCH', '/api/event-schedule/connection'],
    'eventSchedule.connection.delete': ['DELETE', '/api/event-schedule/connection'],
    'eventSchedule.schedules.list': ['GET', '/api/event-schedule/schedules'],
    'eventSchedule.types.list': ['GET', '/api/event-schedule/appointment-types'],
    'coaches.slots': ['GET', '/api/coaches/{handle}/offerings/{id}/slots'],
    'groups.eventSchedule.update': ['PUT', '/api/groups/{id}/event-schedule'],
    'groups.eventSchedule.delete': ['DELETE', '/api/groups/{id}/event-schedule'],
    'groups.eventSchedule.members': ['GET', '/api/groups/{id}/event-schedule/members'],
    'groups.rehearsals.list': ['GET', '/api/groups/{id}/rehearsals'],
    'groups.rehearsals.songs': ['PUT', '/api/groups/{id}/rehearsals/{event}/songs'],
    // M8: coaching, without the directory (contract/api.md, "Coaching, without the directory")
    'coach.application.show': ['GET', '/api/coach/application'],
    'coach.application.create': ['POST', '/api/coach/application'],
    'coach.profile.show': ['GET', '/api/coach/profile'],
    'coach.profile.update': ['PATCH', '/api/coach/profile'],
    'coach.connect.create': ['POST', '/api/coach/connect'],
    'coach.connect.show': ['GET', '/api/coach/connect'],
    'coach.offerings.list': ['GET', '/api/coach/offerings'],
    'coach.offerings.create': ['POST', '/api/coach/offerings'],
    'coach.offerings.update': ['PATCH', '/api/coach/offerings/{id}'],
    'coach.packs.list': ['GET', '/api/coach/packs'],
    'coach.packs.save': ['PUT', '/api/coach/packs/{id}'],
    'coach.packs.submit': ['POST', '/api/coach/packs/{id}/submit'],
    'coaches.show': ['GET', '/api/coaches/{handle}'],
    'engagements.create': ['POST', '/api/engagements'],
    'engagements.list': ['GET', '/api/engagements'],
    'engagements.show': ['GET', '/api/engagements/{id}'],
    'engagements.accept': ['POST', '/api/engagements/{id}/accept'],
    'engagements.decline': ['POST', '/api/engagements/{id}/decline'],
    'engagements.cancel': ['POST', '/api/engagements/{id}/cancel'],
    'engagements.report': ['POST', '/api/engagements/{id}/report'],
    'reviews.create': ['POST', '/api/engagements/{id}/reviews'],
    'reviews.save': ['PUT', '/api/reviews/{id}'],
    'reviews.deliver': ['POST', '/api/reviews/{id}/deliver'],
    'reviews.unsend': ['POST', '/api/reviews/{id}/unsend'],
    'reviews.followup': ['POST', '/api/reviews/{id}/follow-up'],
    'reviews.answer': ['POST', '/api/reviews/{id}/answer'],
    'reviews.media.create': ['POST', '/api/reviews/{id}/media'],
    'reviews.media.complete': ['POST', '/api/review-media/{id}/complete'],
    'messages.list': ['GET', '/api/engagements/{id}/messages'],
    'messages.create': ['POST', '/api/engagements/{id}/messages'],
    'ratings.create': ['POST', '/api/engagements/{id}/rating'],
    'ratings.reply': ['POST', '/api/ratings/{id}/reply'],
    'packs.mine': ['GET', '/api/packs/mine'],
    'teacher.links.create': ['POST', '/api/teacher-links'],
    'teacher.links.show': ['GET', '/api/teacher/{token}'],
    'teacher.links.accept': ['POST', '/api/teacher/{token}'],
    // M7: making your own, together (contract/api.md, "Making your own, together")
    'templates.mine': ['GET', '/api/templates/mine'],
    'templates.check': ['POST', '/api/templates/check'],
    'templates.save': ['PUT', '/api/templates/{id}'],
    'templates.update': ['PATCH', '/api/templates/{id}'],
    'templates.delete': ['DELETE', '/api/templates/{id}'],
    'templates.recordings.create': ['POST', '/api/templates/{id}/recordings'],
    'templates.recordings.complete': ['POST', '/api/template-recordings/{id}/complete'],
    'templates.recordings.delete': ['DELETE', '/api/template-recordings/{id}'],
    'projects.shared': ['GET', '/api/projects/shared'],
    'projects.members.list': ['GET', '/api/projects/{id}/members'],
    'projects.members.delete': ['DELETE', '/api/projects/{id}/members/{memberId}'],
    'invites.create': ['POST', '/api/projects/{id}/invites'],
    'invites.list': ['GET', '/api/projects/{id}/invites'],
    'invites.revoke': ['DELETE', '/api/invites/{id}'],
    'invites.show': ['GET', '/api/join/{token}'],
    'invites.accept': ['POST', '/api/join/{token}'],
    'groups.list': ['GET', '/api/groups'],
    'groups.create': ['POST', '/api/groups'],
    'sets.create': ['POST', '/api/sets'],
    'sets.show': ['GET', '/api/sets/{code}'],
    'groups.show': ['GET', '/api/groups/{id}'],
    'groups.update': ['PATCH', '/api/groups/{id}'],
    'groups.delete': ['DELETE', '/api/groups/{id}'],
    'groups.link.create': ['POST', '/api/groups/{id}/link'],
    'groups.join.show': ['GET', '/api/choir/{token}'],
    'groups.join': ['POST', '/api/choir/{token}'],
    'groups.members.delete': ['DELETE', '/api/groups/{id}/members/{memberId}'],
    // Choir plans (docs/plus-sales-plan.md, behind choir_seats): card, invoice, Choir 25 to 60.
    'groups.plan.checkout': ['POST', '/api/groups/{id}/plan/checkout'],
    'groups.plan.invoice': ['POST', '/api/groups/{id}/plan/invoice'],
    'groups.plan.update': ['PATCH', '/api/groups/{id}/plan'],
    'groups.songs.create': ['POST', '/api/groups/{id}/songs'],
    'groups.tracks.create': ['POST', '/api/groups/{id}/tracks'],
    'groups.tracks.list': ['GET', '/api/groups/{id}/tracks'],
    'groups.tracks.scores.create': ['POST', '/api/groups/{id}/tracks/scores'],
    'groups.tracks.scores.complete': ['POST', '/api/groups/{id}/tracks/scores/{scoreId}/complete'],
    'groups.songs.delete': ['DELETE', '/api/groups/{id}/songs/{templateId}'],
    'groups.assignments.update': ['PUT', '/api/groups/{id}/songs/{templateId}/assignments'],
    'beta.submissions.create': ['POST', '/api/beta/submissions'],
    'beta.submissions.complete': ['POST', '/api/beta/submissions/{id}/complete'],
    'beta.feedback.create': ['POST', '/api/beta/feedback'],
    // M3: accounts and sign-in, and the admin's People.
    'counts.create': ['POST', '/api/counts'],
    'corrections.create': ['POST', '/api/corrections'],
    'live.beat': ['POST', '/api/live/beat'],
    'voices.wanted': ['GET', '/api/voices/wanted'],
    'voices.join': ['POST', '/api/voices/join'],
    'voices.share': ['POST', '/api/voices/share'], // Be the voice: a synced take offered as its part's guide
    'voices.summary': ['GET', '/api/voices/summary'],
    'voices.claims.list': ['GET', '/api/voices/claims'],
    'voices.claims.create': ['POST', '/api/voices/claims'],
    'voices.claims.delete': ['DELETE', '/api/voices/claims/{id}'],
    // Choir plans for staff (docs/plus-sales-plan.md): a group's plan, and a larger or founding plan set by hand in sudo.
    'school.classes.list': ['GET', '/api/school/classes'],
    'school.classes.create': ['POST', '/api/school/classes'],
    'school.classes.update': ['PATCH', '/api/school/classes/{id}'],
    'school.redeem': ['POST', '/api/school/redeem'],
    'school.licenses.list': ['GET', '/api/school/licenses'],
    'school.licenses.checkout': ['POST', '/api/school/licenses/checkout'],
    'school.licenses.invoice': ['POST', '/api/school/licenses/invoice'],
    'auth.config': ['GET', '/api/auth/config'],
    'auth.register': ['POST', '/api/auth/register'],
    'auth.verify': ['POST', '/api/auth/verify'],
    'auth.verifyCode': ['POST', '/api/auth/verify-code'],
    'auth.verification.resend': ['POST', '/api/auth/verification'],
    'auth.signin': ['POST', '/api/auth/sign-in'],
    'auth.signout': ['POST', '/api/auth/sign-out'],
    'auth.signout.everywhere': ['POST', '/api/auth/sign-out-everywhere'],
    'auth.password.forgot': ['POST', '/api/auth/password/forgot'],
    'auth.password.reset': ['POST', '/api/auth/password/reset'],
    'account.show': ['GET', '/api/account'],
    'account.update': ['PATCH', '/api/account'],
    'account.terms.accept': ['POST', '/api/account/terms'],
    'account.back.create': ['POST', '/api/account/back'],
    'account.partEmail.create': ['POST', '/api/account/part-email'],
    'account.partEmail.delete': ['DELETE', '/api/account/part-email'],
    'account.partEmail.show': ['GET', '/api/account/part-email'],
    'account.partEmail.update': ['PUT', '/api/account/part-email'],
    'account.handle.check': ['GET', '/api/account/handle'],
    'account.email.update': ['POST', '/api/account/email'],
    'account.email.confirm': ['POST', '/api/account/email/confirm'],
    'account.email.revert': ['POST', '/api/account/email/revert'],
    'account.password.update': ['PUT', '/api/account/password'],
    'account.methods.delete': ['DELETE', '/api/account/methods/{method}'],
    'account.avatar.update': ['POST', '/api/account/avatar'],
    'account.avatar.delete': ['DELETE', '/api/account/avatar'],
    'account.export.create': ['POST', '/api/account/export'],
    'account.export.show': ['GET', '/api/account/export'],
    'account.delete': ['DELETE', '/api/account'],
    // M4: cloud save.
    'sync.pull': ['GET', '/api/sync'],
    'projects.show': ['GET', '/api/projects/{id}'],
    'projects.save': ['PUT', '/api/projects/{id}'],
    'projects.delete': ['DELETE', '/api/projects/{id}'],
    'projects.restore': ['POST', '/api/projects/{id}/restore'],
    'parts.save': ['PUT', '/api/parts/{id}'],
    'parts.delete': ['DELETE', '/api/parts/{id}'],
    'takes.create': ['POST', '/api/takes'],
    'takes.complete': ['POST', '/api/takes/{id}/complete'],
    'takes.show': ['GET', '/api/takes/{id}'],
    'takes.restore': ['POST', '/api/takes/{id}/restore'],
    'takes.delete': ['DELETE', '/api/takes/{id}'],
    'parts.takes.list': ['GET', '/api/parts/{id}/takes'],
    'parts.takes.use': ['POST', '/api/parts/{id}/takes/{takeId}/use'],
    'bin.list': ['GET', '/api/bin'],
    'usage.show': ['GET', '/api/usage'],
    'account.learning.show': ['GET', '/api/account/learning'],
    'account.learning.update': ['PUT', '/api/account/learning'],
    // M5: Plus and billing, the score history, practice reminders.
    'templates.show': ['GET', '/api/templates/{id}'],
    // Geo rights: the visitor's country and the songs withheld there, for the site's song lists.
    'rights.here': ['GET', '/api/rights/here'],
    'courses.clips.list': ['GET', '/api/courses/{courseId}/clips'],
    'billing.prices': ['GET', '/api/billing/prices'],
    'billing.show': ['GET', '/api/billing'],
    'billing.checkout': ['POST', '/api/billing/checkout'],
    'billing.portal': ['POST', '/api/billing/portal'],
    'tracks.claim': ['POST', '/api/tracks/claim'],
    'mixes.claim': ['POST', '/api/mixes/claim'],
    'flightVideos.claim': ['POST', '/api/flight-videos/claim'],
    'projects.editable.update': ['PUT', '/api/projects/editable'],
    'scores.create': ['POST', '/api/scores'],
    'scores.list': ['GET', '/api/scores'],
    'reminders.show': ['GET', '/api/reminders'],
    'reminders.update': ['PUT', '/api/reminders'],
    'reminders.devices.create': ['POST', '/api/reminders/devices'],
    'reminders.devices.update': ['PUT', '/api/reminders/devices/{id}'],
    'reminders.devices.delete': ['DELETE', '/api/reminders/devices/{id}'],
    // M10: books (Invoice Ninja) and our own posts
    'invoiceNinja.connection.show': ['GET', '/api/coach/invoice-ninja'],
    'invoiceNinja.connect': ['POST', '/api/coach/invoice-ninja'],
    'invoiceNinja.connection.update': ['PATCH', '/api/coach/invoice-ninja'],
    'invoiceNinja.connection.delete': ['DELETE', '/api/coach/invoice-ninja'],
    'invoiceNinja.records.list': ['GET', '/api/coach/invoice-ninja/records'],
    'invoiceNinja.records.retry': ['POST', '/api/coach/invoice-ninja/records/{id}/retry'],
    // L: support, notices and refunds
    'support.create': ['POST', '/api/support'],
    'notices.list': ['GET', '/api/notices'],
    'notices.show': ['GET', '/api/notices/{id}'],
    'notices.appeal': ['POST', '/api/notices/{id}/appeal'],
    // L: song finishers and the network features
    'templates.finishers': ['GET', '/api/templates/{id}/finishers'],
    'templates.flightVoices': ['GET', '/api/templates/{id}/flight-voices'],
    'earlyAccess.show': ['GET', '/api/early/{code}'],
    'explore.list': ['GET', '/api/explore'],
    'profiles.show': ['GET', '/api/profiles/{handle}'],
    'profiles.harmonies': ['GET', '/api/profiles/{handle}/harmonies'],
    'likes.create': ['PUT', '/api/harmonies/{id}/like'],
    'likes.delete': ['DELETE', '/api/harmonies/{id}/like'],
    'comments.list': ['GET', '/api/harmonies/{id}/comments'],
    'comments.create': ['POST', '/api/harmonies/{id}/comments'],
    'comments.delete': ['DELETE', '/api/comments/{id}'],
    'follows.create': ['PUT', '/api/profiles/{handle}/follow'],
    'follows.delete': ['DELETE', '/api/profiles/{handle}/follow'],
    'blocks.create': ['PUT', '/api/profiles/{handle}/block'],
    'blocks.delete': ['DELETE', '/api/profiles/{handle}/block'],
    'blocks.list': ['GET', '/api/account/blocks'],
    'blocks.remove': ['DELETE', '/api/account/blocks/{id}'],
    'harmonies.consent.ask': ['POST', '/api/harmonies/{id}/consent'],
    'consentRequests.list': ['GET', '/api/consent-requests'],
    'consentRequests.decide': ['POST', '/api/consent-requests/{id}'],
    'notifications.list': ['GET', '/api/notifications'],
    'notifications.read': ['POST', '/api/notifications/read'],
    'leagues.current': ['GET', '/api/leagues/current'],
    'leagues.join': ['POST', '/api/leagues/membership'],
    'leagues.leave': ['DELETE', '/api/leagues/membership'],
    'friends.leaderboard': ['GET', '/api/leagues/friends'],
    'library.list': ['GET', '/api/library'],
    'templates.publish': ['PUT', '/api/templates/{id}/publication'],
    'templates.unpublish': ['DELETE', '/api/templates/{id}/publication'],
    'templates.rate': ['PUT', '/api/templates/{id}/rating'],
    'templates.unrate': ['DELETE', '/api/templates/{id}/rating'],
    'ideas.list': ['GET', '/api/ideas'],
    'ideas.mine': ['GET', '/api/ideas/mine'],
    'ideas.show': ['GET', '/api/ideas/{id}'],
    'ideas.create': ['POST', '/api/ideas'],
    'ideas.delete': ['DELETE', '/api/ideas/{id}'],
    'ideas.voices.create': ['POST', '/api/ideas/{id}/voices'],
    'ideas.voices.complete': ['POST', '/api/idea-voices/{id}/complete'],
    'ideas.voices.delete': ['DELETE', '/api/idea-voices/{id}'],
    'coaches.list': ['GET', '/api/coaches'],
    'harmonies.open': ['PUT', '/api/harmonies/{id}/open'],
    'harmonies.stems': ['GET', '/api/harmonies/{id}/stems'],
    'harmonies.fills.list': ['GET', '/api/harmonies/{id}/fills'],
    'harmonies.flight': ['GET', '/api/harmonies/{id}/flight'], // a shared flight of Fly the Song, to sing with
    'choirs.show': ['GET', '/api/choirs/{song}'],
    'choirs.voices.list': ['GET', '/api/choirs/{song}/voices'],
    'choirs.join': ['POST', '/api/choirs/{song}/voices'],
    'choirs.leave': ['DELETE', '/api/choirs/{song}/voices/mine'],
    'inviteLink.show': ['GET', '/api/invite/{code}'],
    'requests.list': ['GET', '/api/requests'],
    'requests.create': ['POST', '/api/requests'],
    'requests.vote': ['PUT', '/api/requests/{id}/vote'],
    'requests.unvote': ['DELETE', '/api/requests/{id}/vote'],
    'billing.store.sync': ['POST', '/api/billing/store'],
    'account.learning.reset': ['POST', '/api/account/learning/reset'],
    'account.learning.undoReset': ['POST', '/api/account/learning/reset/undo'],
    'auth.link.send': ['POST', '/api/auth/link'],
    'auth.link.open': ['POST', '/api/auth/link/open'],
    'bin.purge': ['DELETE', '/api/bin/{kind}/{id}'],
    'bin.purgeTakes': ['DELETE', '/api/projects/{id}/older-takes'],
    'boards.scores.submit': ['POST', '/api/boards/scores'],
    'boards.scores.remove': ['DELETE', '/api/boards/{template}/{part}/score'],
    'boards.show': ['GET', '/api/boards/{template}/{part}'],
    'boards.global.update': ['PUT', '/api/boards/global'],
    'boards.challenges.create': ['POST', '/api/boards/challenges'],
    'boards.challenges.show': ['GET', '/api/boards/challenges/{token}'],
    'boards.challenges.accept': ['POST', '/api/boards/challenges/{token}/accept'],
    'boards.daily.show': ['GET', '/api/boards/daily'],
    'boards.ghost.show': ['GET', '/api/boards/{template}/{part}/ghost'],
    'boards.ghost.update': ['PUT', '/api/boards/{template}/{part}/ghost'],
};

/** A refusal or failure, with the contract's stable code (never a sentence to show). */
export class ApiError extends Error {
    // current: the server's copy, on a 409 version_conflict (contract/api.md, "Projects and cloud save")
    // body: the refusal as sent, for the extra fields some carry (a daily limit's counts)
    // noAnswer: `offline` because it was sent and never answered in its time
    constructor({ status, code, errors = null, retryAfter = null, operation, current = null, body = null, noAnswer = false }) {
        super(`${operation}: ${status} ${code}${noAnswer ? ' (no answer)' : ''}`);
        Object.assign(this, { status, code, errors, retryAfter, operation, current, body, noAnswer });
    }
}

/** The server's own no (a 4xx), which asking again won't change; not a line that failed, a busy server or a broken one, which is to try again. */
export const isRefusal = (error) => error?.status >= 400 && error.status < 500 && ![408, 419, 429].includes(error.status);

/**
 * The statuses by which the server says it has a recording: the file arrived whole and was checked. A 2xx alone doesn't say so: a `complete` while another
 * is still checking the file answers 200 `uploading`, and one that never arrived can be `failed` or gone an hour later. A recording leaves this device
 * only on one of these (docs/decisions.md, 2026-12-27).
 */
const SAVED = {
    take: ['processing', 'ready'],
    submission: ['held', 'processing', 'submitted', 'in_review', 'retake', 'rejected', 'accepted', 'not_chosen'],
    choir: ['queued', 'rendering', 'ready'],
    member: ['waiting_minutes', 'on_its_way', 'ready'],
};
export const isSaved = (kind, record) => SAVED[kind].includes(record?.status);

/**
 * `complete()`'s record once it names the recording as saved: asked again a few times while another `complete` is still checking the file, a moment's
 * work. Any other answer is an ApiError `upload_pending`, so whoever sent it keeps it.
 */
export async function savedBy(kind, complete, { every = 2000, times = 5 } = {}) {
    for (let i = 0; ; i++) {
        const record = (await complete())?.data;
        if (isSaved(kind, record)) return record;
        if (i >= times || record?.status !== 'uploading') throw new ApiError({ status: 200, code: 'upload_pending', operation: `${kind}.complete`, body: record ?? null });
        await new Promise((resolve) => setTimeout(resolve, every));
    }
}

// The mock is imported only when it's wanted, so production never downloads it.
const transport = {
    fetch: (...args) => (mockWanted() ? import('./api-mock.js').then((m) => m.mockFetch(...args)) : fetch(...args)),
    file: (url, init, how) => (mockWanted() ? transport.fetch(url, init) : sendFile(url, init, how)),
};

/** Tests only: answer with another fetch. */
export function useTransport(fetchLike) {
    transport.fetch = fetchLike;
    transport.file = fetchLike;
}

/**
 * Calls `operation`: `params` fill the path's {placeholders}, `query` becomes the query string
 * (empty values left out), `body` is sent as JSON (a FormData as multipart). Resolves with the
 * parsed JSON (null for 204). `origin` sends it to the app on another host (the public site's
 * Report, docs/app-subdomain-plan.md): no cookies and no CSRF token, which only such routes allow.
 */
/** A take's peaks from `peaks8`: base64, one byte a peak, each byte / 255 (contract/api.md "Peaks, compact"). */
export function decodePeaks8(text) {
    const bytes = atob(text);
    const peaks = new Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) peaks[i] = bytes.charCodeAt(i) / 255;
    return peaks;
}

/** A take with `peaks8` gets its `peaks` back as numbers; one without keeps the numbers it came with. */
function unpackPeaks(take) {
    if (take && typeof take.peaks8 === 'string') {
        take.peaks = decodePeaks8(take.peaks8);
        delete take.peaks8;
    }
}

/** The takes in a response (a list under `takes`, or the take itself), with their peaks decoded. */
function withPeaks(response) {
    const data = response?.data;
    if (Array.isArray(data?.takes)) data.takes.forEach(unpackPeaks);
    else unpackPeaks(data);
    return response;
}

/**
 * Whether the server answers at all: any answer will do, past the mock and the worker (which never
 * stores /api), so a refusal can say "you're offline" when that's the reason.
 */
export function serverReachable() {
    return onTheLine((signal) => asked((ends) => fetch(OPERATIONS['auth.config'][1], { cache: 'no-store', credentials: 'same-origin', signal: ends }), signal)).then(() => true, () => false);
}

/** Who's signed in as this tab knows it, for `X-Account` (stores/account.js tells). */
let whoAsks = () => null;
export function tellAccount(ask) {
    whoAsks = ask;
}
/** What says whose request it is: another tab can have signed in as someone else, with this one's songs still in hand (contract/api.md, "Requests"). */
const SAYS_WHOSE = /^(sync|projects|parts|takes|account\.learning)\./;
// And whatever changes something: this tab's person asked for it (Delete account, above all). Not the counts, which are no one's; nor signing in and the
// links in an email, which are for whoever they're for. A sign-out is this tab's person's.
const NO_ONES = /^(auth\.(?!signout)|(counts|live|admin)\.)|^account\.email\.(confirm|revert)$/;
/** What changes who is signed in here, or their sign-in cookie: sent once every other request has its answer, whose cookies would come after its own (js/request-line.js). */
const CHANGES_WHO = /^(auth\.(signin|signout(\.everywhere)?|register|verify|verifyCode|link\.open|password\.reset)|account\.(delete|password\.update|email\.revert))$/;
/**
 * What the app sends again by itself, and the server takes twice as once: by its change id (sync.js, stores/learning.js), its own id (a take, a score), its
 * version (a song of their own) or its state (a delete, a `complete`). A singer's take asked for twice (beta.submissions.create) is a second, empty row that's never completed. Only these end
 * without an answer, and only where it's asked again (askedIn): any other change, the same ones pressed by someone too (Restore, Delete), may have been
 * done, and saying it failed would have it done twice, or not at all.
 */
const SAME_TWICE = /^(projects\.(save|delete|restore)|parts\.(save|delete)|takes\.(create|complete|delete)|scores\.create|account\.learning\.update|templates\.(save|update|delete)|beta\.submissions\.(create|complete))$/;
/** The questions our server waits on others for, by its own code: Event Schedule (three tries of 10 s), Stripe (connect, payment). And admin's, whose reads grow with the counts. */
const OUTSIDE = /^(admin\.|eventSchedule\.(schedules|types)\.list$|groups\.(eventSchedule\.members|rehearsals\.list)$|coaches\.slots$|coach\.connect\.show$)/;
/** A question that's sent as a POST, with a whole song in it, which the server reads through: it changes nothing, and has a save's time. */
const ASKS = /^templates\.check$/;
/** `quietly`: sent by the app itself, and the same if it's done twice (a choice, a delete), so it ends as the saves do. */
const patience = (operation, method, run, quietly) => (method === 'GET' ? (OUTSIDE.test(operation) ? QUIET.outside : QUIET.question) : quietly || ASKS.test(operation) || (run && SAME_TWICE.test(operation)) ? QUIET.save : Infinity);

/**
 * A change someone pressed is never ended by the app, and never called failed: it may have gone through. After `after` ms without an answer the app says so,
 * once however many there are, with Reload (main.js), until the answer comes. If the connection itself gives up after that, the line stays and the button
 * stays off (call() doesn't come back): "couldn't reach Stackapella, try again" would have it done twice. The tests shorten it.
 */
export const PRESSED = { after: 10_000 };
/** What the app sends without anyone waiting for it, or asks again by itself; and a sign-out, which has words and a limit of its own. */
const BY_ITSELF = /^(counts\.|live\.|singingTests\.|scores\.|takes\.(create|complete)$|projects\.save$|parts\.save$|account\.learning\.update$|beta\.submissions\.|ownChoir\.requests\.(seen|hold)$|reminders\.devices\.|harmonies\.open$|notifications\.read$|billing\.store\.sync$|boards\.scores\.submit$|boards\.challenges\.accept$|account\.(back\.create|partEmail\.update)$|flightVideos\.claim$|boards\.ghost\.update$|templates\.check$|auth\.signout)|\.complete$/;
const GAVE_UP = [502, 504, 520, 522, 524]; // nginx's (60 s) and the CDN's
const unanswered = new Set();
/** Watches one pressed change: `sent()` as it goes, `over()` with its answer, `lost()` if there'll be none: whether the line was said. */
function pressedChange() {
    const one = {};
    let timer = null;
    return {
        sent() {
            clearTimeout(timer);
            timer = setTimeout(() => {
                unanswered.add(one);
                apiEvents.unanswered?.(true); // a second one takes the first line's place
            }, PRESSED.after);
        },
        over() {
            clearTimeout(timer);
            if (unanswered.delete(one) && !unanswered.size) apiEvents.unanswered?.(false);
        },
        lost: () => (clearTimeout(timer), unanswered.has(one)),
    };
}

/** `send(signal)`, a question of its own: it ends when it's silent, or with `signal`. */
async function asked(send, signal) {
    const quiet = silence(QUIET.question).follow(signal);
    quiet.begin();
    try {
        return await quiet.within(send(quiet.signal));
    } finally {
        quiet.over();
    }
}

let askedBy = null;
/** `ask()`, whose requests are `run`'s (js/one-run.js): they end with it, and an answer still coming is a sign of its life. */
export function askedIn(run, ask) {
    const before = askedBy;
    askedBy = run;
    try {
        return ask(); // call() reads it before it first waits
    } finally {
        askedBy = before;
    }
}

const saysWhose = (operation, method) => SAYS_WHOSE.test(operation) || (method !== 'GET' && !NO_ONES.test(operation));

export async function call(operation, { params = {}, query = {}, body = undefined, headers: given = {}, origin = null, first = null, leaving = null, still = null, quietly = false } = {}) {
    const [method, pattern] = OPERATIONS[operation] ?? [];
    if (!method) {
        throw new Error(`No such operation: ${operation}`);
    }
    // Read once: a try again after a 419 is sent with whatever session there is by then, and is still this account's request.
    const whose = !origin && saysWhose(operation, method) ? whoAsks() : null;
    const extra = whose ? { ...given, 'X-Account': whose } : given;
    // As it is now, too: it may wait for its turn, and what it was made of can change meanwhile.
    const sent = body === undefined || body instanceof FormData ? body : JSON.stringify(body);
    const path = pattern.replace(/\{(\w+)\}/g, (_, name) => {
        if (params[name] === undefined || params[name] === null) throw new Error(`${operation} needs ${name}`);
        return encodeURIComponent(params[name]);
    });
    // toString(), not .size: URLSearchParams.size is missing before Safari 17.
    const search = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined && value !== null && value !== '')).toString();
    const url = search ? `${path}?${search}` : path;
    const run = askedBy;
    // What a save sends has to go up first, and its run hears so: else a large one on a slow line would look as if the run stood still.
    const usual = patience(operation, method, run, quietly);
    const time = usual === QUIET.save ? uploadTime(new Blob([sent ?? '']).size) : usual;
    const quiet = silence(time).follow(run?.signal);
    const heard = () => (quiet.heard(), run?.heard());
    // `quietly`: this one the app sends by itself, though someone may press the same.
    const pressed = method === 'GET' || run || quietly || BY_ITSELF.test(operation) ? null : pressedChange();
    // Sent, and watched from then on (it may have waited for its place in line).
    const go = (how) => {
        quiet.follow(how.signal).begin();
        run?.heard(time === usual ? 0 : time - usual);
        pressed?.sent();
        return quiet.within(send(method, how.crossOrigin ? new URL(url, origin).href : url, sent, operation, extra, how.keepalive === undefined ? { ...how, signal: quiet.signal } : how));
    };
    const out = operation.startsWith('auth.signout'); // sent though the page is closed
    const inLine = async (how) => {
        if (still && !still()) throw new ApiError({ status: 0, code: 'too_late', operation });
        const tried = await go(how);
        if (tried.status !== 419) return tried;
        heard();
        // A missing or stale CSRF token: auth.config (the one anonymous call that starts a session)
        // sets a fresh cookie, then once more.
        await asked((signal) => transport.fetch(OPERATIONS['auth.config'][1], { headers: headers('GET'), credentials: 'same-origin', operation: 'auth.config', ...how, signal }), how.signal).catch(() => null);
        return go(how);
    };
    try {
        const response = await (origin ? go({ crossOrigin: true }) : CHANGES_WHO.test(operation) ? lastOnTheLine(() => inLine({ keepalive: out }), { first, leaving: out ? leaving ?? (() => {}) : null }) : onTheLine((signal) => inLine({ signal })));
        heard();
        const answer = await quiet.within(read(response, operation, heard));
        pressed?.over();
        return answer;
    } catch (error) {
        // The line stands: it may have gone through. A gateway that gave up waiting (its page, not our answer) knows no more than a lost connection does.
        // (Not one that was ended for a sign-out: that's over.)
        if ((error?.code === 'offline' || (GAVE_UP.includes(error?.status) && error.body === null)) && !quiet.signal.aborted && pressed?.lost()) return new Promise(() => {});
        pressed?.over();
        if (quiet.out) throw new ApiError({ status: 0, code: 'offline', operation, noAnswer: true });
        throw error;
    } finally {
        quiet.over();
    }
}

/** What the app does about an answer whatever the screen: an app too old for the API says so once. */
export const apiEvents = { outdated: null, ageUnconfirmed: null, anotherAccount: null, unanswered: null };

/** Sends the request; no connection at all is an ApiError with the code `offline`. */
async function send(method, url, body, operation, extra = {}, { crossOrigin = false, signal = undefined, keepalive = false } = {}) {
    try {
        return await transport.fetch(url, {
            method,
            headers: { ...headers(crossOrigin ? 'GET' : method, typeof body === 'string'), ...extra },
            body, // as call() made it
            credentials: crossOrigin ? 'omit' : 'same-origin',
            operation, // for the mock
            signal, // ends it when a sign-out can't wait for it (js/request-line.js)
            keepalive, // a sign-out: a page that's closed doesn't take it along
        });
    } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError({ status: 0, code: 'offline', operation });
    }
}

function headers(method, json = false) {
    const out = { Accept: 'application/json', 'X-App-Version': APP_VERSION };
    if (json) out['Content-Type'] = 'application/json';
    if (method !== 'GET') {
        const token = cookie('XSRF-TOKEN');
        if (token) out['X-XSRF-TOKEN'] = token;
    }
    return out;
}

function cookie(name) {
    const found = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
    return found ? decodeURIComponent(found.slice(name.length + 1)) : null;
}

async function read(response, operation, heard) {
    if (response.status === 204) {
        return null;
    }
    const text = new TextDecoder().decode(await bodyOf(response, heard).catch(() => {
        throw new ApiError({ status: 0, code: 'offline', operation }); // the line went, or it was ended, half way through the answer
    }));
    let json = null;
    try {
        json = text ? JSON.parse(text) : null;
    } catch {
        // Not JSON (a proxy's error page): handled below as a server error.
    }
    if (response.ok && json !== null) {
        return json;
    }
    const retryAfter = json?.retryAfter ?? (Number.parseInt(response.headers.get('Retry-After') ?? '', 10) || null);
    if (response.status === 426) {
        apiEvents.outdated?.();
    }
    // The age question wasn't answered on this account: the app asks it again (then the person retries).
    if (json?.code === 'age_unconfirmed') apiEvents.ageUnconfirmed?.();
    // Someone else signed in, in another tab: this one asks who.
    if (json?.code === 'another_account') apiEvents.anotherAccount?.();
    throw new ApiError({
        status: response.status,
        code: json?.code ?? (response.ok ? 'bad_response' : 'server_error'),
        errors: json?.errors ?? null,
        retryAfter,
        operation,
        current: json?.current ?? null,
        body: json,
    });
}

// ---- One function per operation ------------------------------------------------------------------

/** A function for an operation that takes `call`'s own options ({ params, query, body }) as they are. */
export const op = (operation) => (options = {}) => call(operation, options);

export const api = {
    // Statements of reasons (views/notices.js): a signed-in person's own by id, or by an email's private token.
    notices: {
        list: () => call('notices.list'),
        show: (idOrToken) => call('notices.show', { params: { id: idOrToken } }),
        appeal: (idOrToken, text) => call('notices.appeal', { params: { id: idOrToken }, body: { text } }),
    },
    harmonies: {
        create: (fields) => call('harmonies.create', { body: fields }),
        complete: (id) => call('harmonies.complete', { params: { id } }),
        list: ({ cursor, projectId } = {}) => call('harmonies.list', { query: { cursor, projectId } }),
        show: (id) => call('harmonies.show', { params: { id } }),
        flight: (id) => call('harmonies.flight', { params: { id } }),
        update: (id, fields) => call('harmonies.update', { params: { id }, body: fields }),
        delete: (id) => call('harmonies.delete', { params: { id } }),
        consent: {
            ask: (id) => call('harmonies.consent.ask', { params: { id } }),
        },
    },
    // The gallery (N1, behind its flag): profiles, Explore, likes, comments, follows, blocks, friends'
    // agreement to going public, and the bell.
    explore: {
        list: ({ tab = 'new', song, q, cursor } = {}) => call('explore.list', { query: { tab, song, q, cursor } }),
    },
    profiles: {
        show: (handle) => call('profiles.show', { params: { handle } }),
        harmonies: (handle, { cursor } = {}) => call('profiles.harmonies', { params: { handle }, query: { cursor } }),
    },
    likes: {
        create: (id) => call('likes.create', { params: { id } }),
        delete: (id) => call('likes.delete', { params: { id } }),
    },
    comments: {
        list: (harmonyId, { cursor } = {}) => call('comments.list', { params: { id: harmonyId }, query: { cursor } }),
        create: (harmonyId, { body }) => call('comments.create', { params: { id: harmonyId }, body: { body } }),
        delete: (id) => call('comments.delete', { params: { id } }),
    },
    follows: {
        create: (handle) => call('follows.create', { params: { handle } }),
        delete: (handle) => call('follows.delete', { params: { handle } }),
    },
    blocks: {
        create: (handle) => call('blocks.create', { params: { handle } }),
        delete: (handle) => call('blocks.delete', { params: { handle } }),
        list: () => call('blocks.list'),
        // Unblock a row by its own id (blocks.list's blockId), hidden profiles included (Hillel: "Make them unblockable").
        remove: (blockId) => call('blocks.remove', { params: { id: blockId } }),
    },
    consentRequests: {
        list: () => call('consentRequests.list'),
        decide: (id, { agree }) => call('consentRequests.decide', { params: { id }, body: { agree } }),
    },
    // The template library (N3), Ideas (your tune, sung by others) and the coach directory (N4),
    // each behind its flag: `call`'s options as they are.
    library: { list: op('library.list') },
    ideas: {
        list: op('ideas.list'),
        mine: op('ideas.mine'),
        show: op('ideas.show'),
        create: op('ideas.create'),
        delete: op('ideas.delete'),
        voices: { create: op('ideas.voices.create'), complete: op('ideas.voices.complete'), delete: op('ideas.voices.delete') },
    },
    coaches: { list: op('coaches.list') },
    // Leagues (N2, behind its flag): a weekly league of about 30 by XP, and friends' leaderboard.
    leagues: {
        current: () => call('leagues.current'),
        join: (fields = {}) => call('leagues.join', { body: fields }),
        leave: () => call('leagues.leave'),
    },
    friends: {
        leaderboard: () => call('friends.leaderboard'),
    },
    notifications: {
        list: ({ cursor } = {}) => call('notifications.list', { query: { cursor } }),
        read: ({ all = false, upTo = null } = {}) => call('notifications.read', { body: all ? { all: true } : { upTo } }),
    },
    videos: {
        create: (harmonyId, fields) => call('videos.create', { params: { id: harmonyId }, body: fields }),
        show: (id) => call('videos.show', { params: { id } }),
    },
    reports: {
        create: (fields) => call('reports.create', { body: fields }),
    },
    // Song requests (N7): the most wanted, asking (a match is voted for instead), and votes.
    requests: {
        list: ({ q, status, sort, cursor } = {}) => call('requests.list', { query: { q, status, sort, cursor } }),
        create: ({ title, writer = null, why = null }) => call('requests.create', { body: { title, writer, why } }),
        vote: (id) => call('requests.vote', { params: { id } }),
        unvote: (id) => call('requests.unvote', { params: { id } }),
    },
    // mudeo's early-access link (docs/mudeo-transition-plan.md): what a code is for.
    earlyAccess: {
        show: (code) => call('earlyAccess.show', { params: { code } }),
    },
    // Hillel's shared invite link: whether it lets people in now.
    inviteLink: {
        show: (code) => call('inviteLink.show', { params: { code } }),
    },
    voices: {
        wanted: ({ kind, skill } = {}) => call('voices.wanted', { query: { kind, skill } }),
        // Be the voice: a take already saved to the account, offered as its part's guide (docs/open-guide-voices-plan.md).
        share: (fields) => call('voices.share', { body: fields }),
        join: (body) => call('voices.join', { body }),
        summary: () => call('voices.summary'),
        claims: { list: () => call('voices.claims.list'), create: (item) => call('voices.claims.create', { body: { item } }), delete: (id) => call('voices.claims.delete', { params: { id } }) },
    },
    // Anonymous usage counts: js/usage.js sends them itself (sendBeacon, so a page closing still sends).
    counts: {
        create: (body) => call('counts.create', { body }),
    },
    // A reader's "Suggest a correction" (the public pages' form, marketing's; docs/corrections-plan.md), as the contract has it.
    corrections: {
        create: (body) => call('corrections.create', { body }),
    },
    // The live view's heartbeat: an area, a page and whether it's a screen opened (a view), no ID and no cookie (js/live-beat.js).
    live: {
        beat: ({ area, page, view = false }) => call('live.beat', { body: { area, page, view } }),
    },
    auth: {
        config: () => call('auth.config'),
        register: (fields) => call('auth.register', { body: fields }),
        verify: (token, extra = {}) => call('auth.verify', { body: { token, ...extra } }),
        verifyCode: (code) => call('auth.verifyCode', { body: { code } }), // the sign-up is found by this browser's own cookie
        // Sign in by a link sent by email: always 202 (it never says whether an address has an account).
        link: {
            send: ({ email, intended = null, invite = null, early = null, turnstileToken = null }) => call('auth.link.send', { body: { email, intended, invite, early, turnstileToken } }),
            open: (token, extra = {}) => call('auth.link.open', { body: { token, ...extra } }),
        },
        verification: {
            // doneLessons: the free lessons this device finished signed out, so the mail names the next one.
            resend: ({ email, turnstileToken = null, doneLessons = null, intended = null }) => call('auth.verification.resend', { body: { email, turnstileToken, ...(doneLessons ? { doneLessons } : {}), ...(intended ? { intended } : {}) } }),
        },
        signin: ({ email, password, remember = true, turnstileToken = null }) => call('auth.signin', { body: { email, password, remember, turnstileToken } }),
        // `first`: what's to be done before it, while a page that's closed still sends it; `leaving`: told if it was (js/request-line.js); `still`: whether it's to be sent, asked just before.
        signout: Object.assign(({ first = null, leaving = null, still = null } = {}) => call('auth.signout', { first, leaving, still }), {
            everywhere: ({ first = null, leaving = null, still = null } = {}) => call('auth.signout.everywhere', { first, leaving, still }), // this device too
        }),
        password: {
            forgot: ({ email, turnstileToken = null }) => call('auth.password.forgot', { body: { email, turnstileToken } }),
            reset: ({ token, email, password }) => call('auth.password.reset', { body: { token, email, password } }),
        },
    },
    account: {
        show: () => call('account.show'),
        update: (fields, { quietly = false } = {}) => call('account.update', { body: fields, quietly }),
        // A return, counted once a day for the account wherever it signs in (ai-backend, 2026-12-01): { day, step, how, song }.
        back: (body) => call('account.back.create', { body }),
        // "Email me when my next part is ready" (docs/first-song-plan.md): `ask` is the tap; `sung` after any part; { song, sung, next }.
        partEmail: {
            show: () => call('account.partEmail.show'),
            ask: (body) => call('account.partEmail.create', { body }),
            sung: (body) => call('account.partEmail.update', { body }),
            stop: () => call('account.partEmail.delete'),
        },
        /** Agrees to the terms' `version` shown (409 terms_changed when a newer one came: current.version). */
        acceptTerms: (version) => call('account.terms.accept', { body: { version } }),
        handle: {
            check: (handle) => call('account.handle.check', { query: { handle } }),
        },
        email: {
            update: ({ email, password = null }) => call('account.email.update', { body: { email, password } }),
            confirm: (token) => call('account.email.confirm', { body: { token } }),
            revert: (token) => call('account.email.revert', { body: { token } }),
        },
        password: {
            update: ({ currentPassword = null, password }) => call('account.password.update', { body: { currentPassword, password } }),
        },
        methods: {
            delete: (method) => call('account.methods.delete', { params: { method } }),
        },
        avatar: {
            update: (file) => {
                const form = new FormData();
                form.append('avatar', file);
                return call('account.avatar.update', { body: form });
            },
            delete: () => call('account.avatar.delete'),
        },
        export: {
            create: () => call('account.export.create'),
            show: () => call('account.export.show'),
        },
        delete: ({ password = null } = {}) => call('account.delete', { body: { password } }),
        learning: {
            show: () => call('account.learning.show'),
            update: (learning) => call('account.learning.update', { body: learning }),
        },
    },
    // Takes' peaks come compact (?peaks=8) and are decoded here, so the rest of the app sees numbers.
    sync: {
        pull: async ({ cursor } = {}) => withPeaks(await call('sync.pull', { query: { cursor, peaks: 8 } })),
    },
    projects: {
        editable: {
            update: (ids) => call('projects.editable.update', { body: { ids } }),
        },
        show: async (id) => withPeaks(await call('projects.show', { params: { id }, query: { peaks: 8 } })),
        save: (id, project) => call('projects.save', { params: { id }, body: project }),
        delete: (id, { version, changeId }) => call('projects.delete', { params: { id }, query: { version, changeId } }),
        restore: (id) => call('projects.restore', { params: { id } }),
        shared: ({ cursor } = {}) => call('projects.shared', { query: { cursor } }),
        members: {
            list: (id) => call('projects.members.list', { params: { id } }),
            delete: (id, memberId, { keepParts = true } = {}) => call('projects.members.delete', { params: { id, memberId }, query: { keepParts: keepParts ? 1 : 0 } }),
        },
    },
    invites: {
        create: (projectId, fields = {}) => call('invites.create', { params: { id: projectId }, body: fields }),
        list: (projectId) => call('invites.list', { params: { id: projectId } }),
        revoke: (id) => call('invites.revoke', { params: { id } }),
        show: (token) => call('invites.show', { params: { token } }),
        accept: (token) => call('invites.accept', { params: { token } }),
    },
    // The school offer (docs/school-offer-plan.md): a teacher's class codes, and a student's redeem.
    school: {
        classes: {
            list: () => call('school.classes.list'),
            create: (fields) => call('school.classes.create', { body: fields }),
            update: (id, fields) => call('school.classes.update', { params: { id }, body: fields }),
        },
        redeem: (fields) => call('school.redeem', { body: fields }),
        // A teacher's class licences (docs/class-license-plan.md), behind auth.config's classLicense.
        licenses: {
            list: () => call('school.licenses.list'),
            checkout: ({ currency, startNowConsent = false }) => call('school.licenses.checkout', { body: { currency, startNowConsent } }),
            invoice: (fields) => call('school.licenses.invoice', { body: fields }),
        },
    },
    groups: {
        list: () => call('groups.list'),
        create: (fields) => call('groups.create', { body: fields }),
        // A director's set (its link's code), read before the group exists so the start sheet can say what it starts with:
        // open to a guest too; `for: 'group'` isn't counted as the set opened.
        set: (code) => call('sets.show', { params: { code }, query: { for: 'group' } }),
        show: (id) => call('groups.show', { params: { id } }),
        update: (id, fields) => call('groups.update', { params: { id }, body: fields }),
        // Choir plans (contract/api.md "Choir plans"): Stripe Checkout by card ({ url }), an invoice or purchase order (the
        // group, active at once), and Choir 25 to 60 on a card plan.
        plan: {
            checkout: (id, { plan, currency, startNowConsent = false }) => call('groups.plan.checkout', { params: { id }, body: { plan, currency, startNowConsent } }),
            invoice: (id, { plan, currency, po = null, organisation = null, billingEmail, billingAddress, startNowConsent = false }) => call('groups.plan.invoice', { params: { id }, body: { plan, currency, po, organisation, billingEmail, billingAddress, startNowConsent } }),
            update: (id, { plan }) => call('groups.plan.update', { params: { id }, body: { plan } }),
        },
        delete: (id) => call('groups.delete', { params: { id } }),
        link: {
            create: (id) => call('groups.link.create', { params: { id } }),
        },
        // Joining by the choir link; `join.show` is the link's page before joining.
        join: Object.assign((token, fields = {}) => call('groups.join', { params: { token }, body: fields }), {
            show: (token) => call('groups.join.show', { params: { token } }),
        }),
        members: {
            delete: (id, memberId) => call('groups.members.delete', { params: { id, memberId } }),
        },
        songs: {
            create: (id, fields) => call('groups.songs.create', { params: { id }, body: fields }),
            delete: (id, templateId) => call('groups.songs.delete', { params: { id, templateId } }),
        },
        tracks: {
            create: (id, fields) => call('groups.tracks.create', { params: { id }, body: fields }),
            list: (id) => call('groups.tracks.list', { params: { id } }),
            scores: {
                create: (id, fields) => call('groups.tracks.scores.create', { params: { id }, body: fields }),
                complete: (id, scoreId) => call('groups.tracks.scores.complete', { params: { id, scoreId } }),
            },
        },
        assignments: {
            update: (id, templateId, assignments) => call('groups.assignments.update', { params: { id, templateId }, body: assignments }),
        },
    },
    parts: {
        save: (id, part) => call('parts.save', { params: { id }, body: part }),
        delete: (id, { version, changeId }) => call('parts.delete', { params: { id }, query: { version, changeId } }),
        // A part's kept takes (Hillel: "keep all takes so users can swap to try"), newest first.
        takes: {
            list: async (id) => {
                const response = await call('parts.takes.list', { params: { id } });
                response?.data?.forEach((item) => unpackPeaks(item.take));
                return response;
            },
            use: (id, takeId) => call('parts.takes.use', { params: { id, takeId } }),
        },
    },
    takes: {
        create: (take) => call('takes.create', { body: take }),
        complete: (id) => call('takes.complete', { params: { id } }),
        show: async (id) => withPeaks(await call('takes.show', { params: { id }, query: { peaks: 8 } })),
        restore: (id, { nudgeFrames = 0 } = {}) => call('takes.restore', { params: { id }, body: { nudgeFrames } }),
        /** A kept take, not the current one, to Recently deleted; `everywhere`, any take, and the shared flights sung with it come down. */
        delete: (id, { everywhere = false } = {}) => call('takes.delete', { params: { id }, query: { everywhere: everywhere ? 1 : null } }),
    },
    bin: {
        list: () => call('bin.list'),
        /** Recently deleted's Delete now: one item for good (kind: project or take). */
        purge: (kind, id) => call('bin.purge', { params: { kind, id } }),
        /** A song's older takes (its binned ones), for good: { freedBytes }. */
        purgeTakes: (projectId) => call('bin.purgeTakes', { params: { id: projectId } }),
    },
    usage: {
        show: () => call('usage.show'),
    },
    // A Plus course's real-singer clips, accepted ones only (web/course/plus/clips.json's slots).
    courses: {
        clips: { list: (courseId) => call('courses.clips.list', { params: { courseId } }) },
    },
    templates: {
        catalogue: () => call('templates.catalogue'),
        openings: (ids) => call('templates.openings', { query: { songs: ids.join(',') } }),
        show: (id, { version } = {}) => call('templates.show', { params: { id }, query: { version } }),
        finishers: (id) => call('templates.finishers', { params: { id } }),
        flightVoices: (id) => call('templates.flightVoices', { params: { id } }),
        mine: ({ cursor } = {}) => call('templates.mine', { query: { cursor } }),
        check: (template) => call('templates.check', { body: { template } }),
        save: (id, template) => call('templates.save', { params: { id }, body: template }),
        update: (id, fields) => call('templates.update', { params: { id }, body: fields }),
        delete: (id) => call('templates.delete', { params: { id } }),
        // The public library (N3).
        publish: op('templates.publish'),
        unpublish: op('templates.unpublish'),
        rate: op('templates.rate'),
        unrate: op('templates.unrate'),
        recordings: {
            create: (templateId, fields) => call('templates.recordings.create', { params: { id: templateId }, body: fields }),
            complete: (id) => call('templates.recordings.complete', { params: { id } }),
            delete: (id) => call('templates.recordings.delete', { params: { id } }),
        },
    },
    billing: {
        prices: () => call('billing.prices'),
        show: () => call('billing.show'),
        // No free trial (Hillel, 2026-11-21): the body never asks for one, so every Checkout from this app starts paid.
        // startNowConsent: the EU, EEA and UK consent to start at once, ticked (billing.prices says where it's needed).
        checkout: ({ interval, currency, moment = 'settings', startNowConsent = false }) => call('billing.checkout', { body: { interval, currency, moment, startNowConsent } }),
        portal: () => call('billing.portal'),
    },
    // A library song's practice tracks (behind tracks_plus): the first song taken free with an account, then Plus.
    tracks: {
        claim: (templateId, use) => call('tracks.claim', { body: { templateId, ...(use ? { for: use } : {}) } }),
    },
    // A song's mix downloaded as a file: the first 3 songs free, then Plus (docs/plus-sales-plan.md 7.4); per song, so the
    // same song again is free. 403 plus_required (reason mix_limit) once they're used, with the count.
    mixes: {
        claim: (projectId) => call('mixes.claim', { body: { projectId } }),
    },
    // A flight's video was made and handed over: the account's free one is that take's from now (the first told of; never an error).
    flightVideos: {
        claim: (takeId) => call('flightVideos.claim', { body: { takeId } }),
    },
    scores: {
        create: (score) => call('scores.create', { body: score }),
        list: ({ since, cursor } = {}) => call('scores.list', { query: { since, cursor } }),
    },
    reminders: {
        show: ({ endpoint } = {}) => call('reminders.show', { query: { endpoint } }),
        update: (settings) => call('reminders.update', { body: settings }),
        devices: {
            create: (subscription) => call('reminders.devices.create', { body: subscription }),
            // By the device's own token: from the service worker too, with no session.
            update: (id, token, subscription) => call('reminders.devices.update', { params: { id }, body: subscription, headers: { 'X-Device-Token': token } }),
            delete: (id, token) => call('reminders.devices.delete', { params: { id }, headers: { 'X-Device-Token': token } }),
        },
    },
    // Hear yourself as a choir (track B, behind own_choir; docs/own-choir-app-plan.md).
    // The singing test (docs/singing-test-v1.md): its history, a finished test kept (the server scores it), the first marked a warm-up.
    singingTests: {
        list: () => call('singingTests.list'),
        create: (test) => call('singingTests.create', { body: test }),
        update: (id, body) => call('singingTests.update', { params: { id }, body }),
    },
    ownChoir: {
        show: () => call('ownChoir.show'),
        consent: ({ version }) => call('ownChoir.consent', { body: { version, adult: true } }),
        delete: () => call('ownChoir.delete'),
        gallery: {
            add: (id, body) => call('ownChoir.gallery.add', { params: { id }, body }),
            remove: (id) => call('ownChoir.gallery.remove', { params: { id } }),
        },
        voice: {
            delete: () => call('ownChoir.voice.delete'), // the voice kept for their next songs; songs made stay
            useNew: () => call('ownChoir.voice.useNew'), // the re-recording held for their choice becomes their voice
        },
        requests: {
            create: (clip) => call('ownChoir.requests.create', { body: clip }),
            complete: (id) => call('ownChoir.requests.complete', { params: { id } }),
            seen: (id) => call('ownChoir.requests.seen', { params: { id } }),
            // The choir wait: held 5 s more while they listen back, or started at once (409 claimed once it's begun).
            hold: (id) => call('ownChoir.requests.hold', { params: { id } }),
            start: (id) => call('ownChoir.requests.start', { params: { id } }),
            // Download's full-quality parts (Plus): `403 plus_required` otherwise.
            download: (id) => call('ownChoir.requests.download', { params: { id } }),
            sound: (id, sound) => call('ownChoir.requests.sound', { params: { id }, body: { sound } }),
            remake: (id, sung) => call('ownChoir.requests.remake', { params: { id }, body: { sung } }),
            delete: (id, { quietly = false } = {}) => call('ownChoir.requests.delete', { params: { id }, quietly }),
        },
        // A choir with friends: the owner invites (a link shown once), a friend joins by it, either one ends it.
        invites: {
            create: (requestId) => call('ownChoir.invites.create', { params: { id: requestId } }),
            delete: (id) => call('ownChoir.invites.delete', { params: { id } }),
            // `{ useSavedVoice: 1 }` or `{ partKey }`: the answer's `yourParts`, exactly what this person's voice would sing.
            show: (token, query = {}) => call('ownChoir.invites.show', { params: { token }, query }),
            // { showName, wordsSha?, useSavedVoice } or a clip's fields (partKey, offsetFrames, sampleRate, frames, bytes, sha256).
            accept: (token, body) => call('ownChoir.invites.accept', { params: { token }, body }),
        },
        members: {
            complete: (id) => call('ownChoir.members.complete', { params: { id } }),
            delete: (id) => call('ownChoir.members.delete', { params: { id } }),
        },
    },
    beta: {
        invite: {
            show: (token) => call('beta.invite.show', { params: { token } }),
            accept: (token) => call('beta.invite.accept', { params: { token } }),
        },
        me: {
            show: () => call('beta.me.show'),
        },
        agreement: {
            show: ({ lang, for: who } = {}) => call('beta.agreement.show', { query: { lang, for: who } }), // for: 'volunteer', Lend your voice's
        },
        consent: {
            create: ({ version, adult, creditMode }) => call('beta.consent.create', { body: { version, adult, creditMode } }),
        },
        credit: {
            update: ({ creditMode }) => call('beta.credit.update', { body: { creditMode } }),
        },
        // The AI voice licence (docs/ai-voices-build-plan.md, phase 1b): its own opt-in, its text at agreement.show({ for: 'ai_voice' }).
        aiLicence: {
            show: () => call('beta.aiLicence.show'),
            accept: ({ version, adult, credited }) => call('beta.aiLicence.accept', { body: { version, adult, credited } }),
            update: ({ credited }) => call('beta.aiLicence.update', { body: { credited } }),
            withdraw: () => call('beta.aiLicence.withdraw'),
        },
        parts: {
            list: () => call('beta.parts.list'),
        },
        submissions: {
            create: (take) => call('beta.submissions.create', { body: take }),
            complete: (id) => call('beta.submissions.complete', { params: { id } }),
        },
        feedback: {
            create: ({ text, templateId = null, partKey = null, beat = null }) => call('beta.feedback.create', { body: { text, templateId, partKey, beat } }),
        },
    },
};

/**
 * Every operation in `list` has its function: one not written by hand takes `call`'s own options ({ params, query, body })
 * as they are, at its name's path (api.harmonies.open for harmonies.open).
 */
export function named(list) {
    for (const operation of Object.keys(list)) {
        const path = operation.split('.');
        let node = api;
        for (const part of path.slice(0, -1)) node = node[part] ??= {};
        // Marked `plain`: the tests check every call to one passes { params, query, body } (tests/api.test.js).
        node[path.at(-1)] ??= Object.assign(op(operation), { plain: true });
    }
}
named(OPERATIONS);

/**
 * Sends a file to a presigned upload (contract/api.md, "Uploads"): exactly the method and headers
 * the API gave, except Content-Length, which the browser sets from the body. Spaces is another
 * origin, so no cookies go there; locally the upload is on this origin (/dev/upload). A failed
 * PUT is an ApiError (`upload_failed`, or `offline`), and the take stays in the outbox. One that stops moving ends as
 * `offline` (js/silence.js sendFile): nothing is made of a file until its `complete`. `how`: a run's `{ heard, signal }`.
 */
export async function uploadTo(upload, body, how = {}) {
    const headers = Object.fromEntries(Object.entries(upload.headers ?? {}).filter(([name]) => name.toLowerCase() !== 'content-length'));
    const sameOrigin = new URL(upload.url, location.origin).origin === location.origin;
    let response;
    try {
        response = await transport.file(upload.url, { method: upload.method ?? 'PUT', headers, body, credentials: sameOrigin ? 'same-origin' : 'omit', operation: 'upload' }, how);
    } catch {
        throw new ApiError({ status: 0, code: 'offline', operation: 'upload' });
    }
    if (!response.ok) {
        throw new ApiError({ status: response.status, code: 'upload_failed', operation: 'upload' });
    }
}

/**
 * Signs out of the admin: the server's own action (not an API operation), with the CSRF token.
 * The caller then goes to the sign-in page.
 */
export async function adminSignOut({ leaving = () => {} } = {}) {
    if (mockWanted()) return;
    const response = await lastOnTheLine(() => fetch('/admin/sign-out', { method: 'POST', headers: headers('POST'), credentials: 'same-origin', redirect: 'manual', keepalive: true }), { leaving });
    // The server answers with a redirect to the sign-in page (opaque here) once it has signed out.
    if (response.type !== 'opaqueredirect' && !response.ok) {
        throw new ApiError({ status: response.status, code: response.status === 419 ? 'csrf_mismatch' : 'server_error', operation: 'admin.signOut' });
    }
}

/** The function for `operation` ('takes.create'), or undefined. For the contract test. */
export function functionFor(operation) {
    return operation.split('.').reduce((node, part) => node?.[part], api);
}

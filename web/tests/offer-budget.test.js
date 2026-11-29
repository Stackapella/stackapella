// One shared budget for offers (js/ask-ledger.js claimOffer; docs/ux-coherence-2026-11-29.md item 9): one offer a screen,
// two a session, an offer drawn again keeps its place.
import { claimOffer, forgetOffers, offerHeld, offerTurn, OFFERS_A_SESSION } from '/js/ask-ledger.js';
import { assert, test } from './harness.js';

test('offer budget: one offer a screen, two a session, and the same offer again keeps its place', () => {
    assert(OFFERS_A_SESSION === 2, 'two a session');
    let held = { ids: [], screens: {} };
    let turn = offerTurn('song:l2', 'end:l2', held);
    assert(turn.ok, 'the first offer');
    held = turn.next;
    assert(!offerTurn('share:lesson:l2', 'end:l2', held).ok, 'a second offer on the same screen waits');
    assert(offerTurn('song:l2', 'end:l2', held).ok, 'the same offer, its screen drawn again');
    turn = offerTurn('share:lesson:l3', 'end:l3', held);
    assert(turn.ok, 'the second offer, on another screen');
    held = turn.next;
    assert(!offerTurn('bv:x:alto', 'review:x:alto', held).ok, 'a third this session waits');
    assert(offerTurn('share:lesson:l3', 'end:l3', held).ok && offerTurn('song:l2', 'end:l2', held).ok, 'both shown ones still show');
    assert(offerTurn('x', 'y', { ids: 'junk', screens: null }).ok, 'an unreadable record reads as none shown');
});

test('offer budget: kept for the tab, cleared for a new session', () => {
    forgetOffers();
    assert(claimOffer('song:l2', 'end:l2') && offerHeld('song:l2'), 'kept as shown');
    assert(!claimOffer('share:lesson:l2', 'end:l2'), 'its screen is taken');
    assert(!offerHeld('share:lesson:l2'), 'a refused one is not kept');
    forgetOffers();
    assert(!offerHeld('song:l2'), 'a new session');
});

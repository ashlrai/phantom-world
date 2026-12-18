import { recording } from './replay.mjs';
import { createShift } from './shift.mjs';
import { seatOffers } from './offers.mjs';

export function pair() {
  return createShift(recording, seatOffers());
}

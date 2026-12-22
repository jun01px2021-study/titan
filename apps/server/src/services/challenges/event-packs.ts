// Challenge packs of a one-day or weekend event (#1495). Their challenges only
// make sense while the event runs, so the pack stays ended and its challenges
// never become jobs (./theme-jobs.ts). An explicit list until packs have a
// real link to their event; ordinary past themes (Chronos, Goodbye 2020) are
// not on it.
export const GATHERING_2026_PACK_ID = "6b27a0eb0dd263e65765a5c2";

export const EVENT_PACK_IDS: readonly string[] = [
	GATHERING_2026_PACK_ID,
	"6b17c423c0fdef37b635a705", // Death-a-Thon, March 2019
	"6b17c423c0fdef37b635a716", // Freak Fortress Class War, May 2019
];

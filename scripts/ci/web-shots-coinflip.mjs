// Test data of a coinflip that settles while the page is open (#1761) for the
// Web shots workflow, the set "coinflip-settles" of web-shots-fixtures.mjs.
// Use it with /arcade/coinflips/297, or put another open lobby's number here:
// the page is that live lobby, and after a while a made-up player joins it,
// in this browser only.

const LOBBY = "/api/coinflip/coinflips/297";
/** The made-up player joins this long after the page first asked. */
const JOINED_AFTER = 20_000;

const PLAYER = {
	avatar: "",
	name: "Test Player",
	nameColor: "",
	steamId: "76561197960265729",
	userId: "test-player",
};

export const coinflipSettles = () => {
	let first = 0;
	return {
		reads: {
			[LOBBY]: (live) => {
				first ||= Date.now();
				if (live.ended || Date.now() - first < JOINED_AFTER) {
					return live;
				}
				return {
					...live,
					ended: true,
					endedAt: new Date().toISOString(),
					participant: PLAYER,
					participantItems: live.hostItems.map((item) => ({
						...item,
						id: `test-${item.id}`,
					})),
					participantSum: live.hostSum,
					serverSeed: "test-data",
					total: live.hostSum * 2,
					winner: PLAYER,
					winningSide: live.participantSide,
				};
			},
		},
		writes: [],
	};
};

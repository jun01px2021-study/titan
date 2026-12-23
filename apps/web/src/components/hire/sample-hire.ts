// Layout samples for the hire page's loading screen (the bars are drawn from
// them). Never shown as real offers.
import type { HireBoard, HireMine } from "@hype/contracts/hire";

const player = (n: number) => ({
	avatar: "",
	name: "Player name",
	steamId: `7656119000000000${n}`,
});

export const SAMPLE_HIRE_BOARD: HireBoard = {
	feePercent: 10,
	offers: [1, 2, 3, 4].map((n) => ({
		id: String(n),
		kind: n % 2 ? "target" : "hirer",
		maxMinutes: 60,
		minMinutes: 5,
		note: "",
		online: false,
		player: player(n),
		pricePerMinute: 20,
		reputation: 0,
	})),
};

export const SAMPLE_HIRE_MINE: HireMine = {
	asks: [],
	gems: 0,
	history: [],
	job: null,
	offer: null,
	reasons: { hirer: [], target: [] },
};

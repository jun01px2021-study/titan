/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import {
	HUNT_CARDS,
	HUNT_GEMS,
	HUNT_TITLE_TEXT,
	type HuntAnswer,
	type HuntMine,
	type HuntView,
} from "@hype/contracts/hunt";
import { useQueryClient } from "@tanstack/react-query";
import {
	PathnameContext,
	SearchParamsContext,
} from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import type { ReactNode } from "react";

import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import { HuntPage } from "./hunt-page";
import { HuntHand } from "./hunt-prize";

const FINDER = { name: "Finder", steamId: "76561197960287930" };
const LATER = "2099-01-01T00:00:00.000Z";

/** A running hunt whose first `found` cards are found. */
function huntWith(found: number, change: Partial<HuntView> = {}): HuntView {
	return {
		cards: HUNT_CARDS.map(({ card, image, name }) => ({
			card,
			foundAt: card <= found ? "2026-12-25T10:00:00.000Z" : null,
			foundBy: card <= found ? FINDER : null,
			foundMap: card <= found ? "cp_dustbowl" : null,
			image,
			itemId: `item-${card}`,
			name,
		})),
		endedAt: null,
		endsAt: LATER,
		found,
		gems: HUNT_GEMS,
		name: "Test hunt",
		now: {
			card: found + 1,
			clues: [],
			nextAt: LATER,
			nextClueAt: null,
			phase: "waiting",
		},
		number: 1,
		prize: {
			image: "prize.webp",
			itemId: "prize",
			name: "The Prize Hat",
			quality: "Iconic",
		},
		startedAt: "2026-12-25T09:00:00.000Z",
		state: "running",
		theme: "cards",
		title: HUNT_TITLE_TEXT,
		winner: null,
		winnerCards: null,
		...change,
	};
}

/** Signed out, on /hunt: the sign-in link reads the address. */
const render = (node: ReactNode) =>
	renderWithSwitches(
		<PathnameContext.Provider value="/hunt">
			<SearchParamsContext.Provider value={new URLSearchParams()}>
				{node}
			</SearchParamsContext.Provider>
		</PathnameContext.Provider>,
		null
	);

/** What this player holds, as if the API had answered. */
function Seeded({
	children,
	held,
	leaves = [],
}: {
	children: ReactNode;
	held: number[];
	leaves?: HuntMine["leaves"];
}) {
	useQueryClient().setQueryData<HuntMine>(["hunt", "mine", 1], {
		held,
		hunt: 1,
		leaves,
	});
	return children;
}

const answerOf = (
	hunt: HuntView | null,
	change: Partial<HuntAnswer> = {}
): HuntAnswer => ({ hunt, next: null, returnDays: null, ...change });

const page = (hunt: HuntView | null, change?: Partial<HuntAnswer>) =>
	render(<HuntPage cards={HUNT_CARDS} initial={answerOf(hunt, change)} />);

const NEXT: HuntAnswer["next"] = {
	at: LATER,
	prize: {
		image: "next.webp",
		itemId: "next",
		name: "The Next Prize",
		quality: "Iconic",
	},
};

const OVER = {
	endedAt: "2026-12-26T10:00:00.000Z",
	now: {
		card: null,
		clues: [],
		nextAt: null,
		nextClueAt: null,
		phase: "over",
	},
} as const satisfies Partial<HuntView>;

const count = (html: string, part: string) => html.split(part).length - 1;

describe("the hunt page", () => {
	test("shows who found which, and the others dark", () => {
		const html = page(huntWith(2));
		expect(count(html, 'class="hunt-card" data-state="found"')).toBe(2);
		expect(count(html, 'class="hunt-card" data-state="hidden"')).toBe(7);
		expect(count(html, `href="/u/${FINDER.steamId}"`)).toBe(2);
		expect(html).toContain("The Prize Hat");
		expect(html).toContain("It is hidden in");
	});

	test("shows the clues so far while a card is out", () => {
		const html = page(
			huntWith(2, {
				now: {
					card: 3,
					clues: [{ kind: "mode", text: "On a Payload map" }],
					nextAt: null,
					nextClueAt: LATER,
					phase: "hidden",
				},
			})
		);
		expect(html).toContain("The Pyro Card is out now");
		expect(html).toContain("On a Payload map");
		expect(html).toContain("Next clue in");
		expect(count(html, 'class="hunt-card" data-state="out"')).toBe(1);
	});

	test("names the winner, and offers no claim any more", () => {
		const html = page(
			huntWith(9, {
				...OVER,
				state: "won",
				winner: { name: "Winner", steamId: "76561197960287931" },
				winnerCards: 9,
			})
		);
		expect(html).toContain("Winner won");
		expect(html).not.toContain("Sign in to see");
		expect(html).not.toContain("Ends ");
	});

	test("says when the running hunt ends, and the rule about playing", () => {
		const html = page(huntWith(2), { returnDays: 7 });
		expect(html).toContain("Ends ");
		// The server and the first draw in the browser say the same (React #418).
		expect(html).toContain("1 Jan 2099, 00:00 UTC");
		expect(html).toContain("10 minutes in 7 days goes back into play");
		expect(page(huntWith(2))).not.toContain("goes back into play");
	});

	test("after a hunt: how it ended, and the next one with its prize", () => {
		const html = page(huntWith(3, { ...OVER, state: "over" }), { next: NEXT });
		expect(html).toContain("Nobody won");
		expect(html).toContain("The next hunt");
		expect(html).toContain("It starts in");
		expect(html).toContain("The Next Prize");
	});

	test("before the first hunt: when it starts", () => {
		const html = page(null, { next: NEXT });
		expect(html).toContain("It starts in");
		expect(html).not.toContain("No hunt yet");
	});

	test("says so when no hunt has run", () => {
		const html = page(null);
		expect(html).toContain("No hunt yet");
		expect(count(html, 'class="hunt-card" data-state="hidden"')).toBe(9);
	});
});

describe("the player's own cards", () => {
	const hand = (held: number, signedIn = true) =>
		render(
			<HuntHand
				failed={false}
				held={held}
				loading={false}
				onRetry={() => undefined}
				signedIn={signedIn}
				total={9}
			/>
		);

	test("says how many of the nine they have", () => {
		expect(hand(8)).toContain("You have 8 of 9 cards");
		expect(hand(9)).toContain("You have all 9 cards");
		expect(hand(0, false)).toContain("Sign in to see which cards you have.");
	});

	test("only a player with all nine gets the claim", () => {
		const claim = (held: number[]) =>
			render(
				<Seeded held={held}>
					<HuntPage cards={HUNT_CARDS} initial={answerOf(huntWith(9))} />
				</Seeded>
			);
		const nine = HUNT_CARDS.map(({ card }) => card);
		expect(claim(nine)).toContain("Claim the win");
		expect(claim(nine.slice(1))).not.toContain("Claim the win");
	});

	test("says until when to play to keep which card", () => {
		const html = render(
			<Seeded held={[1, 2]} leaves={[{ at: LATER, card: 2 }]}>
				<HuntPage
					cards={HUNT_CARDS}
					initial={answerOf(huntWith(2), { returnDays: 7 })}
				/>
			</Seeded>
		);
		expect(html).toContain("Play to keep your cards");
		expect(html).toContain(`dateTime="${LATER}"`);
	});
});

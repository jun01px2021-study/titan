/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import {
	HUNT_CARDS,
	HUNT_GEMS,
	HUNT_TITLE_TEXT,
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
function Seeded({ children, held }: { children: ReactNode; held: number[] }) {
	useQueryClient().setQueryData(["hunt", "mine", 1], { held, hunt: 1 });
	return children;
}

const page = (hunt: HuntView | null) =>
	render(<HuntPage cards={HUNT_CARDS} initial={{ hunt }} />);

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
				endedAt: "2026-12-26T10:00:00.000Z",
				now: {
					card: null,
					clues: [],
					nextAt: null,
					nextClueAt: null,
					phase: "over",
				},
				state: "won",
				winner: { name: "Winner", steamId: "76561197960287931" },
			})
		);
		expect(html).toContain("Winner won");
		expect(html).not.toContain("Sign in to see");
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
					<HuntPage cards={HUNT_CARDS} initial={{ hunt: huntWith(9) }} />
				</Seeded>
			);
		const nine = HUNT_CARDS.map(({ card }) => card);
		expect(claim(nine)).toContain("Claim the win");
		expect(claim(nine.slice(1))).not.toContain("Claim the win");
	});
});

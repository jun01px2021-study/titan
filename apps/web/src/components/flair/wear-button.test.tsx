/// <reference types="bun" />
// Profile items are worn where the player sees them (#1525): "Wear it" is a
// button that says when the item is on, and the inventory's Site Look shows the
// player's look with its slots beside the items.
import { describe, expect, test } from "bun:test";
import type { FlairMine } from "@hype/contracts/flair";
import {
	type FlairLoadout,
	LEGACY_BADGE_TITAN1,
	themeSetIds,
	wearFlairSet,
} from "@hype/contracts/flair-catalog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { renderWithSwitches } from "@/lib/testing/render-with-switches";

import { BackpackCosmeticsView } from "./backpack-cosmetics";
import { ProfileLookView } from "./profile-look";
import { FLAIR_QUERY_KEY } from "./use-my-flair";
import { WearButton, WearSetButton } from "./wear-button";

const HAT = "hat-party";
/** A medal: never an item, so it is not in the inventory's grid. */
const EARNED = LEGACY_BADGE_TITAN1;
const OWNER = "76561198000000001";
const OWNED = new Set([HAT]);
const SELF = { avatar: "", name: "Kettle Drum", steamId: OWNER };
const noop = () => undefined;

/** `node` for a player who owns the hat and wears `equipped`. */
const render = (node: ReactNode, equipped: FlairLoadout = {}) => {
	const client = new QueryClient();
	client.setQueryData(FLAIR_QUERY_KEY, {
		equipped,
		owned: [HAT],
	} as unknown as FlairMine);
	return renderWithSwitches(
		<QueryClientProvider client={client}>{node}</QueryClientProvider>,
		null
	);
};

const look = (panel: boolean) => (
	<ProfileLookView
		equipped={{ hat: HAT }}
		onEquip={noop}
		owned={OWNED}
		panel={panel}
		self={SELF}
	/>
);

const STANCE_WORN = /aria-label="Stance: [^"]+"/;

describe("the Wear it button", () => {
	test("wears an item that is not on", () => {
		const html = render(<WearButton id={HAT} />);
		expect(html).toContain("Wear it");
		expect(html).not.toContain('aria-disabled="true"');
	});

	test("says that the item is on, and then does nothing", () => {
		const html = render(<WearButton id={HAT} />, { hat: HAT });
		expect(html).toContain("Wearing it");
		expect(html).toContain('aria-disabled="true"');
	});
});

describe("the button for a whole set (#1850)", () => {
	const SET = themeSetIds("theme-titan");

	test("puts the set on until all of it is on, then takes it off", () => {
		const all = wearFlairSet({ hat: HAT }, SET);
		expect(render(<WearSetButton ids={SET} />)).toContain("Wear the whole set");
		expect(render(<WearSetButton ids={SET} />, all)).toContain(
			"Take the set off"
		);
		const swapped = { ...all, frame: "frame-ring" };
		expect(render(<WearSetButton ids={SET} />, swapped)).toContain(
			"Wear the whole set"
		);
	});
});

describe("the look beside the inventory's Site Look", () => {
	test("has a slot to change for each kind the category holds", () => {
		const html = render(
			<BackpackCosmeticsView
				equipped={{ badge: EARNED }}
				look={look(true)}
				onWear={noop}
				owned={new Set([HAT, EARNED])}
				owner={OWNER}
			>
				The grid
			</BackpackCosmeticsView>
		);
		expect(html).toContain("Preview of your profile card");
		expect(html).toContain('aria-label="Hat: Party hat"');
		expect(html).toContain('aria-label="Nameplate (empty)"');
		// Every kind of site look is in this category (#1781).
		expect(html).toContain('aria-label="Unusual effect (empty)"');
		expect(html).toContain("The grid");
		// The hat that is an item is in the grid; the medal is under it.
		expect(html).toContain("1 earned by playing · 1 worn");
	});

	test("a worn Wardrobe item stands in its slot", () => {
		const html = render(
			<ProfileLookView
				equipped={{}}
				onEquip={noop}
				owned={OWNED}
				self={SELF}
				wardrobeEquipped={{ stance: "stance-2" }}
				wardrobeOwned={new Set(["stance-2"])}
			/>
		);
		expect(html).toMatch(STANCE_WORN);
		expect(html).toContain('aria-label="Taunt (empty)"');
	});

	test("the Loadout still shows every slot", () => {
		const html = render(look(false));
		expect(html).toContain('aria-label="Hat: Party hat"');
		expect(html).toContain('aria-label="Unusual effect (empty)"');
	});
});

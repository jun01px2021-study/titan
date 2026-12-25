/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { LookItem } from "@hype/contracts/tf2-items/look";
import {
	type ItemLook,
	SKINS_FILE,
	type SkinsFile,
	UNUSUALS_FILE,
	type UnusualsFile,
} from "@hype/contracts/tf2-items/skin";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import {
	type ItemLookField,
	ItemLookFields,
	type ItemLookMode,
} from "./item-look";
import { dataFileKey } from "./use-item-look";

const SKINS: SkinsFile = {
	legacy: {},
	skins: {
		"3": {
			grade: "elite",
			name: "Night Owl",
			picture: null,
			warPaint: 17_003,
			weapons: [200],
			wears: [1, 2],
		},
	},
	v: 1,
};
const UNUSUALS: UnusualsFile = {
	hat: { "13": "Burning Flames" },
	taunt: { "3001": "Showstopper" },
	v: 1,
	weapon: { "701": "Hot" },
};

function render(
	item: LookItem,
	{
		anyEffect,
		fields,
		mode = "owned",
		published = true,
		value = {},
	}: {
		anyEffect?: boolean;
		fields?: readonly ItemLookField[];
		mode?: ItemLookMode;
		published?: boolean;
		value?: ItemLook;
	} = {}
): string {
	const client = new QueryClient();
	client.setQueryData(dataFileKey(SKINS_FILE), published ? SKINS : null);
	client.setQueryData(dataFileKey(UNUSUALS_FILE), published ? UNUSUALS : null);
	return renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<ItemLookFields
				anyEffect={anyEffect}
				fields={fields}
				item={item}
				mode={mode}
				onChange={() => undefined}
				value={value}
			/>
		</QueryClientProvider>
	);
}

const SCATTERGUN: LookItem = { defindex: 13, kind: "weapon" };

describe("item look fields", () => {
	test("a weapon someone has shows its wear once it has a skin", () => {
		const bare = render(SCATTERGUN);
		expect(bare).toContain("No skin");
		expect(bare).toContain("No effect");
		expect(bare).not.toContain(">Wear<");
		const skinned = render(SCATTERGUN, { value: { skin: 3, wear: 2 } });
		expect(skinned).toContain("Night Owl");
		expect(skinned).toContain("Minimal Wear");
	});

	test("a wanted weapon starts at any of each", () => {
		const html = render(SCATTERGUN, { mode: "wanted" });
		for (const text of ["Any skin", "Any wear", "Any effect"]) {
			expect(html).toContain(text);
		}
	});

	test("a hat and a taunt have only an effect", () => {
		for (const item of [
			{ defindex: 378, kind: "cosmetic" },
			{ defindex: 167, kind: "taunt" },
		] as const) {
			const html = render(item);
			expect(html).toContain("Unusual effect");
			expect(html).not.toContain(">Skin<");
			expect(html).not.toContain(">Wear<");
		}
	});

	test("a war paint is its own skin and has a wear", () => {
		const html = render({ defindex: 17_003, kind: "warpaint" });
		expect(html).toContain(">Wear<");
		expect(html).not.toContain(">Skin<");
	});

	test("shows only the fields asked for", () => {
		const html = render(SCATTERGUN, { fields: ["effect"] });
		expect(html).toContain("Unusual effect");
		expect(html).not.toContain(">Skin<");
	});

	test("nothing for a weapon with no skins, or before the data is out", () => {
		expect(render({ defindex: 45, kind: "weapon" })).toBe("");
		expect(render(SCATTERGUN, { published: false })).toBe("");
	});

	test("the builder offers an effect on a weapon with no skins", () => {
		const html = render({ defindex: 45, kind: "weapon" }, { anyEffect: true });
		expect(html).toContain("Unusual effect");
		expect(html).not.toContain(">Skin<");
	});

	test("a pick the data no longer lists can still be seen", () => {
		expect(render(SCATTERGUN, { value: { skin: 99 } })).toContain("Skin 99");
	});

	test("the picked effect shows its picture on the button (#2008)", () => {
		const hat: LookItem = { defindex: 378, kind: "cosmetic" };
		const worn = render(hat, { value: { effect: 13 } });
		expect(worn).toContain("Burning Flames");
		expect(worn).toContain('src="/art/unusual/13.webp"');
		expect(render(hat)).not.toContain("<img");
	});
});

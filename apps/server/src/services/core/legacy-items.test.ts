// Old posts name an item in words ("!item Inflatable Head"): a name the
// catalog knows is an item card, any other stays bold text (#1429).
import { beforeEach, describe, expect, test } from "bun:test";
import { StoreItemModel } from "@hype/db";

import { clearTestDatabase } from "../../testing/db";
import { setupTestDb } from "../commerce/test-helpers";
import { buildRenderContext, renderForumMarkdown } from "../forum/format";
import { invalidateStoreCatalog } from "../inventory/catalog-cache";
import {
	loadContentRenderContext,
	renderContentHtml,
} from "../social/content-text";
import {
	lookupLegacyItemNames,
	NO_LEGACY_ITEM_NAMES,
	numberLegacyItems,
} from "./legacy-items";

setupTestDb("legacy-items");
beforeEach(async () => {
	await clearTestDatabase();
	invalidateStoreCatalog();
});

const item = async (name: string, legacyId?: number) => {
	const doc = await StoreItemModel.create({
		legacyId,
		name,
		quality: "Rare",
		type: "Consumable",
	});
	return String(doc._id);
};

const post = async (message: string) => {
	const doc = { legacyId: 7, message };
	return renderContentHtml(doc, await loadContentRenderContext([doc]));
};

describe("items old posts name in words", () => {
	test("each name on its own line is a card that opens the item", async () => {
		const head = await item("Inflatable Head", 3675);
		const torso = await item("Inflatable Torso", 3677);
		const html = await post(
			"New items!\n\n!item inflatable head\n!item Inflatable Torso "
		);
		expect(html).toContain(`href="/items/${head}"`);
		expect(html).toContain(`href="/items/${torso}"`);
		expect(html.split('class="item-card"')).toHaveLength(3);
		expect(html).toContain(">Inflatable Head</a>");
		expect(html).not.toContain("!item");
	});

	test("the forum draws the same card, in old text only", async () => {
		const id = await item("Nuke", 3679);
		const text = "look: !item Nuke";
		const context = await buildRenderContext([text], [text]);
		const html = renderForumMarkdown(text, context, { legacy: true });
		expect(html).toContain(`href="/items/${id}"`);
		expect(html).toContain('class="item-card"');
		expect(renderForumMarkdown(text, context, {})).not.toContain("item-card");
	});

	test("a name without its kind is found, the oldest of two copies", async () => {
		await item("Battle Cry: BPM", 2800);
		const first = await item("Battle Cry: BPM", 2741);
		await item("Battle Cry: BPM");
		expect(await post("!item BPM \nstill broken")).toContain(
			`href="/items/${first}"`
		);
	});

	test("a full name wins over a short one", async () => {
		await item("Trail: Star", 1);
		const star = await item("Star", 2);
		expect(await post("!item Star")).toContain(`href="/items/${star}"`);
	});

	test("an unknown or unclear name stays bold text", async () => {
		await item("Trail: Star", 1);
		await item("Name Tag: Star", 2);
		const html = await post("!item Star\n!item Golden Wrench");
		expect(html).toContain("<strong>Star</strong>");
		expect(html).toContain("<strong>Golden Wrench</strong>");
		expect(html).not.toContain("item-card");
	});

	test("code and ids are left alone", async () => {
		await item("Nuke", 3679);
		const text = "`!item Nuke` and !item 42";
		const names = await lookupLegacyItemNames([text, "!item Nuke"]);
		expect(names.size).toBe(1);
		expect(numberLegacyItems(text, names)).toBe(text);
		expect(await lookupLegacyItemNames(["hello", "!item 42"])).toBe(
			NO_LEGACY_ITEM_NAMES
		);
	});
});

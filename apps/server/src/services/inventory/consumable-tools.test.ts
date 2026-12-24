// The items under Tools and Paint Cans, the sub-categories of Consumable
// (#1829): each one still does its job on an item and is spent, though the site
// no longer lists it as a type of its own. A new tool needs its line here: USES
// has one for every stored type of the two sub-categories.
import { describe, expect, test } from "bun:test";
import {
	CONSUMABLE_KIND_TYPES,
	type ConsumableKindType,
	shopCategoryOf,
} from "@hype/contracts/consumable-kinds";
import { CUSTOM_PAINT_KEY } from "@hype/contracts/item-paint";
import { ITEM_TAGS } from "@hype/contracts/item-tags";
import { STRANGE_TOOLS } from "@hype/contracts/strange-tools";
import { TITLE_RESIZER_FUNCTION } from "@hype/contracts/title-size";
import { WEAPON_KITS } from "@hype/contracts/weapon-kits";
import { InventoryItemModel } from "@hype/db";

import {
	eventsOf,
	giveCopy,
	makePlayer,
	makeStoreItem,
	setupHistoryDb,
} from "./history-test-helpers";
import { writeItemTag } from "./item-tags";
import { applyPaint } from "./paint";
import { makeStrange, moveStrangeKills } from "./strange";
import { resizeTitle } from "./title-size";
import { reinforceWeapon } from "./weapon-reinforce";
import { repairWeapon } from "./weapon-repair";

setupHistoryDb();

interface Ids {
	itemId: string;
	steamId: string;
	toolId: string;
	userId: string;
}

interface Use {
	/** `StoreItem.function` of the tool. */
	function: string;
	/** What the changed copy has afterwards. */
	leaves: object;
	/** Uses the tool on a title; `otherId` is a second copy of that title. */
	run: (ids: Ids, otherId: string) => Promise<unknown>;
}

const strangeWith = (id: string, kills: number) =>
	InventoryItemModel.updateOne(
		{ _id: id },
		{ $set: { strange: { at: new Date(), kills } } }
	);

/** A custom weapon with this much left of 900, on the copy the other tools use. */
const makeWeapon = (id: string, durability: number) =>
	InventoryItemModel.updateOne(
		{ _id: id },
		{
			$set: {
				weapon: {
					attrs: [],
					classType: 6,
					defindex: 15,
					durability,
					entityClass: "tf_weapon_minigun",
					maxDurability: 900,
					slot: 0,
					source: "giant",
					title: "Giant Heavy's Minigun",
				},
			},
		}
	);

const USES: Record<ConsumableKindType, Use> = {
	"Description Tag": {
		function: ITEM_TAGS.description.function,
		leaves: { customText: { text: "Won on Dustbowl" } },
		run: (ids) => writeItemTag("description", ids, "Won on Dustbowl"),
	},
	"Naming Tag": {
		function: ITEM_TAGS.name.function,
		leaves: { customName: { text: "Old Faithful" } },
		run: (ids) => writeItemTag("name", ids, "Old Faithful"),
	},
	"Paint Can": {
		function: CUSTOM_PAINT_KEY,
		leaves: { paint: { key: CUSTOM_PAINT_KEY } },
		run: ({ toolId, ...ids }) =>
			applyPaint({ ...ids, canId: toolId, spec: "FF69B4" }),
	},
	"Strange Count Transfer Tool": {
		function: STRANGE_TOOLS.transfer.function,
		leaves: { strange: { kills: 1050 } },
		run: async (ids, otherId) => {
			await strangeWith(ids.itemId, 50);
			await strangeWith(otherId, 1000);
			return await moveStrangeKills(ids, otherId);
		},
	},
	Strangifier: {
		function: STRANGE_TOOLS.strangifier.function,
		leaves: { strange: { kills: 0 } },
		run: (ids) => makeStrange(ids),
	},
	"Title Resizer": {
		function: TITLE_RESIZER_FUNCTION,
		leaves: { titleSize: { percent: 120 } },
		run: (ids) => resizeTitle(ids, 120),
	},
	"Weapon Reinforcement Kit": {
		function: WEAPON_KITS.reinforce.function,
		leaves: { weapon: { durability: 1350, repairs: 1 } },
		run: async (ids) => {
			await makeWeapon(ids.itemId, 900);
			return await reinforceWeapon(ids);
		},
	},
	"Weapon Repair Kit": {
		function: WEAPON_KITS.repair.function,
		leaves: { weapon: { durability: 900, repairs: 1 } },
		run: async (ids) => {
			await makeWeapon(ids.itemId, 100);
			// The lowest roll is a Masterwork repair: full durability.
			return await repairWeapon(ids, 0);
		},
	},
};

describe("the tools and paint under Consumable", () => {
	test.each([...CONSUMABLE_KIND_TYPES])(
		"%s can still be used",
		async (type) => {
			const use = USES[type];
			const ann = await makePlayer("Ann");
			const title = await makeStoreItem({
				function: "4FE3D0",
				name: "The Unbreakable",
				type: "Player Title",
			});
			const target = await giveCopy(ann, title._id);
			const other = await giveCopy(ann, title._id);
			const item = await makeStoreItem({
				function: use.function,
				name: type,
				type,
			});
			const tool = await giveCopy(ann, item._id);

			expect(shopCategoryOf(item.type)).toBe("Consumable");
			await use.run(
				{
					itemId: target.id,
					steamId: ann.steamId,
					toolId: tool.id,
					userId: String(ann.userId),
				},
				other.id
			);

			const changed = await InventoryItemModel.findById(target.id).lean();
			expect(changed).toMatchObject(use.leaves);
			expect(changed?.serial).toBe(target.serial);
			expect(await InventoryItemModel.exists({ _id: tool.id })).toBeNull();
			expect(await eventsOf(tool.serial)).toContain("used");
		}
	);
});

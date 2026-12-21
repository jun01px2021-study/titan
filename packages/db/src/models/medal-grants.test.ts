// Medal grant ledger and medal keys (#769): the unique indexes that keep one
// grant per player and medal, and one definition per medal.
import { describe, expect, test } from "bun:test";
import { Types } from "mongoose";

import { StoreItemModel } from "./items";
import { MedalGrantModel } from "./medal-grants";

type IndexSpec = [Record<string, unknown>, Record<string, unknown>];

const byName = (indexes: IndexSpec[], name: string) =>
	indexes.find(([, options]) => options.name === name);

describe("medal grant models", () => {
	test("one grant per player and medal", () => {
		const index = byName(
			MedalGrantModel.schema.indexes() as IndexSpec[],
			"medal_grants_user_medal_unique"
		);
		expect(index?.[0]).toEqual({ medal: 1, userId: 1 });
		expect(index?.[1].unique).toBe(true);
	});

	test("a grant validates without a serial", () => {
		const grant = new MedalGrantModel({
			grantedAt: new Date(),
			medal: "career-0-1",
			source: "sync",
			userId: new Types.ObjectId(),
		});
		expect(grant.serial).toBeNull();
		expect(grant.validateSync()).toBeUndefined();
	});

	test("one store item per medal, only where a key is set", () => {
		const index = byName(
			StoreItemModel.schema.indexes() as IndexSpec[],
			"store_items_medal_key_unique"
		);
		expect(index?.[0]).toEqual({ medalKey: 1 });
		expect(index?.[1].unique).toBe(true);
		expect(index?.[1].partialFilterExpression).toEqual({
			medalKey: { $type: "string" },
		});
	});
});

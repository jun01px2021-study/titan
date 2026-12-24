// A title the site hands out (#945) cannot be retired or made sellable,
// tradable or another type by staff; its name and colour stay editable.
import { describe, expect, test } from "bun:test";
import {
	STAFF_ITEM_DEFAULTS,
	type StaffItemFieldChange,
} from "@hype/contracts/staff-item-registry";

import { bulkPlan } from "./lifecycle";
import {
	assertManagedTitleEdit,
	assertNotManagedTitle,
	isManagedTitle,
	MANAGED_TITLE_SKIP,
} from "./title-guard";

const managed = { titleKey: "role.admin" };
const plain = { titleKey: null };

const change = (
	field: StaffItemFieldChange["field"],
	after: boolean | number | string
): StaffItemFieldChange => ({ after, before: "", field });

const codeOf = (fn: () => void): string | null => {
	try {
		fn();
		return null;
	} catch (error) {
		return (error as { code?: string }).code ?? "thrown";
	}
};

describe("managed titles", () => {
	test("only an item with a title key is managed", () => {
		expect(isManagedTitle(managed)).toBe(true);
		expect(isManagedTitle(plain)).toBe(false);
		expect(isManagedTitle({})).toBe(false);
		expect(isManagedTitle({ titleKey: "" })).toBe(false);
	});

	test("retiring a managed title is refused", () => {
		expect(codeOf(() => assertNotManagedTitle(managed))).toBe(
			"ITEM_TITLE_MANAGED"
		);
		expect(codeOf(() => assertNotManagedTitle(plain))).toBeNull();
	});

	test("its price, flags and type are locked, its name and colour are not", () => {
		for (const locked of [
			change("price", 100),
			change("isTradable", true),
			change("isMarketable", true),
			change("isGiftable", true),
			change("type", "Hud Title"),
		]) {
			expect(codeOf(() => assertManagedTitleEdit(managed, [locked]))).toBe(
				"ITEM_TITLE_MANAGED"
			);
			expect(codeOf(() => assertManagedTitleEdit(plain, [locked]))).toBeNull();
		}
		expect(
			codeOf(() =>
				assertManagedTitleEdit(managed, [
					change("name", "Title: Admin"),
					change("function", "E7B53B"),
				])
			)
		).toBeNull();
	});

	test("only root renames or recolours a community title (#192)", () => {
		const community = { titleKey: "community.map-designer" };
		const rename = [change("name", "Title: Admin")];
		expect(codeOf(() => assertManagedTitleEdit(community, rename))).toBe(
			"ITEM_TITLE_ROOT"
		);
		expect(
			codeOf(() => assertManagedTitleEdit(community, rename, true))
		).toBeNull();
		expect(
			codeOf(() =>
				assertManagedTitleEdit(community, [change("isTradable", true)], true)
			)
		).toBe("ITEM_TITLE_MANAGED");
	});

	test("a bulk retire skips managed titles", () => {
		const item = { retired: false, values: STAFF_ITEM_DEFAULTS };
		expect(bulkPlan({ action: "retire" }, { ...item, managed: true })).toEqual({
			skip: MANAGED_TITLE_SKIP,
		});
		expect(bulkPlan({ action: "retire" }, item)).toEqual({ retire: true });
	});
});

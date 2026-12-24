import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/*
 * One search, filter and sort bar for every list of items (#1771). A page
 * that shows items takes `ListBar` (picker/list-bar.tsx), or `ListSearchBox`
 * where the search stands alone, instead of a search field or a filter row of
 * its own: phones then get the same drawer and every list the same words.
 */
const COMPONENTS = join(import.meta.dir, "..");
const HOME = "items/picker/";
const CODE = /(?<!\.test)\.tsx$/;
const COMMENT = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
const ITEM_FOLDER =
	/^(?:admin\/items|inventory|item-catalog|items|market|tf2)\//;
const SHOWS_ITEMS =
	/\/items\/(?:item-tile|tf2-item-tile|item-picture|picker\/[\w-]+)"/;
const OWN_CONTROLS =
	/type="search"|<(?:FilterBar|FilterChips|FilterSheet|ListSearch|ListToolbar|PhoneFilters|SearchField)\b/;

/**
 * Lists of something else (games, offers, loadouts, servers) on a page with items, or
 * a choice in a form that also picks items.
 */
const OTHER_LISTS = [
	"admin/items/submission-picker.tsx",
	"coinflip/coinflip-lobby.tsx",
	"commerce/admin-console/voucher-form.tsx",
	"inventory/server-presets-dialog.tsx",
	"market/admin/trade-closes.tsx",
	"market/trading-views.tsx",
	"tf2/loadouts/loadout-browse.tsx",
];

test("no list of items has its own search or filter controls", () => {
	const own = readdirSync(COMPONENTS, { recursive: true })
		.map((file) => String(file).replaceAll("\\", "/"))
		.filter((file) => CODE.test(file) && !file.startsWith(HOME))
		.filter((file) => {
			const code = readFileSync(join(COMPONENTS, file), "utf8").replace(
				COMMENT,
				""
			);
			return (
				(ITEM_FOLDER.test(file) || SHOWS_ITEMS.test(code)) &&
				OWN_CONTROLS.test(code)
			);
		})
		.sort();
	expect(own).toEqual(OTHER_LISTS);
});

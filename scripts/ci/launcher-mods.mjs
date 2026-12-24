// A GameBanana mod in the released Titan Launcher (#684), with the live site:
// browses, searches, installs mod 12410, checks the files in tf/custom, turns
// it off and on, looks at Installations and removes it again. Also Home and
// the mod list in Low performance mode, light (#1720). Runs after
// launcher-shots.mjs in the open launcher, on a throwaway machine
// (.github/workflows/launcher-shots.yml).
import { readdir } from "node:fs/promises";
import {
	both,
	browser,
	button,
	expect,
	invoke,
	main,
	open,
	shoot,
	WAIT_MS,
} from "./launcher-page.mjs";

const CUSTOM = process.env.TF_CUSTOM;
const LIST = "downloads/mods";
// One VPK of 1.7 MB: GameBanana sends some files at under 100 KB/s, and the
// 55 MB of mod 25900 did not arrive in WAIT_MS.
const ID = 12_410;
const FOLDER = `gamebanana-${ID}`;
const A_MOD = /: details$/u;

/** The mod as the launcher finds it on the disk. */
async function entry() {
	const { entries } = await invoke("list_custom_entries");
	return entries.find((one) => one.source?.id === ID);
}

const mod = await invoke("gamebanana_mod", { id: ID });
const details = () =>
	main.getByRole("button", { exact: true, name: `${mod.name}: details` });
expect(!(await entry()), `${mod.name} by ${mod.author} is not installed yet`);

await both(LIST, "mods-list", () =>
	main.getByRole("button", { name: A_MOD }).first()
);
// The same list as rows and as tiles. both() loads the window anew for each
// picture, so the view it finds there is the one that was kept.
const view = (name) =>
	main
		.getByRole("main")
		.getByRole("button", { exact: true, name: `${name} view` });
const pick = async (list, option) => {
	await main.getByRole("combobox", { name: list }).click();
	await main.getByRole("option", { exact: true, name: option }).click();
};
for (const [name, item] of [
	["List", ".dl-row:visible"],
	["Compact", ".dl-tile:visible"],
]) {
	await view(name).click();
	await both(LIST, name === "List" ? "mods-rows" : "mods-compact", () =>
		main.locator(item).first()
	);
}
await pick("Category", "Skins");
await pick("Sort by", "Newest");
await open(LIST, "dark");
await main.locator(".dl-tile:visible").first().waitFor({ timeout: WAIT_MS });
const kept = await main.getByRole("combobox").allInnerTexts();
expect(
	(await view("Compact").getAttribute("aria-pressed")) === "true" &&
		kept.some((text) => text.includes("Skins")) &&
		kept.some((text) => text.includes("Newest")),
	"view, category and order are still there after a restart of the window"
);
await shoot("mods-kept-dark");
await pick("Category", "All categories");
await pick("Sort by", "Most popular");
await view("Grid").click();
await main.getByRole("searchbox", { name: "Search GameBanana" }).fill(mod.name);
// The mod is in the list before the search too. A search has no category, so
// the results are on their way once that picker is gone.
await main
	.getByRole("combobox", { name: "Category" })
	.waitFor({ state: "hidden", timeout: WAIT_MS });
await details().waitFor({ timeout: WAIT_MS });
await shoot("mods-search-dark");
await details().click();

await button("Install").click({ timeout: WAIT_MS });
try {
	await main
		.getByText(`${mod.name} is installed.`)
		.waitFor({ timeout: WAIT_MS });
} catch (error) {
	await shoot("mods-not-installed");
	throw error;
}
await shoot("mods-installed-toast");
const files = await readdir(`${CUSTOM}\\${FOLDER}`, { recursive: true });
const there = await entry();
expect(
	there.enabled && there.fileCount > 0 && files.length >= there.fileCount,
	`one click put ${there.fileCount} files into tf/custom/${FOLDER}`
);
console.log(files.slice(0, 20).join("\n"));
await both(`${LIST}/${ID}`, "mods-installed", () => button("Turn off"));

await button("Turn off").click();
await button("Turn on").waitFor({ timeout: WAIT_MS });
expect(
	!((await entry()).enabled || (await readdir(CUSTOM)).includes(FOLDER)),
	"Turn off takes it out of tf/custom"
);
await button("Turn on").click();
await button("Turn off").waitFor({ timeout: WAIT_MS });
expect((await readdir(CUSTOM)).includes(FOLDER), "Turn on brings it back");
await both("custom", "mods-installations", () =>
	main.getByRole("row").filter({ hasText: mod.name })
);

await open(`${LIST}/${ID}`, "dark");
await button("Remove").click({ timeout: WAIT_MS });
await main
	.getByRole("alertdialog")
	.getByRole("button", { name: "Remove" })
	.click();
await button("Install").waitFor({ timeout: WAIT_MS });
expect(
	!((await entry()) || (await readdir(CUSTOM)).includes(FOLDER)),
	"Remove deletes its files"
);

for (const theme of ["light", "dark"]) {
	await open("home", theme, true);
	await shoot(`lite-home-${theme}`);
	await open("downloads", theme, true);
	await shoot(`lite-downloads-${theme}`);
}
await open("home", "dark");
await browser.close();

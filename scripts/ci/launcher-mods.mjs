// A GameBanana mod in the released Titan Launcher (#684), with the live site:
// browses, searches, installs mod 12410, checks the files in tf/custom, turns
// it off and on, looks at Installations and removes it again. Also Home and
// the mod list in Low performance mode, light (#1720). Runs after
// launcher-shots.mjs in the open launcher, on a throwaway machine
// (.github/workflows/launcher-shots.yml).
import { readdir, writeFile } from "node:fs/promises";
// biome-ignore lint/correctness/noUndeclaredDependencies: the workflow installs playwright-core next to this script; the repo never does
import { chromium } from "playwright-core";

const OUT = process.env.SHOT_OUT ?? "shots";
const CUSTOM = process.env.TF_CUSTOM;
const LIST = "downloads/mods";
// One VPK of 1.7 MB: GameBanana sends some files at under 100 KB/s, and the
// 55 MB of mod 25900 did not arrive in WAIT_MS.
const ID = 12_410;
const FOLDER = `gamebanana-${ID}`;
const A_MOD = /: details$/u;
const WAIT_MS = 120_000;
const SETTLE_MS = 5000;
const SIZE = { height: 860, width: 1180 };

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const expect = (holds, what) => {
	if (!holds) {
		throw new Error(`not so: ${what}`);
	}
	console.log(`::notice::${what}`);
};

const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
const main = browser
	.contexts()
	.flatMap((context) => context.pages())
	.find((page) => new URL(page.url()).hostname === "tauri.localhost");

const invoke = (command, args) =>
	main.evaluate(
		([name, input]) => window.__TAURI_INTERNALS__.invoke(name, input),
		[command, args]
	);

/** The mod as the launcher finds it on the disk. */
async function entry() {
	const { entries } = await invoke("list_custom_entries");
	return entries.find((one) => one.source?.id === ID);
}

async function open(hash, theme, lite = false) {
	await invoke("update_settings", { patch: { appearance: theme } });
	await main.evaluate(
		([next, appearance, low]) => {
			localStorage.setItem("theme", appearance);
			localStorage.setItem("seasonal-effects", "off");
			localStorage.setItem("low-performance", low ? "on" : "off");
			location.hash = next;
			setTimeout(() => location.reload(), 50);
		},
		[hash, theme, lite]
	);
	await sleep(SETTLE_MS);
}

async function shoot(file) {
	const cdp = await main.context().newCDPSession(main);
	await cdp.send("Emulation.setDeviceMetricsOverride", {
		...SIZE,
		deviceScaleFactor: 2,
		mobile: false,
	});
	await sleep(1500);
	const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
	await writeFile(`${OUT}/${file}.png`, Buffer.from(data, "base64"));
	await cdp.send("Emulation.clearDeviceMetricsOverride");
	await cdp.detach();
}

/** The page in both themes; ends in the dark one. */
async function both(hash, name, ready) {
	for (const theme of ["light", "dark"]) {
		await open(hash, theme);
		await ready().waitFor({ timeout: WAIT_MS });
		await shoot(`mods-${name}-${theme}`);
	}
}

const button = (name) =>
	main.getByRole("main").getByRole("button", { exact: true, name });

const mod = await invoke("gamebanana_mod", { id: ID });
const details = () =>
	main.getByRole("button", { exact: true, name: `${mod.name}: details` });
expect(!(await entry()), `${mod.name} by ${mod.author} is not installed yet`);

await both(LIST, "list", () =>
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
	await both(LIST, name === "List" ? "rows" : "compact", () =>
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
await both(`${LIST}/${ID}`, "installed", () => button("Turn off"));

await button("Turn off").click();
await button("Turn on").waitFor({ timeout: WAIT_MS });
expect(
	!((await entry()).enabled || (await readdir(CUSTOM)).includes(FOLDER)),
	"Turn off takes it out of tf/custom"
);
await button("Turn on").click();
await button("Turn off").waitFor({ timeout: WAIT_MS });
expect((await readdir(CUSTOM)).includes(FOLDER), "Turn on brings it back");
await both("custom", "installations", () =>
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

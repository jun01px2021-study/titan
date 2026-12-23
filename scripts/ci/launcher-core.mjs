// A clean PC gets Titan Core from the released Titan Launcher (#64): installs
// the live pack, then reads every file in tf/custom/titan-core again and
// compares it with the live list, so a missing, changed or extra file fails.
// Runs after launcher-shots.mjs in the open launcher, on a throwaway machine
// (.github/workflows/launcher-shots.yml).
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";
// biome-ignore lint/correctness/noUndeclaredDependencies: the workflow installs playwright-core next to this script; the repo never does
import { chromium } from "playwright-core";

const OUT = process.env.SHOT_OUT ?? "shots";
const FOLDER = join(process.env.TF_CUSTOM, "titan-core");
const LIST = "https://titan.tf/api/content/packs/core/manifest";
/** The launcher's own files start with a dot. */
const OWN = /^\./u;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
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

async function installed() {
	const { packs } = await invoke("list_content_packs");
	return packs.find((pack) => pack.key === "core").local;
}

if (await installed()) {
	throw new Error("Titan Core is already here: this is no clean PC");
}
const { files, version } = await (await fetch(LIST)).json();
await main.evaluate(() => {
	location.hash = "downloads/core";
});
await invoke("install_content_pack", { key: "core", mode: "fresh" });
if (!(await installed())) {
	throw new Error("Titan Core is not installed");
}
await sleep(3000);
await writeFile(`${OUT}/core-installed.png`, await main.screenshot());

const wanted = new Map(
	files.map((file) => [file.path.toLowerCase(), file.sha256])
);
const entries = await readdir(FOLDER, { recursive: true, withFileTypes: true });
const wrong = [];
let same = 0;
for (const entry of entries.filter((one) => one.isFile())) {
	const full = join(entry.parentPath, entry.name);
	const path = relative(FOLDER, full).replaceAll("\\", "/");
	const hash = createHash("sha256")
		.update(await readFile(full))
		.digest("hex");
	if (wanted.get(path.toLowerCase()) === hash) {
		same += 1;
		wanted.delete(path.toLowerCase());
	} else if (!OWN.test(entry.name)) {
		wrong.push(path);
	}
}
console.log("not on the list or changed:", wrong.slice(0, 20));
console.log("missing:", [...wanted.keys()].slice(0, 20));
if (wrong.length > 0 || wanted.size > 0) {
	throw new Error(`${wanted.size} missing, ${wrong.length} wrong`);
}
console.log(
	`::notice::Titan Core ${version} on a clean PC: ${same} files, all as on the live list`
);
await browser.close();

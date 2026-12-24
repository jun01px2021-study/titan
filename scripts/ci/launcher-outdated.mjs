// An outdated pack in the released Titan Launcher is updated before TF2 starts
// (#1442): installs a live pack, turns the copy on disk into an older one with
// files missing, and presses Play. Steam is a stand-in that writes down what it
// is asked (launcher-steam.cs), so the order can be checked: first the update,
// then TF2. Runs after launcher-shots.mjs in the open launcher, on a throwaway
// machine (.github/workflows/launcher-shots.yml).
import { execFileSync } from "node:child_process";
import {
	existsSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

import {
	expect,
	invoke,
	main,
	open,
	prove,
	shoot,
	sleep,
	WAIT_MS,
} from "./launcher-page.mjs";

const KEY = "maps-cp";
const FOLDER = join(process.env.TF_CUSTOM, `titan-${KEY}`);
const STATE = join(FOLDER, ".titan-pack.json");
const ASKED = "C:/Steam/asked.log";
const LOGS = `${process.env.LOCALAPPDATA}/tf.titan.desktop/logs`;
const NOTE = "HKCU\\Software\\Valve\\Steam";
const LINE = /\r?\n/u;
const PROGRESS = /^\d+% · /u;
/** The launcher looks at its settings again this often. */
const TICK_MS = 25_000;
/** What the launcher writes about this click and its updates. */
const OWN_LINE = /before TF2|the updates took|(?:join|play) #|#\d+: |maps-cp/u;

const lines = (file) =>
	existsSync(file)
		? readFileSync(file, "utf8").split(LINE).filter(Boolean)
		: [];
const log = () =>
	readdirSync(LOGS)
		.filter((name) => name.endsWith(".log"))
		.flatMap((name) => lines(`${LOGS}/${name}`));
const onDisk = () => JSON.parse(readFileSync(STATE, "utf8"));
const pack = async () =>
	(await invoke("list_content_packs")).packs.find((one) => one.key === KEY);

/** Steam's note that TF2 is closed. */
function tf2Closed() {
	for (const [key, value] of [
		[NOTE, "RunningAppID"],
		[`${NOTE}\\Apps\\440`, "Running"],
	]) {
		execFileSync("reg", [
			...["add", key, "/v", value, "/t", "REG_DWORD"],
			...["/d", "0", "/f"],
		]);
	}
}

/** The copy on disk becomes an older one: every second file isn't there yet. */
function age() {
	const state = onDisk();
	const gone = state.files.filter((_, at) => at % 2 === 0);
	for (const file of gone) {
		rmSync(join(FOLDER, file.path));
	}
	writeFileSync(
		STATE,
		JSON.stringify({
			...state,
			files: state.files.filter((file) => !gone.includes(file)),
			treeHash: "0".repeat(64),
			version: "2026.11.01-test",
		})
	);
	return gone.map((file) => file.path);
}

await prove("outdated", async () => {
	tf2Closed();
	await invoke("update_settings", { patch: { autoUpdateContent: true } });
	await sleep(TICK_MS);
	await invoke("install_content_pack", { key: KEY, mode: "fresh" });
	const live = (await pack()).remote;
	const gone = age();
	expect(
		(await pack()).status === "outdated",
		`${live.name} ${onDisk().version} is outdated, ${gone.length} files are missing`
	);

	await open("home", "dark");
	const hero = main.getByRole("region", { name: "Play" });
	const asked = lines(ASKED).length;
	const logged = log().length;
	await hero
		.getByRole("button", { exact: true, name: "Play" })
		.click({ timeout: WAIT_MS });
	await hero.getByText(PROGRESS).waitFor({ timeout: WAIT_MS });
	expect(
		lines(ASKED).length === asked,
		`Play shows "${await hero.getByText(PROGRESS).first().innerText()}", TF2 is not asked for yet`
	);
	await shoot("outdated-updating-dark");

	const end = Date.now() + WAIT_MS;
	while (lines(ASKED).length === asked) {
		if (Date.now() > end) {
			throw new Error("Steam was never asked for TF2");
		}
		await sleep(100);
	}
	const now = onDisk();
	expect(
		now.version === live.version && now.treeHash === live.treeHash,
		`Steam got "${lines(ASKED)[asked]}" with ${live.name} ${now.version} on disk`
	);
	expect(
		gone.every((path) => existsSync(join(FOLDER, path))),
		`the ${gone.length} missing files are there`
	);
	await sleep(5000);
	const own = log()
		.slice(logged)
		.filter((line) => OWN_LINE.test(line));
	console.log(own.join("\n"));
	writeFileSync(
		`${process.env.SHOT_OUT ?? "shots"}/outdated-log.txt`,
		own.join("\n")
	);
	expect(
		own.some((line) => line.includes("before TF2: 1 outdated packs")),
		"the launcher's log has the look before TF2"
	);
});

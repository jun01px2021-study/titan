// Default Titan content (#53, with #182's emotes and trails): the generator's folder rules, the committed
// list (configs/titan/content-defaults.txt), the plugin that puts it in the downloads table and the setup
// step that puts the files on the game server. The manifest is live data, so the generator runs here on a
// small one. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
	checkLimits,
	comparePaths,
	DEFAULT_FOLDERS,
	dropUnworn,
	isDefault,
	LIST_PATH,
	MAX_DEFAULT_BYTES,
	MAX_DEFAULT_FILES,
	parseDefaults,
	parseUnworn,
	renderDefaults,
	selectDefaults,
	UNWORN_PATH,
} from "./content-defaults";

const ROOT = join(import.meta.dir, "..", "..");
const read = (rel: string) =>
	readFileSync(join(ROOT, rel), "utf8").replaceAll("\r\n", "\n");
const entryLines = (text: string) =>
	text.split("\n").filter((line) => line !== "" && !line.startsWith("//"));

const EFFECTS = "game/tf/addons/sourcemod/scripting/titan-effects";
const EMOTES = "materials/Titan2/Content/Items/emote/";
const TRAILS = "materials/Titan2/Content/Items/trail/";
const SHA_LINE = /^[0-9a-f]{64} {2}(?:materials|sound)\/[A-Za-z0-9_./-]+$/;
const TOTAL = /^\/\/ (\d+) files, (\d+) bytes/m;
const DIR_FORMAT = /#define \w+_DIR_FORMAT "([^"]+)\/%s\.mp3"/g;
const VOICE_PATH = /"[a-z]+\|[^|]+\|\d+\|(Titan2\.1\/[^|]+)\/[^/|]+\|\d+"/g;
const EXIT = /\bexit\b/;

const hash = (n: number) => n.toString(16).padStart(64, "0");
const file = (path: string, size = 10, n = 1) => ({
	path,
	sha256: hash(n),
	size,
});

describe("content defaults generator", () => {
	test("picks emotes, trails, the AFK sprite and the voice-like sounds, never the big music", () => {
		const picked = selectDefaults([
			file("sound/Titan2.1/Content/Items/22/1.mp3"),
			file("sound/Titan2.1/Content/Items/24/1.mp3"),
			file("sound/Titan2.1/Content/Items/15/2.mp3"),
			file("sound/Titan2.1/Content/Items/6/1.mp3"),
			file("sound/Titan2.1/Content/Items/1/4.mp3"),
			file("sound/mvmthemes/boss.mp3"),
			file("models/Titan2/Content/Fox3/foxpyro_fix.mdl"),
			file("materials/hud/x.vtf"),
			file(`${TRAILS}a.vmt`),
			file(`${EMOTES}1_2.vtf`),
			file("materials/Titan2/Content/Misc/AFK.vmt"),
		]);
		expect(picked.map((f) => f.path)).toEqual([
			`${EMOTES}1_2.vtf`,
			`${TRAILS}a.vmt`,
			"materials/Titan2/Content/Misc/AFK.vmt",
			"sound/Titan2.1/Content/Items/15/2.mp3",
			"sound/Titan2.1/Content/Items/6/1.mp3",
		]);
		// "1/" must not match "15/", nor "6/" a "60/" folder
		expect(isDefault("sound/Titan2.1/Content/Items/1/4.mp3")).toBe(false);
		expect(isDefault("sound/Titan2.1/Content/Items/60/4.mp3")).toBe(false);
	});

	test("refuses paths and hashes the server would not take, and duplicates", () => {
		const spaced = file(`${EMOTES}a b.vtf`);
		const climbs = file(`${EMOTES}../x.vtf`);
		const badHash = { path: `${EMOTES}a.vtf`, sha256: "abc", size: 1 };
		const twice = [file(`${EMOTES}a.vtf`), file(`${EMOTES}a.vtf`)];
		expect(() => selectDefaults([spaced])).toThrow("unsafe");
		expect(() => selectDefaults([climbs])).toThrow("unsafe");
		expect(() => selectDefaults([badHash])).toThrow("sha256");
		expect(() => selectDefaults(twice)).toThrow("twice");
	});

	test("renders sha256sum lines under a header with the totals, and parses them back", () => {
		const files = selectDefaults([
			file(`${TRAILS}b.vtf`, 300, 2),
			file(`${TRAILS}b.vmt`, 100, 3),
		]);
		const text = renderDefaults(files);
		expect(text.endsWith(`${hash(2)}  ${TRAILS}b.vtf\n`)).toBe(true);
		expect(text).toContain("// 2 files, 400 bytes");
		expect(parseDefaults(text)).toEqual([
			{ sha256: hash(3), path: `${TRAILS}b.vmt` },
			{ sha256: hash(2), path: `${TRAILS}b.vtf` },
		]);
	});

	test("leaves out the items no active player has equipped", () => {
		const unworn = parseUnworn(
			`// why\r\n${TRAILS}b.vmt\r\n\n${TRAILS}b.vtf\n`
		);
		expect([...unworn]).toEqual([`${TRAILS}b.vmt`, `${TRAILS}b.vtf`]);
		const files = [
			file(`${TRAILS}a.vmt`),
			file(`${TRAILS}b.vmt`),
			file(`${TRAILS}b.vtf`),
		];
		expect(dropUnworn(files, unworn).map((f) => f.path)).toEqual([
			`${TRAILS}a.vmt`,
		]);
	});

	test("an empty, too long or too big list stops the generator", () => {
		const emote = (i: number, size = 1) => file(`${EMOTES}${i}.vtf`, size, i);
		const count = MAX_DEFAULT_FILES + 1;
		const many = Array.from({ length: count }, (_, i) => emote(i));
		const huge = emote(1, MAX_DEFAULT_BYTES + 1);
		expect(() => checkLimits([])).toThrow("no default files");
		expect(() => checkLimits(many)).toThrow("over");
		expect(() => checkLimits([huge])).toThrow("over");
		expect(() => checkLimits([emote(1)])).not.toThrow();
	});
});

describe("committed content-defaults.txt", () => {
	const text = read(LIST_PATH);
	const lines = entryLines(text);
	const paths = parseDefaults(text).map((entry) => entry.path);

	test("every line is a sha256 and a safe path in a default folder, sorted and unique", () => {
		expect(lines.length).toBeGreaterThan(0);
		expect(lines.length).toBeLessThanOrEqual(MAX_DEFAULT_FILES);
		for (const line of lines) {
			expect(line).toMatch(SHA_LINE);
		}
		for (const path of paths) {
			expect(isDefault(path)).toBe(true);
		}
		const sorted = [...new Set(paths)].sort(comparePaths);
		expect(paths).toEqual(sorted);
	});

	test("the header's file count matches the list and the size stays under the cap", () => {
		const total = text.match(TOTAL);
		expect(Number(total?.[1])).toBe(lines.length);
		expect(Number(total?.[2])).toBeLessThanOrEqual(MAX_DEFAULT_BYTES);
	});

	test("lists none of the unworn items, and those are default files without duplicates", () => {
		const source = read(UNWORN_PATH);
		const unworn = parseUnworn(source);
		expect(entryLines(source).length).toBe(unworn.size);
		expect(paths.filter((p) => unworn.has(p))).toEqual([]);
		expect([...unworn].filter((p) => !isDefault(p))).toEqual([]);
	});

	test("each default folder has files, so a pack that moved them fails here", () => {
		for (const folder of DEFAULT_FOLDERS) {
			expect(paths.some((p) => p.startsWith(folder.prefix))).toBe(true);
		}
		expect(paths).toContain("materials/Titan2/Content/Misc/AFK.vmt");
	});

	test("covers the sounds titan-effects plays to other players, not the dispenser, round-end, spawn or upgrade station music", () => {
		const sources = readdirSync(join(ROOT, EFFECTS))
			.filter((f) => f.endsWith(".sp"))
			.map((f) => read(`${EFFECTS}/${f}`))
			.join("\n");
		const dirs = new Set([
			...[...sources.matchAll(DIR_FORMAT)].map((m) => `sound/${m[1]}/`),
			...[...sources.matchAll(VOICE_PATH)].map((m) => `sound/${m[1]}/`),
		]);
		const optional = [
			"sound/Titan2.1/Content/Items/22/",
			"sound/Titan2.1/Content/Items/24/",
			"sound/Titan2.1/Content/Items/78/", // spawn music: only its owner hears it
			"sound/Titan2.1/Content/Items/81/", // upgrade station music: the same
		];
		for (const dir of optional) {
			expect(dirs).toContain(dir);
			expect(paths.some((p) => p.startsWith(dir))).toBe(false);
		}
		for (const dir of dirs) {
			if (!optional.includes(dir)) {
				expect(isDefault(`${dir}x.mp3`)).toBe(true);
			}
		}
	});
});

describe("defaults reach the game server and the players", () => {
	const content = read(
		"game/tf/addons/sourcemod/scripting/titan-server/content.sp"
	);
	const setup = read("game/server/setup.sh");
	const helper = read("game/server/setup-defaults.sh");

	test("titan-server adds every listed file the server has to the downloads table at map start", () => {
		const start = content.slice(content.indexOf("void Content_OnMapStart()"));
		const body = start.slice(0, start.indexOf("}"));
		expect(body).toContain("Content_LoadDefaults();");
		const at = content.indexOf("static void Content_LoadDefaults()");
		const load = content.slice(at);
		expect(at).toBeGreaterThan(-1);
		expect(load).toContain('"configs/titan/content-defaults.txt"');
		expect(load).toContain("Titan_ServerHasFile(path)");
		expect(load).toContain("AddFileToDownloadsTable(path);");
	});

	test("the server-has check finds the mixed-case files in custom/titan-defaults, not only through the lowercasing Valve file system", () => {
		// Linux srcds lowercases relative paths, so FileExists(path, true) alone found 0 of 1323 (#53).
		const shared = read(
			"game/tf/addons/sourcemod/scripting/include/titan/common/contentfile.inc"
		);
		const at = shared.indexOf("stock bool Titan_ServerHasFile(");
		expect(at).toBeGreaterThan(-1);
		const has = shared.slice(at, shared.indexOf("\n}", at));
		expect(shared).toContain(
			'#define CONTENT_DEFAULTS_DIR "custom/titan-defaults/"'
		);
		expect(has).toContain("CONTENT_DEFAULTS_DIR");
		expect(has).toContain("FileExists(onDisk)");
		expect(has).toContain("FileExists(path, true)");
		expect(helper).toContain("d=$TF/custom/titan-defaults");
	});

	test("setup.sh installs the list and runs the fetch and install of setup-defaults.sh", () => {
		expect(setup).toContain('. "$G/server/setup-defaults.sh"');
		expect(setup).toContain("defaults_fetch; defaults_install");
		expect(setup).toContain(
			'"$G/tf/addons/sourcemod/configs/titan/content-defaults.txt" "$SM/configs/titan/"'
		);
	});

	test("players download straight from fastdl.titan.tf: zeus.titan.tf redirects each file, which doubles the wait (#1690)", () => {
		const address = "https://fastdl.titan.tf/tf/";
		const cvars = read(
			"game/tf/addons/sourcemod/scripting/titan-server/cvars.sp"
		);
		expect(setup).toContain(`sv_downloadurl "${address}"`);
		expect(cvars).toContain(`"titan_fastdl_url", "${address}"`);
	});

	test("setup-defaults.sh checks every file's sha256, installs into custom/titan-defaults and never stops setup", () => {
		expect(helper).toContain("configs/titan/content-defaults.txt");
		expect(helper).toContain("https://downloads.titan.tf/content/core");
		expect(helper).toContain("sha256sum -c");
		expect(helper).toContain("custom/titan-defaults");
		expect(helper).not.toMatch(EXIT);
	});

	test("emotes and trails show to every player, not only to players whose Custom Item Sounds are on", () => {
		const visibility = read(`${EFFECTS}/visibility.sp`);
		expect(visibility).toContain("Hook_VisibleToInstalled");
		expect(visibility).not.toContain(".mute");
	});
});

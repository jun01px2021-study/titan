// Mode packs from files on disk: definitions, sources and the pack plan.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { access, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { FF2_PACK } from "./ff2-pack";
import {
	buildModeFiles,
	type ModeBuildOptions,
	readManifestFile,
	readModeReferences,
	readStockPaths,
} from "./mode-build";
import { MODE_PACKS, type ModePack, selectModePacks } from "./mode-packs";
import { formatModeBuild } from "./mode-report";
import { makeMdl, makeSmx, makeVpk } from "./source-fixtures";

const MAP_CONFIGS = resolve(
	import.meta.dir,
	"../../../../../game/custom/hub/map-cfg"
);
const PLUGIN_SOURCES = resolve(
	import.meta.dir,
	"../../../../../game/server/plugins"
);
const EXCLUDE_RE = /^maps\/x_(?:one|b)\.bsp$|\.wav$/iu;
const MODE: ModePack = {
	configs: ["configs/boss/", "configs/gone.cfg"],
	description: "",
	excludePacks: ["core"],
	key: "mode-x",
	mapConfigs: ["x/x_.cfg"],
	mapPrefixes: ["x_"],
	name: "X",
	plugins: ["plugins/extra.smx"],
};
const paths = (files: readonly { path: string }[]) =>
	files.map(({ path }) => path);
const entry = (path: string) => ({
	path,
	sha256: "0".repeat(64),
	size: 1,
	url: `https://cdn.example.com/${path}`,
});

describe("MODE_PACKS", () => {
	test("has the nine modes, each with map configs that exist", async () => {
		expect(MODE_PACKS.map((mode) => mode.key)).toEqual([
			"mode-vsh",
			"mode-deathrun",
			"mode-surf",
			"mode-jump",
			"mode-prophunt",
			"mode-szf",
			"mode-sf2",
			"mode-zombie",
			"mode-dodgeball",
		]);
		for (const mode of MODE_PACKS) {
			expect(mode.excludePacks).toEqual(
				mode.key === "mode-vsh"
					? ["core", "mode-mvm", FF2_PACK.key]
					: ["core", "mode-mvm"]
			);
			expect(mode.mapPrefixes.length).toBeGreaterThan(0);
			for (const path of mode.mapConfigs) {
				// biome-ignore lint/performance/noAwaitInLoops: sequential by design
				await access(join(MAP_CONFIGS, path));
			}
			for (const path of mode.sources ?? []) {
				// biome-ignore lint/performance/noAwaitInLoops: sequential by design
				await access(join(PLUGIN_SOURCES, path));
			}
		}
		expect(selectModePacks("mode-sf2")[0]?.sources).toEqual(["slender/"]);
	});
	test("selects by key, or all", () => {
		expect(selectModePacks("all")).toEqual(MODE_PACKS);
		expect(selectModePacks("mode-szf").map(({ key }) => key)).toEqual([
			"mode-szf",
		]);
		expect(() => selectModePacks("mode-nope")).toThrow("mode-nope");
	});
});

describe("buildModeFiles", () => {
	let dir: string;
	let options: ModeBuildOptions;

	beforeAll(async () => {
		dir = await mkdtemp(join(tmpdir(), "mode-build-"));
		const files: Record<string, Buffer | string> = {
			"hl2/hl2_misc_dir.vpk": makeVpk([["wav", "sound/UI", "Duel"]]),
			"map-cfg/x/x_.cfg": "sm plugins load disabled/x/x\n",
			"root/custom/extra/sound/x/extra.wav": "e",
			"root/maps/X_one.bsp": "map",
			"root/maps/x_one.nav": "nav",
			"root/maps/y_two.bsp": "map",
			"root/models/Boss/a.mdl": makeMdl(),
			"root/models/Boss/a.vvd": "v",
			"root/sound/core.wav": "c",
			"root/sound/x/empty.wav": "",
			"sm/configs/boss/one/a.cfg":
				'"model" "models/boss/a.mdl" "s" "sound/none.wav"',
			"sm/plugins/disabled/x/x.smx": makeSmx(["ui/duel.wav", "core.wav"]),
			"sm/plugins/extra.smx": makeSmx(["x/extra.wav", "x/empty.wav"]),
			"src/x/include/x.inc": 'PrecacheSound("x/intro.mp3");\n',
			"src/x/notes.txt": '"sound/x/notes.wav"\n',
			"src/x/x.sp": '#define PAGE "models/x/page.mdl"\n// "sound/x/old.wav"\n',
		};
		await Promise.all(
			Object.entries(files).map(async ([path, data]) => {
				await mkdir(dirname(join(dir, path)), { recursive: true });
				await writeFile(join(dir, path), data);
			})
		);
		options = {
			baseUrl: "https://cdn.example.com/mode-x",
			mapConfigs: join(dir, "map-cfg"),
			published: new Map([["core", [entry("sound/core.wav")]]]),
			root: join(dir, "root"),
			sourcemod: join(dir, "sm"),
			stock: await readStockPaths([join(dir, "hl2")]),
		};
	});
	afterAll(() => rm(dir, { force: true, recursive: true }));

	test("takes references from map configs, plugins and config folders", async () => {
		const { missingSources, refs } = await readModeReferences(MODE, options);
		expect(Object.fromEntries(refs)).toEqual({
			"models/boss/a.mdl": "configs/boss/one/a.cfg",
			"sound/core.wav": "plugins/disabled/x/x.smx",
			"sound/none.wav": "configs/boss/one/a.cfg",
			"sound/ui/duel.wav": "plugins/disabled/x/x.smx",
			"sound/x/empty.wav": "plugins/extra.smx",
			"sound/x/extra.wav": "plugins/extra.smx",
		});
		expect(missingSources).toEqual(["configs/gone.cfg"]);
	});

	test("takes the mode's own assets from its plugin sources", async () => {
		const mode: ModePack = {
			...MODE,
			configs: [],
			mapConfigs: [],
			plugins: [],
			sources: ["x/", "gone/"],
		};
		const pluginSources = join(dir, "src");
		const read = await readModeReferences(mode, { ...options, pluginSources });
		expect(Object.fromEntries(read.refs)).toEqual({
			"models/x/page.mdl": "game/server/plugins/x/x.sp",
			"sound/x/intro.mp3": "game/server/plugins/x/include/x.inc",
		});
		expect(read.missingSources).toEqual(["game/server/plugins/gone/"]);
		const without = await readModeReferences(mode, options);
		expect(without.refs.size).toBe(0);
		expect(without.missingSources).toEqual([
			"game/server/plugins/x/",
			"game/server/plugins/gone/",
		]);
	});

	test("holds the mode's maps and assets and reports the rest", async () => {
		const build = await buildModeFiles(MODE, options);
		expect(paths(build.maps)).toEqual(["maps/X_one.bsp"]);
		expect(paths(build.assets)).toEqual([
			"models/Boss/a.mdl",
			"models/Boss/a.vvd",
			"sound/x/extra.wav",
		]);
		expect(build.assets[2]).toMatchObject({ size: 1 });
		expect(build.assets[2]?.url).toStartWith(
			"https://cdn.example.com/mode-x/sound/x/extra.wav?v="
		);
		expect(build.excluded).toEqual(["sound/core.wav"]);
		expect(build.stock).toBe(1);
		expect(formatModeBuild("mode-x", build, "1 KB")).toBe(
			[
				"mode-x: 3 assets (1 KB), 1 maps from the root, 0 published maps kept; left out 1 stock files and 1 in other packs",
				"  plugins or configs not found (1):",
				"    configs/gone.cfg",
				"  named but not in the content root (1):",
				"    sound/none.wav <- configs/boss/one/a.cfg",
				"  case differs from the file (1):",
				"    models/boss/a.mdl is models/Boss/a.mdl <- configs/boss/one/a.cfg",
				"  left out (empty file) (1):",
				"    sound/x/empty.wav",
			].join("\n")
		);
	});

	test("keeps the published maps the root lacks, and nothing else", async () => {
		const published = new Map([
			...options.published,
			[
				"mode-x",
				[
					entry("maps/x_one.bsp"),
					entry("maps/x_b.bsp"),
					entry("sound/old.wav"),
				],
			],
		] as const);
		const build = await buildModeFiles(MODE, { ...options, published });
		expect(paths(build.maps)).toEqual(["maps/X_one.bsp"]);
		expect(build.keptMaps).toEqual([entry("maps/x_b.bsp")]);
	});

	test("exclude leaves out maps and assets", async () => {
		const published = new Map([
			...options.published,
			["mode-x", [entry("maps/x_b.bsp"), entry("maps/x_c.bsp")]],
		] as const);
		const build = await buildModeFiles(MODE, {
			...options,
			exclude: EXCLUDE_RE,
			published,
		});
		expect(paths(build.maps)).toEqual([]);
		expect(paths(build.keptMaps)).toEqual(["maps/x_c.bsp"]);
		expect(paths(build.assets)).toEqual([
			"models/Boss/a.mdl",
			"models/Boss/a.vvd",
		]);
	});

	test("fails without maps or the file list of a pack it leaves out", async () => {
		await expect(
			buildModeFiles({ ...MODE, mapPrefixes: ["z_"] }, options)
		).rejects.toThrow("no maps");
		await expect(
			buildModeFiles(MODE, { ...options, published: new Map() })
		).rejects.toThrow("core");
	});

	test("reads manifests from the API and from --out", async () => {
		const path = join(dir, "packs.json");
		const core = { files: [entry("sound/core.wav")], key: "core" };
		await writeFile(path, JSON.stringify(core));
		expect([...(await readManifestFile(path)).keys()]).toEqual(["core"]);
		await writeFile(path, JSON.stringify([core, { ...core, key: "b" }]));
		expect([...(await readManifestFile(path)).keys()]).toEqual(["core", "b"]);
		await writeFile(path, "{}");
		await expect(readManifestFile(path)).rejects.toThrow("manifest");
	});

	test("refuses a stock folder without VPK listings", async () => {
		await expect(readStockPaths([join(dir, "root")])).rejects.toThrow("vpk");
	});
});

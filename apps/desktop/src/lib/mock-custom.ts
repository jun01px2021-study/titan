// Browser mock of the Installations page (src-tauri/src/custom/mod.rs and
// files.rs), split out of mock.ts. Scenario:
// - `files-error`: the files of a folder can't be read the first time.
import type { PackFile } from "./files-tree";
import { hasTf2 } from "./mock-game";
import { filesOf, isMod } from "./mock-mods";
import type { Commands, ContentType, CustomEntry, PackView } from "./types";

const KB = 1024;
const MB = 1024 * KB;
const CUSTOM_DIR =
	"/home/player/.local/share/Steam/steamapps/common/Team Fortress 2/tf/custom";

/** A folder the player made and forgot about. */
const TEMP_FILES: [path: string, size: number][] = [
	["readme.txt", 1240],
	["hud backup/info.vdf", 71],
	["hud backup/resource/clientscheme.res", 48_310],
	["hud backup/resource/ui/hudammoweapons.res", 6120],
	["hud backup/resource/ui/hudplayerhealth.res", 7415],
	["hud backup/resource/ui/mainmenuoverride.res", 22_904],
	["old configs/autoexec.cfg", 2210],
	["old configs/scout.cfg", 386],
	["old configs/spy.cfg", 412],
	["screenshots/mvm_mannworks0001.tga", 6_220_818],
	["screenshots/mvm_mannworks0002.tga", 6_220_818],
	["screenshots/pl_upward0000.tga", 6_220_818],
];

const HITSOUND_FILES: [path: string, size: number][] = [
	["sound/ui/hitsound.wav", 182_410],
	["sound/ui/killsound.wav", 227_020],
];

/** Example folders of each type, with the extension of the files in them. */
const DIRS: Record<ContentType, [dir: string, extension: string][]> = {
	config: [["cfg", "cfg"]],
	hitsound: [["sound/ui", "wav"]],
	hud: [
		["materials/vgui/replay/thumbnails", "vtf"],
		["resource", "res"],
		["resource/fonts", "ttf"],
		["resource/ui", "res"],
		["resource/ui/econ", "res"],
		["scripts", "res"],
	],
	map: [["maps", "bsp"]],
	other: [
		["materials/models/player/items", "vtf"],
		["models/player/items", "mdl"],
		["particles", "pcf"],
		["scripts/items", "txt"],
	],
	skin: [
		["materials/models/weapons/c_models/c_rocketlauncher", "vtf"],
		["models/weapons/c_models/c_rocketlauncher", "mdl"],
	],
	sound: [["sound/vo", "mp3"]],
	titan_pack: [["materials/vgui/titan", "vtf"]],
};

const named = (files: [path: string, size: number][]): PackFile[] =>
	files.map(([path, size]) => ({ path, size }));

function exampleFiles({ contentType, fileCount, size }: CustomEntry) {
	const dirs = DIRS[contentType];
	return Array.from({ length: fileCount }, (_, i): PackFile => {
		const [dir, extension] = dirs[i % dirs.length] ?? ["", "txt"];
		return {
			path: `${dir}/file_${String(i + 1).padStart(3, "0")}.${extension}`,
			size: Math.round(size / fileCount),
		};
	});
}

export function seedCustomEntries(): CustomEntry[] {
	const NOW = Math.floor(Date.now() / 1000);
	return [
		{
			chunks: [],
			conflicts: 3,
			contentType: "hud",
			enabled: true,
			fileCount: 412,
			kind: "folder",
			modified: NOW - 86_400 * 30,
			name: "toonhud",
			origin: { kind: "manual" },
			size: 18 * MB,
		},
		{
			chunks: ["hitsounds_000.vpk"],
			conflicts: 1,
			contentType: "hitsound",
			enabled: true,
			fileCount: 2,
			kind: "vpk",
			modified: NOW - 86_400 * 120,
			name: "hitsounds_dir.vpk",
			origin: { kind: "manual" },
			size: 0.4 * MB,
		},
		{
			chunks: [],
			conflicts: 3,
			contentType: "skin",
			enabled: true,
			fileCount: 96,
			kind: "folder",
			modified: NOW - 86_400 * 2,
			name: "australium-rocket",
			origin: { kind: "manual" },
			size: 42 * MB,
		},
		{
			chunks: [],
			conflicts: 1,
			contentType: "config",
			enabled: true,
			fileCount: 7,
			kind: "folder",
			modified: NOW - 3600,
			name: "mastercomfig",
			origin: { kind: "manual" },
			size: 0.2 * MB,
		},
		{
			chunks: [],
			conflicts: 0,
			contentType: "titan_pack",
			enabled: true,
			fileCount: 812,
			kind: "folder",
			modified: NOW - 86_400 * 9,
			name: "titan-core",
			origin: { kind: "titan_pack", name: "Titan Core" },
			size: 241 * MB,
		},
		{
			chunks: [],
			conflicts: 0,
			contentType: "other",
			enabled: true,
			fileCount: TEMP_FILES.length,
			kind: "folder",
			modified: NOW - 86_400 * 210,
			name: "temp",
			origin: { kind: "manual" },
			size: TEMP_FILES.reduce((sum, [, size]) => sum + size, 0),
		},
		{
			chunks: [],
			conflicts: 0,
			contentType: "other",
			enabled: true,
			fileCount: 1,
			kind: "file",
			modified: NOW - 86_400,
			name: "hitsounds_dir.vpk.sound.cache",
			origin: { kind: "game" },
			size: 2.3 * KB,
		},
		{
			chunks: [],
			conflicts: 0,
			contentType: "hud",
			enabled: false,
			fileCount: 380,
			kind: "folder",
			modified: NOW - 86_400 * 400,
			name: "rayshud",
			origin: { kind: "manual" },
			size: 12 * MB,
		},
	];
}

/** The HUDs and mods that the Downloads page has installed. */
const downloads = (packs: PackView[]): CustomEntry[] =>
	packs.flatMap(({ key, local, name, status }): CustomEntry[] =>
		local && isMod(key)
			? [
					{
						chunks: [],
						conflicts: 0,
						contentType: key === "particle-reduction" ? "other" : "hud",
						enabled: status !== "disabled",
						fileCount: local.fileCount,
						kind: "folder",
						modified: local.installedAt,
						name: `titan-${key}`,
						origin: { kind: "download", name },
						size: local.size,
					},
				]
			: []
	);

type CustomCommands = {
	[K in
		| "delete_custom_entry"
		| "list_custom_entries"
		| "list_custom_entry_files"]: (
		args: Commands[K]["args"]
	) => Commands[K]["result"];
};

export function createCustomMock(options: {
	custom: { get: () => CustomEntry[]; set: (next: CustomEntry[]) => void };
	fail: (code: string, message: string) => Error;
	packs: PackView[];
	scenarios: ReadonlySet<string>;
	tf2NotFound: string;
}): CustomCommands {
	const { custom, fail, packs, scenarios, tf2NotFound } = options;
	let unreadable = scenarios.has("files-error");
	const listed = () => {
		if (!hasTf2(scenarios)) {
			throw fail("TF2_NOT_FOUND", tf2NotFound);
		}
		return [...custom.get(), ...downloads(packs)];
	};

	return {
		delete_custom_entry: ({ name }) => {
			custom.set(custom.get().filter((e) => e.name !== name));
			return null;
		},
		list_custom_entries: () => {
			const entries = listed();
			return {
				conflictCount: 3,
				// Owners sorted the way TF2 searches tf/custom: the first one wins.
				conflicts: [
					{
						entries: ["australium-rocket", "toonhud"],
						path: "resource/ui/hudplayerhealth.res",
					},
					{
						entries: ["australium-rocket", "toonhud"],
						path: "scripts/hudlayout.res",
					},
					{
						entries: [
							"australium-rocket",
							"hitsounds_dir.vpk",
							"mastercomfig",
							"toonhud",
						],
						path: "scripts/mod_textures.txt",
					},
				],
				customDir: CUSTOM_DIR,
				disabledDir: `${CUSTOM_DIR}_disabled`,
				entries,
				totalSize: entries.reduce((sum, e) => sum + e.size, 0),
			};
		},
		list_custom_entry_files: ({ enabled, name }) => {
			const entry = listed().find(
				(e) => e.name === name && e.enabled === enabled
			);
			if (!entry) {
				throw fail("NOT_FOUND", "That isn't there any more.");
			}
			if (unreadable) {
				unreadable = false;
				throw fail(
					"IO",
					"The launcher isn't allowed to change that file. Close TF2 and try again."
				);
			}
			const pack = packs.find((p) => p.local && `titan-${p.key}` === name);
			if (pack?.remote) {
				const { fileCount, size: totalSize } = entry;
				return filesOf({
					...pack,
					remote: { ...pack.remote, fileCount, totalSize },
				});
			}
			if (name === "temp") {
				return named(TEMP_FILES);
			}
			return entry.kind === "vpk" ? named(HITSOUND_FILES) : exampleFiles(entry);
		},
	};
}

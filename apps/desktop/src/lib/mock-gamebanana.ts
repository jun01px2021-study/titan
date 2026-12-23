// Browser mock of GameBanana's TF2 mods (src-tauri/src/content/mods/
// gamebanana). The first one is the real record of mod 25900; the rest are
// made up, each with something to show:
// - 501: one of three looks to pick, and a clash with australium-rocket;
// - 502: a HUD with settings files that turns toonhud off;
// - 503: two files, one GameBanana hasn't cleared.
// Scenarios: `gamebanana-down`, it can't be reached until Retry;
// `gamebanana-update`, an older file of 25900 is installed.
import {
	type GamebananaCommands,
	type ModCard,
	type ModFile,
	type ModPage,
	type ModPart,
	type ModQuestion,
	type ModSource,
	modKey,
} from "./gamebanana";
import type {
	Commands,
	ContentType,
	CustomEntry,
	ProgressEvent,
} from "./types";

const KB = 1024;
const MB = 1024 * KB;
const DAY = 86_400;
const PER_PAGE = 24;
const OLD_FILE = 479_900;
const PAGES = "https://gamebanana.com/mods/";

const CATEGORIES = [
	{ id: 1644, name: "GUIs" },
	{ id: 298, name: "Skins" },
	{ id: 502, name: "Sounds" },
	{ id: 606, name: "Effects" },
];

const TYPES: Record<string, ContentType> = {
	Effects: "other",
	GUIs: "other",
	Skins: "skin",
	Sounds: "sound",
};

/** A drawing in the mod's own colour: the mock loads nothing from outside. */
function drawing(id: number, shape = 0): string {
	const hue = (id * 47 + shape * 30) % 360;
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="hsl(${hue} 45% 28%)"/><circle cx="${200 + (id % 5) * 60}" cy="${190 - shape * 20}" r="${90 + (id % 4) * 15}" fill="hsl(${hue} 55% 52%)"/><path d="M0 300 L640 ${200 + (id % 3) * 30} V360 H0Z" fill="hsl(${(hue + 40) % 360} 45% 38%)"/></svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const fileOf = (id: number, name: string, size: number): ModFile => ({
	added: 0,
	clean: true,
	downloads: 0,
	id: id * 1000,
	md5: "",
	name,
	size,
});

const SMILEY: ModPage = {
	added: 1_597_209_616,
	author: "therealdeal594",
	category: "GUIs",
	description:
		"original post from r/tf2\nif you want these images to make a poster , use as avatar , as wallpaper , ... then i've put them in the smiley_class_portraits_images folder",
	downloads: 753,
	files: [
		{
			added: 1_597_208_344,
			clean: true,
			downloads: 753,
			id: 479_947,
			md5: "",
			name: "smiley_class_portraits.zip",
			size: 54_965_743,
		},
	],
	id: 25_900,
	licence: "",
	licenceName: "CC BY-NC-ND 4.0",
	likes: 31,
	name: "smiley class portraits",
	pictures: [drawing(25_900), drawing(25_900, 1), drawing(25_900, 2)],
	updated: 1_597_209_616,
	url: `${PAGES}25900`,
	version: "",
	views: 36_447,
};

/** Name, category, author and size of the made-up ones. */
const MADE_UP: [name: string, category: string, author: string, mb: number][] =
	[
		["Team Colour Rockets", "Skins", "rocketfan", 14],
		["Quiet Menu HUD", "GUIs", "papercut", 9],
		["Crisp Hitsounds", "Sounds", "earworm", 2],
		["Clean Snow Particles", "Effects", "softfall", 3],
		["Wooden Shotgun", "Skins", "oakleaf", 11],
		["Low Smoke Explosions", "Effects", "softfall", 1],
		["Old Radio Lines", "Sounds", "earworm", 26],
		["Big Ammo Numbers", "GUIs", "papercut", 1],
		["Brass Minigun", "Skins", "oakleaf", 19],
		["Painted Toolboxes", "Skins", "rocketfan", 8],
		["Soft Footsteps", "Sounds", "earworm", 4],
		["Plain Scoreboard", "GUIs", "papercut", 1],
		["Copper Sniper Rifle", "Skins", "oakleaf", 16],
		["Thin Tracers", "Effects", "softfall", 1],
		["Winter Medigun", "Skins", "rocketfan", 13],
		["Short Round Music", "Sounds", "earworm", 31],
		["Flat Class Icons", "GUIs", "papercut", 2],
		["Matte Flamethrower", "Skins", "oakleaf", 15],
		["Clear Water Splash", "Effects", "softfall", 2],
		["Quiet Sentry Beeps", "Sounds", "earworm", 1],
		["Striped Knives", "Skins", "rocketfan", 6],
		["Dark Loadout Screen", "GUIs", "papercut", 5],
		["Walnut Grenade Launcher", "Skins", "oakleaf", 17],
		["Simple Bleed Effect", "Effects", "softfall", 1],
		["Gentle Bonk Sounds", "Sounds", "earworm", 2],
	];

const LICENCES = ["CC BY-NC-ND 4.0", "", "CC BY 4.0"];

function pagesAt(now: number): ModPage[] {
	const made = MADE_UP.map(([name, category, author, mb], i): ModPage => {
		const id = 501 + i;
		const downloads = 48_210 - i * 1730;
		const added = now - DAY * (400 - i * 9);
		const file = {
			...fileOf(
				id,
				`${name.toLowerCase().replaceAll(" ", "_")}.${i % 2 ? "7z" : "zip"}`,
				mb * MB
			),
			added,
			downloads,
		};
		const second = {
			...file,
			clean: false,
			downloads: 12,
			id: file.id + 1,
			name: "crisp_hitsounds_beta.rar",
		};
		return {
			added,
			author,
			category,
			description: `${name} for TF2.\nMade from scratch, with every file listed below.`,
			downloads,
			files: id === 503 ? [file, second] : [file],
			id,
			licence: "",
			licenceName: LICENCES[i % LICENCES.length] ?? "",
			likes: 900 - i * 31,
			name,
			pictures: [drawing(id), drawing(id, 1)],
			updated: added + DAY * (i % 6) * 20,
			url: PAGES + id,
			version: i % 3 ? "" : `1.${i}`,
			views: downloads * 9,
		};
	});
	return [...made.slice(0, 2), SMILEY, ...made.slice(2)];
}

const cardOf = (mod: ModPage): ModCard => ({
	added: mod.added,
	author: mod.author,
	category: mod.category,
	downloads: mod.downloads,
	id: mod.id,
	licence: mod.licenceName,
	likes: mod.likes,
	name: mod.name,
	picture: mod.pictures[0] ?? null,
	updated: mod.updated,
	views: mod.views,
});

function partsOf({ files: [file], id, name }: ModPage): ModPart[] {
	const part = (title: string, patch: Partial<ModPart> = {}): ModPart => ({
		configs: 0,
		conflicts: [],
		files: 12,
		id: title.toLowerCase(),
		name: title,
		overlaps: [],
		size: file?.size ?? MB,
		turnsOff: [],
		...patch,
	});
	if (id === 501) {
		const looks = ["Red", "Blue", "Gold"];
		const conflicts = [
			{ files: 4, label: "australium-rocket", name: "australium-rocket" },
		];
		return looks.map((look) =>
			part(look, {
				conflicts,
				overlaps: looks
					.filter((other) => other !== look)
					.map((other) => other.toLowerCase()),
				size: 4 * MB,
			})
		);
	}
	if (id === 502) {
		return [
			part(name, {
				configs: 2,
				files: 214,
				turnsOff: [{ files: 38, label: "toonhud", name: "toonhud" }],
			}),
		];
	}
	return [part(name)];
}

const sourceOf = (mod: ModPage, fileId: number): ModSource => ({
	author: mod.author,
	fileId,
	id: mod.id,
	licence: mod.licenceName,
	name: mod.name,
	picture: mod.pictures[0] ?? null,
	url: mod.url,
	version: mod.version,
});

function entryOf(mod: ModPage, fileId: number, now: number): CustomEntry {
	const [part] = partsOf(mod);
	return {
		chunks: [],
		conflicts: 0,
		contentType: mod.id === 502 ? "hud" : (TYPES[mod.category] ?? "other"),
		enabled: true,
		fileCount: part?.files ?? 1,
		kind: "folder",
		modified: now,
		name: modKey(mod.id),
		origin: { kind: "gamebanana", name: mod.name },
		size: part?.size ?? 0,
		source: sourceOf(mod, fileId),
	};
}

const ORDER = {
	liked: (a: ModCard, b: ModCard) => b.likes - a.likes,
	newest: (a: ModCard, b: ModCard) => b.added - a.added,
	popular: () => 0,
	updated: (a: ModCard, b: ModCard) => b.updated - a.updated,
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Mock = {
	[K in keyof GamebananaCommands]: (
		args: Commands[K]["args"]
	) => Commands[K]["result"] | Promise<Commands[K]["result"]>;
};

export function createGamebananaMock({
	cancelled,
	custom,
	emit,
	fail,
	now,
	running,
	scenarios,
	withJob,
}: {
	cancelled: Set<string>;
	custom: { get: () => CustomEntry[]; set: (next: CustomEntry[]) => void };
	emit: (event: "content://progress", payload: ProgressEvent) => void;
	fail: (code: string, message: string) => Error;
	now: number;
	/** TF2 is. */
	running: () => boolean | null;
	scenarios: ReadonlySet<string>;
	withJob: <T>(key: string, work: () => Promise<T>) => Promise<T>;
}): Mock {
	const mods = pagesAt(now);
	const staged = new Set<number>();
	let down = scenarios.has("gamebanana-down");
	if (scenarios.has("gamebanana-update")) {
		const old = entryOf(SMILEY, OLD_FILE, now - DAY * 40);
		custom.set([...custom.get(), old]);
	}

	const answer = () => {
		if (down) {
			throw fail("GAMEBANANA_DOWN", "GameBanana can't be reached right now.");
		}
	};
	const find = (id: number) => {
		const mod = mods.find((m) => m.id === id);
		if (!mod) {
			throw fail("NOT_FOUND", "That isn't there any more.");
		}
		return mod;
	};
	const say = (
		key: string,
		phase: ProgressEvent["phase"],
		patch: Partial<ProgressEvent> = {}
	) =>
		emit("content://progress", {
			bytesDone: 0,
			bytesPerSec: 0,
			bytesTotal: 0,
			filesDone: 0,
			filesTotal: 0,
			key,
			message: null,
			phase,
			...patch,
		});

	async function download(key: string, { id, size }: ModFile) {
		const steps = 12;
		for (let i = 1; i <= steps; i += 1) {
			if (cancelled.delete(key)) {
				say(key, "cancelled");
				throw fail("CANCELLED", "Cancelled.");
			}
			// biome-ignore lint/performance/noAwaitInLoops: sequential by design
			await sleep(100);
			say(key, "downloading", {
				bytesDone: Math.round((size * i) / steps),
				bytesPerSec: 9 * MB,
				bytesTotal: size,
				filesTotal: 1,
			});
		}
		staged.add(id);
	}

	/** Puts it into `tf/custom`; the names of what makes room. */
	function place(mod: ModPage, file: ModFile): string[] {
		const others = partsOf(mod).flatMap((part) =>
			part.turnsOff.map(({ name }) => name)
		);
		const all = custom.get();
		const off = all.filter((e) => e.enabled && others.includes(e.name));
		const next = all
			.filter((e) => e.name !== modKey(mod.id))
			.map((e) => (off.includes(e) ? { ...e, enabled: false } : e));
		custom.set([...next, entryOf(mod, file.id, now)]);
		return off.map((e) => e.name);
	}

	return {
		gamebanana_browse: ({ category, page, query, sort = "popular" }) => {
			// The Retry after the first answer gets through.
			const wasDown = down;
			down = false;
			if (wasDown) {
				throw fail("GAMEBANANA_DOWN", "GameBanana can't be reached right now.");
			}
			const text = query?.toLowerCase();
			const inCategory = CATEGORIES.find(({ id }) => id === category)?.name;
			const found = mods
				.filter((mod) => !text || mod.name.toLowerCase().includes(text))
				.filter((mod) => !inCategory || mod.category === inCategory)
				.map(cardOf)
				.sort(ORDER[sort]);
			return {
				mods: found.slice((page - 1) * PER_PAGE, page * PER_PAGE),
				more: found.length > page * PER_PAGE,
				page,
			};
		},
		gamebanana_categories: () => {
			answer();
			return CATEGORIES.map(({ id, name }) => ({
				count: mods.filter((mod) => mod.category === name).length,
				id,
				name,
			}));
		},
		gamebanana_discard: ({ id }) => {
			for (const file of find(id).files) {
				staged.delete(file.id);
			}
			return null;
		},
		gamebanana_install: ({ choice, fileId, id }) => {
			if (running()) {
				throw fail("GAME_RUNNING", "TF2 is running. Close it and try again.");
			}
			const mod = find(id);
			const file = mod.files.find((f) => f.id === fileId);
			if (!file?.clean) {
				throw fail(
					"MOD_NOT_CLEAN",
					"GameBanana's own check of this file is not finished or found something, so it is not installed."
				);
			}
			const key = modKey(id);
			return withJob(key, async () => {
				say(key, "planning");
				await sleep(150);
				if (!staged.has(fileId)) {
					await download(key, file);
				}
				say(key, "staging");
				await sleep(250);
				const parts = partsOf(mod);
				const known = custom.get().some((e) => e.name === key);
				const simple = parts.every(
					(p) => !(p.configs || p.conflicts.length || p.turnsOff.length)
				);
				if (!(choice || known || (simple && parts.length === 1))) {
					say(key, "cancelled");
					const question: ModQuestion = {
						configs: false,
						fileId,
						id,
						key,
						kind: "choose",
						parts,
						picked: parts.slice(0, 1).map((part) => part.id),
					};
					return question;
				}
				staged.delete(fileId);
				say(key, "installing");
				await sleep(200);
				const turnedOff = place(mod, file);
				say(key, "done");
				return {
					key,
					kind: "installed" as const,
					turnedOff,
					upToDate: false,
					version: mod.version,
				};
			});
		},
		gamebanana_mod: ({ id }) => find(id),
		gamebanana_updates: () =>
			custom
				.get()
				.flatMap(({ source }) => (source ? [source] : []))
				.filter(
					({ fileId, id }) => !find(id).files.some((f) => f.id === fileId)
				)
				.map(({ id }) => {
					const [file, ...more] = find(id).files;
					return { fileId: file && more.length === 0 ? file.id : null, id };
				}),
	};
}

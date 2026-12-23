// Browser mock of GameBanana's hit sounds and kill sounds (src-tauri/src/
// content/mods/gamebanana/sounds). The names are made up and every sound is a
// tone made here: the mock loads nothing from outside. With something to show:
// - "Bell Collection": four sounds to pick from, one more doesn't work;
// - "Vinyl Crackle": only MP3 files, so it can't be used;
// - hitsounds_dir.vpk (mock-custom.ts) brings both sounds as well.
// Scenarios: `sounds-down`, GameBanana can't be reached until Retry;
// `sounds-lose`, a folder that TF2 reads before Titan's brings both too.
import { hasTf2 } from "./mock-game";
import {
	KINDS,
	type PlacedSound,
	SOUND_KEY,
	type SoundCard,
	type SoundCommands,
	type SoundKind,
	type SoundOption,
} from "./sounds";
import type { Commands, CustomEntry, ProgressEvent } from "./types";

const KB = 1024;
const DAY = 86_400;
const PER_PAGE = 24;
const RATE = 8000;
const PAGES = "https://gamebanana.com/sounds/";
const LICENCES = ["CC BY-NC-ND 4.0", "", "CC BY 4.0"];
const PACK = "Bell Collection";
const NO_WAV = "Vinyl Crackle";
const FIRST_FOLDER = "!loud-sounds";
/** Entries of `tf/custom` that bring both sounds. */
const BRINGS_BOTH = ["hitsounds_dir.vpk", FIRST_FOLDER];

const NAMES: Record<SoundKind, string[]> = {
	hit: [
		"Arena Ding",
		PACK,
		NO_WAV,
		"Soft Click",
		"Water Drop",
		"Wood Block",
		"Glass Tap",
		"Short Beep",
		"Typewriter Key",
		"Bubble Pop",
		"Coin Flip",
		"Rubber Duck",
		"Metal Ping",
		"Finger Snap",
		"Tin Can",
		"Old Phone Key",
		"Marble Drop",
		"Light Switch",
		"Pebble",
		"Bottle Cap",
		"Whistle",
		"Paper Stamp",
		"Chalk Tick",
		"Door Knock",
		"Spoon on Cup",
		"Ping Pong",
	],
	kill: [
		"Cash Register",
		"Deep Bell",
		"Boxing Gong",
		"Level Up",
		"Bowling Strike",
		"Trumpet Hit",
	],
};
const AUTHORS = ["earworm", "papercut", "oakleaf", "softfall"];

/** A tone that fades out, as a `data:` address. */
function tone(pitch: number, seconds = 1.5): string {
	const samples = Math.round(RATE * seconds);
	const bytes = new Uint8Array(44 + samples);
	const view = new DataView(bytes.buffer);
	const text = (at: number, words: string) =>
		bytes.set(new TextEncoder().encode(words), at);
	text(0, "RIFF");
	view.setUint32(4, 36 + samples, true);
	text(8, "WAVEfmt ");
	view.setUint32(16, 16, true);
	// PCM, one channel, 8 bits.
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, RATE, true);
	view.setUint32(28, RATE, true);
	view.setUint16(32, 1, true);
	view.setUint16(34, 8, true);
	text(36, "data");
	view.setUint32(40, samples, true);
	for (let i = 0; i < samples; i += 1) {
		const fade = Math.exp((-4 * i) / samples);
		const wave = Math.sin((2 * Math.PI * pitch * i) / RATE);
		bytes[44 + i] = Math.round(128 + 90 * fade * wave);
	}
	let binary = "";
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return `data:audio/wav;base64,${btoa(binary)}`;
}

const pitchOf = (id: number) => 330 + (id % 12) * 55;

function cardsOf(kind: SoundKind, now: number): SoundCard[] {
	const base = kind === "hit" ? 9000 : 9500;
	return NAMES[kind].map((name, i) => ({
		added: now - DAY * (20 + ((i * 37) % 400)),
		author: AUTHORS[i % AUTHORS.length] ?? "",
		id: base + i,
		likes: 640 - ((i * 53) % 600),
		name,
		preview: tone(pitchOf(base + i)),
		url: `${PAGES}${base + i}`,
		views: 90_000 - i * 1200,
	}));
}

const OPTIONS: SoundOption[] = [
	{ folder: "high", id: "a1", name: "bell_high.wav", seconds: 1.5 },
	{ folder: "low", id: "a2", name: "bell_low.wav", seconds: 1.5 },
	{ folder: "", id: "a3", name: "hitsound.wav", seconds: 1.5 },
	{ folder: "low", id: "a4", name: "muffled.wav", seconds: 0.04 },
];

const ORDER = {
	liked: (a: SoundCard, b: SoundCard) => b.likes - a.likes,
	newest: (a: SoundCard, b: SoundCard) => b.added - a.added,
	popular: () => 0,
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Mock = {
	[K in keyof SoundCommands]: (
		args: Commands[K]["args"]
	) => Commands[K]["result"] | Promise<Commands[K]["result"]>;
};

export function createSoundsMock({
	cancelled,
	custom,
	emit,
	fail,
	now,
	running,
	scenarios,
	tf2NotFound,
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
	tf2NotFound: string;
	withJob: <T>(key: string, work: () => Promise<T>) => Promise<T>;
}): Mock {
	const all = KINDS.flatMap((kind) => cardsOf(kind, now));
	const inList = (kind: SoundKind) =>
		all.filter(({ name }) => NAMES[kind].includes(name));
	const placed: Partial<Record<SoundKind, PlacedSound>> = {};
	let down = scenarios.has("sounds-down");

	const folder = (name: string, title: string): CustomEntry => ({
		chunks: [],
		conflicts: 0,
		contentType: "hitsound",
		enabled: true,
		fileCount: 1,
		kind: "folder",
		modified: now,
		name,
		origin: title ? { kind: "gamebanana", name: title } : { kind: "manual" },
		size: 130 * KB,
		source: null,
	});
	if (scenarios.has("sounds-lose")) {
		custom.set([...custom.get(), folder(FIRST_FOLDER, "")]);
	}

	const needsTf2 = () => {
		if (!hasTf2(scenarios)) {
			throw fail("TF2_NOT_FOUND", tf2NotFound);
		}
	};
	const needsClosed = () => {
		needsTf2();
		if (running()) {
			throw fail("GAME_RUNNING", "TF2 is running. Close it and try again.");
		}
	};
	const find = (id: number) => {
		const sound = all.find((one) => one.id === id);
		if (!sound) {
			throw fail("NOT_FOUND", "That isn't there any more.");
		}
		return sound;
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

	async function download(key: string) {
		const steps = 10;
		const size = 420 * KB;
		for (let i = 1; i <= steps; i += 1) {
			if (cancelled.delete(key)) {
				say(key, "cancelled");
				throw fail("CANCELLED", "Cancelled.");
			}
			// biome-ignore lint/performance/noAwaitInLoops: sequential by design
			await sleep(150);
			say(key, "downloading", {
				bytesDone: Math.round((size * i) / steps),
				bytesPerSec: 2000 * KB,
				bytesTotal: size,
				filesTotal: 1,
			});
		}
	}

	return {
		gamebanana_sound_discard: () => null,
		gamebanana_sound_remove: ({ kind }) => {
			needsClosed();
			custom.set(custom.get().filter(({ name }) => name !== SOUND_KEY[kind]));
			delete placed[kind];
			return null;
		},
		gamebanana_sound_sample: async ({ kind, pick }) => {
			needsTf2();
			await sleep(100);
			const at = OPTIONS.findIndex(({ id }) => id === pick);
			return tone(at < 0 ? pitchOf(placed[kind]?.id ?? 0) : 300 + at * 150);
		},
		gamebanana_sound_use: ({ id, kind, pick }) => {
			needsClosed();
			const sound = find(id);
			const key = SOUND_KEY[kind];
			return withJob(key, async () => {
				say(key, "fetching");
				await sleep(120);
				if (!pick) {
					await download(key);
				}
				if (sound.name === NO_WAV) {
					const message =
						"This download holds only MP3 or OGG files. TF2 needs a WAV file for this sound.";
					say(key, "failed", { message });
					throw fail("MOD_UNUSABLE", message);
				}
				if (sound.name === PACK && !pick) {
					say(key, "cancelled");
					return { id, kind: "choose" as const, options: OPTIONS, unusable: 1 };
				}
				say(key, "installing");
				await sleep(120);
				const mine: PlacedSound = {
					author: sound.author,
					fileName: OPTIONS.find((one) => one.id === pick)?.name ?? "sound.wav",
					id,
					installedAt: now,
					licence: LICENCES[id % LICENCES.length] ?? "",
					name: sound.name,
					url: sound.url,
				};
				placed[kind] = mine;
				custom.set([
					...custom.get().filter(({ name }) => name !== key),
					folder(key, sound.name),
				]);
				say(key, "done");
				return { ...mine, kind: "installed" as const };
			});
		},
		gamebanana_sounds: ({ kind, page, query, sort }) => {
			// The Retry after the first answer gets through.
			if (down) {
				down = false;
				throw fail("GAMEBANANA_DOWN", "GameBanana can't be reached right now.");
			}
			const text = query?.toLowerCase() ?? "";
			const found = inList(kind)
				.filter(({ name }) => name.toLowerCase().includes(text))
				.sort(ORDER[sort]);
			return {
				more: found.length > page * PER_PAGE,
				page,
				sounds: found.slice((page - 1) * PER_PAGE, page * PER_PAGE),
			};
		},
		gamebanana_sounds_in_use: () => {
			needsTf2();
			return KINDS.map((kind) => {
				const key = SOUND_KEY[kind];
				const own = custom.get().find(({ name }) => name === key);
				const entries = custom
					.get()
					.filter((one) => one.enabled)
					.filter(({ name }) => name === key || BRINGS_BOTH.includes(name))
					.sort((a, b) =>
						a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1
					)
					.map(({ name, origin }) => ({
						label: origin.kind === "gamebanana" ? origin.name : name,
						mine: name === key,
						name,
					}));
				return {
					entries,
					kind,
					mine: own ? (placed[kind] ?? null) : null,
					off: own ? !own.enabled : false,
				};
			});
		},
	};
}

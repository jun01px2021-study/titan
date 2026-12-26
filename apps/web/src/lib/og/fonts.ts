/**
 * The site's own fonts for the share cards, as static TTF instances in
 * public/fonts/og (satori reads neither WOFF2 nor variable fonts): Hanken
 * Grotesk 500/700 for text (the same files as apps/discord-bot/assets/fonts),
 * Mona Sans ExtraBold Wide for titles (the profile card's file). Latin only,
 * like the site's subsets; glyphs.ts leaves out what they do not draw, so a
 * card never fetches a font at render time. Both families are under the SIL
 * Open Font License 1.1. Loaded once per process.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { fontCoverage } from "./glyphs";
import { FONT } from "./theme";

// public/ is copied whole into the web image (apps/web/Dockerfile).
const DIR = join(process.cwd(), "public/fonts/og");

const FILES = [
	{
		name: FONT.text,
		read: () => readFile(join(DIR, "HankenGrotesk-Medium.ttf")),
		weight: 500,
	},
	{
		name: FONT.text,
		read: () => readFile(join(DIR, "HankenGrotesk-Bold.ttf")),
		weight: 700,
	},
	{
		name: FONT.display,
		read: () => readFile(join(DIR, "MonaSans-ExtraBold-Wide.ttf")),
		weight: 800,
	},
] as const;

export interface CardFont {
	data: Buffer;
	name: string;
	style: "normal";
	weight: 400 | 500 | 700 | 800;
}

export interface CardFonts {
	/** Code points every card font draws: text outside it is left out. */
	covered: ReadonlySet<number>;
	fonts: CardFont[];
}

let loading: Promise<CardFonts> | null = null;

async function load(): Promise<CardFonts> {
	const fonts = await Promise.all(
		FILES.map(async ({ name, read, weight }) => ({
			data: await read(),
			name,
			style: "normal" as const,
			weight,
		}))
	);
	const [first, ...rest] = fonts.map((f) => fontCoverage(f.data));
	const covered = new Set(
		[...(first ?? [])].filter((cp) => rest.every((set) => set.has(cp)))
	);
	return { covered, fonts };
}

/** The card fonts; a failed read is retried on the next card. */
export function cardFonts(): Promise<CardFonts> {
	loading ??= load().catch((error: unknown) => {
		loading = null;
		throw error;
	});
	return loading;
}

/**
 * Stars, arrows and other signs that players put in their names, cut from the
 * full Noto Sans Symbols, Symbols 2 and Math (SIL Open Font License 1.1). A
 * sign is in one file only, and emoji are in none: next/og draws those.
 */
const SIGN_FILES = [
	{
		name: "Noto Sans Symbols",
		read: () => readFile(join(DIR, "NotoSansSymbols-ExtraBold.ttf")),
	},
	{
		name: "Noto Sans Symbols 2",
		read: () => readFile(join(DIR, "NotoSansSymbols2-Regular.ttf")),
	},
	{
		name: "Noto Sans Math",
		read: () => readFile(join(DIR, "NotoSansMath-Regular.ttf")),
	},
] as const;

export interface SignFonts {
	/** Code points at least one of the fonts draws. */
	covered: ReadonlySet<number>;
	fonts: CardFont[];
}

let loadingSigns: Promise<SignFonts> | null = null;

async function loadSigns(): Promise<SignFonts> {
	const fonts = await Promise.all(
		SIGN_FILES.map(async ({ name, read }) => ({
			data: await read(),
			name,
			style: "normal" as const,
			weight: 400 as const,
		}))
	);
	return {
		covered: new Set(fonts.flatMap((f) => [...fontCoverage(f.data)])),
		fonts,
	};
}

/** The fonts for the signs in a player's name; a failed read is retried. */
export function signFonts(): Promise<SignFonts> {
	loadingSigns ??= loadSigns().catch((error: unknown) => {
		loadingSigns = null;
		throw error;
	});
	return loadingSigns;
}

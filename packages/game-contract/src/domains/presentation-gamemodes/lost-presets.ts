// Lost trail presets (titantf/titan#374): the whole `!lt` setup of a player
// saved under a name, free for everyone. `plus.set {field: "lostPreset"}` saves
// the stored trails, loads or deletes a preset; the `plus` section lists them.
// titan-plus/lost_presets_pure.sp has the same limits and the same name rules
// (scripts/game/lost-presets.test.ts checks the limits).
import { z } from "zod";

/** Presets one player can keep. */
export const LOST_PRESETS_MAX = 8;

/** Longest preset name, in characters (an emoji is one). */
export const LOST_PRESET_NAME_MAX = 24;

const SPACE_RE = /\s/gu;
/** Control, zero-width, direction and unassigned characters. */
const INVISIBLE_RE = /\p{C}/gu;
const SPACES_RE = / {2,}/gu;
const UPPER_RE = /[A-Z]/gu;

/** A typed name as it is stored: one line, only visible characters, single spaces; "" when nothing is left. */
export function cleanLostPresetName(text: string): string {
	const clean = text
		.normalize("NFC")
		.replace(SPACE_RE, " ")
		.replace(INVISIBLE_RE, "")
		.replace(SPACES_RE, " ")
		.trim();
	return [...clean].slice(0, LOST_PRESET_NAME_MAX).join("").trim();
}

const nameKey = (name: string) =>
	name.replace(UPPER_RE, (letter) => letter.toLowerCase());

/** Two names are the same preset when only the case of A–Z differs (as SourcePawn's StrEqual compares). */
export const sameLostPreset = (a: string, b: string): boolean =>
	nameKey(a) === nameKey(b);

/** The name in an event: cleaned, and not empty after that. */
export const LostPresetName = z
	.string()
	.max(LOST_PRESET_NAME_MAX * 4)
	.transform(cleanLostPresetName)
	.pipe(z.string().min(1, "Empty preset name"));

/** What `plus.set {field: "lostPreset"}` does with the named preset. */
export const LOST_PRESET_ACTIONS = ["save", "load", "delete"] as const;

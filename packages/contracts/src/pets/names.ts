// The name a player gives their pet (#1608): at most 32 letters, and at most
// 63 bytes because the plugin keeps it in 64 with its end. "" takes the name
// off. Words are checked by the server (blocklist), not here.
import { byteLength, charLength } from "../name-tags";

export const PET_NAME_MAX = 32;
export const PET_NAME_MAX_BYTES = 63;

/** Control, half and invisible characters, and those that end a string or start a colour in game. */
const REFUSED_RE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Zl}\p{Zp}"\\{}]/u;
const SPACES_RE = /\s+/g;

export type PetNameCheck = { name: string; ok: true } | { ok: false };

/** The name as it is kept (trimmed, single spaces), or a refusal. */
export function checkPetName(raw: string): PetNameCheck {
	const name = raw.trim().replace(SPACES_RE, " ");
	const fits =
		charLength(name) <= PET_NAME_MAX && byteLength(name) <= PET_NAME_MAX_BYTES;
	return fits && !REFUSED_RE.test(name) ? { name, ok: true } : { ok: false };
}

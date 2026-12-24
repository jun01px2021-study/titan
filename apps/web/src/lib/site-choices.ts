/**
 * The website choices of `@hype/contracts/site-choice-settings` in this
 * browser (#668). Each keeps the place it always had (a cookie or
 * localStorage): that copy paints the first frame, and it is all a visitor
 * has. Signed in, the account's choice wins; a choice made before accounts
 * had the setting is sent up once
 * (components/site/site-choice-sync.tsx).
 *
 * Every page loads this file, so the shared list comes in as a type only.
 */
import type { SiteChoiceKey } from "@hype/contracts/site-choice-settings";

import {
	readSkipRollChoice,
	writeSkipRollChoice,
} from "@/components/inventory/chest-reel/skip-roll";
import {
	readMusicChoice,
	setMusicEnabled,
} from "@/components/seasonal/music/music-setting";
import { applyLook, readLook } from "@/hooks/use-look";
import { readSnowChoice, setSnowEnabled } from "@/hooks/use-seasonal-theme";
import { DEFAULT_LOOK } from "@/lib/accent";
import { readSfxChoice, writeSfxChoice } from "@/lib/sfx-mute";

/** A choice as a browser knows it: null when nobody made one. */
export type LocalChoice = boolean | null;

interface ChoiceStore {
	read: () => LocalChoice;
	/** Null forgets the choice: the default shows again. */
	write: (value: LocalChoice) => void;
}

/** A switch of the look cookie, which holds only what is not the default. */
const lookChoice = (key: "flairOthers" | "navDock" | "quiet"): ChoiceStore => ({
	read: () => {
		const value = readLook()[key];
		return value === DEFAULT_LOOK[key] ? null : value;
	},
	write: (value) => {
		const look = readLook();
		const next = value ?? DEFAULT_LOOK[key];
		if (look[key] !== next) {
			applyLook({ ...look, [key]: next });
		}
	},
});

export const SITE_CHOICES: Readonly<Record<SiteChoiceKey, ChoiceStore>> = {
	navDock: lookChoice("navDock"),
	othersFlair: lookChoice("flairOthers"),
	quietLook: lookChoice("quiet"),
	siteMusic: { read: readMusicChoice, write: setMusicEnabled },
	siteSnow: { read: readSnowChoice, write: setSnowEnabled },
	siteSounds: { read: readSfxChoice, write: writeSfxChoice },
	skipChestRoll: { read: readSkipRollChoice, write: writeSkipRollChoice },
};

const KEYS = Object.keys(SITE_CHOICES) as SiteChoiceKey[];

export const isSiteChoice = (key: string): key is SiteChoiceKey =>
	Object.hasOwn(SITE_CHOICES, key);

export type LocalChoices = Readonly<Record<SiteChoiceKey, LocalChoice>>;

/** Every choice this browser holds. */
export const readSiteChoices = (): LocalChoices =>
	Object.fromEntries(
		KEYS.map((key) => [key, SITE_CHOICES[key].read()])
	) as LocalChoices;

/** Writes the choices named; the others stay. */
export function writeSiteChoices(
	choices: Partial<Record<SiteChoiceKey, LocalChoice>>
): void {
	for (const key of KEYS) {
		const value = choices[key];
		if (value !== undefined) {
			SITE_CHOICES[key].write(value);
		}
	}
}

const ACCOUNT_KEY = "titan-choices-account";

/** The account these choices were last settled with; null: a visitor's own. */
export function readChoicesAccount(): string | null {
	try {
		return localStorage.getItem(ACCOUNT_KEY);
	} catch {
		return null;
	}
}

export function rememberChoicesAccount(accountId: string): void {
	try {
		localStorage.setItem(ACCOUNT_KEY, accountId);
	} catch {
		// Storage blocked: the choices are not kept either.
	}
}

/** The part of the account's answer that settles the choices. */
interface AccountChoices {
	saved: readonly string[];
	values: Readonly<Partial<Record<SiteChoiceKey, unknown>>>;
}

/**
 * What to write here and what to send up, now that the account's settings
 * are known.
 * - A choice on the account wins over the one here.
 * - One only this browser has is sent up, on the first pass of a page: a
 *   later one would send a change that is still being saved a second time.
 * - What another account left here goes: it is not this player's choice.
 */
export function settleChoices({
	account,
	first,
	local,
	mine,
}: {
	account: AccountChoices;
	/** The first pass since the page loaded or the player signed in. */
	first: boolean;
	local: LocalChoices;
	/** Whether the choices here are this player's, or a visitor's. */
	mine: boolean;
}): {
	send: Partial<Record<SiteChoiceKey, boolean>>;
	write: Partial<Record<SiteChoiceKey, LocalChoice>>;
} {
	const send: Partial<Record<SiteChoiceKey, boolean>> = {};
	const write: Partial<Record<SiteChoiceKey, LocalChoice>> = {};
	for (const key of KEYS) {
		const value = account.values[key];
		const here = local[key];
		if (typeof value !== "boolean") {
			// A server from before this setting: leave the choice alone.
			continue;
		}
		if (account.saved.includes(key)) {
			if (here !== value) {
				write[key] = value;
			}
		} else if (first && here !== null) {
			if (mine) {
				send[key] = here;
			} else {
				write[key] = null;
			}
		}
	}
	return { send, write };
}

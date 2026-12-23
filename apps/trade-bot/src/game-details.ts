// "Game details" of the bot's own Steam profile set to Public, once (#1332):
// without it only friends see the game the bot plays. It uses the web session
// the bot already has and changes no other privacy setting. The settings are
// read before and after; the page itself is never logged (it holds tokens).
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Logger } from "pino";

import type { BotConfig } from "./config";
import { withTimeout } from "./steam-call";

/** Steam's value for "Public" (SteamCommunity.PrivacyState). */
const PUBLIC = 3;
/** Steam's name for the "Game details" setting. */
const GAME_DETAILS = "PrivacyOwnedGames";
/** In DATA_DIR: the change was asked for, so it is never asked again. */
const DONE_FILE = "game-details-public";

/** Every privacy setting by Steam's name, plus who may comment. */
export type Privacy = Record<string, number>;

export interface PrivacyCommunity {
	httpRequestGet: (
		uri: string,
		cb: (err: Error | null, res: { statusCode: number }, body: string) => void
	) => void;
	profileSettings: (
		settings: { gameDetails: number },
		cb: (err: Error | null) => void
	) => void;
}

/** Steam puts the settings in this attribute as escaped JSON. */
const SETTINGS = /data-profile-edit="([^"]*)"/;
const ENTITY = /&(?:quot|amp|lt|gt|#0?39);/g;
const ENTITIES: Record<string, string> = {
	"&#039;": "'",
	"&#39;": "'",
	"&amp;": "&",
	"&gt;": ">",
	"&lt;": "<",
	"&quot;": '"',
};

/** The privacy settings on Steam's own edit page. Throws when they are not there. */
export function privacyOnPage(body: string): Privacy {
	const raw = SETTINGS.exec(body)?.[1];
	if (!raw) {
		throw new Error("no privacy settings on the page");
	}
	const { Privacy: found } = JSON.parse(
		raw.replace(ENTITY, (e) => ENTITIES[e] ?? e)
	) as {
		Privacy?: { eCommentPermission: number; PrivacySettings: Privacy };
	};
	if (!found?.PrivacySettings?.[GAME_DETAILS]) {
		throw new Error("no privacy settings on the page");
	}
	return { ...found.PrivacySettings, comments: found.eCommentPermission };
}

/** Names of the settings, other than Game details, that are not the same. */
export function otherChanges(before: Privacy, after: Privacy): string[] {
	return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
		(key) => key !== GAME_DETAILS && before[key] !== after[key]
	);
}

const messageOf = (error: unknown): string =>
	error instanceof Error ? error.message : "unknown error";

export class GameDetails {
	private readonly community: PrivacyCommunity;
	private readonly doneFile: string | null;
	private readonly log: Logger;
	private readonly page: string;
	private done: boolean;

	constructor(options: {
		community: PrivacyCommunity;
		config: BotConfig;
		log: Logger;
	}) {
		const { BOT_STEAM_ID, DATA_DIR, GAME_DETAILS_PUBLIC } = options.config;
		this.community = options.community;
		this.log = options.log;
		this.page = `https://steamcommunity.com/profiles/${BOT_STEAM_ID}/edit/settings`;
		this.doneFile = DATA_DIR === "none" ? null : join(DATA_DIR, DONE_FILE);
		this.done =
			!GAME_DETAILS_PUBLIC ||
			Boolean(this.doneFile && existsSync(this.doneFile));
	}

	private read(): Promise<Privacy> {
		return withTimeout<Privacy>("read privacy", (resolve, reject) =>
			this.community.httpRequestGet(this.page, (err, res, body) => {
				try {
					if (err || res.statusCode !== 200) {
						throw err ?? new Error(`HTTP error ${res.statusCode}`);
					}
					resolve(privacyOnPage(body));
				} catch (error) {
					reject(error);
				}
			})
		);
	}

	/** With a fresh web session. Never throws; at most one change, ever. */
	async apply(): Promise<void> {
		if (this.done) {
			return;
		}
		this.done = true;
		let before: Privacy;
		try {
			before = await this.read();
		} catch (error) {
			this.done = false; // nothing was asked for: the next web session tries again
			this.log.warn({ reason: messageOf(error) }, "privacy settings not read");
			return;
		}
		if (before[GAME_DETAILS] === PUBLIC) {
			this.log.info({ before }, "game details are public already");
			return;
		}
		try {
			// Written first: a crash or a refusal never leads to a second request.
			if (this.doneFile) {
				writeFileSync(this.doneFile, "", { mode: 0o600 });
			}
			await withTimeout<void>("set game details", (resolve, reject) =>
				this.community.profileSettings({ gameDetails: PUBLIC }, (err) =>
					err ? reject(err) : resolve()
				)
			);
			const after = await this.read();
			const changed = otherChanges(before, after);
			if (changed.length > 0 || after[GAME_DETAILS] !== PUBLIC) {
				this.log.error(
					{ after, before, changed },
					"privacy settings are not as expected"
				);
				return;
			}
			this.log.info({ after, before }, "game details set to public");
		} catch (error) {
			this.log.error(
				{ before, reason: messageOf(error) },
				"game details not confirmed as public"
			);
		}
	}
}

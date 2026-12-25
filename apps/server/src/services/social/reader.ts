// Who is reading a post or a profile, for the counts of post insights (#790)
// and profile insights (#924). A reader is only told apart from others for one
// UTC day; the address of a signed-out one is hashed and never stored.
import { createHash } from "node:crypto";
import { oldChromeName } from "@hype/contracts/old-chrome";

import { ENV } from "../../env.server";
import type { Viewer } from "./viewer";

/**
 * Crawlers, link previews, monitors and scripts. Views are counted by a
 * request the page makes after it loads, so most of these never get here;
 * this catches the ones that run pages (headless browsers, search renderers).
 */
const BOT_AGENT =
	/bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|curl\/|wget|python|okhttp|axios|go-http|java\/|httpclient|phantomjs|puppeteer|playwright|selenium/i;

export const isBotAgent = (agent: string | undefined | null): boolean =>
	!agent?.trim() || BOT_AGENT.test(agent);

/** Who is reading: a signed-in player, or a signed-out browser. */
export interface Reader {
	agent: string | null;
	/** ISO2 country Cloudflare saw the request from; the address isn't used. */
	country?: string | null;
	/** Client address, only hashed (never stored). */
	ip: string;
	viewer: Pick<Viewer, "id" | "role"> | null;
}

/**
 * Not a person: a bot, or a signed-out visit from an old desktop Chrome. Those
 * are crawlers that run the pages and don't say so (#2095); somebody who is
 * signed in counts in any browser.
 */
export const isBotReader = ({
	agent,
	viewer,
}: Pick<Reader, "agent" | "viewer">): boolean =>
	isBotAgent(agent) || (!viewer && oldChromeName(agent) !== null);

export const utcDay = (at: Date) => at.toISOString().slice(0, 10);

const dayHash = (use: string, day: string, who: string) =>
	createHash("sha256")
		.update(`${ENV.BETTER_AUTH_SECRET}|${use}|${day}|${who}`)
		.digest("base64url")
		.slice(0, 22);

/**
 * The reader's key for `day`: the user id, or for a signed-out reader a hash
 * of the address and browser that changes every day. null: a bot.
 */
export function readerKey(reader: Reader, day: string): string | null {
	if (isBotReader(reader)) {
		return null;
	}
	return reader.viewer
		? reader.viewer.id
		: `a:${dayHash("post-view", day, `${reader.ip}|${reader.agent}`)}`;
}

/**
 * The reader's key for profile insights: always a hash that changes every
 * day, so a row never says which player came by. null: a bot.
 */
export function readerCode(reader: Reader, day: string): string | null {
	const key = readerKey(reader, day);
	return key ? dayHash("profile-view", day, key) : null;
}

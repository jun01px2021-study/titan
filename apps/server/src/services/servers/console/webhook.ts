// The Discord webhook of a server's console (titantf/titan#1748). Lines are
// grouped: a few messages (./messages) every `GAP_MS`, far below what
// Discord allows for one webhook. Servers may share a channel: when Discord
// says the channel is full, this waits as long as it asks. There is no timer:
// a server's own batches (one at least every 15 seconds) start it. The address
// is encrypted in the database, and neither sent to a browser nor written to a
// log.
import {
	CONSOLE_KINDS,
	type ConsoleKind,
	consoleLineMatches,
} from "@hype/contracts/server-console";
import { GameServerModel, mongoose, ServerConsoleModel } from "@hype/db";

import { ENV } from "../../../env.server";
import { logEvent } from "../../../lib/request-log";
import { sendJsonWebhook } from "../../../lib/webhook";
import { AdminError } from "../../admin/errors";
import { openSecret, sealSecret } from "../../two-step/secrets";
import type { DiscordMessage } from "../discord";
import { cleanHostname } from "../format";
import { getLivePings, serverLabel } from "../live";
import { consoleTitle, packConsoleMessages } from "./messages";
import { readLinesAfter } from "./store";

type Id = mongoose.Types.ObjectId | string;

const TARGET = "servers.console";
const GAP_MS = 8000;
/** One sender at a time; if it dies, the next one starts after this. */
const CLAIM_MS = 60_000;
const MAX_WAIT_MS = 15 * 60_000;
/** A channel this far behind skips ahead to the newest lines. */
const SKIP_BEHIND = 1000;
const SKIP_KEEP = 200;
/** From this many failures in a row on, the console page says so. */
export const WEBHOOK_FAILING = 3;

const aad = (serverId: Id) => `console-webhook:${serverId}`;

async function titleFor(serverId: Id): Promise<string> {
	const [server, [ping]] = await Promise.all([
		GameServerModel.findById(serverId).select("legacyId").lean(),
		getLivePings(Date.now(), [new mongoose.Types.ObjectId(String(serverId))]),
	]);
	return consoleTitle({
		label: server ? serverLabel(server) : String(serverId).slice(-4),
		name: ping ? cleanHostname(ping.hostname) : "",
	});
}

/** Take the right to send for this server; null when it is not time yet. */
const claim = (serverId: Id, now: Date) =>
	ServerConsoleModel.findOneAndUpdate(
		{
			serverId,
			webhookNextAt: { $not: { $gt: now } },
			webhookSet: true,
		},
		{ $set: { webhookNextAt: new Date(now.getTime() + CLAIM_MS) } },
		{ returnDocument: "after" }
	)
		.select("+webhookSealed")
		.lean();

const backoff = (failures: number) =>
	Math.min(GAP_MS * 2 ** Math.min(failures, 10), MAX_WAIT_MS);

/** How far a round came, and what the next one has to know. */
interface Round {
	cursor: number;
	/** Every message was dealt with. */
	done: boolean;
	failures: number;
	waitMs: number;
}

/** Post the messages in order, up to the first one that has to wait. */
async function postMessages(
	url: string,
	messages: readonly { last: number; message: DiscordMessage }[],
	before: { cursor: number; failures: number }
): Promise<Round> {
	let { cursor, failures } = before;
	for (const { last, message } of messages) {
		// biome-ignore lint/performance/noAwaitInLoops: in order, one at a time
		const sent = await sendJsonWebhook(TARGET, url, message);
		const more = failures + 1;
		if (sent.status === 429) {
			// The address is fine, the channel gets too much.
			const asked = Math.max(sent.retryAfterMs ?? 0, backoff(1));
			const waitMs = Math.min(asked, MAX_WAIT_MS);
			return { cursor, done: false, failures: 0, waitMs };
		}
		if (sent.status === 401 || sent.status === 404) {
			// The webhook was deleted: say so at once, and ask rarely.
			const gone = Math.max(more, WEBHOOK_FAILING);
			return { cursor, done: false, failures: gone, waitMs: MAX_WAIT_MS };
		}
		if (!sent.ok && sent.status !== 400) {
			return { cursor, done: false, failures: more, waitMs: backoff(more) };
		}
		// A message Discord can not take (400) is passed over: sent again it
		// would hold up every line after it for good.
		cursor = last;
		failures = sent.ok ? 0 : more;
	}
	return { cursor, done: true, failures, waitMs: backoff(failures) };
}

/** Post what is new for this server's channel, if it is time. */
export async function flushConsoleWebhook(
	serverId: Id,
	now = new Date()
): Promise<void> {
	const state = await claim(serverId, now);
	if (!state?.webhookSealed) {
		return;
	}
	const { webhookSealed: sealed } = state;
	const behind = state.lineSeq - state.webhookCursor;
	const skipped = behind > SKIP_BEHIND ? behind - SKIP_KEEP : 0;
	const from = state.webhookCursor + skipped;
	const more = state.webhookFailures + 1;
	let round: Round = {
		cursor: from,
		done: false,
		failures: more,
		waitMs: backoff(more),
	};
	try {
		const url = openSecret(
			sealed,
			aad(serverId),
			ENV.BETTER_AUTH_SECRET
		).toString("utf8");
		const read = await readLinesAfter(serverId, from, now);
		const kinds = state.webhookKinds as ConsoleKind[];
		const wanted = read.lines.filter((line) =>
			consoleLineMatches(line, { kinds, q: "" })
		);
		const title = await titleFor(serverId);
		const { full, messages } = packConsoleMessages(
			skipped ? `${title} (older lines left out)` : title,
			wanted
		);
		round = await postMessages(url, messages, {
			cursor: from,
			failures: state.webhookFailures,
		});
		if (round.done && !full) {
			round.cursor = Math.max(round.cursor, read.cursor);
		}
	} catch (error) {
		logEvent("warn", { action: "console.webhook_failed" }, error);
	}
	// Only if the address is still the one that was used.
	await ServerConsoleModel.updateOne(
		{ serverId, webhookSealed: sealed },
		{
			$set: {
				// Nothing came through: the next round skips, and says so, again.
				webhookCursor:
					round.cursor === from ? state.webhookCursor : round.cursor,
				webhookFailures: round.failures,
				webhookNextAt: new Date(now.getTime() + round.waitMs),
			},
		}
	);
}

/** Why the first message to a new address did not arrive, for the page. */
function refusal(status: number | null): string {
	if (status === 429) {
		return "This Discord channel gets too many messages right now. Nothing was changed. Wait a minute, then save again.";
	}
	if (status === null || status >= 500) {
		return "Discord did not answer. Nothing was changed. Try again in a minute.";
	}
	if (status === 400) {
		return "Discord takes no plain message at this address. Use a webhook of a normal text channel, not of a forum.";
	}
	return "Discord did not accept this address. Copy the webhook URL again from the channel's settings.";
}

/**
 * Set the channel of a server; the answer is the server's number.
 * `address`: a new Discord address, null to take it away, undefined to keep the
 * one that is stored. A new address gets one message first, so a wrong one is
 * refused here and now.
 */
export async function saveConsoleWebhook(
	serverId: string,
	{ address, kinds }: { address?: string | null; kinds: ConsoleKind[] },
	now = new Date()
): Promise<string> {
	const server = await GameServerModel.findById(serverId)
		.select("legacyId")
		.lean();
	if (!server) {
		throw new AdminError(404, "NOT_FOUND", "Server not found");
	}
	const label = serverLabel(server);
	if (address === null) {
		await ServerConsoleModel.updateOne(
			{ serverId },
			{ $set: { webhookFailures: 0, webhookSealed: "", webhookSet: false } }
		);
		return label;
	}
	const webhookKinds = CONSOLE_KINDS.filter((kind) => kinds.includes(kind));
	if (address === undefined) {
		const res = await ServerConsoleModel.updateOne(
			{ serverId, webhookSet: true },
			{ $set: { webhookKinds } }
		);
		if (res.matchedCount === 0) {
			throw new AdminError(
				400,
				"WEBHOOK_MISSING",
				"Paste the Discord webhook address first."
			);
		}
		return label;
	}
	// `wait`: Discord answers when the message is in the channel, not before.
	const sent = await sendJsonWebhook(TARGET, `${address}?wait=true`, {
		allowed_mentions: { parse: [] },
		content: `${await titleFor(serverId)}\nThe console of this server is posted here from now on.`,
	} satisfies DiscordMessage);
	if (!sent.ok) {
		throw new AdminError(400, "WEBHOOK_REFUSED", refusal(sent.status));
	}
	const state = await ServerConsoleModel.findOne({ serverId })
		.select("lineSeq")
		.lean();
	await ServerConsoleModel.updateOne(
		{ serverId },
		{
			$set: {
				webhookCursor: state?.lineSeq ?? 0,
				webhookFailures: 0,
				webhookKinds,
				webhookNextAt: now,
				webhookSealed: sealSecret(
					Buffer.from(address, "utf8"),
					aad(serverId),
					ENV.BETTER_AUTH_SECRET
				),
				webhookSet: true,
			},
		},
		{ upsert: true }
	);
	return label;
}

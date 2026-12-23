// The Discord webhook of a server's console (titantf/titan#1748). Lines are
// grouped: a few messages (./messages) every `GAP_MS`, far below what
// Discord allows. There is no timer: a server's own batches (one at least
// every 15 seconds) start it. The address is encrypted in the database, and
// neither sent to a browser nor written to a log.
import {
	CONSOLE_KINDS,
	type ConsoleKind,
	consoleLineMatches,
} from "@hype/contracts/server-console";
import { GameServerModel, mongoose, ServerConsoleModel } from "@hype/db";

import { ENV } from "../../../env.server";
import { logEvent } from "../../../lib/request-log";
import { AdminError } from "../../admin/errors";
import { openSecret, sealSecret } from "../../two-step/secrets";
import { postWebhook } from "../discord";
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
	let cursor = state.webhookCursor + skipped;
	let ok = true;
	try {
		const url = openSecret(
			sealed,
			aad(serverId),
			ENV.BETTER_AUTH_SECRET
		).toString("utf8");
		const read = await readLinesAfter(serverId, cursor, now);
		const kinds = state.webhookKinds as ConsoleKind[];
		const wanted = read.lines.filter((line) =>
			consoleLineMatches(line, { kinds, q: "" })
		);
		const title = await titleFor(serverId);
		const { full, messages } = packConsoleMessages(
			skipped ? `${title} (older lines left out)` : title,
			wanted
		);
		for (const { last, message } of messages) {
			// biome-ignore lint/performance/noAwaitInLoops: in order, one at a time
			ok = await postWebhook(url, message, fetch, TARGET);
			if (!ok) {
				break;
			}
			cursor = last;
		}
		if (ok && !full) {
			cursor = Math.max(cursor, read.cursor);
		}
	} catch (error) {
		ok = false;
		logEvent("warn", { action: "console.webhook_failed" }, error);
	}
	const failures = ok ? 0 : state.webhookFailures + 1;
	const wait = Math.min(GAP_MS * 2 ** Math.min(failures, 10), MAX_WAIT_MS);
	// Only if the address is still the one that was used.
	await ServerConsoleModel.updateOne(
		{ serverId, webhookSealed: sealed },
		{
			$set: {
				webhookCursor: cursor,
				webhookFailures: failures,
				webhookNextAt: new Date(now.getTime() + wait),
			},
		}
	);
}

/**
 * Set the channel of a server. `address`: a new Discord address, null to take
 * it away, undefined to keep the one that is stored. A new address gets one
 * message first, so a wrong one is refused here and now.
 */
export async function saveConsoleWebhook(
	serverId: string,
	{ address, kinds }: { address?: string | null; kinds: ConsoleKind[] },
	now = new Date()
): Promise<void> {
	if (address === null) {
		await ServerConsoleModel.updateOne(
			{ serverId },
			{ $set: { webhookFailures: 0, webhookSealed: "", webhookSet: false } }
		);
		return;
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
		return;
	}
	const works = await postWebhook(
		address,
		{
			allowed_mentions: { parse: [] },
			content: `${await titleFor(serverId)}\nThe console of this server is posted here from now on.`,
		},
		fetch,
		TARGET
	);
	if (!works) {
		throw new AdminError(
			400,
			"WEBHOOK_REFUSED",
			"Discord did not accept this address. Copy the webhook URL again from the channel's settings."
		);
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
}

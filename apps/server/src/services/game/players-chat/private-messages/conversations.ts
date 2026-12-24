// `!dm` and `!r` (#1967): a player's private messages on a game server. Every
// read, rule and write is the website's own (services/social/messages); here
// they only become plain lines. The route has already checked that the player
// is on the calling server.
import { isDomainError } from "@hype/contracts/errors";
import { mongoose, ProfileModel } from "@hype/db";
import type {
	GameConversationQuery,
	GameConversationResponse,
	GameMessageReadResult,
	GameMessageSendBody,
	GameMessageSendResult,
	GameMessagesQuery,
	GameMessagesResponse,
} from "@hype/game-contract";

import { logEvent } from "../../../../lib/request-log";
import { inGameName } from "../../../chat/mention-people";
import { isNetworkGagged } from "../../../chat/network-gags";
import { getActiveBan } from "../../../core/bans";
import { SocialError } from "../../../social/errors";
import { stopError } from "../../../social/messages/access";
import {
	countMessage,
	limitNewConversations,
} from "../../../social/messages/limits";
import {
	listConversations,
	markConversationRead,
	readConversation,
} from "../../../social/messages/read";
import {
	partnerBySteamId,
	sendPrivateMessage,
} from "../../../social/messages/send";
import { unreadMessages } from "../../../social/messages/unread";
import { cutBytes, messageLine } from "./text";

type ObjectId = mongoose.Types.ObjectId;

/** Bytes of the latest message in the list. */
const PREVIEW_BYTES = 120;

const seconds = (iso: string): number => Math.floor(Date.parse(iso) / 1000);

interface Account {
	inGame: boolean;
	userId: ObjectId;
}

async function accountOf(steamId: string): Promise<Account | null> {
	const profile = await ProfileModel.findOne(
		{ steamId },
		{ "settings.privateMessagesInGame": 1, userId: 1 }
	).lean<{
		settings?: { privateMessagesInGame?: boolean | null };
		userId?: ObjectId | null;
	}>();
	return profile?.userId
		? {
				inGame: profile.settings?.privateMessagesInGame !== false,
				userId: new mongoose.Types.ObjectId(String(profile.userId)),
			}
		: null;
}

/** The account that writes and reads; players on a server have one. */
export async function writerOf(steamId: string): Promise<ObjectId> {
	const account = await accountOf(steamId);
	if (!account) {
		throw new SocialError(
			404,
			"PLAYER_NOT_FOUND",
			"Sign in on titan.tf once to use private messages."
		);
	}
	return account.userId;
}

/** One page of the player's conversations, the latest message first. */
export async function listGameMessages(
	steamId: string,
	query: GameMessagesQuery
): Promise<GameMessagesResponse> {
	const account = await accountOf(steamId);
	if (!account) {
		return { inGame: true, items: [], nextCursor: null, unread: 0 };
	}
	const [page, unread] = await Promise.all([
		listConversations(account.userId, query),
		unreadMessages(account.userId),
	]);
	return {
		inGame: account.inGame,
		items: page.items.map((row) => ({
			at: seconds(row.last.at),
			mine: row.last.mine,
			name: inGameName(row.player.name),
			steamId: row.player.steamId,
			text: cutBytes(messageLine(row.last.text), PREVIEW_BYTES),
			unread: row.unread,
		})),
		nextCursor: page.nextCursor,
		unread,
	};
}

/** One page of a conversation, newest first. Reading it marks nothing. */
export async function readGameConversation(
	steamId: string,
	partnerId: string,
	query: GameConversationQuery
): Promise<GameConversationResponse> {
	const page = await readConversation(
		await writerOf(steamId),
		partnerId,
		query
	);
	return {
		items: page.items.map((row) => ({
			at: seconds(row.at),
			mine: row.mine,
			seq: row.seq,
			text: messageLine(row.text),
		})),
		name: inGameName(page.player.name),
		nextBefore: page.nextBefore,
		steamId: page.player.steamId,
		stop: page.stop ? stopError(page.stop).message : "",
		unread: page.unread,
	};
}

/** The player had the conversation open up to `seq` in `!dm`. */
export const readGameMessages = async (
	steamId: string,
	partnerId: string,
	seq: number
): Promise<GameMessageReadResult> =>
	await markConversationRead(await writerOf(steamId), partnerId, seq);

/** What stops a player from writing in game before the website's own rules. */
async function assertMayWrite(steamId: string): Promise<void> {
	const [ban, muted] = await Promise.all([
		getActiveBan(steamId),
		isNetworkGagged(steamId),
	]);
	if (ban) {
		throw new SocialError(403, "FORBIDDEN", "You are banned.");
	}
	if (muted) {
		throw new SocialError(
			403,
			"MUTED",
			"You are muted in chat, so you cannot write private messages in game."
		);
	}
}

/** Answering a message counts as reading it, up to what the game showed. */
async function markSeen(
	userId: ObjectId,
	partnerId: string,
	seen: number
): Promise<void> {
	if (seen === 0) {
		return;
	}
	try {
		await markConversationRead(userId, partnerId, seen);
	} catch (error) {
		// The message is stored: it stays "sent", and unread for a moment more.
		logEvent("warn", { action: "game.private_message_read_failed" }, error);
	}
}

/** Refusals the writer can read; everything else is worth a retry. */
const REFUSALS = new Set([400, 403, 404, 429]);

/**
 * Sends one typed line. A refusal is an answer, not an error, so the plugin
 * shows its words and does not try again. The route runs it once per line id.
 */
export async function sendGameMessage(
	steamId: string,
	partnerId: string,
	{ seen, text }: GameMessageSendBody
): Promise<GameMessageSendResult> {
	let name = "";
	try {
		const line = messageLine(text);
		if (!line) {
			throw new SocialError(400, "EMPTY", "Your message is empty.");
		}
		await assertMayWrite(steamId);
		const userId = await writerOf(steamId);
		const partner = await partnerBySteamId(userId, partnerId);
		const profile = await ProfileModel.findOne(
			{ userId: partner.userId },
			{ name: 1 }
		).lean<{ name?: string | null }>();
		name = inGameName(profile?.name ?? "") || partner.steamId;
		await countMessage(userId);
		await limitNewConversations(userId, partner.userId);
		await sendPrivateMessage(userId, partner.userId, line);
		await markSeen(userId, partnerId, seen);
		return { message: "", name, status: "sent" };
	} catch (error) {
		if (isDomainError(error) && REFUSALS.has(error.status)) {
			return { message: error.message, name, status: "refused" };
		}
		throw error;
	}
}

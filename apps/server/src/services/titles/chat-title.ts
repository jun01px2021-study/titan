// The title in front of a name in game chat, for a player who picks the chat
// prefix "Title" (#814): the title they wear, else the newest one they were
// awarded and still have. Nothing without a title: then the prefix is not
// offered, and a saved one shows the level tier.
//
// A staff role never shows here: the star before the name says it, and staff
// who went undercover must not be given away. The Sponsor title is marked by
// the server they sponsor alone (./game-tag.ts).
import { levelSuffix } from "@hype/contracts/item-styles";
import { TITLE_ITEM_TYPE } from "@hype/contracts/player-titles";
import { titleKeyFamily } from "@hype/contracts/title-keys";
import {
	InventoryItemModel,
	type mongoose,
	StoreItemModel,
	TitleGrantModel,
} from "@hype/db";

import { cutBytes } from "../game/players-chat/private-messages/text";
import { stripGameMarkup } from "../game/players-chat/util";
import { NOT_WRAPPED } from "../inventory/wrapped";
import { equippedTitleOf, toEquippedTitle } from "./equipped";

type ObjectId = mongoose.Types.ObjectId;

/**
 * Room of a title in a chat line, in bytes: the line also holds the name, its
 * tags and the message, and the plugin keeps 63 bytes of a prefix.
 */
export const CHAT_TITLE_BYTES = 40;
const CUT = "..";

/** The title in one colour, "RRGGBB" as the game draws it. */
export interface ChatTitle {
	color: string;
	text: string;
}

/** Whether a title may stand in chat (see the top of this file). */
const showsInChat = (key: string | null | undefined): boolean => {
	const family = key ? titleKeyFamily(key) : null;
	return family !== "role" && family !== "sponsor";
};

/** The words of a title, cut to fit a chat line; its level always stays (pure). */
export function chatTitleText(name: string, level?: number | null): string {
	const text = stripGameMarkup(name);
	const end = levelSuffix(level);
	const room = CHAT_TITLE_BYTES - end.length;
	const shown =
		Buffer.byteLength(text) > room
			? `${cutBytes(text, room - CUT.length)}${CUT}`
			: text;
	return shown ? `${shown}${end}` : "";
}

/** The newest title they were awarded and still have in their inventory. */
async function newestAwarded(userId: ObjectId): Promise<ChatTitle | null> {
	const grants = await TitleGrantModel.find(
		{ removedAt: { $type: "null" }, userId },
		{ _id: 0, key: 1 }
	)
		.sort({ grantedAt: -1, _id: -1 })
		.lean<{ key: string }[]>();
	const keys = grants.map(({ key }) => key).filter(showsInChat);
	if (keys.length === 0) {
		return null;
	}
	const items = await StoreItemModel.find(
		{ titleKey: { $in: keys, $type: "string" }, type: TITLE_ITEM_TYPE },
		{ function: 1, name: 1, quality: 1, titleKey: 1 }
	).lean<
		{
			_id: ObjectId;
			function?: string | null;
			name?: string | null;
			quality?: string | null;
			titleKey?: string | null;
		}[]
	>();
	const copies = await InventoryItemModel.find(
		{
			itemId: { $in: items.map((item) => item._id) },
			quantity: { $ne: 0 },
			userId,
			...NOT_WRAPPED,
		},
		{ itemId: 1 }
	).lean<{ _id: ObjectId; itemId: ObjectId }[]>();
	const copyOf = new Map(
		copies.map((copy) => [String(copy.itemId), String(copy._id)])
	);
	for (const key of keys) {
		const item = items.find((row) => row.titleKey === key);
		const copy = item && copyOf.get(String(item._id));
		if (item && copy) {
			const { gameColor, name } = toEquippedTitle(item, copy);
			return { color: gameColor, text: chatTitleText(name) };
		}
	}
	return null;
}

/** The title `userId` shows in chat, or null without one. */
export async function chatTitleOf(userId: ObjectId): Promise<ChatTitle | null> {
	const worn = await equippedTitleOf(userId);
	if (worn && showsInChat(worn.key)) {
		return {
			color: worn.gameColor,
			text: chatTitleText(worn.name, worn.level),
		};
	}
	return await newestAwarded(userId);
}

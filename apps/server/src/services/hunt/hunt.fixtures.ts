// What the test files of this folder share: players, an Iconic prize, a hunt
// that runs, and cards in the hands of a player.
import {
	GameServerModel,
	HuntCardModel,
	HuntModel,
	InventoryItemModel,
	mongoose,
	ProfileModel,
	ServerLiveModel,
	StoreItemModel,
} from "@hype/db";

import { grantItems } from "../inventory/items";
import { createHunt, startHunt } from "./admin";
import type { HuntCardDoc, HuntDoc, Id } from "./hunts";

export const STAFF = { id: new mongoose.Types.ObjectId(), name: "Staff" };
export const MAP = "pl_upward";

export const HUNT_TEST_MODELS = [
	"Hunt",
	"HuntCard",
	"InventoryItem",
	"ItemHistory",
	"LedgerEntry",
	"Notification",
	"Profile",
	"ServerLive",
	"ServerLog",
	"StoreItem",
	"TitleGrant",
] as const;

export interface Player {
	steamId: string;
	userId: Id;
}

export async function makePlayer(steamId: string): Promise<Player> {
	const userId = new mongoose.Types.ObjectId();
	await ProfileModel.create({
		name: `Name ${steamId.slice(-2)}`,
		steamId,
		userId,
	});
	return { steamId, userId };
}

export async function makePrize(
	name = "Golden Trail",
	quality = "Iconic"
): Promise<Id> {
	const item = await StoreItemModel.create({
		description: "One of a kind.",
		image: "art/classes/scout-red.webp",
		name,
		price: 0,
		quality,
		type: "Trail",
	});
	return item._id;
}

/** A server with players on `map`, as the live list has it. */
export async function setLive(
	serverId: string,
	more: { bots?: number; map?: string; players?: number } = {}
): Promise<void> {
	await ServerLiveModel.updateOne(
		{ serverId: new mongoose.Types.ObjectId(serverId) },
		{
			$set: {
				bots: 0,
				lastSeenAt: new Date(),
				locked: false,
				map: MAP,
				online: true,
				players: 2,
				...more,
			},
		},
		{ upsert: true }
	);
}

let address = 0;

/** A server of ours without the game API around it. */
export async function makeServer(
	more: { tags?: string[]; trust?: "community" | "official" } = {}
): Promise<string> {
	address += 1;
	const server = await GameServerModel.create({
		address: `10.9.0.${address}:27015`,
		alias: `Hunt ${address}`,
		tags: more.tags ?? [],
		trust: more.trust ?? "official",
	});
	return String(server._id);
}

/** Hunt 1 (or the next number), started with a fresh prize. */
export async function runHunt(): Promise<{ number: number; prize: Id }> {
	const count = await HuntModel.countDocuments();
	const prize = await makePrize(`Golden Trail ${count + 1}`);
	const { hunts } = await createHunt(STAFF, {
		gapMinutes: 120,
		name: "First hunt",
		prizeItemId: String(prize),
		theme: "cards",
	});
	const number = hunts[0]?.number ?? 0;
	await startHunt(STAFF, number);
	return { number, prize };
}

export async function huntRow(number = 1): Promise<HuntDoc> {
	const hunt = await HuntModel.findOne({ number }).lean<HuntDoc>();
	if (!hunt) {
		throw new Error(`no hunt ${number}`);
	}
	return hunt;
}

export async function cardRow(card: number, number = 1): Promise<HuntCardDoc> {
	const hunt = await huntRow(number);
	const row = await HuntCardModel.findOne({
		card,
		huntId: hunt._id,
	}).lean<HuntCardDoc>();
	if (!row) {
		throw new Error(`no card ${card}`);
	}
	return row;
}

/** `player` finds card `card`, without a game server. */
export async function findCard(player: Player, card: number): Promise<number> {
	const row = await cardRow(card);
	const [copyId] = await grantItems(player, row.itemId, 1, undefined, {
		cause: { activity: "hunt", origin: "drop" },
	});
	const copy = await InventoryItemModel.findById(copyId).lean();
	const serial = copy?.serial;
	if (typeof serial !== "number") {
		throw new Error("a copy without a serial");
	}
	await HuntCardModel.updateOne(
		{ _id: row._id },
		{
			$set: {
				foundAt: new Date(),
				foundBy: player.userId,
				foundName: "Finder",
				foundSteamId: player.steamId,
				placement: null,
				serial,
			},
		}
	);
	return serial;
}

/** The copy goes to another player, as a trade does it: same row, same serial. */
export async function handOver(serial: number, to: Player): Promise<void> {
	await InventoryItemModel.updateOne(
		{ serial },
		{ $set: { steamId: to.steamId, userId: to.userId } }
	);
}

// Creator codes, player side (#538): which creator my purchases count for, and
// what my own code earned. Staff side: ./creator-codes-admin.
import type { MyCreatorCode } from "@hype/contracts/creator-codes";
import {
	CreatorCodeModel,
	CreatorCodeSaleModel,
	CreatorCodeSupportModel,
	ProfileModel,
} from "@hype/db";

import { CommerceError, isDuplicateKey } from "./errors";
import type { ObjectId } from "./types";

export interface CreatorCodeRow {
	_id: ObjectId;
	code: string;
	createdAt?: Date;
	disabledAt?: Date | null;
	monthMaxCents: number;
	percent: number;
	userId: ObjectId;
}

export interface CodeStats {
	earnedCents: number;
	monthCents: number;
	sales: number;
	waitingCents: number;
}

export const NO_SALES: CodeStats = {
	earnedCents: 0,
	monthCents: 0,
	sales: 0,
	waitingCents: 0,
};

/** Creator codes count their limit per calendar month (UTC). */
export const monthStart = (now: Date): Date =>
	new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

/** Letter case does not matter in a code. */
export const codeKeyOf = (code: string): string => code.trim().toLowerCase();

/** What each code sold and paid, by code id. */
export async function codeStats(
	ids: ObjectId[],
	now = new Date()
): Promise<Map<string, CodeStats>> {
	const rows = await CreatorCodeSaleModel.aggregate<
		CodeStats & { _id: ObjectId }
	>([
		{ $match: { codeId: { $in: ids } } },
		{
			$group: {
				_id: "$codeId",
				earnedCents: { $sum: "$paidCents" },
				monthCents: {
					$sum: {
						$cond: [{ $gte: ["$paidAt", monthStart(now)] }, "$paidCents", 0],
					},
				},
				sales: { $sum: 1 },
				waitingCents: {
					$sum: {
						$cond: [{ $eq: ["$status", "waiting"] }, "$creditCents", 0],
					},
				},
			},
		},
	]);
	return new Map(rows.map(({ _id, ...stats }) => [String(_id), stats]));
}

async function supportedBy(
	userId: ObjectId | string
): Promise<MyCreatorCode["supported"]> {
	const support = await CreatorCodeSupportModel.findOne(
		{ userId },
		{ codeId: 1 }
	).lean<{ codeId: ObjectId }>();
	const code = support
		? await CreatorCodeModel.findById(support.codeId).lean<CreatorCodeRow>()
		: null;
	if (!code) {
		return null;
	}
	const creator = await ProfileModel.findOne(
		{ userId: code.userId },
		{ avatar: 1, name: 1, steamId: 1 }
	).lean<{ avatar?: string | null; name?: string | null; steamId: string }>();
	if (!creator) {
		return null;
	}
	return {
		active: !code.disabledAt,
		code: code.code,
		creator: {
			avatar: creator.avatar ?? "",
			name: creator.name ?? "",
			steamId: creator.steamId,
		},
	};
}

async function codeOf(
	userId: ObjectId | string,
	now: Date
): Promise<MyCreatorCode["mine"]> {
	const code = await CreatorCodeModel.findOne({
		userId,
	}).lean<CreatorCodeRow>();
	if (!code) {
		return null;
	}
	const stats = (await codeStats([code._id], now)).get(String(code._id));
	return {
		active: !code.disabledAt,
		code: code.code,
		monthMaxCents: code.monthMaxCents,
		percent: code.percent,
		...(stats ?? NO_SALES),
	};
}

/** GET /creator-code. */
export async function myCreatorCode(
	userId: ObjectId | string,
	now = new Date()
): Promise<MyCreatorCode> {
	const [mine, supported] = await Promise.all([
		codeOf(userId, now),
		supportedBy(userId),
	]);
	return { mine, supported };
}

/**
 * PUT /creator-code: my purchases count for this code from now on, or for
 * nobody. One code per player, so naming another replaces it.
 */
export async function supportCreator(
	userId: ObjectId | string,
	code: string | null
): Promise<MyCreatorCode> {
	if (code === null) {
		await CreatorCodeSupportModel.deleteOne({ userId });
		return myCreatorCode(userId);
	}
	const found = await CreatorCodeModel.findOne({
		codeKey: codeKeyOf(code),
		disabledAt: null,
	}).lean<CreatorCodeRow>();
	if (!found) {
		throw new CommerceError(
			404,
			"CREATOR_CODE_NOT_FOUND",
			"No creator has this code"
		);
	}
	if (String(found.userId) === String(userId)) {
		throw new CommerceError(
			400,
			"OWN_CREATOR_CODE",
			"You cannot use your own creator code"
		);
	}
	const save = () =>
		CreatorCodeSupportModel.updateOne(
			{ userId },
			{ $set: { codeId: found._id } },
			{ upsert: true }
		);
	try {
		await save();
	} catch (error) {
		// Two first requests at once both insert: the second one updates.
		if (!isDuplicateKey(error)) {
			throw error;
		}
		await save();
	}
	return myCreatorCode(userId);
}

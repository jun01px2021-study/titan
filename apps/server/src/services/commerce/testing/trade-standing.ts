// Test setup: a player's trade ban and trade reputation (#1695), written as the
// rows they are, for suites that test what a withdrawal needs.
import { mongoose, TradeBanModel, TradeRatingModel } from "@hype/db";

import type { ObjectId } from "../types";

export const giveTestTradeBan = (
	userId: ObjectId,
	steamId: string,
	extra: Record<string, unknown> = {}
) =>
	TradeBanModel.create({
		createdAt: new Date(),
		issuedById: new mongoose.Types.ObjectId(),
		reason: "test",
		steamId,
		userId,
		...extra,
	});

/** Ratings that count, each from another player: the score moves by `count`. */
export const rateTestPlayer = (
	userId: ObjectId,
	count: number,
	value: "negative" | "positive"
) =>
	TradeRatingModel.insertMany(
		Array.from({ length: count }, () => ({
			counted: true,
			createdAt: new Date(),
			month: "2026-12",
			points: value === "positive" ? 4 : -4,
			ratedId: userId,
			raterId: new mongoose.Types.ObjectId(),
			tradeId: new mongoose.Types.ObjectId(),
			value,
		}))
	);

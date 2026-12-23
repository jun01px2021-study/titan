// Rating the other side of a finished trade (#1695), and staff removing a
// rating. The values, limits and points are in @hype/contracts/trade-reputation-limits;
// the score is read in ./trade-reputation.ts.
import {
	FULL_POINTS,
	NEW_ACCOUNT_POINTS,
	TRADE_RATING,
	type TradeRatingValue,
} from "@hype/contracts/trade-reputation-limits";
import {
	ProfileModel,
	TradeItemModel,
	TradeOfferModel,
	TradeRatingModel,
	UserModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { runPromise } from "../../lib/effect/runtime";
import { logStaffAction, type StaffActor } from "../admin/logs";
import { assertNotTradeBanned } from "../core/trade-bans";
import { shareReputation } from "../social/moment-events-more";
import {
	type Actor,
	type Id,
	MarketError,
	type ObjectId,
	type Session,
	toObjectId,
} from "./common";
import { notifyTrade } from "./trade-notify";
import { inRatingWindow, isRealTrade } from "./trade-rating-rules";
import type { OfferLean } from "./trade-views";

const DAY_MS = 86_400_000;
const SIGN: Record<TradeRatingValue, number> = {
	negative: -1,
	neutral: 0,
	positive: 1,
};

/** UTC month of a date, "2026-12". */
const monthOf = (date: Date) => date.toISOString().slice(0, 7);

/**
 * A new account counts a quarter; so does one with no known start. The oldest
 * imported accounts have the stand-in date of 1 January 1970: they count in full.
 */
async function weightOf(
	raterId: ObjectId,
	now: Date,
	session: Session
): Promise<number> {
	const profile = await ProfileModel.findOne(
		{ userId: raterId },
		{ joinedAt: 1 }
	)
		.session(session)
		.lean<{ joinedAt?: Date | null }>();
	const user = await UserModel.findById(raterId, { createdAt: 1 })
		.session(session)
		.lean<{ createdAt?: Date | null }>();
	const since = profile?.joinedAt ?? user?.createdAt;
	return since &&
		now.getTime() - since.getTime() >= TRADE_RATING.newAccountDays * DAY_MS
		? FULL_POINTS
		: NEW_ACCOUNT_POINTS;
}

const notFound = () =>
	new MarketError(404, "NOT_FOUND", "Trade offer not found.");

/** The offer `raterId` was part of, when it can be rated now. */
async function loadRatable(
	raterId: ObjectId,
	tradeId: ObjectId,
	now: Date,
	session: Session
): Promise<OfferLean> {
	const offer = await TradeOfferModel.findOne({
		_id: tradeId,
		$or: [{ senderId: raterId }, { partnerId: raterId }],
	})
		.session(session)
		.lean<OfferLean>();
	if (!offer) {
		throw notFound();
	}
	const givers = new Set(
		(
			await TradeItemModel.find({ tradeId }, { ownerId: 1 })
				.session(session)
				.lean<{ ownerId: ObjectId }[]>()
		).map((row) => String(row.ownerId))
	);
	const real = isRealTrade(offer, {
		partner: givers.has(String(offer.partnerId)),
		sender: givers.has(String(offer.senderId)),
	});
	if (!real) {
		throw new MarketError(
			409,
			"NOT_RATABLE",
			"You can only rate a finished trade in which both sides gave something."
		);
	}
	if (!inRatingWindow(offer.endedAt, now)) {
		throw new MarketError(
			409,
			"RATING_CLOSED",
			`You can rate a trade for ${TRADE_RATING.windowDays} days after it finished.`
		);
	}
	const rated = await TradeRatingModel.exists({ raterId, tradeId }).session(
		session
	);
	if (rated) {
		throw new MarketError(
			409,
			"ALREADY_RATED",
			"You have already rated this trade."
		);
	}
	return offer;
}

/** POST /api/market/trades/:id/rating. */
export async function rateTrade(
	actor: Actor,
	offerId: Id,
	input: { comment: string; value: TradeRatingValue },
	now = new Date()
): Promise<void> {
	const raterId = toObjectId(actor.userId);
	const tradeId = toObjectId(offerId);
	const month = monthOf(now);
	await withTransaction(async (session) => {
		await assertNotTradeBanned(actor, [], now, session);
		const offer = await loadRatable(raterId, tradeId, now, session);
		const ratedId =
			String(offer.senderId) === String(raterId)
				? offer.partnerId
				: offer.senderId;
		const weight = await weightOf(raterId, now, session);
		// The newest rating of a pair is the one that counts for the month.
		await TradeRatingModel.updateMany(
			{ counted: true, month, ratedId, raterId },
			{ $set: { counted: false } },
			{ session }
		);
		await TradeRatingModel.create(
			[
				{
					comment: input.comment,
					counted: true,
					createdAt: now,
					month,
					points: SIGN[input.value] * weight,
					ratedId,
					raterId,
					tradeId,
					value: input.value,
				},
			],
			{ session }
		);
		if (input.value === "positive") {
			await shareReputation(ratedId, { now, session });
		}
		await runPromise(
			notifyTrade(
				offer,
				[ratedId],
				"trade.rated",
				`${actor.name} rated your trade: ${input.value}.`,
				session,
				raterId
			)
		);
	});
}

/**
 * POST /api/admin/trade-ratings/:id/remove. The newest rating left of the same
 * pair and month counts again, so a removal never drops an honest one with it.
 */
export async function removeTradeRating(
	staff: StaffActor,
	ratingId: string,
	reason: string,
	now = new Date()
): Promise<void> {
	const staffId = toObjectId(staff.id);
	await withTransaction(async (session) => {
		const rating = await TradeRatingModel.findOne({
			_id: ratingId,
			removedAt: null,
		}).session(session);
		if (!rating) {
			throw new MarketError(404, "RATING_NOT_FOUND", "Rating not found.");
		}
		const { counted, month, ratedId, raterId } = rating;
		if (String(ratedId) === String(staffId)) {
			throw new MarketError(
				403,
				"FORBIDDEN",
				"Another staff member has to look at a rating about you."
			);
		}
		rating.set({
			counted: false,
			removedAt: now,
			removedById: staffId,
			removeReason: reason,
		});
		await rating.save({ session });
		if (counted) {
			await TradeRatingModel.findOneAndUpdate(
				{ month, ratedId, raterId, removedAt: null },
				{ $set: { counted: true } },
				{ session, sort: { createdAt: -1 } }
			);
		}
		const people = await ProfileModel.find(
			{ userId: { $in: [ratedId, raterId] } },
			{ name: 1, steamId: 1, userId: 1 }
		)
			.session(session)
			.lean<{ name?: string; steamId?: string; userId: ObjectId }[]>();
		const label = (id: ObjectId) => {
			const person = people.find((p) => String(p.userId) === String(id));
			return `"${person?.steamId ?? String(id)}" (${person?.name ?? "Unknown"})`;
		};
		await logStaffAction(
			staff,
			`removed the ${rating.value} trade rating of ${label(raterId)} for ${label(ratedId)} (${reason})`,
			{ session }
		);
	});
}

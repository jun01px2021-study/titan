// What stops a self-service account deletion until the player settles it:
// things still open that other players or a payment provider depend on.
import { hasRole } from "@hype/auth/role-rank";
import type { AccountBlocker } from "@hype/contracts/account-data";
import {
	CasinoTableSeatModel,
	CasinoTableStackModel,
	CoinflipModel,
	FactionModel,
	GiveawayModel,
	GuildModel,
	HireJobModel,
	JackpotModel,
	MarketAuctionModel,
	MarketBuyOrderModel,
	MarketListingModel,
	MysteryboxModel,
	mongoose,
	PlusSubscriptionModel,
	RhythmRoundModel,
	SponsoredQuestModel,
	TradeOfferModel,
	VoteBetModel,
} from "@hype/db";

export interface BlockerSubject {
	role: string | null | undefined;
	userId: string;
}

/** Poker tables with coins of the player, on the table or in the pots. */
async function pokerTables(userId: mongoose.Types.ObjectId): Promise<number> {
	const [stacks, hands] = await Promise.all([
		CasinoTableStackModel.countDocuments({ userId }),
		CasinoTableSeatModel.countDocuments({
			game: "poker",
			status: "open",
			userId,
		}),
	]);
	return Math.max(stacks, hands);
}

/** Each blocker with how many open things cause it; empty when none. */
export async function getBlockers(
	subject: BlockerSubject
): Promise<AccountBlocker[]> {
	const userId = new mongoose.Types.ObjectId(subject.userId);
	const counts = await Promise.all([
		MarketListingModel.countDocuments({ sellerId: userId, status: "active" }),
		MysteryboxModel.countDocuments({ sellerId: userId, status: "active" }),
		TradeOfferModel.countDocuments({
			$or: [{ senderId: userId }, { partnerId: userId }],
			status: "pending",
		}),
		MarketBuyOrderModel.countDocuments({ status: "open", userId }),
		PlusSubscriptionModel.countDocuments({
			cancelAtPeriodEnd: { $ne: true },
			revokedAt: null,
			status: "active",
			userId,
		}),
		GuildModel.countDocuments({ ownerId: userId }),
		FactionModel.countDocuments({ ownerId: userId }),
		CoinflipModel.countDocuments({ ended: false, hostId: userId }),
		JackpotModel.countDocuments({
			ended: false,
			"participants.userId": userId,
		}),
		GiveawayModel.countDocuments({ hostId: userId, status: "active" }),
		HireJobModel.countDocuments({ busyIds: userId, open: true }),
		MarketAuctionModel.countDocuments({
			$or: [{ sellerId: userId }, { leaderId: userId }],
			status: "active",
		}),
		CasinoTableSeatModel.countDocuments({
			game: "roulette",
			status: "open",
			userId,
		}),
		CasinoTableSeatModel.countDocuments({
			game: "blackjack",
			status: "open",
			userId,
		}),
		pokerTables(userId),
		CasinoTableSeatModel.countDocuments({
			game: "bingo",
			status: "open",
			userId,
		}),
		CasinoTableSeatModel.countDocuments({
			game: "crash",
			status: "open",
			userId,
		}),
		VoteBetModel.countDocuments({ status: "open", userId }),
		SponsoredQuestModel.countDocuments({ settledAt: null, userId }),
		RhythmRoundModel.countDocuments({ status: "open", userId }),
	]);
	const [
		listings,
		boxes,
		offers,
		buyOrders,
		plus,
		guilds,
		factions,
		coinflips,
		jackpots,
		giveaways,
		hireJobs,
		auctions,
		roulette,
		blackjack,
		poker,
		bingo,
		crash,
		voteBets,
		sponsoredQuests,
		rhythm,
	] = counts;
	const found: AccountBlocker[] = [];
	const push = (code: AccountBlocker["code"], count = 0) => {
		if (count > 0) {
			found.push({ code, count });
		}
	};
	push("staff-role", hasRole(subject.role, "mod") ? 1 : 0);
	push("market-listings", listings);
	push("auctions", auctions);
	push("mystery-boxes", boxes);
	push("trade-offers", offers);
	push("buy-orders", buyOrders);
	push("titan-plus", plus);
	push("guild-owner", guilds);
	push("faction-owner", factions);
	push("coinflips", coinflips);
	push("jackpots", jackpots);
	push("roulette", roulette);
	push("blackjack", blackjack);
	push("poker", poker);
	push("bingo", bingo);
	push("crash", crash);
	push("vote-bets", voteBets);
	push("rhythm", rhythm);
	push("giveaways", giveaways);
	push("hire-jobs", hireJobs);
	push("sponsored-quests", sponsoredQuests);
	return found;
}

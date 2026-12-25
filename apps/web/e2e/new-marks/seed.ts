// The demo rows the marks walk needs (#1869): something new and something to do
// in every section it opens, all for the walk's own player. Run again, it takes
// its rows away first, so a retry starts from the same place.
import { ROLE_USERS } from "../env";
import { inDatabase } from "../two-step/kit";

const SEED = `
	const { utcDay } = await import("@hype/contracts/utc-day");
	const { offerLink, unusualCaptain } = await import(
		"./src/services/tf2/trading/testing/board"
	);
	const { addPageComment } = await import(
		"./src/services/social/page-comments"
	);
	const HOUR = 3_600_000;
	const NOTE = "marks walk";
	const now = new Date();
	const ago = (hours) => new Date(now.getTime() - hours * HOUR);
	const userId = user._id;
	const steamId = user.steamId;
	const other = await db.UserModel.findOne({
		steamId: demoSteamId(
			DEMO_PEOPLE.findIndex((p) => p.key === process.env.OTHER)
		),
	});

	// Nothing seen yet, by a player who did not sign up just now.
	await db.SectionSeenModel.deleteOne({ userId });
	await db.UserModel.collection.updateOne(
		{ _id: userId },
		{ $set: { ageBracket: "18plus", createdAt: ago(40 * 24) } }
	);

	// The Community: a vote of someone else.
	await db.VoteModel.deleteMany({ description: NOTE });
	await db.VoteModel.create({
		description: NOTE,
		steamId: other.steamId,
		title: "Should payload maps get a second round?",
		userId: other._id,
	});

	// Chat: a private message of someone else that nobody read yet.
	const pair = [String(userId), String(other._id)].sort().join(":");
	const sides = [
		{ partnerId: other._id, unread: 1, userId },
		{ partnerId: userId, readSeq: 1, unread: 0, userId: other._id },
	];
	await db.PrivateMessageModel.deleteMany({ pair });
	await db.ConversationModel.deleteMany({
		$or: sides.map(({ partnerId, userId: owner }) => ({
			partnerId,
			userId: owner,
		})),
	});
	const message = await db.PrivateMessageModel.create({
		createdAt: now,
		pair,
		recipientId: userId,
		senderId: other._id,
		seq: 1,
		text: "Up for a round of payload tonight?",
	});
	await db.ConversationModel.create(
		sides.map((side) => ({
			...side,
			lastAt: now,
			lastMessageId: message._id,
			seq: 1,
		}))
	);

	// The guild: its contracts of this week, and a post of someone else in it.
	const { weekStart } = await import("@hype/contracts/guilds-week");
	const { guildContractPool } = await import(
		"./src/services/guilds/contracts"
	);
	const guild = await db.GuildModel.findOne({ tag: "OWL" });
	const week = {
		guildId: guild._id,
		weekStart: new Date(weekStart(now.getTime())),
	};
	await db.GuildContractWeekModel.deleteMany(week);
	const pool = await guildContractPool(guild.tag, String(guild.ownerId));
	await db.GuildContractWeekModel.create({
		...week,
		members: guild.memberCount,
		picks: pool.items.slice(0, 3).map(({ contractId, name }) => ({
			contractId,
			name,
			pickedAt: now,
			pickedById: guild.ownerId,
		})),
	});
	const writer = await db.GuildMemberModel.findOne({
		guildId: guild._id,
		userId: { $ne: userId },
	});
	await db.PostModel.deleteMany({ guildId: guild._id, refId: NOTE });
	await db.PostModel.create({
		authorId: writer.userId,
		authorSteamId: writer.steamId,
		guildId: guild._id,
		guildOnly: true,
		kind: "user",
		message: "Expert tour tonight at 20:00, two places left.",
		refId: NOTE,
	});

	// The Workshop: changes to weapons that are open to votes, in two lists.
	const proposal = (list, value) => ({
		after: [{ name: "damage bonus", value }],
		before: [{ name: "damage bonus", value: "11" }],
		closesAt: new Date(now.getTime() + 5 * 24 * HOUR),
		list,
		openKey: NOTE,
		reason: "A bat this strong ends every fight.",
		userId: other._id,
		weaponId: "tf_weapon_bat",
	});
	await db.BalanceSuggestionModel.deleteMany({ openKey: NOTE });
	await db.BalanceSuggestionModel.create([
		proposal("x1000-pvp", "8"),
		proposal("x1000-mvm", "9"),
	]);

	// The Market: one item sold, one bought, one order that ran out.
	const PRICE = 1337;
	const listing = await db.MarketListingModel.findOne({
		itemId: { $exists: true },
	}).lean();
	const itemId = listing.itemId;
	await db.MarketSaleModel.deleteMany({
		$or: [{ buyerId: userId }, { sellerId: userId }],
		price: PRICE,
	});
	await db.MarketBuyOrderModel.deleteMany({ price: PRICE, userId });
	await db.MarketSaleModel.create([
		{
			buyerId: other._id,
			itemId,
			price: PRICE,
			sellerId: userId,
			soldAt: now,
			source: "listing",
		},
		{
			buyerId: userId,
			itemId,
			price: PRICE,
			sellerId: other._id,
			soldAt: now,
			source: "buy_order",
		},
	]);
	await db.MarketBuyOrderModel.create({
		closedAt: now,
		expiresAt: now,
		itemId,
		price: PRICE,
		quantity: 2,
		remaining: 2,
		status: "expired",
		steamId,
		userId,
	});

	// The Outpost: a post in its last day, a trade somebody commented on.
	await db.TradePostModel.deleteMany({ code: "mrkswkz" });
	await db.TradePostModel.create({
		code: "mrkswkz",
		expiresAt: new Date(now.getTime() + 24 * HOUR),
		hasCredits: 2500,
		itemIds: [itemId],
		slot: 9,
		steamId,
		userId,
		wantItemIds: [itemId],
		wants: [{ itemId, kind: "item" }],
	});
	await db.Tf2ListingModel.deleteMany({ note: NOTE, ownerId: userId });
	const trade = await db.Tf2ListingModel.create({
		bumpedAt: now,
		haves: [unusualCaptain("1")],
		note: NOTE,
		ownerId: userId,
		ownerSteamId: steamId,
		tradeOfferUrl: offerLink(steamId),
		wants: [{ kind: "offers", text: "any" }],
	});
	await addPageComment(
		{
			id: String(other._id),
			name: other.name,
			role: "user",
			steamId: other.steamId,
		},
		"trade",
		String(trade._id),
		"Would you take keys for it?"
	);

	// The Arcade: yesterday was the last check-in, and a lottery was drawn.
	const yesterday = utcDay(ago(24));
	await db.FarmPlotModel.updateOne(
		{ userId },
		{
			$set: { checkInDay: yesterday },
			$setOnInsert: { dripsAt: now, steamId },
		},
		{ upsert: true }
	);
	await db.FortuneBoardModel.updateOne(
		{ userId },
		{
			$set: { checkInDay: yesterday, lastSpinAt: ago(24) },
			$setOnInsert: { spinsAt: now, steamId },
		},
		{ upsert: true }
	);
	const NUMBER = 900_000;
	const old = await db.LotteryModel.findOne({ number: NUMBER });
	if (old) {
		await db.LotteryTicketModel.deleteMany({ lotteryId: old._id });
		await db.LotteryModel.deleteOne({ _id: old._id });
	}
	const lottery = await db.LotteryModel.create({
		clientSeed: NOTE,
		drawAt: now,
		endedAt: now,
		number: NUMBER,
		serverSeed: NOTE,
		serverSeedHash: NOTE,
		startedAt: ago(7 * 24),
		status: "drawn",
		ticketCount: 1,
		winnerId: userId,
		winnerSteamId: steamId,
		winningTicket: 1,
	});
	await db.LotteryTicketModel.create({
		lotteryId: lottery._id,
		steamId,
		ticket: 1,
		userId,
	});

	// The Bank: items the player withdrew, and the bot's offer waits on Steam.
	await db.ExchangeOrderModel.deleteMany({ note: NOTE, userId });
	await db.ExchangeOrderModel.create({
		amount: 9,
		gemsSpent: 1000,
		items: [
			{
				assetId: "900000001",
				gems: 1000,
				iconUrl: "/assets/tf/icons/backpack/crafting/pile_of_junk.webp",
				key: "marks-walk",
				name: "Scrap Metal",
				scrap: 9,
			},
		],
		note: NOTE,
		payout: {
			activeAt: now,
			approvedAt: ago(1),
			approvedById: other._id,
			state: "sent",
			tradeOfferId: "7000000001",
		},
		steamId,
		type: "Withdraw Gems",
		userId,
	});

	// Contracts: today's reward is not claimed.
	await db.ProfileModel.collection.updateOne(
		{ userId },
		{ $unset: { "daily.visit": 1 } }
	);
`;

export const seedMarks = (): string =>
	inDatabase("the rows of the marks walk", SEED, {
		KEY: ROLE_USERS.user,
		OTHER: ROLE_USERS.user2,
	});

/** As if the player accepted the bot's offer on Steam. */
export const acceptItems = (): string =>
	inDatabase(
		"the withdrawn items were accepted",
		`
	await db.ExchangeOrderModel.updateOne(
		{ note: "marks walk", userId: user._id },
		{ $set: { "payout.state": "done", status: "delivered" } }
	);
`,
		{ KEY: ROLE_USERS.user }
	);

/** A farm with everything to do: check-in open, a ripe crop, a full tank. */
export const seedFarm = (): string =>
	inDatabase(
		"a farm with something to do",
		`
	const { utcDay } = await import("@hype/contracts/utc-day");
	const now = new Date();
	const before = new Date(now.getTime() - 86_400_000);
	const crop = (bed, cropId, water) => ({
		bed,
		cropId,
		plantedAt: before,
		runId: new db.mongoose.Types.ObjectId(),
		water,
	});
	await db.FarmPlotModel.updateOne(
		{ userId: user._id },
		{
			$set: {
				checkInDay: utcDay(before),
				crop: null,
				crops: [crop(1, "squash", 60), crop(2, "wheat", 0)],
				drips: 100,
				dripsAt: now,
			},
		}
	);
`,
		{ KEY: ROLE_USERS.user }
	);

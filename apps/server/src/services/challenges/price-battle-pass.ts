// One-time data step (titantf/titan#190, #751 part 2): the battle pass packs of
// the Tour of Destruction are unlocked with gems. "Destruction" costs 10,000
// gems and each Act ("Act I", "Act II"...) 2,000. A price only asks players who
// do not have the pack: everyone with its challenges keeps them, progress and
// all (auto-start.ts), and nothing is deleted. A pack that has a price already
// is left alone. A marker in `data_migrations` (with the packs it priced, for
// an undo: set their `gemPrice` back to 0) makes a re-run a no-op, so staff can
// change a price later; the `challenges-price-battle-pass` job runs it at each
// deploy (jobs/pkg-challenges.ts).
import { ChallengeCategoryModel, ChallengeSetModel, mongoose } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

export const PRICE_BATTLE_PASS_ID = "challenges-price-battle-pass";

const CATEGORY = "Tour of Destruction";
export const PASS_PRICE = 10_000;
export const ACT_PRICE = 2000;
const ACT = /^act\s+[ivx\d]+\b/i;

export interface PricedPack {
	gemPrice: number;
	id: string;
	name: string;
}

interface Marker {
	_id: string;
	at: Date;
	/** The packs that got a price here (they had none). */
	priced: PricedPack[];
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");

/** What the step asks for a pack of the group, or null: it stays free. */
export function passPrice(name: string): number | null {
	const words = name.trim();
	if (words.toLowerCase() === "destruction") {
		return PASS_PRICE;
	}
	return ACT.test(words) ? ACT_PRICE : null;
}

async function runOnce(
	now: Date,
	session: mongoose.ClientSession
): Promise<PricedPack[] | null> {
	const ran = await markers().findOne(
		{ _id: PRICE_BATTLE_PASS_ID },
		{ session }
	);
	if (ran) {
		return null;
	}
	const categories = await ChallengeCategoryModel.find(
		{ name: CATEGORY },
		{ _id: 1 },
		{ session }
	).lean();
	const sets = await ChallengeSetModel.find(
		{
			categoryId: { $in: categories.map((c) => c._id) },
			enabled: true,
			eventId: null,
			gemPrice: { $in: [0, null] },
		},
		{ name: 1 },
		{ session }
	).lean();
	const priced = sets.flatMap((s) => {
		const gemPrice = passPrice(s.name);
		return gemPrice === null
			? []
			: [{ gemPrice, id: String(s._id), name: s.name }];
	});
	if (priced.length > 0) {
		await ChallengeSetModel.bulkWrite(
			priced.map(({ gemPrice, id }) => ({
				updateOne: {
					filter: { _id: new mongoose.Types.ObjectId(id) },
					update: { $set: { freeAt: null, gemPrice } },
				},
			})),
			{ session }
		);
	}
	await markers().insertOne(
		{ _id: PRICE_BATTLE_PASS_ID, at: now, priced },
		{ session }
	);
	return priced;
}

/** Set once this process saw the marker, so the job stops asking. */
let done = false;

/** Run the step once; null when it ran before (here or on another replica). */
export async function priceBattlePassOnce(
	now = new Date()
): Promise<PricedPack[] | null> {
	if (done) {
		return null;
	}
	try {
		const priced = await withTransaction((session) => runOnce(now, session));
		done = true;
		return priced;
	} catch (error) {
		// Another replica wrote the marker first.
		if (isDuplicateKeyError(error)) {
			done = true;
			return null;
		}
		throw error;
	}
}

/** Tests: forget that this process saw the marker. */
export function resetPriceBattlePassMemo() {
	done = false;
}

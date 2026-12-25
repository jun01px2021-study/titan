// The bonus a community contract unlocks for everyone (#335). It is an event
// with a boost, the one server-wide boost we have: the servers count it, it
// ends by itself, and the events jobs announce it in chat and on Discord. The
// event has the id of the week, so a week can never start a second one, and
// staff stop a bonus early by deleting its event.
import {
	type CommunityBonus,
	type CommunityWeekBonus,
	communityBonusStarted,
	communityBonusText,
} from "@hype/contracts/community-bonus";
import { communityBonusSchema } from "@hype/contracts/community-goals";
import { EventBoostModel, EventModel, type mongoose } from "@hype/db";

type Id = mongoose.Types.ObjectId;

const HOUR_MS = 3_600_000;

/** The parts of a community week its bonus needs. */
export interface BonusWeek {
	_id: Id;
	/** `CommunityBonus` as stored; anything else counts as none. */
	bonus?: unknown;
	completedAt?: Date | null;
	expiresAt: Date;
	status: string;
}

/** A stored bonus; null for none, or for one outside today's limits. */
export function bonusOf(stored: unknown): CommunityBonus | null {
	const parsed = communityBonusSchema.safeParse(stored);
	return parsed.success ? parsed.data : null;
}

/**
 * Starts the bonus of a week whose goal is met, inside the transaction that
 * claimed the week. Returns it, or null when the week has none.
 */
export async function startCommunityBonus(
	week: Pick<BonusWeek, "_id" | "bonus">,
	now: Date,
	session: mongoose.ClientSession,
	/** Who reached what; a season's goal says so itself (#532). */
	reached = "Our players met the goal of the community contract together."
): Promise<CommunityBonus | null> {
	const bonus = bonusOf(week.bonus);
	if (!bonus) {
		return null;
	}
	await EventModel.create(
		[
			{
				_id: week._id,
				description: `${reached} ${communityBonusStarted(bonus)}`,
				endAt: new Date(now.getTime() + bonus.hours * HOUR_MS),
				rsvpCounts: {},
				startAt: now,
				title: `Community bonus: ${communityBonusText(bonus)}`,
			},
		],
		{ session }
	);
	await EventBoostModel.create(
		[
			{
				eventId: week._id,
				icon: bonus.kind === "xp" ? "fas fa-star" : "fas fa-gem",
				iconBg: "bg-purple",
				strength: bonus.strength,
				text: communityBonusText(bonus),
			},
		],
		{ session }
	);
	return bonus;
}

/** The bonus as players see it; its end is that of the event. */
export async function communityBonusView(
	week: BonusWeek
): Promise<CommunityWeekBonus | null> {
	const bonus = bonusOf(week.bonus);
	if (!bonus) {
		return null;
	}
	if (week.status !== "completed") {
		return { ...bonus, endsAt: null };
	}
	const event = await EventModel.findOne(
		{ _id: week._id, deleted: false, pending: false },
		{ endAt: 1 }
	).lean();
	// Without its event it is over: staff stopped it.
	const endsAt = event?.endAt ?? week.completedAt ?? week.expiresAt;
	return { ...bonus, endsAt: endsAt.toISOString() };
}

// Contracts in a text (#1757): what a pack of the Contracts page asks for,
// its reward and the reader's own progress. What that page does not show (a
// pack that is off, one with an event code, one that is still a surprise) is
// not here either.
import { plainText } from "@hype/contracts/colour-codes";
import { contractWords } from "@hype/contracts/law-words";
import type { PageFact } from "@hype/contracts/page-mentions";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	EventModel,
	UserChallengeModel,
} from "@hype/db";

import { fixedSetsFor } from "../../challenges/fixed-rewards";
import { packArt } from "../../challenges/mvm-pack-art";
import { isExpired, plusMonthsLabel, setBonus } from "../../challenges/rules";
import { shownNow } from "../../challenges/season-preview";
import { type RewardView, setRewards } from "../../challenges/views";
import { searchSection } from "../../core/search";
import { STEP_IN_PLAY } from "../../game/challenges-contracts/game-fit";
import { dropSpent } from "../../item-rewards/campaign";
import {
	count,
	type PageBody,
	type PageSource,
	type PageViewer,
	toFind,
} from "./source";

async function loadSets(refs: readonly string[], now: Date) {
	const sets = await ChallengeSetModel.find({
		_id: { $in: refs },
		enabled: true,
		...shownNow(now),
	})
		.select({
			categoryId: 1,
			code: 1,
			eventId: 1,
			expiresAt: 1,
			freeAt: 1,
			gemPrice: 1,
			image: 1,
			name: 1,
			plusMonths: 1,
			rewardRequirement: 1,
			rewardsFrom: 1,
			seasonKey: 1,
			unlockAt: 1,
		})
		.lean();
	const open = await ChallengeCategoryModel.find({
		_id: { $in: sets.map((set) => set.categoryId) },
		enabled: true,
	})
		.select({ _id: 1 })
		.lean();
	const shown = new Set(open.map((category) => String(category._id)));
	return sets.filter((set) => !set.code && shown.has(String(set.categoryId)));
}

type SetRow = Awaited<ReturnType<typeof loadSets>>[number];

/** The steps of each pack that count, by pack. */
async function stepsOf(
	sets: readonly SetRow[]
): Promise<Map<string, Set<string>>> {
	const steps = await ChallengeModel.find({
		...STEP_IN_PLAY,
		setId: { $in: sets.map((set) => set._id) },
	})
		.select({ setId: 1 })
		.lean();
	const bySet = new Map<string, Set<string>>();
	for (const step of steps) {
		const key = String(step.setId);
		const list = bySet.get(key) ?? new Set<string>();
		bySet.set(key, list.add(String(step._id)));
	}
	return bySet;
}

/** The steps the reader finished. */
async function finishedBy(
	sets: readonly SetRow[],
	{ userId }: PageViewer
): Promise<ReadonlySet<string>> {
	if (!userId) {
		return new Set();
	}
	const rows = await UserChallengeModel.find({
		setId: { $in: sets.map((set) => set._id) },
		status: "completed",
		userId,
	})
		.select({ challengeId: 1 })
		.lean();
	return new Set(rows.map((row) => String(row.challengeId)));
}

async function picturesOf(
	sets: readonly SetRow[]
): Promise<(set: SetRow) => string | null> {
	const eventIds = sets.flatMap((set) => (set.eventId ? [set.eventId] : []));
	const [events, art] = await Promise.all([
		EventModel.find({ _id: { $in: eventIds } })
			.select({ banner: 1 })
			.lean(),
		// A pack without its picture still has a card.
		packArt().catch(() => new Map<string, string>()),
	]);
	const banners = new Map(events.map((e) => [String(e._id), e.banner]));
	return (set) =>
		set.image ||
		banners.get(String(set.eventId)) ||
		art.get(set.seasonKey ?? "") ||
		null;
}

function rewardFact(
	rewards: readonly RewardView[],
	months: number
): PageFact[] {
	const all = [
		...(months > 0 ? [plusMonthsLabel(months)] : []),
		...rewards.map((reward) => reward.label),
	];
	const [first] = all;
	if (!first) {
		return [];
	}
	const more = all.length > 1 ? ` and ${count(all.length - 1)} more` : "";
	return [{ label: "Reward", value: `${first}${more}` }];
}

function timeOf(set: SetRow, now: Date): PageBody["time"] {
	if (set.unlockAt && set.unlockAt > now) {
		return { at: set.unlockAt.toISOString(), label: "Opens" };
	}
	return set.expiresAt && !isExpired(set, now)
		? { at: set.expiresAt.toISOString(), label: "Ends" }
		: null;
}

export const contractPages: PageSource = {
	cards: async (refs, viewer) => {
		const now = new Date();
		const sets = await loadSets(refs, now);
		if (sets.length === 0) {
			return new Map();
		}
		const [steps, finished, rewards, pictureOf] = await Promise.all([
			stepsOf(sets),
			finishedBy(sets, viewer),
			fixedSetsFor(sets, viewer.userId, now).then((fixed) =>
				setRewards(
					sets.map((set) => set._id),
					fixed
				)
			),
			picturesOf(sets),
		]);
		// Items a host gave run out: a reward nobody can earn is not shown.
		await dropSpent(
			[rewards],
			sets.filter((set) => set.rewardsFrom).map((set) => String(set._id))
		);
		return new Map(
			sets.map((set): [string, PageBody] => {
				const id = String(set._id);
				const own = steps.get(id) ?? new Set<string>();
				const won = rewards.get(id) ?? [];
				const months = Math.max(0, set.plusMonths ?? 0);
				const done = [...own].filter((step) => finished.has(step)).length;
				const goal =
					setBonus(
						set.rewardRequirement,
						won.length + (months > 0 ? 1 : 0),
						own.size,
						done
					)?.target ?? own.size;
				const total = `${count(own.size)} contract${own.size === 1 ? "" : "s"}`;
				return [
					id,
					{
						action: "View",
						facts: [
							...(isExpired(set, now)
								? [{ label: "Status", value: "Ended" }]
								: []),
							{
								label: "Goal",
								value: goal < own.size ? `${count(goal)} of ${total}` : total,
							},
							...rewardFact(won, months),
						],
						image: pictureOf(set),
						item: null,
						progress:
							viewer.userId && goal > 0
								? { done: Math.min(done, goal), goal }
								: null,
						time: timeOf(set, now),
						title: contractWords(plainText(set.name)),
					},
				];
			})
		);
	},
	search: async (q, viewer, limit) =>
		(await searchSection("campaigns", q, limit, viewer.userId)).map(toFind),
};

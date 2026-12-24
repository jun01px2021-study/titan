// Daily contracts in the staff log (#1699): what one is made of, in words, and
// what a change changed.
import {
	DAILY_SCOPE_LABELS,
	dailyFrequency,
	dailyRarity,
	dailyScope,
} from "@hype/contracts/daily-contract-rules";
import {
	playerContractLawLabel,
	playerContractTaskName,
} from "@hype/contracts/player-contract-rules";

import { isHard } from "../game/quests-law/quest-rows";
import { type StoredQuest, unnumbered } from "./quest-build";
import { storedTask } from "./quest-task";

const number = (n: number) => n.toLocaleString("en-US");
const dateWords = (date: Date | null | undefined, none: string) =>
	date ? date.toISOString() : none;

function rewardWords(quest: StoredQuest): string {
	if (!quest.pay) {
		return "usual";
	}
	const { battlepassXp, gems, xp } = quest.pay;
	return `${number(xp)} XP, ${number(gems)} gems, ${number(battlepassXp)} battle pass XP`;
}

function objectiveWords(code: string, quest: StoredQuest): string {
	const task = storedTask(code, quest);
	return task
		? unnumbered(playerContractTaskName(0, task))
		: playerContractLawLabel(code) || "none";
}

/** Who gets it: a group (#196), Titan+ members (#370) or every player. */
function forWords({ plusOnly, scope }: StoredQuest): string {
	const who = dailyScope(scope);
	if (who !== "player") {
		return `a ${DAILY_SCOPE_LABELS[who].toLowerCase()} together`;
	}
	return plusOnly ? "Titan+ members" : "everyone";
}

/** Its rarity (#193), which takes the place of hard and normal. */
const difficultyWords = (quest: StoredQuest): string =>
	dailyRarity(quest.rarity)?.toLowerCase() ??
	(isHard(quest) ? "hard" : "normal");

/** Every fact of a contract, in the order staff fill them in. */
const factsOf = (code: string, quest: StoredQuest): [string, string][] => [
	["words", `"${quest.description ?? ""}"`],
	["objective", objectiveWords(code, quest)],
	["goal", number(quest.points ?? 0)],
	["difficulty", difficultyWords(quest)],
	["reward", rewardWords(quest)],
	["for", forWords(quest)],
	["drops", dailyFrequency(quest.dropWeight)],
	["time limit", quest.timeLimitHours ? `${quest.timeLimitHours} h` : "none"],
	["starts", dateWords(quest.startsAt, "at once")],
	["ends", dateWords(quest.endsAt, "never")],
	["pool", quest.enabled === false ? "off" : "on"],
];

export interface QuestSide {
	code: string;
	quest: StoredQuest;
}

export const questWords = ({ code, quest }: QuestSide): string =>
	factsOf(code, quest)
		.map(([label, value]) => `${label} ${value}`)
		.join(", ");

/** "goal 10 → 20, drops normal → rare"; a rule can change under equal words. */
export function questChanges(before: QuestSide, after: QuestSide): string {
	const old = factsOf(before.code, before.quest);
	const changes = factsOf(after.code, after.quest).flatMap(
		([label, value], i) => {
			const was = old[i]?.[1] ?? "";
			return was === value ? [] : [`${label} ${was} → ${value}`];
		}
	);
	return changes.join(", ") || "saved without a change";
}

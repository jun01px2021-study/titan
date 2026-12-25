/**
 * The share card and search text of a workshop contract (#435): what to do,
 * what it pays, who posted it and how many slots are left. Only a live or an
 * ended contract has a card. Pure; load-workshop.ts reads the data.
 */
import { plainPlayerName, plainText } from "@hype/contracts/colour-codes";
import { qualityColor } from "@hype/contracts/items";
import type { PlayerContractDetail } from "@hype/contracts/player-contracts";

import {
	dollars,
	rewardText,
	runLimitLabel,
	STATUS_LABEL,
	taskSentence,
} from "@/components/player-contracts/format";
import { itemImageUrl } from "@/lib/items";
import { sentences } from "@/lib/seo-schema-workshop";

import type { DetailArt, DetailCardModel } from "./detail-card";
import { GRID_MAX } from "./detail-layout";
import { clampText, countOf, formatCount } from "./text";

const TITLE_MAX = 90;
const TEXT_MAX = 200;

/** "Get 10 kills as Scout on any map, and 2 more tasks"; "" without a task. */
function taskText({ tasks }: PlayerContractDetail): string {
	const [first, ...rest] = tasks;
	if (!first) {
		return "";
	}
	const more =
		rest.length > 0 ? `, and ${countOf(rest.length, "more task")}` : "";
	return `${taskSentence(first)}${more}`;
}

const slotsText = ({ slots, slotsLeft }: PlayerContractDetail) =>
	`${formatCount(slotsLeft)} of ${formatCount(slots)}`;

/** The items it pays, or its poster above the credits it pays. */
function contractArt(job: PlayerContractDetail): DetailArt {
	if (job.itemRewards.length === 0) {
		return {
			caption: rewardText(job),
			kind: "avatar",
			src: job.author.avatar || null,
		};
	}
	return {
		items: job.itemRewards.slice(0, GRID_MAX).map((reward) => ({
			color: qualityColor(reward.quality),
			src: itemImageUrl(reward.image),
		})),
		kind: "items",
	};
}

/** The card of a contract; null while it waits, or when it was turned down, cancelled or taken down. */
export function contractCard(
	job: PlayerContractDetail
): DetailCardModel | null {
	const live = job.status === "live";
	if (!(live || job.status === "ended")) {
		return null;
	}
	const title = clampText(plainText(job.name), TITLE_MAX);
	const author = plainPlayerName(job.author.name);
	const pays = rewardText(job);
	const task = taskText(job);
	return {
		alt: `${title}, a workshop contract${author ? ` by ${author}` : ""} that ${live ? "pays" : "paid"} ${pays}, on titan.tf.`,
		art: contractArt(job),
		facts: [
			...(job.rewardCents > 0
				? [{ label: "Reward", value: dollars(job.rewardCents) }]
				: []),
			...(live ? [{ label: "Slots left", value: slotsText(job) }] : []),
			{ label: "Time per run", value: runLimitLabel(job.runLimitHours) },
		],
		kind: "Workshop contract",
		person: author ? { avatar: job.author.avatar || null, name: author } : null,
		text: clampText(
			sentences(live ? null : "Ended.", task ? `${task}.` : null) || pays,
			TEXT_MAX
		),
		title,
	};
}

/** "Workshop contract by Heavy paying $20 credits: Get 10 kills as Scout on any map, and 2 more tasks. 3 of 5 slots left." */
export function contractDescription(job: PlayerContractDetail): string {
	const author = plainPlayerName(job.author.name);
	const task = taskText(job);
	return sentences(
		`Workshop contract${author ? ` by ${author}` : ""} paying ${rewardText(job)}${task ? `: ${task}` : ""}.`,
		job.status === "live"
			? `${slotsText(job)} slots left.`
			: `${STATUS_LABEL[job.status]}.`,
		plainText(job.description)
	);
}

// Daily digest (opt-in, services/email/digest.ts): the notifications a player
// has not read from the last day, one section per notification category.
// Titles and messages are plain text from the notification rows; they are
// escaped by the blocks like every other field.
import { EMAIL_TOPIC_LABELS, EMAIL_TOPICS } from "@hype/contracts/email-prefs";
import { z } from "zod";

import {
	button,
	label,
	list,
	note,
	paragraph,
	REASONS,
	renderLayout,
} from "./layout";
import { parseData, type Template } from "./registry";

/** Lines shown per section; the rest is counted ("and 3 more"). */
export const DIGEST_ITEMS_PER_SECTION = 5;

export const dailyDigestData = z.object({
	sections: z
		.array(
			z.object({
				category: z.enum(EMAIL_TOPICS),
				/** Unread in this category, shown or not. */
				count: z.number().int().min(1),
				items: z
					.array(z.string().trim().min(1).max(200))
					.min(1)
					.max(DIGEST_ITEMS_PER_SECTION),
			})
		)
		.min(1)
		.max(EMAIL_TOPICS.length),
});
export type DailyDigestData = z.infer<typeof dailyDigestData>;

const plural = (n: number, one: string, many: string) =>
	`${n} ${n === 1 ? one : many}`;

export const dailyDigest: Template = (data, ctx) => {
	const d = parseData("daily-digest", dailyDigestData, data);
	const total = d.sections.reduce((sum, s) => sum + s.count, 0);
	const count = plural(total, "unread notification", "unread notifications");
	const blocks = d.sections.flatMap((s) => {
		const more = s.count - s.items.length;
		return [
			label(`${EMAIL_TOPIC_LABELS[s.category].label} (${s.count})`),
			list(s.items),
			...(more > 0 ? [note(`And ${more} more.`)] : []),
		];
	});
	return renderLayout({
		blocks: [
			paragraph(`You have ${count} from the last day on Titan.`),
			...blocks,
			button("Open notifications", "/notifications"),
		],
		ctx,
		kicker: { label: "Daily digest", tone: "blue" },
		preheader: d.sections
			.map((s) => `${EMAIL_TOPIC_LABELS[s.category].label} ${s.count}`)
			.join(", "),
		reason: REASONS.digest,
		subject: `Your Titan digest: ${count}`,
		title: "Your daily digest",
	});
};

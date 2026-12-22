// Staff alerts for new tickets / replies (legacy: hardcoded Discord webhook URLs).
// Posted as the titan.tf bot in the tickets channel of DISCORD_FEED_CHANNELS
// when the bot token is set (discord-feeds/bot.ts), else to
// SUPPORT_DISCORD_WEBHOOK_URL; neither set → alerts are skipped.
import { randomUUID } from "node:crypto";

import { ENV } from "../../env.server";
import { toPlainText } from "../../lib/sanitize";
import { cardMessage } from "../discord-feeds/card";
import { postInBackground } from "../discord-feeds/post";
import { discordText } from "../discord-feeds/text";

export const DISCORD_COLORS = {
	closed: 0xaa_2f_48,
	created: 0xff_9d_00,
	reply: 0x2f_a8_43,
} as const;

export interface StaffAlert {
	color: number;
	/** Plain text / markdown, stripped and cut to 250 characters. Not posted for a ticket. */
	description?: string;
	/** Page of the site the alert links to when it is not about a ticket. */
	path?: string;
	/** Ticket number the alert links to (admin ticket view). */
	ticketNumber?: number;
	title: string;
}

/** "first 250 chars, stripped, with ..." (legacy mb_strimwidth(stripTags(x), 0, 250, "...")). */
export function embedExcerpt(text: string, max = 250): string {
	const plain = toPlainText(text);
	return plain.length > max ? `${plain.slice(0, max - 3)}...` : plain;
}

/** Fire-and-forget; never throws (call after the DB transaction committed). */
export function alertStaff(alert: StaffAlert): void {
	if (ENV.NODE_ENV === "test") {
		return;
	}
	const { path, ticketNumber } = alert;
	postInBackground(
		"tickets",
		// Every call is one new thing that happened.
		randomUUID(),
		cardMessage({
			color: alert.color,
			// What a player wrote in a ticket stays on the site.
			description:
				ticketNumber === undefined && alert.description
					? discordText(embedExcerpt(alert.description), 600)
					: undefined,
			title: discordText(alert.title, 256),
			url:
				ticketNumber === undefined
					? path
					: `/admin/support/tickets/${ticketNumber}`,
		})
	);
}

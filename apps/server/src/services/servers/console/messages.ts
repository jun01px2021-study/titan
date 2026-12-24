// Console lines as Discord messages (titantf/titan#1748). Pure.
import type { ConsoleLine } from "@hype/contracts/server-console";

import type { DiscordMessage } from "../discord";

/** Messages per round, and characters of one (Discord takes 2,000). */
const POSTS_PER_FLUSH = 3;
const MESSAGE_MAX = 1900;

const MARKDOWN_RE = /[*_~`|\\<>@]/g;
/** Half an emoji, left where a long line was cut: Discord refuses it. */
const HALF_CHARACTER_RE = /\p{Cs}/gu;

/** "#12 titan.tf | Payload", in bold, on top of every message. */
export function consoleTitle(server: { label: string; name: string }): string {
	// Cut between whole characters: Discord refuses a message with half an emoji.
	const name = [...server.name.replace(MARKDOWN_RE, "")].slice(0, 80).join("");
	return `**${`#${server.label} ${name}`.trim()}**`;
}

const lineOf = ({ by, t, text }: ConsoleLine) =>
	`[${new Date(t).toISOString().slice(11, 19)}] ${by ? `${by}: ` : ""}${text}`
		// Nothing in a line may close the code block.
		.replaceAll("`", "'")
		.replace(HALF_CHARACTER_RE, "");

/**
 * Pack lines into at most `max` messages, each with the number of its last
 * line. `full`: not every line fitted.
 */
export function packConsoleMessages(
	title: string,
	lines: readonly ConsoleLine[],
	max = POSTS_PER_FLUSH
): { full: boolean; messages: { last: number; message: DiscordMessage }[] } {
	const messages: { last: number; message: DiscordMessage }[] = [];
	let text = "";
	let last = 0;
	const close = () => {
		messages.push({
			last,
			message: {
				allowed_mentions: { parse: [] },
				content: `${title}\n\`\`\`\n${text}\`\`\``,
			},
		});
		text = "";
	};
	for (const line of lines) {
		const next = `${lineOf(line)}\n`;
		if (text && title.length + text.length + next.length > MESSAGE_MAX) {
			close();
			if (messages.length === max) {
				return { full: true, messages };
			}
		}
		text += next;
		last = line.seq;
	}
	if (text) {
		close();
	}
	return { full: false, messages };
}

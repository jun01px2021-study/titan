// The words and small sums of guild and group chats (#1964), without React.
import { CHAT_TYPING_SEND_SECONDS } from "@hype/contracts/chat-limits";
import {
	GROUP_CHAT_MAX_MEMBERS,
	GROUP_CHAT_NAME_MIN,
} from "@hype/contracts/group-chats-limits";

/** The page of a chat: `ref` is `guild` or the id of a group. */
export const chatAddress = (ref: string): string =>
	ref === "guild" ? "/messages/guild" : `/messages/group/${ref}`;

const SPACES = /\s+/u;

/** Up to two letters for a group without a picture. */
export function initials(name: string): string {
	const words = name.trim().split(SPACES).filter(Boolean);
	const letters = words
		.slice(0, 2)
		.map((word) => [...word][0] ?? "")
		.join("");
	return letters.toUpperCase() || "?";
}

/** Why a group cannot have this name, or null. */
export const nameProblem = (name: string): string | null =>
	name.trim().length < GROUP_CHAT_NAME_MIN
		? `Use at least ${GROUP_CHAT_NAME_MIN} characters.`
		: null;

/** Players that can still be asked in: open invites hold a place too. */
export const seatsLeft = (members: number, invited: number): number =>
	Math.max(0, GROUP_CHAT_MAX_MEMBERS - members - invited);

function nameList(names: readonly string[]): string {
	if (names.length <= 2) {
		return names.join(" and ");
	}
	if (names.length === 3) {
		return `${names[0]}, ${names[1]} and ${names[2]}`;
	}
	return `${names[0]}, ${names[1]} and ${names.length - 2} others`;
}

const known = (ids: readonly string[], names: ReadonlyMap<string, string>) =>
	nameList(ids.map((id) => names.get(id) ?? "a player"));

/**
 * What became of the picked players. Nobody is told why a player was left out:
 * that would say who blocked them.
 */
export function addedText(
	result: {
		added: readonly string[];
		invited: readonly string[];
		skipped: readonly string[];
	},
	names: ReadonlyMap<string, string>
): string {
	const { added, invited, skipped } = result;
	const lines: string[] = [];
	if (added.length > 0) {
		lines.push(`Added ${known(added, names)}.`);
	}
	if (invited.length > 0) {
		lines.push(
			`${known(invited, names)} got an invite and can accept or decline it.`
		);
	}
	if (skipped.length > 0) {
		lines.push(`Could not add ${known(skipped, names)}.`);
	}
	return lines.join(" ");
}

/** Whether a key press sends the "is typing" signal again. */
export const typingDue = (
	text: string,
	lastSent: number,
	now: number
): boolean =>
	text.trim() !== "" && now - lastSent >= CHAT_TYPING_SEND_SECONDS * 1000;

/** The viewer is not in this chat, or not any more. */
export const isGone = (error: unknown): boolean =>
	typeof error === "object" &&
	error !== null &&
	"code" in error &&
	error.code === "CHAT_NOT_FOUND";

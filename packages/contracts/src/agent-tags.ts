// Numbered agent name tags (#384): the first 100 players who join an event
// that has them switched on each get the name tag "Agent 001" to "Agent 100".
// Staff switch it on with one of the event's tags, like the timed effects of
// ./event-effects. The website gives the tags out
// (apps/server/src/services/events/agent-tags.ts), so the game needs nothing.
// Zod-free: client components import from here.

/** The event tag that switches it on. */
export const AGENT_TAGS_TAG = "agent-tags";

/** The tag in any case. */
export const AGENT_TAGS_TAG_RE = /^agent-tags$/i;

/** How many tags one event gives out. */
export const AGENT_TAGS_TOTAL = 100;

/** How many tags of an event are left (`EventDetail.agentTags`). */
export interface AgentTagsLeft {
	left: number;
	total: number;
}

export const isAgentTagsTag = (tag: string): boolean =>
	AGENT_TAGS_TAG_RE.test(tag.trim());

/** `tags` with the agent name tags switched on or off. */
export function withAgentTags(tags: readonly string[], on: boolean): string[] {
	const rest = tags.filter((tag) => !isAgentTagsTag(tag));
	return on ? [...rest, AGENT_TAGS_TAG] : rest;
}

/** What the name tag of a number says: "Agent 007". */
export const agentName = (number: number): string =>
	`Agent ${String(number).padStart(3, "0")}`;

/** The line on the event's page. */
export function agentTagsLine({ left, total }: AgentTagsLeft): string {
	const what = `A numbered name tag for the first ${total} players`;
	return left > 0
		? `${what}, ${left} of ${total} left`
		: `${what}, all given out`;
}

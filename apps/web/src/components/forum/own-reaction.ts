import type { EmoteLite, ReactionGroup } from "./types";

export interface OwnReaction {
	emote: EmoteLite;
	reacted: boolean;
}

/** The reactions with the viewer's own one added or taken back. */
export function withReaction(
	groups: ReactionGroup[],
	{ emote, reacted }: OwnReaction
): ReactionGroup[] {
	const found = groups.find((g) => g.emote.id === emote.id);
	if (!found) {
		return reacted
			? [...groups, { count: 1, emote, mine: true, reactors: ["You"] }]
			: groups;
	}
	if (found.mine === reacted) {
		return groups;
	}
	const count = found.count + (reacted ? 1 : -1);
	return groups.flatMap((g) => {
		if (g !== found) {
			return [g];
		}
		return count > 0 ? [{ ...g, count, mine: reacted }] : [];
	});
}

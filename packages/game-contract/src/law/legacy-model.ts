// The tokens for the target's model and size (titantf/titan#358), always about
// the other player: `model;*bot_soldier_boss` (`*` a part of the path, `#`
// case-sensitive) and `scale;1.5;m` (`e|m|l`: equal, at least, at most).
import type { LawTargetFilter } from "./filter-schema";
import {
	parseCompare,
	parseMatchMarkers,
	stripSideSuffixes,
} from "./legacy-tokens";

interface ModelContext {
	args: string[];
	not: boolean;
	state: { target: Pick<LawTargetFilter, "model" | "modelScale"> };
}

export function modelArg({ args, not, state }: ModelContext): boolean {
	const { caseSensitive, match, text } = parseMatchMarkers(
		stripSideSuffixes(args[0])
	);
	if (!text || not) {
		return false;
	}
	state.target.model = { caseSensitive, match, value: text };
	return true;
}

export function scaleArg({ args, not, state }: ModelContext): boolean {
	const scale = parseCompare(args[0], stripSideSuffixes(args[1]));
	if (!scale || not) {
		return false;
	}
	state.target.modelScale = scale;
	return true;
}

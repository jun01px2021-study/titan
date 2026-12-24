// The parts of a look in words, for its rows and its messages (#1783).
import { FLAIR_KIND_LABEL } from "@hype/contracts/flair-catalog";
import type { ThemeCover } from "@hype/contracts/flair-themes";
import type { ThemeLookPart } from "@hype/contracts/theme-designs";

/** The kinds in the order of the Extras tab. */
export const EXTRA_KINDS: readonly ThemeCover[] = [
	"frame",
	"backdrop",
	"nameplate",
	"banner",
	"nameStyle",
	"effect",
];

const partLabel = (part: ThemeLookPart): string =>
	part === "scene" ? "Scene" : FLAIR_KIND_LABEL[part];

/** What a save left out, or nothing. */
export const droppedLine = (
	dropped: readonly ThemeLookPart[]
): string | undefined =>
	dropped.length > 0
		? `Left out, because you do not own it: ${dropped.map(partLabel).join(", ")}.`
		: undefined;

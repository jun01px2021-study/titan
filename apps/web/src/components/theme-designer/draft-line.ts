// What the designer (#1783) says next to a design's name.
import type { ThemeLook } from "@hype/contracts/theme-look";

import { sameLook } from "./design-model";
import type { DraftState } from "./draft-keeper";

/** "Saved", "Draft kept" and what is between them. */
export function draftLine(
	{ look, saved }: { look: ThemeLook; saved: ThemeLook | null },
	state: DraftState | null
): string {
	if (state === "waiting") {
		return "Keeping...";
	}
	if (state === "failed") {
		return "Not kept. Trying again";
	}
	if (state === "refused") {
		return "Not kept";
	}
	if (saved && sameLook(look, saved)) {
		return "Saved";
	}
	return saved || state === "kept" ? "Draft kept" : "Not saved yet";
}

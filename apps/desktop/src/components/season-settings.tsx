// The Seasonal effects rows of Settings (pages/settings.tsx): what the switch
// does and which season is on now, and a Preview of any season in the title
// bar, as in Backstage's Appearance settings.
import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useState } from "react";

import { useLiteMode } from "../lib/lite";
import { SEASONS, type SeasonId, seasonOn } from "../lib/season";
import { previewSeason, useSeasonalEffects } from "../lib/season-effects";

const OPTIONS = SEASONS.map(({ id, label }) => ({ label, value: id }));

/** The switch's description: the season now, or why nothing falls. */
export function SeasonNote() {
	const { on } = useLiteMode();
	const { reducedMotion } = useSeasonalEffects();
	if (on) {
		return "Nothing falls in low performance mode.";
	}
	if (reducedMotion) {
		return "Nothing falls while your system asks for reduced motion.";
	}
	const now = seasonOn(new Date());
	const today = now ? `Now: ${now.label}.` : "No holiday right now.";
	return `Snow at Christmas and more on other holidays, falling in the title bar. ${today}`;
}

export function SeasonPreview({ id }: { id: string }) {
	const { preview, reducedMotion } = useSeasonalEffects();
	const [season, setSeason] = useState<SeasonId>(
		() => seasonOn(new Date())?.id ?? "christmas"
	);
	return (
		<>
			<OptionSelect
				className="w-44"
				id={id}
				onValueChange={setSeason}
				options={OPTIONS}
				value={season}
			/>
			<Button
				disabled={reducedMotion || preview !== null}
				onClick={() => previewSeason(season)}
				variant="outline"
			>
				{preview ? "Previewing…" : "Preview"}
			</Button>
		</>
	);
}

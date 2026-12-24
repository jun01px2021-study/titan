"use client";

import { Switch } from "@hype/ui/components/switch";

import { useSetSiteChoice } from "@/components/site/site-choice-sync";
import { useSeason, useSnowSetting } from "@/hooks/use-seasonal-theme";

/** The off switch the winter chapter talks about, while snow can fall. */
export function LegendsSnow() {
	return useSeason() === "christmas" ? <SnowSwitch /> : null;
}

function SnowSwitch() {
	const [enabled] = useSnowSetting();
	const setChoice = useSetSiteChoice();
	return (
		<div className="rotl-snow">
			<Switch
				aria-label="Snow"
				checked={enabled}
				onCheckedChange={(on) => setChoice("siteSnow", on)}
			/>
			<span>Snow</span>
		</div>
	);
}

"use client";

import { type AgeBracket, isAdult, isMinor } from "@hype/contracts/age";

import { SettingRow, SettingsCard } from "@/components/core/setting-controls";
import { useMe } from "@/hooks/use-me";

function answerText(bracket: AgeBracket | null): string {
	if (isAdult(bracket)) {
		return "Confirmed, on titan.tf and in game";
	}
	return isMinor(bracket) ? "You said you're under 18" : "Not answered yet";
}

/** Settings > General: the player's stored 18+ answer. Read only, an answer is final. */
export function AgeCard() {
	const { data: me } = useMe();
	return (
		<SettingsCard id="age" title="Age">
			<SettingRow
				description="Games of chance, chests and card payments are for players aged 18 and older. We ask once, before the first of them."
				id="setting-age"
				label="18 or older"
			>
				<span className="text-sm">{answerText(me?.age?.bracket ?? null)}</span>
			</SettingRow>
		</SettingsCard>
	);
}

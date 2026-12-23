"use client";

import { ArcadeAdultCard } from "./arcade-adult-card";
import { useAgeAnswered } from "./use-age-answered";

/** The 18+ question on the Arcade landing, under the title and in line with it. */
export function ArcadeConfirmCard() {
	return (
		<ArcadeAdultCard
			className="justify-start py-0"
			onAnswered={useAgeAnswered()}
		/>
	);
}

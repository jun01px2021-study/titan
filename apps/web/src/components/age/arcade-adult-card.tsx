"use client";

import type { AgeStatus } from "@hype/contracts/age";
import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { cn } from "@hype/ui/lib/utils";

import { AdultGateBody } from "./adult-gate";

/** The 18+ question as a card: instead of a game of chance (arcade-age-gate.tsx) or on the Arcade (arcade-confirm-card.tsx). */
export function ArcadeAdultCard({
	className,
	onAnswered,
}: {
	className?: string;
	onAnswered: (age: AgeStatus) => void;
}) {
	return (
		<div className={cn("flex justify-center py-6", className)}>
			<Card className="w-full max-w-lg">
				<CardHeader>
					<CardTitle>Confirm you are 18 or older</CardTitle>
				</CardHeader>
				<CardContent>
					<AdultGateBody for="arcade" onAnswered={onAnswered} />
				</CardContent>
			</Card>
		</div>
	);
}

"use client";

import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";

import { BadgeTrigger } from "@/components/badges/badge-trigger";
import { LevelBadge3D } from "@/components/badges-3d/badge-3d-kinds";
import { LevelNum } from "@/components/core/num";
import {
	badgeLabel,
	type LevelKind,
} from "@/components/progression/level-badge";
import {
	type PlayerLevel,
	usePlayerLevels,
} from "@/components/progression/player-levels";

/** What each badge is of, under it. */
const NAMES: Record<LevelKind, string> = {
	cards: "Cards",
	career: "Career",
	items: "Items",
	pass: "Battle pass",
	season: "Season",
};

/** The badge's size on the card (px): large enough to show it in 3D. */
const SIZE = 56;

const whole = (level: number) => Math.max(1, Math.floor(level) || 1);

function BadgeCell({ l }: { l: PlayerLevel }) {
	const level = whole(l.level);
	return (
		<span className="flex flex-col items-center gap-1 text-center">
			<LevelBadge3D
				calm
				complete={l.complete}
				kind={l.kind}
				level={level}
				size={SIZE}
			/>
			<span className="text-muted-foreground text-xs leading-4">
				{l.kind === "season" && l.season ? `Season ${l.season}` : NAMES[l.kind]}
				<span className="block font-semibold text-foreground tabular-nums">
					Lv <LevelNum value={level} />
				</span>
			</span>
		</span>
	);
}

/**
 * Profile column: the player's badges large and in 3D (#450), the career,
 * season, battle pass and collector ones. Career and season open the badge
 * window (#773) on their family. Every medal earned is in the Medals card
 * under it (profile-medals-card.tsx), with the owner's link to all of them.
 * Shares the header chips' read, so it costs no extra request.
 */
export function ProfileBadgesCard({
	career,
	name,
	rebirths,
	steamId,
}: {
	career: number;
	name: string;
	rebirths?: number;
	steamId: string;
}) {
	const levels = usePlayerLevels({ career, rebirths, steamId });
	const careerLevel = levels.find((l) => l.kind === "career");
	const seasonLevel = levels.find((l) => l.kind === "season");
	const request = {
		career: careerLevel?.level,
		name,
		rebirths: careerLevel?.rebirths,
		season: seasonLevel?.level,
		steamId,
	};
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Badges</CardTitle>
			</CardHeader>
			<CardContent>
				<ul aria-label="Badges" className="grid grid-cols-3 gap-x-2 gap-y-3">
					{levels.map((l) => {
						const title = badgeLabel(
							l.kind,
							whole(l.level),
							Boolean(l.complete)
						);
						return (
							<li className="flex justify-center" key={l.kind} title={title}>
								{l.kind === "career" || l.kind === "season" ? (
									<BadgeTrigger
										className="inline-flex"
										request={{ ...request, family: l.kind }}
									>
										<BadgeCell l={l} />
									</BadgeTrigger>
								) : (
									<BadgeCell l={l} />
								)}
							</li>
						);
					})}
				</ul>
			</CardContent>
		</Card>
	);
}

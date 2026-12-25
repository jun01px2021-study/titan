"use client";

// The live preview of the Titan+ In-game card (Loadout, Website part).
// "Screen": your join message, the chat line with your tag, the level HUD and
// the target HUD in your colour, as the Titan plugins print them
// (components/tf2-scene/screen/lines.ts). "Trail": your merc running with
// your Titan+ trail (components/tf2-scene/merc). It turns to the trail when a
// trail setting changes.
import { hudStatusText } from "@hype/contracts/player-setting-types";
import type { PlayerSettingsResponse } from "@hype/contracts/player-settings";
import { useEffect, useRef, useState } from "react";

import { LazyMercScene } from "@/components/tf2-scene/merc/lazy-merc-scene";
import type { TrailType } from "@/components/tf2-scene/merc/trail";
import {
	hudColor,
	joinMessageRuns,
	levelHudLines,
	SHOWN_PREFIXES,
	sayLineRuns,
	type Team,
	targetHudColor,
	targetHudLines,
	teamTag,
} from "@/components/tf2-scene/screen/lines";
import { TeamToggle } from "@/components/tf2-scene/screen/team-toggle";
import { Tf2Screen } from "@/components/tf2-scene/screen/tf2-screen";
import { useLook } from "@/hooks/use-look";
import { accentTeam } from "@/lib/accent";
import { optionLabel } from "@/lib/player-settings";

export interface InGamePlayer {
	level: number;
	name: string;
	plus: boolean;
	/** XP for the level HUD bar, when known. */
	score: number | null;
	/** The profile status line, shown in the target HUD. */
	status: string;
}

const HUD_COLOUR = /^([0-9a-f]{6})([0-9a-f]{2})?$/i;

const VIEWS = [
	{ id: "screen", label: "Chat and HUD" },
	{ id: "trail", label: "Trail" },
] as const;

export function InGamePreview({
	player,
	values,
}: {
	player: InGamePlayer;
	values: PlayerSettingsResponse["values"];
}) {
	const { look } = useLook();
	// Until the player picks a team, the team of their accent (#463).
	const [picked, setTeam] = useState<Team | null>(null);
	const team = picked ?? accentTeam(look.accent);
	const [view, setView] = useState<"screen" | "trail">("screen");
	const trailType = Number(values.trailType) as TrailType;
	const trailColor = String(values.trailColor);
	const trailKey = `${trailType}:${trailColor}`;
	const lastTrail = useRef(trailKey);
	useEffect(() => {
		if (lastTrail.current !== trailKey) {
			lastTrail.current = trailKey;
			setView("trail");
		}
	}, [trailKey]);
	const prefix = Number(values.chatPrefix);
	// RRGGBBAA: the level HUD keeps its own opacity, the target HUD takes AA.
	const [, rgb = "", alpha = ""] =
		HUD_COLOUR.exec(String(values.targetHudColor)) ?? [];
	const color = hudColor(player.plus, rgb);
	const opacity =
		player.plus && alpha ? Number.parseInt(alpha, 16) / 255 : undefined;
	const shared = {
		color: String(values.customTitleColor),
		tag: String(values.customTitle),
	};
	const own =
		team === "red"
			? {
					color: String(values.customTitleRedColor),
					tag: String(values.customTitleRed),
				}
			: {
					color: String(values.customTitleBluColor),
					tag: String(values.customTitleBlu),
				};
	const chatPlayer = {
		customTag: shared.tag,
		customTagColor: shared.color,
		level: player.level,
		name: player.name,
		plus: player.plus,
		prefix,
		prefixColor: String(values.chatPrefixColor),
		rainbowMessage: Boolean(values.chatRainbowMessage),
		rainbowName: Boolean(values.chatRainbowName),
		rainbowTag: Boolean(values.chatRainbowTag),
		team,
	};
	const join = player.plus
		? joinMessageRuns(chatPlayer, String(values.joinMessage))
		: [];
	const chat = sayLineRuns(
		player.plus ? { ...chatPlayer, ...teamTag(shared, own) } : chatPlayer,
		"gg"
	);
	const level =
		player.score === null
			? []
			: levelHudLines({
					level: player.level,
					mode: Number(values.levelHud),
					percent: Boolean(values.levelHudPercent),
					plus: player.plus,
					score: player.score,
				});
	const target = values.targetHud
		? targetHudLines({
				hudStatus: player.plus
					? hudStatusText(Number(values.targetHudStatus))
					: "",
				level: player.level,
				status: player.status,
			})
		: [];
	return (
		<div className="space-y-2">
			{/* biome-ignore lint/a11y/useSemanticElements: two toggle buttons, not a form field */}
			<div
				aria-label="Preview"
				className="flex gap-1 rounded-lg bg-muted p-1"
				role="group"
			>
				{VIEWS.map((option) => (
					<button
						aria-pressed={view === option.id}
						className="h-7 flex-1 rounded-md font-medium text-muted-foreground text-xs aria-pressed:bg-background aria-pressed:text-foreground"
						key={option.id}
						onClick={() => setView(option.id)}
						type="button"
					>
						{option.label}
					</button>
				))}
			</div>
			{view === "screen" ? (
				<Tf2Screen
					chat={join.length > 0 ? [join, chat] : [chat]}
					label="In-game preview: your chat lines, level HUD and target HUD"
					levelHud={{ color, lines: level }}
					targetHud={{
						color: targetHudColor(player.plus, rgb),
						lines: target,
						opacity,
					}}
				/>
			) : (
				<LazyMercScene
					team={team}
					trail={{ color: trailColor, type: trailType }}
				/>
			)}
			<div className="flex flex-wrap items-center justify-between gap-2">
				<p className="text-muted-foreground text-xs">
					{view === "screen"
						? "Top left is your level HUD. Teammates aiming at you see the middle text."
						: "Your trail as everyone on the server sees it. It lasts 3 seconds."}
				</p>
				<TeamToggle onChange={setTeam} team={team} />
			</div>
			{SHOWN_PREFIXES.has(prefix) ? null : (
				<p className="text-muted-foreground text-xs">
					Your {optionLabel("chatPrefix", prefix)} prefix is left out here: it
					comes from live game stats.
				</p>
			)}
		</div>
	);
}

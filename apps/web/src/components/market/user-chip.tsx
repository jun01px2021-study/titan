"use client";

import { cn } from "@hype/ui/lib/utils";

import { PlayerLevel } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { ReadFlairName } from "@/components/player/read-flair-name";
import { PlayerLink } from "@/components/social/profile-hover";
import type { MarketUser } from "./types";

export function avatarSrc(avatar: string | undefined): string | undefined {
	if (!avatar) {
		return;
	}
	return avatar.startsWith("http") || avatar.startsWith("/")
		? avatar
		: undefined;
}

export function UserChip({
	user,
	size = "sm",
	className,
}: {
	user: MarketUser;
	size?: "sm" | "default";
	className?: string;
}) {
	const chip = cn("inline-flex min-w-0 items-center gap-1.5", className);
	const face = (
		<>
			<PlayerPicture
				className={size === "sm" ? "size-5" : "size-8"}
				player={{ ...user, avatar: avatarSrc(user.avatar) }}
			/>
			<ReadFlairName
				className="truncate"
				nameColor={user.nameColor}
				steamId={user.steamId}
			>
				{user.name}
			</ReadFlairName>
			<PlayerLevel
				marks={size === "sm" ? "icon" : true}
				steamId={user.steamId}
			/>
		</>
	);
	return user.steamId ? (
		<PlayerLink className={cn(chip, "hover:underline")} steamId={user.steamId}>
			{face}
		</PlayerLink>
	) : (
		<span className={chip}>{face}</span>
	);
}

// Who made a loadout: their avatar and name, linking to their profile when
// their Steam account is known. A maker whose account is gone has no chip.

import { cn } from "@hype/ui/lib/utils";
import Link from "next/link";

import { profileHref, UserAvatar } from "@/components/core/user-chip";
import { PlayerLevel } from "@/components/player/player-level";

import type { LoadoutSummary } from "./loadout-queries";

const CHIP = "inline-flex min-w-0 items-center gap-1.5";

export function OwnerChip({
	className,
	level = true,
	owner,
}: {
	className?: string;
	/** False on a narrow card, where the level and marks leave the name no room. */
	level?: boolean;
	owner: LoadoutSummary["owner"];
}) {
	if (owner.name === null) {
		return null;
	}
	const face = (
		<>
			<UserAvatar
				className="size-6"
				user={{
					avatar: owner.avatar,
					name: owner.name,
					...(owner.steamId ? { steamId: owner.steamId } : {}),
				}}
			/>
			<span className="truncate font-medium text-sm">{owner.name}</span>
			{level ? <PlayerLevel steamId={owner.steamId} /> : null}
		</>
	);
	return owner.steamId ? (
		<Link
			className={cn(CHIP, "hover:underline", className)}
			href={profileHref(owner.steamId)}
			prefetch={false}
		>
			{face}
		</Link>
	) : (
		<span className={cn(CHIP, className)}>{face}</span>
	);
}

import { plainPlayerName } from "@hype/contracts/colour-codes";
import { Avatar, AvatarImage } from "@hype/ui/components/avatar";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { ClassAvatarFallback } from "@/components/core/class-avatar";
import { PlayerLink } from "@/components/social/profile-hover";
import { smallAvatar } from "@/lib/avatar";

/** The staff page of a player. */
export const staffPlayerHref = (id: string) => `/admin/users/${id}` as Route;

/**
 * A player in a staff list: face, name, one quiet line under it (SteamID,
 * username, or what they did). Links to the player's staff page when `id` is given.
 * With `steamId` as well, the face and the name open the player's profile
 * card like everywhere else on the site (#1071): on hover or keyboard focus,
 * and on a phone a tap on the face opens it as a bottom sheet (a tap on the
 * name still goes to the staff page, a long press opens the sheet).
 */
export function Person({
	name,
	avatar,
	id,
	steamId,
	sub,
	size = "md",
	className,
}: {
	name: string;
	avatar?: string | null;
	/** User id; makes the name a link to /admin/users/:id. */
	id?: string | null;
	/** With `id`: the face and the name open the player's profile card. */
	steamId?: string | null;
	sub?: ReactNode;
	size?: "sm" | "md";
	className?: string;
}) {
	// Some players keep chat colour tags (`<#ef8141>`) in their Steam name.
	const shown = plainPlayerName(name) || name;
	const face = (
		<Avatar className={size === "sm" ? "size-6" : "size-9"}>
			<AvatarImage alt="" src={smallAvatar(avatar)} />
			<ClassAvatarFallback seed={shown} />
		</Avatar>
	);
	const text = (
		<span className="min-w-0">
			<span className="block truncate font-medium group-hover/person:underline">
				{shown}
			</span>
			{sub ? (
				<span className="block truncate text-muted-foreground text-xs tabular-nums">
					{sub}
				</span>
			) : null}
		</span>
	);
	const classes = cn(
		"group/person flex min-w-0 max-w-64 items-center gap-2.5",
		className
	);
	if (id && steamId) {
		const href = staffPlayerHref(id);
		return (
			<span className={classes}>
				<PlayerLink
					aria-hidden="true"
					className="shrink-0 rounded-full"
					href={href}
					steamId={steamId}
					tabIndex={-1}
					tapOpensCard
				>
					{face}
				</PlayerLink>
				<PlayerLink className="min-w-0" href={href} steamId={steamId}>
					{text}
				</PlayerLink>
			</span>
		);
	}
	return id ? (
		<Link className={classes} href={staffPlayerHref(id)}>
			{face}
			{text}
		</Link>
	) : (
		<span className={classes}>
			{face}
			{text}
		</span>
	);
}

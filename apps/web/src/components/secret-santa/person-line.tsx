"use client";

import type { SantaPerson } from "@hype/contracts/secret-santa";
import type { Route } from "next";
import Link from "next/link";

import { PlayerPicture } from "@/components/player/player-picture";
import { ReadFlairName } from "@/components/player/read-flair-name";
import { PlayerBadges } from "@/components/player/row-badges";
import { steamIdOfHref } from "@/lib/profile-href";

/** A named player: avatar, name, and the profile link when it is public. */
export function PersonLine({
	person,
	className,
}: {
	person: SantaPerson;
	className?: string;
}) {
	const steamId = steamIdOfHref(person.profileHref);
	const body = (
		<span className="inline-flex min-w-0 items-center gap-2">
			<PlayerPicture
				className="size-8"
				player={{ avatar: person.avatar, name: person.name, steamId }}
			/>
			<ReadFlairName className="truncate font-bold" steamId={steamId}>
				{person.name}
			</ReadFlairName>
			<PlayerBadges steamId={steamId} />
		</span>
	);
	return person.profileHref ? (
		<Link
			className={`rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring ${className ?? ""}`}
			href={person.profileHref as Route}
			prefetch={false}
		>
			{body}
		</Link>
	) : (
		<span className={className}>{body}</span>
	);
}

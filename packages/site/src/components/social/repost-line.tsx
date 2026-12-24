"use client";

import { plainPlayerName } from "@hype/contracts/colour-codes";
import { Repeat2Icon } from "lucide-react";
import Link from "next/link";
import { useMe } from "@/hooks/use-me";
import { profileHref } from "./author";
import type { FeedPost } from "./types";

/**
 * The line over a post that is in the list because somebody reposted it
 * (#789). It goes as soon as the viewer takes their own repost back.
 */
export function RepostLine({
	post,
	repost,
}: {
	post: FeedPost;
	repost: NonNullable<FeedPost["repost"]>;
}) {
	const { by } = repost;
	const own = useMe().data?.user.id === by.id;
	if (own && post.reposted === false) {
		return null;
	}
	return (
		<div
			className="-mb-1 flex min-h-6 items-center gap-1.5 px-4 pt-3 text-muted-foreground text-xs"
			data-repost-line=""
		>
			<Repeat2Icon aria-hidden="true" className="size-3.5 shrink-0" />
			<Link
				className="min-w-0 truncate hover:underline focus-visible:outline-2 focus-visible:outline-ring"
				href={profileHref(by.steamId)}
			>
				<span className="font-semibold text-foreground">
					{own ? "You" : plainPlayerName(by.name)}
				</span>{" "}
				reposted
			</Link>
		</div>
	);
}

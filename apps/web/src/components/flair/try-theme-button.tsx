"use client";

import { findFlairItem } from "@hype/contracts/flair-catalog";
import { siteItemOfLegacyId } from "@hype/contracts/site-items";
import { Button } from "@hype/ui/components/button";
import { UserRoundIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { useMe } from "@/hooks/use-me";

/**
 * "Try on my profile" (#1616): the viewer's own profile in a theme, before
 * they buy it. Only they see it.
 */
export function TryThemeButton({
	className,
	legacyId,
}: {
	className?: string;
	/** The store item's legacy id, which names its theme. */
	legacyId: number | null;
}) {
	const { data: me } = useMe();
	const ref = siteItemOfLegacyId(legacyId);
	if (
		!(me && ref?.source === "flair" && findFlairItem(ref.id)?.kind === "theme")
	) {
		return null;
	}
	return (
		<Button
			className={className}
			nativeButton={false}
			render={<Link href={`/u/${me.user.steamId}?try=${ref.id}` as Route} />}
			variant="secondary"
		>
			<UserRoundIcon />
			Try on my profile
		</Button>
	);
}

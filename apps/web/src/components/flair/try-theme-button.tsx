"use client";

import { Button } from "@hype/ui/components/button";
import { UserRoundIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ComponentProps } from "react";

import { useMe } from "@/hooks/use-me";

/**
 * "Try on my profile" (#1616): the viewer's own profile in a theme and its
 * whole set, before they buy it. Only they see it. Nothing when signed out.
 */
export function TryThemeButton({
	label = "Try on my profile",
	theme,
	...look
}: Pick<ComponentProps<typeof Button>, "className" | "size"> & {
	label?: string;
	/** The theme's Flair id ("theme-titan"). */
	theme: string;
}) {
	const { data: me } = useMe();
	return me ? (
		<Button
			nativeButton={false}
			render={<Link href={`/u/${me.user.steamId}?try=${theme}` as Route} />}
			variant="secondary"
			{...look}
		>
			<UserRoundIcon />
			{label}
		</Button>
	) : null;
}

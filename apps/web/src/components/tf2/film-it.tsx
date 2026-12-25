"use client";

// "Film it": a loadout goes to Studio's film tab, from every place that shows
// one, and stays among the ones this browser opened last.

import { Button } from "@hype/ui/components/button";
import { ClapperboardIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { filmHref, type LoadoutLink } from "./loadout-link";
import { rememberLoadout } from "./recent-loadouts";

export function FilmIt({
	className,
	disabled = false,
	link,
}: {
	className?: string;
	/** The class wears nothing to film. */
	disabled?: boolean;
	link: LoadoutLink;
}) {
	const face = (
		<>
			<ClapperboardIcon aria-hidden />
			Film it
		</>
	);
	return disabled ? (
		<Button className={className} disabled variant="secondary">
			{face}
		</Button>
	) : (
		<Button
			className={className}
			nativeButton={false}
			render={
				<Link
					href={filmHref(link) as Route}
					onClick={() => rememberLoadout(link)}
					prefetch={false}
				/>
			}
			variant="secondary"
		>
			{face}
		</Button>
	);
}

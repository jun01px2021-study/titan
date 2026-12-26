"use client";

// The page of a loadout that lives in its link (#2031): items somebody tried
// on, signed in or not, and shared without saving them.

import { Button } from "@hype/ui/components/button";
import { PencilIcon, Share2Icon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { FilmIt } from "@/components/tf2/film-it";
import { hasTaunt } from "@/components/tf2/loadout-kit";
import { type LoadoutLink, writeLoadout } from "@/components/tf2/loadout-link";
import {
	loadoutHref,
	loadoutPayload,
	openHref,
} from "@/components/tf2/loadouts/loadout-payload";
import { giveLink } from "@/components/tf2/loadouts/share-link";
import { randomTaunt } from "@/components/tf2/random-slots";
import { useKitCatalog } from "@/components/tf2/use-kit-catalog";
import { useLoadoutTeam } from "@/components/tf2/use-loadout-team";
import { useMe } from "@/hooks/use-me";
import { createLoadout } from "@/lib/tf2/loadouts";

import { linkTitle } from "./asked-link";
import { SaveCopy, WearShared } from "./shared-actions";
import { SharedItems } from "./shared-items";

export function SharedLink({
	from,
	link: asked,
}: {
	/** The saved loadout these items began with. */
	from?: { name: string; slug: string };
	link: LoadoutLink;
}) {
	const { data: me } = useMe();
	const [team, setTeam] = useLoadoutTeam(asked.team);
	const link = { ...asked, team };
	const { catalog } = useKitCatalog(
		link.cls,
		true,
		hasTaunt(link.kit ?? {}) || randomTaunt(link.random)
	);
	const payload = catalog ? loadoutPayload(link, catalog) : null;
	const name = linkTitle(link);
	const backTo = loadoutHref(link);
	return (
		<SharedItems link={link} onTeam={setTeam}>
			{from ? (
				<p className="text-muted-foreground text-sm">
					Changed from{" "}
					<Link
						className="font-medium text-foreground underline"
						href={openHref(from.slug) as Route}
						prefetch={false}
					>
						{from.name}
					</Link>
				</p>
			) : null}
			<div className="flex flex-wrap gap-2">
				<WearShared
					backTo={backTo}
					name={name}
					rows={payload ? [{ name, payload }] : []}
				/>
				<SaveCopy
					backTo={backTo}
					onSave={(items) =>
						createLoadout({ name, payload: items, visibility: "private" })
					}
					payload={payload}
				/>
				<Button
					onClick={() => giveLink({ path: backTo, title: name })}
					variant="secondary"
				>
					<Share2Icon aria-hidden />
					Share
				</Button>
				<FilmIt link={link} />
				{me ? null : (
					<Button
						nativeButton={false}
						render={
							<Link
								href={`/loadout?${writeLoadout(link)}` as Route}
								prefetch={false}
							/>
						}
						variant="secondary"
					>
						<PencilIcon aria-hidden />
						Change items
					</Button>
				)}
			</div>
		</SharedItems>
	);
}

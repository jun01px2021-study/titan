"use client";

// The page of a saved loadout anybody can open by its link (#2031): what it
// is, who made it, and Wear, Save a copy, Share and Film it.

import type { TeamId } from "@hype/tf-stage";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Share2Icon } from "lucide-react";

import { ConfirmButton } from "@/components/core/confirm-button";
import { FilmIt } from "@/components/tf2/film-it";
import {
	openHref,
	payloadLoadout,
} from "@/components/tf2/loadouts/loadout-payload";
import {
	type LoadoutDetail,
	loadoutDetailKey,
	useChangeLoadout,
} from "@/components/tf2/loadouts/loadout-queries";
import { OwnerChip } from "@/components/tf2/loadouts/owner-chip";
import { SaveToggle } from "@/components/tf2/loadouts/save-toggle";
import { giveLink } from "@/components/tf2/loadouts/share-link";
import { useLoadoutTeam } from "@/components/tf2/use-loadout-team";
import { useMe } from "@/hooks/use-me";
import { forkLoadout, getLoadout } from "@/lib/tf2/loadouts";

import { SaveCopy, WearShared } from "./shared-actions";
import { SharedItems } from "./shared-items";

/** A private one of the viewer's own asks first: its link opens for nobody
 * else yet. */
function ShareLoadout({
	loadout: { name, slug, visibility },
}: {
	loadout: LoadoutDetail;
}) {
	const change = useChangeLoadout(slug);
	const give = () => giveLink({ path: openHref(slug), title: name });
	const face = (
		<>
			<Share2Icon aria-hidden />
			Share
		</>
	);
	return visibility === "private" ? (
		<ConfirmButton
			busy={change.isPending}
			confirmLabel="Share"
			description="Only you can open it now. Once shared, anyone with the link can."
			label={`Share ${name}`}
			onConfirm={() =>
				change.mutate({ visibility: "unlisted" }, { onSuccess: give })
			}
			size="default"
			title={`Share ${name}?`}
			variant="secondary"
		>
			{face}
		</ConfirmButton>
	) : (
		<Button onClick={give} variant="secondary">
			{face}
		</Button>
	);
}

export function SharedLoadout({
	initial,
	team: asked,
}: {
	/** As the server read it for this viewer. */
	initial: LoadoutDetail;
	/** The team in the link. */
	team?: TeamId;
}) {
	const { slug } = initial;
	const { data: me } = useMe();
	const { data: loadout } = useQuery({
		initialData: initial,
		queryFn: () => getLoadout(slug),
		queryKey: loadoutDetailKey(slug),
		retry: false,
		staleTime: 30_000,
	});
	const [team, setTeam] = useLoadoutTeam(asked);
	const { name, owner, payload } = loadout;
	const mine = owner.id === me?.user.id;
	const backTo = openHref(slug);
	const link = { ...payloadLoadout(payload, name), team };
	return (
		<SharedItems link={link} onTeam={setTeam}>
			<div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
				{mine || owner.name === null ? null : (
					<span className="text-muted-foreground text-sm">Made by</span>
				)}
				{mine ? (
					<span className="text-muted-foreground text-sm">
						You made this loadout.
					</span>
				) : (
					<>
						<OwnerChip owner={owner} />
						<SaveToggle
							backTo={backTo}
							className="ml-auto"
							count={loadout.saveCount}
							name={name}
							saved={loadout.savedByMe}
							slug={slug}
							viewer={me ? "signed-in" : "signed-out"}
						/>
					</>
				)}
			</div>
			<div className="flex flex-wrap gap-2">
				<WearShared backTo={backTo} mine={mine} name={name} rows={[loadout]} />
				{mine ? null : (
					<SaveCopy
						backTo={backTo}
						onSave={() => forkLoadout(slug, { visibility: "private" })}
						payload={payload}
					/>
				)}
				<ShareLoadout loadout={loadout} />
				<FilmIt link={link} />
			</div>
		</SharedItems>
	);
}

"use client";

import type { InterestedState } from "@hype/contracts/interested";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useState } from "react";

import { PlayerPicture } from "@/components/player/player-picture";
import { ReadFlairName } from "@/components/player/read-flair-name";
import { PlayerBadges } from "@/components/player/row-badges";
import { PlayerLink } from "@/components/social/profile-hover";

import { countLine, unnamedLine } from "./interested-model";

/** Faces beside the count; the list has everybody. */
const FACES = 5;

/**
 * How many are interested, with the faces of those whose profile is public. A
 * press lists them: a dialog on a desktop, a drawer on a phone.
 */
export function InterestedPeople({ state }: { state: InterestedState }) {
	const [open, setOpen] = useState(false);
	const { people } = state;
	const unnamed = unnamedLine(state);
	if (state.count === 0) {
		return <p className="font-semibold">{countLine(state)}</p>;
	}
	return (
		<>
			<button
				aria-label={`${countLine(state)}. Show who`}
				className="-mx-2 flex min-h-11 items-center gap-2 rounded-lg px-2 text-left font-semibold outline-none hover:bg-tint focus-visible:ring-3 focus-visible:ring-ring"
				onClick={() => setOpen(true)}
				type="button"
			>
				{people.length > 0 ? (
					<span aria-hidden="true" className="flex pl-1.5">
						{people.slice(0, FACES).map((player) => (
							<PlayerPicture
								className="-ml-1.5"
								key={player.steamId}
								player={player}
								size="sm"
							/>
						))}
					</span>
				) : null}
				<span className="tabular-nums">{countLine(state)}</span>
			</button>
			<Dialog onOpenChange={setOpen} open={open}>
				<DialogContent className="max-md:max-h-[50dvh]">
					<DialogHeader>
						<DialogTitle>Interested in {state.title}</DialogTitle>
						<DialogDescription>
							Players with a private profile are counted, not named.
						</DialogDescription>
					</DialogHeader>
					{people.length > 0 ? (
						<ul className="grid grid-cols-1">
							{people.map((player) => (
								<li key={player.steamId}>
									<PlayerLink
										className="flex min-h-11 items-center gap-3 rounded-lg px-2 font-medium hover:bg-tint"
										steamId={player.steamId}
									>
										<PlayerPicture player={player} size="sm" />
										<ReadFlairName
											className="min-w-0 truncate"
											steamId={player.steamId}
										>
											{player.name}
										</ReadFlairName>
										<PlayerBadges steamId={player.steamId} />
									</PlayerLink>
								</li>
							))}
						</ul>
					) : null}
					{unnamed ? <p className="text-muted-foreground">{unnamed}</p> : null}
				</DialogContent>
			</Dialog>
		</>
	);
}

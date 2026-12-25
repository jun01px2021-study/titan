"use client";

// My loadouts: the ones the viewer made, then the ones they saved from other
// players. A list with nothing in it is not drawn; with both empty the page
// is one line and the way to the builder. While either list loads, Skullet
// draws the viewer's own cards unseen and shows their skeleton. The sheet of
// the loadout page shows those of one class, with its own Wear on each card.

import type { TfClass } from "@hype/tf-stage";
import type { ReactNode } from "react";

import { useMe } from "@/hooks/use-me";

import { LoadoutCard } from "./loadout-card";
import {
	LoadoutGrid,
	type LoadoutListQuery,
	LoadoutWall,
	NoLoadouts,
} from "./loadout-grid";
import {
	type LoadoutSummary,
	pageItems,
	useActiveLoadouts,
	useMyLoadouts,
	useSavedLoadouts,
} from "./loadout-queries";
import { MINE_HREF } from "./loadout-views";
import { MyLoadoutCard } from "./my-loadout-card";

const MADE_TITLE = "Made by you";

function ShelfTitle({ children }: { children: string }) {
	return (
		<h2 className="font-display font-extrabold text-xl uppercase leading-none">
			{children}
		</h2>
	);
}

function Shelf({
	card,
	errorTitle,
	query,
	rows,
	title,
}: {
	card: (row: LoadoutSummary) => ReactNode;
	errorTitle: string;
	query: LoadoutListQuery;
	rows: readonly LoadoutSummary[];
	title: string;
}) {
	if (!query.error && rows.length === 0) {
		return null;
	}
	return (
		<section aria-label={title} className="space-y-3">
			<ShelfTitle>{title}</ShelfTitle>
			<LoadoutGrid
				card={card}
				empty={null}
				errorTitle={errorTitle}
				query={query}
				rows={rows}
			/>
		</section>
	);
}

/** What "Use in game" does, or that it does nothing right now. */
function WearNote() {
	const { data } = useActiveLoadouts();
	return (
		<p className="text-pretty text-muted-foreground text-sm">
			{data?.enabled === false
				? "Loadouts are off on our servers right now. What you picked is kept."
				: "Use one per class on Titan servers. They are looks, never Titan items. Empty slots keep your own items."}
		</p>
	);
}

export function MyLoadouts({
	backTo = MINE_HREF,
	cls = null,
	empty = <NoLoadouts title="No loadouts yet" />,
	wearFor,
}: {
	/** Where Steam sign-in returns to. */
	backTo?: string;
	/** Null shows every class. */
	cls?: TfClass | null;
	empty?: ReactNode;
	/** The button that puts a loadout on, where the page has a class to dress. */
	wearFor?: (row: LoadoutSummary) => ReactNode;
}) {
	const { data: me } = useMe();
	const mine = useMyLoadouts(cls);
	const saved = useSavedLoadouts(true, cls);
	const made = pageItems(mine.data);
	const kept = pageItems(saved.data);

	if (mine.isPending || saved.isPending) {
		return (
			<LoadoutWall
				card={(row) => <MyLoadoutCard row={row} wear={wearFor?.(row)} />}
				count={4}
				heading={<ShelfTitle>{MADE_TITLE}</ShelfTitle>}
				query={null}
				rows={null}
			/>
		);
	}
	const failed = Boolean(mine.error || saved.error);
	if (!failed && made.length === 0 && kept.length === 0) {
		return empty;
	}
	return (
		<div className="space-y-8">
			{made.length > 0 && !wearFor ? <WearNote /> : null}
			<Shelf
				card={(row) => <MyLoadoutCard row={row} wear={wearFor?.(row)} />}
				errorTitle="Couldn't load your loadouts"
				query={mine}
				rows={made}
				title={MADE_TITLE}
			/>
			<Shelf
				card={(row) => (
					<LoadoutCard
						backTo={backTo}
						row={row}
						saved
						viewerId={me?.user.id}
						wear={wearFor?.(row)}
					/>
				)}
				errorTitle="Couldn't load your saved loadouts"
				query={saved}
				rows={kept}
				title="Saved"
			/>
		</div>
	);
}

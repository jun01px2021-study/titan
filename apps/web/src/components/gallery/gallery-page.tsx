"use client";

import { Num } from "@/components/core/num";

import type { GalleryTab } from "./gallery-hero";
import { GalleryView } from "./gallery-view";
import { WallSubmit } from "./submit/wall-submit";
import type { GalleryOrder, GallerySet, GallerySetId } from "./types";

const MONTH_YEAR = new Intl.DateTimeFormat("en-US", {
	month: "long",
	timeZone: "UTC",
	year: "numeric",
});

/** The words of each wall (the old weare.titan.tf and history.titan.tf). */
const WALLS: Record<
	GallerySetId,
	{ order: GalleryOrder; title: string; varied: boolean }
> = {
	history: { order: "newest", title: "Titan history", varied: false },
	weare: { order: "shuffle", title: "We are Titan", varied: true },
};

/**
 * One of the two picture walls with its words: "We are Titan" (screenshots
 * and artwork from the community, the old weare.titan.tf) or "Titan history"
 * (screenshots from the making of the site and servers, history.titan.tf).
 */
export function GalleryPage({
	set,
	tabs,
	base,
	initialPhoto,
	seed,
	submitHref,
	loading,
	onLoadMore,
}: {
	set: GallerySet;
	tabs: GalleryTab[];
	base: string;
	initialPhoto?: string;
	seed?: number;
	/**
	 * Our Discord, where players send their own pictures while they cannot do
	 * it on the page (see `WallSubmit`). Left out: the wall takes none.
	 */
	submitHref?: string;
	/** The rest of the wall is being read. */
	loading?: boolean;
	onLoadMore?: () => void;
}) {
	const wall = WALLS[set.id];
	const span =
		set.from && set.to
			? `${MONTH_YEAR.format(new Date(set.from))} to ${MONTH_YEAR.format(new Date(set.to))}`
			: null;
	return (
		<GalleryView
			base={base}
			defaultOrder={wall.order}
			description={
				set.id === "weare" ? (
					<>
						<p>
							<Num value={set.total} /> screenshots and artwork from our
							community{span ? `, ${span}` : ""}.
						</p>
						{submitHref ? <WallSubmit discordHref={submitHref} /> : null}
					</>
				) : (
					<p>
						<Num value={set.total} /> screenshots from the making of Titan: old
						versions of the site, the shop, the servers. The dates are when each
						picture was added, not when it was taken.
					</p>
				)
			}
			initialPhoto={initialPhoto}
			loading={loading}
			montage={set.total > 0 ? `${base}/${set.id}/montage.webp` : undefined}
			onLoadMore={onLoadMore}
			seed={seed}
			set={set}
			tabs={tabs}
			title={wall.title}
			varied={wall.varied}
		/>
	);
}

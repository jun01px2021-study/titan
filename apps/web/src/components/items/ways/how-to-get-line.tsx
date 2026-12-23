"use client";

// How to get an item in one short line, for the item popover (#1622): the
// best way now, or how it was given out once, and a link to the rest on the
// item's catalog page.
import {
	CATALOG_STATUS_LABEL,
	catalogHref,
} from "@hype/contracts/item-catalog";
import type { HowToGet } from "@hype/contracts/item-catalog-schemas";
import type { Route } from "next";
import Link from "next/link";

import { itemPreviewHandle } from "../preview/handle";
import { SOURCE_ICON, WayName, WayPrice, wayNote } from "./way-text";

// The popover is TF2's dark panel in both site themes.
const LINK =
	"rounded-sm text-[#ebe2ca] underline decoration-[#ebe2ca]/40 underline-offset-2 hover:decoration-current focus-visible:outline-2 focus-visible:outline-[#99ccff] focus-visible:outline-offset-1";

const closePopover = () => {
	if (itemPreviewHandle.isOpen) {
		itemPreviewHandle.close();
	}
};

export function HowToGetLine({
	howToGet: { more, status, way },
	item,
}: {
	howToGet: HowToGet;
	item: { id: string; name: string };
}) {
	const Icon = way ? SOURCE_ICON[way.source] : null;
	const note = way ? wayNote(way) : "";
	return (
		<div className="item-tip-extra">
			{status === "now" ? (
				<span className="sr-only">How to get it: </span>
			) : (
				<p>{CATALOG_STATUS_LABEL[status]}</p>
			)}
			{way ? (
				<p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-[#ebe2ca]">
					{Icon ? <Icon aria-hidden className="size-3.5 shrink-0" /> : null}
					<WayName className={LINK} onLeave={closePopover} way={way} />
					<WayPrice way={way} />
					{note ? <span className="opacity-75">{note}</span> : null}
					{more > 0 ? (
						<Link
							className={LINK}
							href={catalogHref(item) as Route}
							onClick={closePopover}
							prefetch={false}
						>
							+{more} more
						</Link>
					) : null}
				</p>
			) : null}
		</div>
	);
}

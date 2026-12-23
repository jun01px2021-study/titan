"use client";

import { type PageHit, pageTargetHref } from "@hype/contracts/page-mentions";
import { useState } from "react";

import { CurrencyText } from "@/components/core/currency-amount";
import { PlainTile } from "@/components/items/plain-tile";
import { PAGE_ICONS } from "@/components/social/page-name";
import { platform } from "@/lib/platform";

import type { PageGroup } from "./use-page-search";

/** The row's picture, in CSS pixels: as big as a player's in the list. */
const PICTURE = 32;

/** A row's look in every list of pages, the one of a player's row. */
const PAGE_ROW =
	"flex min-h-12 w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm outline-none";

/** The item in its frame, the page's own picture, or the icon of its kind. */
function RowPicture({ hit }: { hit: PageHit }) {
	const [broken, setBroken] = useState(false);
	const { image, item } = hit;
	if (item) {
		return (
			<span className="size-8 shrink-0">
				<PlainTile
					item={{
						...item,
						fn: "",
						href: pageTargetHref(hit),
						id: "",
						image: image ?? "",
						name: hit.title,
					}}
					size={PICTURE}
				/>
			</span>
		);
	}
	if (image && !broken) {
		return (
			// biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError is a load event, not a user interaction
			// biome-ignore lint/performance/noImgElement: the launcher has no image loader
			<img
				alt=""
				className="size-8 shrink-0 rounded-md bg-muted object-cover"
				decoding="async"
				height={PICTURE}
				onError={() => setBroken(true)}
				referrerPolicy="no-referrer"
				src={image.startsWith("/") ? `${platform().origin()}${image}` : image}
				width={PICTURE}
			/>
		);
	}
	const Icon = PAGE_ICONS[hit.kind];
	return (
		<span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
			<Icon aria-hidden="true" className="size-4" />
		</span>
	);
}

/** One page: its picture, its name and a line about it. */
function RowBody({ hit }: { hit: PageHit }) {
	return (
		<>
			<RowPicture hit={hit} />
			<span className="flex min-w-0 flex-1 flex-col gap-0.5">
				<span className="truncate font-medium">{hit.title}</span>
				{hit.description ? (
					<span className="truncate text-muted-foreground text-xs">
						<CurrencyText>{hit.description}</CurrencyText>
					</span>
				) : null}
			</span>
		</>
	);
}

const HEADING = "px-2 pt-2 pb-1 font-medium text-muted-foreground text-xs";

/**
 * The pages in the @ picker, after the players: each kind under its name.
 * The text box keeps the focus, so the rows are options, numbered on from
 * the players (`first`).
 */
export function PageOptions({
	active,
	first,
	groups,
	idOf,
	onHover,
	onPick,
}: {
	active: number;
	first: number;
	groups: PageGroup[];
	idOf: (at: number) => string;
	onHover: (at: number) => void;
	onPick: (at: number) => void;
}) {
	let next = first;
	return groups.map((group) => {
		const start = next;
		next += group.items.length;
		const heading = `${idOf(start)}-kind`;
		return (
			// biome-ignore lint/a11y/useSemanticElements: a group of options in a listbox, not form fields
			<div aria-labelledby={heading} key={group.kind} role="group">
				<p className={HEADING} id={heading}>
					{group.title}
				</p>
				{group.items.map((hit, offset) => {
					const at = start + offset;
					return (
						<button
							aria-selected={at === active}
							className={`${PAGE_ROW} aria-selected:bg-accent aria-selected:text-accent-foreground`}
							id={idOf(at)}
							key={hit.ref}
							onClick={() => onPick(at)}
							onPointerMove={() => onHover(at)}
							role="option"
							tabIndex={-1}
							type="button"
						>
							<RowBody hit={hit} />
						</button>
					);
				})}
			</div>
		);
	});
}

/** The same groups as buttons, for a window with its own search field. */
export function PageButtons({
	groups,
	onPick,
}: {
	groups: PageGroup[];
	onPick: (hit: PageHit) => void;
}) {
	return groups.map((group) => (
		<section aria-label={group.title} key={group.kind}>
			<h3 className={HEADING}>{group.title}</h3>
			{group.items.map((hit) => (
				<button
					className={`${PAGE_ROW} hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset`}
					key={hit.ref}
					onClick={() => onPick(hit)}
					type="button"
				>
					<RowBody hit={hit} />
				</button>
			))}
		</section>
	));
}

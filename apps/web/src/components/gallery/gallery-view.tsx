"use client";

import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { useListMemory } from "@hype/ui/hooks/use-list-memory";
import { defineList, oneOf, word } from "@hype/ui/lib/list-memory";
import type { Route } from "next";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Num } from "@/components/core/num";
import { PageContainer } from "@/components/site/page-header";
import { countLabel } from "@/lib/format";
import { nearsEnd, scrollArea, viewTopOf } from "@/lib/scroll-area";

import { GalleryHero, type GalleryTab } from "./gallery-hero";
import { GalleryToolbar } from "./gallery-toolbar";
import { Lightbox } from "./lightbox";
import { PhotoWall } from "./photo-wall";
import type { GalleryImage, GalleryOrder, GallerySet } from "./types";
import { groupByMonth, orderImages, putFirst, yearOf } from "./wall-layout";

const ORDERS: readonly GalleryOrder[] = ["newest", "oldest", "shuffle"];
const YEAR = /^\d{4}$/;

/** The year and order of one wall, as the viewer left them (#1623). */
const wallList = (set: string, order: GalleryOrder) =>
	defineList(
		`gallery-${set}`,
		{ order: oneOf(ORDERS, order), year: word((text) => YEAR.test(text)) },
		{ linkedBy: ["photo"] }
	);

/** Tiles drawn at first and added by each "Show more". */
const PAGE = 48;

/** The line of a wall (or year) without pictures. */
function emptyText(year: string | null, loading: boolean) {
	if (loading) {
		return year ? `Getting the pictures from ${year}.` : "One moment.";
	}
	return year
		? `The pictures from ${year} did not load. Use "Load more" to try again.`
		: "This wall is empty.";
}

/** Keeps `?photo=<id>` in the address in step with the open picture. */
function writePhotoParam(id: string | null) {
	const url = new URL(window.location.href);
	if (url.searchParams.get("photo") === id) {
		return;
	}
	if (id) {
		url.searchParams.set("photo", id);
	} else {
		url.searchParams.delete("photo");
	}
	window.history.replaceState(null, "", url);
}

/** The wall's order; a shuffle starts with the linked picture `first`. */
const arrange = (
	images: GalleryImage[],
	order: GalleryOrder,
	seed: number,
	first?: string
) => {
	const ordered = orderImages(images, order, seed);
	return order === "shuffle" ? putFirst(ordered, first) : ordered;
};

/**
 * One picture wall: title, year filter and order, the masonry, and the
 * full-size viewer. In date order the wall is split by month; "Shuffle" is
 * one mixed wall. It draws the pictures of `set.images`; while more are on
 * their way (`loading`) it says so, and "Load more" asks for them again.
 */
export function GalleryView({
	set,
	title,
	description,
	tabs,
	base,
	montage,
	varied,
	defaultOrder = "newest",
	initialPhoto,
	seed = 1,
	loading = false,
	onLoadMore,
	reportHref,
}: {
	set: GallerySet;
	title: string;
	description: ReactNode;
	tabs: GalleryTab[];
	/** Where the stored versions live, e.g. "https://media.titan.tf/gallery". */
	base: string;
	montage?: string;
	/** Give 16:9 screenshots different crops (the game screenshot wall). */
	varied: boolean;
	defaultOrder?: GalleryOrder;
	/** `?photo=<id>` of the request: that picture opens at once. */
	initialPhoto?: string;
	/** Seed of the first shuffle (pass the same value on server and browser). */
	seed?: number;
	/** The rest of the wall is being read. */
	loading?: boolean;
	onLoadMore?: () => void;
	reportHref?: (image: GalleryImage) => Route;
}) {
	const list = useMemo(
		() => wallList(set.id, defaultOrder),
		[set.id, defaultOrder]
	);
	// A link to a picture shows the wall it was copied from.
	const [link] = useState(() =>
		initialPhoto ? new URLSearchParams({ photo: initialPhoto }) : null
	);
	const memory = useListMemory(list, link);
	const { order } = memory.values;
	const year = memory.values.year in set.years ? memory.values.year : null;
	const [shuffle, setShuffle] = useState(seed);
	// A linked picture further down the wall needs its tiles drawn too.
	const [visible, setVisible] = useState(() => {
		const at = initialPhoto
			? arrange(set.images, defaultOrder, seed, initialPhoto).findIndex(
					(image) => image.id === initialPhoto
				)
			: -1;
		return Math.ceil((at + 2) / PAGE) * PAGE || PAGE;
	});
	// The picture in the viewer (the last one after it closes) and whether it is open.
	const [openId, setOpenId] = useState<string | null>(initialPhoto ?? null);
	const [viewing, setViewing] = useState(Boolean(initialPhoto));
	const sentinel = useRef<HTMLDivElement>(null);

	const ordered = useMemo(() => {
		const inYear = year
			? set.images.filter((image) => yearOf(image) === year)
			: set.images;
		// The first shuffle starts with the linked picture.
		const first = shuffle === seed ? initialPhoto : undefined;
		return arrange(inYear, order, shuffle, first);
	}, [set.images, year, order, shuffle, seed, initialPhoto]);
	const shown = ordered.slice(0, visible);
	const groups = useMemo(
		() => (order === "shuffle" ? null : groupByMonth(shown)),
		[order, shown]
	);
	const totalInView = year ? (set.years[year] ?? ordered.length) : set.total;
	const more = visible < ordered.length;
	const openIndex = openId ? shown.findIndex((i) => i.id === openId) : -1;
	const isOpen = viewing && openIndex >= 0;

	// Near the end of the wall the next tiles are added without a click,
	// watched inside the box that scrolls the wall (the window when none
	// does). A reader already past the wall, in the footer, keeps "Show more":
	// adding tiles above them would keep them there and add page after page.
	useEffect(() => {
		const node = sentinel.current;
		if (!(node && more)) {
			return;
		}
		const root = scrollArea(node);
		const observer = new IntersectionObserver(
			(entries) => {
				const top = viewTopOf(root);
				if (entries.some((entry) => nearsEnd(entry, top))) {
					setVisible((count) => count + PAGE);
				}
			},
			{ root, rootMargin: "600px" }
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, [more]);

	// The address follows the open picture (`?photo=`), so a copied link opens it.
	useEffect(() => {
		writePhotoParam(isOpen ? openId : null);
	}, [isOpen, openId]);

	const restart = () => setVisible(PAGE);
	const show = (id: string) => {
		setOpenId(id);
		// Paging through the viewer near the end draws the next tiles.
		if (shown.findIndex((image) => image.id === id) >= shown.length - 2) {
			setVisible((count) => count + PAGE);
		}
	};
	// The viewer counts its first picture as chosen already, so opening that one
	// reports no change: without a picture of this wall, it is the first.
	const setOpen = (next: boolean) => {
		setViewing(next);
		if (next) {
			setOpenId((id) =>
				shown.some((image) => image.id === id) ? id : (shown[0]?.id ?? null)
			);
		}
	};
	const wall = (images: GalleryImage[], label: string, first: boolean) => (
		<PhotoWall
			base={base}
			eagerCount={first ? 8 : 0}
			images={images}
			label={label}
			set={set.id}
			varied={varied}
		/>
	);

	return (
		// `data-shell-wide`: the wall uses the full width of the window.
		<PageContainer className="max-w-[1720px]" data-shell-wide>
			<GalleryHero montage={montage} tabs={tabs} title={title}>
				{description}
			</GalleryHero>
			<div className="contents" {...memory.pending}>
				<GalleryToolbar
					changed={memory.changed}
					onOrderChange={(next) => {
						memory.set({ order: next });
						restart();
					}}
					onReset={() => {
						memory.reset();
						restart();
					}}
					onReshuffle={() => {
						setShuffle((value) => value + 1);
						restart();
					}}
					onYearChange={(next) => {
						memory.set({ year: next ?? "" });
						restart();
					}}
					order={order}
					total={set.total}
					year={year}
					years={set.years}
				/>
				<Lightbox
					base={base}
					images={shown}
					onOpenChange={setOpen}
					onOpenIdChange={show}
					open={isOpen}
					openId={openId}
					reportHref={reportHref}
					set={set.id}
					total={totalInView}
				>
					<div className="space-y-8 pt-5">
						{ordered.length === 0 ? (
							<Empty className="border border-dashed">
								<EmptyHeader>
									<EmptyTitle>
										{loading ? "Loading pictures" : "No pictures here yet."}
									</EmptyTitle>
									<EmptyDescription>
										{emptyText(year, loading)}
									</EmptyDescription>
								</EmptyHeader>
							</Empty>
						) : null}
						{groups
							? groups.map((group, index) => (
									<section
										aria-labelledby={`month-${group.key}`}
										key={group.key}
									>
										<h2
											className="flex items-baseline gap-2 pb-2 font-display font-extrabold text-xl uppercase"
											id={`month-${group.key}`}
										>
											{group.label}
											<span className="font-medium font-sans text-muted-foreground text-xs normal-case tabular-nums">
												{countLabel(group.images.length, "picture")}
											</span>
										</h2>
										{wall(group.images, group.label, index === 0)}
									</section>
								))
							: wall(shown, title, true)}
					</div>
				</Lightbox>
			</div>
			<div
				className="flex flex-col items-center gap-3 py-10 text-center"
				ref={sentinel}
			>
				<p className="text-muted-foreground text-sm tabular-nums">
					Showing <Num value={shown.length} /> of <Num value={totalInView} />
					{year ? ` from ${year}` : ""}.
				</p>
				{more ? (
					<Button
						onClick={() => setVisible((count) => count + PAGE)}
						variant="outline"
					>
						Show more
					</Button>
				) : null}
				{!more && ordered.length < totalInView && onLoadMore ? (
					<Button disabled={loading} onClick={onLoadMore} variant="outline">
						{loading ? "Loading" : "Load more"}
					</Button>
				) : null}
			</div>
		</PageContainer>
	);
}

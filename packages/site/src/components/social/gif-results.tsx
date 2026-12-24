"use client";

import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
	type CSSProperties,
	type KeyboardEvent,
	useEffect,
	useRef,
	useState,
} from "react";

import { QueryError } from "@/components/site/query-state";
import { gifShape, gifTowards } from "@/lib/gif-grid";
import { findGifs, type Gif, type GifPage, gifCustomer } from "@/lib/klipy";

import { useReducedMotion } from "./photo-stack/stack-motion";

/** How high a row is before its GIFs grow to fill it (px). */
const ROW = 84;
const ROW_ROOMY = 100;

/** Layout only: the shapes of the GIFs that are on their way. */
const SHAPES = [1.5, 1, 1.3, 0.8, 1.8, 1, 1.4, 1.2, 0.9, 1.6, 1.1, 1.3];

/** Every GIF of a row ends up equally high (lib/gif-grid.ts). */
const tileStyle = (shape: number, row: number): CSSProperties => ({
	aspectRatio: shape,
	flexBasis: shape * row,
	flexGrow: shape,
});

/** Takes the room beside the last GIFs, which would grow to fill the row. */
const FILLER = <span aria-hidden="true" className="h-0 grow-999" />;

function LoadingGifs({ count, row }: { count: number; row: number }) {
	return (
		<div aria-busy="true" className="flex flex-wrap gap-1 p-0.5" role="status">
			<span className="sr-only">Loading GIFs</span>
			{SHAPES.slice(0, count).map((shape, index) => (
				<Skeleton
					// biome-ignore lint/suspicious/noArrayIndexKey: a fixed list
					key={index}
					style={tileStyle(shape, row)}
				/>
			))}
			{FILLER}
		</div>
	);
}

/** Asks for the next page when the end of the grid is near. */
function MoreWhenNear({ onMore }: { onMore: () => void }) {
	const mark = useRef<HTMLDivElement>(null);
	const more = useRef(onMore);
	more.current = onMore;
	useEffect(() => {
		const node = mark.current;
		if (!node || typeof IntersectionObserver === "undefined") {
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				if (entries.some((entry) => entry.isIntersecting)) {
					more.current();
				}
			},
			{
				root: node.closest<HTMLElement>("[data-gif-scroll],[data-sheet-body]"),
				rootMargin: "200px",
			}
		);
		observer.observe(node);
		return () => observer.disconnect();
	}, []);
	return <div aria-hidden="true" className="h-px" ref={mark} />;
}

function GifTile({
	current,
	gif,
	onFocus,
	onKeyDown,
	onPick,
	row,
	still,
}: {
	/** The one the Tab key stops at. */
	current: boolean;
	gif: Gif;
	onFocus: () => void;
	onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
	onPick: () => void;
	row: number;
	/** Nothing moves: one frame of it, or its name. */
	still: boolean;
}) {
	const [broken, setBroken] = useState(false);
	const src = still ? gif.still : gif.preview;
	const name = gif.title || "GIF";
	return (
		<button
			aria-label={name}
			className="relative min-w-0 overflow-hidden rounded-md bg-muted text-muted-foreground text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
			data-gif=""
			onClick={onPick}
			onFocus={onFocus}
			onKeyDown={onKeyDown}
			style={tileStyle(gifShape(gif.width, gif.height), row)}
			tabIndex={current ? 0 : -1}
			title={name}
			type="button"
		>
			{src && !broken ? (
				// biome-ignore lint/performance/noImgElement lint/a11y/noNoninteractiveElementInteractions: loaded straight from KLIPY, as its terms ask; onError only puts the name in its place
				<img
					alt=""
					className="absolute inset-0 size-full object-cover"
					decoding="async"
					draggable={false}
					height={gif.height}
					loading="lazy"
					onError={() => setBroken(true)}
					src={src}
					width={gif.width}
				/>
			) : (
				<span className="absolute inset-1 flex items-center justify-center overflow-hidden text-balance">
					{name}
				</span>
			)}
		</button>
	);
}

function GifGrid({
	gifs,
	label,
	onPick,
	onTop,
	row,
}: {
	gifs: Gif[];
	label: string;
	onPick: (gif: Gif) => void;
	onTop: () => void;
	row: number;
}) {
	const still = useReducedMotion();
	const grid = useRef<HTMLDivElement>(null);
	const [current, setCurrent] = useState(0);

	const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, at: number) => {
		const tiles = [
			...(grid.current?.querySelectorAll<HTMLElement>("[data-gif]") ?? []),
		];
		let to: number | null = null;
		if (event.key === "Home") {
			to = 0;
		} else if (event.key === "End") {
			to = tiles.length - 1;
		} else if (event.key.startsWith("Arrow")) {
			to = gifTowards(
				event.key,
				at,
				tiles.map(({ offsetLeft, offsetTop, offsetWidth }) => ({
					left: offsetLeft,
					top: offsetTop,
					width: offsetWidth,
				}))
			);
		} else {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		if (to !== null) {
			tiles[to]?.focus();
		} else if (event.key === "ArrowUp") {
			onTop();
		}
	};

	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset is for form fields
		<div
			aria-label={label}
			className="flex flex-wrap gap-1 p-0.5"
			ref={grid}
			role="group"
		>
			{gifs.map((gif, index) => (
				<GifTile
					current={index === current}
					gif={gif}
					key={gif.url}
					onFocus={() => setCurrent(index)}
					onKeyDown={(event) => onKeyDown(event, index)}
					onPick={() => onPick(gif)}
					row={row}
					still={still}
				/>
			))}
			{FILLER}
		</div>
	);
}

/**
 * KLIPY's GIFs for `q`, or what is trending, in KLIPY's order. Its terms allow
 * no store of its answers: they are forgotten as soon as this is gone.
 */
export function GifResults({
	gifKey,
	onPick,
	onTop,
	q,
	roomy,
}: {
	gifKey: string;
	onPick: (gif: Gif) => void;
	/** The arrow up from the first row. */
	onTop: () => void;
	q: string;
	/** Finger-sized, in the drawer. */
	roomy: boolean;
}) {
	const list = useInfiniteQuery({
		gcTime: 0,
		getNextPageParam: (last: GifPage) => last.nextPage ?? undefined,
		initialPageParam: 1,
		queryFn: ({ pageParam, signal }) =>
			findGifs({
				customer: gifCustomer(),
				key: gifKey,
				page: pageParam,
				q,
				signal,
			}),
		queryKey: ["gifs", "found", q],
		refetchOnReconnect: false,
		refetchOnWindowFocus: false,
		retry: 1,
		staleTime: Number.POSITIVE_INFINITY,
	});
	const row = roomy ? ROW_ROOMY : ROW;
	// Also while a retry runs.
	if (!list.data && list.isFetching) {
		return <LoadingGifs count={SHAPES.length} row={row} />;
	}
	if (!list.data) {
		return (
			<QueryError
				className="p-4"
				error={list.error}
				onRetry={() => list.refetch()}
				title="Couldn't load GIFs"
			/>
		);
	}
	// KLIPY may name one GIF on two pages.
	const gifs = [
		...new Map(
			list.data.pages.flatMap((page) => page.gifs).map((gif) => [gif.url, gif])
		).values(),
	];
	if (gifs.length === 0 && !list.hasNextPage) {
		return (
			<Empty className="p-4">
				<EmptyHeader>
					<EmptyTitle>No GIFs found</EmptyTitle>
					<EmptyDescription>Try another word.</EmptyDescription>
				</EmptyHeader>
			</Empty>
		);
	}
	const waiting = list.hasNextPage && !list.isFetchingNextPage;
	return (
		<>
			{gifs.length > 0 ? (
				<GifGrid
					gifs={gifs}
					label={q ? `GIFs for ${q}` : "Trending GIFs"}
					onPick={onPick}
					onTop={onTop}
					row={row}
				/>
			) : null}
			{list.isFetchingNextPage ? <LoadingGifs count={4} row={row} /> : null}
			{waiting && list.isFetchNextPageError ? (
				<div className="flex items-center justify-center gap-2 py-2 text-muted-foreground text-xs">
					Couldn't load more.
					<Button
						onClick={() => list.fetchNextPage()}
						size="xs"
						variant="outline"
					>
						Retry
					</Button>
				</div>
			) : null}
			{waiting && !list.isFetchNextPageError ? (
				<MoreWhenNear onMore={() => list.fetchNextPage()} />
			) : null}
		</>
	);
}

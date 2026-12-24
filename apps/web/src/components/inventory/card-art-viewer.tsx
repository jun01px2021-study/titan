"use client";

import { linkTargetProps } from "@hype/contracts/own-site";
import { ExpandIcon, LinkIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";

import {
	MediaViewer,
	VIEWER_BUTTON,
	ViewerTrigger,
} from "@/components/media-viewer/media-viewer";
import { toast } from "@/lib/toast";

import { CARD_PARAM, cardViewerItems } from "./card-art-items";
import type { CardSeries } from "./types";

const readCard = () =>
	new URL(window.location.href).searchParams.get(CARD_PARAM);

/** Puts `?card=` in the address: a new entry on open, so Back closes the viewer. */
function writeCard(id: string | null, push: boolean) {
	const url = new URL(window.location.href);
	if (url.searchParams.get(CARD_PARAM) === id) {
		return;
	}
	if (id) {
		url.searchParams.set(CARD_PARAM, id);
	} else {
		url.searchParams.delete(CARD_PARAM);
	}
	if (push) {
		window.history.pushState(null, "", url);
	} else {
		window.history.replaceState(null, "", url);
	}
}

async function copyLink() {
	try {
		await navigator.clipboard.writeText(window.location.href);
		toast.success("Link copied.");
	} catch {
		toast.error("Could not copy the link.");
	}
}

/**
 * Trading card art in the site's viewer (#907) around the card sets
 * (`children`, whose pictures are `ViewerTrigger`s). The open card is in the
 * address (`?card=`): a copied link opens it, Back closes it and Forward
 * opens it again; paging through the cards replaces that one entry. The
 * full-size file stays a button away. `className` styles the box around
 * `children`.
 */
export function CardArtViewer({
	series,
	shown,
	className,
	children,
}: {
	series: readonly CardSeries[];
	shown: readonly CardSeries[];
	className?: string;
	children: ReactNode;
}) {
	const wanted = useSearchParams().get(CARD_PARAM);
	// The open card (null: closed) and the last one, which it closes into.
	const [openId, setOpenId] = useState<string | null>(wanted);
	const [last, setLast] = useState<string | null>(wanted);
	// Opening added a history entry, so closing goes Back over it.
	const pushed = useRef<boolean>(false);
	// The card a Trigger chose before the viewer said it opens.
	const chosen = useRef<string | null>(null);

	// Back, Forward and links move `wanted`. While paging fast it can trail the
	// address: only the current address is applied.
	useEffect(() => {
		if (wanted !== readCard()) {
			return;
		}
		setOpenId(wanted);
		if (wanted) {
			setLast(wanted);
		} else {
			pushed.current = false;
		}
	}, [wanted]);

	const items = cardViewerItems(series, shown, openId ?? last);
	const value = openId ?? last ?? items[0]?.id;
	const open = openId !== null && items.some((item) => item.id === openId);

	const onOpenChange = (next: boolean) => {
		if (!next) {
			setOpenId(null);
			if (pushed.current) {
				pushed.current = false;
				window.history.back();
			} else {
				writeCard(null, false);
			}
			return;
		}
		const id = chosen.current ?? value ?? null;
		chosen.current = null;
		setOpenId(id);
		setLast(id);
		if (readCard() === null) {
			pushed.current = true;
			writeCard(id, true);
		} else {
			writeCard(id, false);
		}
	};
	const onValueChange = (id: string) => {
		setLast(id);
		if (readCard() === null) {
			chosen.current = id;
			return;
		}
		setOpenId(id);
		writeCard(id, false);
	};

	return (
		<MediaViewer
			actions={(item) => (
				<>
					<button
						aria-label="Copy link"
						className={VIEWER_BUTTON}
						onClick={copyLink}
						title="Copy link"
						type="button"
					>
						<LinkIcon aria-hidden="true" />
					</button>
					<a
						aria-label="Open full size"
						className={VIEWER_BUTTON}
						href={item.src}
						{...linkTargetProps(item.src)}
						title="Open full size"
					>
						<ExpandIcon aria-hidden="true" />
					</a>
				</>
			)}
			items={items}
			label="Trading card art"
			onOpenChange={onOpenChange}
			onValueChange={onValueChange}
			open={open}
			value={value}
		>
			<div className={className}>{children}</div>
		</MediaViewer>
	);
}

/** A card picture or chip that opens its art in the viewer. */
export function CardArtTrigger({
	itemId,
	label,
	className,
	children,
}: {
	itemId: string;
	label: string;
	className?: string;
	children: ReactNode;
}) {
	return (
		<ViewerTrigger className={className} itemId={itemId}>
			{(imageRef) => (
				// The tile's picture is where the art grows from and shrinks back to.
				// Named here, as in PictureLabel: a card's letters are its picture.
				<span
					aria-label={label}
					className="contents"
					ref={(node) => {
						imageRef(node?.querySelector("img") ?? null);
					}}
					role="img"
				>
					{children}
				</span>
			)}
		</ViewerTrigger>
	);
}

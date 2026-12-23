"use client";

import { type MouseEvent, type PointerEvent, useRef } from "react";

import type { ItemTileProps } from "@/lib/item-slots";

import { ItemThumb } from "../item-thumb";
import { itemPreviewHandle } from "../preview/handle";
import { tagColours } from "../preview/tag-colours";

/**
 * An item of a feed post (#840, #1708): the site's item tile, as wide as its
 * box, with the item's preview on hover. The link around it names the item. A finger cannot hover,
 * so a tap opens the preview, which links to the item, and not the item's
 * page. A present has no preview: its tap opens its page.
 */
export function PostItemTile({
	colouredName,
	count,
	fn,
	head,
	id,
	image,
	name,
	quality,
	serial,
	size,
	type,
	unusual,
	wear,
}: ItemTileProps) {
	const touch = useRef(false);

	const onPointerDown = (event: PointerEvent) => {
		touch.current = event.pointerType === "touch";
	};

	const onClickCapture = (event: MouseEvent<HTMLElement>) => {
		const picture = event.currentTarget.querySelector("[data-item-hover]");
		// biome-ignore lint/suspicious/noUnnecessaryConditions: onPointerDown sets it before the click
		if (touch.current && picture?.id) {
			event.preventDefault();
			itemPreviewHandle.open(picture.id);
		}
		touch.current = false;
	};

	return (
		<span
			className="block"
			onClickCapture={onClickCapture}
			onPointerDownCapture={onPointerDown}
		>
			<ItemThumb
				alt={name}
				color={
					tagColours({ colouredName, function: fn, name, type }) ?? (fn || null)
				}
				count={count}
				effect={{ fn, head, type }}
				fill
				image={image}
				preview={
					id
						? {
								colouredName,
								function: fn,
								head,
								image,
								itemId: id,
								name,
								quality,
								serial,
								type,
								unusual,
								wear,
							}
						: false
				}
				quality={quality}
				size={size}
			/>
		</span>
	);
}

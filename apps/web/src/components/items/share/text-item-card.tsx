"use client";

import { itemTypeName } from "@hype/contracts/item-type-names";
import type { Route } from "next";
import Link from "next/link";

import type { ItemCardProps } from "@/lib/item-slots";
import { normalizeQuality } from "@/lib/items";

import { ItemThumb } from "../item-thumb";
import { fromBasic } from "../preview/preview-from";

/**
 * An item in a post, comment, reply or forum text (#1429): its picture in the
 * item frame, its name, its quality and kind. It opens the item's own page,
 * and pointing at the picture shows the item's preview.
 */
export function TextItemCard({
	href,
	id,
	image,
	name,
	quality,
	type,
}: ItemCardProps) {
	const kind = [
		normalizeQuality(quality) ?? quality,
		type ? itemTypeName(type) : "",
	]
		.filter(Boolean)
		.join(" · ");
	return (
		<Link className="item-card" href={href as Route}>
			<ItemThumb
				image={image}
				preview={id ? fromBasic({ id, image, name, quality, type }) : false}
				quality={quality}
				size={36}
			/>
			<span className="item-card-text">
				<span className="item-card-name">{name}</span>
				{kind ? <span className="item-card-kind">{kind}</span> : null}
			</span>
		</Link>
	);
}

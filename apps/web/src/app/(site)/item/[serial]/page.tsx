import { plainText } from "@hype/contracts/colour-codes";
import {
	formatSerial,
	type ItemHistory,
	parseSerial,
} from "@hype/contracts/item-history";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";

import { headLabel } from "@/components/bounty-heads/head-text";
import { ItemHistoryView } from "@/components/items/history/item-history-view";
import { itemHref } from "@/components/items/history/item-href";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { productNode } from "@/lib/seo-schema";

interface Props {
	params: Promise<{ serial: string }>;
}

/** The segment as typed (`12045`, `12,045`, `%2312%2C045`) and the serial it names. */
async function serialOf(params: Props["params"]) {
	const { serial: segment } = await params;
	let typed = segment;
	try {
		typed = decodeURIComponent(segment);
	} catch {
		// A broken escape cannot be a serial: parseSerial answers null.
	}
	return { serial: parseSerial(typed), typed };
}

/**
 * One fetch for metadata and page, WITH the viewer's session: the answer
 * differs per viewer (a private player sees their own name, staff see every
 * name and the reference ids), so it never goes through the shared cache.
 * Null when no copy has this serial.
 */
const load = cache((serial: number) =>
	apiGetOrNull<ItemHistory>(`/api/items/history/${serial}`)
);

/** "Epic Team Captain", or whose head a Bounty Head is. */
const nameOf = ({ head, item }: ItemHistory): string =>
	head ? headLabel(head) : `${item.quality} ${plainText(item.name)}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { serial } = await serialOf(params);
	const history = serial === null ? null : await load(serial);
	if (!history) {
		notFound();
	}
	const name = nameOf(history);
	return pageMetadata({
		description: `Ownership history of ${name} ${formatSerial(history.serial)}: where it came from and every owner since.`,
		// opengraph-image.tsx next to this page draws the item's card.
		image: null,
		path: itemHref(history.serial),
		title: `${name} ${formatSerial(history.serial)}`,
	});
}

/** The ownership history of one item copy, by its serial. */
export default async function ItemHistoryPage({ params }: Props) {
	const { serial, typed } = await serialOf(params);
	if (serial === null) {
		notFound();
	}
	if (typed !== String(serial)) {
		// `/item/12,045` and `/item/%2312045` have one address: `/item/12045`.
		const canonical = itemHref(serial);
		redirect(canonical);
	}
	const history = await load(serial);
	if (!history) {
		notFound();
	}
	const name = `${nameOf(history)} ${formatSerial(history.serial)}`;
	const path = itemHref(history.serial);
	return (
		<>
			<JsonLd
				data={[
					// Priced in site credits only: no Offer (not a real currency).
					productNode({
						category: history.item.type,
						image: history.item.image,
						name,
						path,
						sku: String(history.serial),
					}),
					breadcrumbList([
						{ name: "Drops", path: "/drops" },
						{ name, path },
					]),
				]}
			/>
			<ItemHistoryView initial={history} />
		</>
	);
}

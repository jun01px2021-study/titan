"use client";

import { useQuery } from "@tanstack/react-query";

import { isSoundItemType, itemSound } from "@/lib/item-sounds";
import { qualityColor } from "@/lib/items";

import { CATALOG_STALE_MS, catalogItemKey, fetchCatalogItem } from "./catalog";
import type { SoundItemRef } from "./item-sound";
import { SoundPreview } from "./sound-preview";

const needsLookup = (item: SoundItemRef): boolean =>
	!item.function && Boolean(item.itemId) && isSoundItemType(item.type);

/**
 * The full sound player (waveform, length, a voice pack's classes) for an
 * item's page or window. Renders nothing for items that play no sound.
 */
export function ItemSoundPlayer({
	item,
	name,
	quality,
	accent,
	className,
}: {
	item: SoundItemRef;
	name: string;
	quality?: string | null;
	/** Colour of the played part; the quality colour by default. */
	accent?: string;
	className?: string;
}) {
	const itemId = item.itemId ?? "";
	const { data } = useQuery({
		enabled: needsLookup(item),
		queryFn: () => fetchCatalogItem(itemId),
		queryKey: catalogItemKey(itemId),
		staleTime: CATALOG_STALE_MS,
	});
	const sound = itemSound(
		item.type ?? data?.type,
		item.function ?? data?.function
	);
	if (!sound) {
		return null;
	}
	return (
		<SoundPreview
			accent={accent ?? qualityColor(quality ?? data?.quality ?? null)}
			className={className}
			name={name}
			sound={sound}
		/>
	);
}

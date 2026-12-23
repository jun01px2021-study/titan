"use client";

// The picture and the name of an item a .pop file names (#1303): looked up in
// the class's item list, then by name among all items.

import {
	type CatalogEntry,
	type ClassCatalog,
	DEFAULT_ASSET_BASE,
	iconUrl,
	type TfClass,
} from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { PackageIcon } from "lucide-react";

import { useCatalog } from "@/components/tf2/use-catalog";
import { stockWeaponIndex } from "@/lib/mvm/stock-weapons";
import { searchCatalog } from "@/lib/tf2/trading";

/** The server's name search takes up to 60 characters. */
const MAX_SEARCH = 60;
const LOOKUP_LIMIT = 10;
const THE = /^the /;

/** Item names match without their capitals and a leading "The". */
export const itemKey = (name: string): string =>
	name.trim().toLowerCase().replace(THE, "");

const byName = new WeakMap<ClassCatalog, Map<string, CatalogEntry>>();

/** The class's item of this name; its names are listed once a catalog. */
function namedItem(catalog: ClassCatalog, key: string) {
	const known = byName.get(catalog);
	if (known) {
		return known.get(key);
	}
	const names = new Map(
		Object.values(catalog.items).map((entry) => [itemKey(entry.n), entry])
	);
	byName.set(catalog, names);
	return names.get(key);
}

/** The class's item a .pop file means by this name. */
function entryOf(
	catalog: ClassCatalog,
	name: string
): CatalogEntry | undefined {
	const stock = stockWeaponIndex(name);
	return stock === null
		? namedItem(catalog, itemKey(name))
		: catalog.items[String(stock)];
}

/** The slot of an item of the class, "cosmetic" for a hat; null if unknown. */
export function useSlotOf(
	cls: TfClass | null
): (name: string) => string | null {
	const { catalog } = useCatalog(cls ?? "scout", cls !== null);
	return (name) =>
		(cls && catalog ? entryOf(catalog, name)?.s : undefined) ?? null;
}

interface ItemLook {
	image: string | null;
	name: string;
}

export function useItemLook(name: string, cls: TfClass | null): ItemLook {
	const { catalog, state } = useCatalog(cls ?? "scout", cls !== null);
	const key = itemKey(name);
	const stock = stockWeaponIndex(name);
	const known = catalog ? entryOf(catalog, name) : undefined;
	const settled = cls === null || state !== "loading";
	const { data: found } = useQuery({
		enabled: settled && !known && stock === null && key !== "",
		queryFn: () =>
			searchCatalog({ limit: LOOKUP_LIMIT, q: key.slice(0, MAX_SEARCH) }),
		queryKey: ["tf2", "missions", "item", key],
		staleTime: 60 * 60_000,
	});
	if (known) {
		return {
			image: known.i ? iconUrl(DEFAULT_ASSET_BASE, known.i) : null,
			name: known.n,
		};
	}
	const match = found?.find((item) => itemKey(item.name) === key);
	return { image: match?.iconUrl ?? null, name: match?.name ?? name };
}

/** The item's picture; a box until it is found, or when it has none. */
export function ItemPicture({
	className,
	cls,
	name,
	titled = true,
}: {
	className?: string;
	cls: TfClass | null;
	name: string;
	/** False where a tip says its name already. */
	titled?: boolean;
}) {
	const { image, name: title } = useItemLook(name, cls);
	return (
		<span
			className={cn(
				"flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-tint",
				className
			)}
			title={titled ? title : undefined}
		>
			{image ? (
				// biome-ignore lint/performance/noImgElement: TF2 icons are static and served as they are from /assets (no next/image loader)
				<img
					alt=""
					className="size-full object-contain p-0.5"
					decoding="async"
					height={96}
					loading="lazy"
					src={image}
					width={96}
				/>
			) : (
				<PackageIcon aria-hidden className="size-1/2 text-muted-foreground" />
			)}
		</span>
	);
}

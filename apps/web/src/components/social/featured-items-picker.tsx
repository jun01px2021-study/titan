"use client";

// Choose the items of your profile's Featured Items card and their order
// (#1430, #1613). Opened from the card on your own profile.
import {
	FEATURED_ITEMS_MAX,
	FEATURED_ITEMS_PATH,
	type FeaturedItem,
	type FeaturedItemsSettings,
} from "@hype/contracts/featured-items";
import { styledName } from "@hype/contracts/item-styles";
import { normalizeQuality } from "@hype/contracts/items";
import { strangePrefix } from "@hype/contracts/strange";
import { unusualName } from "@hype/contracts/unusual-effects";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { headLabel } from "@/components/bounty-heads/head-text";
import { errorMessage } from "@/components/core/use-settings";
import { ItemTile } from "@/components/items/item-tile";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import type { FeaturedOption } from "./featured-chosen";
import { FeaturedPicker } from "./featured-picker";

const settingsKey = ["me", "featured-items"] as const;

/** Items stand under their rarity, the bounty heads together. */
function optionOf(item: FeaturedItem): FeaturedOption {
	const { head } = item;
	return {
		art: <ItemTile item={item} preview={false} size={36} tooltip={false} />,
		detail: item.type || undefined,
		group: head
			? "Bounty heads"
			: (normalizeQuality(item.quality) ?? "Other items"),
		id: item.id,
		label: head
			? headLabel(head)
			: `${strangePrefix(item.strange, item.customName)}${unusualName(
					item.unusual,
					styledName(item.name, item.styles, item.customName)
				)}`,
	};
}

export function FeaturedItemsPicker({
	onOpenChange,
	onSaved,
	open,
}: {
	onOpenChange: (open: boolean) => void;
	/** The items the card shows from now on. */
	onSaved: (shown: FeaturedItem[]) => void;
	open: boolean;
}) {
	const queryClient = useQueryClient();
	const settings = useQuery({
		enabled: open,
		queryFn: () => api.get<FeaturedItemsSettings>(FEATURED_ITEMS_PATH),
		queryKey: settingsKey,
	});
	const save = useMutation({
		mutationFn: (items: string[]) =>
			api.put<FeaturedItemsSettings>(FEATURED_ITEMS_PATH, { items }),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: (saved) => {
			queryClient.setQueryData(settingsKey, saved);
			toast.success("Featured items saved");
			onSaved(saved.shown);
			onOpenChange(false);
		},
	});
	const { data } = settings;
	return (
		<FeaturedPicker
			description={`Pick up to ${FEATURED_ITEMS_MAX} for your profile, in the order they show. Any item you have can be featured, bounty heads too.`}
			empty="Nothing picked: your profile shows your rarest items."
			failed={settings.isError}
			max={FEATURED_ITEMS_MAX}
			onOpenChange={onOpenChange}
			onRetry={() => settings.refetch()}
			onSave={(ids) => save.mutate(ids)}
			open={open}
			options={data ? data.choices.map(optionOf) : null}
			saved={data?.items ?? []}
			saving={save.isPending}
			title="Featured items"
		/>
	);
}

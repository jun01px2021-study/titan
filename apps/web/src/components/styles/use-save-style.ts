"use client";

import type { InspectResult, PaintItemResult } from "@hype/contracts/inventory";
import { ITEM_STYLE_DEFS, type ItemStyle } from "@hype/contracts/item-styles";
import { useQueryClient } from "@tanstack/react-query";

import { useInvalidateInventory } from "@/components/inventory/hooks";
import { inspectKey } from "@/components/inventory/use-inspect";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { toast } from "@/lib/toast";

import { pickStyle } from "./style-look";

/** One choice on one copy: the look with the style, or the one without. */
export interface StyleChange {
	/** The inventory copy. */
	id: string;
	on: boolean;
	style: ItemStyle;
}

const sendStyle = ({ id, on, style }: StyleChange) =>
	api.put<PaintItemResult>(
		`/api/inventory/items/${encodeURIComponent(id)}/style`,
		{ on, style }
	);

/** Set a style of a copy (#1678): shown at once, put back when it fails. */
export function useSaveStyle(id: string) {
	const client = useQueryClient();
	const refreshInventory = useInvalidateInventory();
	const queryKey = inspectKey(id);
	return useInstantSave<StyleChange, PaintItemResult>({
		failed: ({ style }) => `${ITEM_STYLE_DEFS[style].label} was not changed`,
		onSaved: ({ message }) => toast.success(message),
		refresh: () => {
			refreshInventory();
			// The level a medal shows on the profile.
			client.invalidateQueries({ queryKey: ["medals"] }).catch(() => undefined);
		},
		save: sendStyle,
		scope: queryKey,
		views: [
			instantView<InspectResult, StyleChange, PaintItemResult>({
				queryKey,
				saved: (data, _vars, { item }) => ({
					...data,
					item: { ...data.item, styles: item.styles ?? null },
				}),
				show: (data, { on, style }) => ({
					...data,
					item: {
						...data.item,
						styles: pickStyle(data.item.styles, style, on),
					},
				}),
			}),
		],
	});
}

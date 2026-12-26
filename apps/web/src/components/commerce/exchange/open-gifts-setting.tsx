"use client";

import { Switch } from "@hype/ui/components/switch";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SettingRow } from "@/components/core/setting-controls";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api-client";
import { instantView, useInstantSave } from "@/lib/instant-save";
import { toast } from "@/lib/toast";

import type { GiftSetting } from "./types";

const KEY = ["commerce", "gift-setting", "own"] as const;

const VIEWS = [
	instantView<GiftSetting, boolean, GiftSetting>({
		queryKey: KEY,
		saved: (_data, _openGifts, res) => res,
		show: (data, openGifts) => ({ ...data, openGifts }),
	}),
];

/**
 * "Let anyone send me gifts" (off by default). On: a player may open a trade
 * offer that asks for nothing without having the trade link. Who can send an
 * offer that asks for something is a choice of its own (#1738), and every offer
 * still has to be accepted.
 */
export function OpenGiftsSetting() {
	const t = useT();
	const queryClient = useQueryClient();
	const { data, error } = useQuery({
		queryFn: () => api.get<GiftSetting>("/api/commerce/gift-setting"),
		queryKey: KEY,
	});
	const save = useInstantSave<boolean, GiftSetting>({
		failed: () => t("Gift setting was not changed"),
		onSaved: (res) => {
			toast.success(
				res.openGifts
					? t(
							"Anyone can now send you gifts. You still choose whether to accept each one."
						)
					: t(
							"Gifts now follow your choice of who can send you offers on Titan."
						)
			);
		},
		refresh: () => {
			queryClient.invalidateQueries({ queryKey: KEY });
		},
		save: (openGifts) =>
			api.put<GiftSetting>("/api/commerce/gift-setting", { openGifts }),
		scope: KEY,
		views: VIEWS,
	});
	return (
		<SettingRow
			description={
				error
					? t("Couldn't load this setting. Reload the page to try again.")
					: t(
							"Players can send you credits, gems or items without your trade link. A gift asks for nothing in return and you accept or decline each one. Offers that ask for something follow your choice for Titan above."
						)
			}
			id="setting-open-gifts"
			inline
			label={t("Let anyone send me gifts")}
		>
			<Switch
				aria-label={t("Let anyone send me gifts")}
				checked={data?.openGifts ?? false}
				disabled={!data}
				onCheckedChange={(openGifts) => save.mutate(openGifts)}
			/>
		</SettingRow>
	);
}

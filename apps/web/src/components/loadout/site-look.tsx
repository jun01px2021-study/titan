"use client";

import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

import { PlayerSettingRow } from "@/components/core/player-setting-rows";
import {
	SettingsCard,
	SettingsSkeleton,
} from "@/components/core/setting-controls";
import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import { ProfileLook } from "@/components/flair/profile-look";
import { PageBackgroundRow } from "@/components/tf2/backdrop/page-background-row";
import { patchOf, sentenceLabel, settingOf } from "@/lib/player-settings";
import { SETTING_NOTES } from "@/lib/settings-index";

/** Below the look and all its forms, so it loads after the page. */
const PlusSettings = dynamic(
	() => import("./plus-settings").then((module) => module.PlusSettings),
	{ loading: () => <SettingsSkeleton rows={2} />, ssr: false }
);

const LEATHER = settingOf("walletLeather");

/** Wallet leather and the page background: the site around you. */
function AroundYouCard() {
	const { data, isPending } = usePlayerSettings({ onFocus: true });
	const save = useSavePlayerSettings();
	return (
		<SettingsCard
			description="The wallet you open from your balances, and the picture behind every page."
			id="around"
			title="Around the site"
		>
			{isPending ? <Skeleton className="my-3 h-10 w-full" /> : null}
			{data ? (
				<PlayerSettingRow
					description={SETTING_NOTES.walletLeather}
					label={sentenceLabel(LEATHER.label)}
					locked={data.lockedSettings.includes(LEATHER.key)}
					lockedOptions={data.lockedOptions[LEATHER.key]}
					onChange={(value, onSaved) =>
						save.mutate(patchOf(LEATHER.key, value), { onSuccess: onSaved })
					}
					setting={LEATHER}
					value={data.values[LEATHER.key]}
				/>
			) : null}
			<PageBackgroundRow />
		</SettingsCard>
	);
}

/**
 * The Loadout's Website part: everything you wear and own on titan.tf, the
 * same whatever in-game preset is current. Your look (flair and the
 * Wardrobe kinds), the wallet and page background, and the Titan+ perks.
 */
export function SiteLook() {
	return (
		<div className="space-y-6">
			<div className="grid gap-4 md:grid-cols-2">
				<ProfileLook />
			</div>
			<AroundYouCard />
			<section aria-label="Titan+" className="scroll-mt-24 space-y-4" id="plus">
				<PlusSettings />
			</section>
		</div>
	);
}

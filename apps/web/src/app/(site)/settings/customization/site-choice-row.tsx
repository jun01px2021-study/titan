"use client";

import type { SiteChoiceKey } from "@hype/contracts/site-choice-settings";

import { PlayerSettingRow } from "@/components/core/player-setting-rows";
import { useSkipRoll } from "@/components/inventory/chest-reel/skip-roll";
import {
	MUSIC_TOGGLE_ATTR,
	useMusicSetting,
} from "@/components/seasonal/music/music-setting";
import { useMusicToggle } from "@/components/seasonal/music/music-toggle";
import { useSetSiteChoice } from "@/components/site/site-choice-sync";
import { useLook } from "@/hooks/use-look";
import { useSeason, useSnowSetting } from "@/hooks/use-seasonal-theme";
import { type ListedSetting, sentenceLabel } from "@/lib/player-settings";
import { playSfx, useSfxMuted } from "@/lib/sfx";

/** What each website choice is in this browser now, live. */
function useSiteChoiceValues(): Record<SiteChoiceKey, boolean> {
	const { look } = useLook();
	const [siteMusic] = useMusicSetting();
	const [siteSnow] = useSnowSetting();
	const [muted] = useSfxMuted();
	const skipChestRoll = useSkipRoll();
	return {
		navDock: look.navDock,
		othersFlair: look.flairOthers,
		quietLook: look.quiet,
		siteMusic,
		siteSnow,
		siteSounds: !muted,
		skipChestRoll,
	};
}

/**
 * One website choice of the shared list (#668). It shows what this browser
 * does now, which is what the other switches for it show too (the menus, the
 * speaker button, the chest window), and saves it on the account. Snow and
 * the music are here while their season is on.
 */
export function SiteChoiceRow({
	setting,
	settingKey,
}: {
	setting: ListedSetting;
	settingKey: SiteChoiceKey;
}) {
	const { look } = useLook();
	const season = useSeason();
	const music = useMusicToggle();
	const setChoice = useSetSiteChoice();
	const values = useSiteChoiceValues();
	const offered =
		(settingKey !== "siteSnow" || season === "christmas") &&
		(settingKey !== "siteMusic" || music !== null);
	if (!offered) {
		return null;
	}
	const change = (on: boolean) => {
		if (settingKey === "siteMusic") {
			music?.set(on);
			return;
		}
		setChoice(settingKey, on);
		if (settingKey === "siteSounds" && on) {
			playSfx("tick");
		}
	};
	const docked = settingKey === "navDock";
	const row = (
		<PlayerSettingRow
			// The rail beside the page is for wide windows only.
			className={docked ? "max-md:hidden" : undefined}
			disabled={docked && (look.fullWidth || look.quiet)}
			label={sentenceLabel(setting.label)}
			onChange={(value) => change(value === true)}
			setting={setting}
			value={values[settingKey]}
		/>
	);
	// Marked, so the press itself does not also start the music.
	return settingKey === "siteMusic" ? (
		<div {...{ [MUSIC_TOGGLE_ATTR]: "" }}>{row}</div>
	) : (
		row
	);
}

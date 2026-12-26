"use client";

import type { ComponentProps } from "react";

import { useT } from "@/i18n/provider";
import { settingAnchor } from "@/lib/settings-index";

import { MvmUpgradeOrder } from "./mvm-upgrade-order";
import { PlayerSettingRow } from "./player-setting-rows";

/**
 * One line of the game settings: the shared line, or for the MvM upgrade order
 * its own list. Apart from the shared line, so the other settings pages do not
 * load every upgrade of every class.
 */
export function GameSettingRow(props: ComponentProps<typeof PlayerSettingRow>) {
	const t = useT();
	const { disabled = false, locked = false, setting } = props;
	if (setting.key !== "mvmUpgradeOrder") {
		return <PlayerSettingRow {...props} />;
	}
	const about = props.description ?? setting.description;
	return (
		<MvmUpgradeOrder
			description={typeof about === "string" ? t(about) : about}
			disabled={locked || disabled}
			id={settingAnchor(setting.key)}
			label={t(props.label ?? setting.label)}
			onChange={props.onChange}
			value={String(props.value)}
		/>
	);
}

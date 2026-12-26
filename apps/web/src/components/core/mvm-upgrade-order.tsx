"use client";

import {
	groupFirst,
	groupsOf,
	MVM_CLASSES,
	MVM_UPGRADE_GROUPS,
	MVM_UPGRADE_PICKS,
	type MvmUpgradeOrder as Order,
	readUpgradeOrder,
	togglePick,
	upgradesOf,
	writeUpgradeOrder,
} from "@hype/contracts/mvm-upgrade-order";
import { Button } from "@hype/ui/components/button";
import { type ReactNode, useState } from "react";

import { useT } from "@/i18n/provider";
import type { Translate } from "@/i18n/translate";

import { OptionSelect, SettingRow } from "./setting-controls";

const NO_ORDER: Order = { groups: [], picks: [] };

const isOwn = ({ groups, picks }: Order) =>
	groups.length > 0 || picks.length > 0;

const SKIPPED =
	"Skipped ones are only bought if you pick them. Extended ones are only on maps that have them.";

/** What the numbers below mean for the order the class has now. */
function hintOf(t: Translate, order: Order): string {
	if (order.groups.length > 0) {
		return `${t("Bought from the top. In each group, the numbers come first.")} ${t(SKIPPED)}`;
	}
	return order.picks.length > 0
		? `${t("The numbers are bought first, then the rest in Titan's order.")} ${t(SKIPPED)}`
		: `${t("Titan's order. Press an upgrade to buy it first, or put a whole group first.")} ${t(SKIPPED)}`;
}

/**
 * The player's own order of MvM auto-upgrade, per class: which of weapons,
 * body and canteen comes first, and the single upgrades that do. In game it is
 * !upgradeorder. Each press is saved.
 */
export function MvmUpgradeOrder({
	description,
	disabled,
	id,
	label,
	onChange,
	value,
}: {
	description?: ReactNode;
	disabled: boolean;
	id: string;
	label: string;
	onChange: (value: string) => void;
	value: string;
}) {
	const t = useT();
	const [classId, setClassId] = useState(MVM_CLASSES[0]?.id ?? 1);
	const order = readUpgradeOrder(value, classId);
	const upgrades = upgradesOf(classId);
	const full = order.picks.length >= MVM_UPGRADE_PICKS;
	const save = (next: Order) =>
		onChange(writeUpgradeOrder(value, classId, next));
	return (
		<div className="pb-3">
			<SettingRow description={description} id={id} label={label}>
				<OptionSelect
					aria-label={t("{setting}: class", { setting: label })}
					onChange={(next) => setClassId(Number(next))}
					options={MVM_CLASSES.map((entry) => ({
						label: isOwn(readUpgradeOrder(value, entry.id))
							? t("{name} (your order)", { name: entry.label })
							: entry.label,
						value: entry.id,
					}))}
					value={classId}
				/>
			</SettingRow>
			<div className="space-y-3">
				<div className="flex items-center justify-between gap-3">
					<p className="text-muted-foreground text-xs" role="status">
						{full
							? t(
									"All {count} picks are used. Press a number to take it back.",
									{ count: MVM_UPGRADE_PICKS }
								)
							: hintOf(t, order)}
					</p>
					<Button
						disabled={disabled || !isOwn(order)}
						onClick={() => save(NO_ORDER)}
						size="xs"
						variant="ghost"
					>
						{t("Titan's order")}
					</Button>
				</div>
				{groupsOf(order).map((group, place) => {
					const title = t(
						MVM_UPGRADE_GROUPS.find(({ id: groupId }) => groupId === group)
							?.label ?? ""
					);
					const first = place === 0 && order.groups.length > 0;
					return (
						<fieldset className="space-y-1.5" key={group}>
							<legend className="sr-only">{title}</legend>
							<div className="flex items-center gap-2">
								<span aria-hidden="true" className="font-medium text-xs">
									{order.groups.length > 0 ? `${place + 1}. ` : ""}
									{title}
								</span>
								<Button
									aria-label={
										first
											? t("First: {group}", { group: title })
											: t("Put first: {group}", { group: title })
									}
									aria-pressed={first}
									disabled={disabled || first}
									onClick={() => save(groupFirst(order, group))}
									size="xs"
									variant="ghost"
								>
									{first ? t("First") : t("Put first")}
								</Button>
							</div>
							<div className="flex flex-wrap gap-1.5">
								{upgrades
									.filter((upgrade) => upgrade.group === group)
									.map((upgrade) => {
										const pick = order.picks.indexOf(upgrade.id);
										const picked = pick !== -1;
										return (
											<Button
												aria-pressed={picked}
												disabled={disabled || (full && !picked)}
												key={upgrade.id}
												onClick={() => save(togglePick(order, upgrade.id))}
												size="xs"
												variant={picked ? "default" : "outline"}
											>
												{picked ? `${pick + 1}. ` : ""}
												{upgrade.label}
											</Button>
										);
									})}
							</div>
						</fieldset>
					);
				})}
			</div>
		</div>
	);
}

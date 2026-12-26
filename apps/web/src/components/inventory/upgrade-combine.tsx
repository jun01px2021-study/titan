"use client";

// Pick the duplicates that go into a copy (#265), with the level it has after.
import { formatSerial } from "@hype/contracts/item-history-limits";
import type {
	CombineView,
	Duplicate,
} from "@hype/contracts/item-upgrade-schema";
import { COMBINE_MAX } from "@hype/contracts/item-upgrades";
import {
	addItemXp,
	ITEM_MAX_LEVEL,
	itemXpForLevel,
} from "@hype/contracts/item-xp";
import { Button } from "@hype/ui/components/button";
import { Checkbox } from "@hype/ui/components/checkbox";
import { useState } from "react";
import { HoldButton } from "@/components/core/micro/hold-button";
import { WindowList } from "@/components/core/window-list";
import { useT } from "@/i18n/provider";
import type { Translate } from "@/i18n/translate";
import { formatNumber } from "@/lib/format";

import { useCombine } from "./use-upgrades";

/** "Level 12, 300 of 3,450 XP", or "Level 100". */
export const levelText = (level: number, xp: number, t: Translate): string =>
	level >= ITEM_MAX_LEVEL
		? t("Level {level}, the highest", { level })
		: t("Level {level}, {xp} of {next} XP", {
				level,
				xp: formatNumber(xp),
				next: formatNumber(itemXpForLevel(level)),
			});

const combineLabel = (count: number, t: Translate): string =>
	count === 1
		? t("Hold to combine {count} copy", { count })
		: t("Hold to combine {count} copies", { count });

function DuplicateRow({
	copy,
	disabled,
	onToggle,
	picked,
}: {
	copy: Duplicate;
	disabled: boolean;
	onToggle: () => void;
	picked: boolean;
}) {
	const t = useT();
	return (
		// biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox is inside it
		<label className="flex min-h-9 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted/70">
			<Checkbox
				checked={picked}
				disabled={disabled}
				onCheckedChange={onToggle}
			/>
			<span className="min-w-0 flex-1 truncate">
				{t("Level {level}", { level: copy.level })}
				{copy.serial === null ? null : (
					<span className="text-muted-foreground">
						{" "}
						· {formatSerial(copy.serial)}
					</span>
				)}
			</span>
			<span className="text-muted-foreground text-xs tabular-nums">
				{t("+{xp} XP", { xp: formatNumber(copy.gives) })}
			</span>
		</label>
	);
}

export function UpgradeCombine({
	id,
	view,
}: {
	id: string;
	view: CombineView;
}) {
	const t = useT();
	const { closed, duplicates, level, xp } = view;
	const [picks, setPicks] = useState<ReadonlySet<string>>(new Set());
	const combine = useCombine(id, () => setPicks(new Set()));
	const note =
		closed ??
		(duplicates.length === 0
			? t(
					"You have no other copy that can go in. Copies that are equipped, a favourite, in a trade, wrapped, Shiny or changed (paint, a name, a kill count) stay out."
				)
			: null);
	if (note) {
		return <p className="text-sm">{note}</p>;
	}
	// A copy that left meanwhile is no longer picked.
	const used = duplicates.filter((copy) => picks.has(copy.id));
	const full = used.length >= COMBINE_MAX;
	const after = addItemXp(
		{ level, xp },
		used.reduce((sum, { gives }) => sum + gives, 0)
	);
	const toggle = (copy: Duplicate) =>
		setPicks((now) => {
			const next = new Set(now);
			if (!next.delete(copy.id)) {
				next.add(copy.id);
			}
			return next;
		});
	const most = duplicates.slice(0, COMBINE_MAX);
	return (
		<div className="grid gap-2">
			<WindowList
				aria-label={t("Your other copies")}
				className="md:max-h-44"
				count={duplicates.length}
			>
				{duplicates.map((copy) => {
					const picked = picks.has(copy.id);
					return (
						<li key={copy.id}>
							<DuplicateRow
								copy={copy}
								disabled={combine.isPending || (full && !picked)}
								onToggle={() => toggle(copy)}
								picked={picked}
							/>
						</li>
					);
				})}
			</WindowList>
			<p aria-live="polite" className="text-sm tabular-nums" role="status">
				{used.length === 0
					? t("Now: {level}", { level: levelText(level, xp, t) })
					: t("After: {level}", { level: levelText(after.level, after.xp, t) })}
			</p>
			<div className="flex flex-wrap items-center gap-2">
				<HoldButton
					busy={combine.isPending}
					className="max-sm:w-full"
					disabled={used.length === 0 || combine.isPending}
					onConfirm={() =>
						combine.mutate({ copies: used.map((copy) => copy.id) })
					}
					size="sm"
					variant="outline"
				>
					{used.length === 0
						? t("Pick copies to combine")
						: combineLabel(used.length, t)}
				</HoldButton>
				<Button
					disabled={combine.isPending}
					onClick={() =>
						setPicks(
							new Set(used.length > 0 ? [] : most.map((copy) => copy.id))
						)
					}
					size="sm"
					variant="ghost"
				>
					{used.length > 0
						? t("Clear")
						: t("Pick {count}", { count: most.length })}
				</Button>
			</div>
		</div>
	);
}

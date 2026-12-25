"use client";

/**
 * The farm's Idle pay menu: what the ripe crops earned, the button that
 * collects it, today's limit and what each crop earns an hour. Presentational
 * like the other menus (farm-sheets.tsx).
 */
import { Button } from "@hype/ui/components/button";

import { CurrencyText } from "@/components/core/currency-amount";
import { Credits, Num } from "@/components/core/num";
import { CropArt } from "./farm-art-crops";
import { FarmSheet, type FarmSheetProps } from "./farm-sheets";

export interface FarmIdleCropRow {
	/** What it adds to the pay of the whole farm, for the crops that do. */
	boost: string | null;
	id: string;
	name: string;
	/** What one of them earns an hour, in words. */
	pay: string;
	/** How many of them are ripe now. */
	ripe: number;
}

export function FarmIdleSheet({
	open,
	onOpenChange,
	boost,
	canCollect,
	cents,
	crops,
	note,
	onCollect,
	pending,
	status,
	xp,
}: FarmSheetProps & {
	/** What the farm's buildings add to the pay, null without one. */
	boost: string | null;
	/** Whether a press pays anything now. */
	canCollect: boolean;
	/** Credits (cents) that wait. */
	cents: number;
	crops: readonly FarmIdleCropRow[];
	/** Today's pay against the limit. */
	note: string;
	onCollect: () => void;
	pending: boolean;
	/** What the farm earns now, or why nothing can be collected. */
	status: string;
	/** XP that waits. */
	xp: number;
}) {
	return (
		<FarmSheet
			footer={
				<span className="tf-sheet-soft">
					<CurrencyText>{note}</CurrencyText>
				</span>
			}
			lead="A ripe crop you leave in its bed earns credits and XP every hour, until you harvest it."
			onOpenChange={onOpenChange}
			open={open}
			title="Idle pay"
		>
			<div className="grid grid-cols-2">
				<div className="tf-sheet-shelf flex flex-col items-center gap-2 p-5 text-center">
					<p className="font-display font-extrabold text-2xl tabular-nums leading-none">
						<Credits cents={cents} />
					</p>
					<p className="tf-sheet-soft text-xs">credits waiting</p>
				</div>
				<div className="tf-sheet-shelf flex flex-col items-center gap-2 p-5 text-center">
					<p className="font-display font-extrabold text-2xl tabular-nums leading-none">
						<Num value={xp} />
					</p>
					<p className="tf-sheet-soft text-xs">XP waiting</p>
				</div>
			</div>
			<div className="space-y-2 px-5 pt-1 pb-4">
				<Button
					busy={pending}
					className="tf-sheet-button h-10 w-full text-base"
					disabled={!canCollect}
					onClick={onCollect}
				>
					{pending ? "Collecting" : "Collect"}
				</Button>
				<p className="tf-sheet-soft text-center text-[13px]">
					<CurrencyText>{status}</CurrencyText>
				</p>
				{boost ? (
					<p className="tf-sheet-owned text-center text-[13px]">{boost}</p>
				) : null}
			</div>
			<ul>
				{crops.map((crop) => (
					<li
						className="tf-sheet-shelf flex items-center gap-3 px-4 py-3"
						key={crop.id}
					>
						<span
							aria-hidden="true"
							className="tf-sheet-slot size-12 shrink-0 p-1"
						>
							<CropArt className="size-full" id={crop.id} stage={3} />
						</span>
						<div className="min-w-0 flex-1 space-y-1">
							<p className="font-display font-extrabold text-base uppercase leading-none">
								{crop.name}
							</p>
							<p className="tf-sheet-facts text-xs">
								<CurrencyText>{crop.pay}</CurrencyText>
							</p>
							{crop.boost ? (
								<p className="tf-sheet-soft text-xs">{crop.boost}</p>
							) : null}
						</div>
						{crop.ripe > 0 ? (
							<span className="tf-sheet-owned shrink-0 text-xs tabular-nums">
								<Num value={crop.ripe} /> ripe
							</span>
						) : null}
					</li>
				))}
			</ul>
		</FarmSheet>
	);
}

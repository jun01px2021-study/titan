"use client";

/**
 * The farm's Land menu: the next plot of land and the soil of every bed,
 * bought with credits. Presentational like the other menus (farm-sheets.tsx):
 * it shows the rows it is given and reports what was bought. Both ask once
 * more before they take the credits.
 */
import { ConfirmButton } from "@/components/core/confirm-button";
import { Credits, Num } from "@/components/core/num";
import { formatCredits } from "@/lib/format";

import { CropArt } from "./farm-art-crops";
import { FarmSheet, type FarmSheetProps } from "./farm-sheets";

export interface FarmPlotForSale {
	/** The number the new bed gets. */
	bed: number;
	/** Price in credit cents. */
	price: number;
}

export interface FarmSoilRow {
	bed: number;
	/** The crop in the bed, null for an empty one. */
	cropId: string | null;
	/** Percent less water its soil takes now. */
	lessWater: number;
	/** The next soil, null at the best one. */
	next: { lessWater: number; name: string; price: number; tier: number } | null;
	soil: string;
}

/** Which purchase is on its way: a bed number, "land" for the plot. */
export type FarmLandPending = number | "land" | null;

function BuyButton({
	credits,
	label,
	onBuy,
	pending,
	price,
	text,
	title,
	working,
}: {
	credits: number | null;
	/** What the button says to a screen reader. */
	label: string;
	onBuy: () => void;
	pending: boolean;
	price: number;
	text: string;
	title: string;
	working: boolean;
}) {
	const short = credits !== null && credits < price;
	const shown = working ? "Buying" : text;
	return (
		<div className="flex shrink-0 flex-col items-end gap-1.5">
			<span className="flex items-center gap-1 font-display font-extrabold text-base tabular-nums">
				<Credits cents={price} />
			</span>
			<ConfirmButton
				busy={pending}
				className="tf-sheet-button"
				confirmLabel="Buy"
				description={`This costs ${formatCredits(price, { unit: true })}.`}
				disabled={credits === null || short}
				label={label}
				onConfirm={onBuy}
				title={title}
				variant="default"
			>
				{shown}
			</ConfirmButton>
			{short ? (
				<span className="tf-sheet-accent font-medium text-[11px]">
					Not enough credits
				</span>
			) : null}
		</div>
	);
}

export function FarmLandSheet({
	open,
	onOpenChange,
	credits,
	land,
	onBuyLand,
	onBuySoil,
	pending,
	soils,
}: FarmSheetProps & {
	/** The player's credits in cents, or null when not known. */
	credits: number | null;
	/** The next plot for sale, null once the farm has them all. */
	land: FarmPlotForSale | null;
	onBuyLand: (bed: number) => void;
	onBuySoil: (bed: number, tier: number) => void;
	pending: FarmLandPending;
	soils: readonly FarmSoilRow[];
}) {
	return (
		<FarmSheet
			footer={
				credits === null ? null : (
					<>
						<span className="tf-sheet-soft">Your credits</span>
						<span className="flex items-center gap-1.5 font-display font-extrabold text-lg tabular-nums">
							<Credits cents={credits} />
						</span>
					</>
				)
			}
			lead="More land is one more bed. Better soil makes the crops in a bed need less water."
			onOpenChange={onOpenChange}
			open={open}
			title="Land"
		>
			<div className="tf-sheet-note flex items-center gap-3 px-4 py-3">
				<div className="min-w-0 flex-1 space-y-1">
					<p className="font-display font-extrabold text-base uppercase leading-none">
						{land ? `Bed ${land.bed}` : "All land bought"}
					</p>
					<p className="text-[13px] leading-snug">
						{land
							? "Grow one more crop at the same time. The next plot costs more."
							: `Your farm has all ${soils.length} beds.`}
					</p>
				</div>
				{land ? (
					<BuyButton
						credits={credits}
						label={`Buy land for bed ${land.bed}`}
						onBuy={() => onBuyLand(land.bed)}
						pending={pending !== null}
						price={land.price}
						text="Buy land"
						title={`Buy land for bed ${land.bed}?`}
						working={pending === "land"}
					/>
				) : null}
			</div>
			<ul>
				{soils.map((row) => {
					const { next } = row;
					return (
						<li
							className="tf-sheet-shelf flex items-center gap-3 px-4 py-3"
							key={row.bed}
						>
							<span aria-hidden="true" className="tf-sheet-slot w-14 shrink-0">
								{row.cropId ? (
									<CropArt className="size-full" id={row.cropId} stage={3} />
								) : null}
							</span>
							<div className="min-w-0 flex-1 space-y-1">
								<p className="font-display font-extrabold text-base uppercase leading-none">
									Bed <Num value={row.bed} />
								</p>
								<p className="tf-sheet-soft text-[13px] leading-snug">
									{row.lessWater > 0
										? `${row.soil}, ${row.lessWater}% less water`
										: row.soil}
								</p>
								<p className="tf-sheet-facts text-xs">
									{next
										? `Next: ${next.name}, ${next.lessWater}% less water.`
										: "The best soil there is."}
								</p>
							</div>
							{next ? (
								<BuyButton
									credits={credits}
									label={`Buy ${next.name} for bed ${row.bed}`}
									onBuy={() => onBuySoil(row.bed, next.tier)}
									pending={pending !== null}
									price={next.price}
									text="Buy soil"
									title={`Put ${next.name} in bed ${row.bed}?`}
									working={pending === row.bed}
								/>
							) : null}
						</li>
					);
				})}
			</ul>
		</FarmSheet>
	);
}

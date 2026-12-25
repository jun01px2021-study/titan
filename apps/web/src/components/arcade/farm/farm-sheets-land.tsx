"use client";

import type { FarmBuildingId } from "@hype/contracts/farm-buildings";
/**
 * The farm's Land menu: the next plot of land, the buildings and the soil of
 * every bed, bought with credits. Presentational like the other menus
 * (farm-sheets.tsx): it shows the rows it is given and reports what was
 * bought. All ask once more before they take the credits.
 */
import {
	GetCurrencyButton,
	MissingNote,
} from "@/components/commerce/swap/get-currency-button";

import { ConfirmButton } from "@/components/core/confirm-button";
import { Credits, Num } from "@/components/core/num";
import { formatCredits } from "@/lib/format";

import { CropArt } from "./farm-art-crops";
import { FarmSheet, type FarmSheetProps, farmKeep } from "./farm-sheets";

export interface FarmPlotForSale {
	/** The number the new bed gets. */
	bed: number;
	/** Price in credit cents. */
	price: number;
}

export interface FarmBuildingRow {
	blurb: string;
	/** What it adds to the idle pay, in words. */
	boost: string;
	id: FarmBuildingId;
	name: string;
	owned: boolean;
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

/** Which purchase is on its way: a bed number for its soil, "land" for the
 * plot, a building by its id. */
export type FarmLandPending = FarmBuildingId | number | "land" | null;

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
			{short ? (
				<GetCurrencyButton
					amount={price - credits}
					className="tf-sheet-button"
					currency="credits"
					keep={farmKeep("land")}
					size="sm"
				/>
			) : (
				<ConfirmButton
					busy={pending}
					className="tf-sheet-button"
					confirmLabel="Buy"
					description={`This costs ${formatCredits(price, { unit: true })}.`}
					disabled={credits === null}
					label={label}
					onConfirm={onBuy}
					title={title}
					variant="default"
				>
					{shown}
				</ConfirmButton>
			)}
			{short ? (
				<MissingNote
					amount={price - credits}
					className="tf-sheet-accent font-medium text-[11px]"
					currency="credits"
				/>
			) : null}
		</div>
	);
}

/** The name over one part of the menu. */
function Part({ children }: { children: string }) {
	return (
		<h3 className="px-4 pt-5 pb-2 font-display font-extrabold text-lg uppercase leading-none">
			{children}
		</h3>
	);
}

export function FarmLandSheet({
	open,
	onOpenChange,
	buildings,
	credits,
	land,
	onBuyBuilding,
	onBuyLand,
	onBuySoil,
	pending,
	soils,
}: FarmSheetProps & {
	buildings: readonly FarmBuildingRow[];
	/** The player's credits in cents, or null when not known. */
	credits: number | null;
	/** The next plot for sale, null once the farm has them all. */
	land: FarmPlotForSale | null;
	onBuyBuilding: (id: FarmBuildingId) => void;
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
			lead="More land is one more bed. Buildings raise your idle pay. Better soil makes the crops in a bed need less water."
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
			<Part>Buildings</Part>
			<p className="tf-sheet-soft px-4 pb-3 text-[13px] leading-snug">
				Each one stands on your farm for good. Your idle pay fills up sooner,
				and its daily limit and the weekly farm limit stay the same.
			</p>
			<ul>
				{buildings.map((row) => (
					<li
						className="tf-sheet-shelf flex items-center gap-3 px-4 py-3"
						key={row.id}
					>
						<div className="min-w-0 flex-1 space-y-1">
							<p className="font-display font-extrabold text-base uppercase leading-none">
								{row.name}
							</p>
							<p className="tf-sheet-soft text-[13px] leading-snug">
								{row.blurb}
							</p>
							<p className="tf-sheet-facts text-xs">{row.boost}</p>
						</div>
						{row.owned ? (
							<span className="tf-sheet-owned shrink-0 text-xs">
								On your farm
							</span>
						) : (
							<BuyButton
								credits={credits}
								label={`Buy ${row.name}`}
								onBuy={() => onBuyBuilding(row.id)}
								pending={pending !== null}
								price={row.price}
								text="Buy"
								title={`Buy ${row.name}?`}
								working={pending === row.id}
							/>
						)}
					</li>
				))}
			</ul>
			<Part>Soil</Part>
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

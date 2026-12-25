"use client";

/**
 * The beds of the farm as a row of small buttons over the toolbelt: what
 * grows in each, how far it is and which one the farm shows. The tools work
 * on the bed that is picked here. At the end of the row are the menus of the
 * idle pay and the land (more beds, better soil); a visitor gets the beds
 * alone. Rows are built from the server's answer (farm-rows.tsx); no rule
 * lives here.
 */
import "./farm-beds.css";

import { useEffect, useId, useRef } from "react";

import { CropArt, FARM_STAGE_NAMES, type FarmStage } from "./farm-art-crops";
import { cssVars } from "./farm-scene-hooks";

/** One bed and the crop in it, null for an empty bed. */
export interface FarmBedRow {
	/** The bed's number, from 1. */
	bed: number;
	crop: { id: string; name: string } | null;
	/** 0 to 1 of the water the crop needs. */
	progress: number;
	ripe: boolean;
	/** The soil's tier, 0 for plain dirt. */
	soil: number;
	stage: FarmStage;
	/** Drips the crop needs from planting to Harvest, 0 for an empty bed. */
	water: number;
}

/** A bed in words, for a screen reader. */
export function bedText({ crop, progress, ripe, stage }: FarmBedRow): string {
	if (!crop) {
		return "The bed is empty.";
	}
	if (ripe) {
		return `${crop.name} is ready to harvest.`;
	}
	const percent = Math.floor(Math.min(1, Math.max(0, progress)) * 100);
	return `${crop.name}: ${FARM_STAGE_NAMES[stage]}, ${percent}% grown.`;
}

export function FarmBeds({
	beds,
	idle,
	picked,
	onIdle,
	onLand,
	onPick,
}: {
	beds: readonly FarmBedRow[];
	/** Idle pay that waits, in words, and whether it can be collected. */
	idle?: { ready: boolean; text: string };
	picked: number;
	/** Open the Idle pay menu. */
	onIdle?: () => void;
	/** Open the Land menu. */
	onLand?: () => void;
	onPick: (bed: number) => void;
}) {
	const group = useId();
	const row = useRef<HTMLFieldSetElement>(null);
	// A farm with more beds than fit scrolls sideways to the picked one.
	useEffect(() => {
		const el = row.current;
		const on = el?.querySelector<HTMLElement>(`[data-bed="${picked}"]`);
		if (el && on) {
			el.scrollLeft = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2;
		}
	}, [picked]);
	return (
		<div className="tf-beds-bar">
			<fieldset className="tf-beds" ref={row}>
				<legend className="sr-only">Beds</legend>
				{beds.map((bed) => (
					<label
						className="tf-bed-tab"
						data-bed={bed.bed}
						data-ripe={bed.ripe ? "" : undefined}
						key={bed.bed}
					>
						<input
							checked={bed.bed === picked}
							className="sr-only"
							name={group}
							onChange={() => onPick(bed.bed)}
							type="radio"
							value={bed.bed}
						/>
						<span className="sr-only">
							Bed {bed.bed}. {bedText(bed)}
						</span>
						<span aria-hidden="true" className="tf-bed-tab-no tabular-nums">
							{bed.bed}
						</span>
						{bed.crop ? (
							<CropArt
								className="tf-bed-tab-art"
								id={bed.crop.id}
								stage={bed.stage}
							/>
						) : null}
						<span
							aria-hidden="true"
							className="tf-bed-tab-bar"
							style={cssVars({ "--progress": Math.min(1, bed.progress) })}
						/>
					</label>
				))}
			</fieldset>
			{idle ? (
				<button
					aria-haspopup="dialog"
					className="tf-beds-tool"
					data-ready={idle.ready ? "" : undefined}
					onClick={onIdle}
					type="button"
				>
					<span>Idle pay</span>
					<span className="tabular-nums">{idle.text}</span>
				</button>
			) : null}
			{onLand ? (
				<button
					aria-haspopup="dialog"
					className="tf-beds-tool"
					onClick={onLand}
					type="button"
				>
					Land
				</button>
			) : null}
		</div>
	);
}

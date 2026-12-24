"use client";

/**
 * What the player chooses from in a fight: the five crops with their price in
 * scrap, and the shovel to dig one up. Under it stands what the choice does.
 * The pictures are taken of the 3D field's own models once it is up.
 */
import {
	DEFENCE_CROP_IDS,
	DEFENCE_CROPS,
	type DefenceTwist,
} from "@hype/contracts/farm-defence-rules";
import { type ReactNode, useId } from "react";

import { formatNumber } from "@/lib/format";
import { Tf2ItemArt } from "../farm-art-tf2";
import type { CropPictures } from "./defence-3d-pictures";
import { DefenceCropArt } from "./defence-art";
import { cropFacts, type DefenceTool } from "./defence-text";

function Tool({
	children,
	disabled = false,
	group,
	label,
	onPick,
	picked,
	price,
	short = 0,
	value,
}: {
	children: ReactNode;
	disabled?: boolean;
	group: string;
	label: string;
	onPick: (tool: DefenceTool) => void;
	picked: boolean;
	/** What stands under the name. */
	price: string;
	/** The scrap the player is short of it. */
	short?: number;
	value: DefenceTool;
}) {
	return (
		<label className="fd-tool" data-short={short > 0 ? "" : undefined}>
			<input
				checked={picked}
				className="sr-only"
				disabled={disabled}
				name={group}
				onChange={() => onPick(value)}
				type="radio"
				value={value}
			/>
			<span className="fd-tool-picture">
				{children}
				{short > 0 ? (
					<span className="fd-tool-short tabular-nums">
						{formatNumber(short)} short
					</span>
				) : null}
			</span>
			<span className="fd-tool-name">{label}</span>
			<span className="fd-tool-price tabular-nums">{price}</span>
		</label>
	);
}

export function DefenceBelt({
	note,
	onPick,
	pictures,
	scrap,
	tool,
	twist,
}: {
	/** Why the last move was not possible, or null. */
	note: string | null;
	onPick: (tool: DefenceTool) => void;
	/** The crops as they look in 3D; without one the flat art shows. */
	pictures: CropPictures;
	scrap: number;
	tool: DefenceTool;
	twist: DefenceTwist;
}) {
	const group = useId();
	return (
		<div className="fd-belt">
			<fieldset className="fd-tools">
				<legend className="sr-only">What to do on a tile</legend>
				{DEFENCE_CROP_IDS.map((id) => {
					const { name, price } = DEFENCE_CROPS[id];
					const banned = twist.ban === id;
					const picture = pictures[id];
					return (
						<Tool
							disabled={banned}
							group={group}
							key={id}
							label={name}
							onPick={onPick}
							picked={tool === id}
							price={banned ? "Sold out" : formatNumber(price)}
							short={banned ? 0 : Math.max(0, price - scrap)}
							value={id}
						>
							{picture ? (
								// biome-ignore lint/performance/noImgElement: a picture made in this browser, with nothing for next/image to do.
								<img
									alt=""
									className="fd-tool-art"
									height={224}
									src={picture}
									width={224}
								/>
							) : (
								<DefenceCropArt className="fd-tool-art" id={id} />
							)}
						</Tool>
					);
				})}
				<Tool
					group={group}
					label="Dig up"
					onPick={onPick}
					picked={tool === "dig"}
					price="Half back"
					value="dig"
				>
					<Tf2ItemArt className="fd-tool-art" item="plant" />
				</Tool>
			</fieldset>
			<p className="fd-note" data-refused={note ? "" : undefined} role="status">
				{note ??
					(tool === "dig"
						? "Tap a crop to dig it up. You get half of its scrap back."
						: `${DEFENCE_CROPS[tool].blurb} ${cropFacts(tool)}`)}
			</p>
		</div>
	);
}

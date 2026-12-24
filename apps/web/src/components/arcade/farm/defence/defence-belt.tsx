"use client";

/**
 * What the player chooses from in a fight: the five crops with their price in
 * scrap, and the shovel to dig one up. Under it stands what the choice does.
 */
import {
	DEFENCE_CROP_IDS,
	DEFENCE_CROPS,
	type DefenceTwist,
} from "@hype/contracts/farm-defence-rules";
import { type ReactNode, useId } from "react";

import { formatNumber } from "@/lib/format";
import { Tf2ItemArt } from "../farm-art-tf2";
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
	short = false,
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
	/** More than the player has. */
	short?: boolean;
	value: DefenceTool;
}) {
	return (
		<label className="fd-tool" data-short={short ? "" : undefined}>
			<input
				checked={picked}
				className="sr-only"
				disabled={disabled}
				name={group}
				onChange={() => onPick(value)}
				type="radio"
				value={value}
			/>
			{children}
			<span className="fd-tool-name">{label}</span>
			<span className="fd-tool-price tabular-nums">{price}</span>
		</label>
	);
}

export function DefenceBelt({
	note,
	onPick,
	scrap,
	tool,
	twist,
}: {
	/** Why the last move was not possible, or null. */
	note: string | null;
	onPick: (tool: DefenceTool) => void;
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
					return (
						<Tool
							disabled={banned}
							group={group}
							key={id}
							label={name}
							onPick={onPick}
							picked={tool === id}
							price={banned ? "Sold out" : formatNumber(price)}
							short={!banned && scrap < price}
							value={id}
						>
							<DefenceCropArt className="fd-tool-art" id={id} />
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

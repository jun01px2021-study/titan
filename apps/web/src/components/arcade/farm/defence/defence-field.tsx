"use client";

/**
 * The field of Farm defence: 5 lanes of 8 tiles with the barn on the left.
 * Each tile is a button. In 3D (use-defence-3d.ts) the buttons lie on the
 * ground of the picture and the canvas shows the rest; on the flat field the
 * robots, shots and blasts lie over them and take no clicks. It draws what it
 * is given and holds no rule.
 */
import "./defence-field.css";

import type {
	FieldCrop,
	FieldEffect,
	FieldRobot,
} from "@hype/contracts/farm-defence-game";
import { DEFENCE } from "@hype/contracts/farm-defence-rules";
import { Loader2Icon } from "lucide-react";
import { type KeyboardEvent, useState } from "react";

import { ShowIn3dButton } from "@/components/site/show-in-3d";
import { cssVars } from "../farm-scene-hooks";
import { TILE_LAYER } from "./defence-3d-view";
import { DefenceCropArt, DefenceRobotArt } from "./defence-art";
import type { DefenceView } from "./defence-loop";
import {
	type DefenceTool,
	fieldAt,
	laneAt,
	tileByKey,
	tileText,
	toolFits,
} from "./defence-text";
import type { Field3d } from "./use-defence-3d";
import type { DefenceBanner } from "./use-defence-moments";

const TILES = Array.from(
	{ length: DEFENCE.lanes * DEFENCE.tiles },
	(_, index) => index
);

/** What is left of a crop or a robot, shown once it is hurt. */
function Health({ hp, maxHp }: { hp: number; maxHp: number }) {
	if (hp >= maxHp) {
		return null;
	}
	return (
		<span
			className="fd-health"
			style={cssVars({ "--left": Math.max(0, hp) / maxHp })}
		/>
	);
}

function TileCrop({ crop }: { crop: FieldCrop }) {
	return (
		<>
			<DefenceCropArt className="fd-tile-art" id={crop.kind} />
			{crop.level > 1 ? (
				<span aria-hidden className="fd-level tabular-nums">
					{crop.level}
				</span>
			) : null}
			<Health hp={crop.hp} maxHp={crop.maxHp} />
		</>
	);
}

function Robot({ robot }: { robot: FieldRobot }) {
	return (
		<span
			className="fd-robot"
			data-giant={robot.kind === "giant" ? "" : undefined}
			data-soaked={robot.soaked > 0 ? "" : undefined}
			style={cssVars({
				"--lane": laneAt(robot.lane),
				"--x": fieldAt(robot.x),
			})}
		>
			<DefenceRobotArt kind={robot.kind} />
			<Health hp={robot.hp} maxHp={robot.maxHp} />
		</span>
	);
}

function Effect({ effect }: { effect: FieldEffect }) {
	const at = fieldAt(effect.x);
	const from = effect.from === null ? at : fieldAt(effect.from);
	return (
		<>
			{effect.from === null ? null : (
				<span
					className="fd-shot"
					data-kind={effect.kind}
					style={cssVars({
						"--from": Math.min(from, at),
						"--lane": laneAt(effect.lane),
						"--length": Math.abs(at - from),
					})}
				/>
			)}
			{effect.kind === "shot" ? null : (
				<span
					className="fd-effect"
					data-kind={effect.kind}
					style={cssVars({ "--lane": laneAt(effect.lane), "--x": at })}
				/>
			)}
		</>
	);
}

export function DefenceField({
	banner,
	field,
	lit,
	onTile,
	tool,
	view,
}: {
	/** The words over the field while a wave starts or ends. */
	banner: DefenceBanner | null;
	field: Field3d;
	/** Shows the tiles the tool can be used on. */
	lit: boolean;
	onTile: (lane: number, tile: number) => void;
	tool: DefenceTool;
	view: DefenceView;
}) {
	const flat = field.mode === "flat";
	/** The one tile the Tab key stops at; arrow keys move it. */
	const [stop, setStop] = useState(0);
	const crops = new Map(
		view.crops.map((crop) => [crop.lane * DEFENCE.tiles + crop.tile, crop])
	);
	const onKey = (event: KeyboardEvent<HTMLButtonElement>) => {
		const next = tileByKey(stop, event.key);
		if (next === null) {
			return;
		}
		event.preventDefault();
		setStop(next);
		event.currentTarget.parentElement
			?.querySelector<HTMLElement>(`[data-tile="${next}"]`)
			?.focus();
	};
	return (
		<div className="fd-field" data-field={field.mode}>
			{field.drawn ? (
				<canvas aria-hidden className="fd-canvas" ref={field.canvas} />
			) : null}
			{flat ? <span aria-hidden className="fd-barn" /> : null}
			<fieldset
				className="fd-tiles"
				data-lit={lit ? "" : undefined}
				style={
					field.mode === "up" && field.tiles
						? { ...TILE_LAYER, transform: field.tiles }
						: undefined
				}
			>
				<legend className="sr-only">
					The field: {DEFENCE.lanes} lanes of {DEFENCE.tiles} tiles, the barn on
					the left. Move with the arrow keys.
				</legend>
				{TILES.map((index) => {
					const lane = Math.floor(index / DEFENCE.tiles);
					const tile = index % DEFENCE.tiles;
					const crop = crops.get(index);
					return (
						<button
							aria-label={tileText(lane, tile, crop, tool)}
							className="fd-tile"
							data-crop={crop ? "" : undefined}
							data-fits={toolFits(tool, crop) ?? undefined}
							data-tile={index}
							key={index}
							onClick={() => onTile(lane, tile)}
							onFocus={() => setStop(index)}
							onKeyDown={onKey}
							tabIndex={index === stop ? 0 : -1}
							type="button"
						>
							{crop && flat ? <TileCrop crop={crop} /> : null}
						</button>
					);
				})}
			</fieldset>
			{flat ? (
				<div aria-hidden className="fd-over">
					{view.robots.map((robot) => (
						<Robot key={robot.id} robot={robot} />
					))}
					{view.effects.map((effect) => (
						<Effect effect={effect} key={effect.id} />
					))}
				</div>
			) : null}
			{field.mode === "loading" ? (
				<p className="fd-loading" role="status">
					<Loader2Icon aria-hidden className="animate-spin" />
					Setting up the field
				</p>
			) : null}
			{banner ? (
				<p
					className="fd-banner"
					data-tone={banner.tone}
					key={banner.text}
					role="status"
				>
					{banner.text}
				</p>
			) : null}
			{field.offer ? (
				<ShowIn3dButton
					className="inset-auto top-2 right-2 m-0"
					onClick={field.show}
				/>
			) : null}
		</div>
	);
}

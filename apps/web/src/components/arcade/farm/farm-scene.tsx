"use client";

/**
 * FarmScene: Titan Farm as one game screen. The land is the backdrop, the
 * picked bed with its crop is the play area in the middle (its neighbours
 * stand beside it), the HUD sits on top (name plate and week pay, wallet,
 * water tank) and at the bottom the row of beds and the toolbelt (seed bag,
 * shop, the tool for now, friends, daily). It draws what it is told and owns
 * no rule and no number of the game.
 *
 * Every value comes from the page (FarmGame), which has it from the server.
 * `pending` is the action in flight: its start plays the matching moment
 * once, to its end, however fast the answer comes. The scene fills the height
 * under the page chrome (`--shell-chrome`, and `--tf-above` for anything the
 * page puts above it).
 *
 * The land, the bed, the crop and the yard are TF2's own 3D models standing
 * in Harvest (Farm3D); the flat art under them shows until the 3D farm is up
 * and stays where WebGL is missing.
 */

import "./farm-land.css";
import "./farm.css";
import "./farm-hud.css";
import "./farm-motion.css";
import "./farm-3d.css";

import { cn } from "@hype/ui/lib/utils";
import { FlagIcon, MapIcon, ShieldIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ShowIn3dButton } from "@/components/site/show-in-3d";
import { useStill3d } from "@/hooks/use-lite";

import { Farm3D } from "./farm-3d";
import { FarmArtDefs } from "./farm-art-parts";
import { FarmLand } from "./farm-art-tf2";
import { bedText, type FarmBedRow, FarmBeds } from "./farm-beds";
import {
	FarmBelt,
	type FarmBeltSeed,
	type FarmPanel,
	type FarmPending,
	type FarmWaterAmount,
} from "./farm-belt";
import { useBumps, useBurst, useCropFx } from "./farm-scene-hooks";
import { FarmNamePlate, FarmTank, FarmWallet } from "./farm-scene-hud";
import { FarmField } from "./farm-scene-layers";

export interface FarmSceneProps {
	/** Every bed of the farm, in order. */
	beds: readonly FarmBedRow[];
	bonusCap: number;
	/** Ids of the buildings the farm has. */
	buildings: readonly string[];
	checkedIn: boolean;
	className?: string;
	credits: number | null;
	dripCap: number;
	drips: number;
	friendsPerDay: number;
	friendsToday: number;
	fullInSeconds?: number | null;
	/** Idle pay that waits, as its button shows it. */
	idle: { ready: boolean; text: string };
	level: number | null;
	nextDripInSeconds: number | null;
	/** Show another bed. */
	onBed: (bed: number) => void;
	onHarvest: () => void;
	onOpen: (panel: FarmPanel) => void;
	onPlant: (id: string) => void;
	onWater: (amount: FarmWaterAmount) => void;
	pending: FarmPending;
	pendingSeed: string | null;
	/** The bed the tools work on. */
	picked: FarmBedRow;
	seeds: readonly FarmBeltSeed[];
	theme: "day" | "night";
	weekCap: number;
	weekPaid: number;
}

export function FarmScene(props: FarmSceneProps) {
	const { beds, picked, pending, theme, className } = props;
	const { bed, crop, stage, progress, ripe } = picked;
	const fx = useCropFx(bed, crop ? `${crop.id}:${stage}` : "", progress);
	const pours = useBumps(bed, pending, (_, next) => next === "watering");
	const wet = useBumps(bed, progress, (prev, next) => next > prev);
	const plants = useBumps(
		bed,
		crop?.id ?? null,
		(prev, next) => !prev && !!next
	);
	const burst = useBurst(bed, pending === "harvesting", crop?.id ?? null);
	const [solid, setSolid] = useState(false);
	const { hold, offer, show } = useStill3d();

	return (
		<section
			aria-label="Titan Farm"
			className={cn("tf-scene", className)}
			data-3d={solid ? "" : undefined}
			data-pending={pending ?? undefined}
			data-ready={ripe ? "" : undefined}
			data-theme={theme}
		>
			<FarmArtDefs />
			<FarmLand />
			<Farm3D
				beds={beds}
				buildings={props.buildings}
				fx={fx}
				hold={hold}
				onReady={setSolid}
				picked={bed}
				pours={pours}
				theme={theme}
				wet={wet}
			/>
			<header className="tf-hud">
				<FarmNamePlate weekCap={props.weekCap} weekPaid={props.weekPaid} />
				<div className="tf-hud-right">
					<FarmWallet credits={props.credits} level={props.level} />
					<FarmTank
						bonusCap={props.bonusCap}
						dripCap={props.dripCap}
						drips={props.drips}
						fullInSeconds={props.fullInSeconds ?? null}
						nextDripInSeconds={props.nextDripInSeconds}
					/>
				</div>
				<div className="tf-links">
					<Link className="tf-link" href="/arcade/farm/world">
						<MapIcon aria-hidden />
						Farm world
					</Link>
					<Link className="tf-link tf-link-wide" href="/arcade/farm/guilds">
						<FlagIcon aria-hidden />
						Guild land
					</Link>
					<Link className="tf-link" href="/arcade/farm/defence">
						<ShieldIcon aria-hidden />
						Farm defence
					</Link>
				</div>
			</header>
			{offer ? (
				<ShowIn3dButton className="static z-5 m-0 self-end" onClick={show} />
			) : null}
			<FarmField
				bed={bed}
				burst={burst}
				canHarvest={ripe}
				crop={crop}
				fx={fx}
				plants={plants}
				pours={pours}
				progress={progress}
				stage={stage}
				water={picked.water}
				wet={wet}
			/>
			<FarmBelt
				beds={
					<FarmBeds
						beds={beds}
						idle={props.idle}
						onIdle={() => props.onOpen("idle")}
						onLand={() => props.onOpen("land")}
						onPick={props.onBed}
						picked={bed}
					/>
				}
				canHarvest={ripe}
				checkedIn={props.checkedIn}
				drips={props.drips}
				friendsPerDay={props.friendsPerDay}
				friendsToday={props.friendsToday}
				hasCrop={crop !== null}
				onHarvest={props.onHarvest}
				onOpen={props.onOpen}
				onPlant={props.onPlant}
				onWater={props.onWater}
				pending={pending}
				pendingSeed={props.pendingSeed}
				seeds={props.seeds}
			/>
			<p className="sr-only" role="status">
				Bed {bed}. {bedText(picked)}
			</p>
		</section>
	);
}

/**
 * The farm while the page loads: the land alone, in the theme of the site
 * (it follows the `dark` class, so it needs no theme from JavaScript).
 */
export function FarmSceneSkeleton({ className }: { className?: string }) {
	return (
		<section
			aria-busy="true"
			aria-label="Titan Farm"
			className={cn("tf-scene", className)}
		>
			<FarmLand />
			<p className="sr-only">Loading the farm.</p>
		</section>
	);
}

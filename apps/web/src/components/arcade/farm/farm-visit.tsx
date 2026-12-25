"use client";

/**
 * /arcade/farm/world/<SteamID>: another player's farm, to look at. The land,
 * the beds and the crops are the ones its owner sees (Farm3D, FarmField and
 * FarmBeds of the farm itself), without the wallet, the tank and the tools.
 * On top: whose farm it is. At the bottom: the beds, the farms on either side
 * and, for a friend, the watering of the Friends menu.
 */
import "./farm-land.css";
import "./farm.css";
import "./farm-hud.css";
import "./farm-belt.css";
import "./farm-motion.css";
import "./farm-3d.css";
import "./farm-visit.css";

import { FARM_RULES, isFarmBed } from "@hype/contracts/farm-catalog";
import type { FarmNeighbour, FarmVisit } from "@hype/contracts/farm-world";
import { Button } from "@hype/ui/components/button";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useState } from "react";

import { PAGE_FLUSH } from "@/components/site/page-header";
import { ShowIn3dButton } from "@/components/site/show-in-3d";
import { PlayerCell } from "@/components/stats/player-cell";
import { useHydrated } from "@/hooks/use-hydrated";
import { useStill3d } from "@/hooks/use-lite";

import { Farm3D } from "./farm-3d";
import { FarmArtDefs } from "./farm-art-parts";
import { FarmLand } from "./farm-art-tf2";
import { bedText, type FarmBedRow, FarmBeds } from "./farm-beds";
import { FARM_PAGE } from "./farm-page";
import { bedRows, farmFacts, startBed, visitWater } from "./farm-rows";
import { FarmSceneSkeleton } from "./farm-scene";
import { useBumps, useCropFx } from "./farm-scene-hooks";
import { FarmField } from "./farm-scene-layers";
import { useFarmActions, useFarmVisit } from "./use-farm";

/** The way to the farm before or after this one; it keeps its place if none. */
function NeighbourLink({
	farm,
	side,
}: {
	farm: FarmNeighbour | null;
	side: "next" | "previous";
}) {
	if (!farm) {
		return <span />;
	}
	const Arrow = side === "next" ? ChevronRightIcon : ChevronLeftIcon;
	return (
		<Link
			className="tf-visit-way"
			data-side={side}
			href={`/arcade/farm/world/${farm.steamId}`}
			prefetch={false}
		>
			<Arrow aria-hidden="true" />
			<span className="min-w-0">
				<span className="tf-visit-way-side">
					{side === "next" ? "Next farm" : "Previous farm"}
				</span>{" "}
				<span className="tf-visit-way-name">{farm.name}</span>
			</span>
		</Link>
	);
}

/** Water a friend's crops, or the way back to your own farm. */
function VisitAction({
	busy,
	farm,
	onWater,
}: {
	busy: boolean;
	farm: FarmVisit;
	onWater: () => void;
}) {
	if (farm.mine) {
		return (
			<Link className="tf-visit-act" href="/arcade/farm">
				Your farm
			</Link>
		);
	}
	const water = visitWater(farm);
	if (!water) {
		return <span />;
	}
	return (
		<Button
			aria-label={water.open ? `Water ${farm.player.name}'s crops` : undefined}
			busy={busy}
			className="tf-visit-act"
			disabled={!water.open}
			onClick={onWater}
		>
			{busy ? "Watering" : water.text}
		</Button>
	);
}

function VisitScene({
	beds,
	farm,
	onBed,
	onWater,
	picked,
	theme,
	watering,
}: {
	beds: readonly FarmBedRow[];
	farm: FarmVisit;
	onBed: (bed: number) => void;
	onWater: () => void;
	picked: FarmBedRow;
	theme: "day" | "night";
	watering: boolean;
}) {
	const { bed, crop, progress, ripe, stage } = picked;
	const fx = useCropFx(bed, crop ? `${crop.id}:${stage}` : "", progress);
	const pours = useBumps(bed, watering, (_, next) => next);
	const wet = useBumps(bed, progress, (prev, next) => next > prev);
	const [solid, setSolid] = useState(false);
	const { hold, offer, show } = useStill3d();
	const { player } = farm;
	return (
		<section
			aria-label={`${player.name}'s farm`}
			className="tf-scene md:rounded-2xl"
			data-3d={solid ? "" : undefined}
			data-ready={ripe ? "" : undefined}
			data-theme={theme}
		>
			<FarmArtDefs />
			<FarmLand />
			<Farm3D
				beds={beds}
				buildings={farm.buildings}
				fx={fx}
				hold={hold}
				onReady={setSolid}
				picked={bed}
				pours={pours}
				theme={theme}
				wet={wet}
			/>
			<header className="tf-hud">
				<div className="tf-name tf-visit-name">
					<h1 className="tf-name-title font-display font-extrabold uppercase">
						{player.name}'s farm
					</h1>
					<p className="tf-name-week tabular-nums">{farmFacts(farm)}</p>
				</div>
				<div className="tf-visit-owner bg-background text-foreground">
					<PlayerCell player={player} />
				</div>
			</header>
			{offer ? (
				<ShowIn3dButton className="static z-5 m-0 self-end" onClick={show} />
			) : null}
			<FarmField
				bed={bed}
				burst={null}
				canHarvest={ripe}
				crop={crop}
				emptyText="Nothing grows here now"
				fx={fx}
				plants={0}
				pours={pours}
				progress={progress}
				stage={stage}
				water={picked.water}
				wet={wet}
			/>
			<div className="tf-belt-wrap">
				<FarmBeds beds={beds} onPick={onBed} picked={bed} />
				<div className="tf-visit-bar">
					<NeighbourLink farm={farm.previous} side="previous" />
					<VisitAction busy={watering} farm={farm} onWater={onWater} />
					<NeighbourLink farm={farm.next} side="next" />
				</div>
			</div>
			<p className="sr-only" role="status">
				Bed {bed}. {bedText(picked)}
			</p>
		</section>
	);
}

export function FarmVisitView({ initial }: { initial: FarmVisit }) {
	const { resolvedTheme } = useTheme();
	const hydrated = useHydrated();
	const farm = useFarmVisit(initial).data;
	const { waterFriend } = useFarmActions();
	const [chosen, setChosen] = useState(() => startBed(initial));
	const beds = bedRows(farm);
	const picked = beds[isFarmBed(chosen, farm.beds) ? chosen - 1 : 0];
	// As on the farm itself: only the browser knows if it is day or night.
	return (
		<div className={FARM_PAGE} data-shell-wide="" {...PAGE_FLUSH}>
			{hydrated && picked ? (
				<VisitScene
					beds={beds}
					farm={farm}
					onBed={setChosen}
					onWater={() =>
						waterFriend.mutate({
							amount: FARM_RULES.friendWaterMax,
							steamId: farm.player.steamId,
						})
					}
					picked={picked}
					theme={resolvedTheme === "dark" ? "night" : "day"}
					watering={waterFriend.isPending}
				/>
			) : (
				<FarmSceneSkeleton className="md:rounded-2xl" />
			)}
		</div>
	);
}

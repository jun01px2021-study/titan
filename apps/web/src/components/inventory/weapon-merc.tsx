"use client";

// The player next to the weapon slots, in 3D (#1642): drag to turn. Drawn by
// the site's one stage (@hype/tf-stage), which loads once the card is near
// the screen, rests off it and holds still for reduced motion. Until the
// class is in, and for good on a weak phone or without 3D, its still stands
// there. Low performance mode keeps it too, with a button for the 3D one.
// An Exotic turns the player into its robot (#1847): the stage then shows that
// robot at its real size, a label says so and a line marks the normal height.

import type { WeaponClass } from "@hype/contracts/weapon-loadout";
import type { MercFigure, MercRobot, MercSpec } from "@hype/tf-stage";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { ShowIn3dButton } from "@/components/site/show-in-3d";
import { BACKDROP } from "@/components/tf2/merc-poster";
import type { MercStageState } from "@/components/tf2/merc-stage-view";
import { useCatalog } from "@/components/tf2/use-catalog";
import { useReached } from "@/components/worn-look/use-reached";
import { useStill3d } from "@/hooks/use-lite";

import { type MercWeapons, weaponMercSpec } from "./weapon-merc-spec";

const MercStageView = dynamic(
	() => import("@/components/tf2/merc-stage-view").then((m) => m.MercStageView),
	{ loading: () => null, ssr: false }
);

/** A device with this much memory or less (GB) keeps the still. */
const SMALL_MEMORY = 2;

/** A weak phone, or a visitor who asked to save data. */
function keepsStill(): boolean {
	const { connection, deviceMemory } = navigator as Navigator & {
		connection?: { saveData?: boolean };
		deviceMemory?: number;
	};
	return (
		connection?.saveData === true ||
		(deviceMemory !== undefined && deviceMemory <= SMALL_MEMORY)
	);
}

const robotName = ({ giant }: MercRobot, cls: WeaponClass) =>
	`${giant ? "Giant robot" : "Robot"} ${cls.name}`;

const LABEL =
	"absolute rounded-md bg-background/85 px-1.5 py-0.5 text-foreground text-xs";

/** The height of the same robot at normal size, behind the player. */
function NormalSize({ top }: { top: number }) {
	return (
		<div
			className="absolute inset-x-0 border-brand-foreground/70 border-t border-dashed"
			data-normal-size=""
			style={{ top: `${top * 100}%` }}
		>
			<span className={cn(LABEL, "top-1 left-2")}>Normal size</span>
		</div>
	);
}

/** Which robot the stage shows, and how big. */
function RobotLabel({ cls, robot }: { cls: WeaponClass; robot: MercRobot }) {
	const size = Math.round(robot.scale * 100) / 100;
	return (
		<p className={cn(LABEL, "pointer-events-none bottom-2 left-2 font-medium")}>
			{robotName(robot, cls)}
			{size === 1 ? null : `, ${size}× size`}
		</p>
	);
}

export function WeaponMerc({
	body,
	className,
	cls,
	holding,
	items,
	kept,
	kit,
	slot,
}: Omit<MercWeapons, "cls" | "items"> & {
	className?: string;
	cls: WeaponClass;
	/** The name of the weapon in their hands, for screen readers. */
	holding: string;
	/** What the class has equipped in TF2; undefined while it is asked for. */
	items: MercWeapons["items"] | undefined;
}) {
	const box = useRef<HTMLDivElement>(null);
	const reached = useReached(box);
	const { hold, offer, show } = useStill3d();
	const [asked, setAsked] = useState(false);
	const wanted = !hold && (asked || !keepsStill());
	const { catalog } = useCatalog(cls.id, reached && wanted);
	const key =
		catalog && items
			? JSON.stringify(
					weaponMercSpec(catalog, {
						body,
						cls: cls.id,
						items,
						kept,
						kit,
						slot,
					})
				)
			: "";
	// The player before stays on the stage until the next one is known, so
	// the stage is not built again for every class.
	const [spec, setSpec] = useState<MercSpec | null>(null);
	useEffect(() => {
		if (key) {
			setSpec(JSON.parse(key) as MercSpec);
		}
	}, [key]);
	/** The class the stage shows now. */
	const [shown, setShown] = useState<string | null>(null);
	const [figure, setFigure] = useState<MercFigure | null>(null);
	const onState = (state: MercStageState) => {
		if (state !== "loading") {
			setShown(state === "ready" && spec ? spec.cls : null);
		}
	};
	const ready = shown === cls.id;
	const robot = ready ? figure?.robot : null;
	const normalTop = robot ? (figure?.normalTop ?? null) : null;
	return (
		<div
			className={cn(
				"relative isolate overflow-hidden rounded-xl bg-brand",
				className
			)}
			data-figure={robot ? "robot" : "class"}
			data-merc={ready ? "ready" : "still"}
			ref={box}
			style={BACKDROP}
		>
			{ready ? null : (
				// biome-ignore lint/performance/noImgElement: a fixed cut-out from public/, already sized
				<img
					alt=""
					className="absolute inset-0 size-full object-contain p-3"
					decoding="async"
					height={400}
					src={`/art/classes/${cls.id}-red.webp`}
					width={320}
				/>
			)}
			{offer ? (
				<ShowIn3dButton
					onClick={() => {
						setAsked(true);
						show();
					}}
				/>
			) : null}
			{normalTop === null ? null : <NormalSize top={normalTop} />}
			{spec && wanted ? (
				<MercStageView
					className={cn(
						"absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing",
						ready || "opacity-0"
					)}
					label={`${robot ? robotName(robot, cls) : cls.name} holding ${holding}`}
					onFigure={setFigure}
					onState={onState}
					spec={spec}
				/>
			) : null}
			{robot ? <RobotLabel cls={cls} robot={robot} /> : null}
		</div>
	);
}

"use client";

import { DiamondIcon, ImageIcon, ShieldIcon } from "lucide-react";
import type { ComponentType } from "react";

import { useLook } from "@/hooks/use-look";
import { navbarProperties } from "@/lib/navbar";
import type { SiteDrawing } from "@/lib/setting-previews";

import { iconOf } from "./icons";
import {
	Box,
	type DrawingProps,
	Flakes,
	Ghost,
	HEIGHT,
	Mark,
	Part,
	WIDTH,
	Word,
} from "./shapes";

const PALE = "fill-foreground/10";

/* ----------------------------------- layout --------------------------------- */

/** The icons of the menu, one under the other, with or without their words. */
function Rail({ words = false, x }: { words?: boolean; x: number }) {
	return (
		<>
			<circle className="fill-brand" cx={x + 3.5} cy={12} r={3.5} />
			{[22, 31, 40].map((y) => (
				<g key={y}>
					<Box className="fill-foreground/50" h={4} w={6} x={x} y={y} />
					{words ? (
						<Box
							className="fill-foreground/50"
							h={2.5}
							w={9}
							x={x + 8}
							y={y + 0.75}
						/>
					) : null}
				</g>
			))}
		</>
	);
}

/** A page of cards, `w` wide. */
function Cards({ w, x }: { w: number; x: number }) {
	const half = (w - 4) / 2;
	return (
		<>
			<Box className="fill-foreground/50" h={4} w={w * 0.5} x={x} y={10} />
			<Box className={PALE} h={26} w={w} x={x} y={20} />
			<Box className="fill-brand" h={3.5} w={w * 0.3} x={x + 5} y={26} />
			<Box h={3} w={w * 0.6} x={x + 5} y={34} />
			<Box className={PALE} h={24} w={half} x={x} y={50} />
			<Box className={PALE} h={24} w={half} x={x + half + 4} y={50} />
		</>
	);
}

function FullWidth({ on }: DrawingProps) {
	return (
		<>
			<Rail x={6} />
			{on ? <Cards w={84} x={22} /> : <Cards w={52} x={36} />}
		</>
	);
}

function MenuDock({ on }: DrawingProps) {
	return (
		<>
			<Rail words={on} x={on ? 18 : 6} />
			<Cards w={50} x={40} />
		</>
	);
}

/** One calm column of words and thin lines; else the page with its cards. */
function Quiet({ on }: DrawingProps) {
	if (!on) {
		return (
			<>
				<Rail x={6} />
				<Cards w={52} x={24} />
				<Box className={PALE} h={54} w={24} x={82} y={20} />
			</>
		);
	}
	return (
		<>
			<circle className="fill-brand" cx={21} cy={12} r={2.5} />
			{[22, 30, 38].map((y) => (
				<Box h={2.5} key={y} w={12} x={18} y={y} />
			))}
			<Box className="fill-foreground/50" h={4} w={22} x={40} y={10} />
			{[22, 38, 54].map((y) => (
				<g key={y}>
					<path
						className="stroke-foreground/25"
						d={`M40 ${y}h48`}
						strokeWidth={0.75}
					/>
					<Box h={3} w={36} x={40} y={y + 5} />
				</g>
			))}
		</>
	);
}

function SiteSnow({ moving, on }: DrawingProps) {
	return (
		<>
			<Rail x={6} />
			<Cards w={76} x={26} />
			{on ? <Flakes moving={moving} /> : null}
		</>
	);
}

/** The menu in the colour, shade and side the look has now. */
function Navbar() {
	const { look } = useLook();
	const colours = navbarProperties(look.navbar);
	const bar = colours["--navbar-bg"];
	const words = colours["--navbar-fg"] ?? colours["--navbar-ink"];
	return (
		<>
			<rect
				className="fill-muted"
				height={HEIGHT}
				style={bar ? { fill: bar } : undefined}
				width={30}
			/>
			<g
				className="fill-foreground/60"
				style={words ? { fill: words } : undefined}
			>
				<circle cx={9} cy={12} r={3.5} />
				{[24, 35, 46, 57].map((y) => (
					<g key={y}>
						<rect height={4} rx={2} width={5} x={6} y={y} />
						<rect height={3} rx={1.5} width={11} x={14} y={y + 0.5} />
					</g>
				))}
			</g>
			<Cards w={68} x={37} />
		</>
	);
}

/* ------------------------------------ looks --------------------------------- */

/** [x, y] of what glitters around the crate. */
const GLITTER = [
	[24, 24],
	[32, 60],
	[82, 20],
	[88, 54],
] as const;

/** A crate in 3D that glitters, or a still picture of it. */
function Lite({ moving, on }: DrawingProps) {
	if (on) {
		return (
			<>
				<Box className={PALE} h={50} w={64} x={24} y={17} />
				<Mark
					className="text-foreground/50"
					icon={ImageIcon}
					size={26}
					x={43}
					y={29}
				/>
			</>
		);
	}
	return (
		<>
			<path className="fill-brand/60" d="M56 18l22 11-22 11-22-11z" />
			<path className="fill-brand" d="M34 29l22 11v26L34 55z" />
			<path className="fill-brand/80" d="M78 29L56 40v26l22-11z" />
			{GLITTER.map(([x, y]) => (
				<path
					className="fill-foreground/70"
					d={`M${x} ${y - 5}l1.4 3.6 3.6 1.4-3.6 1.4L${x} ${y + 5}l-1.4-3.6L${x - 5} ${y}l3.6-1.4z`}
					key={x}
				>
					{moving ? (
						<animate
							attributeName="opacity"
							begin={`${-x / 40}s`}
							dur="2.4s"
							repeatCount="indefinite"
							values="1;0.1;1"
						/>
					) : null}
				</path>
			))}
		</>
	);
}

/** A name with its avatar; `worn` adds a frame, a hat and a nameplate. */
function Player({ own, worn, y }: { own?: boolean; worn: boolean; y: number }) {
	return (
		<>
			{worn ? (
				<Box className="fill-brand/25" h={18} r={9} w={92} x={10} y={y - 9} />
			) : null}
			<circle className="fill-foreground/45" cx={21} cy={y} r={6} />
			{worn ? (
				<>
					<circle
						className="fill-none stroke-brand"
						cx={21}
						cy={y}
						r={7.5}
						strokeWidth={2}
					/>
					<path className="fill-brand" d={`M14 ${y - 6}h14l-7-8z`} />
				</>
			) : null}
			<Box
				className={own ? "fill-foreground" : "fill-foreground/50"}
				h={4}
				w={own ? 30 : 42}
				x={34}
				y={y - 2}
			/>
		</>
	);
}

/** You keep your flair either way; the other two only when it is on. */
function ShowFlair({ on }: DrawingProps) {
	return (
		<>
			<Player own worn y={18} />
			<Player worn={on} y={44} />
			<Player worn={on} y={69} />
		</>
	);
}

/** The badge on a profile: with its level, without it, or not there. */
function ProfileBadge({ id, on }: DrawingProps) {
	const undercover = id === "undercover";
	const level = on && !undercover;
	return (
		<>
			<Box className={PALE} h={64} w={92} x={10} y={10} />
			<circle className="fill-foreground/45" cx={30} cy={32} r={12} />
			<Box className="fill-foreground/60" h={5} w={40} x={49} y={22} />
			<Box h={3.5} w={28} x={49} y={32} />
			<Part h={17} on={!(undercover && on)} w={level ? 46 : 19} x={18} y={51}>
				<Mark
					icon={id === "hideContributorLevel" ? DiamondIcon : ShieldIcon}
					size={11}
					x={22}
					y={54}
				/>
				{level ? (
					<Word x={36} y={62.5}>
						Lvl 4
					</Word>
				) : null}
			</Part>
		</>
	);
}

/** The leathers' own colours, the same in every theme: [front, back]. */
const LEATHERS = [
	["#2c2c2f", "#121213"],
	["#b5773f", "#7b4620"],
	["#6a2329", "#330d10"],
	["#5d6b55", "#2f3a2b"],
] as const;

function Wallet({ value }: DrawingProps) {
	const [front, back] = LEATHERS[Number(value)] ?? LEATHERS[0];
	return (
		<>
			<rect fill={back} height={46} rx={6} width={74} x={19} y={16} />
			<Box className="fill-brand" h={20} w={54} x={27} y={20} />
			<rect fill={front} height={40} rx={6} width={74} x={19} y={28} />
			<rect
				fill="none"
				height={34}
				rx={4}
				stroke="#ffffff"
				strokeDasharray="3 2"
				strokeOpacity={0.45}
				strokeWidth={0.9}
				width={68}
				x={22}
				y={31}
			/>
			<rect fill={back} height={13} rx={6.5} width={22} x={71} y={42} />
			<circle cx={78} cy={48.5} fill="#ffffff" fillOpacity={0.6} r={2.2} />
		</>
	);
}

/** Your post between two others in the feed, or the gap where it would be. */
function FeedPost({ id, on }: DrawingProps) {
	return (
		<>
			<Box className={PALE} h={16} w={WIDTH - 20} x={10} y={-4} />
			<Box className={PALE} h={16} w={WIDTH - 20} x={10} y={72} />
			{on ? (
				<Part h={46} on w={WIDTH - 20} x={10} y={19}>
					<Mark icon={iconOf(id)} size={24} x={17} y={30} />
					<Box className="fill-foreground/60" h={4.5} w={44} x={49} y={29} />
					<Box h={3.5} w={34} x={49} y={39} />
					<Box h={3.5} w={22} x={49} y={48} />
				</Part>
			) : (
				<Ghost h={46} w={WIDTH - 20} x={10} y={19} />
			)}
		</>
	);
}

export const SITE_DRAWINGS: Record<SiteDrawing, ComponentType<DrawingProps>> = {
	feedPost: FeedPost,
	fullWidth: FullWidth,
	lite: Lite,
	menuDock: MenuDock,
	navbar: Navbar,
	profileBadge: ProfileBadge,
	quiet: Quiet,
	showFlair: ShowFlair,
	siteSnow: SiteSnow,
	wallet: Wallet,
};

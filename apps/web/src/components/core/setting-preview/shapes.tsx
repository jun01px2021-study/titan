import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import type { PreviewValue } from "@/lib/setting-previews";

/** Every drawing is this many units wide and high (4:3, like its frame). */
export const WIDTH = 112;
export const HEIGHT = 84;

export interface DrawingProps {
	/** The setting, where one drawing serves several. */
	id: string;
	/** Whether it may move now: on screen, and motion is welcome. */
	moving: boolean;
	/** The switch is on; a choice is not Off. */
	on: boolean;
	value: PreviewValue;
}

interface Place {
	h: number;
	w: number;
	x: number;
	y: number;
}

/** A filled block; a line of text when it is low. */
export function Box({
	children,
	className = "fill-foreground/25",
	h,
	r,
	w,
	x,
	y,
}: Place & { children?: ReactNode; className?: string; r?: number }) {
	return (
		<rect
			className={className}
			height={h}
			rx={r ?? Math.min(h / 2, 3)}
			width={w}
			x={x}
			y={y}
		>
			{children}
		</rect>
	);
}

/** Where something would be: a dashed outline, while it is switched off. */
export function Ghost({ h, r, w, x, y }: Place & { r?: number }) {
	return (
		<rect
			className="fill-none stroke-foreground/40"
			height={h}
			rx={r ?? 3}
			strokeDasharray="3 2.5"
			width={w}
			x={x}
			y={y}
		/>
	);
}

/** The part a setting changes: outlined in the accent, or a ghost when off. */
export function Part({
	children,
	on,
	...place
}: Place & { children?: ReactNode; on: boolean }) {
	if (!on) {
		return <Ghost {...place} />;
	}
	const { h, w, x, y } = place;
	return (
		<>
			<rect
				className="fill-background stroke-brand"
				height={h}
				rx={3}
				strokeWidth={1.5}
				width={w}
				x={x}
				y={y}
			/>
			{children}
		</>
	);
}

/** A few letters or a number; `y` is the line they stand on. */
export function Word({
	children,
	className = "fill-foreground",
	middle = false,
	size = 8,
	x,
	y,
}: {
	children: ReactNode;
	className?: string;
	/** `x` is the middle of the word, not its start. */
	middle?: boolean;
	size?: number;
	x: number;
	y: number;
}) {
	return (
		<text
			className={className}
			fontSize={size}
			fontWeight={700}
			textAnchor={middle ? "middle" : "start"}
			x={x}
			y={y}
		>
			{children}
		</text>
	);
}

/** An icon in the accent colour, unless `className` says another. */
export function Mark({
	className = "text-brand-text",
	icon: Icon,
	size = 9,
	x,
	y,
}: {
	className?: string;
	icon: LucideIcon;
	size?: number;
	x: number;
	y: number;
}) {
	return (
		<Icon className={className} size={size} strokeWidth={2.75} x={x} y={y} />
	);
}

/** A bar filled up to `part` (0 to 1). */
export function Meter({
	part,
	w,
	x,
	y,
}: {
	part: number;
	w: number;
	x: number;
	y: number;
}) {
	return (
		<>
			<Box h={3} w={w} x={x} y={y} />
			<Box className="fill-brand" h={3} w={w * part} x={x} y={y} />
		</>
	);
}

/** A player, standing with their feet at `x`, `y`. */
export function Figure({
	className = "fill-foreground/45",
	scale = 1,
	x,
	y,
}: {
	className?: string;
	scale?: number;
	x: number;
	y: number;
}) {
	return (
		<g className={className} transform={`translate(${x} ${y}) scale(${scale})`}>
			<circle cy={-27} r={5} />
			<rect height={13} rx={4} width={14} x={-7} y={-21} />
			<rect height={10} rx={2} width={5} x={-6} y={-10} />
			<rect height={10} rx={2} width={5} x={1} y={-10} />
		</g>
	);
}

/** Snow over the whole picture: [x, y, radius] of each flake. */
const FLAKES = [
	[10, 12, 1.6],
	[24, 40, 1.2],
	[31, 66, 1.8],
	[42, 20, 1.3],
	[55, 52, 1.6],
	[63, 8, 1.8],
	[72, 72, 1.3],
	[80, 32, 1.8],
	[93, 58, 1.4],
	[102, 18, 1.6],
] as const;

export function Flakes({
	className = "fill-foreground/60",
	moving,
}: {
	className?: string;
	moving: boolean;
}) {
	return (
		<g className={className}>
			{FLAKES.map(([x, y, r]) => (
				<circle cx={x} cy={y} key={x} r={r}>
					{moving ? (
						<animate
							attributeName="cy"
							// Each starts where it is drawn: the way to go before the top.
							begin={`${(-6 * (y + 4)) / (HEIGHT + 8)}s`}
							dur="6s"
							from={-4}
							repeatCount="indefinite"
							to={HEIGHT + 4}
						/>
					) : null}
				</circle>
			))}
		</g>
	);
}

/** The game as you play it: the map, a crosshair, health, ammo, your weapon. */
export function GameScreen({
	children,
	hud = true,
	weapon = true,
}: {
	children?: ReactNode;
	hud?: boolean;
	weapon?: boolean;
}) {
	return (
		<>
			<rect className="fill-muted" height={HEIGHT} width={WIDTH} />
			<path
				className="fill-foreground/10"
				d="M0 46h14V30h18v16h40V36l12-8 12 8v10h16v38H0z"
			/>
			<rect
				className="fill-foreground/10"
				height={HEIGHT - 54}
				width={WIDTH}
				y={54}
			/>
			{weapon ? (
				<path
					className="fill-foreground/35"
					d="M74 84l5-17 4-11 5 1-1 8 11 6 4 13z"
				/>
			) : null}
			{hud ? (
				<>
					<path
						className="fill-none stroke-foreground/50"
						d="M56 38v8M52 42h8"
						strokeWidth={1.5}
					/>
					<Box h={6} w={18} x={5} y={74} />
					<Box h={6} w={12} x={96} y={74} />
				</>
			) : null}
			{children}
		</>
	);
}

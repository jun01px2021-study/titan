import type { ComponentType, ReactNode } from "react";

import type { WorldDrawing } from "@/lib/setting-previews";

import {
	Box,
	type DrawingProps,
	Figure,
	Flakes,
	GameScreen,
	HEIGHT,
	Part,
	WIDTH,
	Word,
} from "./shapes";

/** The map alone, without what the game writes over it. */
function Scene({ children }: { children?: ReactNode }) {
	return (
		<GameScreen hud={false} weapon={false}>
			{children}
		</GameScreen>
	);
}

/* ----------------------------------- general -------------------------------- */

/** The pet, the trail and the snow the mode takes away. */
function LowPerformance({ on }: DrawingProps) {
	return (
		<Scene>
			{on ? null : (
				<>
					<Flakes moving={false} />
					<Box className="fill-brand/60" h={5} w={38} x={8} y={67} />
					<circle className="fill-brand" cx={82} cy={68} r={6} />
					<circle className="fill-brand" cx={88} cy={61} r={4} />
				</>
			)}
			<Figure scale={1.3} x={56} y={74} />
		</Scene>
	);
}

function ThirdPerson({ on }: DrawingProps) {
	return (
		<GameScreen weapon={false}>
			{on ? (
				<Figure className="fill-brand" scale={1.25} x={56} y={82} />
			) : (
				<path className="fill-brand" d="M74 84l5-17 4-11 5 1-1 8 11 6 4 13z" />
			)}
		</GameScreen>
	);
}

/** Pyroland's own colours, the same in every theme. */
function PyroVision({ on }: DrawingProps) {
	if (!on) {
		return (
			<Scene>
				<Figure x={56} y={70} />
			</Scene>
		);
	}
	return (
		<>
			<rect fill="#fbcfe8" height={HEIGHT} width={WIDTH} />
			<g fill="none" strokeWidth={4}>
				<path d="M18 56a38 38 0 0 1 76 0" stroke="#f472b6" />
				<path d="M22 56a34 34 0 0 1 68 0" stroke="#facc15" />
				<path d="M26 56a30 30 0 0 1 60 0" stroke="#60a5fa" />
			</g>
			<rect fill="#86efac" height={HEIGHT - 54} width={WIDTH} y={54} />
			<Figure className="fill-[#a855f7]" x={56} y={70} />
		</>
	);
}

/** Around the player: [x, y, radius]. */
const SPARKS = [
	[36, 34, 2.4],
	[40, 58, 1.8],
	[46, 20, 1.8],
	[66, 18, 2.4],
	[73, 38, 1.8],
	[74, 60, 2.4],
] as const;

function Effects({ moving, on }: DrawingProps) {
	return (
		<Scene>
			<Figure scale={1.3} x={56} y={74} />
			{on
				? SPARKS.map(([x, y, r]) => (
						<circle className="fill-brand" cx={x} cy={y} key={x} r={r}>
							{moving ? (
								<animate
									attributeName="opacity"
									begin={`${-x / 20}s`}
									dur="2s"
									repeatCount="indefinite"
									values="1;0.15;1"
								/>
							) : null}
						</circle>
					))
				: null}
		</Scene>
	);
}

/** A spray on a wall: a smiling face. */
function Spray({ on }: DrawingProps) {
	return (
		<Scene>
			<rect
				className="fill-foreground/15"
				height={62}
				width={84}
				x={14}
				y={12}
			/>
			{on ? (
				<g>
					<circle className="fill-brand" cx={56} cy={42} r={19} />
					<path
						className="fill-none stroke-brand-foreground"
						d="M49 35v4M63 35v4M46 46c4 8 16 8 20 0"
						strokeLinecap="round"
						strokeWidth={3}
					/>
				</g>
			) : (
				<circle
					className="fill-none stroke-foreground/40"
					cx={56}
					cy={42}
					r={19}
					strokeDasharray="3 2.5"
				/>
			)}
		</Scene>
	);
}

const STONE = "M40 72V42a16 16 0 0 1 32 0v30z";

function Gravestone({ on }: DrawingProps) {
	return (
		<Scene>
			{on ? (
				<>
					<path
						className="fill-background stroke-brand"
						d={STONE}
						strokeWidth={1.5}
					/>
					<Word className="fill-brand-text" middle x={56} y={47}>
						RIP
					</Word>
					<Box h={3} w={18} x={47} y={54} />
					<Box h={3} w={12} x={50} y={61} />
				</>
			) : (
				<path
					className="fill-none stroke-foreground/40"
					d={STONE}
					strokeDasharray="3 2.5"
				/>
			)}
		</Scene>
	);
}

function GameSnow({ moving, on }: DrawingProps) {
	return (
		<Scene>
			<Figure x={56} y={70} />
			{on ? (
				<>
					<rect className="fill-background/40" height={HEIGHT} width={WIDTH} />
					<Flakes className="fill-brand" moving={moving} />
				</>
			) : null}
		</Scene>
	);
}

const GAME_FOV = 75;
const halfTan = (degrees: number) => Math.tan((degrees * Math.PI) / 360);

/** A wide view fits more and makes it smaller; 0 is the game's own. */
function Fov({ on, value }: DrawingProps) {
	const zoom = Math.min(
		2.5,
		halfTan(GAME_FOV) / halfTan(on ? Number(value) : GAME_FOV)
	).toFixed(3);
	return (
		<>
			<rect className="fill-muted" height={HEIGHT} width={WIDTH} />
			<g transform={`translate(56 42) scale(${zoom})`}>
				<path
					className="fill-foreground/10"
					d="M-170 12V-14h34v12h30v-20h30v20h34V-12h26v14h40v-20h30v14h36v-14h40v32z"
				/>
				<rect
					className="fill-foreground/10"
					height={130}
					width={360}
					x={-180}
					y={12}
				/>
				<Figure className="fill-brand" x={0} y={24} />
				<Figure x={-44} y={18} />
				<Figure x={42} y={20} />
				<Figure x={-100} y={24} />
				<Figure x={98} y={22} />
			</g>
			{on ? (
				<Word x={6} y={78}>
					{`${value}°`}
				</Word>
			) : null}
		</>
	);
}

/** Until you die, a whole ring; else seven seconds of it. */
function RespawnEffect({ moving, on }: DrawingProps) {
	return (
		<Scene>
			<ellipse
				className="fill-none stroke-brand"
				cx={56}
				cy={70}
				rx={24}
				ry={8}
				strokeDasharray={on ? undefined : "36 90"}
				strokeWidth={3}
			>
				{moving ? (
					<animate
						attributeName="opacity"
						dur="2s"
						repeatCount="indefinite"
						values="1;0.35;1"
					/>
				) : null}
			</ellipse>
			<Figure scale={1.3} x={56} y={72} />
			{on ? null : (
				<Word className="fill-brand-text" size={11} x={84} y={40}>
					7s
				</Word>
			)}
		</Scene>
	);
}

/** A sentry gun, with or without its hat. */
function BuildingHat({ on }: DrawingProps) {
	return (
		<Scene>
			<g className="fill-foreground/45">
				<path d="M52 56h8l12 20h-7L56 62 47 76h-7z" />
				<rect height={18} rx={3} width={30} x={38} y={38} />
				<rect height={5} width={22} x={66} y={41} />
				<rect height={5} width={22} x={66} y={48} />
			</g>
			{on ? (
				<path className="fill-brand" d="M34 38v-5h8V17h22v16h8v5z" />
			) : null}
		</Scene>
	);
}

function ChatBubble({ on }: DrawingProps) {
	return (
		<Scene>
			<Figure scale={1.2} x={56} y={76} />
			<Part h={20} on={on} w={52} x={30} y={10}>
				<Box className="fill-foreground/60" h={3.5} w={40} x={36} y={15} />
				<Box h={3.5} w={26} x={36} y={22} />
			</Part>
		</Scene>
	);
}

/* ------------------------------------ items --------------------------------- */

/** The colours of the prints, by the setting's number; 0 has none. */
const PRINTS: readonly (readonly string[])[] = [
	[],
	["#b8383b", "#5885a2"],
	["#2b6cff"],
	["#7ec8ff"],
	["#facc15"],
	["#8fbf3f"],
	["#166534"],
	["#a3e635"],
	["#7c4a21"],
	["#a0703c"],
	["#f97316"],
	["#f5e6c8"],
	["#f472b6"],
	["#4169e1"],
	["#8b5cf6"],
	["#4ade80"],
	["#cbd5e1"],
	["#fde68a"],
	["#ef4444", "#facc15", "#22c55e", "#3b82f6"],
];

const STEPS = [
	[14, 66],
	[32, 74],
	[50, 62],
	[68, 71],
] as const;

function Footprints({ value }: DrawingProps) {
	const colours = PRINTS[Number(value)] ?? [];
	return (
		<Scene>
			<Figure scale={1.2} x={92} y={74} />
			{colours.length > 0
				? STEPS.map(([x, y], index) => (
						<g fill={colours[index % colours.length]} key={x}>
							<ellipse cx={x} cy={y} rx={2.6} ry={2.4} />
							<ellipse cx={x + 7.5} cy={y} rx={4.4} ry={3} />
						</g>
					))
				: null}
		</Scene>
	);
}

const GUN = "M12 40h50v-7h9v7h29v7H68l-4 8h-9l4 17H46l-6-17H28l-6 10H10z";

/** The game's own sheen colours, by its number; 0 has none. */
const SHEENS = [
	"",
	"#c8141a",
	"#f2ac0a",
	"#ff4b05",
	"#64ff0a",
	"#28ff46",
	"#6914ff",
	"#ff1eff",
];

function Sheen({ value }: DrawingProps) {
	const colour = SHEENS[Number(value)];
	return (
		<Scene>
			<path className="fill-foreground/45" d={GUN} />
			{colour ? (
				<>
					<path d={GUN} fill={colour} opacity={0.55} />
					<path d="M30 40h9l-5 15h-6z" fill="#ffffff" opacity={0.7} />
				</>
			) : null}
		</Scene>
	);
}

interface Glow {
	colour: string;
	/** Around the left eye; the right one is its mirror image. */
	d: string;
	/** Drawn as lines, not filled. */
	line?: boolean;
}

/** The glow at the eyes of each killstreaker, by the setting's number. */
const GLOWS: readonly (Glow | null)[] = [
	null,
	{ colour: "#ff6a1f", d: "M4 0C-2-6-10-14-8-28c6 6 13 14 13 27z" },
	{ colour: "#38bdf8", d: "M2 2l-10-9 5-1-9-13 15 11-6 1 9 10z" },
	{
		colour: "#94a3b8",
		d: "M-12-22H8M-9-16H6M-6-10H4M-3-4h5",
		line: true,
	},
	{ colour: "#f97316", d: "M0 5c-9-5-7-13 0-24 7 11 9 19 0 24z" },
	{
		colour: "#a855f7",
		d: "M-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M-4 0a4 4 0 1 0 8 0a4 4 0 1 0-8 0",
		line: true,
	},
	{ colour: "#eab308", d: "M4-4l-32-8 9 7-13 4 13 3-7 5 28-3z" },
	{
		colour: "#84cc16",
		d: "M-4-1l-26-9M-4 1h-28M-4 3l-26 9",
		line: true,
	},
];

function Killstreaker({ value }: DrawingProps) {
	const glow = GLOWS[Number(value)];
	return (
		<Scene>
			<g className="fill-foreground/45">
				<circle cx={56} cy={46} r={22} />
				<rect height={20} rx={8} width={60} x={26} y={70} />
			</g>
			{[1, -1].map((side) => (
				<g
					key={side}
					transform={`translate(${56 - side * 9} 44) scale(${side} 1)`}
				>
					<circle className="fill-background" r={3.5} />
					{glow ? (
						<path
							d={glow.d}
							fill={glow.line ? "none" : glow.colour}
							stroke={glow.line ? glow.colour : "none"}
							strokeWidth={2.5}
						/>
					) : null}
				</g>
			))}
		</Scene>
	);
}

/** A golden player; the weapon is gold too, or its own colour. */
function SkinWeapon({ on }: DrawingProps) {
	return (
		<Scene>
			<Figure className="fill-[#e0b100]" scale={1.9} x={44} y={78} />
			<path
				className={on ? "fill-[#e0b100]" : "fill-foreground/45"}
				d="M60 46h38v6H80l-2 9h-8v-9H60z"
			/>
		</Scene>
	);
}

export const WORLD_DRAWINGS: Record<
	WorldDrawing,
	ComponentType<DrawingProps>
> = {
	buildingHat: BuildingHat,
	chatBubble: ChatBubble,
	effects: Effects,
	footprints: Footprints,
	fov: Fov,
	gameSnow: GameSnow,
	gravestone: Gravestone,
	killstreaker: Killstreaker,
	lowPerformance: LowPerformance,
	pyroVision: PyroVision,
	respawnEffect: RespawnEffect,
	sheen: Sheen,
	skinWeapon: SkinWeapon,
	spray: Spray,
	thirdPerson: ThirdPerson,
};

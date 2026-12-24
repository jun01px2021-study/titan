// One wrapped present, drawn in SVG in a three-quarter view: the box, its
// lid with a rim, the paper on every face, the ribbon crossing the lid and
// running down the front and the side, a bow with two loops and two tails,
// and a paper tag with the day. Light comes from the top left, so the lid's
// top is the brightest face, the front is lit from above and the side is in
// shade, with a soft contact shadow under the box.
//
// The same drawing is every state of a day (see ./presents.css):
//   future   wrapped, a little dim
//   today    wrapped, warm light around it
//   ready    the same, brighter, and it wiggles
//   opened   bow and ribbon gone, the lid tipped back on the left rim,
//            the box open with warm light inside
//   late     wrapped, a little faded (missed, can still be opened)
//   missed   wrapped, faded and cold (the calendar is over)
//   snowed   wrapped, with snow piled on the lid
// and the unwrap in the reveal (./reveal.tsx) animates between them by
// moving these same parts (`.pr-bow`, `.pr-band`, `.pr-lid`, `.pr-inside`).
import type { AdventDoorState } from "@hype/contracts/advent-rules";
import type { CSSProperties, ReactNode } from "react";

import { round1 } from "../shared/season";
import { Bow, SnowCap, Tag } from "./present-trim";
import { WRAPS, type Wrap, wrapFill } from "./present-wraps";

/** How a box sits in the drawing: the front's bottom-left corner and size. */
export interface PresentBox {
	/** Depth of the box, drawn up and to the right. */
	d: number;
	h: number;
	w: number;
	x: number;
	/** The bottom of the front face (where it stands). */
	y: number;
}

/** The side and top faces go this far right and up per unit of depth. */
const DEPTH_X = 0.6;
const DEPTH_Y = 0.5;

const pts = (list: readonly (readonly [number, number])[]) =>
	list.map(([px, py]) => `${round1(px)},${round1(py)}`).join(" ");

/** Every corner the drawing needs, from the box. */
export function presentGeometry(box: PresentBox) {
	const { x, y, w, h, d } = box;
	const dx = d * DEPTH_X;
	const dy = -d * DEPTH_Y;
	const lidH = Math.max(7, h * 0.2);
	const o = Math.max(2, w * 0.045);
	const top = y - h;
	const bodyTop = top + lidH;
	const band = Math.max(4, w * 0.15);
	const cx = x + w / 2;
	return { band, bodyTop, cx, d, dx, dy, h, lidH, o, top, w, x, y };
}

export type Geometry = ReturnType<typeof presentGeometry>;

/** The lid: rim front and side, the top face, and the ribbon over it. */
function Lid({ g, wrap, paper }: { g: Geometry; wrap: Wrap; paper: string }) {
	const { x, w, o, top, lidH, dx, dy, cx, band } = g;
	const l = x - o;
	const r = x + w + o;
	const midX = round1(dx / 2);
	const midY = round1(dy / 2);
	return (
		<>
			<polygon
				fill={paper}
				points={pts([
					[l, top],
					[r, top],
					[r + dx, top + dy],
					[l + dx, top + dy],
				])}
			/>
			<polygon
				fill="#fff"
				opacity="0.2"
				points={pts([
					[l, top],
					[r, top],
					[r + dx, top + dy],
					[l + dx, top + dy],
				])}
			/>
			<rect
				fill={paper}
				height={round1(lidH)}
				width={round1(r - l)}
				x={round1(l)}
				y={round1(top)}
			/>
			<polygon
				fill={paper}
				points={pts([
					[r, top],
					[r + dx, top + dy],
					[r + dx, top + dy + lidH],
					[r, top + lidH],
				])}
			/>
			<polygon
				fill="#000"
				opacity="0.32"
				points={pts([
					[r, top],
					[r + dx, top + dy],
					[r + dx, top + dy + lidH],
					[r, top + lidH],
				])}
			/>
			<path
				d={`M ${round1(l)} ${round1(top + 0.6)} H ${round1(r)} L ${round1(r + dx)} ${round1(top + dy + 0.6)}`}
				fill="none"
				opacity="0.45"
				stroke="#fff"
				strokeWidth="1.1"
			/>
			<g className="pr-band">
				<polygon
					fill={wrap.ribbon}
					points={pts([
						[cx - band / 2, top],
						[cx + band / 2, top],
						[cx + band / 2 + dx, top + dy],
						[cx - band / 2 + dx, top + dy],
					])}
				/>
				<polygon
					fill={wrap.ribbon}
					points={pts([
						[l + midX, top + midY - band * 0.3],
						[r + midX, top + midY - band * 0.3],
						[r + midX + band * 0.3, top + midY + band * 0.08],
						[l + midX + band * 0.3, top + midY + band * 0.08],
					])}
				/>
				<polygon
					fill="#fff"
					opacity="0.18"
					points={pts([
						[l + midX, top + midY - band * 0.3],
						[r + midX, top + midY - band * 0.3],
						[r + midX + band * 0.3, top + midY + band * 0.08],
						[l + midX + band * 0.3, top + midY + band * 0.08],
					])}
				/>
				<rect
					fill={wrap.ribbon}
					height={round1(lidH)}
					width={round1(band)}
					x={round1(cx - band / 2)}
					y={round1(top)}
				/>
				<polygon
					fill={wrap.ribbonDark}
					points={pts([
						[r + midX - band * 0.18, top + midY],
						[r + midX + band * 0.22, top + midY - band * 0.27],
						[r + midX + band * 0.22, top + midY - band * 0.27 + lidH],
						[r + midX - band * 0.18, top + midY + lidH],
					])}
				/>
			</g>
		</>
	);
}

/** The open top of the box: its inside walls and the light coming out. */
function Inside({ g, prefix }: { g: Geometry; prefix: string }) {
	const { x, w, bodyTop, dx, dy } = g;
	const inset = Math.min(4, w * 0.04);
	return (
		<g className="pr-inside">
			<polygon
				fill="#2b1a12"
				points={pts([
					[x, bodyTop],
					[x + w, bodyTop],
					[x + w + dx, bodyTop + dy],
					[x + dx, bodyTop + dy],
				])}
			/>
			<polygon
				fill={`url(#${prefix}-inner)`}
				points={pts([
					[x + inset, bodyTop - 0.5],
					[x + w - inset, bodyTop - 0.5],
					[x + w + dx - inset, bodyTop + dy + inset * 0.6],
					[x + dx + inset, bodyTop + dy + inset * 0.6],
				])}
			/>
		</g>
	);
}

/** Where the lid rests once it is off: tipped back over the box's left rim. */
export function lidRest(box: PresentBox): CSSProperties {
	return {
		"--pr-lid-x": `${round1(-box.w * 0.34)}px`,
		"--pr-lid-y": `${round1(-box.h * 0.08)}px`,
		"--pr-lift": `${round1(-box.h * 1.1)}px`,
		"--pr-ox": `${round1(box.x + box.w / 2 + box.d * 0.31)}px`,
		"--pr-oy": `${round1(box.y)}px`,
	} as CSSProperties;
}

/**
 * A present. `wrap` picks one of the papers (./present-wraps.ts); `prefix`
 * is the id prefix of the <PresentDefs> in the same SVG. `children` is drawn
 * inside the open box, above the light (what came out of it).
 */
export function PresentArt({
	box,
	day,
	wrap: wrapIndex,
	state,
	prefix,
	tag = true,
	className,
	children,
}: {
	box: PresentBox;
	day: number;
	wrap: number;
	state: AdventDoorState;
	prefix: string;
	tag?: boolean;
	className?: string;
	children?: ReactNode;
}) {
	const wrap = WRAPS[wrapIndex % WRAPS.length] as Wrap;
	const g = presentGeometry(box);
	const { x, y, w, d, dx, dy, bodyTop, cx, band } = g;
	const paper = wrapFill(prefix, wrapIndex);
	const sidePaper = wrapFill(prefix, wrapIndex, "side");
	const shadowW = round1(w * 0.62 + dx * 0.6);
	return (
		<g
			className={className ? `pr ${className}` : "pr"}
			data-state={state}
			style={lidRest(box)}
		>
			<ellipse
				cx={round1(x + w / 2 + dx / 2)}
				cy={round1(y + dy / 2 + 2)}
				fill="#000"
				opacity="0.32"
				rx={shadowW}
				ry={round1(Math.max(4, d * 0.22))}
			/>
			<g className="pr-glow">
				<ellipse
					cx={round1(cx + dx / 2)}
					cy={round1(bodyTop + dy / 2)}
					fill={`url(#${prefix}-glow)`}
					rx={round1(w * 1.05)}
					ry={round1(g.h * 0.95)}
				/>
			</g>
			<g className="pr-body">
				<g className="pr-box">
					<Inside g={g} prefix={prefix} />
					<g className="pr-out">{children}</g>
					<rect
						fill={paper}
						height={round1(y - bodyTop)}
						width={round1(w)}
						x={round1(x)}
						y={round1(bodyTop)}
					/>
					<rect
						fill={`url(#${prefix}-front-light)`}
						height={round1(y - bodyTop)}
						width={round1(w)}
						x={round1(x)}
						y={round1(bodyTop)}
					/>
					<polygon
						fill={sidePaper}
						points={pts([
							[x + w, bodyTop],
							[x + w + dx, bodyTop + dy],
							[x + w + dx, y + dy],
							[x + w, y],
						])}
					/>
					<polygon
						fill="#0b0a18"
						opacity="0.36"
						points={pts([
							[x + w, bodyTop],
							[x + w + dx, bodyTop + dy],
							[x + w + dx, y + dy],
							[x + w, y],
						])}
					/>
					<path
						d={`M ${round1(x + w)} ${round1(bodyTop)} V ${round1(y)}`}
						opacity="0.4"
						stroke="#fff"
						strokeWidth="0.9"
					/>
					<g className="pr-band pr-band-body">
						<rect
							fill={wrap.ribbon}
							height={round1(y - bodyTop)}
							width={round1(band)}
							x={round1(cx - band / 2)}
							y={round1(bodyTop)}
						/>
						<rect
							fill="#fff"
							height={round1(y - bodyTop)}
							opacity="0.2"
							width={round1(band * 0.28)}
							x={round1(cx - band / 2 + band * 0.14)}
							y={round1(bodyTop)}
						/>
						<polygon
							fill={wrap.ribbonDark}
							points={pts([
								[x + w + dx / 2 - band * 0.18, bodyTop + dy / 2],
								[x + w + dx / 2 + band * 0.22, bodyTop + dy / 2 - band * 0.27],
								[x + w + dx / 2 + band * 0.22, y + dy / 2 - band * 0.27],
								[x + w + dx / 2 - band * 0.18, y + dy / 2],
							])}
						/>
					</g>
					<rect
						fill="#000"
						height="3"
						opacity="0.22"
						width={round1(w)}
						x={round1(x)}
						y={round1(bodyTop)}
					/>
				</g>
				<g className="pr-lid">
					<Lid g={g} paper={paper} wrap={wrap} />
					<SnowCap g={g} />
					<Bow
						cx={cx + dx / 2}
						cy={g.top + dy / 2}
						size={Math.max(8, w * 0.27)}
						wrap={wrap}
					/>
				</g>
				{tag ? <Tag day={day} g={g} /> : null}
			</g>
		</g>
	);
}

/**
 * The layout every dynamic share card shares (Designer 2 mockups,
 * Shared/seo-1214/og): the page gradient, the Titan mark, TITAN.TF and the
 * card type as a Titan-blue tag top left, the text column below it, and a
 * picture panel on the right whose left edge leans on the same slant as the
 * default card (public/og/titan.png). No borders, glow or rules. satori
 * markup: flex boxes only, styles inline, pictures already shrunk in sharp.
 */
import type { ReactNode } from "react";

import { gradientLine, PANEL_LEAN, panelLeft } from "./layout";
import { COLORS, FONT, OG_SIZE, PAGE_GRADIENT, WORDMARK } from "./theme";

/** Left margin of the text column and the lockup. */
export const PAD = 64;

const { height: H, width: W } = OG_SIZE;

const PAGE_BACKGROUND = `linear-gradient(${PAGE_GRADIENT.angle}deg, ${PAGE_GRADIENT.stops
	.map(([at, color]) => `${color} ${at}`)
	.join(", ")})`;

/** The Titan mark (public/brand/kit/logo/titan-mark-white.svg). */
export function Mark({
	color = "#ffffff",
	height,
}: {
	color?: string;
	height: number;
}) {
	return (
		<svg
			aria-label="Titan"
			height={height}
			role="img"
			viewBox="130 -12 820 1088"
			width={(height * 820) / 1088}
			xmlns="http://www.w3.org/2000/svg"
		>
			{/* No <title>: satori would draw it as text. */}
			<g
				fill={color}
				stroke={color}
				strokeLinecap="round"
				strokeLinejoin="round"
				strokeWidth="5"
			>
				<path d="M532.2 1024.5 451.2 910.8 484 355.8l48.3-11.7z" />
				<path d="M484 355.8 368.7 331.4l21.5-64.8c.7-2 2.5-3.4 4.6-3.4l142-4.7z" />
				<path d="M542.2 1024.5V344.1l48.3 11.7 32.8 555z" />
				<path d="m590.5 355.7-53.7-97.2 142.9 4.7c2.1.1 3.9 1.4 4.6 3.4l21.5 64.8z" />
			</g>
			<g fill="none" stroke={color} strokeLinejoin="round" strokeWidth="20">
				<path d="M493.3 258.5v-144M581.3 258.5v-144" />
				<circle cx="536.8" cy="97.8" r="42.3" strokeWidth="40" />
				<path d="m613.3 912.6 129.3-23.7c1-.2 1.8-1.2 1.6-2.2l-51.4-420.4c-.1-1 .5-2 1.5-2.2l188-43.2c.9-.2 1.6-1 1.6-1.9V297.2c0-1.3-1.2-2.2-2.4-2l-175.7 36.1-115.3 24.4" />
				<path d="m456.7 910.8-119.3-21.9c-1-.2-1.8-1.2-1.6-2.2l51.4-420.4c.1-1-.5-2-1.5-2.2l-188-43.2c-.9-.2-1.6-1-1.6-1.9V297.2c0-1.3 1.2-2.2 2.4-2l175.7 36.1L484 355.8" />
				<path
					d="m743.9 884.1-36.7-419.7M336.1 884.1l36.7-419.7"
					strokeLinecap="round"
				/>
			</g>
		</svg>
	);
}

/** TITAN.TF in the title face, as the brand kit's lockup sets it. */
export function Wordmark({ size }: { size: number }) {
	return (
		<div
			style={{
				color: COLORS.foreground,
				display: "flex",
				fontFamily: FONT.display,
				fontSize: size,
				fontWeight: 800,
				letterSpacing: size * 0.04,
				textTransform: "uppercase",
			}}
		>
			{WORDMARK}
		</div>
	);
}

/** A filled tag: the card type (Titan blue, ink text) or an item quality. */
export function Tag({
	background,
	children,
	color,
	font,
	letterSpacing,
	padding,
	size,
}: {
	background: string;
	children: string;
	color: string;
	font: "display" | "text";
	letterSpacing: number;
	padding: string;
	size: number;
}) {
	return (
		<div
			style={{
				backgroundColor: background,
				borderRadius: 8,
				color,
				display: "flex",
				fontFamily: FONT[font],
				fontSize: size,
				fontWeight: font === "display" ? 800 : 700,
				letterSpacing,
				padding,
				textTransform: "uppercase",
			}}
		>
			{children}
		</div>
	);
}

/** Mark 54 high, wordmark 28px, then the card type tag. */
function Lockup({ kind }: { kind: string }) {
	return (
		<div
			style={{
				alignItems: "center",
				display: "flex",
				gap: 16,
				left: PAD,
				position: "absolute",
				top: 50,
			}}
		>
			<Mark color={COLORS.foreground} height={54} />
			<Wordmark size={28} />
			<div style={{ display: "flex", marginLeft: 10 }}>
				<Tag
					background={COLORS.brand}
					color={COLORS.brandInk}
					font="display"
					letterSpacing={17 * 0.08}
					padding="7px 14px 6px"
					size={17}
				>
					{kind}
				</Tag>
			</div>
		</div>
	);
}

/**
 * The slanted cut: a triangle in the page gradient (drawn in card space, so
 * it matches the page behind the text) over the left of the panel.
 */
function PanelCut({ width }: { width: number }) {
	const left = panelLeft(width);
	const line = gradientLine(PAGE_GRADIENT.angle, W, H);
	return (
		<svg
			aria-hidden="true"
			height={H}
			style={{ left: 0, position: "absolute", top: 0 }}
			viewBox={`0 0 ${PANEL_LEAN + 2} ${H}`}
			width={PANEL_LEAN + 2}
			xmlns="http://www.w3.org/2000/svg"
		>
			<defs>
				<linearGradient
					gradientUnits="userSpaceOnUse"
					id="page"
					x1={line.x1 - left}
					x2={line.x2 - left}
					y1={line.y1}
					y2={line.y2}
				>
					{PAGE_GRADIENT.stops.map(([at, color]) => (
						<stop key={at} offset={at} stopColor={color} />
					))}
				</linearGradient>
			</defs>
			<polygon fill="url(#page)" points={`0,0 ${PANEL_LEAN},0 0,${H}`} />
		</svg>
	);
}

/** A picture filling the panel (already cut to its size in sharp). */
export function PanelPicture({ src, width }: { src: string; width: number }) {
	return (
		// biome-ignore lint/performance/noImgElement: satori draws <img>, not next/image.
		<img
			alt=""
			height={H}
			src={src}
			style={{ left: 0, position: "absolute", top: 0 }}
			width={width}
		/>
	);
}

/**
 * The Titan-blue slab of the default card (light top left, deeper toward
 * the bottom), for a panel with no picture.
 */
export function BlueSlab({ width }: { width: number }) {
	const line = gradientLine(170, width, H);
	return (
		<svg
			aria-hidden="true"
			height={H}
			style={{ left: 0, position: "absolute", top: 0 }}
			viewBox={`0 0 ${width} ${H}`}
			width={width}
			xmlns="http://www.w3.org/2000/svg"
		>
			<defs>
				<linearGradient
					gradientUnits="userSpaceOnUse"
					id="slab"
					x1={line.x1}
					x2={line.x2}
					y1={line.y1}
					y2={line.y2}
				>
					<stop offset="30%" stopColor={COLORS.brand} />
					<stop offset="100%" stopColor={COLORS.brandDeep} />
				</linearGradient>
				<radialGradient
					cx="0"
					cy="0"
					gradientTransform={`scale(1 ${(0.9 * H) / (1.2 * width)})`}
					gradientUnits="userSpaceOnUse"
					id="light"
					r={1.2 * width}
				>
					<stop offset="0%" stopColor={COLORS.brandLight} stopOpacity="1" />
					<stop offset="55%" stopColor={COLORS.brandLight} stopOpacity="0" />
				</radialGradient>
			</defs>
			<rect fill="url(#slab)" height={H} width={width} x="0" y="0" />
			<rect fill="url(#light)" height={H} width={width} x="0" y="0" />
		</svg>
	);
}

/** The ink mark centred on a panel (no picture): `height` high, `top` from the panel top. */
export function PanelMark({
	height,
	top,
	width,
}: {
	height: number;
	top: number;
	width: number;
}) {
	return (
		<div
			style={{
				display: "flex",
				justifyContent: "center",
				left: PANEL_LEAN / 2,
				position: "absolute",
				top,
				width: width - PANEL_LEAN / 2,
			}}
		>
			<Mark color={COLORS.brandInk} height={height} />
		</div>
	);
}

export interface FrameProps {
	/** The text column and anything else left of the panel, absolutely placed. */
	children: ReactNode;
	/** The card type in the tag ("Player", "Item", "Forum", "Server"). */
	kind: string;
	/** What fills the panel: a picture, a slab or a colour fill. */
	panel: ReactNode;
	/** What sits on the panel's picture (an avatar, item art, the author). */
	panelContent?: ReactNode;
	/** Width of the picture panel at its bottom edge. */
	panelWidth: number;
}

export function Frame({
	children,
	kind,
	panel,
	panelContent,
	panelWidth,
}: FrameProps) {
	return (
		<div
			style={{
				backgroundColor: COLORS.background,
				backgroundImage: PAGE_BACKGROUND,
				color: COLORS.foreground,
				display: "flex",
				fontFamily: FONT.text,
				height: H,
				position: "relative",
				width: W,
			}}
		>
			<div
				style={{
					display: "flex",
					height: H,
					left: panelLeft(panelWidth),
					overflow: "hidden",
					position: "absolute",
					top: 0,
					width: panelWidth,
				}}
			>
				{panel}
				<PanelCut width={panelWidth} />
				{panelContent}
			</div>
			<Lockup kind={kind} />
			{children}
		</div>
	);
}

/**
 * A card with one picture over all of it, made for the words on its left
 * (a section's real interface on its stage, scripts/ci/section-stage.mjs).
 */
export function StageFrame({
	children,
	kind,
	src,
}: {
	children: ReactNode;
	kind: string;
	/** The 1200 x 630 picture; null leaves the page gradient. */
	src: string | null;
}) {
	return (
		<div
			style={{
				backgroundColor: COLORS.background,
				backgroundImage: PAGE_BACKGROUND,
				color: COLORS.foreground,
				display: "flex",
				fontFamily: FONT.text,
				height: H,
				position: "relative",
				width: W,
			}}
		>
			{src ? <PanelPicture src={src} width={W} /> : null}
			<Lockup kind={kind} />
			{children}
		</div>
	);
}

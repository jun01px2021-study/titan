import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
	type MemberCardResponse,
	type MemberFinish,
	padMemberNumber,
} from "@hype/contracts/member-card";
import { ImageResponse } from "next/og";

import { apiGetPublicOrNull } from "@/lib/api";
import { oneLine } from "@/lib/og/card-parts";
import { textWidth } from "@/lib/og/detail-layout";
import { signFonts } from "@/lib/og/fonts";
import { drawableName, drawableText, fontCoverage } from "@/lib/og/glyphs";
import { CARD_CACHE, cardCacheControl } from "@/lib/og/theme";

/**
 * The profile's share picture (#967): the player's Titan 3 card on the dark
 * page, the same metal, number, name and role as the card on the profile
 * (member-card.css), drawn flat. The fonts are static TTF cuts of the site's
 * own faces (public/fonts/og): the image renderer reads no WOFF2.
 * twitter-image.tsx sends the same picture to X. Cached as CARD_CACHE.profile
 * (next/og would otherwise mark it immutable for a year, so a new name or
 * role would never reach a share preview).
 */
export const alt = "Titan 3 player card on titan.tf";
export const size = { height: 630, width: 1200 };
export const contentType = "image/png";

const STEAMID64_RE = /^\d{17}$/u;
const FONTS = join(process.cwd(), "public/fonts/og");
const count = new Intl.NumberFormat("en-US");

/** member-card.css's finishes, for the image renderer. */
const METAL: Record<
	MemberFinish,
	{
		glow: string;
		ink: string;
		lift: string;
		metal: string;
		num: string;
		sink: string;
	}
> = {
	gold: {
		glow: "rgba(216, 178, 90, 0.28)",
		ink: "rgba(76, 52, 10, 0.82)",
		lift: "rgba(255, 246, 214, 0.85)",
		metal:
			"linear-gradient(125deg, #8a6420 0%, #d8b25a 18%, #f7e7b0 34%, #c99a3e 52%, #f1d88f 70%, #a67a2c 88%, #e2c272 100%)",
		num: "linear-gradient(170deg, #fff3c9 10%, #e2bd62 48%, #93691f 92%)",
		sink: "rgba(70, 45, 5, 0.55)",
	},
	silver: {
		glow: "rgba(205, 211, 216, 0.22)",
		ink: "rgba(40, 46, 54, 0.8)",
		lift: "rgba(255, 255, 255, 0.9)",
		metal:
			"linear-gradient(125deg, #8b939b 0%, #cdd3d8 18%, #f7f9fa 34%, #b4bcc3 52%, #eef1f3 70%, #98a0a8 88%, #d9dee2 100%)",
		num: "linear-gradient(170deg, #ffffff 10%, #c9d0d6 48%, #78818a 92%)",
		sink: "rgba(30, 36, 44, 0.45)",
	},
	steel: {
		glow: "rgba(121, 130, 139, 0.22)",
		ink: "rgba(226, 231, 235, 0.78)",
		lift: "rgba(255, 255, 255, 0.3)",
		metal:
			"linear-gradient(125deg, #2b3136 0%, #555e67 18%, #89929a 34%, #454d56 52%, #79828b 70%, #323940 88%, #5f6871 100%)",
		num: "linear-gradient(170deg, #d4d9de 10%, #858e97 48%, #3a4148 92%)",
		sink: "rgba(0, 0, 0, 0.6)",
	},
};

/** The card's width; every size inside is a share of it, like cqi in CSS. */
const CARD = 820;
const cq = (n: number) => Math.round((CARD * n) / 100);

/** A name as the large line: as wide as the card allows, never tiny. */
const nameSize = (name: string) =>
	Math.round(
		Math.max(cq(6), Math.min(cq(12), (cq(80) * 100) / textWidth(name, 100)))
	);

export default async function Image({
	params,
}: {
	params: Promise<{ steamId: string }>;
}) {
	const { steamId } = await params;
	const [card, display, text, signs] = await Promise.all([
		STEAMID64_RE.test(steamId)
			? apiGetPublicOrNull<MemberCardResponse>(
					`/api/social/profiles/${steamId}/card`
				).catch(() => null)
			: null,
		readFile(join(FONTS, "MonaSans-ExtraBold-Wide.ttf")),
		readFile(join(FONTS, "HankenGrotesk-SemiBold.ttf")),
		signFonts(),
	]);
	const letters = fontCoverage(display);
	const finish = card?.finish ?? "steel";
	const look = METAL[finish];
	const number = card?.number ? `#${padMemberNumber(card.number)}` : null;
	const caption = card?.number
		? `Titan 3 player · No. ${count.format(card.number)} of ${count.format(card.total)}`
		: "Titan 3 player";
	const engraved = { color: look.ink, textShadow: `0 2px 0 ${look.lift}` };
	const draw = async (shown: string) => {
		// Without a number the name is the large line, not the site's address.
		const large = shown || "titan.tf";
		const image = new ImageResponse(
			<div
				style={{
					alignItems: "center",
					backgroundColor: "#0b0d10",
					backgroundImage: `radial-gradient(circle at 50% 42%, ${look.glow}, rgba(11, 13, 16, 0) 62%)`,
					display: "flex",
					flexDirection: "column",
					height: "100%",
					justifyContent: "center",
					width: "100%",
				}}
			>
				<div
					style={{
						backgroundImage: look.metal,
						borderRadius: cq(4.2),
						boxShadow:
							"0 24px 48px -8px rgba(0, 0, 0, 0.6), 0 6px 12px rgba(0, 0, 0, 0.35)",
						display: "flex",
						flexDirection: "column",
						fontFamily: "Mona Sans",
						height: Math.round((CARD * 630) / 1000),
						justifyContent: "space-between",
						padding: `${cq(6)}px ${cq(7)}px ${cq(5.5)}px`,
						position: "relative",
						width: CARD,
					}}
				>
					{/* The light, from the top left like the card at rest. */}
					<div
						style={{
							backgroundImage:
								"radial-gradient(circle at 30% 20%, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 50%)",
							borderRadius: cq(4.2),
							display: "flex",
							inset: 0,
							position: "absolute",
						}}
					/>
					<div
						style={{
							...engraved,
							display: "flex",
							fontSize: cq(3),
							justifyContent: "space-between",
							letterSpacing: "0.16em",
							textTransform: "uppercase",
						}}
					>
						<span>titan.tf</span>
						<span>Titan 3</span>
					</div>
					{number ? (
						<div
							style={{
								backgroundClip: "text",
								backgroundImage: look.num,
								color: "transparent",
								display: "flex",
								fontSize: Math.min(cq(19), cq(76 / Math.max(number.length, 4))),
								lineHeight: 1,
								textShadow: `-3px -4px 0 ${look.lift}, 5px 6px 4px ${look.sink}`,
							}}
						>
							{number}
						</div>
					) : (
						<div
							style={{
								...engraved,
								...oneLine,
								fontSize: nameSize(large),
								lineHeight: 1.2,
								maxWidth: cq(86),
							}}
						>
							{large}
						</div>
					)}
					<div
						style={{
							...engraved,
							alignItems: "flex-end",
							display: "flex",
							justifyContent: "space-between",
						}}
					>
						<span
							style={{
								fontSize: cq(4.4),
								maxWidth: cq(62),
								overflow: "hidden",
								textOverflow: "ellipsis",
								whiteSpace: "nowrap",
							}}
						>
							{number ? shown : ""}
						</span>
						<span
							style={{
								fontSize: cq(2.9),
								letterSpacing: "0.16em",
								textTransform: "uppercase",
							}}
						>
							{card?.role ?? ""}
						</span>
					</div>
				</div>
				<div
					style={{
						color: "rgba(255, 255, 255, 0.72)",
						display: "flex",
						fontFamily: "Hanken Grotesk",
						fontSize: 26,
						marginTop: 28,
					}}
				>
					{caption}
				</div>
			</div>,
			{
				...size,
				fonts: [
					{ data: display, name: "Mona Sans", style: "normal", weight: 800 },
					{ data: text, name: "Hanken Grotesk", style: "normal", weight: 600 },
					...signs.fonts,
				],
				headers: { "cache-control": cardCacheControl(CARD_CACHE.profile) },
			}
		);
		return new Response(await image.arrayBuffer(), { headers: image.headers });
	};
	const name = card?.name ?? "";
	try {
		return await draw(drawableName(name, [letters, signs.covered]));
	} catch (error) {
		// next/og stops at a font rule it does not know, as in most Arabic names.
		console.error("[og] profile card drawn with plain letters only:", error);
		return await draw(drawableText(name, letters));
	}
}

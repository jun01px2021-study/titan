/**
 * Share card routes (each segment's opengraph-image.tsx): the image
 * metadata with alt text from the record, and the PNG. A missing record,
 * an API failure or a drawing error all give the site's default card
 * (public/og/titan.png), never an error page.
 */
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import sharp from "sharp";

import { DEFAULT_OG_IMAGE } from "@/lib/seo";

import { ItemCard, ServerCard, ThreadCard } from "./cards";
import { cardFonts } from "./fonts";
import { drawableText } from "./glyphs";
import { picture, pictures } from "./images";
import type { ItemCardModel, ServerCardModel, ThreadCardModel } from "./models";
import {
	cardCacheControl,
	FAILED_CARD_CACHE,
	OG_CONTENT_TYPE,
	OG_SIZE,
} from "./theme";

/** Cards above this many bytes are re-encoded as palette PNGs. */
const MAX_BYTES = 280 * 1024;
const DEFAULT_CARD = join(process.cwd(), "public/og/titan.png");

/** The one image of each card route (generateImageMetadata). */
export async function cardMetadata(
	model: Promise<{ alt: string } | null>
): Promise<
	{
		alt: string;
		contentType: string;
		id: string;
		size: typeof OG_SIZE;
	}[]
> {
	const alt = (await model.catch(() => null))?.alt ?? DEFAULT_OG_IMAGE.alt;
	return [{ alt, contentType: OG_CONTENT_TYPE, id: "card", size: OG_SIZE }];
}

const send = (
	body: Uint8Array,
	cacheControl: string,
	contentType: string = OG_CONTENT_TYPE
) =>
	new Response(new Uint8Array(body), {
		headers: {
			"cache-control": cacheControl,
			"content-type": contentType,
		},
	});

/** public/og/titan.png, the site's own card. */
export async function defaultCard(cacheControl: string): Promise<Response> {
	return send(await readFile(DEFAULT_CARD), cacheControl);
}

/** The PNG of a card element: palette-encoded when the full-colour file is too big to share. */
export async function drawPng(element: ReactElement): Promise<Buffer> {
	const { fonts } = await cardFonts();
	const image = new ImageResponse(element, { ...OG_SIZE, fonts });
	const bytes = Buffer.from(await image.arrayBuffer());
	if (bytes.byteLength <= MAX_BYTES) {
		return bytes;
	}
	return sharp(bytes)
		.png({ colours: 256, compressionLevel: 9, effort: 10, palette: true })
		.toBuffer();
}

/** The card as a JPEG: smaller and smoother than 256 colours when a picture fills it. */
async function drawJpeg(element: ReactElement): Promise<Buffer> {
	const { fonts } = await cardFonts();
	const image = new ImageResponse(element, { ...OG_SIZE, fonts });
	return sharp(Buffer.from(await image.arrayBuffer()))
		.jpeg({ chromaSubsampling: "4:4:4", mozjpeg: true, quality: 88 })
		.toBuffer();
}

type Drawer<M> = (
	model: M,
	text: (value: string) => string
) => Promise<ReactElement>;

/** `model` drawn as its card element, its text kept to what the fonts draw. */
export async function cardElement<M>(
	model: M,
	drawer: Drawer<M>
): Promise<ReactElement> {
	const { covered } = await cardFonts();
	return drawer(model, (value) => drawableText(value, covered));
}

/**
 * The card for `model`, or the default card when there is none, with a
 * Cache-Control for shared caches of `sMaxAge` seconds (theme.ts CARD_CACHE).
 * `asPhoto` says which cards one picture fills: those go out as a JPEG.
 */
export async function cardImage<M>(
	model: Promise<M | null>,
	drawer: Drawer<M>,
	sMaxAge: number,
	asPhoto?: (model: M) => boolean
): Promise<Response> {
	const cacheControl = cardCacheControl(sMaxAge);
	try {
		const found = await model;
		if (!found) {
			return await defaultCard(cacheControl);
		}
		const element = await cardElement(found, drawer);
		return asPhoto?.(found)
			? send(await drawJpeg(element), cacheControl, "image/jpeg")
			: send(await drawPng(element), cacheControl);
	} catch (error) {
		console.error("[og] card failed, sending the default card:", error);
		return await defaultCard(FAILED_CARD_CACHE);
	}
}

const AVATAR = { fit: "cover", format: "jpeg" } as const;

/** An avatar at `size` and the blurred backdrop of a panel `width` wide, from one read. */
async function avatarPanel(src: string | null, size: number, width: number) {
	const [front, backdrop] = await pictures(src, [
		{ ...AVATAR, height: size, width: size },
		{ ...AVATAR, backdrop: true, height: OG_SIZE.height, width },
	]);
	return { backdrop: backdrop ?? null, front: front ?? null };
}

export const drawItem: Drawer<ItemCardModel> = async (model, text) => (
	<ItemCard
		art={
			await picture(model.image, {
				fit: "contain",
				format: "png",
				height: 420,
				width: 420,
			})
		}
		model={model}
		text={text}
	/>
);

export const drawThread: Drawer<ThreadCardModel> = async (model, text) => (
	<ThreadCard
		model={model}
		pictures={await avatarPanel(model.author.avatar, 200, 420)}
		text={text}
	/>
);

/** Server covers fill a 640 x 630 panel and are never enlarged more than twice. */
const COVER = {
	...AVATAR,
	height: OG_SIZE.height,
	maxUpscale: 2,
	width: 640,
} as const;

export const drawServer: Drawer<ServerCardModel> = async (model, text) => (
	<ServerCard
		cover={
			(await picture(model.cover, COVER)) ??
			(model.modeCover === model.cover
				? null
				: await picture(model.modeCover, COVER))
		}
		model={model}
		text={text}
	/>
);

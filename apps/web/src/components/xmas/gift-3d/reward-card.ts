// The reward's card: its art on a lit card in its quality colour, for titan
// items, chests and flairs (no 3D model), and the stand-in when a TF2 model
// does not load. The art is painted on a 2D canvas first; art the browser
// will not let WebGL read (another origin without CORS) leaves the card with
// its mark and name instead.

import { plainText } from "@hype/contracts/colour-codes";
import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";

import { itemImageUrl } from "@/lib/items";

import { rewardColour } from "./reward-colour";

const PX = 256;
const CARD = { d: 0.05, size: 0.72 } as const;

/** The item's art, or null when it cannot be drawn into a texture. */
function loadArt(src: string): Promise<HTMLImageElement | null> {
	return new Promise((resolve) => {
		const image = new Image();
		image.crossOrigin = "anonymous";
		image.decoding = "async";
		image.onload = () => resolve(image.naturalWidth > 0 ? image : null);
		image.onerror = () => resolve(null);
		image.src = src;
	});
}

/** A rosette (the flair's award), white, centred. */
function drawRosette(ctx: CanvasRenderingContext2D) {
	ctx.fillStyle = "rgba(255,255,255,0.92)";
	ctx.beginPath();
	ctx.moveTo(100, 150);
	ctx.lineTo(80, 218);
	ctx.lineTo(108, 202);
	ctx.lineTo(124, 226);
	ctx.lineTo(128, 160);
	ctx.closePath();
	ctx.fill();
	ctx.beginPath();
	ctx.moveTo(156, 150);
	ctx.lineTo(176, 218);
	ctx.lineTo(148, 202);
	ctx.lineTo(132, 226);
	ctx.lineTo(128, 160);
	ctx.closePath();
	ctx.fill();
	ctx.beginPath();
	ctx.arc(128, 110, 58, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "rgba(0,0,0,0.25)";
	ctx.beginPath();
	ctx.arc(128, 110, 38, 0, Math.PI * 2);
	ctx.fill();
}

/** The face: quality colour, the art (or the mark and name), a soft rim. */
function paintFace(
	ctx: CanvasRenderingContext2D,
	colour: string,
	art: HTMLImageElement | null,
	mark: "item" | "chest" | "flair",
	name: string
) {
	const ground = ctx.createLinearGradient(0, 0, 0, PX);
	ground.addColorStop(0, colour);
	ground.addColorStop(1, "rgba(0,0,0,0.55)");
	ctx.fillStyle = "#1b1f2a";
	ctx.fillRect(0, 0, PX, PX);
	ctx.globalAlpha = 0.85;
	ctx.fillStyle = ground;
	ctx.fillRect(0, 0, PX, PX);
	ctx.globalAlpha = 1;
	ctx.strokeStyle = colour;
	ctx.lineWidth = 10;
	ctx.strokeRect(5, 5, PX - 10, PX - 10);
	if (art) {
		const pad = 26;
		const box = PX - pad * 2;
		const scale = Math.min(box / art.naturalWidth, box / art.naturalHeight);
		const w = art.naturalWidth * scale;
		const h = art.naturalHeight * scale;
		ctx.drawImage(art, (PX - w) / 2, (PX - h) / 2, w, h);
		return;
	}
	if (mark === "flair") {
		drawRosette(ctx);
		return;
	}
	const font = getComputedStyle(document.body).fontFamily || "sans-serif";
	ctx.fillStyle = "#fff";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.font = `800 30px ${font}`;
	const words = plainText(name).trim();
	ctx.fillText(
		words.length > 16 ? `${words.slice(0, 15)}…` : words,
		PX / 2,
		PX / 2
	);
}

export interface CardSpec {
	image: string | null;
	mark: "item" | "chest" | "flair";
	name: string;
	quality: string;
}

/** The card, standing up, facing the camera, its foot at y = 0. */
export async function buildCard(
	kit: StageKit,
	spec: CardSpec
): Promise<Three.Group> {
	const { THREE } = kit;
	const art = spec.image ? await loadArt(itemImageUrl(spec.image)) : null;
	const colour = rewardColour(spec.quality);
	const canvas = document.createElement("canvas");
	canvas.width = PX;
	canvas.height = PX;
	const ctx = canvas.getContext("2d");
	if (ctx) {
		try {
			paintFace(ctx, colour, art, spec.mark, spec.name);
		} catch {
			paintFace(ctx, colour, null, spec.mark, spec.name);
		}
	}
	const map = new THREE.CanvasTexture(canvas);
	map.colorSpace = THREE.SRGBColorSpace;
	map.anisotropy = 4;
	const face = new THREE.MeshStandardMaterial({
		emissive: "#ffffff",
		emissiveIntensity: 0.18,
		emissiveMap: map,
		map,
		metalness: 0.05,
		roughness: 0.45,
	});
	const edge = new THREE.MeshStandardMaterial({
		color: colour,
		metalness: 0.5,
		roughness: 0.35,
	});
	const mesh = new THREE.Mesh(
		new THREE.BoxGeometry(CARD.size, CARD.size, CARD.d),
		[edge, edge, edge, edge, face, face]
	);
	mesh.position.y = CARD.size / 2;
	const group = new THREE.Group();
	group.add(mesh);
	return group;
}

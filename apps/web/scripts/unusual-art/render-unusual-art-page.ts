// The page render-unusual-art.ts opens: draws one Unusual effect the way an
// avatar shows it (components/flair/unusual-particles.ts, unusual-drawn.ts).
import { drawStill } from "@/components/flair/unusual-drawn";
import { openParticles } from "@/components/flair/unusual-particles";
import type { StillPage } from "./still-page";

const page = window as unknown as StillPage;

const webp = (canvas: HTMLCanvasElement, quality: number) => {
	const picture = canvas.toDataURL("image/webp", quality);
	return picture.slice(picture.indexOf(",") + 1);
};

page.still = async ({ effect, height, later, quality, width }) => {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	if (typeof effect === "string") {
		drawStill(canvas, effect);
		return webp(canvas, quality);
	}
	const open = await openParticles(canvas, effect);
	if (!open) {
		return null;
	}
	if (later > 0) {
		open.effect.update(open.time + later);
	}
	open.draw();
	const picture = webp(canvas, quality);
	open.close();
	return picture;
};
page.ready = true;

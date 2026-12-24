// The page render-unusual-art.ts opens: draws one of TF2's Unusual effects the
// way an avatar shows it (components/flair/unusual-particles.ts).
import { openParticles } from "@/components/flair/unusual-particles";
import type { StillPage } from "./still-page";

const page = window as unknown as StillPage;

page.still = async ({ effect, height, later, quality, width }) => {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const open = await openParticles(canvas, effect);
	if (!open) {
		return null;
	}
	if (later > 0) {
		open.effect.update(open.time + later);
	}
	open.draw();
	const picture = canvas.toDataURL("image/webp", quality);
	open.close();
	return picture.slice(picture.indexOf(",") + 1);
};
page.ready = true;

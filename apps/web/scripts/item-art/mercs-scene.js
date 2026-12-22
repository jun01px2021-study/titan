// The items that change who you are, shown with TF2's own mercenaries (the TF2
// Wiki's class renders, merc-render.js).
//
//   change-class    Heavy and Scout back to back: a different class
//   giant-yourself  the same Soldier twice, once at double size
import { place, wikiRender } from "./merc-render.js";

/** A picture of wiki renders: each file goes in its own box, back to front. */
function group(figures) {
	const renders = [];
	return {
		draw(ctx, size) {
			figures.forEach(({ box }, i) => {
				place(ctx, size, renders[i], box, { shadow: i > 0 });
			});
		},
		async load() {
			const loaded = await Promise.all(figures.map((f) => wikiRender(f.file)));
			renders.splice(0, renders.length, ...loaded);
		},
	};
}

export const changeClass = group([
	{ box: { h: 0.86, w: 0.66, x: 0.03, y: 0.06 }, file: "0/08/Heavy.png" },
	{ box: { h: 0.74, w: 0.44, x: 0.55, y: 0.2 }, file: "6/69/Scout.png" },
]);

export const giantYourself = group([
	{ box: { h: 0.9, w: 0.74, x: 0.24, y: 0.04 }, file: "7/7b/Soldier.png" },
	{ box: { h: 0.45, w: 0.4, x: 0.02, y: 0.51 }, file: "7/7b/Soldier.png" },
]);

// The stage behind a section's share card (#1786): a page's real interface as
// a window leaning in from the right, cut off by the card's edge, with a lamp
// behind it, like the Titan Launcher banners (launcher-stage.css). The card's
// words (lib/og/section-card.tsx) go on the empty left side. One HTML page
// with no script and no request, drawn by section-shots.mjs.

/** Every share card is 1200 x 630 (apps/web/src/lib/og/theme.ts). */
export const STAGE = { height: 630, width: 1200 };

/** Where the window stands unless a section says otherwise, in card px. */
const WINDOW = {
	leanX: 8,
	leanY: -16,
	leanZ: 2.5,
	left: 600,
	top: 92,
	width: 1030,
};

/** `picture` is a data URI; `place` overrides parts of WINDOW. */
export function stagePage(picture, place = {}) {
	const at = { ...WINDOW, ...place };
	return `<!doctype html>
<style>
	* { box-sizing: border-box; margin: 0; }
	body { background: #071922; height: ${STAGE.height}px; overflow: hidden; width: ${STAGE.width}px; }
	.stage { height: 100%; isolation: isolate; overflow: hidden; position: relative; }
	.light, .light::before, .shade { inset: 0; position: absolute; }
	.light {
		background: radial-gradient(ellipse 48% 84% at 74% 58%, rgb(75 222 255 / 0.62), transparent 74%);
		z-index: -2;
	}
	.light::before {
		background: repeating-conic-gradient(
			from 4deg at 74% 58%,
			rgb(75 222 255 / 0.13) 0deg 6deg,
			transparent 7deg 14deg,
			rgb(75 222 255 / 0.13) 15deg
		);
		content: "";
		mask-image: radial-gradient(ellipse 60% 112% at 74% 58%, black 25%, transparent);
	}
	/* The words' side stays dark, so they read at the size of a phone. */
	.shade {
		background: linear-gradient(90deg, rgb(4 14 20 / 0.72) 30%, transparent 56%);
		z-index: -1;
	}
	.scene { inset: 0; perspective: 1500px; perspective-origin: 62% 40%; position: absolute; }
	.window {
		background: #000;
		border-radius: 16px;
		box-shadow: 0 10px 20px rgb(1 8 12 / 0.45), 0 44px 80px rgb(1 8 12 / 0.7);
		left: ${at.left}px;
		overflow: hidden;
		position: absolute;
		top: ${at.top}px;
		transform: rotateX(${at.leanX}deg) rotateY(${at.leanY}deg) rotateZ(${at.leanZ}deg);
		transform-origin: 0 0;
		width: ${at.width}px;
	}
	.window img { display: block; width: 100%; }
</style>
<div class="stage">
	<div class="light"></div>
	<div class="shade"></div>
	<div class="scene"><div class="window"><img alt="" src="${picture}"></div></div>
</div>`;
}

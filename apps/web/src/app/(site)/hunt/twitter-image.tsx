/** X (Twitter) card, the same picture as opengraph-image.tsx, of The Hunt: its nine cards, the found ones bright (lib/og/hunt-card.tsx). */
import { drawHunt, HUNT_CARD_SECONDS, loadHunt } from "@/lib/og/hunt-card";
import { cardImage, cardMetadata } from "@/lib/og/render";

// Drawn per request so its own Cache-Control reaches the browser and
// Cloudflare; the API read behind it is reused for two minutes.
export const dynamic = "force-dynamic";

export function generateImageMetadata() {
	return cardMetadata(loadHunt());
}

export default function Image() {
	return cardImage(loadHunt(), drawHunt, HUNT_CARD_SECONDS);
}

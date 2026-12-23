/** Share picture of a profile's tab: the profile's own Titan 3 card (#967). */
import Card from "../opengraph-image";

// Literals, not re-exports: Next reads these fields from this file itself.
export const alt = "Titan 3 player card on titan.tf";
export const size = { height: 630, width: 1200 };
export const contentType = "image/png";

export default function Image(props: { params: Promise<{ steamId: string }> }) {
	return Card(props);
}

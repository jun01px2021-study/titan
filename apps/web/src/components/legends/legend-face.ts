import { SEVEN } from "./legends-seven-data";

/**
 * The small picture of a Legend's face, cut from their poster, or null for a
 * name that is not one of the seven.
 */
export function legendFace(name: string): string | null {
	const wanted = name.trim().toLowerCase();
	const legend = SEVEN.find((s) => s.name.trim().toLowerCase() === wanted);
	return legend ? `/legends/seven/face/${legend.id}.webp` : null;
}

/**
 * One photo on a post. Only pictures the site stores itself are drawn
 * (media.titan.tf or a path on the site); anything else is skipped.
 */
export interface PostAttachment {
	/** Short description for screen readers, written by the author. */
	alt?: string;
	/** Average colour ("#3a4f6b"), shown until the picture has loaded. */
	color?: string;
	height: number;
	id: string;
	/** A smaller version for the card ring, when one is stored. */
	thumbUrl?: string;
	/** The full-size version, for the viewer. */
	url: string;
	width: number;
}

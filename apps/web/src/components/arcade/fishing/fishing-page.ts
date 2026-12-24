import { PAGE_TOP_DESKTOP } from "@/components/site/page-header";

/**
 * Below `md` the pond runs edge to edge (with `{...PAGE_FLUSH}`), from `md` it
 * sits inside the page padding. `--op-above` is the height the scene leaves
 * out of the window for that padding: the page top and the bottom (1rem).
 */
export const FISHING_PAGE = `md:px-4 md:pb-4 md:[--op-above:calc(var(--page-top)+1rem)] ${PAGE_TOP_DESKTOP}`;

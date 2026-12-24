import { PAGE_TOP_DESKTOP } from "@/components/site/page-header";

/**
 * Below `md` the mine runs edge to edge (with `{...PAGE_FLUSH}`), from `md` it
 * sits inside the page padding. `--mn-above` is the height the scene leaves
 * out of the window for that padding: the page top and the bottom (1rem).
 */
export const MINE_PAGE = `md:px-4 md:pb-4 md:[--mn-above:calc(var(--page-top)+1rem)] ${PAGE_TOP_DESKTOP}`;

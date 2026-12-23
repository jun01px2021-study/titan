/**
 * The one phone width of the site: below it the phone layout shows (the bar
 * at the bottom) and every dialog, menu and list opens as a drawer from the
 * bottom (#1788). It is Tailwind's `md`; the styles that say it in numbers
 * are held to it by phone.test.ts.
 */
export const PHONE_WIDTH = 768;
export const PHONE_QUERY = `(max-width: ${PHONE_WIDTH - 0.02}px)`;
/** A phone on its side, also one too wide for the phone layout: no room for a box beside the rail. */
export const LYING_PHONE_QUERY = "(max-height: 500px) and (pointer: coarse)";

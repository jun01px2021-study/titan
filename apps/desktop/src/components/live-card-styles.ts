// The classes the cards of the Live now row share (home-live.tsx, live-goal.tsx).
export const SHELL =
	"relative flex flex-col overflow-hidden rounded-3xl bg-card p-4";
export const TITLE =
	"truncate font-display font-extrabold text-lg uppercase leading-none";
export const CHIP =
	"inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold text-[11px] uppercase leading-none";
const PILL =
	"inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 font-semibold text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 @min-[40rem]:flex-none";
export const SECONDARY = `${PILL} bg-foreground/[0.08] hover:bg-foreground/[0.14]`;
/** Join on the legend card: the row's one brand (cyan) button. */
export const PRIMARY = `${PILL} bg-brand text-brand-foreground hover:bg-brand/90`;
export const BODY = "text-muted-foreground text-xs";

/**
 * Phones: a tap target of at least 40px around a smaller button, which looks
 * the same (an invisible layer centred on it, #1239). For the areas not to
 * overlap, neighbours need 40px from centre to centre: `max-md:gap-3` between
 * 28px icon buttons. Not inside a box that cuts off what sticks out.
 */
export const TAP_AREA =
	"max-md:relative max-md:after:absolute max-md:after:top-1/2 max-md:after:left-1/2 max-md:after:h-10 max-md:after:w-full max-md:after:min-w-10 max-md:after:-translate-x-1/2 max-md:after:-translate-y-1/2";

// A card that a long press opened stays until a tap outside, Escape or its own
// buttons close it (#2037). After a touch the browser also sends mouse events
// of its own, and when one of them "leaves" the picture, the card would close
// as if a mouse had moved away: on a phone the drawer went before a button in
// it could be tapped.
let held = false;

/** Called when a long press opens the card. */
export function holdCard() {
	held = true;
}

/**
 * Whether the card stays open against this change. Any other change ends the
 * hold.
 */
export function staysHeld(open: boolean, reason: string): boolean {
	if (held && !open && reason === "trigger-hover") {
		return true;
	}
	if (!open || reason === "trigger-hover") {
		held = false;
	}
	return false;
}

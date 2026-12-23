/** Polar puts the checkout's id here; it must arrive as written, not encoded. */
const CHECKOUT_ID = "checkout_id={CHECKOUT_ID}";

/**
 * Where Polar sends the player after paying. The page can only say what became
 * of the payment when the address names the checkout, so that is added to a
 * `POLAR_SUCCESS_URL` set without it (#1721).
 */
export function checkoutReturnUrl(successUrl: string): string {
	if (successUrl.includes("{CHECKOUT_ID}")) {
		return successUrl;
	}
	const [page = "", ...hash] = successUrl.split("#");
	const joined = `${page}${page.includes("?") ? "&" : "?"}${CHECKOUT_ID}`;
	return [joined, ...hash].join("#");
}

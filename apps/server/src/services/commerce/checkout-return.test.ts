import { expect, test } from "bun:test";

import { checkoutReturnUrl } from "./checkout-return";

const PAGE = "https://example.com/success";
const ID = "checkout_id={CHECKOUT_ID}";

test("the return address always names the checkout, once", () => {
	expect(checkoutReturnUrl(PAGE)).toBe(`${PAGE}?${ID}`);
	expect(checkoutReturnUrl(`${PAGE}?from=polar`)).toBe(
		`${PAGE}?from=polar&${ID}`
	);
	expect(checkoutReturnUrl(`${PAGE}#paid`)).toBe(`${PAGE}?${ID}#paid`);
	expect(checkoutReturnUrl(`${PAGE}?${ID}`)).toBe(`${PAGE}?${ID}`);
});

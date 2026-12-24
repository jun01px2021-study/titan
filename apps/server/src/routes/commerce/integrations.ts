// External integration of the commerce package: Polar (every checkout is
// created server-side).
import { ENV } from "../../env.server";
import type { CreatePolarCheckout } from "../../services/commerce/checkout";
import { checkoutReturnUrl } from "../../services/commerce/checkout-return";
import { wrapError } from "../../services/commerce/errors";
import { polarClient } from "../../services/commerce/polar-client";

// Kept with the Polar client, where the jobs read them too.
export { polarProductIds } from "../../services/commerce/polar-client";

/**
 * Create a Polar checkout from server-chosen parameters (see
 * services/commerce/checkout): discount codes and trials off, our return URL.
 */
export const createPolarCheckout: CreatePolarCheckout = async ({
	allowDiscountCodes,
	allowTrial,
	amount,
	externalCustomerId,
	metadata,
	products,
}) => {
	try {
		const checkout = await polarClient().checkouts.create({
			...(amount === undefined ? {} : { amount }),
			allow_discount_codes: allowDiscountCodes,
			allow_trial: allowTrial,
			external_customer_id: externalCustomerId,
			metadata,
			products,
			success_url: checkoutReturnUrl(ENV.POLAR_SUCCESS_URL),
		});
		return { id: checkout.id, url: checkout.url };
	} catch (error) {
		throw wrapError(
			error,
			503,
			"CHECKOUT_FAILED",
			"Could not start the checkout, please try again later"
		);
	}
};

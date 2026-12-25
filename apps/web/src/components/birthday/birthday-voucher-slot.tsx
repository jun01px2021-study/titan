import type { MyVouchers } from "@hype/contracts/vouchers";

import { MoreMessages } from "@/i18n/provider";
import { messagesFor } from "@/i18n/server";
import { apiGet } from "@/lib/api";

import { BirthdayVoucherLazy } from "./birthday-voucher-lazy";

/**
 * The owner's birthday voucher with its first read and its texts, for the
 * banner on their own profile. Render it only for the owner on their birthday:
 * no other profile view asks for vouchers. A read that fails is asked for
 * again by the browser.
 */
export async function BirthdayVoucherSlot() {
	const [vouchers, messages] = await Promise.all([
		apiGet<MyVouchers>("/api/commerce/vouchers").catch(() => undefined),
		messagesFor("birthday"),
	]);
	return (
		<MoreMessages messages={messages}>
			<BirthdayVoucherLazy initial={vouchers} />
		</MoreMessages>
	);
}

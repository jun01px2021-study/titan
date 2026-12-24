import { redirect } from "next/navigation";

import { balanceHref } from "@/components/servers/admin/balance/balance-links";

/** The nav entry opens the first list. */
export default function Page() {
	redirect(balanceHref("x1000-pvp"));
}

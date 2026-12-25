"use client";

import { WithdrawalSettingsForm } from "@/components/admin/commerce/withdrawal-settings-form";
import { AdminSettingsSearch } from "@/components/admin/search/admin-settings-search";

/** What a player needs to withdraw metal, and the daily limit (#1695). */
export function WithdrawalRulesTab() {
	return (
		<div className="space-y-4">
			<p className="text-muted-foreground text-sm">
				What a player needs before they can withdraw in the Bank. A linked Steam
				account, no ban or trade ban on Titan, no Steam trade ban and gems that
				were bought or earned by playing are always required.
			</p>
			<AdminSettingsSearch>
				<WithdrawalSettingsForm />
			</AdminSettingsSearch>
		</div>
	);
}

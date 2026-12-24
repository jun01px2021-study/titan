import { Button } from "@hype/ui/components/button";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { EconomyDashboard } from "@/components/commerce/admin-economy";
import { economyLedgerHref } from "@/components/commerce/economy-paths";

export const metadata: Metadata = { title: "Whole economy" };

type Params = Record<string, string | string[] | undefined>;

/** /admin/commerce/economy?currency&range&country: the whole economy. */
export default async function AdminEconomyPage({
	searchParams,
}: {
	searchParams: Promise<Params>;
}) {
	await requireAdminRole("admin", "/admin/commerce/economy");
	const { country } = await searchParams;
	const place = typeof country === "string" && country ? country : null;
	return (
		<StaffPage
			actions={
				<>
					<Button
						nativeButton={false}
						render={<Link href={economyLedgerHref(place)} />}
						variant="outline"
					>
						{place ? `Every entry in ${place}` : "Every entry"}
					</Button>
					<Button
						nativeButton={false}
						render={<Link href={"/admin/commerce/ledger" as Route} />}
						variant="outline"
					>
						Balance history
					</Button>
				</>
			}
			description="What all players hold and spend, by country. Open a country or a player for the details."
			title="Whole economy"
		>
			<EconomyDashboard />
		</StaffPage>
	);
}

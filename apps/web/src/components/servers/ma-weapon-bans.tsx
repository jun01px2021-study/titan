import { type BalanceBan, balanceBans } from "@hype/contracts/balance/bans";
import type { BalanceChange } from "@hype/contracts/balance/lists";
import Link from "next/link";

import { votesHref } from "@/components/balance/suggestions/vote-links";
import { LegalTable } from "@/components/core/legal-document";
import { apiGetPublic } from "@/lib/api";
import { MA_WEAPON_BANS_REPO } from "@/lib/ma-weapon-bans";

const REVALIDATE_SECONDS = 300;

/** The list players vote on (#1706); the bans it started with while the API is away. */
async function loadBans(): Promise<BalanceBan[]> {
	try {
		const { changes } = await apiGetPublic<{ changes: BalanceChange[] }>(
			"/api/balance/ma-bans",
			{},
			{ revalidate: REVALIDATE_SECONDS }
		);
		return balanceBans("ma-bans", changes);
	} catch {
		return balanceBans("ma-bans", []);
	}
}

/** The Machine Attacks weapon ban list with the reason for each (titantf/titan#1201). */
export async function MaWeaponBansTable() {
	const bans = await loadBans();
	if (bans.length === 0) {
		return <p>No weapon is banned now.</p>;
	}
	return (
		<LegalTable
			head={["Weapon", "Why it is banned"]}
			rows={bans.map(({ name, reason, source }) => [
				source ? (
					<a
						className="font-medium text-foreground underline-offset-4 hover:underline"
						href={source}
						key="name"
						rel="noopener"
					>
						{name}
					</a>
				) : (
					<span className="font-medium text-foreground" key="name">
						{name}
					</span>
				),
				reason,
			])}
		/>
	);
}

/** Where players change the list. */
export const MaWeaponBansVotes = () => (
	<Link className="underline" href={votesHref("ma-bans")}>
		weapon balance votes
	</Link>
);

/** Below a Machine Attacks server's page: what is banned there and why. */
export function MaWeaponBansSection() {
	return (
		<section
			aria-labelledby="ma-weapon-bans"
			className="mt-8 rounded-2xl bg-card p-4 sm:p-6"
		>
			<h2 className="font-semibold text-lg" id="ma-weapon-bans">
				Banned weapons on Machine Attacks
			</h2>
			<p className="mt-1 text-muted-foreground text-sm">
				Their upgrades crash the server or other players. Spawn with one and you
				get the class's stock weapon instead. In game, type{" "}
				<code>!weaponbans</code> for this list.
			</p>
			<MaWeaponBansTable />
			<p className="text-muted-foreground text-xs">
				Players add and lift bans in the <MaWeaponBansVotes />. The plugin is
				public in{" "}
				<a className="underline" href={MA_WEAPON_BANS_REPO} rel="noopener">
					titantf/Machine-Attacks
				</a>
				.
			</p>
		</section>
	);
}

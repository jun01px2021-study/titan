"use client";

import type { AdminLinkedAccount } from "@hype/contracts/admin";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { CopyButton } from "@/components/core/copy-button";

const PROVIDER_LABEL: Record<AdminLinkedAccount["provider"], string> = {
	discord: "Discord",
	github: "GitHub",
};

/** The account's own page on Discord or GitHub; null when staff may not know. */
function accountUrl({ accountId, provider, username }: AdminLinkedAccount) {
	if (provider === "discord") {
		return accountId ? `https://discord.com/users/${accountId}` : null;
	}
	return username ? `https://github.com/${encodeURIComponent(username)}` : null;
}

function AccountRow({ account }: { account: AdminLinkedAccount }) {
	const { accountId, linkedAt, provider, username } = account;
	const label = PROVIDER_LABEL[provider];
	const name = username || "Name not known";
	const url = accountUrl(account);
	return (
		<li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-tint p-3">
			<div className="min-w-0">
				<p className="break-words">
					<span className="text-muted-foreground">{label} </span>
					{url ? (
						<a
							className="font-medium underline-offset-4 hover:underline"
							href={url}
							rel="noopener noreferrer"
							target="_blank"
						>
							{name}
						</a>
					) : (
						name
					)}
				</p>
				{accountId ? (
					<p className="flex items-center gap-1 text-muted-foreground text-xs tabular-nums">
						ID {accountId}
						<CopyButton
							label={`Copy ${label} ID`}
							size="icon-xs"
							value={accountId}
						/>
					</p>
				) : null}
			</div>
			<StaffTime date={linkedAt} />
		</li>
	);
}

/** The Discord and GitHub accounts the player connected (#1702). */
export function LinkedAccountsPanel({
	accounts = [],
}: {
	accounts?: AdminLinkedAccount[];
}) {
	return (
		<Panel flush>
			<PanelTitle
				className="p-4 md:px-5"
				hint="Accounts the player connected, and when"
				title="Linked accounts"
			/>
			{accounts.length === 0 ? (
				<p className="px-4 pb-5 text-muted-foreground text-sm md:px-5">
					No linked accounts.
				</p>
			) : (
				<ul className="space-y-1.5 px-2 pb-2 md:px-3 md:pb-3">
					{accounts.map((account) => (
						<AccountRow account={account} key={account.provider} />
					))}
				</ul>
			)}
		</Panel>
	);
}

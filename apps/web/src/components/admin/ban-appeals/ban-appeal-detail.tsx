"use client";

import type { AdminBanAppealDetail } from "@hype/contracts/admin-ban-appeals";

import { Panel } from "@/components/admin/kit/surface";

import { AppealBody } from "./ban-appeal-body";
import { AppealPills } from "./ban-appeal-card";
import { useBanAppeal } from "./use-ban-appeals";

/** One ban appeal on its own page, where links and notifications lead. */
export function BanAppealDetailView({
	initial,
	canDelete,
	root,
}: {
	initial: AdminBanAppealDetail;
	/** Admins delete (the API checks the same). */
	canDelete: boolean;
	/** Root decides over a running staff vote. */
	root: boolean;
}) {
	const { data: appeal } = useBanAppeal(initial);
	return (
		<Panel className="grid gap-5">
			<h2 className="sr-only">The appeal</h2>
			<AppealPills appeal={appeal} />
			<AppealBody appeal={appeal} canDelete={canDelete} root={root} votesOpen />
		</Panel>
	);
}

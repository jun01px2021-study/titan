import { hasRole } from "@hype/auth/role-rank";
import type { AdminBanAppealDetail } from "@hype/contracts/admin-ban-appeals";
import { buttonVariants } from "@hype/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BanAppealDetailView } from "@/components/admin/ban-appeals/ban-appeal-detail";
import { StaffPage } from "@/components/admin/kit/surface";
import { requireAdminRole } from "@/components/admin/require-role";
import { load } from "@/components/support/server-api";
import { StaffDenied } from "@/components/support/staff-denied";

export const metadata: Metadata = { title: "Ban appeal" };

/** One ban appeal (mod+; delete: admin). */
export default async function BanAppealPage({
	params,
}: {
	params: Promise<{ number: string }>;
}) {
	const n = Number.parseInt((await params).number, 10);
	if (!(n > 0)) {
		notFound();
	}
	const me = await requireAdminRole("mod", `/admin/ban-appeals/${n}`);
	const res = await load<AdminBanAppealDetail>(`/api/admin/ban-appeals/${n}`);
	if (!res.ok && res.status === 404) {
		notFound();
	}
	return (
		<StaffPage title={`Ban appeal #${n}`}>
			<Link
				className={buttonVariants({
					className: "-ml-2 w-fit",
					size: "sm",
					variant: "ghost",
				})}
				href="/admin/ban-appeals"
			>
				<ArrowLeftIcon /> Ban appeals
			</Link>
			{res.ok ? (
				<BanAppealDetailView
					canDelete={hasRole(me.user.role, "admin")}
					initial={res.data}
					root={hasRole(me.user.role, "root")}
				/>
			) : (
				<StaffDenied status={res.status} />
			)}
		</StaffPage>
	);
}

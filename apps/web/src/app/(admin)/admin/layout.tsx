import { SidebarInset, SidebarProvider } from "@hype/ui/components/sidebar";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";

import { AdminBottomTabs } from "@/components/admin/admin-bottom-tabs";
import { ADMIN_SIDEBAR_COOKIE } from "@/components/admin/admin-nav-state";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { requireAdminRole } from "@/components/admin/require-role";
import { MAIN_CONTENT_ID, SkipLink } from "@/components/site/skip-link";
import { SkulletShell } from "@/components/site/skullet-shell";
import { TopBar } from "@/components/site/top-bar";

export const metadata: Metadata = {
	robots: { follow: false, index: false },
	title: { default: "Admin", template: "%s · Admin · titan.tf" },
};

/**
 * Admin console shell: staff only (mod+); pages narrow further. From `md`
 * the navigation is the site's rail (AdminSidebar, src/rail.css): its place
 * in the row (`rail-room`) widens with it, so the page gives way to it as on
 * the site, and `--rail-pad` is its gap to the screen edge, as in the site
 * layout. Console pages take the rest of the width (no `rail-balance`).
 * Whether the rail is kept open is the provider's open state, in the
 * console's own cookie, kept open by default. The page top
 * is the site's: `--page-top` (24px under the phone bar, 40px from `md`) on
 * <main>, once, so console pages add no top space of their own. Below `md`
 * the bottom tab bar (AdminBottomTabs) stands in for the rail; the
 * site's bar is not mounted here, so it is the only bar on the page, and
 * <main> keeps its height free at the bottom as the site shell does.
 */
export default async function AdminLayout({
	children,
}: {
	children: ReactNode;
}) {
	const me = await requireAdminRole("mod");
	const cookieStore = await cookies();
	const defaultOpen = cookieStore.get(ADMIN_SIDEBAR_COOKIE)?.value !== "false";
	return (
		<SkulletShell>
			<SidebarProvider
				className="[--page-top:1.5rem] [--rail-pad:1rem] md:[--page-top:2.5rem] min-[1700px]:[--rail-pad:2.5rem]"
				cookieName={ADMIN_SIDEBAR_COOKIE}
				defaultOpen={defaultOpen}
			>
				<SkipLink />
				<AdminSidebar role={me.user.role} />
				<SidebarInset className="min-w-0">
					<TopBar />
					{/* The page top once for every admin page, as in the site layout. */}
					<main
						className="flex-1 pt-(--page-top) pb-[calc(5rem+env(safe-area-inset-bottom))] outline-none md:pb-0"
						id={MAIN_CONTENT_ID}
						tabIndex={-1}
					>
						{children}
					</main>
				</SidebarInset>
				<AdminBottomTabs role={me.user.role} />
			</SidebarProvider>
		</SkulletShell>
	);
}

import { hasRole } from "@hype/auth/role-rank";
import type {
	CandidateBoard,
	StaffPosition,
} from "@hype/contracts/staff-applications";
import {
	type Eligibility,
	isViewAs,
	type ViewAs,
} from "@hype/contracts/staff-eligibility";
import type { SubmissionRow } from "@hype/contracts/support";
import { buttonVariants } from "@hype/ui/components/button";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SECTION_TITLE } from "@/components/site/section-title";
import { load } from "@/components/support/server-api";
import { SubmissionTable } from "@/components/support/submission-table";
import { SupportTabs } from "@/components/support/support-tabs";
import { APPLY_PAGE } from "@/config/apply-pages";
import { type PageSearchParams, paramOf } from "@/lib/search-query";
import { getMe } from "@/lib/session";
import { roleOf } from "@/lib/staff-role";
import { HowItWorks, RoleCards, SupportRulesNote } from "./apply-intro";
import { CandidateCard } from "./candidate-card";
import { EligibilityChecklist } from "./eligibility-checklist";
import { PreviewBanner } from "./preview-banner";
import { RoleCompare } from "./role-compare";
import { StaffApplicationForm } from "./staff-application-form";
import { ROLES } from "./staff-roles";

interface Overview {
	canApply: boolean;
	items: SubmissionRow[];
	positions?: Record<
		StaffPosition,
		{
			canApply: boolean;
			eligibility?: { eligible: boolean; met: number; total: number };
			reason: string | null;
		}
	>;
	reason: string | null;
}

/**
 * One position's form: the preview banner for staff (#1360), the requirement
 * checklist (#500) and the questions. `viewAs` is set only in preview.
 */
async function ApplyForm({
	position,
	role,
	steamId,
	userId,
	viewAs,
}: {
	position: StaffPosition;
	role: (typeof ROLES)[number];
	steamId: string | null;
	userId: string;
	viewAs: { view: ViewAs | null } | null;
}) {
	const view = viewAs?.view ?? null;
	const checklist = await load<Eligibility>(
		`/api/support/applications/${position}/eligibility`,
		{ view }
	);
	const eligibility = checklist.ok ? checklist.data : null;
	return (
		<PageContainer className="max-w-3xl">
			<JsonLd
				data={breadcrumbList([
					{ name: "Support", path: "/support" },
					{ name: APPLY_PAGE.title, path: APPLY_PAGE.path },
				])}
			/>
			<SupportTabs />
			<BackLink className="mb-3" href="/apply">
				All positions
			</BackLink>
			<PageHeader
				description={role.focus}
				title={`${role.title} application`}
			/>
			{viewAs ? <PreviewBanner position={position} view={view} /> : null}
			<div className="space-y-8">
				{eligibility && eligibility.checks.length > 0 ? (
					<EligibilityChecklist eligibility={eligibility} title={role.title} />
				) : null}
				<StaffApplicationForm
					eligibility={eligibility}
					key={`${position}-${view ?? "me"}`}
					position={position}
					preview={viewAs}
					steamId={steamId}
					title={role.title}
					userId={userId}
				/>
			</div>
		</PageContainer>
	);
}

/**
 * /apply: the staff roles, how it works and who is running now. With a
 * `position` it is that role's form, for a player who can apply for it and
 * for staff in preview (`?preview=1&view=`, #1360); anybody else sees the
 * roles, where each card says why.
 */
export async function ApplyRoute({
	position,
	searchParams,
}: {
	position?: StaffPosition;
	searchParams?: Promise<PageSearchParams>;
}) {
	const [query, res, board, me] = await Promise.all([
		searchParams,
		load<Overview>("/api/support/applications"),
		load<CandidateBoard>("/api/support/candidates"),
		getMe(),
	]);
	const overview = res.ok ? res.data : null;
	const positions = overview?.positions ?? null;
	/** Staff may open any form in preview (#1360). */
	const staff = Boolean(me && hasRole(roleOf(me), "mod"));
	const previewing = staff && paramOf(query ?? {}, "preview") === "1";
	const view = paramOf(query ?? {}, "view");
	const viewAs: ViewAs | null = previewing && isViewAs(view) ? view : null;

	const role = ROLES.find((r) => r.position === position);
	if (position && role && (previewing || positions?.[position].canApply)) {
		return (
			<ApplyForm
				position={position}
				role={role}
				steamId={me?.user.steamId ?? null}
				userId={me?.user.id ?? ""}
				viewAs={previewing ? { view: viewAs } : null}
			/>
		);
	}

	const candidates = board.ok ? board.data.items : [];
	const top = Math.max(0, ...candidates.map((c) => c.supporters));
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Support", path: "/support" },
					{ name: APPLY_PAGE.title, path: APPLY_PAGE.path },
				])}
			/>
			<SupportTabs />
			<PageHeader
				description="Titan runs on players who look after other players. Pick the role that suits you, make your case, and let the community back you."
				title={APPLY_PAGE.title}
			/>
			<div className="space-y-12">
				<RoleCards positions={positions} staff={staff} />
				<RoleCompare />
				<section aria-labelledby="how-title" className="space-y-3">
					<h2 className={SECTION_TITLE} id="how-title">
						How it works
					</h2>
					<HowItWorks />
				</section>
				<section aria-labelledby="running-title" className="space-y-3">
					<div className="flex flex-wrap items-end justify-between gap-2">
						<h2 className={SECTION_TITLE} id="running-title">
							Running now
						</h2>
						{candidates.length > 3 ? (
							<Link
								className={buttonVariants({ size: "sm", variant: "ghost" })}
								href="/apply/candidates"
							>
								All {candidates.length} candidates <ArrowRightIcon />
							</Link>
						) : null}
					</div>
					{candidates.length > 0 ? (
						<div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
							{candidates.slice(0, 3).map((c) => (
								<CandidateCard
									candidate={c}
									key={c.id}
									meId={me?.user.id ?? null}
									top={top}
									viewer={board.ok ? board.data.viewer : null}
								/>
							))}
						</div>
					) : (
						<p className="rounded-2xl bg-card p-5 text-muted-foreground text-sm">
							Nobody is running right now. Apply, and you'll be the first name
							players see here.
						</p>
					)}
					<SupportRulesNote />
				</section>
				{overview ? (
					<section aria-labelledby="mine-title" className="space-y-3">
						<h2 className={SECTION_TITLE} id="mine-title">
							My applications
						</h2>
						<SubmissionTable
							empty="You haven't submitted any applications."
							items={overview.items}
						/>
						<p className="text-muted-foreground text-xs">
							By applying, you confirm your answers are true and accurate to the
							best of your knowledge. Every position is optional and we may turn
							down any application. Follow your application's outcome in its
							ticket.
						</p>
					</section>
				) : null}
			</div>
		</PageContainer>
	);
}

// Staff applications in the staff console (/admin/applications, #1363): the
// moderator, admin, Hero and card designer applications (`StaffApplication`,
// the "<Position> Application" tickets) with their own list, filters and
// editing, out of the Support tickets list. Each one shows the applicant's
// eligibility as the pass or fail checklist of the apply form (#500).
// Shared by the API (/api/admin/applications) and the console.
import { z } from "zod";

import { PITCH_MAX, STAFF_POSITIONS } from "./staff-applications";
import { eligibilitySchema } from "./staff-eligibility";

export const APPLICATION_STATUSES = [
	"new",
	"reviewing",
	"accepted",
	"rejected",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Accepted or rejected: staff decided it, and its retention period runs. */
export const isDecidedApplicationStatus = (
	status: ApplicationStatus | undefined
): boolean => status === "accepted" || status === "rejected";

export const APPLICATION_STATUS_TEXT: Record<ApplicationStatus, string> = {
	accepted: "Accepted",
	new: "New",
	rejected: "Rejected",
	reviewing: "Reviewing",
};

/** Position filter of the list (`all` = every position). */
export const APPLICATION_ROLE_FILTERS = ["all", ...STAFF_POSITIONS] as const;
export type ApplicationRoleFilter = (typeof APPLICATION_ROLE_FILTERS)[number];

/** Status filter of the list (`all` = every status). */
export const APPLICATION_STATUS_FILTERS = [
	"all",
	...APPLICATION_STATUSES,
] as const;
export type ApplicationStatusFilter =
	(typeof APPLICATION_STATUS_FILTERS)[number];

/** Date filter: sent in the last 7, 30, 90 or 365 days. */
export const APPLICATION_DATE_FILTERS = [
	"all",
	"7d",
	"30d",
	"90d",
	"365d",
] as const;
export type ApplicationDateFilter = (typeof APPLICATION_DATE_FILTERS)[number];

/** Days of each date filter. */
export const APPLICATION_DATE_DAYS: Record<
	Exclude<ApplicationDateFilter, "all">,
	number
> = { "7d": 7, "30d": 30, "90d": 90, "365d": 365 };

/** Eligibility filter: every check passes, or at least one fails. */
export const APPLICATION_ELIGIBILITY_FILTERS = [
	"all",
	"eligible",
	"not-eligible",
] as const;
export type ApplicationEligibilityFilter =
	(typeof APPLICATION_ELIGIBILITY_FILTERS)[number];

/**
 * The applicant's eligibility (#500): the checklist the apply form runs
 * (ELIGIBILITY_RULES of ./staff-eligibility), read for their account now.
 * Without `known`, which holds their email.
 */
export const applicantEligibilitySchema = eligibilitySchema.pick({
	checks: true,
	eligible: true,
});
export type ApplicantEligibility = z.infer<typeof applicantEligibilitySchema>;

const person = z.object({
	avatar: z.string().nullable(),
	id: z.string(),
	name: z.string(),
	/** Their current site role (user, mod, admin, root). */
	role: z.string(),
	steamId: z.string().nullable(),
});

const staffRef = z.object({ id: z.string(), name: z.string() }).nullable();

export const applicationRowSchema = z.object({
	applicant: person,
	createdAt: z.string(),
	eligibility: applicantEligibilitySchema,
	id: z.string(),
	position: z.enum(STAFF_POSITIONS),
	/**
	 * Staff's decision when set; otherwise read from the ticket (open = new,
	 * answered = reviewing) and, once closed, from the role the applicant got.
	 */
	status: z.enum(APPLICATION_STATUSES),
	/** The application's conversation; null only when the ticket is gone. */
	ticketNumber: z.number().int().nullable(),
});
export type ApplicationRow = z.infer<typeof applicationRowSchema>;

export const applicationListResponse = z.object({
	items: z.array(applicationRowSchema),
	/** Pass as `cursor` for the next page; null = the last page. */
	nextCursor: z.string().nullable(),
});
export type ApplicationListResponse = z.infer<typeof applicationListResponse>;

export const applicationAnswerSchema = z.object({
	label: z.string(),
	value: z.string(),
});
export type ApplicationAnswer = z.infer<typeof applicationAnswerSchema>;

export const applicationSectionSchema = z.object({
	answers: z.array(applicationAnswerSchema),
	title: z.string(),
});
export type ApplicationSection = z.infer<typeof applicationSectionSchema>;

export const applicationDetailSchema = applicationRowSchema.extend({
	acceptedAt: z.string().nullable(),
	acceptedBy: staffRef,
	/** Staff member who added it on the applicant's behalf; null = the applicant. */
	addedBy: staffRef,
	/** The answers to each question, by form section (from the ticket). */
	answers: z.array(applicationSectionSchema),
	/** On the public candidate board (/apply/candidates). */
	listed: z.boolean(),
	pitch: z.string(),
	/** Staff set the status (false: it is read from the ticket). */
	statusSet: z.boolean(),
	supporters: z.number().int(),
	/** Legacy ticket status of the conversation (0 closed); null without one. */
	ticketStatus: z.number().int().nullable(),
});
export type ApplicationDetail = z.infer<typeof applicationDetailSchema>;

export const APPLICATION_TEXT_MAX = 8000;

/** POST /api/admin/applications: add one on an applicant's behalf. */
export const applicationCreateSchema = z.object({
	/** What they applied with (an application sent on Discord, say). */
	message: z.string().trim().min(1).max(APPLICATION_TEXT_MAX),
	position: z.enum(STAFF_POSITIONS),
	status: z.enum(APPLICATION_STATUSES).optional(),
	/** The applicant: SteamID in any format. */
	steamId: z.string().trim().min(1).max(64),
});
export type ApplicationCreateInput = z.infer<typeof applicationCreateSchema>;

/** PATCH /api/admin/applications/:id. */
export const applicationUpdateSchema = z
	.object({
		/** Only positions with a candidacy can be listed. */
		listed: z.boolean(),
		pitch: z.string().trim().max(PITCH_MAX),
		position: z.enum(STAFF_POSITIONS),
		status: z.enum(APPLICATION_STATUSES),
	})
	.partial();
export type ApplicationUpdateInput = z.infer<typeof applicationUpdateSchema>;

/** GET /api/admin/applications/by-ticket/:number (old ticket links). */
export const applicationByTicketSchema = z.object({ id: z.string() });

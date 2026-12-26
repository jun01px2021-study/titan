"use client";

import type { StaffPosition } from "@hype/contracts/staff-applications";

import { useSessionDraft } from "@/hooks/use-session-draft";

/**
 * Answers of the apply form, kept in this tab for this account so leaving the page and coming
 * back (Back, Forward, a preview view switch, linking Discord) keeps them.
 * `initial` is what the server already knows.
 */
export const useApplicationDraft = (
	userId: string,
	position: StaffPosition,
	initial: Record<string, string>
) => useSessionDraft(`titan:apply-draft:${userId}:${position}`, initial);

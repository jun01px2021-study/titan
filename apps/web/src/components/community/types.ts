/**
 * Community goals (weekly + seasonal): the shapes the look kit draws. The
 * season goal's are the ones the API sends (`@hype/contracts/season-goal`).
 */
import type {
	CommunityContributor,
	CommunityMilestone,
} from "@hype/contracts/season-goal";

export type {
	CommunityContributor,
	CommunityMilestone,
	CommunityMilestoneKind,
	CommunityTrack,
	SeasonGoalData,
} from "@hype/contracts/season-goal";

export interface WeeklyGoalData {
	current: number;
	endsAt: string;
	goal: number;
	milestones: CommunityMilestone[];
	objective: string;
	/** How many players contributed. */
	players: number;
	title: string;
	top: CommunityContributor[];
	unit: string;
	/** Null when signed out. */
	you: { amount: number; qualifies: boolean; needed: number } | null;
}

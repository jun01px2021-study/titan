/**
 * Work waiting for staff, by queue (GET /api/admin/queues). Shown as counts in
 * the staff console's sidebar and on its home page.
 */
export interface StaffQueues {
	/** Weapon changes that passed the vote, waiting for a decision (#1706). */
	balanceSuggestions: number;
	/** Open ban appeals the player wrote on last. */
	banAppeals: number;
	/** Staff votes on bans still waiting for the viewer's vote. */
	banReviews: number;
	/** Community votes nobody has reviewed yet (#393). */
	communityVotes: number;
	/** Emotes made by players, waiting for approval (#529). */
	emotes: number;
	/** Community events waiting for review (a series counts once). */
	events: number;
	/**
	 * Screenshots sent in for the We Are Titan wall, waiting for a decision.
	 * Null while the server has no storage for them: the site then hides the
	 * staff page as well.
	 */
	gallerySubmissions: number | null;
	/** Map requests that are open or have an unanswered player reply. */
	mapRequests: number;
	/** Mission Maker missions waiting for a decision. */
	missionSubmissions: number;
	/** Player and content reports that are new or have an unanswered player reply. */
	reports: number;
	/** Orders of sponsored servers that are new or have an unanswered player reply. */
	serverOrders: number;
	/** Support tickets that are new or have a player reply staff has not answered. */
	tickets: number;
	/** Requests for a Titanium item that are new or have an unanswered player reply. */
	titaniumRequests: number;
	/** Appeals of trade bans that are still in force. */
	tradeBanAppeals: number;
	/** Staff votes on the Workshop still waiting for the viewer's vote (#1824). */
	workshopReviews: number;
	/** Posts from writers waiting for a decision (#232). */
	writerPosts: number;
}

export type StaffQueueKey = keyof StaffQueues;

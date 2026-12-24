/** Query key of GET /api/events/:id/feedback (#389). */
export const feedbackKey = (eventId: string) =>
	["events", "feedback", eventId] as const;

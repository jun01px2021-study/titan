/**
 * The calendar post a share card shows, read without a session. Null when
 * the address is malformed or the API does not show the post to a visitor
 * (missing or hidden).
 */
import type { CalendarDetail } from "@hype/contracts/events";

import { CALENDAR_ID_RE, calendarCard } from "./calendar-model";
import type { DetailCardModel } from "./detail-card";
import { cardRead } from "./read";
import { CARD_CACHE } from "./theme";

export async function loadCalendarPost(
	id: string | undefined
): Promise<DetailCardModel | null> {
	if (!(id && CALENDAR_ID_RE.test(id))) {
		return null;
	}
	const detail = await cardRead<CalendarDetail>(
		`/api/events/calendar/${id}`,
		CARD_CACHE.calendar
	);
	return detail ? calendarCard(detail) : null;
}

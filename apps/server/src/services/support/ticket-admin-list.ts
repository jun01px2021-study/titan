// Staff ticket list: the queues (legacy admin tickets.php, split into a
// Support and a Maps queue) with filters, sorts, grouping and facet counts.
// The rows are the shared list rows of ./ticket-list.
// GET /api/support/admin/tickets → AdminTicketList (@hype/contracts/support-queues).

import type { TicketPriority } from "@hype/contracts/support-bulk";
import {
	defaultTicketSort,
	type TicketGroupBy,
	type TicketGroupId,
	type TicketQueue,
	type TicketSort,
} from "@hype/contracts/support-queues";
import { SupportTicketModel } from "@hype/db";
import { pageResult, parsePage } from "@hype/db/lib/pagination";

import { categoryGroup, groupQueue, queueGroups } from "./categories";
import type { ObjectIdType } from "./mongo";
import { loadPeople, type PersonSummary, personOrUnknown } from "./people";
import {
	categoryStatusFacets,
	mapFacet,
	openPerQueue,
	STATUS_SECTIONS,
} from "./ticket-facets";
import {
	TICKET_LIST_FIELDS,
	type TicketListDoc,
	toListItem,
} from "./ticket-list";
import { parseTicketMap } from "./ticket-maps";
import {
	ACTIVITY_STAGE,
	allOf,
	categoryFilter,
	groupFilter,
	mapFilter,
	orderStages,
	ownerFilter,
	queueFilter,
	type StatusParam,
	searchFilter,
	statusFilter,
} from "./ticket-query";

export interface TicketQueueInput {
	category?: string;
	group?: TicketGroupId;
	groupBy?: TicketGroupBy;
	limit?: number;
	map?: string;
	page?: number;
	q?: string;
	queue?: TicketQueue;
	sort?: TicketSort;
	/** `open` = not closed (the filter before queues existed). */
	status?: StatusParam;
	/** Tickets of one player (user id). */
	user?: string;
}

/** Defaults applied; map filters and grouping only exist in the Maps queue. */
export function resolveTicketQuery(input: TicketQueueInput) {
	const queue = input.queue ?? "support";
	const status = input.status ?? "needs-reply";
	const maps = queue === "maps";
	const groupBy = input.groupBy === "map" && !maps ? "none" : input.groupBy;
	return {
		category: input.category?.trim() || null,
		group: input.group ?? null,
		groupBy: groupBy ?? "none",
		map: maps ? input.map?.trim().toLowerCase() || null : null,
		q: input.q?.trim() || null,
		queue,
		sort: input.sort ?? defaultTicketSort(status === "open" ? "all" : status),
		status,
		user: input.user ?? null,
	};
}

interface QueueDoc extends TicketListDoc {
	activityAt: Date;
	assigneeId?: ObjectIdType | null;
	priority?: TicketPriority | null;
	section?: string;
	tags?: string[] | null;
}

/** The staff-only fields of a row (#785): assignee, priority, tags. */
function staffFields(d: QueueDoc, people: Map<string, PersonSummary>) {
	const assignee = d.assigneeId ? people.get(String(d.assigneeId)) : undefined;
	return {
		assignee: assignee
			? { avatar: assignee.avatar, id: assignee.id, name: assignee.name }
			: null,
		priority: d.priority ?? "normal",
		tags: d.tags ?? [],
	};
}

export async function listQueueTickets(input: TicketQueueInput) {
	const query = resolveTicketQuery(input);
	const { page, limit, skip } = parsePage(input, { defaultLimit: 25 });
	const queue = queueFilter(query.queue);
	const search = searchFilter(query.q);
	const status = statusFilter(query.status);
	const group = query.group ? groupFilter(query.group) : {};
	const category = categoryFilter(query.category);
	const map = mapFilter(query.map);
	const owner = ownerFilter(query.user);

	const [facets, maps, queues] = await Promise.all([
		categoryStatusFacets(query.queue, allOf(queue, search, map, owner), query),
		query.queue === "maps"
			? mapFacet(allOf(queue, search, status, group, category, owner))
			: Promise.resolve(null),
		openPerQueue(),
	]);

	const sectionOrder: Record<TicketGroupBy, readonly string[]> = {
		group: queueGroups(query.queue),
		map: (maps ?? []).map((m) => m.key),
		none: [],
		status: STATUS_SECTIONS,
	};
	const docs = await SupportTicketModel.aggregate<QueueDoc>([
		{ $match: allOf(queue, search, status, group, category, map, owner) },
		...orderStages(query.sort, query.groupBy, sectionOrder[query.groupBy]),
		{ $skip: skip },
		{ $limit: limit },
		ACTIVITY_STAGE,
		{
			$project: {
				...TICKET_LIST_FIELDS,
				activityAt: 1,
				assigneeId: 1,
				priority: 1,
				section: 1,
				tags: 1,
			},
		},
	]);
	const people = await loadPeople(
		docs.flatMap((d) =>
			d.assigneeId ? [d.userId, d.assigneeId] : [d.userId]
		) as ObjectIdType[]
	);
	const items = docs.map((d) => {
		const ticketGroup = categoryGroup(d.category);
		return {
			...toListItem(d),
			...staffFields(d, people),
			activityAt: d.activityAt,
			group: ticketGroup,
			map: parseTicketMap(d.subject),
			owner: personOrUnknown(people, d.userId),
			queue: groupQueue(ticketGroup),
			section: d.section ?? null,
		};
	});
	return {
		...pageResult(items, facets.total, { limit, page }),
		facets: {
			categories: facets.categories,
			groups: facets.groups,
			maps,
			statuses: facets.statuses,
		},
		openCount: queues.reduce((n, q) => n + q.count, 0),
		query,
		queues,
	};
}

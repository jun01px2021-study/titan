// One-time step for the events that came from the old site (#1995):
// - a repeated date that ends before it starts (every Halloween) gets the
//   length of the first event of its series, so the calendar shows it again,
// - titles and texts lose the old site's slash escapes ("Founder\'s").
// Events made on this site keep their text: neither they nor the first event of
// their series have a `legacyId`. The old values go to `data_migration_backups` first; a marker in `data_migrations`
// makes a finished step a single read. Run by the `fix-legacy-events` job.
import { EventModel, mongoose } from "@hype/db";
import { unescapeLegacy } from "@hype/db/lib/legacy-text";

export const LEGACY_EVENTS_MIGRATION_ID = "legacy-events-1995";

/** A slash escape or an old line break, as `unescapeLegacy` reads them. */
const ESCAPED_RE = /\\|\r\n/u;
const TEXT_FIELDS = ["title", "description", "remarks"] as const;

const FIELDS = "description endAt legacyId parentId remarks startAt title";

type ObjectId = mongoose.Types.ObjectId;

interface Marker {
	_id: string;
	at: Date;
	changed: number;
}

interface Backup {
	_id: string;
	before: Values;
	coll: "events";
	docId: ObjectId;
	migration: string;
}

interface Row {
	_id: ObjectId;
	description?: string;
	endAt?: Date | null;
	legacyId?: number | string | null;
	parentId?: ObjectId | null;
	remarks?: string;
	startAt: Date;
	title: string;
}

type Values = Partial<Pick<Row, "description" | "endAt" | "remarks" | "title">>;

interface Change {
	before: Values;
	id: ObjectId;
	set: Values;
}

const markers = () => mongoose.connection.collection<Marker>("data_migrations");
const backups = () =>
	mongoose.connection.collection<Backup>("data_migration_backups");

const isLegacy = (row?: Row): boolean => (row?.legacyId ?? null) !== null;

const endsTooEarly = (row: Row): boolean =>
	!!row.endAt && row.endAt.getTime() < row.startAt.getTime();

/** What has to change on one event (`first`: the first one of its series). */
function changeOf(row: Row, first?: Row): Change | null {
	const before: Values = {};
	const set: Values = {};
	if (endsTooEarly(row) && first?.endAt && !endsTooEarly(first)) {
		const length = first.endAt.getTime() - first.startAt.getTime();
		before.endAt = row.endAt;
		set.endAt = new Date(row.startAt.getTime() + length);
	}
	if (isLegacy(row) || isLegacy(first)) {
		for (const field of TEXT_FIELDS) {
			const raw = row[field] ?? "";
			const clean = unescapeLegacy(raw) as string;
			if (clean !== raw) {
				before[field] = raw;
				set[field] = clean;
			}
		}
	}
	return Object.keys(set).length > 0 ? { before, id: row._id, set } : null;
}

/** How many events were corrected; null when the step ran before. */
export async function fixLegacyEventsOnce(
	now: Date
): Promise<{ changed: number } | null> {
	if (await markers().findOne({ _id: LEGACY_EVENTS_MIGRATION_ID })) {
		return null;
	}
	const rows = await EventModel.find({
		$or: [
			...TEXT_FIELDS.map((field) => ({ [field]: ESCAPED_RE })),
			{ $expr: { $lt: ["$endAt", "$startAt"] }, endAt: { $type: "date" } },
		],
	})
		.select(FIELDS)
		.lean<Row[]>();
	const firsts = await EventModel.find({
		_id: { $in: rows.flatMap(({ parentId }) => parentId ?? []) },
	})
		.select(FIELDS)
		.lean<Row[]>();
	const byId = new Map(firsts.map((first) => [String(first._id), first]));
	const changes = rows.flatMap(
		(row) => changeOf(row, byId.get(String(row.parentId))) ?? []
	);
	if (changes.length > 0) {
		await backups().bulkWrite(
			changes.map(({ before, id }) => ({
				updateOne: {
					filter: { _id: `${LEGACY_EVENTS_MIGRATION_ID}:${id}` },
					update: {
						$setOnInsert: {
							before,
							coll: "events" as const,
							docId: id,
							migration: LEGACY_EVENTS_MIGRATION_ID,
						},
					},
					upsert: true,
				},
			}))
		);
		await EventModel.bulkWrite(
			changes.map(({ id, set }) => ({
				updateOne: {
					filter: { _id: id },
					timestamps: false,
					update: { $set: set },
				},
			}))
		);
	}
	await markers().updateOne(
		{ _id: LEGACY_EVENTS_MIGRATION_ID },
		{ $setOnInsert: { at: now, changed: changes.length } },
		{ upsert: true }
	);
	return { changed: changes.length };
}

/**
 * Test database helpers shared by every package's DB-backed suites.
 *
 * - Names: `hype_test_<scope>_p<pid>` — unique per process, so two checkouts
 *   on one mongod, `bun test --parallel` workers (one process each) and
 *   concurrent turbo tasks never drop each other's data. Under
 *   `bun test --isolate` every file of one run shares the pid, so a suite's
 *   database (and its indexes) is reused file after file.
 * - `resetTestDatabase()` gives a file a clean, fully indexed database:
 *   delete every document (keeps collections + indexes) and ensure
 *   the indexes of every registered model whose collection is not exactly as
 *   the last reset left it — awaited, so no write races a background index
 *   build. The owner marker keeps what the last reset left.
 * - `sweepTestDatabases()` drops `_p<pid>` databases whose process has exited
 *   on this host (the last file of a run cannot know it is the last one).
 */
import { createHash } from "node:crypto";
import { hostname } from "node:os";
import mongoose from "mongoose";

const TEST_DB_PREFIX = /^hype_test/;
const SCOPE_RE = /^[a-z0-9_]+$/;
/** `hype_test_<scope>_p<pid>` — the only shape `sweepTestDatabases` touches. */
const OWNED_DB_RE = /^hype_test_[a-z0-9_]+_p(\d+)$/;
/** Records which host/process owns a database; kept by `clearTestDatabase`. */
export const TEST_DB_OWNER_COLLECTION = "__hype_test_owner";
const DEFAULT_TEST_MONGO = "mongodb://127.0.0.1:27017/?replicaSet=rs0";

/** `hype_test_<scope>_p<pid>`. */
export function testDatabaseName(scope: string, pid = process.pid): string {
	if (!SCOPE_RE.test(scope)) {
		throw new Error(`test database scope must match ${SCOPE_RE}: ${scope}`);
	}
	return `hype_test_${scope}_p${pid}`;
}

/**
 * Connection string of this process's `hype_test_<scope>_p<pid>` database on
 * the local replica set (or on `TEST_MONGO_URL`'s host). `override` (a
 * suite's `<SUITE>_TEST_DATABASE_URL`) wins and must name a `hype_test*`
 * database.
 */
export function testDatabaseUrl(scope: string, override?: string): string {
	if (override) {
		assertTestDatabaseName(new URL(override).pathname.slice(1));
		return override;
	}
	const url = new URL(process.env.TEST_MONGO_URL || DEFAULT_TEST_MONGO);
	url.pathname = `/${testDatabaseName(scope)}`;
	return url.toString();
}

let objectIdSeq = 0;

/**
 * Hex of a new ObjectId whose time is `at`, distinct on every call: the
 * legacy import wrote many rows within one second, each with its own id,
 * while `ObjectId.createFromTime` gives the same id for the same second (a
 * second row would collide on `_id`). Hex, so a suite wraps it in the
 * ObjectId class of the driver it writes with.
 */
export function objectIdHexAt(at: Date): string {
	objectIdSeq += 1;
	const seconds = Math.floor(at.getTime() / 1000)
		.toString(16)
		.padStart(8, "0");
	return seconds + objectIdSeq.toString(16).padStart(16, "0");
}

export function assertTestDatabaseName(name: string | undefined): void {
	if (!(name && TEST_DB_PREFIX.test(name))) {
		throw new Error(
			`Refusing to reset database "${name}" in tests: test databases must be named hype_test_*`
		);
	}
}

function connectionDb(connection: mongoose.Connection) {
	const { db } = connection;
	if (!db) {
		throw new Error("resetTestDatabase: the connection is not open");
	}
	assertTestDatabaseName(db.databaseName);
	return db;
}

/**
 * Delete every document but keep collections and indexes. One command for all
 * collections (MongoDB 8 `bulkWrite`), not one per collection: about 640 of
 * them, before every test file (#991).
 */
export async function clearTestDatabase(
	connection: mongoose.Connection = mongoose.connection
): Promise<void> {
	const db = connectionDb(connection);
	const collections = await db
		.listCollections({ type: "collection" }, { nameOnly: true })
		.toArray();
	const deletes = collections
		// system.profile (suites that profile their queries) is not writable.
		.filter(
			(c) =>
				!c.name.startsWith("system.") && c.name !== TEST_DB_OWNER_COLLECTION
		)
		.map((c) => ({
			filter: {},
			name: "deleteMany" as const,
			namespace: `${db.databaseName}.${c.name}`,
		}));
	// The driver refuses an empty list (a new database has no collections).
	if (deletes.length > 0) {
		await connection.getClient().bulkWrite(deletes, { ordered: false });
	}
}

/** Anything with mongoose's `Model.createIndexes()`. */
export interface IndexedModel {
	collection?: { name: string };
	createIndexes: () => Promise<unknown>;
	modelName?: string;
	schema?: { indexes: () => unknown };
}

interface OwnerMarker {
	_id: string;
	host?: string;
	/** Model name → its declared indexes and those of its collection. */
	indexed?: Record<string, string>;
	pid?: number;
}

/**
 * Model name → a hash of the indexes it declares and of the indexes its
 * collection has now (one catalog read instead of one call per index), or
 * null when the server cannot list its catalog. A dropped, added or replaced
 * index, a dropped collection or another declaration changes the hash.
 */
async function indexState(
	connection: mongoose.Connection,
	models: readonly IndexedModel[]
): Promise<Record<string, string> | null> {
	const has = new Map<string, unknown>();
	try {
		const catalog = connection
			.getClient()
			.db("admin")
			.aggregate<{ indexes?: unknown; name: string }>([
				{ $listCatalog: {} },
				{ $match: { db: connectionDb(connection).databaseName } },
				{ $project: { indexes: "$md.indexes.spec", name: 1 } },
			]);
		for await (const { indexes, name } of catalog) {
			has.set(name, indexes);
		}
	} catch {
		return null;
	}
	const state: Record<string, string> = {};
	for (const { collection, modelName, schema } of models) {
		if (collection && modelName && schema) {
			state[modelName] = createHash("sha256")
				.update(
					JSON.stringify([
						collection.name,
						schema.indexes(),
						has.get(collection.name) ?? null,
					])
				)
				.digest("base64url");
		}
	}
	return state;
}

/**
 * Throws only after every build has ended: `resetTestDatabase` drops the
 * database next, and a build still running then fails with
 * DatabaseDropPending or brings its collection back.
 */
async function ensureIndexes(models: readonly IndexedModel[]) {
	const builds = await Promise.allSettled(models.map((m) => m.createIndexes()));
	const failed = builds.find((b) => b.status === "rejected");
	if (failed) {
		throw failed.reason;
	}
}

/**
 * A clean database with every index of `models` (default: every registered
 * model) built and awaited. Models whose declared indexes and collection are
 * as the last reset left them are skipped: ~640 `createIndexes` calls per test
 * file otherwise. An index whose definition changed since the database was last
 * used makes `createIndexes` fail: the database is then dropped and rebuilt.
 */
export async function resetTestDatabase(
	connection: mongoose.Connection = mongoose.connection,
	models: readonly IndexedModel[] = Object.values(connection.models)
): Promise<void> {
	const db = connectionDb(connection);
	const owner = db.collection<OwnerMarker>(TEST_DB_OWNER_COLLECTION);
	const [marker, now] = await Promise.all([
		owner.findOne({ _id: "owner" }),
		indexState(connection, models),
		clearTestDatabase(connection),
	]);
	let indexed = marker?.indexed ?? {};
	const stale = models.filter(({ modelName }) => {
		const state = modelName && now?.[modelName];
		return !(state && state === indexed[modelName]);
	});
	if (stale.length > 0) {
		try {
			await ensureIndexes(stale);
		} catch {
			await db.dropDatabase();
			indexed = {};
			await ensureIndexes(models);
		}
		indexed = { ...indexed, ...(await indexState(connection, models)) };
	}
	await owner.updateOne(
		{ _id: "owner" },
		{ $set: { at: new Date(), host: hostname(), indexed, pid: process.pid } },
		{ upsert: true }
	);
}

function processAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		// EPERM: alive but owned by someone else.
		return (error as NodeJS.ErrnoException).code === "EPERM";
	}
}

/**
 * Drop `hype_test_<scope>_p<pid>` databases left by processes of THIS host
 * that have exited (owner marker written by `resetTestDatabase`). Databases
 * of live processes, of other hosts, without an owner marker or with any
 * other name are never touched. Returns the dropped names.
 */
export async function sweepTestDatabases(
	client: mongoose.mongo.MongoClient = mongoose.connection.getClient(),
	/**
	 * With `pid`, only that (exited) process's databases, for a test runner
	 * cleaning up after its own child. With `host`, the owner host to match
	 * (default this host): tests pass their own, so a parallel sweep of this
	 * host never takes their fixtures.
	 */
	options: { pid?: number; host?: string } = {}
): Promise<string[]> {
	const { databases } = await client
		.db("admin")
		.admin()
		.listDatabases({ nameOnly: true });
	const host = options.host ?? hostname();
	const dropped: string[] = [];
	for (const { name } of databases) {
		const pid = Number(OWNED_DB_RE.exec(name)?.[1] ?? Number.NaN);
		if (
			!Number.isSafeInteger(pid) ||
			(options.pid !== undefined && pid !== options.pid) ||
			pid === process.pid ||
			processAlive(pid)
		) {
			continue;
		}
		const db = client.db(name);
		// biome-ignore lint/performance/noAwaitInLoops: a handful of databases, sequential on purpose
		const owner = await db
			.collection<{ _id: string; host?: string; pid?: number }>(
				TEST_DB_OWNER_COLLECTION
			)
			.findOne({ _id: "owner" });
		if (owner?.host === host && owner.pid === pid) {
			await db.dropDatabase();
			dropped.push(name);
		}
	}
	return dropped;
}

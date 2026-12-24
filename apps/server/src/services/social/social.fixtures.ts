// Shared by the social suites (social.test.ts, social-profiles.test.ts): users,
// their gems and a clean database. Test-only; never imported by the app.
import { afterAll, beforeAll, beforeEach } from "bun:test";
import {
	ActivityModel,
	BlogPostModel,
	BlogViewModel,
	LedgerEntryModel,
	mongoose,
	NotificationModel,
	PostLikeModel,
	PostModel,
	PostSubscriptionModel,
	ProfileModel,
	ReplyModel,
	ServerConnectModel,
	ServerDisconnectModel,
	ServerPlaytimeModel,
	UserModel,
} from "@hype/db";

import {
	resetTestDatabase,
	SERVER_TEST_DB_URL,
	SERVER_TEST_SCOPE,
	testDatabaseName,
} from "../../testing/db";

const TEST_DB = SERVER_TEST_DB_URL;

let seq = 0;
export async function makeUser(
	name: string,
	extra: Record<string, unknown> = {}
) {
	seq += 1;
	const steamId = `7656119${String(9_000_000_000 + seq).padStart(10, "0")}`;
	const user = await UserModel.create({
		email: `${steamId}@steam.invalid`,
		name,
		steamId,
	});
	await ProfileModel.collection.insertOne({
		activityStreak: 0,
		gems: 0,
		name,
		steamId,
		userId: user._id,
		...extra,
	});
	return { id: String(user._id), name, role: "user", steamId };
}

/** Models this suite writes to (cleared instead of dropping the database, which races autoIndex builds). */
const touched = () => [
	UserModel,
	ProfileModel,
	PostModel,
	PostLikeModel,
	PostSubscriptionModel,
	ReplyModel,
	NotificationModel,
	LedgerEntryModel,
	ActivityModel,
	BlogPostModel,
	BlogViewModel,
	ServerConnectModel,
	ServerDisconnectModel,
	ServerPlaytimeModel,
];

/** A clean database before, and a closed connection after, each test file. */
export function registerSocialSuite(): void {
	beforeAll(async () => {
		if (mongoose.connection.readyState !== 1) {
			await mongoose.connect(TEST_DB);
		}
		// Safety: never touch anything but the throwaway test database.
		if (mongoose.connection.name !== testDatabaseName(SERVER_TEST_SCOPE)) {
			throw new Error(`Refusing to run against ${mongoose.connection.name}`);
		}
		// Fresh database: an older schema's indexes make `createIndexes` fail.
		await resetTestDatabase();
		await Promise.all(touched().map((m) => m.createIndexes()));
	}, 60_000);

	afterAll(async () => {
		if (mongoose.connection.name === testDatabaseName(SERVER_TEST_SCOPE)) {
			await Promise.all(touched().map((m) => m.collection.deleteMany({})));
		}
		await mongoose.disconnect();
	});

	beforeEach(async () => {
		await Promise.all([
			PostModel.deleteMany({}),
			PostLikeModel.deleteMany({}),
			NotificationModel.deleteMany({}),
			ReplyModel.deleteMany({}),
			ActivityModel.deleteMany({}),
		]);
	});
}

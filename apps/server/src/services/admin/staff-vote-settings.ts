// The rules of a kind of staff vote (./staff-vote.ts), one row each: root
// edits them with a reason, the defaults apply until then. A change applies to
// votes opened after it, never to running ones.
import type { mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "./logs";

type Session = mongoose.ClientSession;

type SettingsRow = Record<string, unknown> & { updatedAt?: Date | null };
export type SettingsModel = mongoose.Model<SettingsRow>;

export function voteSettings<T extends { minimum: number; percent: number }>({
	defaults,
	key,
	label,
	model,
}: {
	defaults: T;
	/** The one row's key. */
	key: string;
	/** In the staff log, e.g. "ban review". */
	label: string;
	model: SettingsModel;
}) {
	const names = Object.keys(defaults) as (keyof T & string)[];
	const pick = (row: Partial<Record<keyof T, unknown>> | null): T =>
		Object.fromEntries(
			names.map((name) => [name, row?.[name] ?? defaults[name]])
		) as T;
	const readRow = async (session?: Session): Promise<SettingsRow | null> =>
		await model
			.findOne({ key })
			.session(session ?? null)
			.lean<SettingsRow>();

	/** Current settings (the defaults when root never saved them). */
	const get = async (session?: Session): Promise<T> =>
		pick((await readRow(session)) as Partial<Record<keyof T, unknown>> | null);

	const view = async (): Promise<T & { updatedAt: string | null }> => {
		const row = await readRow();
		return {
			...pick(row as Partial<Record<keyof T, unknown>> | null),
			updatedAt: row?.updatedAt?.toISOString() ?? null,
		};
	};

	const save = async (actor: StaffActor, input: T & { reason: string }) => {
		const next = pick(input);
		await withTransaction(async (session) => {
			const before = await get(session);
			await model.updateOne(
				{ key },
				{ $set: { ...next, updatedBy: actor.id } },
				{ session, upsert: true }
			);
			const change = names
				.filter((name) => before[name] !== next[name])
				.map((name) => `${name} ${before[name]} -> ${next[name]}`)
				.join(", ");
			await logStaffAction(
				actor,
				`changed ${label} settings (${change || "no change"}): ${input.reason.trim()}`,
				{ session }
			);
		});
		return await view();
	};

	return { get, save, view };
}

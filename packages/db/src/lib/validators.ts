// Server-side collection validators (MongoDB `$jsonSchema` via `collMod`):
// the last line of defence for invariants that Mongoose `min` cannot hold
// (it does not check `$inc` / `updateOne`). A write that would break one
// fails with "Document failed validation" instead of saving, whichever code
// path sent it. `validationLevel: "moderate"` leaves documents that are
// already invalid writable (legacy data) but stops valid ones from turning
// invalid.
import mongoose from "mongoose";

import { LEDGER_CURRENCY_FIELDS } from "../models/core";

export interface CollectionValidator {
	collection: string;
	jsonSchema: Record<string, unknown>;
}

const nonNegative = { bsonType: "number", minimum: 0 } as const;

export const COLLECTION_VALIDATORS: readonly CollectionValidator[] = [
	{
		// Wallet balances (credits in cents, gems, luckycoins, tokens, coloured
		// gems) never go below zero; wallet.ts guards with `$gte`, this guards everything else.
		collection: "profiles",
		jsonSchema: {
			bsonType: "object",
			properties: Object.fromEntries(
				LEDGER_CURRENCY_FIELDS.map((field) => [field, nonNegative])
			),
		},
	},
];

export interface ValidatorIssue {
	collection: string;
	error: string;
}

/**
 * Apply every validator (idempotent: `collMod` with the same rule is a
 * no-op). Creates a missing collection first. Returns failures instead of
 * throwing so the caller can report them all.
 */
export async function applyCollectionValidators(
	validators: readonly CollectionValidator[] = COLLECTION_VALIDATORS
): Promise<ValidatorIssue[]> {
	const { db } = mongoose.connection;
	if (!db) {
		return [{ collection: "*", error: "not connected" }];
	}
	const failures: ValidatorIssue[] = [];
	for (const { collection, jsonSchema } of validators) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one collection at a time
			const exists = await db
				.listCollections({ name: collection }, { nameOnly: true })
				.hasNext();
			if (!exists) {
				await db.createCollection(collection).catch(() => undefined);
			}
			await db.command({
				collMod: collection,
				validationAction: "error",
				validationLevel: "moderate",
				validator: { $jsonSchema: jsonSchema },
			});
		} catch (error) {
			failures.push({
				collection,
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}
	return failures;
}

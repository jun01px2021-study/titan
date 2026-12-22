// Request bodies and response schemas of /api/core/two-step (./two-step.ts).
// The types clients use are in @hype/contracts/two-step.
import { STAFF_GATE_STATES } from "@hype/contracts/two-step";
import { z } from "zod";

export const twoStepStatusSchema = z.object({
	app: z.object({ enabledAt: z.string() }).nullable(),
	confirmedUntil: z
		.string()
		.nullable()
		.describe("Critical actions stay quiet until then on this session"),
	enforceAt: z
		.string()
		.nullable()
		.describe("When staff need a second step; null while not switched on"),
	freshSignIn: z
		.boolean()
		.describe("Signed in with Steam in the last 10 minutes"),
	needsOwner: z
		.boolean()
		.describe("The time to add a first method is over; an owner allows it"),
	passkeys: z.array(
		z.object({
			createdAt: z.string(),
			id: z.string(),
			lastUsedAt: z.string().nullable(),
			name: z.string(),
		})
	),
	recovery: z
		.object({
			left: z.number().int(),
			madeAt: z.string(),
			total: z.number().int(),
		})
		.nullable(),
	role: z.string(),
	state: z.enum(STAFF_GATE_STATES),
});

export const changedSchema = z.object({
	recoveryCodes: z
		.array(z.string())
		.nullable()
		.describe("New one-time codes, shown once; null when none were made"),
	status: twoStepStatusSchema,
});

export const appSetupSchema = z.object({
	key: z.string(),
	qr: z.object({ rows: z.array(z.string()), size: z.number().int() }),
	uri: z.string(),
});

export const confirmResultSchema = z.object({
	confirmedUntil: z.string(),
	recoveryLeft: z.number().int().nullable(),
});

export const optionsSchema = z
	.record(z.string(), z.unknown())
	.describe("WebAuthn options in JSON form, for navigator.credentials");

export const typedCode = z.string().trim().min(1).max(32);
/** The browser's answer; every field is checked by the WebAuthn library. */
export const passkeyAnswer = z.looseObject({
	id: z.string().min(1).max(1500),
	response: z.record(z.string(), z.unknown()),
	type: z.literal("public-key"),
});
const action = z.string().max(300).nullish();

export const confirmBody = z.discriminatedUnion("kind", [
	z.object({ action, code: typedCode, kind: z.literal("app") }),
	z.object({ action, code: typedCode, kind: z.literal("recovery") }),
	z.object({ action, kind: z.literal("passkey"), response: passkeyAnswer }),
]);

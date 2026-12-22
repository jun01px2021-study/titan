// Two-step sign-in for the team (#484): an authenticator app or a passkey on
// top of Steam, one-time recovery codes, and "confirm it's you" before
// critical staff actions. Shared by the API, the web and the launcher.
// Dependency-free, so it can sit in every client bundle.

/** 403: this staff account has no second step yet and must set one up. */
export const TWO_STEP_SETUP_CODE = "TWO_STEP_SETUP";
/** 403: confirm with the second step, then send the same request again. */
export const TWO_STEP_CONFIRM_CODE = "TWO_STEP_REQUIRED";
/** 403: the time to add a first method is over, an owner has to allow it. */
export const TWO_STEP_OWNER_CODE = "TWO_STEP_OWNER_NEEDED";

/** Existing staff get this long from the notice to the day it is required. */
export const TWO_STEP_NOTICE_DAYS = 3;
/** A new staff role or a reset gives this long to add the first method. */
export const TWO_STEP_SETUP_DAYS = 3;
/** Who removed their own last method can add one again for this long. */
export const TWO_STEP_REPLACE_MINUTES = 60;
/** After one check, critical actions on that session stay quiet this long. */
export const TWO_STEP_QUIET_MINUTES = 30;
/** A check opens the admin pages on that session for this long. */
export const TWO_STEP_SESSION_DAYS = 14;

/** Authenticator app codes: RFC 6238 defaults, which every app supports. */
export const TOTP_DIGITS = 6;
export const TOTP_PERIOD_SECONDS = 30;

/** Recovery codes: ten of XXXXX-XXXXX, without letters that look alike. */
export const RECOVERY_CODE_COUNT = 10;
export const RECOVERY_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const RECOVERY_CODE_HALF = 5;

/** Passkeys one account may have. */
export const PASSKEYS_MAX = 10;
export const PASSKEY_NAME_MAX = 40;

/**
 * Where a staff session stands:
 * - `ok`: confirmed on this session (or the rule is not switched on);
 * - `notice`: nothing set up yet, still inside the notice time;
 * - `confirm`: set up, not confirmed on this session yet;
 * - `setup`: nothing set up and the notice time is over (or never applied).
 * Admin pages and admin routes are closed in `confirm` and `setup`.
 */
export const STAFF_GATE_STATES = ["ok", "notice", "confirm", "setup"] as const;
export type StaffGateState = (typeof STAFF_GATE_STATES)[number];

/** `Me.twoStep`: only on staff accounts. */
export interface MeTwoStep {
	/** Day it becomes required; null while it is not switched on. */
	enforceAt: string | null;
	/** The real role: `Me.user.role` is "user" while admin is closed. */
	role: string;
	state: StaffGateState;
}

/** What asked for the check. */
export const CONFIRM_REASONS = ["session", "critical", "always"] as const;
export type ConfirmReason = (typeof CONFIRM_REASONS)[number];

export const CONFIRM_METHODS = ["app", "passkey", "recovery"] as const;
export type ConfirmMethod = (typeof CONFIRM_METHODS)[number];

/** `error.details` of a `TWO_STEP_REQUIRED` answer. */
export interface ConfirmDetails {
	/**
	 * Send it back with the confirmation: an action that always asks is only
	 * opened by a check made for that action.
	 */
	action: string | null;
	/** What the account can confirm with. */
	methods: ConfirmMethod[];
	reason: ConfirmReason;
}

export interface TwoStepPasskey {
	createdAt: string;
	id: string;
	lastUsedAt: string | null;
	name: string;
}

/** `GET /api/core/two-step`. */
export interface TwoStepStatus {
	/** Authenticator app, null when none is set up. */
	app: { enabledAt: string } | null;
	/** Critical actions stay quiet until then on this session. */
	confirmedUntil: string | null;
	enforceAt: string | null;
	/** A first method needs a Steam sign-in from the last 10 minutes. */
	freshSignIn: boolean;
	/** The time to add a first method is over: an owner has to allow it. */
	needsOwner: boolean;
	passkeys: TwoStepPasskey[];
	/** One-time recovery codes; null before the first method. */
	recovery: { left: number; madeAt: string; total: number } | null;
	role: string;
	state: StaffGateState;
}

/** `POST /api/core/two-step/app/start`. */
export interface AppSetup {
	/** The key for apps that cannot scan, in groups of four. */
	key: string;
	qr: { rows: string[]; size: number };
	uri: string;
}

/** Answer of every change: codes are only in it when new ones were made. */
export interface TwoStepChanged {
	recoveryCodes: string[] | null;
	status: TwoStepStatus;
}

/** `POST /api/core/two-step/confirm`. */
export type ConfirmInput =
	| { action?: string | null; code: string; kind: "app" | "recovery" }
	| { action?: string | null; kind: "passkey"; response: unknown };

export interface ConfirmResult {
	confirmedUntil: string;
	/** Recovery codes left after this one; null when none was used. */
	recoveryLeft: number | null;
}

/** Codes a refused check or setup answers with. */
export const WRONG_CODE = "WRONG_CODE";
export const TWO_STEP_LOCKED = "TWO_STEP_LOCKED";

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

/**
 * The confirmation an API error asks for, or null for every other error.
 * Reads any error with `code` and `details` (`ApiError` of http-client.ts).
 */
export function confirmDetailsOf(error: unknown): ConfirmDetails | null {
	if (!(isRecord(error) && error.code === TWO_STEP_CONFIRM_CODE)) {
		return null;
	}
	const details = isRecord(error.details) ? error.details : {};
	const methods = Array.isArray(details.methods) ? details.methods : [];
	return {
		action: typeof details.action === "string" ? details.action : null,
		methods: CONFIRM_METHODS.filter((m) => methods.includes(m)),
		reason: CONFIRM_REASONS.find((r) => r === details.reason) ?? "critical",
	};
}

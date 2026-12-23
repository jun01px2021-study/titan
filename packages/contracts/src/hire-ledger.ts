// The wallet history sentences of player hire on the Idle server (#1758),
// spread into LEDGER_REASONS (./ledger.ts). No imports: client components read
// them from there.
export const HIRE_LEDGER_REASONS = {
	"hire.hold": { group: "other", text: "Hired a target" },
	"hire.payout": { group: "rewards", text: "Paid for standing as a target" },
	"hire.refund": { group: "other", text: "Unused hire time refunded" },
} as const;

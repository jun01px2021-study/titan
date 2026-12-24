// Ledger reasons of the reward tickets (#1827). ./ledger adds them to its list.
export const TICKET_LEDGER_REASONS = {
	"redeem.plus": { group: "shop", text: "Redeemed for Titan+" },
	"report.approved": { group: "rewards", text: "Report approved" },
	"report.reversed": { group: "rewards", text: "Report approval reversed" },
	// Staff grants from before #1827; a new one is an `admin` row.
	"staff.grant": { group: "staff", text: "Granted by staff" },
	"staff.remove": { group: "staff", text: "Removed by staff" },
	"workshop.accepted": { group: "rewards", text: "Workshop item accepted" },
	"workshop.reversed": {
		group: "rewards",
		text: "Workshop acceptance reversed",
	},
} as const;

import { HubLoading } from "@/components/contracts-hub/hub-loading";

/**
 * Drawn as Market, the tab a bare /contracts opens. In a group of its own:
 * one folder up, every tab would load the whole board for it (#966).
 */
export default function ContractsLoading() {
	return <HubLoading tab="market" />;
}

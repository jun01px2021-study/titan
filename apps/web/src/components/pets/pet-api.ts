"use client";

// The requests of a player's own pets (#1608). Every write is one attempt with
// its own key: sent again after a lost answer, it does not hatch a second egg
// or eat a second meal.
import type {
	FeedPetRequest,
	FeedPetResponse,
	HatchPetRequest,
	HatchPetResponse,
	PetOddsResponse,
	PetsResponse,
	RenamePetRequest,
	RenamePetResponse,
	SetPetTitleRequest,
	SetPetTitleResponse,
} from "@hype/contracts/pets/api";
import { useMutation, useQuery } from "@tanstack/react-query";

import {
	isAdultGateClosed,
	withAdultCheck,
} from "@/components/age/adult-check";
import {
	INVENTORY_KEY,
	useInvalidateInventory,
} from "@/components/inventory/hooks";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { type PetAction, petRefusal } from "./pet-words";

/** Below the inventory's key: whatever changes the inventory reloads it. */
const PETS_KEY = [...INVENTORY_KEY, "pets"] as const;

/** The first hundred pets, the worn one, and how much food there is. */
export const useOwnPets = () =>
	useQuery({
		queryFn: () => api.get<PetsResponse>("/api/pets", { page: 1 }),
		queryKey: PETS_KEY,
	});

/** The published odds, read when they are about to be shown. */
export const usePetOdds = (enabled: boolean) =>
	useQuery({
		enabled,
		queryFn: () => api.get<PetOddsResponse>("/api/pets/odds"),
		queryKey: ["pet-odds"],
		staleTime: 5 * 60_000,
	});

/** One write: a finished attempt frees its key, a lost answer keeps it. */
function usePetWrite<Body, Answer>(
	action: PetAction,
	send: (body: Body, options: { idempotencyKey: string }) => Promise<Answer>,
	onSuccess: (answer: Answer) => void
) {
	const attempt = useAttemptKey();
	return useMutation({
		mutationFn: async (body: Body) => {
			try {
				return await send(body, { idempotencyKey: attempt.keyFor(body) });
			} catch (error) {
				attempt.settle(error);
				throw error;
			}
		},
		onError: (error) => {
			if (!isAdultGateClosed(error)) {
				toast.error(petRefusal(action, error));
			}
		},
		onSuccess: (answer) => {
			attempt.reset();
			onSuccess(answer);
		},
	});
}

/** Hatching asks for the 18+ answer once, as opening a chest does. */
export const useHatchPet = (onHatched: (answer: HatchPetResponse) => void) =>
	usePetWrite<HatchPetRequest, HatchPetResponse>(
		"hatch",
		(body, options) =>
			withAdultCheck(
				() => api.post<HatchPetResponse>("/api/pets/hatch", body, options),
				"arcade"
			),
		onHatched
	);

export function useFeedPet(petId: string) {
	const refresh = useInvalidateInventory();
	return usePetWrite<FeedPetRequest, FeedPetResponse>(
		"feed",
		(body, options) =>
			api.post<FeedPetResponse>(`/api/pets/${petId}/feed`, body, options),
		({ favourite, pet }) => {
			toast.success(
				favourite
					? `That is the favourite food of your ${pet.speciesName}`
					: `Your ${pet.speciesName} has eaten`
			);
			refresh();
		}
	);
}

export function useRenamePet(petId: string, onRenamed: () => void) {
	const refresh = useInvalidateInventory();
	return usePetWrite<RenamePetRequest, RenamePetResponse>(
		"name",
		(body, options) =>
			api.put<RenamePetResponse>(`/api/pets/${petId}/name`, body, options),
		({ pet }) => {
			toast.success(pet.name ? "Your pet has a new name" : "Name taken off");
			onRenamed();
			refresh();
		}
	);
}

/** Put a title on this pet, move it here from another, or take it off (#1949). */
export function useSetPetTitle(petId: string, onSet: () => void) {
	const refresh = useInvalidateInventory();
	return usePetWrite<SetPetTitleRequest, SetPetTitleResponse>(
		"title",
		(body, options) =>
			api.put<SetPetTitleResponse>(`/api/pets/${petId}/title`, body, options),
		({ pet }) => {
			toast.success(pet.title ? "Your pet has a new title" : "Title taken off");
			onSet();
			refresh();
		}
	);
}

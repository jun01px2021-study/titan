"use client";

// The requests of a player's own pets (#1608). Every write is one attempt with
// its own key: sent again after a lost answer, it does not hatch a second egg
// or eat a second meal.
import type {
	FeedPetRequest,
	FeedPetResponse,
	PetLooksResponse,
	PetOddsResponse,
	PetsResponse,
	RenamePetRequest,
	RenamePetResponse,
	SetPetLookRequest,
	SetPetLookResponse,
	SetPetTitleRequest,
	SetPetTitleResponse,
} from "@hype/contracts/pets/api";
import { petEggFunction, petEggOf } from "@hype/contracts/pets/eggs";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { isAdultGateClosed } from "@/components/age/adult-check";
import {
	INVENTORY_KEY,
	useInvalidateInventory,
} from "@/components/inventory/hooks";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { type PetAction, petRefusal } from "./pet-words";

/** Below the inventory's key: whatever changes the inventory reloads it. */
export const PETS_KEY = [...INVENTORY_KEY, "pets"] as const;

/** The first hundred pets, the worn one, and how much food there is. */
export const useOwnPets = (enabled = true) =>
	useQuery({
		enabled,
		queryFn: () => api.get<PetsResponse>("/api/pets", { page: 1 }),
		queryKey: PETS_KEY,
	});

const LOOKS_KEY = [...PETS_KEY, "look"] as const;

/** The player skins a pet can be shown as (#366), read when they are shown. */
export const usePetLooks = (enabled: boolean) =>
	useQuery({
		enabled,
		queryFn: () => api.get<PetLooksResponse>("/api/pets/look"),
		queryKey: LOOKS_KEY,
	});

/**
 * The published odds of one kind of egg, by its item's function, read when they
 * are about to be shown. Without one: the egg the shop sells.
 */
export function usePetOdds(enabled: boolean, fn?: string | null) {
	const egg = petEggOf(fn);
	return useQuery({
		enabled,
		queryFn: () =>
			api.get<PetOddsResponse>(
				"/api/pets/odds",
				egg ? { egg: petEggFunction(egg) } : undefined
			),
		queryKey: ["pet-odds", egg],
		staleTime: 5 * 60_000,
	});
}

/**
 * One write: a finished attempt frees its key, a lost answer keeps it. Nothing
 * is said when the player closed the 18+ question.
 */
export function usePetWrite<Body, Answer>(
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

/** The answer goes straight into the open window. */
export function useSetPetLook() {
	const client = useQueryClient();
	return usePetWrite<SetPetLookRequest, SetPetLookResponse>(
		"look",
		(body, options) =>
			api.put<SetPetLookResponse>("/api/pets/look", body, options),
		({ look }) => {
			toast.success(
				look === null ? "Your pet has its own look" : "Your pet has a new look"
			);
			client.setQueryData<PetLooksResponse>(
				LOOKS_KEY,
				(before) => before && { ...before, look }
			);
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

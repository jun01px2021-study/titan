"use client";

import { VOUCHER_CODE_MAX_LENGTH } from "@hype/contracts/voucher-discount";
import type {
	CartVoucher,
	CartVoucherSet,
	MyVouchers,
} from "@hype/contracts/vouchers";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";
import { countLabel, formatDate } from "@/lib/format";
import { toast } from "@/lib/toast";

import { CART_KEY } from "./hooks";
import type { Cart } from "./types";
import { toastError } from "./use-api-error";
import { coversText, discountText, PROBLEM_TEXT } from "./voucher-text";

const VOUCHERS_KEY = ["commerce", "vouchers"] as const;
const CODE_ID = "cart-voucher-code";

type SetVoucher = (body: CartVoucherSet, onDone?: () => void) => void;

/** Put a voucher in the cart or take it out; the answer is the whole cart. */
function useSetVoucher() {
	const client = useQueryClient();
	const { isPending, mutate } = useMutation({
		mutationFn: (body: CartVoucherSet) =>
			api.put<Cart>("/api/commerce/cart/voucher", body),
		onError: (error) => toastError(error),
		onSettled: () => {
			// An amount may have been saved meanwhile: read the cart again.
			client.invalidateQueries({ queryKey: CART_KEY });
			client.invalidateQueries({ queryKey: VOUCHERS_KEY });
		},
		onSuccess: async (cart) => {
			await client.cancelQueries({ queryKey: CART_KEY });
			client.setQueryData<Cart>(CART_KEY, cart);
			toast.success(
				cart.voucher
					? `${cart.voucher.name} is in your cart`
					: "Voucher removed"
			);
		},
	});
	const set: SetVoucher = (body, onDone) => mutate(body, { onSuccess: onDone });
	return { isPending, set };
}

/** The voucher in the cart: what it takes off, or why it takes nothing off. */
function InCart({
	busy,
	onRemove,
	voucher,
}: {
	busy: boolean;
	onRemove: () => void;
	voucher: CartVoucher;
}) {
	return (
		<div className="flex items-start justify-between gap-3 rounded-lg bg-tint p-3">
			<div className="min-w-0 space-y-0.5 text-sm">
				<p className="break-words font-medium">{voucher.name}</p>
				<p className="text-muted-foreground text-xs">
					{discountText(voucher)}. {coversText(voucher.items)}.
				</p>
				{voucher.problem ? (
					<p className="text-destructive text-xs" role="status">
						{PROBLEM_TEXT[voucher.problem]}
					</p>
				) : (
					<p className="text-muted-foreground text-xs">
						Works until {formatDate(voucher.expiresAt)}
					</p>
				)}
			</div>
			<Button
				aria-label={`Remove ${voucher.name}`}
				busy={busy}
				className="h-11 shrink-0"
				onClick={onRemove}
				type="button"
				variant="ghost"
			>
				Remove
			</Button>
		</div>
	);
}

/** Type a code, or use a voucher from the inventory. */
function AddVoucher({ busy, set }: { busy: boolean; set: SetVoucher }) {
	const form = useFormErrors();
	const [code, setCode] = useState("");
	const { data } = useQuery({
		queryFn: () => api.get<MyVouchers>("/api/commerce/vouchers"),
		queryKey: VOUCHERS_KEY,
	});
	return (
		<>
			<form
				className="space-y-1.5"
				noValidate
				onSubmit={form.onSubmit(
					() => set({ code: code.trim() }, () => setCode("")),
					() => ({ [CODE_ID]: code.trim() ? null : "Enter a code first." })
				)}
			>
				<Label className="text-xs" htmlFor={CODE_ID}>
					Voucher code (optional)
				</Label>
				<div className="flex gap-2">
					<Input
						autoCapitalize="off"
						autoComplete="off"
						className="h-11 min-w-0 flex-1 text-base tracking-wide"
						id={CODE_ID}
						maxLength={VOUCHER_CODE_MAX_LENGTH}
						onChange={(e) => {
							setCode(e.target.value);
							form.clear(CODE_ID);
						}}
						spellCheck={false}
						value={code}
						{...form.invalid(CODE_ID)}
					/>
					<Button
						busy={busy}
						className="h-11"
						type="submit"
						variant="secondary"
					>
						Apply
					</Button>
				</div>
				{form.error(CODE_ID)}
			</form>
			{data && data.items.length > 0 ? (
				<div className="space-y-1.5">
					<p className="font-medium text-xs">Your vouchers</p>
					<ul className="max-h-60 space-y-1 overflow-y-auto">
						{data.items.map((voucher) => (
							<li
								className="flex items-center justify-between gap-3 rounded-lg bg-tint p-3"
								key={voucher.id}
							>
								<div className="min-w-0 text-sm">
									<p className="break-words font-medium">{voucher.name}</p>
									<p className="text-muted-foreground text-xs">
										{discountText(voucher)}. {coversText(voucher.items)}. Until{" "}
										{formatDate(voucher.expiresAt)}.{" "}
										{countLabel(voucher.count, "copy", "copies")}.
									</p>
								</div>
								<Button
									aria-label={`Use ${voucher.name}`}
									className="h-11 shrink-0"
									disabled={busy}
									onClick={() => set({ voucherId: voucher.id })}
									type="button"
									variant="secondary"
								>
									Use
								</Button>
							</li>
						))}
					</ul>
				</div>
			) : null}
		</>
	);
}

/**
 * Checkout: the one voucher of the cart (#202). It is used up only when the
 * purchase succeeds.
 */
export function CartVoucherBox({ voucher }: { voucher?: CartVoucher }) {
	const { isPending, set } = useSetVoucher();
	if (voucher) {
		return (
			<InCart
				busy={isPending}
				onRemove={() => set({ remove: true })}
				voucher={voucher}
			/>
		);
	}
	return <AddVoucher busy={isPending} set={set} />;
}

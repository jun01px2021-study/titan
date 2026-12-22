"use client";

import { type Dispatch, type SetStateAction, useRef } from "react";

import { eventLength, withAllDay, withStart } from "./event-form-values";
import type { EventFormValues } from "./types";

/**
 * Edits the event form's times. Moving the start moves the end along, so the
 * event keeps its length. The length is remembered from the last end that made
 * sense: a start that is half-typed for a moment does not lose it.
 */
export function useEventTimes(
	values: EventFormValues,
	setValues: Dispatch<SetStateAction<EventFormValues>>
) {
	const length = useRef(eventLength(values));
	/** Keeps the edit and takes the event's new length from it. */
	const resize = (next: EventFormValues) => {
		length.current = eventLength(next);
		setValues(next);
	};
	return {
		/** Takes new values with their own times. */
		replace: resize,
		setAllDay: (allDay: boolean) => resize(withAllDay(values, allDay)),
		setEnd: (endAt: string) => resize({ ...values, endAt }),
		setStart: (startAt: string) => {
			const next = withStart(values, startAt, length.current);
			// The end was missing or before the start: this start may fix that.
			length.current ??= eventLength(next);
			setValues(next);
		},
	};
}

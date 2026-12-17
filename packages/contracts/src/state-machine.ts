/**
 * Generic lifecycle state-machine helpers (Plan §4.2).
 * Each domain defines a transition table in this package so the API enforces it and the web UI
 * renders only valid actions from the same source of truth.
 */
export type TransitionTable<S extends string> = Readonly<Record<S, readonly S[]>>;

export function defineTransitions<S extends string>(
  table: Record<S, readonly NoInfer<S>[]>,
): TransitionTable<S> {
  return Object.freeze(table);
}

export function canTransition<S extends string>(table: TransitionTable<S>, from: S, to: S): boolean {
  return table[from]?.includes(to) ?? false;
}

export function allowedTransitions<S extends string>(table: TransitionTable<S>, from: S): readonly S[] {
  return table[from] ?? [];
}

export function isTerminalState<S extends string>(table: TransitionTable<S>, state: S): boolean {
  return allowedTransitions(table, state).length === 0;
}

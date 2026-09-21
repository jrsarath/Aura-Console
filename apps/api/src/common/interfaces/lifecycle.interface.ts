/**
 * Shared shape for the three catalogue entities, which all have a lifecycle flag (`status` on a
 * product, `active` on a hardware revision and on a manufacturing profile) and no delete endpoint.
 *
 * The services report *what changed* rather than leaving the controller to infer it: a PATCH that
 * repeats the current state is a plain update, and only a real flip is audited as an activation. An
 * audit trail that claims a change happened when it did not is worse than no entry at all.
 */
export type LifecycleChange = 'update' | 'activate' | 'deactivate';

export interface LifecycleUpdate<TRecord> {
  record: TRecord;
  change: LifecycleChange;
}

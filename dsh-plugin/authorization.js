import { WorkbenchError } from './errors.js';

// Only trusted server code can bind an authorizer. No property or JSON token is consulted.
const authorizers = new WeakMap();
const outcomes = new Set(['allowed-once', 'rejected', 'cancelled', 'unavailable']);

export function scopeAuthorization(execution, authorizer) {
  if (!execution || typeof execution !== 'object' || typeof authorizer !== 'function') {
    throw new TypeError('An execution and an internal authorizer are required.');
  }
  const scoped = { ...execution };
  authorizers.set(scoped, authorizer);
  return scoped;
}

export function hasScopedAuthorization(execution) {
  return authorizers.has(execution);
}

export async function requestAuthorization(ctx, request, execution) {
  if (!request.agent || typeof request.callId !== 'string') {
    throw new WorkbenchError('APPROVAL_UNAVAILABLE', 'No live host approval agent/call is available.');
  }
  if (request.signal?.aborted) return 'cancelled';
  const internal = authorizers.get(execution);
  let outcome;
  if (internal) {
    // Preview intentionally throws USER_CONFIRMATION_REQUIRED; do not hide it.
    outcome = await internal(request);
  } else {
    const approval = typeof ctx.get === 'function' ? ctx.get('approval') : ctx.approval;
    if (typeof approval?.request !== 'function') {
      throw new WorkbenchError('APPROVAL_UNAVAILABLE', 'No live host approval service is available.');
    }
    outcome = await approval.request(request);
  }
  if (request.signal?.aborted) return 'cancelled';
  return outcomes.has(outcome) ? outcome : 'unavailable';
}

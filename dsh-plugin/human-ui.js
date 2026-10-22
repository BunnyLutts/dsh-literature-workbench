import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { scopeAuthorization } from './authorization.js';
import { WorkbenchError } from './errors.js';

// Deliberately not Typert/model Tool or /literature actions. These exact RPC
// endpoints live under /api as plugin-owned exact Fetch routes, so Connection
// authenticates the request and supplies the live browser Peer. '/api' already
// has the Gateway's single interceptor, so intercept() must not be used here.
export const HUMAN_ENDPOINTS = Object.freeze({
  prepare: 'literature-workbench.prepare',
  confirm: 'literature-workbench.confirm',
  cancel: 'literature-workbench.cancel',
});
const sensitive = new Set(['setup', 'archive']);
const failure = (code, message) => ({ ok: false, error: { code, message, details: {} } });
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hash = value => createHash('sha256').update(value).digest('hex');

/**
 * Browser-user confirmation is a different authority from model tool approval.
 * It does not alter approval policy, invent a model turn, or widen file access.
 * Confirmation IDs never occur in a native Tool or ordinary command schema.
 */
export function createHumanOperations(ctx, service, { now = Date.now, lifetimeMs = 120_000, maxPending = 64 } = {}) {
  const pending = new Map();
  const lifetime = new AbortController();
  let disposed = false;
  let auditUnit;
  function auditBackend() {
    const registry = ctx.storage?.backend;
    if (!registry?.names().includes('json')) throw new WorkbenchError('CONFIRMATION_AUDIT_UNAVAILABLE', 'The browser-confirmation audit storage backend is unavailable.');
    const backend = registry.get('json');
    if (!backend.kv) throw new WorkbenchError('CONFIRMATION_AUDIT_UNAVAILABLE', 'The audit backend has no key-value facility.');
    return backend;
  }
  async function appendAudit(record) {
    if (!auditUnit) auditUnit = (async () => {
      const unit = await auditBackend().kv.open({ name: 'literature_workbench_user_confirmations', version: 1,
        tables: ['receipts'], hasGlobal: false, layout: 'per-record' });
      try { await unit.loadAll(); } catch (error) { await unit.close(); throw error; }
      return unit;
    })();
    try { await (await auditUnit).putRecord('receipts', randomUUID(), { version: 1, ...record }); }
    catch { throw new WorkbenchError('CONFIRMATION_AUDIT_UNAVAILABLE', 'Could not durably record this browser-user decision. The operation was not granted.'); }
  }

  function authorizePeer(peer) {
    const browser = ctx.connection.browserPeer;
    if (disposed || lifetime.signal.aborted) throw new WorkbenchError('CANCELLED', 'The workbench was unloaded.');
    if (!peer || peer !== browser || peer.principal?.kind !== 'owner' || peer.interactions !== 'answer' || peer.signal?.aborted) {
      throw new WorkbenchError('BROWSER_CONFIRMATION_ONLY', 'Only the authenticated interactive browser may prepare or confirm this operation.');
    }
  }
  function checkBody(body, kind) {
    if (!record(body) || Buffer.byteLength(JSON.stringify(body)) > 1024 * 1024) {
      throw new WorkbenchError('INVALID_ARGUMENT', 'Invalid or oversized browser operation.');
    }
    const allowed = kind === 'prepare' ? ['sessionId', 'action', 'args'] : ['sessionId', 'confirmationId'];
    if (Object.keys(body).some(key => !allowed.includes(key)) || typeof body.sessionId !== 'string' || !body.sessionId || body.sessionId.length > 512 || /[\x00-\x1f]/.test(body.sessionId)) {
      throw new WorkbenchError('INVALID_ARGUMENT', 'The browser operation has invalid fields.');
    }
    if (kind === 'prepare') {
      if (!sensitive.has(body.action) || !record(body.args)) throw new WorkbenchError('INVALID_ACTION', 'Only vault setup and archival use browser confirmation.');
    } else if (typeof body.confirmationId !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.confirmationId)) {
      throw new WorkbenchError('INVALID_ARGUMENT', 'A valid confirmation identity is required.');
    }
  }
  function prune() {
    for (const [id, plan] of pending) if (plan.expiresAt <= now() || plan.peer.signal.aborted) pending.delete(id);
  }
  async function execution(sessionId, signal) {
    const resolved = await ctx.sessionController.resolveAgent(sessionId);
    if (resolved.error) throw resolved.error;
    if (!resolved.agent || resolved.agent.id !== sessionId) throw new WorkbenchError('SESSION_UNAVAILABLE', 'The exact selected session is unavailable.');
    if (signal.aborted) throw new WorkbenchError('CANCELLED', 'Operation cancelled.');
    return { agent: resolved.agent, callId: `literature-ui-${randomUUID()}`, signal };
  }
  async function prepare(body, peer, signal) {
    auditBackend(); // Availability check only: no store is opened before consent.
    prune();
    if (pending.size >= maxPending) throw new WorkbenchError('CONFIRMATION_BUSY', 'Too many pending confirmations. Cancel an old preview first.');
    const args = JSON.parse(JSON.stringify(body.args));
    const exec = await execution(body.sessionId, signal);
    let intent;
    const preview = scopeAuthorization(exec, async request => {
      if (intent) throw new WorkbenchError('CONFIRMATION_INVALID', 'An operation requested more than one confirmation.');
      intent = { toolName: request.toolName, reason: request.reason };
      throw new WorkbenchError('USER_CONFIRMATION_REQUIRED', 'Review and explicitly confirm this exact operation in the workbench.');
    });
    const result = await service.execute(body.action, args, preview);
    // All UI setup/archival operations must preview before ANY write. Native
    // no-change initialization may remain a routine workspace operation.
    if (!intent) {
      if (result.ok) throw new WorkbenchError('CONFIRMATION_UNAVAILABLE', 'The protected operation did not provide an authorization preview.');
      return result;
    }
    if (result.ok || result.error?.code !== 'USER_CONFIRMATION_REQUIRED') return result;
    if (signal.aborted) throw new WorkbenchError('CANCELLED', 'Preview cancelled.');
    authorizePeer(peer);
    const confirmationId = randomBytes(32).toString('base64url');
    const expiresAt = now() + lifetimeMs;
    const intentHash = hash(JSON.stringify({ sessionId: body.sessionId, action: body.action, args, intent }));
    pending.set(confirmationId, { peer, sessionId: body.sessionId, action: body.action, args, intent, intentHash, expiresAt });
    return { ok: true, data: { confirmation: { confirmation_id: confirmationId, action: body.action, session_id: body.sessionId,
      preview: intent.reason, intent_sha256: intentHash, expires_at: new Date(expiresAt).toISOString(), authorization_source: 'authenticated-browser-user' } } };
  }
  async function decide(body, peer, signal, confirm) {
    const plan = pending.get(body.confirmationId);
    prune();
    if (plan && plan.expiresAt <= now()) throw new WorkbenchError('CONFIRMATION_EXPIRED', 'The preview expired. Review a new preview; nothing was authorized.');
    if (!plan || plan.peer !== peer || plan.sessionId !== body.sessionId) {
      throw new WorkbenchError('CONFIRMATION_INVALID', 'This confirmation is missing, already consumed, or belongs to another session.');
    }
    // Atomically consume BEFORE any await: concurrent or late confirmations
    // cannot replay a grant. Errors also consume it, never auto-retry.
    pending.delete(body.confirmationId);
    if (!confirm) return { ok: true, data: { cancelled: true } };
    const exec = await execution(plan.sessionId, signal);
    let authorized = false;
    let decisionRecorded = false;
    const receipt = { authorization_source: 'authenticated-browser-user', session_id: plan.sessionId,
      operation: plan.action, intent_sha256: plan.intentHash };
    const confirmed = scopeAuthorization(exec, async request => {
      authorizePeer(peer);
      if (signal.aborted || now() >= plan.expiresAt) throw new WorkbenchError('CANCELLED', 'Confirmation expired or was cancelled.');
      if (authorized || request.toolName !== plan.intent.toolName || request.reason !== plan.intent.reason) {
        throw new WorkbenchError('CONFIRMATION_CHANGED', 'The target, settings or exact preview changed. Review a new preview; nothing was authorized.');
      }
      authorized = true;
      await appendAudit({ ...receipt, kind: 'confirmed', at: new Date(now()).toISOString() });
      decisionRecorded = true;
      authorizePeer(peer);
      if (signal.aborted || now() >= plan.expiresAt) throw new WorkbenchError('CANCELLED', 'Confirmation expired or was cancelled before commit.');
      // Internal execution capability; never an ApprovalService grant or a
      // caller-supplied approved/hostApproved flag. Native tools cannot bind it.
      return 'allowed-once';
    });
    const result = await service.execute(plan.action, plan.args, confirmed);
    if (result.ok && !authorized) throw new WorkbenchError('CONFIRMATION_CHANGED', 'The operation no longer matches its authorization preview.');
    let auditWarning;
    if (decisionRecorded) {
      try { await appendAudit({ ...receipt, kind: 'completed', at: new Date(now()).toISOString(), ok: result.ok,
        ...(result.ok ? {} : { error_code: result.error?.code || 'OPERATION_FAILED' }) }); }
      catch { auditWarning = 'The decision is recorded, but its completion receipt failed. Do not repeat an operation that already completed.'; }
    }
    if (result.ok) {
      const data = { ...result.data, authorization: { source: 'authenticated-browser-user', intent_sha256: plan.intentHash,
        confirmed_at: new Date(now()).toISOString(), ...(auditWarning ? { audit_warning: auditWarning } : {}) } };
      if (data.approval === 'allowed-once') data.approval = 'browser-user-confirmed';
      return { ...result, data };
    }
    return auditWarning ? { ...result, audit_warning: auditWarning } : result;
  }
  return {
    async handle(endpoint, body, signal, peer) {
      try {
        authorizePeer(peer);
        const kind = Object.keys(HUMAN_ENDPOINTS).find(key => HUMAN_ENDPOINTS[key] === endpoint);
        if (!kind) throw new WorkbenchError('INVALID_ACTION', 'Unknown browser confirmation operation.');
        checkBody(body, kind);
        const live = AbortSignal.any([signal, peer.signal, lifetime.signal]);
        if (live.aborted) throw new WorkbenchError('CANCELLED', 'Operation cancelled.');
        const result = kind === 'prepare' ? await prepare(body, peer, live) : await decide(body, peer, live, kind === 'confirm');
        return { ok: true, value: result };
      } catch (error) { return failure(typeof error.code === 'string' ? error.code : 'USER_OPERATION_FAILED', error.message || 'Browser operation failed.'); }
    },
    async dispose() {
      if (disposed) return;
      disposed = true; pending.clear(); lifetime.abort();
      if (auditUnit) { try { await (await auditUnit).close(); } catch { /* Failed opens hold no usable handle. */ } }
    },
  };
}

const rpcReply = (rpcId, result) => Response.json({ type: 'server-response', rpcId, result });
const rpcError = (rpcId, code, message) => rpcReply(rpcId, { ok: false, error: { code, message, details: {} } });

/** Serve one exact /api endpoint as a Connection-unary RPC call. */
async function dispatch(ctx, operations, endpoint, request) {
  const admission = ctx.connection.admit(request);
  if ('rejection' in admission) {
    return new Response(admission.rejection === 401 ? 'unauthorized' : 'forbidden', { status: admission.rejection });
  }
  // Only the shared authenticated browser Peer may confirm; an API/mobile Peer
  // is a different Peer object even though both carry the owner principal.
  if (admission.peer !== ctx.connection.browserPeer) return new Response('forbidden', { status: 403 });
  let body;
  try { body = await request.json(); }
  catch { return rpcError('invalid-request', 'INVALID_REQUEST', 'The browser confirmation request body must be JSON.'); }
  const rpcId = typeof body?.rpcId === 'string' ? body.rpcId : 'invalid-request';
  if (body?.type !== 'client-request' || body.method !== endpoint || !Object.hasOwn(body, 'payload')) {
    return rpcError(rpcId, 'INVALID_REQUEST', 'Invalid browser confirmation request envelope.');
  }
  try { return rpcReply(rpcId, await operations.handle(endpoint, body.payload, request.signal, admission.peer)); }
  catch { return rpcError(rpcId, 'USER_OPERATION_FAILED', 'Browser confirmation failed without a business result.'); }
}

export function registerHumanOperations(ctx, service) {
  const operations = createHumanOperations(ctx, service);
  // Exact Fetch routes take precedence over the Gateway interceptor for the
  // same pathname, so these endpoints stay ours without disturbing Remote API.
  const disposers = Object.values(HUMAN_ENDPOINTS).map(endpoint => ctx.connection.fetch.register({
    path: `/api/${endpoint}`,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: request => dispatch(ctx, operations, endpoint, request),
  }));
  return async () => { await operations.dispose(); for (const dispose of disposers) await dispose(); };
}

import { MODULE_ID, SECONDS } from '../../lib/constants.js';
import { adapter } from '../../adapters/index.js';
import { socket } from '../../adapters/modules/socketlib/socketlib-module-adapter.js';
import { log } from '../../lib/logger.js';
import { matt } from './matt-tiles.js';

export const MOVEMENT_FLAG_KEY = 'movementEffects';

export interface TokenMovementContext {
    origin: { x: number; y: number };
    destination: { x: number; y: number };
    waypoints: Array<{ x: number; y: number }>;
    delta: { x: number; y: number };
    distance: number;
    rotation: number;
    travelTime: number;
    label: string;
    movementId: string | null;
}

export interface MovementEffectRegistration {
    id: string;
    handler: string;
    config: Record<string, unknown>;
}

export interface MovementHandlerOptions {
    defaultId?: string;
}

export type MovementEffectHandler = (
    token: Token,
    movement: TokenMovementContext,
    config: Record<string, unknown>
) => void | Promise<unknown>;

const NON_SERIALIZABLE_CONFIG_KEYS = new Set([
    'info',
    'animation',
    'activeEffect',
    'item',
    'activity',
    'template',
    'targets',
    'workflow',
]);

const handlers = new Map<string, MovementEffectHandler>();
const handlerDefaultIds = new Map<string, string>();
const pendingRegistrations = new Map<string, Map<string, MovementEffectRegistration>>();
const fallbackRegistrations = new Map<string, Map<string, MovementEffectRegistration>>();
const lastProcessedMovementIds = new Map<string, string>();
let hooksInitialized = false;

function toSafeFlagKey(id: string): string {
    return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getLabel(id: string, token: Token): string {
    return `${id} - ${token.id}`;
}

function sanitizeSerializableValue(value: unknown, seen: WeakSet<object>): unknown {
    if (value === null || value === true || value === false || Number.isFinite(value)) {
        return value;
    }
    if (value === undefined) return undefined;

    const proto = Object.getPrototypeOf(value);
    if (proto === String.prototype && String(value) === value) return value;

    if (Array.isArray(value)) {
        if (seen.has(value)) return undefined;
        seen.add(value);
        const result: unknown[] = [];
        for (const item of value) {
            const cleanItem = sanitizeSerializableValue(item, seen);
            if (cleanItem !== undefined) result.push(cleanItem);
        }
        seen.delete(value);
        return result;
    }

    if (proto === Object.prototype || proto === null) {
        const obj = value as Record<string, unknown>;
        if (seen.has(obj)) return undefined;
        seen.add(obj);
        const result: Record<string, unknown> = {};
        for (const [key, entryVal] of Object.entries(obj)) {
            if (NON_SERIALIZABLE_CONFIG_KEYS.has(key)) continue;
            const cleanVal = sanitizeSerializableValue(entryVal, seen);
            if (cleanVal !== undefined) result[key] = cleanVal;
        }
        seen.delete(obj);
        return result;
    }

    // Drop functions, symbols, Foundry Documents, and non-plain class instances
    return undefined;
}

function stripNonSerializableConfig(config: Record<string, unknown>): Record<string, unknown> {
    const cleaned = sanitizeSerializableValue(config, new WeakSet<object>());
    if (cleaned && !Array.isArray(cleaned)) {
        return cleaned as Record<string, unknown>;
    }
    return {};
}

function readStoredRegistrations(tokenDoc: TokenDocument): Record<string, MovementEffectRegistration> {
    const raw = tokenDoc.getFlag?.(MODULE_ID, MOVEMENT_FLAG_KEY) as Record<string, MovementEffectRegistration> | undefined;
    if (!raw) return {};
    const valid: Record<string, MovementEffectRegistration> = {};
    for (const [key, entry] of Object.entries(raw)) {
        if (entry?.handler && entry?.id) {
            valid[key] = entry;
        }
    }
    return valid;
}

function recoverRegistrationsFromPersistentEffects(
    tokenDoc: TokenDocument,
    existingKeys: Set<string>
): MovementEffectRegistration[] {
    const token = tokenDoc.object;
    if (!token || !tokenDoc.id || handlerDefaultIds.size === 0) return [];

    const activeEffects = Sequencer?.EffectManager?.getEffects?.({ object: token }) ?? [];
    if (!Array.isArray(activeEffects) || activeEffects.length === 0) return [];

    const recovered: MovementEffectRegistration[] = [];
    for (const [handlerName, defaultId] of handlerDefaultIds.entries()) {
        const safeKey = toSafeFlagKey(defaultId);
        if (existingKeys.has(safeKey)) continue;

        const expectedLabel = `${defaultId} - ${tokenDoc.id}`;
        const match = activeEffects.find((eff: any) => Boolean(eff?.data?.persist) && eff?.data?.name === expectedLabel);
        if (!match) continue;

        const recoveredConfig: Record<string, unknown> = { id: defaultId };
        const effectTarget = match?.data?.target;
        if (effectTarget && String(effectTarget) === effectTarget) {
            recoveredConfig.targetUuid = effectTarget;
        }

        existingKeys.add(safeKey);
        recovered.push({
            id: defaultId,
            handler: handlerName,
            config: recoveredConfig,
        });
    }

    return recovered;
}

function getActiveRegistrationsForToken(tokenDoc: TokenDocument): MovementEffectRegistration[] {
    const merged = new Map<string, MovementEffectRegistration>();
    const stored = readStoredRegistrations(tokenDoc);
    for (const [key, entry] of Object.entries(stored)) {
        merged.set(key, entry);
    }
    const tokenId = tokenDoc.id;
    if (tokenId) {
        const pending = pendingRegistrations.get(tokenId);
        if (pending) {
            for (const [key, entry] of pending.entries()) {
                merged.set(key, entry);
            }
        }
        const fallback = fallbackRegistrations.get(tokenId);
        if (fallback) {
            for (const [key, entry] of fallback.entries()) {
                merged.set(key, entry);
            }
        }
    }

    const existingKeys = new Set<string>(merged.keys());
    const recovered = recoverRegistrationsFromPersistentEffects(tokenDoc, existingKeys);
    for (const entry of recovered) {
        merged.set(toSafeFlagKey(entry.id), entry);
    }

    return Array.from(merged.values());
}

function isActive(token: Token, id: string): boolean {
    if (!token?.id) return false;
    const safeKey = toSafeFlagKey(id);
    if (pendingRegistrations.get(token.id)?.has(safeKey)) return true;
    if (fallbackRegistrations.get(token.id)?.has(safeKey)) return true;
    const stored = readStoredRegistrations(token.document);
    return safeKey in stored;
}

function isTeleportMovement(movement: any): boolean {
    const passedWaypoints = movement?.passed?.waypoints;
    if (!Array.isArray(passedWaypoints) || passedWaypoints.length <= 1) return false;
    const actions = (CONFIG as any)?.Token?.movement?.actions;
    if (!actions) return false;

    for (let i = 1; i < passedWaypoints.length; i++) {
        const actionName = passedWaypoints[i]?.action;
        if (!actionName || !actions[actionName]?.teleport) return false;
    }
    return true;
}

function computeTravelTime(
    token: Token,
    distancePx: number,
    gridSize: number,
    operation: any
): number {
    if (operation?.animate === false) return 0;

    const explicitDuration = operation?.animation?.duration;
    if (Number.isFinite(explicitDuration) && explicitDuration >= 0) {
        return explicitDuration;
    }

    const animName = (token as any).movementAnimationName ?? (token as any).animationName;
    const animCtx = animName ? (token as any).animationContexts?.get?.(animName) : null;
    if (animCtx) {
        const currentRemaining = Math.max(0, (animCtx.duration ?? 0) - (animCtx.time ?? 0));
        const chainedDuration = Array.isArray(animCtx.chain)
            ? animCtx.chain.reduce((sum: number, link: any) => sum + (link?.options?.duration ?? 0), 0)
            : 0;
        const totalLiveDuration = currentRemaining + chainedDuration;
        if (totalLiveDuration > 0) return totalLiveDuration;
    }

    const defaultSpeed = (CONFIG as any)?.Token?.movement?.defaultSpeed ?? 6;
    const tokenSpeed = operation?.animation?.movementSpeed
        ?? (token as any)._getAnimationMovementSpeed?.(operation?.animation ?? {})
        ?? defaultSpeed;
    const speedPxPerMs = (tokenSpeed * gridSize) / SECONDS;
    return speedPxPerMs > 0 ? distancePx / speedPxPerMs : 0;
}

function resolveMovementContext(
    token: Token,
    id: string,
    movement: any,
    operation: any
): TokenMovementContext | null {
    const gridSize = adapter.getGridSize();
    const { widthPx, heightPx } = adapter.getTokenDimensions(token);

    const toCenter = (pos: any): { x: number; y: number } => {
        const w = pos?.width !== undefined ? pos.width * gridSize : widthPx;
        const h = pos?.height !== undefined ? pos.height * gridSize : heightPx;
        return {
            x: (pos?.x ?? 0) + w / 2,
            y: (pos?.y ?? 0) + h / 2,
        };
    };

    const origin = toCenter(movement?.origin);
    const destination = toCenter(movement?.destination);
    const rawWaypoints = movement?.passed?.waypoints;
    const waypoints = Array.isArray(rawWaypoints) && rawWaypoints.length >= 2
        ? rawWaypoints.map(toCenter)
        : [origin, destination];

    let distance = 0;
    for (let i = 1; i < waypoints.length; i++) {
        distance += Math.hypot(
            waypoints[i].x - waypoints[i - 1].x,
            waypoints[i].y - waypoints[i - 1].y
        );
    }
    if (distance < 1) return null;

    const dx = origin.x - destination.x;
    const dy = origin.y - destination.y;
    const rotation = Math.atan2(dy, dx) * (180 / Math.PI);
    const travelTime = computeTravelTime(token, distance, gridSize, operation);
    if (travelTime <= 0) return null;

    return {
        origin,
        destination,
        waypoints,
        delta: { x: dx, y: dy },
        distance,
        rotation,
        travelTime,
        label: getLabel(id, token),
        movementId: movement?.id ?? null,
    };
}

function getDeterministicActiveGMId(): string | null {
    const users = game.users as any;
    if (users?.activeGM?.id) return users.activeGM.id;

    const userList = Array.isArray(users)
        ? users
        : Array.from(users?.values?.() ?? users?.contents ?? []);
    const activeGms = userList
        .filter((u: any) => Boolean(u?.isGM && u?.active && u?.id))
        .sort((a: any, b: any) => String(a.id).localeCompare(String(b.id)));
    return activeGms[0]?.id ?? null;
}

function isAuthoritativeClient(user: any): boolean {
    const initiatingUserId = user?.id ?? (user && String(user) === user ? user : null);
    if (initiatingUserId) return initiatingUserId === game.user.id;
    const activeGmId = getDeterministicActiveGMId();
    if (activeGmId) return game.user.id === activeGmId;
    return Boolean(game.user.isGM);
}

function canUpdateTokenDocument(doc: any): boolean {
    if (!doc) return false;
    if (game.user.isGM) return true;
    return doc.isOwner !== false;
}

function canEditTokenViaSocket(): boolean {
    return Boolean(game.modules.get('socketlib')?.active && adapter.socketlib?.socketInstance?.executeAsGM);
}

function storeFallbackRegistration(tokenId: string, safeKey: string, entry: MovementEffectRegistration): void {
    let tokenFallback = fallbackRegistrations.get(tokenId);
    if (!tokenFallback) {
        tokenFallback = new Map<string, MovementEffectRegistration>();
        fallbackRegistrations.set(tokenId, tokenFallback);
    }
    tokenFallback.set(safeKey, entry);
}

function handleMoveToken(document: TokenDocument, movement: any, operation: any, user: any): void {
    if (!document || !isAuthoritativeClient(user)) return;
    if (operation?.animate === false || isTeleportMovement(movement)) return;

    const token = document.object;
    if (!token) return;

    const registrations = getActiveRegistrationsForToken(document);
    if (registrations.length === 0) return;

    const tokenId = document.id;
    if (!tokenId) return;

    const movementId = movement?.id ?? null;
    if (movementId && lastProcessedMovementIds.get(tokenId) === movementId) return;
    if (movementId) lastProcessedMovementIds.set(tokenId, movementId);

    for (const reg of registrations) {
        const handlerFn = handlers.get(reg.handler);
        if (!handlerFn) {
            log.warn(`Movement handler "${reg.handler}" is not registered for token "${token.name}".`);
            continue;
        }

        const context = resolveMovementContext(token, reg.id, movement, operation);
        if (!context) continue;

        log.debug(`Dispatching movement effect "${reg.handler}" for token "${token.name}"`, {
            distance: context.distance,
            travelTime: context.travelTime,
            rotation: context.rotation,
        });

        Promise.resolve(handlerFn(token, context, reg.config)).catch((err) => {
            log.error(`Movement effect "${reg.handler}" failed for token "${token.name}":`, err);
        });
    }
}

function handleDeleteToken(document: TokenDocument, _options?: unknown, userId?: string): void {
    if (!document?.id) return;
    pendingRegistrations.delete(document.id);
    fallbackRegistrations.delete(document.id);
    lastProcessedMovementIds.delete(document.id);

    const deletedUuid = document.uuid;
    if (!deletedUuid || !isAuthoritativeClient(userId)) return;

    const placeables = (canvas?.tokens as any)?.placeables ?? [];
    for (const token of placeables) {
        if (!token?.document || token.id === document.id) continue;
        const stored = readStoredRegistrations(token.document);
        for (const entry of Object.values(stored)) {
            if (entry.config?.targetUuid === deletedUuid) {
                stop(token, entry.id).catch((err) => {
                    log.warn(`Failed to clean up linked movement effect "${entry.id}" on token "${token.name}":`, err);
                });
            }
        }
    }
}

/**
 * Registers Foundry's native `moveToken` and `deleteToken` hooks once per session.
 */
export function initTokenMovementHooks(): void {
    if (hooksInitialized) return;
    hooksInitialized = true;
    Hooks.on('moveToken' as any, handleMoveToken as any);
    Hooks.on('deleteToken' as any, handleDeleteToken as any);
}

/**
 * Registers a named movement handler callback invoked whenever a tracked token moves.
 */
function registerHandler(
    name: string,
    handler: MovementEffectHandler,
    options: MovementHandlerOptions = {}
): void {
    handlers.set(name, handler);
    if (options.defaultId) {
        handlerDefaultIds.set(name, options.defaultId);
    }
}

/**
 * Activates native movement tracking for an effect on a token.
 * Stores the entry in memory immediately (zero startup delay) and persists it to the TokenDocument flag
 * so tracking survives browser reloads and Foundry restarts.
 */
async function start(
    token: Token,
    handler: string,
    config: Record<string, unknown> = {}
): Promise<void> {
    initTokenMovementHooks();
    const tokenId = token.id;
    if (!tokenId) return;

    const id = String(config.id ?? handler);
    const safeKey = toSafeFlagKey(id);
    const entry: MovementEffectRegistration = {
        id,
        handler,
        config: stripNonSerializableConfig(config),
    };

    const doc = token.document as any;
    const canPersistDirectly = Boolean(doc?.setFlag && doc?.getFlag && canUpdateTokenDocument(doc));
    const canPersistViaSocket = canEditTokenViaSocket();

    if (canPersistDirectly || canPersistViaSocket) {
        let tokenPending = pendingRegistrations.get(tokenId);
        if (!tokenPending) {
            tokenPending = new Map<string, MovementEffectRegistration>();
            pendingRegistrations.set(tokenId, tokenPending);
        }
        tokenPending.set(safeKey, entry);

        try {
            if (canPersistDirectly) {
                const existing = readStoredRegistrations(token.document);
                await doc.setFlag(MODULE_ID, MOVEMENT_FLAG_KEY, {
                    ...existing,
                    [safeKey]: entry,
                });
            } else {
                await socket.token.edit(tokenId, {
                    [`flags.${MODULE_ID}.${MOVEMENT_FLAG_KEY}.${safeKey}`]: entry,
                });
            }
        } catch (err) {
            if (canPersistDirectly && canPersistViaSocket && !game.user.isGM) {
                try {
                    await socket.token.edit(tokenId, {
                        [`flags.${MODULE_ID}.${MOVEMENT_FLAG_KEY}.${safeKey}`]: entry,
                    });
                    return;
                } catch (socketErr) {
                    log.warn(`Failed to persist movement effect "${id}" via socket for token "${token.name}"; using session fallback.`, socketErr);
                }
            } else {
                log.warn(`Failed to persist movement effect "${id}" on token "${token.name}"; using session fallback.`, err);
            }
            storeFallbackRegistration(tokenId, safeKey, entry);
        } finally {
            tokenPending.delete(safeKey);
            if (tokenPending.size === 0) pendingRegistrations.delete(tokenId);
        }
        return;
    }

    storeFallbackRegistration(tokenId, safeKey, entry);
}

/**
 * Deactivates native movement tracking for an effect on a token and cleans up any legacy MATT tiles.
 */
async function stop(token: Token, id: string): Promise<void> {
    const tokenId = token.id;
    const safeKey = toSafeFlagKey(id);
    if (tokenId) {
        const tokenPending = pendingRegistrations.get(tokenId);
        if (tokenPending) {
            tokenPending.delete(safeKey);
            if (tokenPending.size === 0) pendingRegistrations.delete(tokenId);
        }
        const tokenFallback = fallbackRegistrations.get(tokenId);
        if (tokenFallback) {
            tokenFallback.delete(safeKey);
            if (tokenFallback.size === 0) fallbackRegistrations.delete(tokenId);
        }
    }

    const existing = readStoredRegistrations(token.document);
    if (safeKey in existing) {
        delete existing[safeKey];
        const doc = token.document as any;
        const canPersistDirectly = canUpdateTokenDocument(doc);
        const canPersistViaSocket = canEditTokenViaSocket();
        const removeAll = Object.keys(existing).length === 0;
        const deletionUpdate = removeAll
            ? adapter.formatDeletionUpdate(`flags.${MODULE_ID}`, MOVEMENT_FLAG_KEY)
            : adapter.formatDeletionUpdate(`flags.${MODULE_ID}.${MOVEMENT_FLAG_KEY}`, safeKey);

        try {
            if (canPersistDirectly) {
                if (removeAll && doc?.unsetFlag) {
                    await doc.unsetFlag(MODULE_ID, MOVEMENT_FLAG_KEY);
                } else if (doc?.update) {
                    await doc.update(deletionUpdate);
                }
            } else if (canPersistViaSocket && tokenId) {
                await socket.token.edit(tokenId, deletionUpdate);
            }
        } catch (err) {
            if (canPersistDirectly && canPersistViaSocket && !game.user.isGM && tokenId) {
                try {
                    await socket.token.edit(tokenId, deletionUpdate);
                } catch (socketErr) {
                    log.warn(`Failed to clear movement effect "${id}" via socket for token "${token.name}".`, socketErr);
                }
            } else {
                log.warn(`Failed to clear movement effect "${id}" on token "${token.name}".`, err);
            }
        }
    }

    // Clean up any legacy MATT movement tiles left over from prior versions
    if (game.modules.get('tagger')?.active) {
        const label = getLabel(id, token);
        const legacyTiles = Tagger.getByTag(label);
        if (Array.isArray(legacyTiles) && legacyTiles.length > 0) {
            await matt.movement.stop(token, label);
        }
    }
}

/**
 * Resets internal movement tracking caches (for unit tests).
 */
export function resetTokenMovementState(): void {
    pendingRegistrations.clear();
    fallbackRegistrations.clear();
    lastProcessedMovementIds.clear();
}

export const tokenMovement = {
    init: initTokenMovementHooks,
    registerHandler,
    start,
    stop,
    isActive,
    isAuthoritativeClient,
    sanitizeConfig: stripNonSerializableConfig,
    getLabel,
    handleMoveToken,
};

// Standalone Macro: Grapple Latch
// Original Author: EskieMoh#2969
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) {
    return ui.notifications.error("The 'Grapple Latch' macro requires the 'Sequencer' module to be installed and active!");
}

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select your grappling token!');

const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;
const tokenMovement = game.modules.get('eskie-macros')?.api?.util?.tokenMovement ?? null;

const id = 'Grapple Latch';
const follow = true;
const tokenId = token.id;
const label = `${id} - ${tokenId}`;

game._eskieMovementHooks ??= new Map();

function unregisterMovementHooks(hookKey) {
    const existing = game._eskieMovementHooks.get(hookKey);
    if (!existing) return false;
    Hooks.off('moveToken', existing.moveHookId);
    Hooks.off('deleteToken', existing.deleteHookId);
    game._eskieMovementHooks.delete(hookKey);
    return true;
}

// Toggle release if grapple latch is currently attached
const activeEffects = Sequencer.EffectManager.getEffects({ name: label, object: token }) ?? [];
const hadHook = unregisterMovementHooks(label);
const hadModuleTracking = Boolean(tokenMovement?.isActive?.(token, id));
if (activeEffects.length > 0 || hadHook || hadModuleTracking) {
    if (tokenMovement) await tokenMovement.stop(token, id);
    Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
    Sequencer.EffectManager.endEffects({ name: label, object: token });
    Sequencer.EffectManager.endEffects({ name: label });
    return ui.notifications.info('Released grapple tether.');
}

const target = game.user.targets.first();
if (!target) return ui.notifications.warn('Please target an enemy to grapple!');

const targetUuid = target.document.uuid;

function computeMovementMetrics(movedToken, movement, operation) {
    if (operation?.animate === false) return null;

    const passedWaypoints = movement?.passed?.waypoints ?? [];
    const actions = CONFIG?.Token?.movement?.actions;
    if (actions && passedWaypoints.length > 1) {
        let allTeleport = true;
        for (let i = 1; i < passedWaypoints.length; i++) {
            const actionName = passedWaypoints[i]?.action;
            if (!actionName || !actions[actionName]?.teleport) {
                allTeleport = false;
                break;
            }
        }
        if (allTeleport) return null;
    }

    const gridSize = canvas.grid?.size ?? canvas.dimensions?.size ?? 100;
    const widthPx = movedToken.w ?? (movedToken.document.width * gridSize);
    const heightPx = movedToken.h ?? (movedToken.document.height * gridSize);
    const toCenter = (pos) => {
        const w = pos?.width !== undefined ? pos.width * gridSize : widthPx;
        const h = pos?.height !== undefined ? pos.height * gridSize : heightPx;
        return { x: (pos?.x ?? 0) + w / 2, y: (pos?.y ?? 0) + h / 2 };
    };

    const origin = toCenter(movement?.origin);
    const destination = toCenter(movement?.destination);
    const waypoints = passedWaypoints.length >= 2 ? passedWaypoints.map(toCenter) : [origin, destination];

    let distance = 0;
    for (let i = 1; i < waypoints.length; i++) {
        distance += Math.hypot(waypoints[i].x - waypoints[i - 1].x, waypoints[i].y - waypoints[i - 1].y);
    }
    if (distance < 1) return null;

    let travelTime = 0;
    const explicitDuration = operation?.animation?.duration;
    if (Number.isFinite(explicitDuration) && explicitDuration >= 0) {
        travelTime = explicitDuration;
    } else {
        const animName = movedToken.movementAnimationName ?? movedToken.animationName;
        const animCtx = animName ? movedToken.animationContexts?.get?.(animName) : null;
        if (animCtx) {
            const currentRemaining = Math.max(0, (animCtx.duration ?? 0) - (animCtx.time ?? 0));
            const chained = Array.isArray(animCtx.chain)
                ? animCtx.chain.reduce((sum, link) => sum + (link?.options?.duration ?? 0), 0)
                : 0;
            travelTime = currentRemaining + chained;
        }
        if (travelTime <= 0) {
            const defaultSpeed = CONFIG?.Token?.movement?.defaultSpeed ?? 6;
            const tokenSpeed = operation?.animation?.movementSpeed
                ?? movedToken._getAnimationMovementSpeed?.(operation?.animation ?? {})
                ?? defaultSpeed;
            const speedPxPerMs = (tokenSpeed * gridSize) / 1000;
            travelTime = speedPxPerMs > 0 ? distance / speedPxPerMs : 0;
        }
    }
    if (travelTime <= 0) return null;

    const dx = origin.x - destination.x;
    const dy = origin.y - destination.y;
    return { dx, dy, distance, travelTime };
}

function isAuthoritativeClient(user) {
    const initiatingUserId = user?.id ?? (user && String(user) === user ? user : null);
    if (initiatingUserId) return initiatingUserId === game.user.id;
    const users = game.users;
    if (users?.activeGM?.id) return users.activeGM.id === game.user.id;
    const userList = Array.isArray(users) ? users : Array.from(users?.values?.() ?? users?.contents ?? []);
    const activeGms = userList
        .filter((u) => Boolean(u?.isGM && u?.active && u?.id))
        .sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (activeGms[0]?.id) return activeGms[0].id === game.user.id;
    return Boolean(game.user.isGM);
}

if (tokenMovement) {
    await tokenMovement.start(token, 'grapple', { id, follow, targetUuid });
} else {
    let lastMovementId = null;

    const moveHookId = Hooks.on('moveToken', async (document, movement, operation, user) => {
        if (!document || document.id !== tokenId) return;
        if (!isAuthoritativeClient(user)) return;

        const movementId = movement?.id ?? null;
        if (movementId && movementId === lastMovementId) return;
        if (movementId) lastMovementId = movementId;

        const movedToken = document.object;
        if (!movedToken) return;

        const metrics = computeMovementMetrics(movedToken, movement, operation);
        if (!metrics) return;

        const targetDoc = foundry.utils.fromUuidSync?.(targetUuid) ?? await foundry.utils.fromUuid(targetUuid);
        const grappledTarget = targetDoc?.object;
        if (!grappledTarget) return;

        const { dx, dy, travelTime } = metrics;
        const repetitions = Math.max(1, Math.floor(travelTime / 100));

        let travelSeq = new Sequence();

        if (follow) {
            travelSeq = travelSeq
                .animation()
                    .on(grappledTarget)
                    .moveTowards({ x: grappledTarget.x - dx, y: grappledTarget.y - dy })
                    .duration(travelTime);
        }

        travelSeq
            .effect()
                .name(label)
                .file(closest('eskie.smoke.03.tan'))
                .atLocation(grappledTarget, { randomOffset: 0.25, gridUnits: true })
                .scaleToObject(1, { considerTokenScale: true })
                .opacity(0.6)
                .belowTokens()
                .randomRotation()
                .repeats(repetitions, 100, 100)
                .playbackRate(1.35)
                .zIndex(1)

            .effect()
                .delay(50)
                .name(label)
                .file(closest('eskie.smoke.03.tan'))
                .atLocation(grappledTarget, { randomOffset: 0.75, gridUnits: true })
                .scaleToObject(0.8, { considerTokenScale: true })
                .opacity(0.6)
                .belowTokens()
                .randomRotation()
                .repeats(repetitions, 100, 100)
                .playbackRate(1.35)
                .zIndex(1)

            .effect()
                .delay(50)
                .name(label)
                .file(closest('eskie.sound.roar.02'))
                .attachTo(grappledTarget)
                .scaleToObject(2)
                .randomRotation()
                .belowTokens()
                .repeats(Math.max(0, repetitions / 4 - 1), 200, 200)
                .zIndex(1.1)

            .wait(Math.max(travelTime - 250, 250))

            .thenDo(async () => {
                Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
            })
            .play();
    });

    const deleteHookId = Hooks.on('deleteToken', (document) => {
        if (document?.id === tokenId || document?.uuid === targetUuid) unregisterMovementHooks(label);
    });

    game._eskieMovementHooks.set(label, { moveHookId, deleteHookId });
}

const sequence = new Sequence();

// Spectral hand tether attached between grappler and target
sequence.effect()
    .name(label)
    .file(closest('eskie.objects.biological.hand.spectral_hand.ranged.01.generic.latch.blue.05ft'))
    .attachTo(token)
    .stretchTo(target, { attachTo: true, offset: { x: 0.5 }, gridUnits: true, local: true })
    .spriteOffset({ x: -0.1 }, { gridUnits: true })
    .spriteScale(3)
    .persist()
    .timeRange(1000, 1500)
    .filter('ColorMatrix', { hue: 75 });

// Wrestling impact smoke at target location
sequence.effect()
    .file(closest('eskie.smoke.03.tan'))
    .attachTo(target, { bindAlpha: false, bindRotation: false })
    .scaleToObject(1.75, { considerTokenScale: true })
    .belowTokens()
    .opacity(0.6)
    .waitUntilFinished();

await sequence.play();

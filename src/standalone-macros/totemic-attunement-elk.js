// Standalone Macro: Totemic Attunement - Elk
// Last Updated: 1/27/2025
// Author: .eskie
// Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) {
    return ui.notifications.error("The 'Elk Totemic Attunement' macro requires the 'Sequencer' module to be installed and active!");
}

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select your Barbarian token!');

const target = game.user.targets.first();

const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;
const tokenMovement = game.modules.get('eskie-macros')?.api?.util?.tokenMovement ?? null;

const id = 'Elk Totemic Attunement';
const color = 'red';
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

const activeEffects = Sequencer.EffectManager.getEffects({ name: label, object: token }) ?? [];
const hadHook = unregisterMovementHooks(label);
const hadModuleTracking = Boolean(tokenMovement?.isActive?.(token, id));
if (activeEffects.length > 0 || hadHook || hadModuleTracking) {
    if (tokenMovement) await tokenMovement.stop(token, id);
    Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
    Sequencer.EffectManager.endEffects({ name: label, object: token });
    Sequencer.EffectManager.endEffects({ name: label });
    return ui.notifications.info('Ended Elk Totemic Attunement.');
}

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

    return { distance, travelTime };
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
    await tokenMovement.start(token, 'elkCharge', { id, color });
} else {
    let lastMovementId = null;

    const moveHookId = Hooks.on('moveToken', (document, movement, operation, user) => {
        if (!document || document.id !== tokenId) return;
        if (!isAuthoritativeClient(user)) return;

        const movementId = movement?.id ?? null;
        if (movementId && movementId === lastMovementId) return;
        if (movementId) lastMovementId = movementId;

        const movedToken = document.object;
        if (!movedToken) return;

        const metrics = computeMovementMetrics(movedToken, movement, operation);
        if (!metrics) return;

        const { travelTime } = metrics;
        const particleRepeats = Math.max(1, Math.round(travelTime / 100));

        new Sequence()
            .effect()
                .name(label)
                .file(closest('eskie.smoke.03.tan'))
                .atLocation(movedToken, { randomOffset: 0.25, gridUnits: true })
                .scaleToObject(1, { considerTokenScale: true })
                .opacity(0.6)
                .belowTokens()
                .randomRotation()
                .repeats(particleRepeats, 100, 100)
                .playbackRate(1.35)
                .zIndex(1)

            .effect()
                .delay(50)
                .name(label)
                .file(closest('eskie.smoke.03.tan'))
                .atLocation(movedToken, { randomOffset: 0.75, gridUnits: true })
                .scaleToObject(0.8, { considerTokenScale: true })
                .opacity(0.6)
                .belowTokens()
                .randomRotation()
                .repeats(Math.round(Math.max((travelTime - 50) / 100, 0)), 100, 100)
                .playbackRate(1.35)
                .zIndex(1)

            .effect()
                .delay(50)
                .name(label)
                .file(closest('eskie.sound.roar.02'))
                .attachTo(movedToken)
                .scaleToObject(3)
                .randomRotation()
                .belowTokens()
                .repeats(Math.round(Math.max((travelTime - 50) / 400 - 1, 0)), 400, 400)
                .zIndex(1.1)

            .wait(travelTime)

            .thenDo(async () => {
                Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
            })
            .play();
    });

    const deleteHookId = Hooks.on('deleteToken', (document) => {
        if (document?.id === tokenId) unregisterMovementHooks(label);
    });

    game._eskieMovementHooks.set(label, { moveHookId, deleteHookId });
}

const seq = new Sequence();

// Elk charge flower particle trailing surge around attacker
seq.effect()
    .file(closest('eskie.smoke.03.tan'))
    .attachTo(token, { bindAlpha: false, bindRotation: false })
    .scaleToObject(2)
    .opacity(0.6)
    .belowTokens();

seq.effect()
    .name(label)
    .file(closest(`eskie.nature.flower.particle.01.${color}`))
    .attachTo(token)
    .scaleToObject(1.5)
    .fadeIn(1000)
    .fadeOut(250)
    .persist()
    .zIndex(1);

// Optional Prone / Trample knock-down animation if targeting an enemy
if (target) {
    const targetRotation = target.document.rotation ?? 0;

    seq.effect()
        .copySprite(target)
        .spriteRotation(-targetRotation)
        .attachTo(target, { bindAlpha: false, bindRotation: false, local: false, ignoreMotion: true })
        .scaleToObject(0.9, { considerTokenScale: true })
        .zIndex(0.1)
        .belowTokens()
        .filter('ColorMatrix', { brightness: 0 })
        .filter('Blur', { blurX: 5, blurY: 10 })
        .opacity(0.65)
        .duration(1200);

    seq.effect()
        .delay(100)
        .file(closest(`eskie.damage.bludgeoning.01.${color}`))
        .attachTo(target, { bindAlpha: false, bindRotation: false, ignoreMotion: true })
        .scaleToObject(1.5)
        .opacity(1)
        .zIndex(1)
        .belowTokens()
        .animateProperty('spriteContainer', 'position.y', { from: 0, to: -0.5, duration: 500, ease: 'easeOutCubic', gridUnits: true })
        .filter('ColorMatrix', { saturate: 1 });

    seq.motion(target)
        .moveBy(
            [
                { v: { x: 0, y: 0 } },
                { v: { x: 0, y: -0.5 }, duration: 500, inEase: 'easeOutCubic' },
                { v: { x: 0, y: 0 }, duration: 250, inEase: 'easeOutCubic' },
            ],
            { gridUnits: true, delay: 100, return: false }
        )
        .rotateBy(90, {
            delay: 100,
            duration: 250,
            ease: 'easeOutCubic',
            return: false,
        })
        .persistUntilUpdate();

    seq.wait(700);

    seq.effect()
        .file(closest('eskie.smoke.03.tan'))
        .attachTo(target, { bindAlpha: false, bindRotation: false, ignoreMotion: true })
        .scaleToObject(2)
        .opacity(0.8)
        .belowTokens();

    seq.animation()
        .delay(300)
        .on(target)
        .rotate(targetRotation + 90);
}

await seq.play();

// Standalone Macro: Step of the Wind
// Original Author: .eskie
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) {
    return ui.notifications.error("The 'Step of the Wind' macro requires the 'Sequencer' module to be installed and active!");
}

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select your Monk token!');

const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;
const tokenMovement = game.modules.get('eskie-macros')?.api?.util?.tokenMovement ?? null;

const id = 'step-of-the-wind';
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
    return ui.notifications.info('Ended Step of the Wind.');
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

    const dx = origin.x - destination.x;
    const dy = origin.y - destination.y;
    const rotation = Math.atan2(dy, dx) * (180 / Math.PI);
    return { origin, destination, distance, rotation, travelTime };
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
    await tokenMovement.start(token, 'stepOfTheWind', { id });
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

        const { destination, rotation, travelTime } = metrics;
        const particleRepeats = Math.max(1, Math.round(travelTime / 250));
        const tokenWidth = movedToken.document.width ?? 1;

        new Sequence()
            .effect()
                .file(closest('eskie.smoke.01.white'))
                .atLocation(movedToken)
                .spriteRotation(rotation)
                .scaleToObject(1.75, { considerTokenScale: true })
                .belowTokens()

            .effect()
                .file(closest('eskie.nature.flower.particle.01.blue'))
                .atLocation(movedToken)
                .spriteRotation(rotation + 135)
                .scaleToObject(1.5)
                .playbackRate(2)
                .duration(1500)
                .fadeOut(500)
                .repeats(particleRepeats, 250, 250)
                .playIf(travelTime > 250)

            .effect()
                .name(`${label} - Trail`)
                .file(closest('eskie.trail.token.generic.01.white'))
                .attachTo(movedToken)
                .rotateTowards(destination, { attachTo: false })
                .scaleToObject(1.5, { considerTokenScale: true })
                .spriteOffset({ x: -(1.5 * tokenWidth) }, { gridUnits: true })
                .opacity(1)
                .persist()
                .timeRange(250, 750)
                .fadeOut(500, { ease: 'easeOutQuint' })
                .filter('ColorMatrix', { saturate: 3 })
                .playIf(travelTime > 250)

            .wait(Math.max(travelTime - 250, 250))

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

const sequence = new Sequence();

sequence
    .effect()
        .name(label)
        .file(closest('eskie.smoke.03.white'))
        .attachTo(token)
        .scaleToObject(2)
        .belowTokens()
        .opacity(0.8)

    .effect()
        .name(label)
        .file(closest('eskie.buff.one_shot.simple.blue'))
        .attachTo(token)
        .scaleToObject(1)
        .filter('ColorMatrix', { saturate: -1, brightness: 2 })
        .opacity(1)

    .wait(200)

    .effect()
        .name(label)
        .file(closest('jb2a.wind_stream.200.white'))
        .attachTo(token)
        .scaleToObject(1.15, { considerTokenScale: true })
        .fadeIn(500)
        .fadeOut(500)
        .mask()
        .playbackRate(1.5)
        .rotate(90)
        .persist()
        .opacity(0.5)

    .effect()
        .name(label)
        .file(closest('eskie.nature.flower.particle.01.blue'))
        .attachTo(token)
        .scaleToObject(1.5)
        .playbackRate(2)
        .fadeIn(1000)
        .fadeOut(250)
        .persist()
        .rotate(-45)
        .zIndex(1);

await sequence.play();

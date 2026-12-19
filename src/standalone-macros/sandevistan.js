// Standalone Macro: Sandevistan Cybernetic Speed Trail
// Original Author: EskieMoh#2969
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) {
    return ui.notifications.error("The 'Sandevistan' macro requires the 'Sequencer' module to be installed and active!");
}

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select your Cyberpunk / Monk token!');

const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;
const tokenMovement = game.modules.get('eskie-macros')?.api?.util?.tokenMovement ?? null;

const id = 'Sandevistan';
const msPerImage = 50;
const imageDuration = 2500;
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

// Toggle off if active
const activeEffects = Sequencer.EffectManager.getEffects({ name: label, object: token }) ?? [];
const hadHook = unregisterMovementHooks(label);
const hadModuleTracking = Boolean(tokenMovement?.isActive?.(token, id));
if (activeEffects.length > 0 || hadHook || hadModuleTracking) {
    if (tokenMovement) await tokenMovement.stop(token, id);
    Sequencer.EffectManager.endEffects({ name: label, object: token });
    Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
    if (game.modules.get('fxmaster')?.active) {
        FXMASTER.filters.switch('SandyfilterID', 'color', {
            color: { value: '#ffffff', apply: false },
        });
    }
    return ui.notifications.info('Deactivated Sandevistan overdrive system.');
}

const hslToHex = (h, s, l) => {
    l /= 100;
    const a = (s * Math.min(l, 1 - l)) / 100;
    const f = (n) => {
        const k = (n + h / 30) % 12;
        const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        let hex = Math.round(255 * color).toString(16);
        if (hex.length < 2) hex = `0${hex}`;
        return hex;
    };
    return `#${f(0)}${f(8)}${f(4)}`;
};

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

    return { origin, destination, distance, travelTime };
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
    await tokenMovement.start(token, 'sandevistan', { id, msPerImage, imageDuration });
} else {
    let hueIteration = 0;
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

        const repeats = msPerImage > 0 ? Math.max(1, Math.ceil(metrics.travelTime / msPerImage)) : 0;
        const tokenRotation = movedToken.document.rotation ?? 0;

        let seq = new Sequence();
        for (let i = 0; i < repeats; i++) {
            const hue = (15.5 * (i + hueIteration)) % 360;
            const color = hslToHex(hue, 100, 50);

            seq = seq.effect()
                .atLocation(movedToken)
                .name(`${label} - Trail`);
            if (imageDuration > 0) seq = seq.duration(imageDuration);
            else seq = seq.persist();
            seq = seq.delay(msPerImage * i)
                .copySprite(movedToken)
                .spriteRotation(-tokenRotation)
                .scaleToObject(1, { considerTokenScale: true })
                .belowTokens()
                .opacity(1)
                .tint(color)
                .extraEndDuration(500)
                .zIndex(0);
        }

        hueIteration += repeats;
        seq.play();
    });

    const deleteHookId = Hooks.on('deleteToken', (document) => {
        if (document?.id === tokenId) unregisterMovementHooks(label);
    });

    game._eskieMovementHooks.set(label, { moveHookId, deleteHookId });
}

const sequence = new Sequence();

sequence.thenDo(async () => {
    if (game.modules.get('fxmaster')?.active) {
        await FXMASTER.filters.switch('SandyfilterID', 'color', {
            color: { value: '#76feb1', apply: true },
            saturation: 0.9,
            contrast: 1.3,
            brightness: 1.1,
            gamma: 0.9,
            skipFading: true,
        });
    }
});

sequence.wait(1000);

sequence.effect()
    .name(label)
    .atLocation(token)
    .file(closest('jb2a.token_stage.round.green.02.02'))
    .scaleToObject(1.2)
    .filter('ColorMatrix', { hue: 50 })
    .playbackRate(2)
    .duration(3000)
    .attachTo(token)
    .aboveLighting()
    .persist()
    .zIndex(2);

sequence.effect()
    .delay(250)
    .name(label)
    .atLocation(token)
    .file(closest('jb2a.token_stage.round.green.02.02'))
    .scaleToObject(1.2)
    .filter('ColorMatrix', { hue: 25 })
    .filter('Blur', { blurX: 30, blurY: 0 })
    .aboveLighting()
    .attachTo(token)
    .duration(2750)
    .playbackRate(2)
    .persist()
    .zIndex(1);

await sequence.play();

// Standalone Macro: Guidance
// Original Author: .eskie
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) return ui.notifications.error("The 'Guidance' macro requires the 'Sequencer' module to be installed and active!");

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select a token!');

const targets = game.user.targets.size > 0 ? Array.from(game.user.targets) : [token];
const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;

const id = 'Guidance';

// Toggle off active persistent Guidance effects on targeted tokens
const activeTargets = targets.filter((target) => {
    const label = `${target.name} ${id}`;
    return (Sequencer.EffectManager.getEffects({ name: label, object: target }) ?? []).length > 0;
});
if (activeTargets.length > 0) {
    for (const target of activeTargets) {
        const label = `${target.name} ${id}`;
        await Sequencer.EffectManager.endEffects({ name: label, object: target });
    }
    return ui.notifications.info('Ended Guidance.');
}

const sequence = new Sequence();

// Pass 1: Divine casting sigil(s) extending concurrently from the caster toward all targets
for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    const castEffect = sequence.effect()
        .file(closest('eskie.casting.divine.01.side.one_shot.yellow'))
        .attachTo(token)
        .scaleToObject(1, { considerTokenScale: true });

    if (token !== target) {
        castEffect.rotateTowards(target);
    }

    castEffect.animateProperty('spriteContainer', 'position.x', { from: -0.5, to: 0.05, duration: 750, gridUnits: true, ease: 'easeOutSine' });
    if (i === targets.length - 1) {
        castEffect.waitUntilFinished(-750);
    }
}

// Pass 2: Apply Guidance buff pulse, spark, ward, and persistent shine concurrently to all targets
for (const target of targets) {
    const label = `${target.name} ${id}`;

    // Golden buff pulse around the guided target
    sequence.effect()
        .file(closest('eskie.buff.one_shot.simple.orange'))
        .attachTo(target, { bindRotation: false })
        .scaleToObject(1, { considerTokenScale: true })
        .playbackRate(1.5)
        .filter('ColorMatrix', { hue: 27 });

    // Radiant golden impact spark on target
    sequence.effect()
        .file(closest('jb2a.impact.002.yellow'))
        .attachTo(target)
        .scaleToObject(0.8, { considerTokenScale: true })
        .zIndex(2);

    // Transient star ward glyph settling on target
    sequence.effect()
        .name(label)
        .file(closest('jb2a.ward.star.yellow.01'))
        .attachTo(target)
        .scaleToObject(0.8, { considerTokenScale: true })
        .fadeIn(500)
        .fadeOut(500)
        .duration(1500);

    // Persistent golden shine signifying active Guidance
    sequence.effect()
        .name(label)
        .file(closest('eskie.environment.lighting.shine.01.gold'))
        .attachTo(target)
        .scaleToObject(1.8, { considerTokenScale: true })
        .fadeIn(1000)
        .fadeOut(500)
        .persist();
}

await sequence.play();

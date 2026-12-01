// Standalone Macro: Guiding Bolt
// Original Author: .eskie (EskieMoh#2969)
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) return ui.notifications.error("The 'Guiding Bolt' macro requires the 'Sequencer' module to be installed and active!");

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select a token!');

const targets = Array.from(game.user.targets);
if (targets.length === 0) return ui.notifications.warn('Please select at least one target!');

const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;

const id = 'Guiding Bolt';
const color = 'yellow';
const glowColor = '#ffe14d';

// Toggle off active persistent Guiding Bolt marks on targeted tokens
const activeTargets = targets.filter((target) => {
    const label = `${target.name} ${id}`;
    return Sequencer.EffectManager.getEffects({ name: label, object: target }).length > 0;
});

if (activeTargets.length > 0) {
    for (const target of activeTargets) {
        const label = `${target.name} ${id}`;
        await Sequencer.EffectManager.endEffects({ name: label, object: target });
    }
    return ui.notifications.info('Ended Guiding Bolt.');
}

// Launch independent sequences concurrently so every targeted bolt flies and impacts simultaneously
await Promise.all(targets.map((target) => {
    const label = `${target.name} ${id}`;
    const targetRotation = target.document.rotation ?? 0;
    const targetSeq = new Sequence();

    // Radiant projectile bolt streaking from caster to target
    targetSeq.effect()
        .file(closest(`jb2a.guiding_bolt.02.${color}`))
        .atLocation(token, { offset: { x: 0, y: 0 }, gridUnits: true })
        .stretchTo(target)
        .scale(0.75)
        .playbackRate(1)
        .waitUntilFinished(-2000);

    // Radiant impact explosion on the target
    targetSeq.effect()
        .file(closest(`eskie.damage.radiant.01.${color}`))
        .atLocation(target)
        .scaleToObject(1.75, { considerTokenScale: true })
        .zIndex(2)
        .randomRotation();

    // Translucent impact hit-vibration ghost overlay on target
    targetSeq.effect()
        .copySprite(target)
        .spriteRotation(-targetRotation)
        .attachTo(target)
        .scaleToObject(1, { considerTokenScale: true })
        .loopProperty('sprite', 'position.x', { from: -0.05, to: 0.05, duration: 50, pingPong: true, gridUnits: true })
        .opacity(0.5)
        .duration(1000)
        .fadeOut(250);

    // Persistent golden radiant shine on the marked target
    targetSeq.effect()
        .name(label)
        .file(closest('eskie.environment.lighting.shine.01.gold'))
        .attachTo(target)
        .scaleToObject(1.8, { considerTokenScale: true })
        .fadeIn(500)
        .fadeOut(500)
        .persist();

    // Persistent golden glow silhouette behind the marked target
    targetSeq.effect()
        .name(label)
        .copySprite(target)
        .spriteRotation(-targetRotation)
        .attachTo(target, { bindAlpha: false, bindVisibility: false })
        .belowTokens()
        .scaleToObject(1, { considerTokenScale: true })
        .filter('Glow', { color: glowColor, distance: 4, outerStrength: 4, innerStrength: 0, knockout: true })
        .fadeIn(500)
        .fadeOut(500)
        .persist()
        .zIndex(1);

    return targetSeq.play();
}));

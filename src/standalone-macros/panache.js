// Standalone Macro: Panache
// Original Author: .eskie
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) return ui.notifications.error("The 'Panache' macro requires the 'Sequencer' module to be installed and active!");

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select a token!');

const targets = Array.from(game.user.targets);
if (targets.length === 0) return ui.notifications.warn('Please select a target!');

const primaryTarget = targets[0];
const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;

// Set whether the target is hostile (true = Angry taunt, false = Love charm)
const hostile = true;
const id = 'Panache';

// Toggle off active persistent Panache effects/motions on targeted tokens
const activeTargets = targets.filter((target) => {
    const label = `${target.name} ${id}`;
    const activeEffects = Sequencer.EffectManager.getEffects({ name: label, object: target }) ?? [];
    const endedMotions = Sequencer.MotionManager.endMotions(target, { name: label });
    return activeEffects.length > 0 || endedMotions > 0;
});
if (activeTargets.length > 0) {
    for (const target of activeTargets) {
        const label = `${target.name} ${id}`;
        await Sequencer.EffectManager.endEffects({ name: label, object: target });
    }
    return ui.notifications.info('Ended Panache.');
}

const tokenWidth = token.document.width ?? 1;
const offsetX = tokenWidth * 0.75;

const sequence = new Sequence();

// Caster physical flourish sigil aimed at primary target
sequence.effect()
    .file(closest('eskie.casting.physical.02.center.one_shot.yellow'))
    .attachTo(token)
    .rotateTowards(primaryTarget, { attachTo: true })
    .scaleToObject(1, { considerTokenScale: true })
    .spriteOffset({ x: 0.9 * tokenWidth - offsetX }, { gridUnits: true })
    .zIndex(2);

sequence.wait(250);

// Paired swashbuckling blade flourishes
sequence.effect()
    .file(closest('eskie.attack.melee.generic.01.slashing.medium.yellow.slow.03'))
    .attachTo(token)
    .rotateTowards(primaryTarget, { attachTo: true })
    .scaleToObject(1.5, { considerTokenScale: true })
    .playbackRate(1.5)
    .spriteOffset({ x: 0.05 - offsetX }, { gridUnits: true })
    .zIndex(1);

sequence.effect()
    .delay(250)
    .file(closest('eskie.attack.melee.generic.01.slashing.medium.yellow.fast.03'))
    .attachTo(token)
    .rotateTowards(primaryTarget, { attachTo: true })
    .scaleToObject(1.5, { considerTokenScale: true })
    .playbackRate(1.5)
    .belowTokens()
    .spriteOffset({ x: -0.1 - offsetX }, { gridUnits: true })
    .spriteRotation(180)
    .zIndex(1);

// Rising crimson rose petals surrounding the swashbuckler
sequence.effect()
    .file(closest('eskie.nature.flower.particle.01.red'))
    .attachTo(token)
    .scaleToObject(1.5, { considerTokenScale: true })
    .fadeIn(250, { ease: 'easeOutQuint' })
    .fadeOut(1000, { ease: 'easeOutSine' })
    .playbackRate(1.75)
    .animateProperty('spriteContainer', 'position.y', { from: 0, to: -0.25, duration: 1000, gridUnits: true, ease: 'easeOutSine' })
    .duration(2500);

sequence.wait(250);

// Play target reactions concurrently across all targeted creatures
for (const target of targets) {
    const label = `${target.name} ${id}`;
    const targetWidth = target.document.width ?? 1;

    if (hostile) {
        // Hostile taunt reaction
        sequence.effect()
            .file(closest('eskie.lightning.02.purple'))
            .attachTo(target, { bindRotation: false })
            .scaleToObject(0.75, { considerTokenScale: true })
            .spriteScale({ x: 1, y: 0.5 })
            .tint('#db0f0f')
            .spriteOffset({ x: -0.3 * targetWidth, y: -0.4 * targetWidth }, { gridUnits: true })
            .mirrorX()
            .spriteRotation(25);

        sequence.motion(target)
            .delay(400)
            .noise({ strength: { x: 10, y: 4 }, frequency: 50, duration: 300, rotationStrength: 3 })
            .oscillate({
                period: 600,
                waveform: 'sine',
                scale: { baseline: 1.0, amplitude: 0.05 },
                duration: 300,
            })
            .repeats(2, 300, 300);

        sequence.effect()
            .delay(400)
            .name(label)
            .file(closest('eskie.emote.angry.02'))
            .attachTo(target, { offset: { x: 0.3 * targetWidth, y: -0.3 * targetWidth }, gridUnits: true })
            .scaleToObject(0.8, { considerTokenScale: true })
            .rotate(-25)
            .scaleIn(0, 300, { ease: 'easeOutBack' })
            .scaleOut(0, 300, { ease: 'easeOutCubic' })
            .persist();
    } else {
        // Non-hostile charm reaction
        sequence.effect()
            .file(closest('eskie.lightning.02.purple'))
            .attachTo(target, { bindRotation: false })
            .scaleToObject(0.75, { considerTokenScale: true })
            .spriteScale({ x: 1, y: 0.5 })
            .tint('#ff7070')
            .spriteOffset({ x: -0.3 * targetWidth, y: -0.4 * targetWidth }, { gridUnits: true })
            .mirrorX()
            .spriteRotation(25);

        sequence.motion(target)
            .delay(400)
            .moveBy({ y: -0.05 }, { gridUnits: true, duration: 150, ease: 'easeOutCubic' })
            .repeats(2, 300, 300);

        sequence.effect()
            .name(label)
            .file(closest('eskie.emote.love.01'))
            .attachTo(target, { offset: { x: 0, y: -0.3 * targetWidth }, gridUnits: true })
            .scaleToObject(1, { considerTokenScale: true })
            .fadeIn(500)
            .fadeOut(500)
            .persist();
    }
}

await sequence.play();

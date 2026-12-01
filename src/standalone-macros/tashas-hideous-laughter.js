// Standalone Macro: Tasha's Hideous Laughter
// Original Author: .eskie
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) return ui.notifications.error("The 'Tasha's Hideous Laughter' macro requires the 'Sequencer' module to be installed and active!");

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select a token!');

const targets = Array.from(game.user.targets);
if (targets.length === 0) return ui.notifications.warn('Please select a target!');

const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;

const MODULE_ID = 'eskie-macros';
const id = 'Hideous Laughter';
const proneRotation = 70;

// Toggle off active persistent Hideous Laughter effects and motions on targeted tokens
const activeTargets = targets.filter((target) => {
    const label = `${target.name} ${id}`;
    const activeEffects = Sequencer.EffectManager.getEffects({ name: label, object: target }) ?? [];
    const endedMotions = Sequencer.MotionManager.endMotions(target, { name: label });
    return activeEffects.length > 0 || endedMotions > 0;
});
if (activeTargets.length > 0) {
    const restoreSeq = new Sequence();
    for (const target of activeTargets) {
        const label = `${target.name} ${id}`;
        await Sequencer.EffectManager.endEffects({ name: label, object: target });

        const savedRotation = target.document.getFlag?.(MODULE_ID, 'hideousLaughterRotation');
        const restoreAngle = savedRotation ?? 0;
        if (savedRotation !== undefined && target.document.unsetFlag) {
            await target.document.unsetFlag(MODULE_ID, 'hideousLaughterRotation');
        }

        restoreSeq.animation()
            .on(target)
            .rotate(restoreAngle);
    }
    await restoreSeq.play();
    return ui.notifications.info(`Ended ${id}.`);
}

const sequence = new Sequence();

// Apply laughter cast, hop, and persistent rolling motion concurrently across all targets
for (const target of targets) {
    const label = `${target.name} ${id}`;
    const targetRotation = target.document.rotation ?? 0;

    // Golden-shifted swirling ribbon and twinkling stars engulfing the target
    sequence.effect()
        .file(closest('eskie.aura.token.ribbon.02.teal'))
        .attachTo(target, { bindAlpha: false, bindRotation: false })
        .scaleToObject(1.55, { considerTokenScale: true })
        .filter('ColorMatrix', { brightness: 1.5, hue: 220 })
        .opacity(0.75)
        .zIndex(1.1)
        .duration(950);

    sequence.effect()
        .file(closest('eskie.star.twinkling_star.01.yellowwhite'))
        .attachTo(target, { bindAlpha: false, bindRotation: false })
        .scaleToObject(1.55, { considerTokenScale: true })
        .zIndex(1);

    // Caster arcane spell sigil aimed at the target
    sequence.effect()
        .file(closest('eskie.casting.arcane.01.side.one_shot.yellow'))
        .attachTo(token)
        .rotateTowards(target)
        .scaleToObject(1.25, { considerTokenScale: true })
        .spriteOffset({ x: -0.15 }, { gridUnits: true });

    // Impact burst as the target tumbles onto the ground
    sequence.effect()
        .delay(750)
        .file(closest('jb2a.impact.002.yellow'))
        .attachTo(target, { bindAlpha: false })
        .scaleToObject(1.75, { considerTokenScale: true });

    // Ground drop-shadow anchored beneath the leaping target via ignoreMotion: true
    sequence.effect()
        .copySprite(target)
        .spriteRotation(-targetRotation)
        .atLocation(target, { ignoreMotion: true })
        .scaleToObject(0.9, { considerTokenScale: true })
        .duration(1000)
        .opacity(0.75)
        .filter('ColorMatrix', { brightness: 0, saturate: -1 })
        .filter('Blur', { blurX: 10, blurY: 10 })
        .belowTokens();

    // Center-invariant upward hop and wobbly roll before collapsing prone
    sequence.motion(target)
        .moveBy({ y: -0.1 }, { gridUnits: true, duration: 750, ease: 'easeOutCubic', returnDuration: 250, easeOut: 'easeOutCubic' })
        .oscillate({
            period: 2000,
            waveform: 'sine',
            rotation: { amplitude: 20 },
            duration: 1000,
        });

    // Save original rotation before tipping target prone so toggle-off restores it cleanly
    sequence.thenDo(async () => {
        if (target.document.setFlag && target.document.getFlag?.(MODULE_ID, 'hideousLaughterRotation') === undefined) {
            await target.document.setFlag(MODULE_ID, 'hideousLaughterRotation', targetRotation);
        }
    });

    // Tip target sideways onto the ground laughing
    sequence.animation()
        .delay(750)
        .on(target)
        .rotate(proneRotation);

    // Persistent convulsive rolling laughter oscillation on the prone target
    sequence.motion(target)
        .name(label)
        .delay(900)
        .oscillate({
            period: 500,
            waveform: 'sine',
            x: { amplitude: 20 },
            rotation: { amplitude: 35 },
        })
        .persist();

    // Persistent laughing emote floating next to the target
    sequence.effect()
        .delay(750)
        .name(label)
        .file(closest('eskie.emote.laugh.02.yellow'))
        .attachTo(target, { offset: { x: 0.5, y: -0.25 }, gridUnits: true, bindAlpha: false, bindRotation: false })
        .scaleToObject(0.75, { considerTokenScale: true })
        .scaleIn(0, 500, { ease: 'easeOutCubic' })
        .zIndex(2)
        .persist();
}

await sequence.play();

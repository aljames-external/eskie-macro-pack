// Standalone Macro: Toll the Dead
// Original Author: .eskie
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) return ui.notifications.error("The 'Toll the Dead' macro requires the 'Sequencer' module to be installed and active!");

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select a token!');

const targets = Array.from(game.user.targets);
if (targets.length === 0) return ui.notifications.warn('Please select a target!');

const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;
const hasBlfx = Boolean(
    game.modules.get('boss-loot-assets-premium')?.active ||
    game.modules.get('boss-loot-assets-free')?.active
);

const sequence = new Sequence();

// Pass 1: Necrotic-shifted divine casting sigil(s) extending concurrently from caster toward all targets
for (let i = 0; i < targets.length; i++) {
    const castEffect = sequence.effect()
        .file(closest('eskie.casting.divine.01.side.one_shot.green'))
        .attachTo(token)
        .scaleToObject(1, { considerTokenScale: true })
        .rotateTowards(targets[i])
        .filter('ColorMatrix', { hue: 75 });

    if (i === targets.length - 1) {
        castEffect.waitUntilFinished(-750);
    }
}

// Pass 2: Spawn tolling bell and sonic shockwave concurrently above all targets
for (const target of targets) {
    // Tolling ghostly bell above the target (optional BLFX asset pack guarded cleanly)
    if (hasBlfx) {
        sequence.effect()
            .file(closest('blfx.misc.audio_animation.bell_alarm.1.loop_fast.color2'))
            .attachTo(target, { bindRotation: false })
            .scaleToObject(1, { considerTokenScale: true })
            .spriteOffset({ x: 0, y: -0.55 }, { gridUnits: true })
            .zIndex(3)
            .fadeIn(500)
            .duration(2000)
            .animateProperty('spriteContainer', 'position.y', { from: -0.25, to: 0, duration: 500, gridUnits: true, ease: 'easeOutCubic' })
            .filter('ColorMatrix', { hue: -100 })
            .fadeOut(500);
    }

    // Sonic shockwave rippling outward from the tolling bell
    sequence.effect()
        .delay(400)
        .file(closest('jb2a.toll_the_dead.blue.shockwave'))
        .attachTo(target, { bindRotation: false })
        .scaleToObject(1, { considerTokenScale: true })
        .spriteOffset({ x: 0, y: -0.55 }, { gridUnits: true })
        .zIndex(2.5)
        .fadeIn(500)
        .filter('ColorMatrix', { hue: -75 })
        .fadeOut(500)
        .opacity(0.8);
}

sequence.wait(500);

// Pass 3: Trigger necrotic damage flash and hit vibration concurrently on all targets
for (const target of targets) {
    const targetRotation = target.document.rotation ?? 0;

    // Necrotic damage flash centered on the target
    sequence.effect()
        .file(closest('eskie.damage.necrotic.01.teal'))
        .atLocation(target)
        .scaleToObject(1.5, { considerTokenScale: true })
        .zIndex(2);

    // Translucent impact hit-vibration ghost overlay on target
    sequence.effect()
        .copySprite(target)
        .spriteRotation(-targetRotation)
        .attachTo(target)
        .scaleToObject(1, { considerTokenScale: true })
        .loopProperty('sprite', 'position.x', { from: -0.05, to: 0.05, duration: 50, pingPong: true, gridUnits: true })
        .opacity(0.5)
        .duration(1000)
        .fadeOut(250);
}

await sequence.play();

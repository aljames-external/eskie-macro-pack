// Standalone Macro: Sacred Flame
// Original Author: .eskie
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) return ui.notifications.error("The 'Sacred Flame' macro requires the 'Sequencer' module to be installed and active!");

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select a token!');

const targets = Array.from(game.user.targets);
if (targets.length === 0) return ui.notifications.warn('Please select a target!');

const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;

const sequence = new Sequence();

// Pass 1: Divine casting sigil(s) extending concurrently from caster toward all targets
for (let i = 0; i < targets.length; i++) {
    const castEffect = sequence.effect()
        .file(closest('eskie.casting.divine.01.side.one_shot.yellow'))
        .attachTo(token)
        .scaleToObject(1, { considerTokenScale: true })
        .rotateTowards(targets[i]);

    if (i === targets.length - 1) {
        castEffect.waitUntilFinished(-750);
    }
}

// Pass 2: Strike all targets concurrently with sacred flame pillars
for (const target of targets) {
    const targetRotation = target.document.rotation ?? 0;

    // Descending radiant pillar lance striking from above the target
    sequence.effect()
        .file(closest('eskie.attack.ranged.arrow.01.physical.heavy.yellow.normal'))
        .atLocation(target, { offset: { y: -0.75 }, gridUnits: true })
        .stretchTo(target)
        .opacity(0.6)
        .filter('ColorMatrix', { brightness: 1.5, saturate: -0.4 })
        .zIndex(1)
        .fadeIn(250);

    // Narrow divine god-ray column engulfing the target
    sequence.effect()
        .file(closest('eskie.environment.lighting.god_ray.01.yellow'))
        .atLocation(target)
        .scaleToObject(3, { considerTokenScale: true })
        .fadeIn(250)
        .fadeOut(750)
        .zIndex(0)
        .duration(1000)
        .spriteScale({ x: 0.4, y: 1 })
        .spriteOffset({ x: 0, y: -0.1 }, { gridUnits: true });

    // Radiant damage flash on target
    sequence.effect()
        .file(closest('eskie.damage.radiant.01.yellow'))
        .atLocation(target)
        .scaleToObject(1.5, { considerTokenScale: true })
        .zIndex(2)
        .randomRotation();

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

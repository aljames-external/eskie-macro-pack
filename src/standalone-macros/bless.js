// Standalone Macro: Bless
// Original Author: .eskie (EskieMoh#2969)
// Modular Conversion: bakanabaka

if (!game.modules.get('sequencer')?.active) return ui.notifications.error("The 'Bless' macro requires the 'Sequencer' module to be installed and active!");

const token = canvas.tokens.controlled[0];
if (!token) return ui.notifications.warn('Please select a token!');

const closest = (path) => game.modules.get('eskie-macros')?.api?.util?.closest?.(path) ?? path;

const id = 'bless';
const color = 'yellow';
const darkMap = true;
const persist = true;

const targets = game.user.targets.size > 0 ? Array.from(game.user.targets) : [token];

// Toggle off active persistent Bless effects on targeted tokens
const activeTargets = targets.filter((target) => {
    const label = `${id} - ${target.name}`;
    return Sequencer.EffectManager.getEffects({ name: label, object: target }).length > 0;
});

if (activeTargets.length > 0) {
    for (const target of activeTargets) {
        const label = `${id} - ${target.name}`;
        await Sequencer.EffectManager.endEffects({ name: label, object: target });
    }
    return ui.notifications.info('Ended Bless.');
}

const sequence = new Sequence();

// Darken the scene background while divine light descends on the caster
const bgSrc = canvas.scene?.background?.src;
if (darkMap && bgSrc) {
    const gridSize = canvas.grid.size;
    sequence.effect()
        .file(closest(bgSrc))
        .atLocation({ x: canvas.dimensions.width / 2, y: canvas.dimensions.height / 2 })
        .size({ width: canvas.scene.width / gridSize, height: canvas.scene.height / gridSize }, { gridUnits: true })
        .fadeIn(1000)
        .fadeOut(2500)
        .filter('ColorMatrix', { brightness: 0 })
        .belowTiles()
        .opacity(0.5)
        .spriteOffset({ x: -(canvas.scene.background.offsetX ?? 0), y: -(canvas.scene.background.offsetY ?? 0) });
}

// Divine casting sigil centered on the caster
sequence.effect()
    .file(closest(`eskie.casting.divine.01.center.one_shot.${color}`))
    .attachTo(token)
    .scaleToObject(1.25, { considerTokenScale: true });

// Overhead divine god ray column illuminating the caster
sequence.effect()
    .file(closest(`eskie.environment.lighting.god_ray.02.${color}`))
    .atLocation(token)
    .size(18, { gridUnits: true })
    .fadeIn(1000, { ease: 'easeInCubic' })
    .fadeOut(1500, { ease: 'easeInSine' })
    .opacity(0.8)
    .spriteOffset({ y: -3 }, { gridUnits: true })
    .aboveLighting()
    .duration(2500);

// Pass 1: Play radiant Bless intro concurrently on all targets
for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    const intro = sequence.effect()
        .file(closest(`jb2a.bless.200px.intro.${color}`))
        .attachTo(target)
        .scaleToObject(1.65, { considerTokenScale: true })
        .startTime(500)
        .belowTokens();

    if (persist && i === targets.length - 1) {
        intro.waitUntilFinished(-500);
    }
}

// Pass 2: Transition all targets concurrently into persistent Bless loops
if (persist) {
    for (const target of targets) {
        const label = `${id} - ${target.name}`;
        sequence.effect()
            .name(label)
            .file(closest(`jb2a.bless.200px.loop.${color}`))
            .attachTo(target)
            .scaleToObject(1.65, { considerTokenScale: true })
            .belowTokens()
            .fadeIn(500)
            .fadeOut(500)
            .persist();
    }
}

await sequence.play();

// Original Author: .eskie (EskieMoh#2969)
// Modular Conversion: bakanabaka

import { closest } from '../../../lib/filemanager.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';
import { normalizeTargets, resolveStopArguments, TargetInput } from '../../utils/targets.js';

export interface GuidingBoltConfig {
    id?: string;
    color?: string;
    glowColor?: string;
    sound?: SoundConfig;
    [key: string]: unknown;
}

const DEFAULT_CONFIG: GuidingBoltConfig = {
    id: 'Guiding Bolt',
    color: 'yellow',
    glowColor: '#ffe14d',
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function _addPersistentMark(sequence: Sequence, target: Token, label: string, glowColor: string): void {
    const targetRotation = adapter.getTokenRotation(target);

    // Persistent golden radiant shine on the marked target
    sequence.effect()
        .name(label)
        .file(closest('eskie.environment.lighting.shine.01.gold'))
        .attachTo(target)
        .scaleToObject(1.8, { considerTokenScale: true })
        .fadeIn(500)
        .fadeOut(500)
        .persist();

    // Persistent golden glow silhouette behind the marked target (kept on copySprite for PIXI Glow filter)
    sequence.effect()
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
}

function _addImpactAndMark(sequence: Sequence, target: Token, label: string, color: string, glowColor: string): void {
    const targetRotation = adapter.getTokenRotation(target);

    // Radiant impact explosion on the target
    sequence.effect()
        .file(closest(`eskie.damage.radiant.01.${color}`))
        .atLocation(target)
        .scaleToObject(1.75, { considerTokenScale: true })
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

    _addPersistentMark(sequence, target, label, glowColor);
}

async function create(token: Token, targets: TargetInput, config: GuidingBoltConfig = {}): Promise<Sequence | null> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { id, color, glowColor, sound } = mConfig;

    const targetList = normalizeTargets(targets);
    if (targetList.length === 0) return null;

    const sequence = new Sequence();
    applySound(sequence, sound);

    // Pass 1: Launch radiant bolts concurrently toward all targets
    for (let i = 0; i < targetList.length; i++) {
        const bolt = sequence.effect()
            .file(closest(`jb2a.guiding_bolt.02.${color}`))
            .atLocation(token, { offset: { x: 0, y: 0 }, gridUnits: true })
            .stretchTo(targetList[i])
            .scale(0.75)
            .playbackRate(1);

        if (i === targetList.length - 1) {
            bolt.waitUntilFinished(-2000);
        }
    }

    // Pass 2: Trigger radiant impact, hit vibration, and persistent luminous mark concurrently on all targets
    for (const target of targetList) {
        _addImpactAndMark(sequence, target, `${target.name} ${id}`, color, glowColor);
    }

    return sequence;
}

async function play(token: Token, targets: TargetInput, config: GuidingBoltConfig = {}): Promise<any> {
    const sequence = await create(token, targets, config);
    if (sequence) return sequence.play();
}

async function createEffect(target: Token, config: GuidingBoltConfig = {}): Promise<Sequence> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { id, glowColor, sound } = mConfig;
    const label = `${target.name} ${id}`;

    const sequence = new Sequence();
    applySound(sequence, sound);
    _addPersistentMark(sequence, target, label, glowColor);

    return sequence;
}

async function playEffect(target: Token, config: GuidingBoltConfig = {}): Promise<any> {
    const sequence = await createEffect(target, config);
    if (sequence) return sequence.play();
}

async function stopTarget(target: Token, config: GuidingBoltConfig = {}): Promise<void> {
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, config);
    await Sequencer.EffectManager.endEffects({ name: `${target.name} ${id}`, object: target });
}

async function stop(
    targetsOrToken?: TargetInput,
    maybeTargetsOrConfig?: TargetInput | GuidingBoltConfig,
    maybeConfig: GuidingBoltConfig = {}
): Promise<void> {
    const { targets: targetList, config } = resolveStopArguments<GuidingBoltConfig>(targetsOrToken, maybeTargetsOrConfig, maybeConfig);
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, config);

    if (targetList.length === 0) {
        await Sequencer.EffectManager.endEffects({ name: `* ${id}` });
        return;
    }

    for (const target of targetList) {
        await stopTarget(target, config);
    }
}

export const guidingBolt = {
    create,
    play,
    stop,
    effect: {
        create: createEffect,
        play: playEffect,
        stop: stopTarget,
        default_config: DEFAULT_CONFIG,
    },
    default_config: DEFAULT_CONFIG,
};

adapter.autorec.register('guidingBolt', 'ranged-target', 'eskie.effect.guidingBolt', DEFAULT_CONFIG, '0.0.1', 'Guiding Bolt');
adapter.autorec.register('guidingBolt', 'effect', 'eskie.effect.guidingBolt.effect', DEFAULT_CONFIG, '0.0.1', 'Guiding Bolt');
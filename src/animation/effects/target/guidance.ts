// Original Author: .eskie
// Modular Conversion: bakanabaka

import { closest } from '../../../lib/filemanager.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';
import { normalizeTargets, resolveStopArguments, TargetInput } from '../../utils/targets.js';

export interface GuidanceConfig {
    id?: string;
    sound?: SoundConfig;
    [key: string]: unknown;
}

const DEFAULT_CONFIG: GuidanceConfig = {
    id: 'Guidance',
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function _addTargetGuidanceEffects(sequence: Sequence, target: Token, label: string): void {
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

async function create(token: Token, targets: TargetInput, config: GuidanceConfig = {}): Promise<Sequence | null> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { id, sound } = mConfig;

    const targetList = normalizeTargets(targets);
    if (targetList.length === 0) return null;

    const sequence = new Sequence();
    applySound(sequence, sound);

    // Pass 1: Play divine casting sigil(s) concurrently; pause once on the final cast before applying buffs
    for (let i = 0; i < targetList.length; i++) {
        const target = targetList[i];
        const castEffect = sequence.effect()
            .file(closest('eskie.casting.divine.01.side.one_shot.yellow'))
            .attachTo(token)
            .scaleToObject(1, { considerTokenScale: true });

        if (token !== target) {
            castEffect.rotateTowards(target);
        }

        castEffect.animateProperty('spriteContainer', 'position.x', { from: -0.5, to: 0.05, duration: 750, gridUnits: true, ease: 'easeOutSine' });
        if (i === targetList.length - 1) {
            castEffect.waitUntilFinished(-750);
        }
    }

    // Pass 2: Apply Guidance effects concurrently to all targets
    for (const target of targetList) {
        _addTargetGuidanceEffects(sequence, target, `${target.name} ${id}`);
    }

    return sequence;
}

async function play(token: Token, targets: TargetInput, config: GuidanceConfig = {}): Promise<any> {
    const sequence = await create(token, targets, config);
    if (sequence) return sequence.play();
}

async function createEffect(target: Token, config: GuidanceConfig = {}): Promise<Sequence> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { id, sound } = mConfig;
    const label = `${target.name} ${id}`;

    const sequence = new Sequence();
    applySound(sequence, sound);
    _addTargetGuidanceEffects(sequence, target, label);

    return sequence;
}

async function playEffect(target: Token, config: GuidanceConfig = {}): Promise<any> {
    const sequence = await createEffect(target, config);
    if (sequence) return sequence.play();
}

async function stopTarget(target: Token, config: GuidanceConfig = {}): Promise<void> {
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, config);
    await Sequencer.EffectManager.endEffects({ name: `${target.name} ${id}`, object: target });
}

async function stop(
    targetsOrToken?: TargetInput,
    maybeTargetsOrConfig?: TargetInput | GuidanceConfig,
    maybeConfig: GuidanceConfig = {}
): Promise<void> {
    const { targets: targetList, config } = resolveStopArguments<GuidanceConfig>(targetsOrToken, maybeTargetsOrConfig, maybeConfig);
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, config);

    if (targetList.length === 0) {
        await Sequencer.EffectManager.endEffects({ name: `* ${id}` });
        return;
    }

    for (const target of targetList) {
        await stopTarget(target, config);
    }
}

export const guidance = {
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

adapter.autorec.register('guidance', 'ranged-target', 'eskie.effect.guidance', DEFAULT_CONFIG, '0.0.1', 'Guidance');
adapter.autorec.register('guidance', 'effect', 'eskie.effect.guidance.effect', DEFAULT_CONFIG, '0.0.1', 'Guidance');

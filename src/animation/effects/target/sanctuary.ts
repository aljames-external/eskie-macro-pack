// Original Author: .eskie (EskieMoh#2969)
// Modular Conversion: bakanabaka

import { closest } from '../../../lib/filemanager.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';
import { normalizeTargets, resolveStopArguments, TargetInput } from '../../utils/targets.js';

export interface SanctuaryConfig {
    id?: string;
    glowColor?: string;
    sound?: SoundConfig;
    [key: string]: unknown;
}

const DEFAULT_CONFIG: SanctuaryConfig = {
    id: 'Sanctuary',
    glowColor: '#ffffff',
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function _addSanctuaryAura(sequence: Sequence, target: Token, label: string, glowColor: string): void {
    const targetRotation = adapter.getTokenRotation(target);

    // Overhead white god ray illuminating the warded target
    sequence.effect()
        .name(label)
        .file(closest('eskie.environment.lighting.god_ray.02.white'))
        .attachTo(target, { bindRotation: false })
        .scaleToObject(3, { considerTokenScale: true })
        .fadeIn(1000, { ease: 'easeInCubic' })
        .fadeOut(1500, { ease: 'easeInSine' })
        .opacity(0.45)
        .spriteOffset({ y: -0.35 }, { gridUnits: true })
        .aboveLighting()
        .persist();

    // Desaturated luminous butterflies orbiting the warded target
    sequence.effect()
        .name(label)
        .file(closest('jb2a.butterflies.single.blue'))
        .attachTo(target, { bindRotation: false })
        .scaleToObject(1.5, { considerTokenScale: true })
        .fadeIn(1000, { ease: 'easeInCubic' })
        .fadeOut(1500, { ease: 'easeInSine' })
        .persist()
        .filter('ColorMatrix', { brightness: 1.35, saturate: -1 });

    // Desaturated protective ground ring underneath the warded target
    sequence.effect()
        .name(label)
        .file(closest('jb2a.bless.200px.loop.blue'))
        .attachTo(target)
        .scaleToObject(1.5, { considerTokenScale: true })
        .opacity(0.5)
        .fadeIn(1000, { ease: 'easeInCubic' })
        .fadeOut(1500, { ease: 'easeInSine' })
        .persist()
        .belowTokens()
        .filter('ColorMatrix', { brightness: 1.35, saturate: -1 });

    // Persistent white glow outline behind the warded target (kept on copySprite for PIXI Glow filter)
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

async function create(token: Token, targets: TargetInput, config: SanctuaryConfig = {}): Promise<Sequence | null> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { id, glowColor, sound } = mConfig;

    const targetList = normalizeTargets(targets);
    if (targetList.length === 0) return null;

    const sequence = new Sequence();
    applySound(sequence, sound);

    // Divine white casting sigil on the caster
    sequence.effect()
        .file(closest('eskie.casting.divine.01.center.one_shot.white'))
        .attachTo(token)
        .scaleToObject(1.25, { considerTokenScale: true });

    // Apply sanctuary ward concurrently to all targets
    for (const target of targetList) {
        _addSanctuaryAura(sequence, target, `${target.name} ${id}`, glowColor);
    }

    return sequence;
}

async function play(token: Token, targets: TargetInput, config: SanctuaryConfig = {}): Promise<any> {
    const sequence = await create(token, targets, config);
    if (sequence) return sequence.play();
}

async function createEffect(target: Token, config: SanctuaryConfig = {}): Promise<Sequence> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { id, glowColor, sound } = mConfig;
    const label = `${target.name} ${id}`;

    const sequence = new Sequence();
    applySound(sequence, sound);
    _addSanctuaryAura(sequence, target, label, glowColor);

    return sequence;
}

async function playEffect(target: Token, config: SanctuaryConfig = {}): Promise<any> {
    const sequence = await createEffect(target, config);
    if (sequence) return sequence.play();
}

async function stopTarget(target: Token, config: SanctuaryConfig = {}): Promise<void> {
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, config);
    await Sequencer.EffectManager.endEffects({ name: `${target.name} ${id}`, object: target });
}

async function stop(
    targetsOrToken?: TargetInput,
    maybeTargetsOrConfig?: TargetInput | SanctuaryConfig,
    maybeConfig: SanctuaryConfig = {}
): Promise<void> {
    const { targets: targetList, config } = resolveStopArguments<SanctuaryConfig>(targetsOrToken, maybeTargetsOrConfig, maybeConfig);
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, config);

    if (targetList.length === 0) {
        await Sequencer.EffectManager.endEffects({ name: `* ${id}` });
        return;
    }

    for (const target of targetList) {
        await stopTarget(target, config);
    }
}

export const sanctuary = {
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

adapter.autorec.register('sanctuary', 'ranged-target', 'eskie.effect.sanctuary', DEFAULT_CONFIG, '0.0.1', 'Sanctuary');
adapter.autorec.register('sanctuary', 'effect', 'eskie.effect.sanctuary.effect', DEFAULT_CONFIG, '0.0.1', 'Sanctuary');

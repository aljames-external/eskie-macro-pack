// Original Author: .eskie (EskieMoh#2969)
// Modular Conversion: bakanabaka

import { closest } from '../../../lib/filemanager.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';
import { normalizeTargets, TargetInput } from '../../utils/targets.js';

export interface ViciousMockeryConfig {
    id?: string;
    sound?: {
        cast?: SoundConfig;
        mock?: SoundConfig;
    };
    [key: string]: unknown;
}

const DEFAULT_CONFIG: ViciousMockeryConfig = {
    id: 'viciousMockery',
    sound: {
        cast: { ...DEFAULT_SOUND_CONFIG },
        mock: { ...DEFAULT_SOUND_CONFIG },
    },
};

function _addCastEffects(sequence: Sequence, token: Token): void {
    // Purple-tinted shout emote rising from the caster
    sequence.effect()
        .file(closest('eskie.emote.shout.01'))
        .atLocation(token)
        .scaleToObject(1.25, { considerTokenScale: true })
        .scaleIn(0, 500, { ease: 'easeOutCubic' })
        .filter('ColorMatrix', { hue: 210 })
        .spriteOffset({ x: 0.3, y: -0.3 }, { gridUnits: true })
        .animateProperty('spriteContainer', 'position.y', { from: 0, to: -0.1, duration: 500, gridUnits: true, ease: 'easeOutCubic' })
        .animateProperty('spriteContainer', 'position.x', { from: 0, to: 0.1, duration: 500, gridUnits: true, ease: 'easeOutCubic' })
        .fadeOut(500)
        .duration(500)
        .waitUntilFinished(-250);

    // Expanding purple soundwave beneath the caster
    sequence.effect()
        .file(closest('jb2a.soundwave.02.purple'))
        .atLocation(token)
        .scaleToObject(1.5, { considerTokenScale: true })
        .startTime(2000)
        .belowTokens();
}

function _addImpactEffects(sequence: Sequence, target: Token): void {
    const targetRotation = adapter.getTokenRotation(target);

    // Psychic damage burst attached to the target
    sequence.effect()
        .file(closest('eskie.damage.psychic.01.pink'))
        .attachTo(target)
        .scaleToObject(0.8, { considerTokenScale: true })
        .zIndex(0);

    // Translucent psychic-shock ghost vibration overlay
    sequence.effect()
        .copySprite(target)
        .spriteRotation(-targetRotation)
        .attachTo(target)
        .scaleToObject(1, { considerTokenScale: true })
        .loopProperty('sprite', 'position.x', { from: -0.05, to: 0.05, duration: 50, pingPong: true, gridUnits: true })
        .opacity(0.5)
        .duration(1000)
        .fadeOut(250);

    // Three staggered mocking evil-face glyphs around the target
    const faces = [
        { delay: 0, offset: { x: 0.3, y: 0.1 }, rotation: 15 },
        { delay: 100, offset: { x: -0.35, y: -0.1 }, rotation: -25 },
        { delay: 200, offset: { x: 0.15, y: -0.35 }, rotation: 15 },
    ];

    for (const face of faces) {
        const eff = sequence.effect();
        if (face.delay > 0) eff.delay(face.delay);
        eff.file(closest('eskie.symbol.evil_face.01.purple'))
            .attachTo(target, { offset: face.offset, gridUnits: true, bindRotation: false })
            .scaleToObject(1, { considerTokenScale: true })
            .spriteRotation(face.rotation)
            .zIndex(1);
    }
}

async function createCast(token: Token, config: ViciousMockeryConfig = {}): Promise<Sequence> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);

    const sequence = new Sequence();
    applySound(sequence, mConfig.sound.cast);
    _addCastEffects(sequence, token);

    return sequence;
}

async function createImpact(targets: TargetInput, config: ViciousMockeryConfig = {}): Promise<Sequence | null> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);

    const targetList = normalizeTargets(targets);
    if (targetList.length === 0) return null;

    const sequence = new Sequence();
    applySound(sequence, mConfig.sound.mock);
    for (const target of targetList) {
        _addImpactEffects(sequence, target);
    }

    return sequence;
}

async function create(token: Token, targets: TargetInput, config: ViciousMockeryConfig = {}): Promise<Sequence | null> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);

    const targetList = normalizeTargets(targets);
    if (targetList.length === 0) return null;

    const sequence = new Sequence();
    applySound(sequence, mConfig.sound.cast);
    _addCastEffects(sequence, token);
    applySound(sequence, mConfig.sound.mock);
    for (const target of targetList) {
        _addImpactEffects(sequence, target);
    }

    return sequence;
}

async function play(token: Token, targets: TargetInput, config: ViciousMockeryConfig = {}): Promise<any> {
    const sequence = await create(token, targets, config);
    if (sequence) return sequence.play();
}

async function stop(_targets?: TargetInput, _config: ViciousMockeryConfig = {}): Promise<void> {
    // Transient psychic attack — no persistent effects to end
}

export const viciousMockery = {
    create,
    play,
    stop,
    cast: {
        create: createCast,
        play,
        stop,
        default_config: DEFAULT_CONFIG,
    },
    impact: {
        create: createImpact,
        default_config: DEFAULT_CONFIG,
    },
    default_config: DEFAULT_CONFIG,
};

adapter.autorec.register('viciousMockery', 'ranged-target', 'eskie.effect.viciousMockery', DEFAULT_CONFIG, '0.0.1', 'Vicious Mockery');

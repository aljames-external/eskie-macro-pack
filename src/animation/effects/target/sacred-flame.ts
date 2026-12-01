// Original Author: .eskie
// Modular Conversion: bakanabaka

import { closest } from '../../../lib/filemanager.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';
import { normalizeTargets, TargetInput } from '../../utils/targets.js';

export interface SacredFlameConfig {
    id?: string;
    color?: string;
    sound?: SoundConfig;
    [key: string]: unknown;
}

const DEFAULT_CONFIG: SacredFlameConfig = {
    id: 'sacredFlame',
    color: 'yellow',
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function _addTargetFlameStrike(sequence: Sequence, target: Token, color: string): void {
    const targetRotation = adapter.getTokenRotation(target);

    // Descending radiant pillar lance striking from above the target
    sequence.effect()
        .file(closest(`eskie.attack.ranged.arrow.01.physical.heavy.${color}.normal`))
        .atLocation(target, { offset: { y: -0.75 }, gridUnits: true })
        .stretchTo(target)
        .opacity(0.6)
        .filter('ColorMatrix', { brightness: 1.5, saturate: -0.4 })
        .zIndex(1)
        .fadeIn(250);

    // Narrow divine god-ray column engulfing the target
    sequence.effect()
        .file(closest(`eskie.environment.lighting.god_ray.01.${color}`))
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
        .file(closest(`eskie.damage.radiant.01.${color}`))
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

async function create(token: Token, targets: TargetInput, config: SacredFlameConfig = {}): Promise<Sequence | null> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { color, sound } = mConfig;

    const targetList = normalizeTargets(targets);
    if (targetList.length === 0) return null;

    const sequence = new Sequence();
    applySound(sequence, sound);

    // Pass 1: Play divine casting sigil(s) concurrently toward all targets
    for (let i = 0; i < targetList.length; i++) {
        const castEffect = sequence.effect()
            .file(closest(`eskie.casting.divine.01.side.one_shot.${color}`))
            .attachTo(token)
            .scaleToObject(1, { considerTokenScale: true })
            .rotateTowards(targetList[i]);

        if (i === targetList.length - 1) {
            castEffect.waitUntilFinished(-750);
        }
    }

    // Pass 2: Strike all targets concurrently with sacred flame pillars
    for (const target of targetList) {
        _addTargetFlameStrike(sequence, target, color);
    }

    return sequence;
}

async function play(token: Token, targets: TargetInput, config: SacredFlameConfig = {}): Promise<any> {
    const sequence = await create(token, targets, config);
    if (sequence) return sequence.play();
}

async function stop(_targets?: TargetInput, _config: SacredFlameConfig = {}): Promise<void> {
    // Transient radiant cantrip — no persistent effects to end
}

export const sacredFlame = {
    create,
    play,
    stop,
    default_config: DEFAULT_CONFIG,
};

adapter.autorec.register('sacredFlame', 'ranged-target', 'eskie.effect.sacredFlame', DEFAULT_CONFIG, '0.0.1', 'Sacred Flame');

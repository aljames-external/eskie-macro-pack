// Original Author: .eskie
// Modular Conversion: bakanabaka

import { closest } from '../../../lib/filemanager.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';
import { resolveMotionTarget } from '../../utils/motion.js';
import { normalizeTargets, TargetInput } from '../../utils/targets.js';

export interface SilveryBarbsConfig {
    id?: string;
    ally?: Token;
    sound?: SoundConfig;
    [key: string]: unknown;
}

const DEFAULT_CONFIG: SilveryBarbsConfig = {
    id: 'silveryBarbs',
    sound: { ...DEFAULT_SOUND_CONFIG },
};

async function create(token: Token, targets: TargetInput, config: SilveryBarbsConfig = {}): Promise<Sequence | null> {
    const { ally: configAlly, ...restConfig } = config;
    const overridden = settingsOverride(restConfig);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, overridden);
    const { sound } = mConfig;

    const targetList = normalizeTargets(targets);
    const target = targetList[0];
    if (!target) return null;
    const ally = targetList[1] ?? configAlly ?? null;

    const motionTarget = resolveMotionTarget(target);
    const motionAlly = ally ? resolveMotionTarget(ally) : null;

    const sequence = new Sequence();
    applySound(sequence, sound);

    // Caster arcane reaction sigil aimed at the disrupted creature
    sequence.effect()
        .file(closest('eskie.casting.arcane.01.side.one_shot.white'))
        .attachTo(token)
        .rotateTowards(target)
        .scaleToObject(1.25, { considerTokenScale: true })
        .spriteOffset({ x: -0.15 }, { gridUnits: true })
        .opacity(0.8);

    sequence.wait(750);

    // Subtle disorienting rotational wobble on the disrupted target
    if (motionTarget) {
        sequence.motion(motionTarget)
            .oscillate({
                period: 500,
                waveform: 'sine',
                rotation: { amplitude: 2 },
                duration: 1500,
            });
    }

    // Silvery-blue ribbon siphon swirling around the disrupted target
    sequence.effect()
        .file(closest('eskie.aura.token.ribbon.02.blue'))
        .attachTo(target, { bindAlpha: false, bindRotation: false })
        .scaleToObject(1.55, { considerTokenScale: true })
        .filter('ColorMatrix', { brightness: 1.5, saturate: -0.75 })
        .opacity(0.75)
        .rotate(180)
        .zIndex(1)
        .duration(950);

    // Silvery twinkling stars shimmering beneath the disrupted target
    sequence.effect()
        .file(closest('eskie.star.twinkling_star.02.blue'))
        .attachTo(target, { bindAlpha: false, bindRotation: false })
        .scaleToObject(1.75, { considerTokenScale: true })
        .filter('ColorMatrix', { brightness: 2, saturate: -0.75 })
        .belowTokens();

    // Masked inflow draining luck from the disrupted target
    sequence.effect()
        .file(closest('jb2a.extras.tmfx.inflow.circle.04'))
        .attachTo(target, { bindAlpha: false, bindRotation: false })
        .scaleToObject(1, { considerTokenScale: true })
        .mask()
        .opacity(0.85)
        .fadeIn(500)
        .fadeOut(500)
        .duration(2000);

    // Optional empowerment phase granting advantage to the chosen ally
    if (ally) {
        sequence.wait(1000);

        if (motionAlly) {
            sequence.motion(motionAlly)
                .delay(250)
                .oscillate({
                    period: 500,
                    waveform: 'sine',
                    y: { amplitude: -8 },
                    duration: 250,
                });
        }

        sequence.effect()
            .file(closest('eskie.aura.token.ribbon.02.blue'))
            .attachTo(ally, { bindRotation: false })
            .scaleToObject(1.55, { considerTokenScale: true })
            .filter('ColorMatrix', { brightness: 1.5, saturate: -0.75 })
            .opacity(0.75)
            .zIndex(1)
            .duration(950);

        sequence.effect()
            .file(closest('eskie.buff.one_shot.simple.blue'))
            .attachTo(ally, { bindRotation: false })
            .scaleToObject(1, { considerTokenScale: true })
            .filter('ColorMatrix', { brightness: 1.5, saturate: -0.75 });
    }

    return sequence;
}

async function play(token: Token, targets: TargetInput, config: SilveryBarbsConfig = {}): Promise<any> {
    const sequence = await create(token, targets, config);
    if (sequence) return sequence.play();
}

async function stop(_targets?: TargetInput, _config: SilveryBarbsConfig = {}): Promise<void> {
    // Transient reaction spell — no persistent effects or motions to end
}

export const silveryBarbs = {
    create,
    play,
    stop,
    default_config: DEFAULT_CONFIG,
};

adapter.autorec.register('silveryBarbs', 'ranged-target', 'eskie.effect.silveryBarbs', DEFAULT_CONFIG, '0.0.1', 'Silvery Barbs');

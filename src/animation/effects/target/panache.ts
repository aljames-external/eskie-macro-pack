// Original Author: .eskie
// Modular Conversion: bakanabaka

import { closest } from '../../../lib/filemanager.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';
import { resolveMotionTarget, endEffectsAndMotions } from '../../utils/motion.js';
import { normalizeTargets, resolveStopArguments, TargetInput } from '../../utils/targets.js';

export interface PanacheConfig {
    id?: string;
    hostile?: boolean;
    sound?: SoundConfig;
    [key: string]: unknown;
}

const DEFAULT_CONFIG: PanacheConfig = {
    id: 'Panache',
    hostile: true,
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function _addTargetReaction(sequence: Sequence, target: Token, label: string, hostile: boolean): void {
    const targetWidth = adapter.getTokenDimensions(target).widthUnits;
    const motionTarget = resolveMotionTarget(target);

    if (hostile) {
        // Hostile taunt reaction: crimson lightning spark, agitated shake/pulse motion, persistent Angry emote
        sequence.effect()
            .file(closest('eskie.lightning.02.purple'))
            .attachTo(target, { bindRotation: false })
            .scaleToObject(0.75, { considerTokenScale: true })
            .spriteScale({ x: 1, y: 0.5 })
            .tint('#db0f0f')
            .spriteOffset({ x: -0.3 * targetWidth, y: -0.4 * targetWidth }, { gridUnits: true })
            .mirrorX()
            .spriteRotation(25);

        if (motionTarget) {
            sequence.motion(motionTarget)
                .delay(400)
                .noise({ strength: { x: 10, y: 4 }, frequency: 50, duration: 300, rotationStrength: 3 })
                .oscillate({
                    period: 600,
                    waveform: 'sine',
                    scale: { baseline: 1.0, amplitude: 0.05 },
                    duration: 300,
                })
                .repeats(2, 300, 300);
        }

        sequence.effect()
            .delay(400)
            .name(label)
            .file(closest('eskie.emote.angry.02'))
            .attachTo(target, { offset: { x: 0.3 * targetWidth, y: -0.3 * targetWidth }, gridUnits: true })
            .scaleToObject(0.8, { considerTokenScale: true })
            .rotate(-25)
            .scaleIn(0, 300, { ease: 'easeOutBack' })
            .scaleOut(0, 300, { ease: 'easeOutCubic' })
            .persist();
    } else {
        // Non-hostile charm reaction: pink lightning spark, excited hop motion, persistent Love emote
        sequence.effect()
            .file(closest('eskie.lightning.02.purple'))
            .attachTo(target, { bindRotation: false })
            .scaleToObject(0.75, { considerTokenScale: true })
            .spriteScale({ x: 1, y: 0.5 })
            .tint('#ff7070')
            .spriteOffset({ x: -0.3 * targetWidth, y: -0.4 * targetWidth }, { gridUnits: true })
            .mirrorX()
            .spriteRotation(25);

        if (motionTarget) {
            sequence.motion(motionTarget)
                .delay(400)
                .moveBy({ y: -0.05 }, { gridUnits: true, duration: 150, ease: 'easeOutCubic' })
                .repeats(2, 300, 300);
        }

        sequence.effect()
            .name(label)
            .file(closest('eskie.emote.love.01'))
            .attachTo(target, { offset: { x: 0, y: -0.3 * targetWidth }, gridUnits: true })
            .scaleToObject(1, { considerTokenScale: true })
            .fadeIn(500)
            .fadeOut(500)
            .persist();
    }
}

async function create(token: Token, targets: TargetInput, config: PanacheConfig = {}): Promise<Sequence | null> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { id, hostile, sound } = mConfig;

    const targetList = normalizeTargets(targets);
    const primaryTarget = targetList[0];
    if (!primaryTarget) return null;

    const tokenWidth = adapter.getTokenDimensions(token).widthUnits;
    const offsetX = tokenWidth * 0.75;

    const sequence = new Sequence();
    applySound(sequence, sound);

    // Caster physical flourish sigil aimed at primary target
    sequence.effect()
        .file(closest('eskie.casting.physical.02.center.one_shot.yellow'))
        .attachTo(token)
        .rotateTowards(primaryTarget, { attachTo: true })
        .scaleToObject(1, { considerTokenScale: true })
        .spriteOffset({ x: 0.9 * tokenWidth - offsetX }, { gridUnits: true })
        .zIndex(2);

    sequence.wait(250);

    // Paired swashbuckling blade flourishes
    sequence.effect()
        .file(closest('eskie.attack.melee.generic.01.slashing.medium.yellow.slow.03'))
        .attachTo(token)
        .rotateTowards(primaryTarget, { attachTo: true })
        .scaleToObject(1.5, { considerTokenScale: true })
        .playbackRate(1.5)
        .spriteOffset({ x: 0.05 - offsetX }, { gridUnits: true })
        .zIndex(1);

    sequence.effect()
        .delay(250)
        .file(closest('eskie.attack.melee.generic.01.slashing.medium.yellow.fast.03'))
        .attachTo(token)
        .rotateTowards(primaryTarget, { attachTo: true })
        .scaleToObject(1.5, { considerTokenScale: true })
        .playbackRate(1.5)
        .belowTokens()
        .spriteOffset({ x: -0.1 - offsetX }, { gridUnits: true })
        .spriteRotation(180)
        .zIndex(1);

    // Rising crimson rose petals surrounding the swashbuckler
    sequence.effect()
        .file(closest('eskie.nature.flower.particle.01.red'))
        .attachTo(token)
        .scaleToObject(1.5, { considerTokenScale: true })
        .fadeIn(250, { ease: 'easeOutQuint' })
        .fadeOut(1000, { ease: 'easeOutSine' })
        .playbackRate(1.75)
        .animateProperty('spriteContainer', 'position.y', { from: 0, to: -0.25, duration: 1000, gridUnits: true, ease: 'easeOutSine' })
        .duration(2500);

    sequence.wait(250);

    // Play target reactions concurrently across all targeted creatures
    for (const target of targetList) {
        _addTargetReaction(sequence, target, `${target.name} ${id}`, Boolean(hostile));
    }

    return sequence;
}

async function play(token: Token, targets: TargetInput, config: PanacheConfig = {}): Promise<any> {
    const sequence = await create(token, targets, config);
    if (sequence) return sequence.play();
}

async function stopTarget(target: Token, config: PanacheConfig = {}): Promise<void> {
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, config);
    await endEffectsAndMotions(target, `${target.name} ${id}`);
}

async function stop(
    targetsOrToken?: TargetInput,
    maybeTargetsOrConfig?: TargetInput | PanacheConfig,
    maybeConfig: PanacheConfig = {}
): Promise<void> {
    const { targets: targetList, config } = resolveStopArguments<PanacheConfig>(targetsOrToken, maybeTargetsOrConfig, maybeConfig);
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, config);

    if (targetList.length === 0) {
        await Sequencer.EffectManager.endEffects({ name: `* ${id}` });
        return;
    }

    for (const target of targetList) {
        await stopTarget(target, config);
    }
}

export const panache = {
    create,
    play,
    stop,
    default_config: DEFAULT_CONFIG,
};

adapter.autorec.register('panache', 'ranged-target', 'eskie.effect.panache', DEFAULT_CONFIG, '0.0.1', 'Panache');

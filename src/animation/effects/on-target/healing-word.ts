// Original Author: .eskie (EskieMoh#2969)
// Modular Conversion: bakanabaka

import { closest } from '../../../lib/filemanager.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';
import { normalizeTargets, resolveStopArguments, TargetInput } from '../../utils/targets.js';

export interface HealingWordConfig {
    id?: string;
    color?: string;
    word?: string;
    promptWord?: boolean;
    sound?: SoundConfig;
    [key: string]: unknown;
}

const DEFAULT_CONFIG: HealingWordConfig = {
    id: 'healing-word',
    color: 'green',
    word: 'Heal!',
    promptWord: false,
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function getColor(color: string): { shoutHue: number; glowColor: number | string } {
    switch ((color ?? 'green').toLowerCase()) {
        case 'red': return { shoutHue: -60, glowColor: 0xff4444 };
        case 'yellow': return { shoutHue: 0, glowColor: 0xffe14d };
        case 'green': return { shoutHue: 30, glowColor: 0xd3eb6a };
        case 'blue': return { shoutHue: 150, glowColor: 0x4da6ff };
        case 'purple': return { shoutHue: 210, glowColor: 0xc86aff };
        default: return { shoutHue: 30, glowColor: color };
    }
}

async function promptForWord(defaultWord: string): Promise<string | null> {
    const dialogCls = adapter.foundry.DialogV2;
    if (!dialogCls?.prompt) return defaultWord;

    const result = await dialogCls.prompt({
        window: { title: 'Healing Word' },
        content: '<div class="form-group"><label>What do you say?</label><input type="text" name="word" autofocus /></div>',
        ok: {
            label: 'Cast!',
            callback: (_event: any, button: any) => {
                const input = (button.form ?? button.element)?.querySelector?.('input[name="word"]');
                const val = input?.value?.trim();
                return Boolean(val) ? val : null;
            },
        },
        rejectClose: false,
    });
    return result ? String(result) : null;
}

function _addTargetWordPhase(
    seq: Sequence,
    target: Token,
    spokenWord: string,
    color: string,
    glowColor: number | string,
    shouldWait: boolean
): void {
    const targetWidth = adapter.getTokenDimensions(target).widthUnits;

    const style = {
        fill: '#ffffff',
        fontFamily: 'Helvetica',
        fontSize: 48 * targetWidth,
        strokeThickness: 0,
        fontWeight: 'bold',
    };

    const styleShadow = {
        fill: '#000000',
        fontFamily: 'Helvetica',
        fontSize: 48 * targetWidth,
        strokeThickness: 0,
        fontWeight: 'bold',
    };

    // Radiant pulse and impact flash above the target
    seq.effect()
        .file(closest('eskie.pulse.energy.01.yellow'))
        .attachTo(target, { offset: { y: -0.5 }, bindRotation: false, gridUnits: true })
        .scaleToObject(0.9, { considerTokenScale: true })
        .zIndex(2);

    seq.effect()
        .file(closest(`jb2a.impact.010.${color}`))
        .attachTo(target, { offset: { y: -0.5 }, bindRotation: false, gridUnits: true })
        .scaleToObject(1, { considerTokenScale: true })
        .zIndex(2.1);

    // Blurred drop-shadow text centered on the target
    seq.effect()
        .text(spokenWord, styleShadow)
        .attachTo(target, { offset: { y: 0 }, bindRotation: false, gridUnits: true })
        .animateProperty('sprite', 'scale.x', { from: 1, to: 1.1, duration: 1000, delay: 500, ease: 'easeInOutSine', gridUnits: true })
        .animateProperty('sprite', 'scale.y', { from: 1, to: 1.1, duration: 1000, delay: 500, ease: 'easeInOutSine', gridUnits: true })
        .filter('Blur', { blurX: 5, blurY: 5 })
        .spriteScale(0.45)
        .opacity(0.75)
        .rotateIn(-10, 1000, { ease: 'easeOutElastic' })
        .scaleIn(0, 500, { ease: 'easeOutElastic' })
        .fadeOut(250);

    // Glowing healing word descending into the target
    const glowText = seq.effect()
        .text(spokenWord, style)
        .attachTo(target, { offset: { y: -0.5 }, bindRotation: false, gridUnits: true })
        .animateProperty('spriteContainer', 'position.y', { from: 0, to: 0.5, duration: 1000, delay: 500, ease: 'easeInOutSine', gridUnits: true })
        .animateProperty('sprite', 'scale.x', { from: 1, to: 0.5, duration: 1000, delay: 500, ease: 'easeInOutSine', gridUnits: true })
        .animateProperty('sprite', 'scale.y', { from: 1, to: 0.5, duration: 1000, delay: 500, ease: 'easeInOutSine', gridUnits: true })
        .filter('Glow', { color: glowColor, distance: 5 })
        .rotateIn(-10, 1000, { ease: 'easeOutElastic' })
        .scaleIn(0, 500, { ease: 'easeOutElastic' })
        .zIndex(1)
        .fadeOut(250);

    if (shouldWait) {
        glowText.waitUntilFinished(-250);
    }
}

function _addTargetHealPhase(seq: Sequence, target: Token, color: string, glowColor: number | string): void {
    const targetRotation = adapter.getTokenRotation(target);

    // Healing energy bursts as the word settles
    seq.effect()
        .file(closest('jb2a.healing_generic.200px.yellow02'))
        .attachTo(target)
        .scaleToObject(0.8, { considerTokenScale: true })
        .zIndex(2);

    seq.effect()
        .file(closest(`eskie.buff.one_shot.health.${color}`))
        .attachTo(target)
        .scaleToObject(1, { considerTokenScale: true });

    // Glowing aura silhouette behind target (kept on copySprite for PIXI Glow filter)
    seq.effect()
        .copySprite(target)
        .spriteRotation(-targetRotation)
        .opacity(0.5)
        .attachTo(target)
        .scaleToObject(1, { considerTokenScale: true })
        .filter('Glow', { color: glowColor, distance: 20 })
        .duration(1000)
        .fadeIn(500)
        .belowTokens()
        .fadeOut(500, { ease: 'easeInSine' });
}

async function create(token: Token, targets: TargetInput, config: HealingWordConfig = {}): Promise<Sequence | null> {
    config = settingsOverride(config);
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { color, word, promptWord, sound } = mConfig;

    const targetList = normalizeTargets(targets);
    if (targetList.length === 0) return null;

    let spokenWord: string = word ?? 'Heal!';
    if (promptWord) {
        const prompted = await promptForWord(spokenWord);
        if (!prompted) return null;
        spokenWord = prompted;
    }

    const colorVal = getColor(color);
    const seq = new Sequence();
    applySound(seq, sound);

    // Caster shout emote rising away from the speaker
    seq.effect()
        .file(closest('eskie.emote.shout.01'))
        .atLocation(token)
        .scaleToObject(1.25, { considerTokenScale: true })
        .scaleIn(0, 500, { ease: 'easeOutCubic' })
        .filter('ColorMatrix', { hue: colorVal.shoutHue })
        .spriteOffset({ x: 0.3, y: -0.3 }, { gridUnits: true })
        .animateProperty('spriteContainer', 'position.y', { from: 0, to: -0.1, duration: 500, gridUnits: true, ease: 'easeOutCubic' })
        .animateProperty('spriteContainer', 'position.x', { from: 0, to: 0.1, duration: 500, gridUnits: true, ease: 'easeOutCubic' })
        .fadeOut(500)
        .duration(500);

    // Pass 1: Play pulse, impact, and descending healing word concurrently on all targets
    for (let i = 0; i < targetList.length; i++) {
        _addTargetWordPhase(seq, targetList[i], spokenWord, color, colorVal.glowColor, i === targetList.length - 1);
    }

    // Pass 2: Play healing bursts and glow aura concurrently on all targets
    for (const target of targetList) {
        _addTargetHealPhase(seq, target, color, colorVal.glowColor);
    }

    return seq;
}

async function play(token: Token, targets: TargetInput, config: HealingWordConfig = {}): Promise<any> {
    const seq = await create(token, targets, config);
    if (seq) return seq.play();
}

async function stop(
    targetsOrToken?: TargetInput,
    maybeTargetsOrConfig?: TargetInput | HealingWordConfig,
    maybeConfig: HealingWordConfig = {}
): Promise<void> {
    const { targets: targetList, config } = resolveStopArguments<HealingWordConfig>(targetsOrToken, maybeTargetsOrConfig, maybeConfig);
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, config);
    for (const target of targetList) {
        await Sequencer.EffectManager.endEffects({ name: id, object: target });
    }
}

export const healingWord = {
    create,
    play,
    stop,
    default_config: DEFAULT_CONFIG,
};

adapter.autorec.register('healingWord', 'ranged-target', 'eskie.effect.healingWord', DEFAULT_CONFIG, '0.0.2', 'Healing Word');
adapter.autorec.register('massHealingWord', 'ranged-target', 'eskie.effect.healingWord', DEFAULT_CONFIG, '0.0.2', 'Mass Healing Word');

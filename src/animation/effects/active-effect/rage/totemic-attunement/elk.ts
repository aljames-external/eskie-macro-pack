//Last Updated: 1/27/2025
//Author: .eskie

import { closest } from '../../../../../lib/filemanager.js';
import { tokenMovement, TokenMovementContext } from '../../../../utils/token-movement.js';
import { settingsOverride } from '../../../../../lib/settings.js';
import { adapter } from '../../../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../../../utils/sound.js';
import { resolveMotionTarget } from '../../../../utils/motion.js';
const DEFAULT_CONFIG = {
    id: 'Elk Totemic Attunement',
    color: 'red',
    sound: { ...DEFAULT_SOUND_CONFIG },
};

async function pronePlay(token: Token, target: Token, config: any = {}) {
    const seq = await proneCreate(token, target, config);
    if (seq) { await seq.play(); }
}

function proneCreate(token: Token, target: Token, config: any = {}) {
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { color, sound } = mConfig;
    const targetRotation = adapter.getTokenRotation(target);
    const motionTarget = resolveMotionTarget(target);

    const seq = new Sequence();
    applySound(seq, sound);
    seq
        .effect()
            .copySprite(target)
            .spriteRotation(-targetRotation)
            .attachTo(target, { bindAlpha: false, bindRotation: false, local: false, ignoreMotion: true })
            .scaleToObject(0.9, { considerTokenScale: true })
            .zIndex(0.1)
            .belowTokens()
            .filter("ColorMatrix", { brightness: 0 })
            .filter("Blur", { blurX: 5, blurY: 10 })
            .opacity(0.65)
            .duration(1200)

        .effect()
            .delay(100)
            .file(closest(`eskie.damage.bludgeoning.01.${color}`))
            .attachTo(target, { bindAlpha: false, bindRotation: false, ignoreMotion: true })
            .scaleToObject(1.5)
            .opacity(1)
            .zIndex(1)
            .belowTokens()
            .animateProperty('spriteContainer', 'position.y', { from: 0, to: -0.5, duration: 500, ease: "easeOutCubic", gridUnits: true })
            .filter("ColorMatrix", { saturate: 1 });

    if (motionTarget) {
        seq
            .motion(motionTarget)
            .moveBy(
                [
                    { v: { x: 0, y: 0 } },
                    { v: { x: 0, y: -0.5 }, duration: 500, inEase: "easeOutCubic" },
                    { v: { x: 0, y: 0 }, duration: 250, inEase: "easeOutCubic" },
                ],
                { gridUnits: true, delay: 100, return: false }
            )
            .rotateBy(90, {
                delay: 100,
                duration: 250,
                ease: "easeOutCubic",
                return: false,
            })
            .persistUntilUpdate();
    }

    seq
        .wait(700)

        .effect()
            .file(closest("eskie.smoke.03.tan"))
            .attachTo(target, { bindAlpha: false, bindRotation: false, ignoreMotion: true })
            .scaleToObject(2)
            .opacity(0.8)
            .belowTokens()

        .animation()
            .delay(300)
            .on(target)
            .rotate(targetRotation + 90);
    return seq;
}

function chargeCreate(token: Token, config: any = {}) {
    config = settingsOverride(tokenMovement.sanitizeConfig(config));
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const { id, color, sound } = mConfig;
    const label = tokenMovement.getLabel(id, token);

    const sequenceOn = new Sequence();
    applySound(sequenceOn, sound);
    sequenceOn
      .effect()
        .file(closest("eskie.smoke.03.tan"))
        .attachTo(token,{bindAlpha:false,bindRotation:false})
        .scaleToObject(2)
        .opacity(0.6)
        .belowTokens()
      
      .effect()
        .name(label)
        .file(closest(`eskie.nature.flower.particle.01.${color}`))
        .attachTo(token)
        .scaleToObject(1.5)
        .fadeIn(1000)
        .fadeOut(250)
        .persist()
        .zIndex(1)
        .waitUntilFinished();

    return sequenceOn;
}

async function chargePlay(token: Token, config: any = {}) {
    const mergedConfig = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    await tokenMovement.start(token, 'elkCharge', mergedConfig);
    const sequence = chargeCreate(token, mergedConfig);
    if (sequence) return sequence.play();
}

async function chargeStop(token: Token, config: any = {}) {
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    const label = tokenMovement.getLabel(id, token);
    await tokenMovement.stop(token, id);
    Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
    Sequencer.EffectManager.endEffects({ name: label, object: token });
}

async function chargeMovement(
    token: Token,
    movementContext: TokenMovementContext,
    _config: Record<string, unknown> = {}
) {
    if (!token || !movementContext) return;
    const { travelTime, label } = movementContext;
    const particleRepeats = Math.max(1, Math.round(travelTime / 100));

    const travelSeq = new Sequence()
        .effect()
            .name(label)
            .file(closest('eskie.smoke.03.tan'))
            .atLocation(token, { randomOffset: 0.25, gridUnits: true })
            .scaleToObject(1, { considerTokenScale: true })
            .opacity(0.6)
            .belowTokens()
            .randomRotation()
            .repeats(particleRepeats, 100, 100)
            .playbackRate(1.35)
            .zIndex(1)

        .effect()
            .delay(50)
            .name(label)
            .file(closest('eskie.smoke.03.tan'))
            .atLocation(token, { randomOffset: 0.75, gridUnits: true })
            .scaleToObject(0.8, { considerTokenScale: true })
            .opacity(0.6)
            .belowTokens()
            .randomRotation()
            .repeats(Math.round(Math.max((travelTime - 50) / 100, 0)), 100, 100)
            .playbackRate(1.35)
            .zIndex(1)

        .effect()
            .delay(50)
            .name(label)
            .file(closest('eskie.sound.roar.02'))
            .attachTo(token)
            .scaleToObject(3)
            .randomRotation()
            .belowTokens()
            .repeats(Math.round(Math.max((travelTime - 50) / 400 - 1, 0)), 400, 400)
            .zIndex(1.1)

        .wait(travelTime)

        .thenDo(async () => {
            Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
        });

    return travelSeq.play();
}

tokenMovement.registerHandler('elkCharge', chargeMovement, { defaultId: DEFAULT_CONFIG.id });

export const elkAttunement = {
    prone: {
        create: proneCreate,
        play: pronePlay,
    },
    charge: {
        create: chargeCreate,
        play: chargePlay,
        stop: chargeStop,
        macro: {
            movement: chargeMovement,
        },
    },
    default_config: DEFAULT_CONFIG,
};
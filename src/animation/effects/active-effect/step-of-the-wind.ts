// Author: .eskie
// Modular Conversion: bakanabaka

import { closest } from '../../../lib/filemanager.js';
import { tokenMovement, TokenMovementContext } from '../../utils/token-movement.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';

export interface StepOfTheWindConfig {
    id?: string;
    sound?: SoundConfig;
    [key: string]: unknown;
}

export const DEFAULT_CONFIG = {
    id: 'step-of-the-wind',
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function create(token: Token, config: StepOfTheWindConfig = {}): Sequence {
    config = settingsOverride(tokenMovement.sanitizeConfig(config));
    const { id, sound } = adapter.mergeObject(DEFAULT_CONFIG, config);
    const label = tokenMovement.getLabel(id, token);

    const sequenceOn = new Sequence();
    applySound(sequenceOn, sound);
    sequenceOn

    .effect()
        .name(label)
        .file(closest("eskie.smoke.03.white"))
        .attachTo(token)
        .scaleToObject(2)
        .belowTokens()
        .opacity(0.8)

    .effect()
        .name(label)
        .file(closest("eskie.buff.one_shot.simple.blue"))
        .attachTo(token)
        .scaleToObject(1)
        .filter("ColorMatrix", { saturate:-1, brightness:2 })
        .opacity(1)

    .wait(200)

    .effect()
        .name(label)
        .file(closest("jb2a.wind_stream.200.white"))
        .attachTo(token)
        .scaleToObject(1.15, {considerTokenScale:true})
        .fadeIn(500)
        .fadeOut(500)
        .mask()
        .playbackRate(1.5)
        .rotate(90)
        .persist()
        .opacity(0.5)

    .effect()
        .name(label)
        .file(closest("eskie.nature.flower.particle.01.blue"))
        .attachTo(token)
        .scaleToObject(1.5)
        .playbackRate(2)
        .fadeIn(1000)
        .fadeOut(250)
        .persist()
        .rotate(-45)
        .zIndex(1);

    return sequenceOn;
}

async function play(token: Token, config: StepOfTheWindConfig = {}): Promise<any> {
    const mergedConfig = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    await tokenMovement.start(token, 'stepOfTheWind', mergedConfig);
    const sequence = create(token, mergedConfig);
    if (sequence) return sequence.play();
}

async function stop(token: Token, config: StepOfTheWindConfig = {}): Promise<void> {
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    const label = tokenMovement.getLabel(id, token);
    await tokenMovement.stop(token, id);
    Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
    Sequencer.EffectManager.endEffects({ name: label, object: token });
}

async function movement(
    token: Token,
    movementContext: TokenMovementContext,
    _config: StepOfTheWindConfig = {}
): Promise<any> {
    if (!token || !movementContext) return;
    const { destination, rotation, travelTime, label } = movementContext;
    const particleRepeats = Math.max(1, Math.round(travelTime / 250));
    const tokenWidth = adapter.getTokenDimensions(token).widthUnits;

    const travelSeq = new Sequence()
        .effect()
            .file(closest('eskie.smoke.01.white'))
            .atLocation(token)
            .spriteRotation(rotation)
            .scaleToObject(1.75, { considerTokenScale: true })
            .belowTokens()

        .effect()
            .file(closest('eskie.nature.flower.particle.01.blue'))
            .atLocation(token)
            .spriteRotation(rotation + 135)
            .scaleToObject(1.5)
            .playbackRate(2)
            .duration(1500)
            .fadeOut(500)
            .repeats(particleRepeats, 250, 250)
            .playIf(travelTime > 250)

        .effect()
            .name(`${label} - Trail`)
            .file(closest('eskie.trail.token.generic.01.white'))
            .attachTo(token)
            .rotateTowards(destination, { attachTo: false })
            .scaleToObject(1.5, { considerTokenScale: true })
            .spriteOffset({ x: -(1.5 * tokenWidth) }, { gridUnits: true })
            .opacity(1)
            .persist()
            .timeRange(250, 750)
            .fadeOut(500, { ease: 'easeOutQuint' })
            .filter('ColorMatrix', { saturate: 3 })
            .playIf(travelTime > 250)

        .wait(Math.max(travelTime - 250, 250))

        .thenDo(async () => {
            Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
        });

    return travelSeq.play();
}

tokenMovement.registerHandler('stepOfTheWind', movement, { defaultId: DEFAULT_CONFIG.id });


export const stepOfTheWindMove = {
    create,
    play,
    stop,
    macro: {
        movement,
    },
    default_config: DEFAULT_CONFIG,
};

adapter.autorec.register("stepOfTheWind", "effect", "eskie.effect.stepOfTheWind.move", DEFAULT_CONFIG, "0.0.2", "Step of the Wind", { systems: ['dnd5e'] });

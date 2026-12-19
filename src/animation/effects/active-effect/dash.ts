
import { closest } from '../../../lib/filemanager.js';
import { tokenMovement, TokenMovementContext } from '../../utils/token-movement.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';

export interface DashConfig {
    id?: string;
    sound?: SoundConfig;
    [key: string]: unknown;
}

export const DEFAULT_CONFIG = {
    id: 'Cunning Action',
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function create(token: Token, config: DashConfig = {}): Sequence {
    config = settingsOverride(tokenMovement.sanitizeConfig(config));
    const { id, sound } = adapter.mergeObject(DEFAULT_CONFIG, config);
    const label = tokenMovement.getLabel(id, token);

    const sequenceOn = new Sequence();
    applySound(sequenceOn, sound);
    sequenceOn
        .effect()
            .name(label)
            .file(closest("eskie.smoke.03.black"))
            .attachTo(token)
            .scaleToObject(2)
            .belowTokens()
            .opacity(0.5)
            .tint("#696969")
        .effect()
            .name(label)
            .file(closest("eskie.buff.one_shot.simple.blue"))
            .attachTo(token)
            .scaleToObject(1)
            .filter("ColorMatrix", { saturate: -1, brightness: 2 })
            .opacity(1)
        .wait(200)
        .effect()
            .name(label)
            .file(closest("jb2a.wind_stream.200.white"))
            .attachTo(token)
            .scaleToObject(1.15, { considerTokenScale: true })
            .fadeIn(500)
            .fadeOut(500)
            .mask()
            .playbackRate(1.5)
            .rotate(90)
            .persist()
            .opacity(0.5);
    
    return sequenceOn;
}

async function play(token: Token, config: DashConfig = {}): Promise<any> {
    const mergedConfig = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    await tokenMovement.start(token, 'dash', mergedConfig);
    const sequence = create(token, mergedConfig);
    if (sequence) return sequence.play();
}

async function stop(token: Token, config: DashConfig = {}): Promise<void> {
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    const label = tokenMovement.getLabel(id, token);
    await tokenMovement.stop(token, id);
    Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
    Sequencer.EffectManager.endEffects({ name: label, object: token });
}

async function movement(
    token: Token,
    movementContext: TokenMovementContext,
    _config: DashConfig = {}
): Promise<any> {
    if (!token || !movementContext) return;
    const { destination, rotation, travelTime, label } = movementContext;
    const tokenWidth = adapter.getTokenDimensions(token).widthUnits;

    const travelSeq = new Sequence()
        .effect()
            .file(closest('eskie.smoke.01.black'))
            .atLocation(token)
            .spriteRotation(rotation)
            .scaleToObject(1.75, { considerTokenScale: true })
            .belowTokens()
            .opacity(0.5)
            .tint('#696969')

        .effect()
            .file(closest('eskie.particle.04.white'))
            .atLocation(token)
            .spriteRotation(rotation)
            .scaleToObject(1.35, { considerTokenScale: true })
            .playbackRate(1.5)
            .zIndex(1)
            .playIf(travelTime > 250)

        .effect()
            .name(`${label} - Trail`)
            .file(closest('eskie.trail.token.generic.02.black'))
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

tokenMovement.registerHandler('dash', movement, { defaultId: DEFAULT_CONFIG.id });


export const dash = {
    create,
    play,
    stop,
    macro: {
        movement,
    },
    default_config: DEFAULT_CONFIG,
};

adapter.autorec.register("dash", "effect", "eskie.effect.dash", DEFAULT_CONFIG, "0.0.1", "Dash", { systems: ['dnd5e', 'misc'] });
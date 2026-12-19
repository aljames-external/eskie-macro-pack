
import { closest } from '../../../lib/filemanager.js';
import { tokenMovement, TokenMovementContext } from '../../utils/token-movement.js';
import { settingsOverride } from '../../../lib/settings.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';
import { adapter } from '../../../adapters/index.js';

export interface GrappleConfig {
    id?: string;
    follow?: boolean;
    targetUuid?: string;
    sound?: SoundConfig;
    [key: string]: unknown;
}

export const DEFAULT_CONFIG = {
    id: 'Grapple Latch',
    follow: true,
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function create(token: Token, target: Token, config: GrappleConfig = {}): Sequence {
    config = settingsOverride(tokenMovement.sanitizeConfig(config));
    const { id, sound } = adapter.mergeObject(DEFAULT_CONFIG, config);
    const label = tokenMovement.getLabel(id, token);

    let sequenceOn = new Sequence();
    applySound(sequenceOn, sound);
    sequenceOn = sequenceOn
        .effect()
            .name(label)
            .file(closest("eskie.objects.biological.hand.spectral_hand.ranged.01.generic.latch.blue.05ft"))
            .attachTo(token)
            .stretchTo(target, {attachTo: true, offset: {x: 0.5}, gridUnits: true, local: true})
            .spriteOffset({x: -0.1}, { gridUnits: true })
            .spriteScale(3)
            .persist()
            .timeRange(1000, 1500)
            .filter("ColorMatrix", {hue: 75})
        .effect()
            .file(closest("eskie.smoke.03.tan"))
            .attachTo(target, {bindAlpha:false, bindRotation:false})
            .scaleToObject(1.75, {considerTokenScale: true})
            .belowTokens()
            .opacity(0.6)
            .waitUntilFinished()
    
    return sequenceOn;
}

async function play(token: Token, target: Token, config: GrappleConfig = {}): Promise<any> {
    const mergedConfig = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    await tokenMovement.start(token, 'grapple', {
        ...mergedConfig,
        targetUuid: target.document.uuid,
    });
    const sequence = create(token, target, mergedConfig);
    if (sequence) return sequence.play();
}

async function stop(token: Token, _target?: Token, config: GrappleConfig = {}): Promise<void> {
    const { id } = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    const label = tokenMovement.getLabel(id, token);
    await tokenMovement.stop(token, id);
    Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
    Sequencer.EffectManager.endEffects({ name: label, object: token });
}

async function movement(
    token: Token,
    movementContext: TokenMovementContext,
    config: GrappleConfig = {}
): Promise<any> {
    if (!token || !movementContext) return;
    const mergedConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const targetUuid = mergedConfig.targetUuid;
    if (!targetUuid) return;

    const targetDoc = adapter.fromUuidSync(targetUuid) ?? await adapter.fromUuid(targetUuid);
    const target = targetDoc?.object;
    if (!target) return;

    const { travelTime, label, delta: { x: dx, y: dy } } = movementContext;
    const repetitions = Math.max(1, Math.floor(travelTime / 100));

    let travelSeq = new Sequence();

    if (mergedConfig.follow) {
        travelSeq = travelSeq
            .animation()
                .on(target)
                .moveTowards({ x: target.x - dx, y: target.y - dy })
                .duration(travelTime);
    }

    travelSeq = travelSeq
        .effect()
            .name(label)
            .file(closest('eskie.smoke.03.tan'))
            .atLocation(target, { randomOffset: 0.25, gridUnits: true })
            .scaleToObject(1, { considerTokenScale: true })
            .opacity(0.6)
            .belowTokens()
            .randomRotation()
            .repeats(repetitions, 100, 100)
            .playbackRate(1.35)
            .zIndex(1)

        .effect()
            .delay(50)
            .name(label)
            .file(closest('eskie.smoke.03.tan'))
            .atLocation(target, { randomOffset: 0.75, gridUnits: true })
            .scaleToObject(0.8, { considerTokenScale: true })
            .opacity(0.6)
            .belowTokens()
            .randomRotation()
            .repeats(repetitions, 100, 100)
            .playbackRate(1.35)
            .zIndex(1)

        .effect()
            .delay(50)
            .name(label)
            .file(closest('eskie.sound.roar.02'))
            .attachTo(target)
            .scaleToObject(2)
            .randomRotation()
            .belowTokens()
            .repeats(Math.max(0, repetitions / 4 - 1), 200, 200)
            .zIndex(1.1)

        .wait(Math.max(travelTime - 250, 250))

        .thenDo(async () => {
            Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
        });

    return travelSeq.play();
}

tokenMovement.registerHandler('grapple', movement, { defaultId: DEFAULT_CONFIG.id });


export const grapple = {
    create,
    play,
    stop,
    macro: {
        movement,
    },
    default_config: DEFAULT_CONFIG,
};
// Original Author: EskieMoh#2969
// Modular Conversion: bakanabaka

import { time } from '../../../lib/time.js';
import { tokenMovement, TokenMovementContext } from '../../utils/token-movement.js';
import { closest } from '../../../lib/filemanager.js';
import { settingsOverride } from '../../../lib/settings.js';
import { adapter } from '../../../adapters/index.js';
import { applySound, DEFAULT_SOUND_CONFIG } from '../../utils/sound.js';

export interface SandevistanConfig {
    id?: string;
    msPerImage?: number;
    imageDuration?: number;
    hueIteration?: number;
    sound?: SoundConfig;
    [key: string]: unknown;
}

const hueIterations = new Map<string, number>();

function hslToHex(h: number, s: number, l: number): string {
    l /= 100;
    const a = s * Math.min(l, 1 - l) / 100;
    const f = (n: any) => {
        const k = (n + h / 30) % 12;
        const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        let hex = Math.round(255 * color).toString(16);
        if (hex.length < 2) {
            hex = '0' + hex;
        }
        return hex;
    };
    return `#${f(0)}${f(8)}${f(4)}`;
}

export const DEFAULT_CONFIG = {
    id: 'Sandevistan',
    msPerImage: 50,
    imageDuration: 2500,
    sound: { ...DEFAULT_SOUND_CONFIG },
};

function create(token: Token, config: SandevistanConfig = {}): Sequence {
    config = settingsOverride(tokenMovement.sanitizeConfig(config));
    const { id, sound } = adapter.mergeObject(DEFAULT_CONFIG, config);
    const label = tokenMovement.getLabel(id, token);

    const sequence = new Sequence();
    applySound(sequence, sound);
    sequence.thenDo(async () => {
    if (game.modules.get('fxmaster')?.active)
        await FXMASTER.filters.switch("SandyfilterID", "color", {
            color: { value: "#76feb1", apply: true },
            saturation: 0.9,
            contrast: 1.3,
            brightness: 1.1,
            gamma: 0.9,
            skipFading: true,
        });
    });

    sequence.wait(1000);

    sequence.effect()
        .name(label)
        .atLocation(token)
        .file(closest("jb2a.token_stage.round.green.02.02"))
        .scaleToObject(1.2)
        .filter("ColorMatrix", { hue: 50 })
        .playbackRate(2)
        .duration(3000)
        .attachTo(token)
        .aboveLighting()
        .persist()
        .zIndex(2);

    sequence.effect()
        .delay(250)
        .name(label)
        .atLocation(token)
        .file(closest("jb2a.token_stage.round.green.02.02"))
        .scaleToObject(1.2)
        .filter("ColorMatrix", { hue: 25 })
        .filter("Blur", { blurX: 30, blurY: 0 })
        .aboveLighting()
        .attachTo(token)
        .duration(2750)
        .playbackRate(2)
        .persist()
        .zIndex(1);

    return sequence;
}

async function play(token: Token, config: SandevistanConfig = {}): Promise<any> {
    const mergedConfig = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    await tokenMovement.start(token, 'sandevistan', mergedConfig);
    const sequence = create(token, mergedConfig);
    if (sequence) return sequence.play();
}

async function stop(token: Token, config: SandevistanConfig = {}): Promise<void> {
    const { id, imageDuration } = adapter.mergeObject(DEFAULT_CONFIG, tokenMovement.sanitizeConfig(config));
    const label = tokenMovement.getLabel(id, token);
    if (token.id) hueIterations.delete(token.id);
    await tokenMovement.stop(token, id);

    const endSequence = new Sequence();
    endSequence.thenDo(async () => {
        Sequencer.EffectManager.endEffects({ name: `${label} - Trail` });
        if (imageDuration <= 0) {
            function imagesRemoved() { return Sequencer.EffectManager.getEffects({ name: `${label} - Trail` }).length === 0; }
            await time.waitUntil(imagesRemoved, { timeout: 5000 });
        }

        Sequencer.EffectManager.endEffects({ name: label, object: token });
        if (game.modules.get('fxmaster')?.active) {
            FXMASTER.filters.switch('SandyfilterID', 'color', {
                color: { value: '#ffffff', apply: false },
            });
        }
    });
    await endSequence.play();
}

function travelSequence(
    token: Token,
    config: SandevistanConfig,
    movementContext: TokenMovementContext
): Sequence {
    const { travelTime, label } = movementContext;
    const msPerImage = config.msPerImage ?? DEFAULT_CONFIG.msPerImage;
    const imageDuration = config.imageDuration ?? DEFAULT_CONFIG.imageDuration;
    const tokenId = token.id ?? '';
    const priorIterations = hueIterations.get(tokenId) ?? config.hueIteration ?? 0;

    let seq = new Sequence();
    const repeats = msPerImage > 0 ? Math.max(1, Math.ceil(travelTime / msPerImage)) : 0;

    for (let i = 0; i < repeats; i++) {
        const hue = (15.5 * (i + priorIterations)) % 360;
        const color = hslToHex(hue, 100, 50);

        seq = seq.effect()
            .atLocation(token)
            .name(`${label} - Trail`);
        if (imageDuration > 0) seq = seq.duration(imageDuration);
        else seq = seq.persist();
        seq = seq.delay(msPerImage * i)
            .copySprite(token)
            .spriteRotation(-adapter.getTokenRotation(token))
            .scaleToObject(1, { considerTokenScale: true })
            .belowTokens()
            .opacity(1)
            .tint(color)
            .extraEndDuration(500)
            .zIndex(0);
    }

    if (tokenId) hueIterations.set(tokenId, priorIterations + repeats);
    return seq;
}

async function movement(
    token: Token,
    movementContext: TokenMovementContext,
    config: SandevistanConfig = {}
): Promise<any> {
    if (!token || !movementContext) return;
    const mergedConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const travelSeq = travelSequence(token, mergedConfig, movementContext);
    return travelSeq.play();
}

tokenMovement.registerHandler('sandevistan', movement, { defaultId: DEFAULT_CONFIG.id });


export const sandevistan = {
    create,
    play,
    stop,
    macro: {
        movement,
    },
    default_config: DEFAULT_CONFIG,
};

adapter.autorec.register("sandevistan", "effect", "eskie.effect.sandevistan", DEFAULT_CONFIG, "0.0.1", "Sandevistan", { systems: ['cyberpunk'] });

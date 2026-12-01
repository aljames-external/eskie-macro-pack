// Original Author: Unknown (from discord)
// Modular Conversion: bakanabaka

import { closest } from "../../../lib/filemanager.js";

import { adapter } from "../../../adapters/index.js";
import { applySound, DEFAULT_SOUND_CONFIG } from "../../utils/sound.js";
import { normalizeTargets, TargetInput } from "../../utils/targets.js";
const DEFAULT_CONFIG = {
    position: undefined,
    sound: { ...DEFAULT_SOUND_CONFIG },
};

async function create(targets: TargetInput, config: any = {}) {
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    const targetList = normalizeTargets(targets);
    const sequence = new Sequence();
    applySound(sequence, mConfig.sound);

    // AOE effects
    sequence.effect()
        .file(closest("jb2a.sleep.cloud.01.dark_orangepurple"))
        .scaleIn(0, 500, { ease: "easeOutQuint" })
        .fadeOut(1000)
        .atLocation(mConfig.position)
        .duration(1000)
        .size(5, { gridUnits: true })
        .zIndex(3);

    sequence.effect()
        .file(closest("jb2a.extras.tmfx.border.circle.outpulse.02.normal"))
        .atLocation(mConfig.position)
        .size(5, { gridUnits: true })
        .duration(1000)
        .fadeOut(1000)
        .opacity(0.5)
        .zIndex(1);

    sequence.effect()
        .file(closest("jb2a.particles.outward.orange.02.03"))
        .scaleIn(0, 500, { ease: "easeOutQuint" })
        .fadeOut(2000)
        .atLocation(mConfig.position)
        .duration(3000)
        .size(5.5, { gridUnits: true })
        .animateProperty('spriteContainer', 'position.y', { from: 0, to: 100, duration: 3000 })
        .zIndex(5);

    // Target effects (concurrent across all targets)
    for (const target of targetList) {
        sequence.effect()
            .file(closest("jb2a.sleep.symbol.dark_orangepurple"))
            .scaleIn(0, 500, { ease: "easeOutQuint" })
            .fadeOut(1000)
            .atLocation(target)
            .attachTo(target, { bindRotation: false, bindAlpha: false })
            .persist()
            .scaleToObject(2, { considerTokenScale: true })
            .name(`Sleep-${target.id}`);
    }

    return sequence;
}

async function play(targets: TargetInput, config: any = {}) {
    const mConfig = adapter.mergeObject(DEFAULT_CONFIG, config);
    let position = mConfig.position;
    const crosshairConfig = {
        size: 5,
        icon: 'icons/magic/control/sleep-bubble-purple.webp',
        label: 'Sleep',
        tag: 'sleep',
        t: 'circle',
        drawIcon: true,
        drawOutline: true,
        interval: -1,
    };

    if (!position) {
        mConfig.position = await Sequencer.Crosshair.show(crosshairConfig);
        if (!mConfig.position.x) return;
    }

    const sequence = await create(targets, mConfig);
    if (sequence) { return sequence.play(); }
}

function stop(targets: TargetInput, _config: any = {}) {
    const targetList = normalizeTargets(targets);
    for (const t of targetList) {
        Sequencer.EffectManager.endEffects({ name: `Sleep-${t.id}` });
    }
}

export const sleep = {
    create,
    play,
    stop,
    default_config: DEFAULT_CONFIG,
};

import '../setup.js';
import test from 'node:test';
import assert from 'node:assert/strict';

import { effect } from '../../src/animation/effects/index.js';
import { adapter } from '../../src/adapters/index.js';
import { MODULE_ID } from '../../src/lib/constants.js';
import { KNOWN_STANDALONE_MACROS } from '../../src/lib/standalone-macros.js';
import {
    installRecordingSequence,
    assertSequencer431MotionContracts,
    makeToken,
    makeTile,
} from '../helpers/motion-contract.js';
import { runStandaloneMacro } from '../helpers/standalone-runner.js';

const TEST_DB_PATHS = [
    'eskie.casting.divine.01.center.one_shot.yellow',
    'eskie.casting.divine.01.center.one_shot.white',
    'eskie.casting.divine.01.side.one_shot.yellow',
    'eskie.casting.divine.01.side.one_shot.white',
    'eskie.casting.divine.01.side.one_shot.green',
    'eskie.casting.arcane.01.side.one_shot.white',
    'eskie.casting.arcane.01.side.one_shot.yellow',
    'eskie.casting.physical.02.center.one_shot.yellow',
    'eskie.attack.melee.generic.01.slashing.medium.yellow.slow.03',
    'eskie.attack.melee.generic.01.slashing.medium.yellow.fast.03',
    'eskie.attack.ranged.arrow.01.physical.heavy.yellow.normal',
    'eskie.environment.lighting.god_ray.01.yellow',
    'eskie.environment.lighting.god_ray.02.yellow',
    'eskie.environment.lighting.god_ray.02.white',
    'eskie.environment.lighting.shine.01.gold',
    'eskie.environment.lighting.shine.01.rainbow',
    'eskie.damage.radiant.01.yellow',
    'eskie.damage.necrotic.01.teal',
    'eskie.damage.psychic.01.pink',
    'eskie.buff.one_shot.simple.orange',
    'eskie.buff.one_shot.simple.blue',
    'eskie.buff.one_shot.health.green',
    'eskie.pulse.energy.01.yellow',
    'eskie.emote.shout.01',
    'eskie.emote.angry.02',
    'eskie.emote.love.01',
    'eskie.emote.laugh.02.yellow',
    'eskie.smoke.07.white',
    'eskie.nature.flower.particle.01.red',
    'eskie.aura.token.ribbon.02.teal',
    'eskie.aura.token.ribbon.02.blue',
    'eskie.star.twinkling_star.01.yellowwhite',
    'eskie.star.twinkling_star.02.blue',
    'eskie.lightning.02.purple',
    'eskie.symbol.evil_face.01.purple',
    'eskie.crosshair.reticle.generic_01.white',
    'jb2a.bless.200px.intro.yellow',
    'jb2a.bless.200px.loop.yellow',
    'jb2a.bless.200px.loop.blue',
    'jb2a.guiding_bolt.02.yellow',
    'jb2a.impact.002.yellow',
    'jb2a.impact.010.green',
    'jb2a.ward.star.yellow.01',
    'jb2a.healing_generic.200px.yellow02',
    'jb2a.butterflies.single.blue',
    'jb2a.soundwave.02.purple',
    'jb2a.extras.tmfx.inflow.circle.04',
    'jb2a.toll_the_dead.blue.shockwave',
    'blfx.misc.audio_animation.bell_alarm.1.loop_fast.color2',
];

function withAssetModules(extra = []) {
    const origModules = game.modules;
    const origGetPathsUnder = Sequencer.Database.getPathsUnder;
    const mods = new Map([
        ['jb2a_patreon', { id: 'jb2a_patreon', active: true }],
        ['eskie-effects', { id: 'eskie-effects', active: true }],
    ]);
    for (const id of extra) mods.set(id, { id, active: true });
    game.modules = mods;
    Sequencer.Database.getPathsUnder = (prefix) => {
        const parts = prefix.split('.');
        const nextSet = new Set();
        for (const full of TEST_DB_PATHS) {
            const fp = full.split('.');
            if (fp.length > parts.length && parts.every((seg, i) => fp[i] === seg)) {
                nextSet.add(fp[parts.length]);
            }
        }
        return Array.from(nextSet);
    };
    return () => {
        game.modules = origModules;
        Sequencer.Database.getPathsUnder = origGetPathsUnder;
    };
}

function makeStatefulToken(id, x, y, rotation = 0, width = 1, height = 1, light = {}) {
    const tok = makeToken(id, x, y, rotation, width, height);
    const flags = new Map();
    const updates = [];
    tok.document.light = { ...light };
    tok.document.toObject = () => ({ light: { ...tok.document.light } });
    tok.document.getFlag = (scope, key) => flags.get(`${scope}.${key}`);
    tok.document.setFlag = async (scope, key, value) => {
        flags.set(`${scope}.${key}`, value);
    };
    tok.document.unsetFlag = async (scope, key) => {
        flags.delete(`${scope}.${key}`);
    };
    tok.document.update = async (data) => {
        updates.push(data);
        for (const [k, v] of Object.entries(data)) {
            if (k.startsWith('light.')) {
                const sub = k.slice(6);
                if (sub.startsWith('animation.')) {
                    tok.document.light.animation = tok.document.light.animation ?? {};
                    tok.document.light.animation[sub.slice(10)] = v;
                } else {
                    tok.document.light[sub] = v;
                }
            }
        }
    };
    tok._flags = flags;
    tok._updates = updates;
    return tok;
}

test('all 13 discord-updates effects are exported with standard contracts, autorec registrations, and standalone macros', () => {
    const expectedEffects = [
        { key: 'bless', autorec: [{ menu: 'ontoken', label: 'Bless', version: '0.0.2' }, { menu: 'aefx', label: 'Bless', version: '0.0.2' }], macro: 'bless.js' },
        { key: 'guidingBolt', autorec: [{ menu: 'range', label: 'Guiding Bolt', version: '0.0.1' }, { menu: 'aefx', label: 'Guiding Bolt', version: '0.0.1' }], macro: 'guiding-bolt.js' },
        { key: 'healingWord', autorec: [{ menu: 'range', label: 'Healing Word', version: '0.0.2' }, { menu: 'range', label: 'Mass Healing Word', version: '0.0.2' }], macro: 'healing-word.js' },
        { key: 'sanctuary', autorec: [{ menu: 'range', label: 'Sanctuary', version: '0.0.1' }, { menu: 'aefx', label: 'Sanctuary', version: '0.0.1' }], macro: 'sanctuary.js' },
        { key: 'viciousMockery', autorec: [{ menu: 'range', label: 'Vicious Mockery', version: '0.0.1' }], macro: 'vicious-mockery.js' },
        { key: 'elegantManeuver', autorec: [{ menu: 'ontoken', label: 'Elegant Maneuver', version: '0.0.1' }], macro: 'elegant-maneuvers.js' },
        { key: 'guidance', autorec: [{ menu: 'range', label: 'Guidance', version: '0.0.1' }, { menu: 'aefx', label: 'Guidance', version: '0.0.1' }], macro: 'guidance.js' },
        { key: 'light', autorec: [{ menu: 'ontoken', label: 'Light', version: '0.0.1' }], macro: 'light.js' },
        { key: 'panache', autorec: [{ menu: 'range', label: 'Panache', version: '0.0.1' }], macro: 'panache.js' },
        { key: 'sacredFlame', autorec: [{ menu: 'range', label: 'Sacred Flame', version: '0.0.1' }], macro: 'sacred-flame.js' },
        { key: 'silveryBarbs', autorec: [{ menu: 'range', label: 'Silvery Barbs', version: '0.0.1' }], macro: 'silvery-barbs.js' },
        { key: 'tashasHideousLaughter', autorec: [{ menu: 'range', label: "Tasha's Hideous Laughter", version: '0.0.1' }, { menu: 'aefx', label: "Tasha's Hideous Laughter", version: '0.0.1' }], macro: 'tashas-hideous-laughter.js' },
        { key: 'tollTheDead', autorec: [{ menu: 'range', label: 'Toll the Dead', version: '0.0.1' }], macro: 'toll-the-dead.js' },
    ];

    assert.equal(effect.elegantManeuvers, effect.elegantManeuver, 'elegantManeuvers alias must point to elegantManeuver');

    for (const item of expectedEffects) {
        const mod = effect[item.key];
        assert.ok(mod, `effect.${item.key} must exist`);
        assert.equal(typeof mod.create, 'function', `effect.${item.key}.create must be a function`);
        assert.equal(typeof mod.play, 'function', `effect.${item.key}.play must be a function`);
        assert.equal(typeof mod.stop, 'function', `effect.${item.key}.stop must be a function`);
        assert.ok(mod.default_config, `effect.${item.key}.default_config must exist`);
        assert.ok(mod.default_config.sound, `effect.${item.key}.default_config.sound must exist`);
        assert.ok(KNOWN_STANDALONE_MACROS.includes(item.macro), `${item.macro} must be registered in KNOWN_STANDALONE_MACROS`);

        for (const reg of item.autorec) {
            const menuEntries = adapter.autorec.aa.menu[reg.menu] ?? [];
            const entry = menuEntries.find((e) => e.label === reg.label);
            assert.ok(entry, `${reg.label} must be registered in AA menu '${reg.menu}'`);
            assert.equal(entry.metaData.version, reg.version, `${reg.label} (${reg.menu}) version mismatch`);
        }
    }
});

test('bless uses new divine god-ray cast baseline, darkened map, persistent active effect loop, and clean stop()', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();
    const origBg = canvas.scene.background;
    const origEnd = Sequencer.EffectManager.endEffects;
    const ended = [];
    Sequencer.EffectManager.endEffects = async (opts) => { ended.push(opts); };
    canvas.scene.background = { src: 'maps/temple.webp', offsetX: 10, offsetY: 20 };

    try {
        const caster = makeToken('bl1', 100, 100);
        const ally1 = makeToken('bl2', 300, 100);
        const ally2 = makeToken('bl3', 300, 200);

        const seq = effect.bless.create(caster, [ally1, ally2]);
        assert.ok(seq);
        const effects = rec.sequences[0].sections.filter((s) => s.type === 'effect');
        const files = effects.map((e) => e.calls.find((c) => c.method === 'file')?.args[0]);

        assert.ok(files.includes('maps/temple.webp'), 'darkMap overlay must render scene background');
        assert.ok(files.includes('eskie.casting.divine.01.center.one_shot.yellow'));
        assert.ok(files.includes('eskie.environment.lighting.god_ray.02.yellow'));
        assert.equal(files.filter((f) => f === 'jb2a.bless.200px.intro.yellow').length, 2);
        assert.equal(files.filter((f) => f === 'jb2a.bless.200px.loop.yellow').length, 2);

        // Non-persistent mode omits loop
        const nonPersistSeq = effect.bless.effect.create(ally1, { persist: false });
        assert.ok(nonPersistSeq);
        const npFiles = rec.sequences[rec.sequences.length - 1].sections
            .filter((s) => s.type === 'effect')
            .map((e) => e.calls.find((c) => c.method === 'file')?.args[0]);
        assert.deepEqual(npFiles, ['jb2a.bless.200px.intro.yellow']);

        await effect.bless.effect.stop(ally1);
        assert.deepEqual(ended, [{ name: 'bless - Token bl2', object: ally1 }]);
    } finally {
        canvas.scene.background = origBg;
        Sequencer.EffectManager.endEffects = origEnd;
        restoreMods();
        rec.restore();
    }
});

test('guidingBolt and sanctuary enforce Stop Section Exclusivity with counter-rotated copySprite Glow and zero premature thenDo', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();
    const origEnd = Sequencer.EffectManager.endEffects;
    const ended = [];
    Sequencer.EffectManager.endEffects = async (opts) => { ended.push(opts); };

    try {
        const caster = makeToken('gs1', 100, 100);
        const target = makeToken('gs2', 400, 100, 45);

        // Guiding Bolt
        const gbSeq = await effect.guidingBolt.create(caster, target);
        assert.ok(gbSeq);
        const gbRecorded = rec.sequences[0];
        assert.equal(gbRecorded.sections.some((s) => s.type === 'thenDo'), false, 'guidingBolt create() must not end effects in thenDo');
        const gbEffects = gbRecorded.sections.filter((s) => s.type === 'effect');
        const gbCopySprites = gbEffects.filter((e) => e.calls.some((c) => c.method === 'copySprite'));
        assert.equal(gbCopySprites.length, 2);
        for (const cs of gbCopySprites) {
            assert.equal(cs.calls.find((c) => c.method === 'spriteRotation')?.args[0], -45);
        }
        const gbPersist = gbEffects.filter((e) => e.calls.some((c) => c.method === 'persist'));
        assert.equal(gbPersist.length, 2);
        for (const p of gbPersist) {
            assert.equal(p.calls.some((c) => c.method === 'waitUntilFinished'), false);
        }

        await effect.guidingBolt.stop(target);
        assert.deepEqual(ended[0], { name: 'Token gs2 Guiding Bolt', object: target });

        // Sanctuary
        const sancSeq = await effect.sanctuary.create(caster, target);
        assert.ok(sancSeq);
        const sancRecorded = rec.sequences[1];
        assert.equal(sancRecorded.sections.some((s) => s.type === 'thenDo'), false, 'sanctuary create() must not end effects in thenDo');
        const sancEffects = sancRecorded.sections.filter((s) => s.type === 'effect');
        const sancPersist = sancEffects.filter((e) => e.calls.some((c) => c.method === 'persist'));
        assert.equal(sancPersist.length, 4, 'god ray + butterflies + bless loop + glow silhouette');
        const sancGlow = sancPersist.find((e) => e.calls.some((c) => c.method === 'copySprite'));
        assert.equal(sancGlow.calls.find((c) => c.method === 'spriteRotation')?.args[0], -45);

        await effect.sanctuary.stop(target);
        assert.deepEqual(ended[1], { name: 'Token gs2 Sanctuary', object: target });
    } finally {
        Sequencer.EffectManager.endEffects = origEnd;
        restoreMods();
        rec.restore();
    }
});

test('healingWord supports multi-target (Mass Healing Word), DialogV2 prompt cancellation, and new shout/text effects', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();
    const origFoundry = globalThis.foundry;

    try {
        const caster = makeToken('hw1', 100, 100);
        const ally1 = makeToken('hw2', 300, 100, 90);
        const ally2 = makeToken('hw3', 300, 200, 180);

        const seq = await effect.healingWord.create(caster, [ally1, ally2], { word: 'Rise!' });
        assert.ok(seq);
        const effects = rec.sequences[0].sections.filter((s) => s.type === 'effect');
        const texts = effects.filter((e) => e.calls.some((c) => c.method === 'text'));
        assert.equal(texts.length, 4, 'shadow + glow text for each of 2 targets');
        assert.ok(texts.every((t) => t.calls.find((c) => c.method === 'text')?.args[0] === 'Rise!'));

        const copySprites = effects.filter((e) => e.calls.some((c) => c.method === 'copySprite'));
        assert.equal(copySprites.length, 2);
        assert.equal(copySprites[0].calls.find((c) => c.method === 'spriteRotation')?.args[0], -90);
        assert.equal(copySprites[1].calls.find((c) => c.method === 'spriteRotation')?.args[0], -180);

        // Prompt cancellation returns null
        globalThis.foundry = {
            ...(origFoundry ?? {}),
            applications: { api: { DialogV2: { prompt: async () => null } } },
        };
        const cancelled = await effect.healingWord.create(caster, [ally1], { promptWord: true });
        assert.equal(cancelled, null);
    } finally {
        globalThis.foundry = origFoundry;
        restoreMods();
        rec.restore();
    }
});

test('viciousMockery, sacredFlame, and tollTheDead build valid sequences and guard optional BLFX bell asset', async () => {
    const rec = installRecordingSequence();
    const restoreNoBlfx = withAssetModules();

    try {
        const caster = makeToken('vm1', 100, 100);
        const target = makeToken('vm2', 400, 100, 60);

        // Vicious Mockery
        const vmSeq = await effect.viciousMockery.create(caster, target);
        assert.ok(vmSeq);
        const vmFiles = rec.sequences[0].sections
            .filter((s) => s.type === 'effect')
            .map((e) => e.calls.find((c) => c.method === 'file')?.args[0])
            .filter(Boolean);
        assert.ok(vmFiles.includes('eskie.emote.shout.01'));
        assert.ok(vmFiles.includes('jb2a.soundwave.02.purple'));
        assert.ok(vmFiles.includes('eskie.damage.psychic.01.pink'));
        assert.equal(vmFiles.filter((f) => f === 'eskie.symbol.evil_face.01.purple').length, 3);
        // Backwards-compatible cast / impact sub-APIs still work
        assert.ok(await effect.viciousMockery.cast.create(caster));
        assert.ok(await effect.viciousMockery.impact.create(target));

        // Sacred Flame
        const sfSeq = await effect.sacredFlame.create(caster, target);
        assert.ok(sfSeq);
        const sfFiles = rec.sequences[3].sections
            .filter((s) => s.type === 'effect')
            .map((e) => e.calls.find((c) => c.method === 'file')?.args[0])
            .filter(Boolean);
        assert.ok(sfFiles.includes('eskie.casting.divine.01.side.one_shot.yellow'));
        assert.ok(sfFiles.includes('eskie.environment.lighting.god_ray.01.yellow'));
        assert.ok(sfFiles.includes('eskie.damage.radiant.01.yellow'));

        // Toll the Dead WITHOUT BLFX installed must omit blfx bell cleanly
        const ttdNoBlfx = await effect.tollTheDead.create(caster, target);
        assert.ok(ttdNoBlfx);
        const ttdFilesNoBlfx = rec.sequences[4].sections
            .filter((s) => s.type === 'effect')
            .map((e) => e.calls.find((c) => c.method === 'file')?.args[0])
            .filter(Boolean);
        assert.equal(ttdFilesNoBlfx.some((f) => f.startsWith('blfx.')), false, 'must skip optional BLFX bell when BLFX is inactive');
        assert.ok(ttdFilesNoBlfx.includes('jb2a.toll_the_dead.blue.shockwave'));
        assert.ok(ttdFilesNoBlfx.includes('eskie.damage.necrotic.01.teal'));
    } finally {
        restoreNoBlfx();
    }

    // Toll the Dead WITH BLFX installed includes the tolling bell
    const restoreWithBlfx = withAssetModules(['boss-loot-assets-premium']);
    try {
        const caster = makeToken('ttd1', 100, 100);
        const target = makeToken('ttd2', 400, 100);
        const ttdWithBlfx = await effect.tollTheDead.create(caster, target);
        assert.ok(ttdWithBlfx);
        const ttdFiles = rec.sequences[rec.sequences.length - 1].sections
            .filter((s) => s.type === 'effect')
            .map((e) => e.calls.find((c) => c.method === 'file')?.args[0])
            .filter(Boolean);
        assert.ok(ttdFiles.includes('blfx.misc.audio_animation.bell_alarm.1.loop_fast.color2'));
    } finally {
        restoreWithBlfx();
        rec.restore();
    }
});

test('elegantManeuver uses dual-axis .motion().oscillate(), counter-rotated afterimages, and skips motion on trap proxies', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();

    try {
        const token = makeToken('em1', 100, 100, 30);
        const seq = await effect.elegantManeuver.create(token);
        assert.ok(seq);
        assertSequencer431MotionContracts(rec.sequences[0], 'elegantManeuver');

        const motions = rec.sequences[0].sections.filter((s) => s.type === 'motion');
        assert.equal(motions.length, 1);
        assert.equal(motions[0].initArgs[0], token);
        const oscCalls = motions[0].calls.filter((c) => c.method === 'oscillate');
        assert.equal(oscCalls.length, 2, 'parallel y + x figure-8 oscillation');

        const afterimage = rec.sequences[0].sections.find((s) => s.type === 'effect' && s.calls.some((c) => c.method === 'copySprite'));
        assert.equal(afterimage.calls.find((c) => c.method === 'spriteRotation')?.args[0], -30);

        // Trap proxy safety
        const proxy = { ...token, isTrapCasterProxy: true };
        const proxySeq = await effect.elegantManeuver.create(proxy);
        assert.ok(proxySeq);
        assert.equal(rec.sequences[1].sections.filter((s) => s.type === 'motion').length, 0);
    } finally {
        restoreMods();
        rec.restore();
    }
});

test('guidance handles ally and self-cast cleanly, avoids waitUntilFinished on persist, and cleans up in stop()', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();
    const origEnd = Sequencer.EffectManager.endEffects;
    const ended = [];
    Sequencer.EffectManager.endEffects = async (opts) => { ended.push(opts); };

    try {
        const caster = makeToken('gd1', 100, 100);
        const ally = makeToken('gd2', 200, 100);

        // Ally cast rotates toward ally
        await effect.guidance.create(caster, ally);
        const allyEffects = rec.sequences[0].sections.filter((s) => s.type === 'effect');
        assert.equal(allyEffects[0].calls.some((c) => c.method === 'rotateTowards'), true);
        const persistShine = allyEffects.find((e) => e.calls.some((c) => c.method === 'persist'));
        assert.ok(persistShine);
        assert.equal(persistShine.calls.some((c) => c.method === 'waitUntilFinished'), false);

        // Self-cast skips rotateTowards
        await effect.guidance.create(caster, caster);
        const selfEffects = rec.sequences[1].sections.filter((s) => s.type === 'effect');
        assert.equal(selfEffects[0].calls.some((c) => c.method === 'rotateTowards'), false);

        await effect.guidance.stop(ally);
        assert.deepEqual(ended, [{ name: 'Token gd2 Guidance', object: ally }]);
    } finally {
        Sequencer.EffectManager.endEffects = origEnd;
        restoreMods();
        rec.restore();
    }
});

test('light handles both Token and Tile targets, persists light state, and restores illumination exclusively in stop()', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();
    const origEnd = Sequencer.EffectManager.endEffects;
    const origTiles = canvas.tiles;
    const origTokens = canvas.tokens;
    const origLights = canvas.scene.lights;
    const origCreateDocs = canvas.scene.createEmbeddedDocuments;
    const origDeleteDocs = canvas.scene.deleteEmbeddedDocuments;

    const ended = [];
    const createdLights = [];
    const deletedLightIds = [];
    const sceneLightDocs = [];

    Sequencer.EffectManager.endEffects = async (opts) => { ended.push(opts); };
    canvas.scene.lights = { contents: sceneLightDocs };
    canvas.scene.createEmbeddedDocuments = async (type, docs) => {
        const created = docs.map((d, i) => ({ id: `al-${createdLights.length + i + 1}`, ...d }));
        createdLights.push(...created);
        sceneLightDocs.push(...created);
        return created;
    };
    canvas.scene.deleteEmbeddedDocuments = async (_type, ids) => {
        deletedLightIds.push(...ids);
        return ids;
    };

    try {
        const caster = makeStatefulToken('lt1', 100, 100, 0, 1, 1, { bright: 5, dim: 10, color: '#ff0000' });
        const tile = makeTile('tile1', 300, 300, 200, 200, 35);
        canvas.tokens = { controlled: [caster], placeables: [caster] };
        canvas.tiles = { placeables: [tile] };

        // 1. Token target (self)
        const tokenSeq = await effect.light.create(caster, { target: caster });
        assert.ok(tokenSeq);
        const tokenRecorded = rec.sequences[0];
        const tokenThenDos = tokenRecorded.sections.filter((s) => s.type === 'thenDo');
        assert.equal(tokenThenDos.length, 1, 'only light application thenDo, zero premature teardown');
        await tokenThenDos[0].initArgs[0]();
        assert.equal(caster.document.light.bright, 20);
        assert.equal(caster.document.light.dim, 40);
        assert.equal(caster.document.getFlag(MODULE_ID, 'lightOriginal').bright, 5);

        await effect.light.stop(caster, { target: caster });
        assert.equal(caster.document.light.bright, 5, 'stop() must restore original token bright light');
        assert.equal(caster.document.light.dim, 10, 'stop() must restore original token dim light');
        assert.equal(caster.document.getFlag(MODULE_ID, 'lightOriginal'), undefined, 'stop() must unset lightOriginal flag');
        assert.deepEqual(ended[0], { name: 'Token lt1 Light', object: caster });

        // 2. Tile target
        const tileSeq = await effect.light.create(caster, { target: tile });
        assert.ok(tileSeq);
        const tileRecorded = rec.sequences[1];
        const tileEffects = tileRecorded.sections.filter((s) => s.type === 'effect');
        const tileGlow = tileEffects.find((e) => e.calls.some((c) => c.method === 'copySprite'));
        assert.equal(tileGlow.calls.find((c) => c.method === 'spriteRotation')?.args[0], -35);

        const tileThenDo = tileRecorded.sections.find((s) => s.type === 'thenDo');
        await tileThenDo.initArgs[0]();
        assert.equal(createdLights.length, 1);
        assert.equal(createdLights[0].x, 400);
        assert.equal(createdLights[0].y, 400);
        assert.equal(createdLights[0].flags[MODULE_ID].lightEffect, true);

        await effect.light.stop(caster, { target: tile });
        assert.deepEqual(deletedLightIds, ['al-1']);

        // 3. Disabled targeting warns and returns null
        const disabledToken = await effect.light.create(caster, { target: caster, castToken: false });
        assert.equal(disabledToken, null);
        const disabledTile = await effect.light.create(caster, { target: tile, castTile: false });
        assert.equal(disabledTile, null);
    } finally {
        Sequencer.EffectManager.endEffects = origEnd;
        canvas.tiles = origTiles;
        canvas.tokens = origTokens;
        canvas.scene.lights = origLights;
        canvas.scene.createEmbeddedDocuments = origCreateDocs;
        canvas.scene.deleteEmbeddedDocuments = origDeleteDocs;
        restoreMods();
        rec.restore();
    }
});

test('panache supports hostile noise/oscillate and non-hostile center-invariant moveBy, plus endEffectsAndMotions stop()', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();
    const origEndFx = Sequencer.EffectManager.endEffects;
    const origEndMotion = Sequencer.MotionManager.endMotions;
    const endedFx = [];
    const endedMotion = [];
    Sequencer.EffectManager.endEffects = async (opts) => { endedFx.push(opts); };
    Sequencer.MotionManager.endMotions = (t, opts) => { endedMotion.push({ t, opts }); return 1; };

    try {
        const caster = makeToken('pn1', 100, 100);
        const target = makeToken('pn2', 200, 100);

        // Hostile branch
        await effect.panache.create(caster, target, { hostile: true });
        assertSequencer431MotionContracts(rec.sequences[0], 'panache-hostile');
        const hostileMotion = rec.sequences[0].sections.find((s) => s.type === 'motion');
        assert.ok(hostileMotion.calls.some((c) => c.method === 'noise'));
        assert.ok(hostileMotion.calls.some((c) => c.method === 'oscillate'));

        // Non-hostile branch uses center-invariant moveBy (never literal moveTo)
        await effect.panache.create(caster, target, { hostile: false });
        assertSequencer431MotionContracts(rec.sequences[1], 'panache-friendly');
        const friendlyMotion = rec.sequences[1].sections.find((s) => s.type === 'motion');
        assert.equal(friendlyMotion.calls.some((c) => c.method === 'moveTo'), false);
        const moveBy = friendlyMotion.calls.find((c) => c.method === 'moveBy');
        assert.deepEqual(moveBy.args[0], { y: -0.05 });
        assert.equal(moveBy.args[1].gridUnits, true);

        await effect.panache.stop(target);
        assert.equal(endedMotion.length, 1);
        assert.equal(endedMotion[0].t, target);
        assert.deepEqual(endedMotion[0].opts, { name: 'Token pn2 Panache' });
        assert.deepEqual(endedFx, [{ name: 'Token pn2 Panache', object: target }]);
    } finally {
        Sequencer.EffectManager.endEffects = origEndFx;
        Sequencer.MotionManager.endMotions = origEndMotion;
        restoreMods();
        rec.restore();
    }
});

test('silveryBarbs animates disruption + optional ally empowerment with Sequencer .motion() contracts', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();

    try {
        const caster = makeToken('sb1', 100, 100);
        const enemy = makeToken('sb2', 400, 100);
        const ally = makeToken('sb3', 200, 300);

        // 2-target mode
        const seq2 = await effect.silveryBarbs.create(caster, [enemy, ally]);
        assert.ok(seq2);
        assertSequencer431MotionContracts(rec.sequences[0], 'silveryBarbs-2targets');
        const motions2 = rec.sequences[0].sections.filter((s) => s.type === 'motion');
        assert.equal(motions2.length, 2);
        assert.equal(motions2[0].initArgs[0], enemy);
        assert.equal(motions2[1].initArgs[0], ally);

        // 1-target mode gracefully skips ally phase
        const seq1 = await effect.silveryBarbs.create(caster, [enemy]);
        assert.ok(seq1);
        assertSequencer431MotionContracts(rec.sequences[1], 'silveryBarbs-1target');
        const motions1 = rec.sequences[1].sections.filter((s) => s.type === 'motion');
        assert.equal(motions1.length, 1);
        assert.equal(motions1[0].initArgs[0], enemy);

        // Empty targets returns null
        assert.equal(await effect.silveryBarbs.create(caster, []), null);
    } finally {
        restoreMods();
        rec.restore();
    }
});

test('tashasHideousLaughter uses ignoreMotion shadow, center-invariant hop, persistent rolling motion, and scoped stop() rotation restore', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();
    const origEndFx = Sequencer.EffectManager.endEffects;
    const origEndMotion = Sequencer.MotionManager.endMotions;
    const origEndAllMotions = Sequencer.MotionManager.endAllMotions;

    const endedFx = [];
    const endedMotion = [];
    let endAllCalled = false;

    Sequencer.EffectManager.endEffects = async (opts) => { endedFx.push(opts); };
    Sequencer.MotionManager.endMotions = (t, opts) => { endedMotion.push({ t, opts }); return 1; };
    Sequencer.MotionManager.endAllMotions = () => { endAllCalled = true; return 0; };

    try {
        const caster = makeToken('thl1', 100, 100);
        const target = makeStatefulToken('thl2', 300, 100, 135);

        const seq = await effect.tashasHideousLaughter.create(caster, target);
        assert.ok(seq);
        assertSequencer431MotionContracts(rec.sequences[0], 'tashasHideousLaughter');

        const recorded = rec.sequences[0];
        const shadow = recorded.sections.find((s) => s.type === 'effect' && s.calls.some((c) => c.method === 'copySprite'));
        assert.equal(shadow.calls.find((c) => c.method === 'spriteRotation')?.args[0], -135);
        assert.equal(shadow.calls.find((c) => c.method === 'atLocation')?.args[1]?.ignoreMotion, true);

        const motions = recorded.sections.filter((s) => s.type === 'motion');
        assert.equal(motions.length, 2, 'hop motion + persistent rolling laughter motion');
        assert.equal(motions[0].calls.some((c) => c.method === 'moveTo'), false, 'must use center-invariant moveBy');
        assert.deepEqual(motions[0].calls.find((c) => c.method === 'moveBy')?.args[0], { y: -0.1 });
        assert.ok(motions[1].calls.some((c) => c.method === 'persist'));
        assert.equal(motions[1].calls.some((c) => c.method === 'waitUntilFinished'), false);

        // Execute save-rotation thenDo
        const saveThenDo = recorded.sections.find((s) => s.type === 'thenDo');
        await saveThenDo.initArgs[0]();
        assert.equal(target.document.getFlag(MODULE_ID, 'hideousLaughterRotation'), 135);

        // Stop must end ONLY target's scoped motion (never endAllMotions) and restore original 135deg rotation
        await effect.tashasHideousLaughter.stop(target);
        assert.equal(endAllCalled, false, 'stop() must never call endAllMotions()');
        assert.equal(endedMotion.length, 1);
        assert.equal(endedMotion[0].t, target);
        assert.deepEqual(endedMotion[0].opts, { name: 'Token thl2 Hideous Laughter' });
        assert.deepEqual(endedFx, [{ name: 'Token thl2 Hideous Laughter', object: target }]);
        assert.equal(target.document.getFlag(MODULE_ID, 'hideousLaughterRotation'), undefined);

        const restoreSeq = rec.sequences[rec.sequences.length - 1];
        const rotateCall = restoreSeq.sections.find((s) => s.type === 'animation')?.calls.find((c) => c.method === 'rotate');
        assert.equal(rotateCall?.args[0], 135, 'stop() must restore saved rotation');
    } finally {
        Sequencer.EffectManager.endEffects = origEndFx;
        Sequencer.MotionManager.endMotions = origEndMotion;
        Sequencer.MotionManager.endAllMotions = origEndAllMotions;
        restoreMods();
        rec.restore();
    }
});

test('all 13 standalone macros execute cleanly and satisfy Sequencer 4.3.1 motion contracts and toggle-off behavior', async () => {
    // 1. Bless (play + toggle off)
    const blessPlay = await runStandaloneMacro('bless.js', {
        sceneBackground: { src: 'maps/temple.webp', offsetX: 0, offsetY: 0 },
    });
    assert.ok(blessPlay.sequences.length >= 1);
    assert.ok(blessPlay.sequences[0].sections.some((s) => s.calls.some((c) => c.method === 'persist')));
    const blessOff = await runStandaloneMacro('bless.js', { activeEffects: [{ name: 'bless - Token target1' }] });
    assert.equal(blessOff.sequences.length, 0);
    assert.equal(blessOff.effectEnds.length, 1);

    // 2. Guiding Bolt (play + toggle off)
    const gbPlay = await runStandaloneMacro('guiding-bolt.js');
    assert.ok(gbPlay.sequences.length >= 1);
    assert.ok(gbPlay.sequences[0].sections.some((s) => s.calls.some((c) => c.method === 'persist')));
    const gbOff = await runStandaloneMacro('guiding-bolt.js', { activeEffects: [{ name: 'Token target1 Guiding Bolt' }] });
    assert.equal(gbOff.sequences.length, 0);
    assert.equal(gbOff.effectEnds.length, 1);

    // 3. Healing Word (DialogV2 accepted + cancelled)
    const hwPlay = await runStandaloneMacro('healing-word.js', { dialogPromptResult: 'Mend!' });
    assert.ok(hwPlay.sequences.length >= 1);
    assert.ok(hwPlay.sequences[0].sections.some((s) => s.calls.some((c) => c.method === 'text' && c.args[0] === 'Mend!')));
    const hwCancel = await runStandaloneMacro('healing-word.js', { dialogPromptResult: null });
    assert.equal(hwCancel.sequences.length, 0);

    // 4. Sanctuary (play + toggle off)
    const sancPlay = await runStandaloneMacro('sanctuary.js');
    assert.equal(sancPlay.sequences.length, 1);
    const sancOff = await runStandaloneMacro('sanctuary.js', { activeEffects: [{ name: 'Token target1 Sanctuary' }] });
    assert.equal(sancOff.sequences.length, 0);
    assert.equal(sancOff.effectEnds.length, 1);

    // 5. Vicious Mockery
    const vmPlay = await runStandaloneMacro('vicious-mockery.js');
    assert.equal(vmPlay.sequences.length, 1);

    // 6. Elegant Maneuver (.motion() verified automatically by runStandaloneMacro)
    const emPlay = await runStandaloneMacro('elegant-maneuvers.js');
    assert.equal(emPlay.sequences.length, 1);
    assert.equal(emPlay.sequences[0].sections.filter((s) => s.type === 'motion').length, 1);

    // 7. Guidance (play + toggle off)
    const gdPlay = await runStandaloneMacro('guidance.js');
    assert.equal(gdPlay.sequences.length, 1);
    const gdOff = await runStandaloneMacro('guidance.js', { activeEffects: [{ name: 'Token target1 Guidance' }] });
    assert.equal(gdOff.sequences.length, 0);
    assert.equal(gdOff.effectEnds.length, 1);

    // 8. Light (tile play with AmbientLight creation + toggle off deletion)
    const caster = makeStatefulToken('lc1', 100, 100);
    const tile = makeTile('ltile1', 300, 300, 200, 200, 15);
    const lightTilePlay = await runStandaloneMacro('light.js', {
        controlled: [caster],
        targets: [],
        tiles: [tile],
        crosshairResult: { x: 400, y: 400 },
        runThenDo: true,
    });
    assert.equal(lightTilePlay.sequences.length, 1);
    assert.equal(lightTilePlay.createdLights.length, 1);

    const lightTileOff = await runStandaloneMacro('light.js', {
        controlled: [caster],
        targets: [],
        tiles: [tile],
        activeEffects: [{ name: 'Token lc1 Light' }],
        sceneLights: lightTilePlay.sceneLights,
    });
    assert.equal(lightTileOff.sequences.length, 0);
    assert.equal(lightTileOff.effectEnds.length, 1);
    assert.deepEqual(lightTileOff.deletedLightIds, ['light-1']);

    // 9. Panache (play + toggle off)
    const pnPlay = await runStandaloneMacro('panache.js');
    assert.equal(pnPlay.sequences.length, 1);
    assert.equal(pnPlay.sequences[0].sections.filter((s) => s.type === 'motion').length, 1);
    const pnOff = await runStandaloneMacro('panache.js', { activeEffects: [{ name: 'Token target1 Panache' }] });
    assert.equal(pnOff.sequences.length, 0);
    assert.equal(pnOff.effectEnds.length, 1);
    assert.equal(pnOff.motionEnds.length, 1);

    // 10. Sacred Flame
    const sfPlay = await runStandaloneMacro('sacred-flame.js');
    assert.equal(sfPlay.sequences.length, 1);

    // 11. Silvery Barbs (2 targets + 1 target)
    const sb2 = await runStandaloneMacro('silvery-barbs.js', {
        targets: [makeToken('e1', 300, 100), makeToken('a1', 200, 200)],
    });
    assert.equal(sb2.sequences.length, 1);
    assert.equal(sb2.sequences[0].sections.filter((s) => s.type === 'motion').length, 2);
    const sb1 = await runStandaloneMacro('silvery-barbs.js', {
        targets: [makeToken('e2', 300, 100)],
    });
    assert.equal(sb1.sequences.length, 1);
    assert.equal(sb1.sequences[0].sections.filter((s) => s.type === 'motion').length, 1);

    // 12. Tasha's Hideous Laughter (play + toggle off with rotation restore)
    const thlTarget = makeStatefulToken('thlS1', 300, 100, 90);
    const thlPlay = await runStandaloneMacro('tashas-hideous-laughter.js', {
        targets: [thlTarget],
        runThenDo: true,
    });
    assert.equal(thlPlay.sequences.length, 1);
    assert.equal(thlPlay.sequences[0].sections.filter((s) => s.type === 'motion').length, 2);
    const thlOff = await runStandaloneMacro('tashas-hideous-laughter.js', {
        targets: [thlTarget],
        activeEffects: [{ name: 'Token thlS1 Hideous Laughter' }],
        activeMotionCount: 1,
    });
    assert.equal(thlOff.effectEnds.length, 1);
    assert.equal(thlOff.motionEnds.length, 1);
    assert.equal(thlOff.sequences.length, 1, 'toggle-off plays rotation restore animation');
    assert.equal(
        thlOff.sequences[0].sections.find((s) => s.type === 'animation')?.calls.find((c) => c.method === 'rotate')?.args[0],
        90
    );

    // 13. Toll the Dead (without and with BLFX)
    const ttdNoBlfx = await runStandaloneMacro('toll-the-dead.js');
    assert.equal(ttdNoBlfx.sequences.length, 1);
    const ttdWithBlfx = await runStandaloneMacro('toll-the-dead.js', {
        modules: { 'boss-loot-assets-premium': true },
    });
    assert.equal(ttdWithBlfx.sequences.length, 1);
    assert.ok(
        ttdWithBlfx.sequences[0].sections.length > ttdNoBlfx.sequences[0].sections.length,
        'BLFX active should include the tolling bell effect'
    );
});

test('multi-target animations play concurrently across all targets and normalize single Token, Array, Set, and flexible stop() inputs', async () => {
    const rec = installRecordingSequence();
    const restoreMods = withAssetModules();
    const origEnd = Sequencer.EffectManager.endEffects;
    const ended = [];
    Sequencer.EffectManager.endEffects = async (opts) => { ended.push(opts); };

    try {
        const caster = makeToken('mc1', 100, 100);
        const t1 = makeToken('mc2', 300, 100);
        const t2 = makeToken('mc3', 300, 250);

        // 1. Bless multi-target concurrency: both intros queued before both loops, only 1 waitUntilFinished
        effect.bless.create(caster, [t1, t2]);
        const blessEffects = rec.sequences[0].sections.filter((s) => s.type === 'effect');
        const introIndices = blessEffects
            .map((e, i) => (e.calls.find((c) => c.method === 'file')?.args[0] === 'jb2a.bless.200px.intro.yellow' ? i : -1))
            .filter((i) => i >= 0);
        const loopIndices = blessEffects
            .map((e, i) => (e.calls.find((c) => c.method === 'file')?.args[0] === 'jb2a.bless.200px.loop.yellow' ? i : -1))
            .filter((i) => i >= 0);
        assert.equal(introIndices.length, 2);
        assert.equal(loopIndices.length, 2);
        assert.ok(Math.max(...introIndices) < Math.min(...loopIndices), 'all Bless intros must launch before loops');
        assert.equal(blessEffects[introIndices[0]].calls.some((c) => c.method === 'waitUntilFinished'), false, 'first Bless intro must not block second target');
        assert.equal(blessEffects[introIndices[1]].calls.some((c) => c.method === 'waitUntilFinished'), true, 'last Bless intro pauses once before loops');

        // Bless accepts single Token and Set<Token> without error
        assert.ok(effect.bless.create(caster, t1));
        assert.ok(effect.bless.create(caster, new Set([t1, t2])));

        // Bless stop() supports no-args, single Token, Token[], Set<Token>, and (caster, targets)
        await effect.bless.stop();
        assert.deepEqual(ended.at(-1), { name: 'bless - *' });
        await effect.bless.stop(t1);
        assert.deepEqual(ended.at(-1), { name: 'bless - Token mc2', object: t1 });
        ended.length = 0;
        await effect.bless.stop(caster, [t1, t2]);
        assert.deepEqual(ended, [
            { name: 'bless - Token mc2', object: t1 },
            { name: 'bless - Token mc3', object: t2 },
        ]);

        // 2. Healing Word multi-target concurrency + single-Token normalization
        await effect.healingWord.create(caster, [t1, t2], { word: 'Heal!' });
        const hwEffects = rec.sequences[3].sections.filter((s) => s.type === 'effect');
        const textIndices = hwEffects
            .map((e, i) => (e.calls.some((c) => c.method === 'text') ? i : -1))
            .filter((i) => i >= 0);
        const healIndices = hwEffects
            .map((e, i) => (e.calls.find((c) => c.method === 'file')?.args[0] === 'jb2a.healing_generic.200px.yellow02' ? i : -1))
            .filter((i) => i >= 0);
        assert.equal(textIndices.length, 4);
        assert.equal(healIndices.length, 2);
        assert.ok(Math.max(...textIndices) < Math.min(...healIndices), 'all Healing Word texts must run before heal bursts');
        const hwWaits = hwEffects.filter((e) => e.calls.some((c) => c.method === 'waitUntilFinished'));
        assert.equal(hwWaits.length, 1, 'Healing Word must pause only once across all targets');

        assert.ok(await effect.healingWord.create(caster, t1), 'healingWord must accept single Token from AA/BLFX');

        // 3. Guiding Bolt multi-target concurrency
        await effect.guidingBolt.create(caster, [t1, t2]);
        const gbEffects = rec.sequences[5].sections.filter((s) => s.type === 'effect');
        const boltIndices = gbEffects
            .map((e, i) => (e.calls.find((c) => c.method === 'file')?.args[0] === 'jb2a.guiding_bolt.02.yellow' ? i : -1))
            .filter((i) => i >= 0);
        const impactIndices = gbEffects
            .map((e, i) => (e.calls.find((c) => c.method === 'file')?.args[0] === 'eskie.damage.radiant.01.yellow' ? i : -1))
            .filter((i) => i >= 0);
        assert.equal(boltIndices.length, 2);
        assert.equal(impactIndices.length, 2);
        assert.ok(Math.max(...boltIndices) < Math.min(...impactIndices), 'all Guiding Bolt projectiles must launch concurrently');
        assert.equal(gbEffects[boltIndices[0]].calls.some((c) => c.method === 'waitUntilFinished'), false);
        assert.equal(gbEffects[boltIndices[1]].calls.some((c) => c.method === 'waitUntilFinished'), true);

        // 4. Silvery Barbs single-Token normalization (from AA/BLFX)
        const sbSingle = await effect.silveryBarbs.create(caster, t1);
        assert.ok(sbSingle, 'silveryBarbs must accept single Token');
        assertSequencer431MotionContracts(rec.sequences[6], 'silveryBarbs-single-token');
    } finally {
        Sequencer.EffectManager.endEffects = origEnd;
        restoreMods();
        rec.restore();
    }

    // 5. Standalone multi-target concurrency (bless.js, healing-word.js, guiding-bolt.js)
    const t1 = makeToken('st1', 300, 100);
    const t2 = makeToken('st2', 300, 250);

    const blessMulti = await runStandaloneMacro('bless.js', { targets: [t1, t2] });
    assert.equal(blessMulti.sequences.length, 1);
    assert.equal(
        blessMulti.sequences[0].sections.filter((s) => s.calls.some((c) => c.method === 'waitUntilFinished')).length,
        1,
        'standalone bless.js must pause only once across all targets'
    );

    const hwMulti = await runStandaloneMacro('healing-word.js', { targets: [t1, t2], dialogPromptResult: 'Rise!' });
    assert.equal(hwMulti.sequences.length, 1);
    assert.equal(
        hwMulti.sequences[0].sections.filter((s) => s.calls.some((c) => c.method === 'waitUntilFinished')).length,
        1,
        'standalone healing-word.js must pause only once across all targets'
    );

    const gbMulti = await runStandaloneMacro('guiding-bolt.js', { targets: [t1, t2] });
    assert.equal(gbMulti.sequences.length, 2, 'standalone guiding-bolt.js launches 2 parallel per-target Sequences via Promise.all');

    const gdMulti = await runStandaloneMacro('guidance.js', { targets: [t1, t2] });
    assert.equal(gdMulti.sequences.length, 1);
    assert.equal(
        gdMulti.sequences[0].sections.filter((s) => s.calls.some((c) => c.method === 'waitUntilFinished')).length,
        1,
        'standalone guidance.js must pause only once across all targets'
    );

    const sfMulti = await runStandaloneMacro('sacred-flame.js', { targets: [t1, t2] });
    assert.equal(sfMulti.sequences.length, 1);
    assert.equal(
        sfMulti.sequences[0].sections.filter((s) => s.calls.some((c) => c.method === 'waitUntilFinished')).length,
        1,
        'standalone sacred-flame.js must pause only once across all targets'
    );

    const ttdMulti = await runStandaloneMacro('toll-the-dead.js', { targets: [t1, t2] });
    assert.equal(ttdMulti.sequences.length, 1);
    assert.equal(
        ttdMulti.sequences[0].sections.filter((s) => s.calls.some((c) => c.method === 'waitUntilFinished')).length,
        1,
        'standalone toll-the-dead.js must pause only once across all targets'
    );

    const pnMulti = await runStandaloneMacro('panache.js', { targets: [t1, t2] });
    assert.equal(pnMulti.sequences.length, 1);
    assert.equal(pnMulti.sequences[0].sections.filter((s) => s.type === 'motion').length, 2);

    const thlT1 = makeStatefulToken('stThl1', 300, 100, 45);
    const thlT2 = makeStatefulToken('stThl2', 300, 250, 90);
    const thlMulti = await runStandaloneMacro('tashas-hideous-laughter.js', { targets: [thlT1, thlT2], runThenDo: true });
    assert.equal(thlMulti.sequences.length, 1);
    assert.equal(thlMulti.sequences[0].sections.filter((s) => s.type === 'motion').length, 4);

    // 6. Zero-arg tashasHideousLaughter.stop() cleans up all flagged/active tokens on canvas
    const rec2 = installRecordingSequence();
    const restoreMods2 = withAssetModules();
    const origPlaceables = canvas.tokens.placeables;
    const origEndFx2 = Sequencer.EffectManager.endEffects;
    const origEndMotion2 = Sequencer.MotionManager.endMotions;
    const endedFx2 = [];
    const endedMotion2 = [];
    Sequencer.EffectManager.endEffects = async (opts) => { endedFx2.push(opts); };
    Sequencer.MotionManager.endMotions = (t, opts) => { endedMotion2.push({ t, opts }); return 1; };
    canvas.tokens.placeables = [thlT1, thlT2];

    try {
        await effect.tashasHideousLaughter.stop();
        assert.equal(endedMotion2.length, 2);
        assert.equal(thlT1.document.getFlag(MODULE_ID, 'hideousLaughterRotation'), undefined);
        assert.equal(thlT2.document.getFlag(MODULE_ID, 'hideousLaughterRotation'), undefined);
        assert.equal(endedFx2.some((e) => e.name === '* Hideous Laughter'), true);
    } finally {
        canvas.tokens.placeables = origPlaceables;
        Sequencer.EffectManager.endEffects = origEndFx2;
        Sequencer.MotionManager.endMotions = origEndMotion2;
        restoreMods2();
        rec2.restore();
    }
});

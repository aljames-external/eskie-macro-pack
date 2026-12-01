import { adapter } from '../../adapters/index.js';

export type TargetInput = Token | Token[] | Set<Token> | Iterable<Token> | null | undefined;

/**
 * Entry-boundary normalizer that converts a single Token, Token[], Set<Token>, or empty input
 * into a concrete Token[] array for downstream single-target or multi-target helpers.
 */
export function normalizeTargets(targets: TargetInput): Token[] {
    if (!targets) return [];
    if (adapter.isToken(targets)) return [targets];
    if (Array.isArray(targets)) return targets.filter((t): t is Token => adapter.isToken(t));
    const iterable = targets as { [Symbol.iterator]?: () => Iterator<unknown>; substring?: unknown };
    if (iterable[Symbol.iterator] && !iterable.substring) {
        return Array.from(targets as Iterable<unknown>).filter((t): t is Token => adapter.isToken(t));
    }
    return [];
}

/**
 * Distinguishes a Token or Token collection argument from a plain configuration object at public stop() boundaries.
 */
export function isTargetCollectionInput(value: unknown): value is TargetInput {
    if (!value) return false;
    if (adapter.isToken(value)) return true;
    if (Array.isArray(value)) return true;
    const iterable = value as { [Symbol.iterator]?: () => Iterator<unknown>; substring?: unknown };
    return Boolean(iterable[Symbol.iterator] && !iterable.substring);
}

/**
 * Normalizes public stop() arguments supporting:
 * - stop()
 * - stop(target, config?)
 * - stop(targets, config?)
 * - stop(caster, target, config?)
 * - stop(caster, targets, config?)
 */
export function resolveStopArguments<TConfig>(
    first?: TargetInput,
    second?: TargetInput | TConfig,
    third?: TConfig
): { targets: Token[]; config: TConfig } {
    if (isTargetCollectionInput(second)) {
        return {
            targets: normalizeTargets(second),
            config: (third ?? {}) as TConfig,
        };
    }
    return {
        targets: normalizeTargets(first),
        config: (second ?? {}) as TConfig,
    };
}

export const targets = {
    normalizeTargets,
    isTargetCollectionInput,
    resolveStopArguments,
};

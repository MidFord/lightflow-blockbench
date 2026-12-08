/**
 * Minecraft Bedrock Feature Runtime
 * ================================
 *
 * Data-driven parser/interpreter for Bedrock behavior-pack features and
 * feature_rules. The runtime deliberately separates documented placement
 * semantics from engine-private procedural kernels (tree/ore/geode/carvers).
 * In strictParity mode an unverified/private kernel is never approximated: the
 * caller must inject an oracle-verified implementation through services.kernels.
 *
 * The file has no dependencies and works in Node.js, modern browsers and
 * Blockbench. A host may inject Molang, block-rule, biome, structure-template
 * and generator services without coupling the core runtime to Blockbench.
 */

const BedrockFeatureRuntime = (() => {
    'use strict';

    const PUBLIC_FEATURE_TYPES = Object.freeze([
        'minecraft:aggregate_feature',
        'minecraft:cave_carver_feature',
        'minecraft:fossil_feature',
        'minecraft:geode_feature',
        'minecraft:growing_plant_feature',
        'minecraft:height_difference_filter_feature',
        'minecraft:horizontal_tree_decoration_feature',
        'minecraft:multiface_feature',
        'minecraft:multipart_block_column_feature',
        'minecraft:multi_block_feature',
        'minecraft:nether_cave_carver_feature',
        'minecraft:ore_feature',
        'minecraft:partially_exposed_blob_feature',
        'minecraft:scatter_feature',
        'minecraft:search_feature',
        'minecraft:sequence_feature',
        'minecraft:single_block_feature',
        'minecraft:snap_to_surface_feature',
        'minecraft:structure_template_feature',
        'minecraft:surface_relative_threshold_feature',
        'minecraft:tree_feature',
        'minecraft:underwater_cave_carver_feature',
        'minecraft:vegetation_patch_feature',
        'minecraft:weighted_random_feature',
    ]);

    const PUBLIC_FEATURE_TYPE_SET = new Set(PUBLIC_FEATURE_TYPES);
    const INTERNAL_OR_LEGACY_FEATURE_TYPES = new Set([
        'minecraft:beards_and_shavers',
        'minecraft:conditional_list',
        'minecraft:rect_layout',
        'minecraft:scan_surface',
        'minecraft:sculk_patch_feature',
    ]);

    const PRIVATE_KERNEL_TYPES = new Set([
        'minecraft:cave_carver_feature',
        'minecraft:fossil_feature',
        'minecraft:geode_feature',
        'minecraft:growing_plant_feature',
        'minecraft:height_difference_filter_feature',
        'minecraft:horizontal_tree_decoration_feature',
        'minecraft:multiface_feature',
        'minecraft:multipart_block_column_feature',
        'minecraft:multi_block_feature',
        'minecraft:nether_cave_carver_feature',
        'minecraft:ore_feature',
        'minecraft:partially_exposed_blob_feature',
        'minecraft:structure_template_feature',
        'minecraft:tree_feature',
        'minecraft:underwater_cave_carver_feature',
        'minecraft:vegetation_patch_feature',
    ]);

    class BedrockFeatureError extends Error {
        constructor(message, details = {}) {
            super(message);
            this.name = 'BedrockFeatureError';
            this.code = details.code || 'BEDROCK_FEATURE_ERROR';
            this.path = details.path || null;
            this.featureId = details.featureId || null;
            this.featureType = details.featureType || null;
            this.sourceName = details.sourceName || null;
            if (details.cause !== undefined) this.cause = details.cause;
        }
    }

    class BedrockFeatureParseError extends BedrockFeatureError {
        constructor(message, details = {}) {
            super(message, {...details, code: details.code || 'BEDROCK_FEATURE_PARSE_ERROR'});
            this.name = 'BedrockFeatureParseError';
        }
    }

    class BedrockFeatureParityError extends BedrockFeatureError {
        constructor(message, details = {}) {
            super(message, {...details, code: details.code || 'BEDROCK_FEATURE_PARITY_UNAVAILABLE'});
            this.name = 'BedrockFeatureParityError';
        }
    }

    function isObject(value) {
        return value !== null && typeof value === 'object' && !Array.isArray(value);
    }

    function deepClone(value) {
        if (Array.isArray(value)) return value.map(deepClone);
        if (!isObject(value)) return value;
        const out = Object.create(null);
        for (const [key, entry] of Object.entries(value)) out[key] = deepClone(entry);
        return out;
    }

    function asInteger(value, fallback = 0) {
        const number = Number(value);
        return Number.isFinite(number) ? Math.trunc(number) : fallback;
    }

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    function normalizeIdentifier(value, kind = 'identifier') {
        if (typeof value !== 'string' || !value.trim()) {
            throw new BedrockFeatureParseError(`${kind} must be a non-empty string.`, {code: 'INVALID_IDENTIFIER'});
        }
        const id = value.trim();
        return id.includes(':') ? id : `minecraft:${id}`;
    }

    function normalizePosition(value, fallback = {x: 0, y: 0, z: 0}) {
        if (Array.isArray(value)) {
            return {x: asInteger(value[0]), y: asInteger(value[1]), z: asInteger(value[2])};
        }
        if (isObject(value)) {
            return {x: asInteger(value.x), y: asInteger(value.y), z: asInteger(value.z)};
        }
        return {x: fallback.x, y: fallback.y, z: fallback.z};
    }

    function addPosition(a, b) {
        return {x: a.x + b.x, y: a.y + b.y, z: a.z + b.z};
    }

    function positionKey(pos) {
        return `${pos.x},${pos.y},${pos.z}`;
    }

    function samePosition(a, b) {
        return a.x === b.x && a.y === b.y && a.z === b.z;
    }

    function compareVersion(a, b) {
        const pa = String(a || '0').split('.').map(v => asInteger(v));
        const pb = String(b || '0').split('.').map(v => asInteger(v));
        const length = Math.max(pa.length, pb.length);
        for (let i = 0; i < length; i++) {
            const delta = (pa[i] || 0) - (pb[i] || 0);
            if (delta) return Math.sign(delta);
        }
        return 0;
    }

    function parseJsonInput(input, sourceName = null) {
        if (typeof input === 'string') {
            try {
                return JSON.parse(input);
            } catch (cause) {
                throw new BedrockFeatureParseError(`Invalid JSON${sourceName ? ` in ${sourceName}` : ''}.`, {
                    code: 'INVALID_JSON', sourceName, cause,
                });
            }
        }
        if (!isObject(input)) {
            throw new BedrockFeatureParseError('Feature input must be a JSON object or JSON string.', {
                code: 'INVALID_DOCUMENT', sourceName,
            });
        }
        return input;
    }

    function featureKeys(document) {
        return Object.keys(document).filter(key => (
            key !== 'format_version' &&
            (PUBLIC_FEATURE_TYPE_SET.has(key) || INTERNAL_OR_LEGACY_FEATURE_TYPES.has(key) || /^minecraft:.+_feature$/.test(key))
        ));
    }

    function parseFeatureDocument(input, options = {}) {
        const sourceName = options.sourceName || null;
        const document = parseJsonInput(input, sourceName);
        const keys = featureKeys(document);
        if (keys.length !== 1) {
            throw new BedrockFeatureParseError(
                `Expected exactly one feature component; found ${keys.length}.`,
                {code: 'FEATURE_COMPONENT_COUNT', sourceName}
            );
        }
        const type = keys[0];
        const value = document[type];
        if (!isObject(value)) {
            throw new BedrockFeatureParseError(`${type} must contain an object.`, {
                code: 'INVALID_FEATURE_BODY', sourceName, featureType: type,
            });
        }
        const identifier = normalizeIdentifier(value.description?.identifier, 'Feature description.identifier');
        const formatVersion = String(document.format_version || value.format_version || options.defaultFormatVersion || '1.13.0');
        return Object.freeze({
            kind: 'feature',
            identifier,
            type,
            formatVersion,
            sourceName,
            body: deepClone(value),
            raw: deepClone(document),
            public: PUBLIC_FEATURE_TYPE_SET.has(type),
        });
    }

    function parseFeatureRuleDocument(input, options = {}) {
        const sourceName = options.sourceName || null;
        const document = parseJsonInput(input, sourceName);
        const value = document['minecraft:feature_rules'];
        if (!isObject(value)) {
            throw new BedrockFeatureParseError('Document does not contain minecraft:feature_rules.', {
                code: 'MISSING_FEATURE_RULES', sourceName,
            });
        }
        const identifier = normalizeIdentifier(value.description?.identifier, 'Feature rule description.identifier');
        const placesFeature = normalizeIdentifier(value.description?.places_feature || value.places_feature, 'Feature rule places_feature');
        const conditions = isObject(value.conditions) ? deepClone(value.conditions) : Object.create(null);
        const distribution = isObject(value.distribution) ? deepClone(value.distribution) : Object.create(null);
        return Object.freeze({
            kind: 'feature_rule',
            identifier,
            placesFeature,
            formatVersion: String(document.format_version || options.defaultFormatVersion || '1.13.0'),
            sourceName,
            conditions,
            distribution,
            body: deepClone(value),
            raw: deepClone(document),
        });
    }

    class FeatureRegistry {
        constructor() {
            this.features = new Map();
            this.rules = new Map();
        }

        registerFeature(document, options = {}) {
            const feature = document?.kind === 'feature' ? document : parseFeatureDocument(document, options);
            this.features.set(feature.identifier, feature);
            return feature;
        }

        registerRule(document, options = {}) {
            const rule = document?.kind === 'feature_rule' ? document : parseFeatureRuleDocument(document, options);
            this.rules.set(rule.identifier, rule);
            return rule;
        }

        registerDocument(document, options = {}) {
            const raw = parseJsonInput(document, options.sourceName || null);
            if (raw['minecraft:feature_rules']) return this.registerRule(raw, options);
            return this.registerFeature(raw, options);
        }

        getFeature(id) {
            return this.features.get(normalizeIdentifier(id)) || null;
        }

        getRule(id) {
            return this.rules.get(normalizeIdentifier(id)) || null;
        }

        requireFeature(id) {
            const feature = this.getFeature(id);
            if (!feature) throw new BedrockFeatureError(`Unknown feature '${id}'.`, {code: 'UNKNOWN_FEATURE', featureId: id});
            return feature;
        }

        requireRule(id) {
            const rule = this.getRule(id);
            if (!rule) throw new BedrockFeatureError(`Unknown feature rule '${id}'.`, {code: 'UNKNOWN_FEATURE_RULE', featureId: id});
            return rule;
        }

        clear() {
            this.features.clear();
            this.rules.clear();
        }
    }

    function registerBehaviorPackDocuments(registry, documents, options = {}) {
        const target = registry || new FeatureRegistry();
        const loaded = [];
        const errors = [];
        for (const entry of documents || []) {
            const sourceName = entry?.sourceName || entry?.name || null;
            const content = entry?.content ?? entry?.text ?? entry;
            try {
                loaded.push(target.registerDocument(content, {sourceName, defaultFormatVersion: options.defaultFormatVersion}));
            } catch (error) {
                if (options.strict !== false) throw error;
                errors.push({sourceName, error});
            }
        }
        return {registry: target, loaded, errors};
    }

    function loadBehaviorPackDirectory(rootPath, options = {}) {
        if (typeof require !== 'function') {
            throw new BedrockFeatureError('Directory loading is only available in a Node/Blockbench Desktop environment.', {
                code: 'FILESYSTEM_UNAVAILABLE',
            });
        }
        const fs = require('node:fs');
        const path = require('node:path');
        const selected = path.resolve(String(rootPath || ''));
        const root = /^(?:features|feature_rules)$/i.test(path.basename(selected)) ? path.dirname(selected) : selected;
        const registry = options.registry || new FeatureRegistry();
        const loaded = [];
        const errors = [];
        const visit = (directory, kind) => {
            if (!fs.existsSync(directory)) return;
            const stack = [directory];
            while (stack.length) {
                const current = stack.pop();
                for (const item of fs.readdirSync(current, {withFileTypes: true}).sort((a,b)=>a.name.localeCompare(b.name))) {
                    const full = path.join(current, item.name);
                    if (item.isDirectory()) {
                        stack.push(full);
                        continue;
                    }
                    if (!item.isFile() || path.extname(item.name).toLowerCase() !== '.json') continue;
                    try {
                        const source = terrainFeatureJsonWithoutTrivia(fs.readFileSync(full, 'utf8'));
                        const parsed = kind === 'rule'
                            ? registry.registerRule(source, {sourceName: full})
                            : registry.registerFeature(source, {sourceName: full});
                        loaded.push(parsed);
                    } catch (error) {
                        if (options.strict !== false) throw error;
                        errors.push({sourceName: full, error});
                    }
                }
            }
        };
        visit(path.join(root, 'features'), 'feature');
        visit(path.join(root, 'feature_rules'), 'rule');
        return {root, registry, loaded, errors};
    }

    class TraceSink {
        constructor(enabled = true) {
            this.enabled = enabled !== false;
            this.events = [];
            this.sequence = 0;
        }

        push(type, data = {}) {
            if (!this.enabled) return null;
            const event = Object.freeze({index: this.sequence++, type, ...deepClone(data)});
            this.events.push(event);
            return event;
        }

        snapshot() {
            return this.events.slice();
        }
    }

    class SequenceRandom {
        constructor(values = []) {
            this.values = Array.from(values, Number);
            this.index = 0;
            this.exact = true;
            this.name = 'sequence';
        }

        _nextUnit() {
            if (this.index >= this.values.length) {
                throw new BedrockFeatureParityError('SequenceRandom exhausted.', {code: 'RNG_EXHAUSTED'});
            }
            const value = Number(this.values[this.index++]);
            if (!Number.isFinite(value)) throw new BedrockFeatureParityError('SequenceRandom contains a non-finite value.');
            return value >= 0 && value < 1 ? value : ((value % 1) + 1) % 1;
        }

        nextFloat() {
            return this._nextUnit();
        }

        nextInt(bound) {
            const n = asInteger(bound);
            if (n <= 0) throw new RangeError('nextInt(bound) requires bound > 0.');
            return Math.min(n - 1, Math.floor(this._nextUnit() * n));
        }

        nextU32() {
            return Math.floor(this._nextUnit() * 0x100000000) >>> 0;
        }
    }

    class DeterministicFallbackRandom {
        constructor(seed = 0x6d2b79f5, {zeroIsDefault = true} = {}) {
            const state = Number(seed) >>> 0;
            this.state = zeroIsDefault && state === 0 ? 0x6d2b79f5 : state;
            this.exact = false;
            this.name = 'mulberry32-fallback';
        }

        nextU32() {
            let t = this.state += 0x6D2B79F5;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return (t ^ (t >>> 14)) >>> 0;
        }

        nextFloat() {
            return this.nextU32() / 0x100000000;
        }

        nextInt(bound) {
            const n = asInteger(bound);
            if (n <= 0) throw new RangeError('nextInt(bound) requires bound > 0.');
            return Math.floor(this.nextFloat() * n);
        }
    }

    function adaptRandom(random, options = {}) {
        if (!random) {
            if (options.strictParity) {
                throw new BedrockFeatureParityError(
                    'Strict Bedrock parity requires an injected RNG implementation; JavaScript Math.random/fallback RNG is not accepted.',
                    {code: 'EXACT_RNG_REQUIRED'}
                );
            }
            return new DeterministicFallbackRandom(options.seed || 0);
        }
        if (typeof random.nextFloat !== 'function' || typeof random.nextInt !== 'function') {
            throw new TypeError('RandomSource must implement nextFloat() and nextInt(bound).');
        }
        if (options.strictParity && random.exact !== true) {
            throw new BedrockFeatureParityError('Injected RNG is not marked exact=true.', {code: 'EXACT_RNG_REQUIRED'});
        }
        return random;
    }

    function traceRandom(random, trace, featureId, operation, argument, result) {
        trace?.push('rng', {featureId, operation, argument, result});
        return result;
    }

    function nextFloat(ctx, reason = null) {
        const value = ctx.rng.nextFloat();
        return traceRandom(ctx.rng, ctx.trace, ctx.featureId, 'nextFloat', reason, value);
    }

    function nextInt(ctx, bound, reason = null) {
        const value = ctx.rng.nextInt(bound);
        return traceRandom(ctx.rng, ctx.trace, ctx.featureId, 'nextInt', {bound, reason}, value);
    }

    function normalizeBlockState(value) {
        if (typeof value === 'string') return Object.freeze({name: normalizeIdentifier(value, 'block identifier'), states: Object.freeze({})});
        if (!isObject(value)) throw new BedrockFeatureParseError('Block reference must be a string or object.', {code: 'INVALID_BLOCK_REFERENCE'});
        const name = normalizeIdentifier(value.name || value.block || value.identifier, 'block identifier');
        const states = isObject(value.states) ? Object.freeze({...value.states}) : Object.freeze({});
        return Object.freeze({name, states});
    }

    function blockMatchesDescriptor(block, descriptor, services = {}) {
        if (descriptor == null) return false;
        if (typeof services.blockMatchesDescriptor === 'function') {
            return services.blockMatchesDescriptor(block, descriptor);
        }
        const matchesName = value => {
            const name = normalizeIdentifier(value,'block identifier');
            if (block?.name===name) return true;
            return services.terrainPreview && (name==='minecraft:grass'&&block?.name==='minecraft:grass_block'
                || name==='minecraft:grass_block'&&block?.name==='minecraft:grass');
        };
        if (typeof descriptor === 'string') return matchesName(descriptor);
        if (!isObject(descriptor)) return false;
        if (descriptor.tags || descriptor.tag) {
            const tags = descriptor.tags || [descriptor.tag];
            if (typeof services.blockHasTag !== 'function') return false;
            if (!Array.from(tags).some(tag => services.blockHasTag(block, tag))) return false;
        }
        if (descriptor.name && !matchesName(descriptor.name)) return false;
        if (isObject(descriptor.states)) {
            for (const [key, value] of Object.entries(descriptor.states)) {
                if (block?.states?.[key] !== value) return false;
            }
        }
        return true;
    }

    function blockMatchesAny(block, list, services = {}) {
        if (!Array.isArray(list)) return false;
        return list.some(entry => blockMatchesDescriptor(block, entry, services));
    }

    function weightedEntries(value, itemKey = null) {
        if (!Array.isArray(value)) return [{value, weight: 1}];
        if (value.length === 0) return [];
        const pairList = value.every(entry => Array.isArray(entry) && entry.length >= 2 && Number.isFinite(Number(entry[1])));
        if (pairList) return value.map(entry => ({value: entry[0], weight: Math.max(0, Number(entry[1]))}));
        const objectWeighted = value.every(entry => isObject(entry) && Number.isFinite(Number(entry.weight)));
        if (objectWeighted) {
            return value.map(entry => ({
                value: itemKey ? entry[itemKey] : (entry.value ?? entry.block ?? entry.feature),
                weight: Math.max(0, Number(entry.weight)),
            }));
        }
        return value.map(entry => ({value: entry, weight: 1}));
    }

    function chooseWeighted(value, ctx, itemKey = null, reason = 'weighted_choice') {
        const entries = weightedEntries(value, itemKey).filter(entry => entry.weight > 0);
        if (!entries.length) throw new BedrockFeatureError('Weighted list has no positive weights.', {code: 'EMPTY_WEIGHTED_LIST'});
        const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
        const needle = nextFloat(ctx, reason) * total;
        let cursor = 0;
        for (const entry of entries) {
            cursor += entry.weight;
            if (needle < cursor) return entry.value;
        }
        return entries[entries.length - 1].value;
    }

    function evalMolang(expression, ctx, purpose = 'expression') {
        if (typeof expression === 'number') return expression;
        if (typeof expression === 'boolean') return expression ? 1 : 0;
        if (expression == null) return 0;
        if (typeof expression !== 'string') {
            throw new BedrockFeatureError(`Cannot evaluate ${purpose}: unsupported expression type.`, {code: 'MOLANG_TYPE'});
        }
        const trimmed = expression.trim();
        if (trimmed === '') return 0;
        const numeric = Number(trimmed);
        if (Number.isFinite(numeric)) return numeric;
        if (!ctx.molang || typeof ctx.molang.evaluate !== 'function') {
            throw new BedrockFeatureParityError(`Molang evaluator required for '${expression}'.`, {code: 'MOLANG_EVALUATOR_REQUIRED'});
        }
        const value = Number(ctx.molang.evaluate(expression, {
            origin: {...ctx.origin},
            current: {...ctx.currentPosition},
            variables: ctx.variables,
            iteration: ctx.iteration,
            world: ctx.world,
            rng: ctx.rng,
            featureId: ctx.featureId,
        }));
        if (!Number.isFinite(value)) {
            throw new BedrockFeatureError(`Molang expression returned non-finite value for ${purpose}.`, {code: 'MOLANG_NONFINITE'});
        }
        ctx.trace?.push('molang', {featureId: ctx.featureId, expression, purpose, result: value});
        return value;
    }

    function evaluateRange(value, ctx, options = {}) {
        if (typeof value === 'number' || typeof value === 'string') return evalMolang(value, ctx, options.reason || 'value');
        if (!isObject(value)) return Number(value) || 0;
        if ('range_min' in value || 'range_max' in value) {
            const min = evalMolang(value.range_min ?? 0, ctx, `${options.reason || 'range'}.min`);
            const max = evalMolang(value.range_max ?? min, ctx, `${options.reason || 'range'}.max`);
            if (options.integer !== false) {
                const low = Math.min(Math.trunc(min), Math.trunc(max));
                const high = Math.max(Math.trunc(min), Math.trunc(max));
                return low + nextInt(ctx, high - low + 1, options.reason || 'range');
            }
            return Math.min(min, max) + nextFloat(ctx, options.reason || 'range') * Math.abs(max - min);
        }
        return evalMolang(value.value ?? 0, ctx, options.reason || 'value');
    }

    const DEFAULT_SEMANTICS = Object.freeze({
        distributionExtentUpperInclusive: false,
        numericScatterChanceScale: 'auto',
        defaultCoordinateEvalOrder: 'xzy',
        searchRequiredSuccesses: 1,
    });

    function evaluateChance(value, ctx, semantics = DEFAULT_SEMANTICS, reason = 'chance') {
        if (value == null) return true;
        if (isObject(value) && 'numerator' in value && 'denominator' in value) {
            const denominator = Math.max(1, Math.abs(asInteger(evalMolang(value.denominator, ctx, `${reason}.denominator`), 1)));
            const numerator = clamp(evalMolang(value.numerator, ctx, `${reason}.numerator`), 0, denominator);
            return nextFloat(ctx, reason) < numerator / denominator;
        }
        let chance = evalMolang(value, ctx, reason);
        if (semantics.numericScatterChanceScale === 'percent' || (semantics.numericScatterChanceScale === 'auto' && chance > 1)) {
            chance /= 100;
        }
        return nextFloat(ctx, reason) < clamp(chance, 0, 1);
    }

    function normalizeDistribution(value) {
        if (value == null) return {kind: 'constant', value: 0};
        if (typeof value === 'number' || typeof value === 'string') return {kind: 'expression', value};
        if (!isObject(value)) return {kind: 'constant', value: Number(value) || 0};
        if ('range_min' in value || 'range_max' in value) return {kind: 'range', value};
        return {
            kind: String(value.distribution || 'uniform').toLowerCase(),
            extent: Array.isArray(value.extent) ? value.extent.slice(0, 2) : [0, 0],
            stepSize: value.step_size == null ? 1 : value.step_size,
            gridOffset: value.grid_offset == null ? 0 : value.grid_offset,
            raw: value,
        };
    }

    function distributionBounds(spec, ctx, reason) {
        const extent = Array.isArray(spec.extent) ? spec.extent : [0, 0];
        const a = evalMolang(extent[0] ?? 0, ctx, `${reason}.extent_min`);
        const b = evalMolang(extent[1] ?? a, ctx, `${reason}.extent_max`);
        return [Math.min(a, b), Math.max(a, b)];
    }

    function evaluateDistribution(value, ctx, semantics = DEFAULT_SEMANTICS, reason = 'distribution') {
        const spec = normalizeDistribution(value);
        if (spec.kind === 'constant') return Number(spec.value) || 0;
        if (spec.kind === 'expression') return evalMolang(spec.value, ctx, reason);
        if (spec.kind === 'range') return evaluateRange(spec.value, ctx, {reason});
        const [minRaw, maxRaw] = distributionBounds(spec, ctx, reason);
        const min = Math.ceil(minRaw);
        const max = Math.floor(maxRaw);
        if (max < min) return min;
        const count = semantics.distributionExtentUpperInclusive ? (max - min + 1) : Math.max(1, max - min);
        const uniform = () => min + nextInt(ctx, count, reason);
        switch (spec.kind) {
            case 'uniform':
                return uniform();
            case 'gaussian': {
                // Bedrock documentation exposes the distribution but not its exact
                // RNG transform. Strict parity therefore requires an injected kernel.
                const kernel = ctx.services?.distributions?.gaussian;
                if (kernel) return kernel({min, max, spec, ctx});
                if (ctx.strictParity) throw new BedrockFeatureParityError('Exact gaussian distribution kernel is not injected.', {code: 'GAUSSIAN_KERNEL_REQUIRED'});
                return Math.round((uniform() + uniform()) / 2);
            }
            case 'inverse_gaussian': {
                const kernel = ctx.services?.distributions?.inverseGaussian;
                if (kernel) return kernel({min, max, spec, ctx});
                if (ctx.strictParity) throw new BedrockFeatureParityError('Exact inverse_gaussian distribution kernel is not injected.', {code: 'INVERSE_GAUSSIAN_KERNEL_REQUIRED'});
                const center = (min + max) / 2;
                const g = Math.round((uniform() + uniform()) / 2);
                return clamp(Math.round(g < center ? max - (g - min) : min + (max - g)), min, max);
            }
            case 'triangle': {
                const kernel = ctx.services?.distributions?.triangle;
                if (kernel) return kernel({min, max, spec, ctx});
                if (ctx.strictParity) throw new BedrockFeatureParityError('Exact triangle distribution kernel is not injected.', {code: 'TRIANGLE_KERNEL_REQUIRED'});
                return Math.round((uniform() + uniform()) / 2);
            }
            case 'fixed_grid':
            case 'jittered_grid': {
                const step = Math.max(1, Math.abs(asInteger(evalMolang(spec.stepSize, ctx, `${reason}.step_size`), 1)));
                const offset = asInteger(evalMolang(spec.gridOffset, ctx, `${reason}.grid_offset`), 0);
                const slots = Math.max(1, Math.floor((Math.max(min, max - 1) - min) / step) + 1);
                const index = Math.abs(asInteger(ctx.iteration, 0)) % slots;
                let result = min + index * step + offset;
                if (spec.kind === 'jittered_grid') {
                    const kernel = ctx.services?.distributions?.jitteredGrid;
                    if (kernel) return kernel({min, max, step, offset, index, spec, ctx});
                    if (ctx.strictParity) throw new BedrockFeatureParityError('Exact jittered_grid kernel is not injected.', {code: 'JITTERED_GRID_KERNEL_REQUIRED'});
                    result += nextInt(ctx, step, reason);
                }
                return clamp(result, min, semantics.distributionExtentUpperInclusive ? max : Math.max(min, max - 1));
            }
            default:
                throw new BedrockFeatureError(`Unsupported distribution '${spec.kind}'.`, {code: 'UNSUPPORTED_DISTRIBUTION'});
        }
    }

    class SparseWorld {
        constructor(options = {}) {
            this.blocks = new Map();
            this.defaultBlock = normalizeBlockState(options.defaultBlock || 'minecraft:air');
            this.biomeAt = typeof options.biomeAt === 'function' ? options.biomeAt : (() => options.defaultBiome || 'minecraft:plains');
            this.surfaceAt = typeof options.surfaceAt === 'function' ? options.surfaceAt : null;
            this.supportsFace = typeof options.supportsFace === 'function' ? options.supportsFace : null;
            this.minY = Number.isFinite(options.minY) ? asInteger(options.minY) : -64;
            this.maxY = Number.isFinite(options.maxY) ? asInteger(options.maxY) : 319;
        }

        getBlock(pos) {
            return this.blocks.get(positionKey(normalizePosition(pos))) || this.defaultBlock;
        }

        setBlock(pos, block) {
            const p = normalizePosition(pos);
            const state = normalizeBlockState(block);
            this.blocks.set(positionKey(p), state);
            return state;
        }

        deleteBlock(pos) {
            this.blocks.delete(positionKey(normalizePosition(pos)));
        }

        getBiome(pos) {
            return this.biomeAt(normalizePosition(pos));
        }

        getSurfaceY(x, z) {
            if (this.surfaceAt) return this.surfaceAt(asInteger(x), asInteger(z));
            for (let y = this.maxY; y >= this.minY; y--) {
                const block = this.getBlock({x, y, z});
                if (block.name !== 'minecraft:air' && this.getBlock({x, y: y + 1, z}).name === 'minecraft:air') return y;
            }
            return null;
        }

        canSupport(pos, face) {
            if (this.supportsFace) return !!this.supportsFace(normalizePosition(pos), face, this.getBlock(pos));
            return this.getBlock(pos).name !== 'minecraft:air';
        }

        beginTransaction() {
            return new WorldTransaction(this);
        }
    }

    class WorldTransaction {
        constructor(parent) {
            this.parent = parent;
            this.overlay = new Map();
            this.closed = false;
            this.minY = parent.minY;
            this.maxY = parent.maxY;
        }

        getBlock(pos) {
            const key = positionKey(normalizePosition(pos));
            return this.overlay.has(key) ? this.overlay.get(key) : this.parent.getBlock(pos);
        }

        setBlock(pos, block) {
            if (this.closed) throw new Error('Transaction is closed.');
            const state = normalizeBlockState(block);
            this.overlay.set(positionKey(normalizePosition(pos)), state);
            return state;
        }

        getBiome(pos) { return this.parent.getBiome(pos); }
        getSurfaceY(x, z) {
            for (let y = this.maxY ?? 319; y >= (this.minY ?? -64); y--) {
                const here = this.getBlock({x, y, z});
                const above = this.getBlock({x, y: y + 1, z});
                if (here.name !== 'minecraft:air' && above.name === 'minecraft:air') return y;
            }
            return this.parent.getSurfaceY?.(x, z) ?? null;
        }
        canSupport(pos, face) { return this.parent.canSupport?.(pos, face) ?? this.getBlock(pos).name !== 'minecraft:air'; }
        beginTransaction() { return new WorldTransaction(this); }

        commit() {
            if (this.closed) return;
            for (const [key, block] of this.overlay) {
                if (this.parent instanceof WorldTransaction) this.parent.overlay.set(key, block);
                else this.parent.blocks.set(key, block);
            }
            this.closed = true;
        }

        rollback() {
            this.overlay.clear();
            this.closed = true;
        }

        entries() {
            return Array.from(this.overlay.entries());
        }
    }

    function ensureWorld(world) {
        if (!world || typeof world.getBlock !== 'function' || typeof world.setBlock !== 'function') {
            throw new TypeError('WorldView must implement getBlock(pos) and setBlock(pos, block).');
        }
        return world;
    }

    function placementResult(success, outputPosition, extra = {}) {
        return Object.freeze({success: !!success, outputPosition: normalizePosition(outputPosition), ...extra});
    }

    function childContext(ctx, overrides = {}) {
        const currentPosition = normalizePosition(overrides.currentPosition || ctx.currentPosition);
        return {
            ...ctx,
            ...overrides,
            currentPosition,
            featureId: overrides.featureId || ctx.featureId,
            iteration: overrides.iteration == null ? ctx.iteration : overrides.iteration,
            variables: overrides.variables || ctx.variables,
        };
    }

    function getFeatureReference(body, keys) {
        for (const key of keys) {
            if (typeof body[key] === 'string') return normalizeIdentifier(body[key]);
        }
        return null;
    }

    const FACE_OFFSETS = Object.freeze({
        down: {x: 0, y: -1, z: 0},
        up: {x: 0, y: 1, z: 0},
        north: {x: 0, y: 0, z: -1},
        south: {x: 0, y: 0, z: 1},
        west: {x: -1, y: 0, z: 0},
        east: {x: 1, y: 0, z: 0},
    });

    function resolvePlacementBlock(value, ctx, reason = 'places_block') {
        const selected = Array.isArray(value) ? chooseWeighted(value, ctx, null, reason) : value;
        return normalizeBlockState(selected);
    }

    function canReplaceAt(world, pos, allowlist, services) {
        if (!Array.isArray(allowlist) || allowlist.length === 0) return true;
        return blockMatchesAny(world.getBlock(pos), allowlist, services);
    }

    function checkAttachRules(body, world, pos, services) {
        const allow = body.may_attach_to;
        const deny = body.may_not_attach_to;
        if (!allow && !deny) return true;
        const entries = Object.entries(FACE_OFFSETS);
        if (Array.isArray(deny) && entries.some(([, offset]) => blockMatchesAny(world.getBlock(addPosition(pos, offset)), deny, services))) {
            return false;
        }
        if (services?.terrainPreview && isObject(allow)) {
            let matches=0;
            for (const [face,offset] of entries) {
                const descriptors=allow[face] ?? allow[face==='up'?'top':face==='down'?'bottom':face] ?? allow.all;
                if (descriptors && blockMatchesAny(world.getBlock(addPosition(pos,offset)),Array.isArray(descriptors)?descriptors:[descriptors],services))
                    matches++;
            }
            return matches>=Math.max(1,asInteger(allow.min_sides_must_attach,1));
        }
        if (!Array.isArray(allow) || allow.length === 0) return true;
        return entries.some(([, offset]) => blockMatchesAny(world.getBlock(addPosition(pos, offset)), allow, services));
    }

    function rotateBlockCardinal(block, ctx) {
        const directions = ['north', 'east', 'south', 'west'];
        const direction = directions[nextInt(ctx, 4, 'randomize_rotation')];
        return Object.freeze({name: block.name, states: Object.freeze({...block.states, 'minecraft:cardinal_direction': direction})});
    }

    // Measured by matching native Tree Lab NBT leaf coordinates. This is
    // geometry only: it does not infer Bedrock PRNG, soil or replace rules.
    function classicCanopyLayers({trunkHeight, canopyOffset, minWidth = 1, slope = {rise: 2, run: 1}}) {
        const {min, max} = canopyOffset || {};
        const {rise, run} = slope || {};
        if (![trunkHeight, min, max, minWidth, rise, run].every(Number.isSafeInteger)
            || trunkHeight < 1 || trunkHeight > 512 || min > max || minWidth < 0 || rise < 1 || run < 1
            || max - min >= 128 || !Number.isSafeInteger((max - min) * run)
            || !Number.isSafeInteger(trunkHeight + min) || !Number.isSafeInteger(trunkHeight + max)
            || minWidth + Math.floor((max - min) * run / rise) > 128) {
            throw new RangeError('Invalid or oversized classic canopy.');
        }
        return Array.from({length: max - min + 1}, (_, index) => {
            const offset = min + index;
            const y = trunkHeight + offset;
            const radius = minWidth + Math.floor((max - offset) * run / rise);
            return {index, offset, y, radius, diameter: radius * 2 + 1, containsTrunk: y >= 0 && y < trunkHeight};
        });
    }

    function planTerrainOak(config, origin) {
        const {trunkHeight} = config;
        const layers = classicCanopyLayers(config);
        if (!Array.isArray(origin) || origin.length !== 3 || !origin.every(n => Number.isSafeInteger(n) && Math.abs(n) <= 30_000_000))
            throw new RangeError('The tree origin must have three integer block coordinates.');
        if (trunkHeight > 64 || layers.length > 12 || layers[0].radius > 16 || layers[0].y < 0)
            throw new RangeError('Terrain oak exceeds its placement limits.');
        const cells = [];
        for (let y = 0; y < trunkHeight; y++) cells.push({position: {x: origin[0], y: origin[1] + y, z: origin[2]}, block: {name: 'minecraft:oak_log', states: {pillar_axis: 'y'}}});
        for (const {y, radius, containsTrunk} of layers) {
            for (let x = -radius; x <= radius; x++) {
                for (let z = -radius; z <= radius; z++) {
                    if (containsTrunk && x === 0 && z === 0) continue;
                    cells.push({position: {x: origin[0] + x, y: origin[1] + y, z: origin[2] + z}, block: {name: 'minecraft:oak_leaves', states: {persistent_bit: true, update_bit: false}}});
                }
            }
        }
        return {cells, layers, logs: trunkHeight, leaves: cells.length - trunkHeight};
    }

    function readTerrainOakFeature(input) {
        if (typeof input !== 'string' || input.length > 256_000) throw new RangeError('Expected a Bedrock feature JSON under 256,000 characters.');
        const {type, identifier, body} = parseFeatureDocument(input);
        const whitelist = (obj, keys) => isObject(obj) && Object.keys(obj).every(k => keys.includes(k));
        if (type !== 'minecraft:tree_feature' || !/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(identifier) || identifier.length > 96
            || !whitelist(body, ['description','trunk','canopy','base_block','may_grow_on','may_grow_through','may_replace'])
            || !whitelist(body.trunk, ['trunk_height','trunk_block'])
            || !whitelist(body.canopy, ['canopy_offset','min_width','canopy_slope','leaf_block','variation_chance'])) {
            throw new BedrockFeatureParseError('Only classic oak trunk and canopy fields are supported.');
        }
        const fixed = body.trunk.trunk_height;
        const trunkHeight = isObject(fixed) && fixed.range_min === fixed.range_max && whitelist(fixed,['range_min','range_max'])
            ? fixed.range_min : fixed;
        const log = normalizeBlockState(body.trunk.trunk_block), leaf = normalizeBlockState(body.canopy.leaf_block);
        const isOak = (block, modern, legacy, variant, keys) => (
            block.name === modern && Object.keys(block.states).every(k => keys.includes(k))
            || block.name === legacy && block.states[variant] === 'oak'
                && Object.keys(block.states).every(k => k === variant || keys.includes(k))
        );
        if (!isOak(log,'minecraft:oak_log','minecraft:log','old_log_type',['pillar_axis'])
            || !isOak(leaf,'minecraft:oak_leaves','minecraft:leaves','old_leaf_type',['persistent_bit','update_bit'])
            || log.states.pillar_axis && log.states.pillar_axis !== 'y') {
            throw new BedrockFeatureParseError('The editor currently accepts only upright oak logs and oak leaves.');
        }
        const {canopy_offset: canopyOffset, canopy_slope: slope = {rise:2,run:1}, min_width: minWidth = 1, variation_chance: chance} = body.canopy;
        const config = {trunkHeight, canopyOffset:{min:canopyOffset?.min,max:canopyOffset?.max}, slope:{rise:slope?.rise,run:slope?.run}, minWidth};
        const layers = classicCanopyLayers(config);
        const zero = p => p === 0 || isObject(p) && p.numerator === 0 && Number.isSafeInteger(p.denominator) && p.denominator > 0;
        if (!(Array.isArray(chance) ? chance.length === layers.length && chance.every(zero) : zero(chance))) {
            throw new BedrockFeatureParseError('Use zero corner chance for every layer. Short arrays and random corners are not supported.');
        }
        if (trunkHeight > 64 || layers.length > 12 || layers[0].radius > 16 || layers[0].y < 0
            || canopyOffset.max > 12 || slope.rise > 16 || slope.run > 16) throw new RangeError('The oak exceeds editor limits.');
        // Import only geometry. Native soil, replacement and base-block rules are not executed.
        return {identifier,config};
    }

    const TERRAIN_FEATURE_SOURCE_LIMIT = 256_000;

    function terrainFeatureCategory(type) {
        if (type === 'minecraft:feature_rules') return 'rules';
        if (/(?:tree|vegetation|growing_plant)/.test(type)) return 'vegetation';
        if (/(?:carver|ore_feature|geode|sculk_patch)/.test(type)) return 'terrain';
        if (/(?:fossil|structure_template)/.test(type)) return 'structure';
        if (/(?:aggregate|sequence|weighted_random|conditional_list|rect_layout)/.test(type)) return 'composition';
        if (/(?:scatter|search|filter|snap_to_surface|block_feature|block_column|multiface|blob|scan_surface|threshold)/.test(type)) return 'placement';
        return 'other';
    }

    function terrainFeatureTypeCatalog() {
        return Object.freeze([...PUBLIC_FEATURE_TYPES, ...INTERNAL_OR_LEGACY_FEATURE_TYPES, 'minecraft:feature_rules']
            .sort().map(type => Object.freeze({
                type, category: terrainFeatureCategory(type), known: true,
                kind: type === 'minecraft:feature_rules' ? 'feature_rule' : 'feature',
                public: PUBLIC_FEATURE_TYPE_SET.has(type) || type === 'minecraft:feature_rules',
            })));
    }

    function terrainFeatureExportFilename(sourceName, identifier) {
        const base = String(sourceName || '').split(/[\\/]/).at(-1);
        const fallback = identifier.split(':').at(-1).split('/').at(-1) || 'feature';
        const stem = (base || fallback).replace(/\.json$/i, '')
            .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_')
            .replace(/^[. ]+|[. ]+$/g, '');
        const safe = Array.from(stem).slice(0, 100).join('') || 'feature';
        return (/^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i.test(safe) ? '_' + safe : safe) + '.json';
    }

    function terrainFeatureJsonWithoutTrivia(source) {
        return source.replace(/^\uFEFF/, '')
            .replace(/"(?:[^"\\]|\\[\s\S])*"|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, match => match[0] === '"' ? match : ' ')
            .replace(/"(?:[^"\\]|\\[\s\S])*"|,(?=\s*[}\]])/g, match => match === ',' ? '' : match);
    }

    function readTerrainFeatureSource(input, {sourceName} = {}) {
        const fail = (message, code) => new BedrockFeatureParseError(message, {code});
        const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
        let source;
        if (typeof input === 'string') {
            if (input.length > TERRAIN_FEATURE_SOURCE_LIMIT) throw new RangeError('Feature source exceeds the 256 KB limit.');
            const bytes = new TextEncoder().encode(input);
            if (bytes.byteLength > TERRAIN_FEATURE_SOURCE_LIMIT) throw new RangeError('Feature source exceeds the 256 KB limit.');
            if (decoder.decode(bytes) !== input) throw fail('Feature source contains invalid Unicode.', 'INVALID_UTF8');
            source = input;
        } else {
            const bytes = ArrayBuffer.isView(input) ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
                : input instanceof ArrayBuffer ? new Uint8Array(input) : null;
            if (!bytes) throw fail('Expected a feature JSON file as text or bytes.', 'INVALID_DOCUMENT');
            if (bytes.byteLength > TERRAIN_FEATURE_SOURCE_LIMIT) throw new RangeError('Feature source exceeds the 256 KB limit.');
            try { source = decoder.decode(bytes); }
            catch { throw fail('Feature source must be valid UTF-8.', 'INVALID_UTF8'); }
        }

        // Interpret comments/trailing commas in a separate buffer; never serialize the parsed value for export.
        const json = terrainFeatureJsonWithoutTrivia(source);
        const raw = parseJsonInput(json);
        if (!isObject(raw)) throw fail('Expected a Bedrock feature JSON object.', 'INVALID_DOCUMENT');
        const keys = Object.keys(raw).filter(key => PUBLIC_FEATURE_TYPE_SET.has(key)
            || INTERNAL_OR_LEGACY_FEATURE_TYPES.has(key) || key === 'minecraft:feature_rules'
            || /^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(key)
                && (/_feature$/.test(key) || isObject(raw[key]?.description) && 'identifier' in raw[key].description));
        if (keys.length !== 1) throw fail('Expected exactly one named feature or feature rule.', 'FEATURE_COMPONENT_COUNT');
        const type = keys[0];
        const body = raw[type];
        const identifier = normalizeIdentifier(body?.description?.identifier, 'Feature description.identifier');
        if (!/^(?:[a-z0-9_.-]+:)+[a-z0-9_./-]+$/.test(identifier) || identifier.length > 256)
            throw fail('Feature identifier is invalid or too long.', 'INVALID_IDENTIFIER');
        const kind = type === 'minecraft:feature_rules' ? 'feature_rule' : 'feature';
        const known = kind === 'feature_rule' || PUBLIC_FEATURE_TYPE_SET.has(type) || INTERNAL_OR_LEGACY_FEATURE_TYPES.has(type);
        let oak = null;
        if (type === 'minecraft:tree_feature') {
            try {
                const result = readTerrainOakFeature(json);
                const {trunkHeight, canopyOffset, slope, minWidth} = result.config;
                const config = Object.freeze({trunkHeight, canopyOffset: Object.freeze(canopyOffset), slope: Object.freeze(slope), minWidth});
                oak = Object.freeze({identifier: result.identifier, config});
            } catch { /* It is still a lossless, exportable source, not a placeable oak. */ }
        }
        return Object.freeze({
            source, filename: terrainFeatureExportFilename(sourceName, identifier), identifier, type, kind, known, oak,
            formatVersion: typeof raw.format_version === 'string' ? raw.format_version : null,
            placesFeature: kind === 'feature_rule' && typeof body.description?.places_feature === 'string'
                ? body.description.places_feature : null,
            placementPass: kind === 'feature_rule' ? body.conditions?.placement_pass : null,
            structureName: type === 'minecraft:structure_template_feature' && typeof body.structure_name==='string'
                ? body.structure_name : null,
            category: known ? terrainFeatureCategory(type) : 'other',
        });
    }


    // Deterministic, non-destructive subset for the interactive terrain brush.
    // Compile the complete graph so missing/unsupported children never become
    // silent partial placements. The original documents remain untouched.
    function createTerrainBrushResolver(entries) {
        const sources = new Map(), duplicates = new Set(), compiled = new Map();
        const supported = new Set(['minecraft:aggregate_feature','minecraft:sequence_feature',
            'minecraft:scatter_feature','minecraft:single_block_feature','minecraft:tree_feature']);
        for (const entry of entries) {
            if (entry.kind !== 'feature') continue;
            const old = sources.get(entry.identifier);
            if (old && old.source !== entry.source) duplicates.add(entry.identifier);
            else if (!old) sources.set(entry.identifier,entry);
        }
        const keys = (value, allowed) => isObject(value) && Object.keys(value).every(k=>allowed.includes(k));
        const block = value => {
            const name = typeof value === 'string' ? value : value?.name;
            return typeof name === 'string' && /^(?:[a-z0-9_.-]+:)?[a-z0-9_./-]+$/.test(name)
                && (typeof value === 'string' || keys(value,['name','states'])
                    && (value.states === undefined || isObject(value.states)
                        && Object.values(value.states).every(s=>typeof s==='string'||typeof s==='boolean'||Number.isSafeInteger(s))));
        };
        const list = value => value === undefined || Array.isArray(value) && value.every(block);
        const boundedOffset = value => Number.isSafeInteger(value) && Math.abs(value) <= 32;
        const uniformExtent = value => keys(value,['distribution','extent'])
            && value.distribution === 'uniform' && Array.isArray(value.extent) && value.extent.length === 2
            && value.extent.every(boundedOffset) && value.extent[0] <= value.extent[1];
        function resolve(identifier) {
            if (compiled.has(identifier)) return compiled.get(identifier);
            const registry = new FeatureRegistry(), oak = new Map(), visited = new Map(), checking = new Set();
            let usesSeed = false;
            const fail = (reason,id) => { throw Object.assign(new Error(reason + ': ' + id),{reason,id}); };
            function visit(id, depth) {
                if (depth > 24) fail('limit',id);
                if (checking.has(id)) fail('cycle',id);
                if (visited.has(id)) return visited.get(id);
                if (duplicates.has(id)) fail('duplicate',id);
                const entry = sources.get(id);
                if (!entry) fail('missing',id);
                if (!supported.has(entry.type)) fail('unsupported',id);
                if (registry.features.size >= 96) fail('limit',id);
                const {body,type} = registry.registerFeature(terrainFeatureJsonWithoutTrivia(entry.source));
                checking.add(id);
                let refs = [], repeat = 1, cost = 1;
                if (type === 'minecraft:aggregate_feature' || type === 'minecraft:sequence_feature') {
                    if (!keys(body,['description','features',...(type==='minecraft:aggregate_feature'?['early_out']:[])])
                        || !Array.isArray(body.features) || !body.features.length || body.features.length > 64
                        || (body.early_out !== undefined && !['none','first_success','first_failure'].includes(body.early_out))) fail('unsupported',id);
                    refs = body.features;
                } else if (type === 'minecraft:scatter_feature') {
                    const distributionKeys = ['x','y','z','iterations','coordinate_eval_order'];
                    const dist = body.distribution === undefined ? body : body.distribution;
                    const axes = ['x','y','z'];
                    if (!keys(body,['description','places_feature',...(dist===body?distributionKeys:['distribution'])])
                        || (dist !== body && !keys(dist,distributionKeys))
                        || !axes.every(axis=>dist[axis]===undefined || boundedOffset(dist[axis]) || uniformExtent(dist[axis]))
                        || (dist.coordinate_eval_order!==undefined && !/^(xyz|xzy|yxz|yzx|zxy|zyx)$/.test(dist.coordinate_eval_order))
                        || (dist.iterations !== undefined && (!Number.isSafeInteger(dist.iterations)||dist.iterations<1||dist.iterations>8))) fail('unsupported',id);
                    usesSeed ||= axes.some(axis => uniformExtent(dist[axis]) && dist[axis].extent[0] !== dist[axis].extent[1]);
                    refs = [body.places_feature]; repeat = dist.iterations ?? 1;
                } else if (type === 'minecraft:single_block_feature') {
                    if (!keys(body,['description','places_block','may_replace','may_attach_to','may_not_attach_to',
                            'enforce_placement_rules','enforce_survivability_rules','randomize_rotation'])
                        || !block(body.places_block) || /^(minecraft:)?(?:air|cave_air|void_air)$/.test(normalizeBlockState(body.places_block).name)
                        || !list(body.may_replace) || !list(body.may_attach_to) || !list(body.may_not_attach_to)
                        || ['enforce_placement_rules','enforce_survivability_rules','randomize_rotation']
                            .some(key=>body[key]!==undefined && body[key]!==false)) fail('unsupported',id);
                } else {
                    if (!entry.oak || !list(body.may_grow_on) || body.base_block!==undefined
                        || body.may_grow_through?.length || body.may_replace?.length
                        || (body.may_grow_through!==undefined&&!Array.isArray(body.may_grow_through))
                        || (body.may_replace!==undefined&&!Array.isArray(body.may_replace))) fail('unsupported',id);
                    const shape = planTerrainOak(entry.oak.config,[0,0,0]);
                    if (shape.cells.length > 4096) fail('limit',id);
                    cost += shape.cells.length;
                    oak.set(id,shape);
                }
                for (const ref of refs) {
                    if (typeof ref !== 'string' || !ref.trim()) fail('unsupported',id);
                    cost += repeat * visit(normalizeIdentifier(ref),depth+1);
                    if (cost > 4096) fail('limit',id);
                }
                checking.delete(id);
                visited.set(id,cost);
                return cost;
            }
            let result;
            try {
                visit(identifier,1);
                // Lightflow samples both integer endpoints for authored variation.
                // This RNG and extent policy do not claim Bedrock world-seed parity.
                const runtime = new FeatureRuntime({registry,strictParity:false,maxDepth:24,
                    semantics:{distributionExtentUpperInclusive:true}});
                runtime.registerHandler('minecraft:tree_feature',(feature,ctx)=>{
                    const p = ctx.currentPosition;
                    const ground = ctx.world.getBlock({...p,y:p.y-1});
                    if (!ground || /:(?:air|water|flowing_water|lava|flowing_lava)$/.test(ground.name)
                        || (feature.body.may_grow_on?.length && !blockMatchesAny(ground,feature.body.may_grow_on,ctx.services)))
                        return placementResult(false,p);
                    const shape = oak.get(feature.identifier);
                    const placed = shape.cells.map(({position,block})=>({block,position:addPosition(p,position)}));
                    if (placed.some(({position})=>!ctx.world.canWrite(position)||ctx.world.getBlock(position).name!=='minecraft:air'))
                        return placementResult(false,p);
                    for (const {position,block} of placed) ctx.world.setBlock(position,block);
                    // Match the documented Sequence design: the next stage
                    // starts at the tree's highest generated block.
                    return placementResult(true,{...p,y:p.y+Math.max(shape.logs-1,shape.layers.at(-1).y)});
                });
                runtime.registerHandler('minecraft:sequence_feature',(feature,ctx)=>{
                    const checkpoint = ctx.world.checkpoint();
                    const result = runtime.placeSequence(feature,ctx);
                    if (!result.success) ctx.world.restore(checkpoint);
                    return result;
                });
                // Swaps inside the same stamp are allowed only if the source
                // explicitly permits replacing the previously staged block.
                runtime.registerHandler('minecraft:single_block_feature',(feature,ctx)=>{
                    const p = ctx.currentPosition;
                    if (!ctx.world.canWrite(p) || (!feature.body.may_replace?.length && ctx.world.getBlock(p).name!=='minecraft:air'))
                        return placementResult(false,p);
                    return runtime.placeSingleBlock(feature,ctx);
                });
                result = {usesSeed,plan(origin,read=()=>null,allow=()=>true,{seed=0,trace=false}={}){
                    if (!Number.isInteger(seed) || seed < -0x80000000 || seed > 0x7fffffff)
                        throw new RangeError('Feature seed must be a signed 32-bit integer.');
                    if (!Array.isArray(origin)||origin.length!==3||!origin.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=30_000_000))
                        throw new RangeError('Invalid feature brush origin.');
                    const [x,y,z] = origin, writes = new Map(), journal = [];
                    const air = normalizeBlockState('minecraft:air');
                    const world = {
                        getBlock(pos) {return writes.get(positionKey(pos))?.block || read(pos) || air;},
                        canWrite(pos) {return allow(pos) && !read(pos);},
                        checkpoint() {return journal.length;},
                        restore(checkpoint) {
                            while (journal.length>checkpoint) {
                                const [key,previous] = journal.pop();
                                if (previous) writes.set(key,previous);
                                else writes.delete(key);
                            }
                        },
                        setBlock(position,block) {
                            if (Object.values(position).some(n=>!Number.isSafeInteger(n)||Math.abs(n)>30_000_000))
                                throw new RangeError('Feature brush placement exceeds terrain coordinates.');
                            const key = positionKey(position);
                            const existing = !world.canWrite(position);
                            if (existing) throw Object.assign(new Error('Occupied terrain'),{reason:'blocked'});
                            journal.push([key,writes.get(key)]);
                            writes.set(key,{position,block});
                        },
                    };

                    const sink = trace ? terrainPlacementTrace() : false;
                    const result = runtime.place(identifier,{world,position:{x,y,z},trace:sink,
                        rng:new DeterministicFallbackRandom(seed,{zeroIsDefault:false})});
                    return {outputPosition:result.outputPosition, success:result.success&&writes.size>0,
                        cells:result.success ? [...writes.values()] : [],...(sink?{trace:sink.snapshot()}:{})};
                }};
            } catch (error) {
                result = {reason:error.reason || 'unsupported',id:error.id || identifier};
            }
            compiled.set(identifier,result);
            return result;
        }
        return {resolve};
    }

    // Bedrock does not guarantee the order of siblings in the same pass.
    const TERRAIN_FEATURE_PASSES = Object.freeze([
        'pregeneration_pass', 'first_pass', 'before_underground_pass', 'underground_pass',
        'after_underground_pass', 'before_surface_pass', 'surface_pass', 'after_surface_pass',
        'before_sky_pass', 'sky_pass', 'after_sky_pass', 'final_pass',
    ]);

    function terrainFeatureBrushOffsets({shape='point', radius=4, count=1, distribution='uniform', seed=0} = {}) {
        if (shape === 'point') return [[0,0]];
        radius = clamp(asInteger(radius,4),1,24);
        count = clamp(asInteger(count,1),1,16);
        const rng = new DeterministicFallbackRandom(seed,{zeroIsDefault:false});
        const candidates = [];
        for (let z=-radius;z<=radius;z++) for (let x=-radius;x<=radius;x++) {
            if (shape==='disc' && x*x+z*z>radius*radius) continue;
            if (distribution==='grid') {
                const spacing=Math.max(1,Math.round(2*radius/Math.sqrt(count)));
                if (x%spacing || z%spacing) continue;
            }
            const priority=distribution==='cluster'
                ? (1+x*x+z*z)*rng.nextFloat()
                : rng.nextFloat();
            candidates.push({offset:[x,z],priority});
        }
        candidates.sort((a,b)=>a.priority-b.priority);
        return candidates.slice(0,count*3).map(({offset})=>offset);
    }

    function terrainFeatureReferences(type, body) {
        const name = type.replace(/^minecraft:/, '');
        if (name === 'feature_rules') return [{id: body.description.places_feature || body.places_feature}];
        if (name === 'weighted_random_feature') {
            return weightedEntries(body.features || body.feature_choices || body.choices)
                .filter(({weight}) => weight > 0).map(({value, weight}) => ({
                    id: typeof value === 'string' ? value : value?.feature || value?.places_feature || value?.value, weight,
                }));
        }
        if (name === 'sequence_feature' || name === 'aggregate_feature')
            return (body.features || []).map(id => ({id}));
        const references = [];
        const scan = value => {
            if (!isObject(value) && !Array.isArray(value)) return;
            for (const [key, child] of Object.entries(value)) {
                if (typeof child === 'string' && (['places_feature', 'feature_to_place', 'feature'].includes(key) || key.endsWith('_feature')))
                    references.push({id: child, optional:key==='log_decoration_feature'});
                else scan(child);
            }
        };
        scan(body);
        return references;
    }

    function createTerrainPreviewResolver(entries, options = {}) {
        const registry = new FeatureRegistry(), sources = new Map(), duplicates = new Set(), compiled = new Map();
        const legacy = createTerrainBrushResolver(entries);
        for (const entry of entries) {
            const key = entry.kind + ':' + entry.identifier;
            const previous = sources.get(key);
            if (previous && previous.source !== entry.source) duplicates.add(key);
            if (!previous) sources.set(key, entry);
        }
        const runtime = new FeatureRuntime({registry, strictParity:false, maxDepth:32,
            semantics:{distributionExtentUpperInclusive:true}});
        const skippedDecorations = new Set();
        const kernels = terrainPreviewKernels(runtime, {...options,skippedDecorations});
        for (const [type, handler] of Object.entries(kernels)) runtime.registerHandler('minecraft:'+type+'_feature', handler);
        runtime.registerHandler('minecraft:single_block_feature', (feature, ctx) => {
            const p = ctx.currentPosition;
            if (!ctx.world.canWrite(p) || (!feature.body.may_replace?.length && !terrainIsAir(ctx.world.getBlock(p))))
                return placementResult(false,p);
            return runtime.placeSingleBlock(feature,ctx);
        });
        runtime.registerHandler('minecraft:sequence_feature', (feature, ctx) => {
            const tx = ctx.world.beginTransaction(), result = runtime.placeSequence(feature,{...ctx,world:tx});
            if (result.success) tx.commit();
            return result;
        });
        const types = new Set([...Object.keys(kernels).map(type => 'minecraft:'+type+'_feature'),
            ...['aggregate','sequence','weighted_random','scatter','search','single_block','snap_to_surface',
                'surface_relative_threshold','partially_exposed_blob','growing_plant'].map(type => 'minecraft:'+type+'_feature')]);
        const definitions = new Map();
        function describe(id, kind) {
            const key = kind + ':' + id;
            if (!sources.has(key)) return {id, issue:'missing', refs:[]};
            if (definitions.has(key)) return definitions.get(key);
            const entry = sources.get(key), body = parseJsonInput(terrainFeatureJsonWithoutTrivia(entry.source))[entry.type];
            let issue = duplicates.has(key) ? 'duplicate' : null, definition;
            try {
                definition = kind === 'feature_rule' ? registry.registerRule(terrainFeatureJsonWithoutTrivia(entry.source))
                    : registry.registerFeature(terrainFeatureJsonWithoutTrivia(entry.source));
            } catch { issue ||= 'invalid'; }
            if (kind === 'feature' && !types.has(entry.type)) issue ||= 'unsupported';
            if (entry.type === 'minecraft:fossil_feature' && !options.fossils?.length) issue ||= 'structure';
            if (entry.type === 'minecraft:structure_template_feature' && !options.templates?.has(body.structure_name)) issue ||= 'structure';
            let refs = [];
            try { refs = terrainFeatureReferences(entry.type, body); }
            catch { issue ||= 'invalid'; }
            const row = {id, type:entry.type, pass:entry.placementPass, issue, refs, body, definition};
            definitions.set(key,row);
            return row;
        }
        function resolve(identifier, kind = 'feature') {
            const key = kind + ':' + identifier;
            if (compiled.has(key)) return compiled.get(key);
            let failure, usesSeed = false, usesBiome = false, approximate = false, modifiesTerrain = false;
            let count = 0;
            const active = new Set(), inspected = new Set();
            function visit(id, type, depth, weight) {
                if (count++ >= 256 || depth >= 32) {
                    failure ||= {reason:'limit',id};
                    return {id, depth, issue:'limit'};
                }
                const current = describe(id,type);
                const issue = active.has(id) && type === 'feature' ? 'cycle' : current.issue;
                if (issue) failure ||= {reason:issue,id};
                const row = {id, depth, weight, type:current.type, issue, pass:current.pass,
                    earlyOut:current.body?.early_out, biomeFilter:current.body?.conditions?.['minecraft:biome_filter'],
                    order:current.body?.distribution?.coordinate_eval_order || current.body?.coordinate_eval_order,
                    iterations:current.body?.distribution?.iterations ?? current.body?.iterations};
                if (issue === 'cycle' || inspected.has(id) && type === 'feature') {
                    row.shared = !issue;
                    return row;
                }
                const isKernel = Object.hasOwn(kernels,current.type?.slice(10,-8));
                const featureType = current.type || '';
                usesSeed ||= isKernel || /weighted_random|scatter|feature_rules|growing_plant|blob/.test(featureType)
                    || Array.isArray(current.body?.places_block) || current.body?.randomize_rotation === true;
                approximate ||= isKernel || /scatter|feature_rules|growing_plant|blob/.test(featureType)
                    || !!(current.body?.enforce_placement_rules || current.body?.enforce_survivability_rules);
                usesBiome ||= /(?:query|q)\.has_biome_tag/i.test(JSON.stringify(current.body));
                modifiesTerrain ||= /ore_feature|carver_feature|fossil_feature|structure_template_feature|geode_feature|vegetation_patch_feature/.test(featureType);
                if (type === 'feature') active.add(id);
                row.children = [];
                for (const ref of current.refs) {
                    if (count > 256) break;
                    const previous = failure;
                    if (ref.optional) failure = undefined;
                    const child = visit(ref.id,'feature',depth+1,ref.weight);
                    if (ref.optional) {
                        child.optional = true;
                        if (failure) skippedDecorations.add(id);
                        failure = previous;
                    }
                    row.children.push(child);
                }
                row.unresolved = !!issue || row.children.some(child=>child.issue||child.unresolved);
                if (type === 'feature') {
                    active.delete(id);
                    if (!row.unresolved) inspected.add(id);
                }
                return row;
            }
            const tree = visit(identifier,kind,0);
            const result = {tree,...failure,usesSeed,usesBiome,approximate,modifiesTerrain};
            if (!failure) {
                // Preserve the previous brush's seed, collision and output rules for its supported subset.
                const old = kind === 'feature' ? legacy.resolve(identifier) : null;
                if (old?.plan) result.usesSeed = old.usesSeed;
                result.plan = (origin, read, allow, settings = {}) => {
                    if (old?.plan) return old.plan(origin,read,allow,settings);
                    return planTerrainFeaturePreview(runtime,identifier,kind,origin,read,allow,settings);
                };
            }
            compiled.set(key,result);
            return result;
        }
        return {resolve};
    }

    const terrainIsAir = block => !block || /^minecraft:(?:air|cave_air|void_air)$/.test(block.name);
    const terrainIsSolid = block => !terrainIsAir(block) && !/:(?:water|flowing_water|lava|flowing_lava)$/.test(block.name);
    const terrainOffset = (p,x,y,z) => ({x:p.x+x,y:p.y+y,z:p.z+z});

    function terrainPreviewMolang(biomeTags) {
        const cache = new Map();
        const operators = new Map(Object.entries({
            '+':[4,(a,b)=>a+b], '-':[4,(a,b)=>a-b], '*':[5,(a,b)=>a*b], '/':[5,(a,b)=>a/b], '%':[5,(a,b)=>a%b],
            '<':[3,(a,b)=>+(a<b)], '<=':[3,(a,b)=>+(a<=b)], '>':[3,(a,b)=>+(a>b)], '>=':[3,(a,b)=>+(a>=b)],
            '==':[2,(a,b)=>+(a===b)], '!=':[2,(a,b)=>+(a!==b)], '&&':[1], '||':[0],
        }));
        const math = new Map(['floor','ceil','trunc','round','abs','min','max','sqrt','pow','sin','cos'].map(key=>[
            'math.'+key, ['sin','cos'].includes(key) ? value=>Math[key](value*Math.PI/180) : Math[key],
        ]));
        math.set('math.clamp',clamp);
        const normalize = token => token.replace(/^v\./,'variable.').replace(/^q\./,'query.').replace(/^t\./,'temp.');
        function compile(source) {
            if (source.length > 4096) throw Error('Molang expression exceeds the Terrain preview limit.');
            const tokens = source.toLowerCase().match(/'[^'\r\n]*'|(?:\d*\.\d+|\d+\.?\d*)(?:e[+-]?\d+)?|[a-z_][\w.]*|==|!=|<=|>=|&&|\|\||[^\s]/g) || [];
            if (tokens.length>256) throw Error('Molang expression exceeds the Terrain preview limit.');
            let i = 0;
            const eat = value => tokens[i] === value && !!++i;
            const expect = value => { if (!eat(value)) throw Error('Expected '+value+' in Molang: '+source); };
            function primary() {
                if (eat('(')) { const value = expression(); expect(')'); return value; }
                if (eat('-')) { const value = primary(); return ctx=>-value(ctx); }
                if (eat('+')) return primary();
                if (eat('!')) { const value = primary(); return ctx=>+!value(ctx); }
                const token = normalize(tokens[i++] || '');
                if (/^'[^']*'$/.test(token)) return ()=>token.slice(1,-1);
                if (/^(?:\d|\.\d)/.test(token)) return ()=>Number(token);
                if (token === 'true' || token === 'false') return ()=>+(token === 'true');
                if (!/^[a-z_][\w.]*$/.test(token)) throw Error('Invalid Molang: '+source);
                if (eat('(')) {
                    const args = [];
                    if (!eat(')')) { do { args.push(expression()); } while (eat(',')); expect(')'); }
                    return ctx=>call(token,args.map(arg=>arg(ctx)),ctx);
                }
                return ctx=>variable(token,ctx);
            }
            function expression(min = 0) {
                let value = primary();
                while (operators.has(tokens[i]) && operators.get(tokens[i])[0] >= min) {
                    const operator = tokens[i++], [precedence, apply] = operators.get(operator);
                    const left = value, right = expression(precedence+1);
                    value = operator === '&&' ? ctx=>+(!!left(ctx)&&!!right(ctx))
                        : operator === '||' ? ctx=>+(!!left(ctx)||!!right(ctx)) : ctx=>apply(left(ctx),right(ctx));
                }
                if (min === 0 && eat('?')) {
                    const condition = value, yes = expression();
                    expect(':');
                    const no = expression();
                    return ctx=>condition(ctx)?yes(ctx):no(ctx);
                }
                return value;
            }
            const statements = [];
            while (i < tokens.length) {
                const returning = eat('return');
                const assigning = !returning && /^(?:temp|variable|v|t)\./.test(tokens[i]) && tokens[i+1] === '=';
                const key = assigning ? normalize(tokens[i]) : null;
                if (assigning) i+=2;
                statements.push({returning,key,value:expression()});
                if (i < tokens.length) expect(';');
            }
            return ctx=>{
                let value = 0;
                for (const statement of statements) {
                    value = statement.value(ctx);
                    if (statement.key) ctx.variables.set(statement.key,value);
                    if (statement.returning) break;
                }
                return value;
            };
        }
        function variable(key,ctx) {
            const axis = key.at(-1);
            if (/^variable\.world[xyz]$/.test(key)) return ctx.current[axis];
            if (/^variable\.origin[xyz]$/.test(key)) return ctx.origin[axis];
            if (key === 'variable.index' || key === 'variable.iteration') return ctx.iteration;
            if (key === 'variable.is_legacy') return 0;
            if (ctx.variables.has(key)) return ctx.variables.get(key);
            throw Error('Unsupported Molang variable: '+key);
        }
        function call(key,args,ctx) {
            if (math.has(key)) return math.get(key)(...args);
            const [x,z] = args;
            if (key === 'query.has_biome_tag') return +biomeTags.has(x);
            if (key === 'query.heightmap' || key === 'query.above_top_solid')
                return (ctx.world.getSurfaceY(x??ctx.current.x,z??ctx.current.z, key === 'query.above_top_solid') ?? ctx.origin.y-1)+1;
            if (key === 'math.random') return x+ctx.rng.nextFloat()*(z-x);
            if (key === 'math.random_integer') return Math.ceil(x)+ctx.rng.nextInt(Math.max(1,Math.floor(z)-Math.ceil(x)+1));
            if (key === 'query.noise') {
                const hash = (Math.imul(Math.trunc(x*4096),374761393)^Math.imul(Math.trunc(z*4096),668265263)) >>> 0;
                return (Math.imul(hash^(hash>>>13),1274126177) >>> 0)/2147483648-1;
            }
            throw Error('Unsupported Molang function: '+key);
        }
        return {evaluate(source, ctx) {
            if (!cache.has(source)) {
                if (cache.size >= 256) cache.clear();
                cache.set(source,compile(source));
            }
            return cache.get(source)(ctx);
        }};
    }

    function terrainPlacementTrace() {
        const sink = new TraceSink(true), push = sink.push.bind(sink);
        sink.push = (type,data)=> {
            if (sink.sequence<160 && ['feature_begin','feature_end','feature_error'].includes(type)) push(type,data);
        };
        return sink;
    }

    function planTerrainFeaturePreview(runtime,id,kind,origin,read=()=>null,allow=()=>true,{seed=0,trace=false,biomeTags=[]}={}) {
        if (!Number.isInteger(seed) || seed < -0x80000000 || seed > 0x7fffffff)
            throw new RangeError('Feature seed must be a signed 32-bit integer.');
        if (!Array.isArray(origin) || origin.length!==3 || !origin.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=30_000_000))
            throw new RangeError('Invalid feature preview origin.');
        const [x,y,z] = origin, air = normalizeBlockState('minecraft:air'), cells = new Map();
        let work = 0;
        const spend = (amount=1) => {
            work += amount;
            if (work > 180_000) throw RangeError('Feature preview exceeds its work limit.');
        };
        const inBounds = p => [p.x,p.y,p.z].every((n,i)=>Number.isSafeInteger(n)&&Math.abs(n)<=30_000_000&&Math.abs(n-origin[i])<=192);
        function overlay(parent,writes = new Map()) {
            const world = {
                minY:y-192,maxY:y+192,
                getBlock(p) {
                    spend();
                    return inBounds(p) ? writes.get(positionKey(p))?.block || (parent ? parent.getBlock(p) : read(p)) || air : air;
                },
                canWrite(p) { return inBounds(p) && allow(p); },
                setBlock(position,block) {
                    spend();
                    if (!world.canWrite(position)) return;
                    writes.set(positionKey(position),{position,block:normalizeBlockState(block)});
                    if (writes.size > 24_000) throw RangeError('Feature preview exceeds its block limit.');
                },
                getSurfaceY(x,z,solid=true) {
                    const match = solid ? terrainIsSolid : block=>!terrainIsAir(block);
                    for (let level=world.maxY;level>=world.minY;level--)
                        if (match(world.getBlock({x,y:level,z}))) return level;
                    return null;
                },
                beginTransaction() { return overlay(world); },
                commit() { for (const {position,block} of writes.values()) parent.setBlock(position,block); },
                rollback() { writes.clear(); },
            };
            return world;
        }
        const sink = trace ? terrainPlacementTrace() : false;
        const services = {spend,terrainPreview:true, evaluateBiomeFilter:()=>true,
            canPlaceBlock:(block,p,world)=>{
                if (/cocoa|bee_nest/.test(block.name))
                    return ['north','east','south','west'].some(face=>/log|wood/.test(world.getBlock(addPosition(p,FACE_OFFSETS[face])).name));
                if (/plant|flower|sapling|mushroom|grass|fern|roots/.test(block.name))
                    return terrainIsSolid(world.getBlock(terrainOffset(p,0,-1,0)));
                return true;
            }};
        services.canBlockSurvive = services.canPlaceBlock;
        const settings = {world:overlay(null,cells),position:{x,y,z},trace:sink,services,molang:terrainPreviewMolang(new Set(biomeTags)),
            rng:new DeterministicFallbackRandom(seed,{zeroIsDefault:false})};
        const result = kind==='feature_rule' ? runtime.executeRule(id,settings) : runtime.place(id,settings);
        const changes = [...cells.values()].filter(({position,block})=>{
            const original = read(position) || air;
            return block.name!==original.name || JSON.stringify(block.states)!==JSON.stringify(original.states||{});
        });
        return {outputPosition:result.outputPosition,success:result.success&&changes.length>0,
            cells:result.success?changes:[],trace:sink ? sink.snapshot() : undefined};
    }

    function terrainPreviewKernels(runtime,{templates,fossils,skippedDecorations} = {}) {
        function size(value,ctx,fallback,min,max) {
            let n = fallback;
            if (Array.isArray(value) && value.length===2) n = value[0]+(value[1]-value[0])*nextFloat(ctx);
            else if (Number.isFinite(value?.base)) n = value.base+(value.intervals||[])
                .reduce((sum,interval)=>sum+nextInt(ctx,Math.max(1,asInteger(interval))),0);
            else if (value!=null) n = evaluateRange(value,ctx,{integer:true});
            return clamp(asInteger(n,fallback),min,max);
        }
        function tree(feature,ctx) {
            const {body} = feature, p = ctx.currentPosition;
            const trunkKey = Object.keys(body).find(key=>key==='trunk'||key.endsWith('_trunk'));
            const canopyKey = Object.keys(body).find(key=>key==='canopy'||key.endsWith('_canopy'));
            const trunk = body[trunkKey], canopy = body[canopyKey];
            if (!trunk?.trunk_block) return placementResult(false,p);
            const soil = terrainOffset(p,0,-1,0), ground = ctx.world.getBlock(soil);
            if (!terrainIsSolid(ground) || body.may_grow_on?.length&&!blockMatchesAny(ground,body.may_grow_on,ctx.services))
                return placementResult(false,p);
            const tx = ctx.world.beginTransaction(), logs = new Map();
            const bark = resolvePlacementBlock(trunk.trunk_block,ctx);
            const fallen = trunkKey==='fallen_trunk';
            const height = size(fallen?trunk.log_length:trunk.trunk_height,ctx,6,1,48)
                + size(trunk.height_modifier,ctx,0,-8,8);
            const width = size(trunk.trunk_width,ctx,1,1,4);
            let top = Math.max(1,height)-1;
            const log = (dx,dy,dz,block=bark)=>{
                const at = terrainOffset(p,dx,dy,dz);
                logs.set(positionKey(at),{at,block});
            };
            const crowns = [];
            if (fallen) {
                log(0,0,0);
                const direction = nextInt(ctx,4), dx = [1,0,-1,0][direction], dz = [0,1,0,-1][direction];
                const axis = dx ? 'x' : 'z', horizontal = {...bark,states:{...bark.states,pillar_axis:axis}};
                for (let i=2;i<height+2;i++) log(dx*i,0,dz*i,horizontal);
            } else {
                for (let dy=0;dy<=top;dy++) for (let dx=0;dx<width;dx++) for (let dz=0;dz<width;dz++) log(dx,dy,dz);
                crowns.push([Math.floor(width/2),top,Math.floor(width/2)]);
                if (/fancy|acacia|cherry|mangrove/.test(trunkKey)) {
                    const branches = trunkKey==='fancy_trunk'?3:2, start = Math.max(1,top-3);
                    for (let i=0;i<branches;i++) {
                        const angle = (i+nextFloat(ctx)*0.7)*Math.PI*2/branches;
                        let dx=0, dz=0;
                        for (let step=1;step<=3;step++) {
                            dx=Math.round(Math.cos(angle)*step); dz=Math.round(Math.sin(angle)*step);
                            log(dx,start+step,dz);
                        }
                        crowns.push([dx,start+3,dz]);
                    }
                }
            }
            for (const {at,block} of logs.values()) {
                const existing = tx.getBlock(at);
                if (!tx.canWrite(at) || !terrainIsAir(existing)
                    && !blockMatchesAny(existing,body.may_replace||[],ctx.services)
                    && !blockMatchesAny(existing,body.may_grow_through||[],ctx.services)) return placementResult(false,p);
                tx.setBlock(at,block);
            }
            const foliage = canopy?.leaf_block ? resolvePlacementBlock(canopy.leaf_block,ctx) : null;
            function leaves(dx,dy,dz) {
                const at=terrainOffset(p,dx,dy,dz), current=tx.getBlock(at);
                if (!logs.has(positionKey(at)) && tx.canWrite(at) && (terrainIsAir(current)
                    || blockMatchesAny(current,body.may_replace||[],ctx.services))) {
                    tx.setBlock(at,foliage);
                    top=Math.max(top,dy);
                }
            }
            if (foliage && canopyKey==='canopy') {
                const offset = canopy.canopy_offset || {};
                const min = clamp(asInteger(offset.min,-3),-24,16), max = clamp(asInteger(offset.max,0),min,16);
                const slope = canopy.canopy_slope || {}, width = size(canopy.min_width,ctx,1,0,12);
                const layers = classicCanopyLayers({trunkHeight:height,canopyOffset:{min,max},minWidth:width,
                    slope:{rise:size(slope.rise,ctx,2,1,16),run:size(slope.run,ctx,1,1,16)}});
                if (!layers || layers.some(layer=>layer.radius>24)) throw RangeError('Tree canopy exceeds the Terrain preview limit.');
                for (const {index,y,radius} of layers) {
                    const chance = Array.isArray(canopy.variation_chance) ? canopy.variation_chance[index] : canopy.variation_chance;
                    for (let dx=-radius;dx<=radius;dx++) for (let dz=-radius;dz<=radius;dz++) {
                        if (radius && Math.abs(dx)===radius && Math.abs(dz)===radius && chance && evaluateChance(chance,ctx)) continue;
                        leaves(dx,y,dz);
                    }
                }
            } else if (foliage) {
                const conifer = /pine|spruce/.test(canopyKey);
                const radius = size(canopy.max_radius||canopy.core_radius||canopy.base_radius||canopy.canopy_radius,ctx,conifer?3:4,1,12);
                const crownHeight = size(canopy.canopy_height,ctx,conifer?Math.max(4,Math.round(height*.67)):4,2,24);
                for (const [cx,cy,cz] of crowns) for (let row=0;row<crownHeight;row++) {
                    const dy = conifer?cy+1-row:cy+row-Math.floor(crownHeight/2)+1;
                    const r = conifer ? Math.min(radius,Math.floor(row/2))
                        : Math.max(1,Math.round(radius*Math.sin(Math.PI*(row+1)/(crownHeight+1))));
                    for (let dx=-r;dx<=r;dx++) for (let dz=-r;dz<=r;dz++)
                        if (dx*dx+dz*dz<=r*r+1) leaves(cx+dx,dy,cz+dz);
                }
            }
            const decoration = trunk.trunk_decoration || canopy?.canopy_decoration;
            if (decoration?.decoration_block) {
                const block = resolvePlacementBlock(decoration.decoration_block,ctx);
                for (const {at} of logs.values()) for (const face of ['north','east','south','west']) {
                    const adjacent = addPosition(at,FACE_OFFSETS[face]);
                    if (tx.canWrite(adjacent) && terrainIsAir(tx.getBlock(adjacent)) && evaluateChance(decoration.decoration_chance??0.1,ctx))
                        tx.setBlock(adjacent,block);
                }
            }
            if (fallen && trunk.log_decoration_feature && !skippedDecorations.has(feature.identifier)) for (const {at} of logs.values())
                runtime._place(trunk.log_decoration_feature,childContext(ctx,{world:tx,currentPosition:terrainOffset(at,0,1,0)}));
            tx.commit();
            return placementResult(true,terrainOffset(p,0,top,0));
        }
        function ore({body},ctx) {
            const p=ctx.currentPosition, rules=body.replace_rules || [body];
            const count=size(body.count,ctx,0,0,256);
            if (!count || !rules.length) return placementResult(false,p);
            const angle=nextFloat(ctx)*Math.PI, spread=Math.max(1,count/8), vertical=nextFloat(ctx)*3-1.5;
            const visited=new Set();
            let placed=0;
            for (let i=0;i<count;i++) {
                const t=2*i/Math.max(1,count-1)-1;
                const origin=terrainOffset(p,Math.round(Math.sin(angle)*spread*t),Math.round(vertical*t),Math.round(Math.cos(angle)*spread*t));
                const radius=Math.max(1,Math.round((1+Math.cos(t*Math.PI/2))*spread*0.45*nextFloat(ctx)));
                for (let dx=-radius;dx<=radius;dx++) for (let dy=-radius;dy<=radius;dy++) for (let dz=-radius;dz<=radius;dz++) {
                    ctx.services.spend();
                    if (placed>=count) return placementResult(true,p);
                    if (dx*dx+dy*dy+dz*dz>radius*radius) continue;
                    const at=terrainOffset(origin,dx,dy,dz), key=positionKey(at);
                    if (visited.has(key)||!ctx.world.canWrite(at)) continue;
                    visited.add(key);
                    const existing=ctx.world.getBlock(at);
                    if (!terrainIsSolid(existing)) continue;
                    const rule=rules.find(rule=>!rule.may_replace?.length||blockMatchesAny(existing,rule.may_replace,ctx.services));
                    if (!rule?.places_block) continue;
                    if (body.discard_chance_on_air_exposure && Object.values(FACE_OFFSETS).some(offset=>
                        terrainIsAir(ctx.world.getBlock(addPosition(at,offset)))) && evaluateChance(body.discard_chance_on_air_exposure,ctx)) continue;
                    ctx.world.setBlock(at,resolvePlacementBlock(rule.places_block,ctx)); placed++;
                }
            }
            return placementResult(placed>0,p);
        }
        function carver({body,type},ctx) {
            const p=ctx.currentPosition;
            const underwater=type==='minecraft:underwater_cave_carver_feature';
            let angle=nextFloat(ctx)*Math.PI*2, x=p.x,y=p.y,z=p.z, placed=0;
            const width=clamp(2+evalMolang(body.width_modifier??0,ctx,'carver.width_modifier'),1,7);
            const fill=resolvePlacementBlock(body.fill_with||'minecraft:air',ctx);
            const sample=(values,fallback)=>Array.isArray(values)&&values.length===2
                ? Number(values[0])+(Number(values[1])-Number(values[0]))*nextFloat(ctx):fallback;
            const h=clamp(sample(body.horizontal_radius_multiplier,1),0.25,3);
            const v=clamp(sample(body.vertical_radius_multiplier,1)*sample(body.y_scale,1),0.25,3);
            const floor=clamp(sample(body.floor_level,-1),-1,1);
            const length=12+nextInt(ctx,17);
            for (let step=0;step<length;step++) {
                angle+=(nextFloat(ctx)-0.5)*0.5;
                x+=Math.cos(angle);z+=Math.sin(angle);y+=(nextFloat(ctx)-0.5)*0.7;
                const radius=width*(0.75+Math.sin(Math.PI*step/length)*0.65);
                if (body.skip_carve_chance>0 && nextInt(ctx,asInteger(body.skip_carve_chance,1))===0) continue;
                const r=Math.ceil(radius*h), ry=Math.ceil(radius*v);
                const center={x:Math.round(x),y:Math.round(y),z:Math.round(z)};
                for (let dx=-r;dx<=r;dx++) for (let dy=-ry;dy<=ry;dy++) for (let dz=-r;dz<=r;dz++) {
                    ctx.services.spend();
                    if (dy/ry<floor || (dx*dx+dz*dz)/(r*r)+dy*dy/(ry*ry)>1) continue;
                    const at=terrainOffset(center,dx,dy,dz);
                    if (at.y>(Number(body.height_limit)||Infinity)||!ctx.world.canWrite(at)) continue;
                    const existing=ctx.world.getBlock(at);
                    if (!terrainIsSolid(existing) && !(underwater && body.replace_air_with && terrainIsAir(existing))) continue;
                    if (/bedrock|lightflow:occupied/.test(existing.name)) continue;
                    ctx.world.setBlock(at,terrainIsAir(existing)?resolvePlacementBlock(body.replace_air_with,ctx):fill); placed++;
                }
            }
            return placementResult(placed>0,p);
        }
        function stampTemplate(template,ctx,oreBlock) {
            const p=ctx.currentPosition;
            if (!template?.length) return placementResult(false,p);
            let placed=0;
            for (const {position,block} of template) {
                const at=addPosition(p,position);
                if (terrainIsAir(block)||!ctx.world.canWrite(at)) continue;
                const existing=ctx.world.getBlock(at);
                if (/bedrock|lightflow:occupied/.test(existing.name)) continue;
                ctx.world.setBlock(at,oreBlock&&nextFloat(ctx)<0.18?oreBlock:block); placed++;
            }
            return placementResult(placed>0,p);
        }
        function multiface({body},ctx) {
            const p=ctx.currentPosition, block=resolvePlacementBlock(body.places_block,ctx);
            const faces=[['down',1,body.can_place_on_floor],['up',2,body.can_place_on_ceiling],
                ['south',4,body.can_place_on_wall],['west',8,body.can_place_on_wall],
                ['north',16,body.can_place_on_wall],['east',32,body.can_place_on_wall]];
            const limit=size(body.search_range,ctx,4,1,32), visited=new Set(), candidates=[p];
            for (let i=0;i<candidates.length&&i<128;i++) {
                const at=candidates[i], key=positionKey(at);
                if (visited.has(key) || !ctx.world.canWrite(at) || !terrainIsAir(ctx.world.getBlock(at))) continue;
                visited.add(key);
                const bits=faces.reduce((bits,[face,bit,allowed])=>{
                    const support=ctx.world.getBlock(addPosition(at,FACE_OFFSETS[face]));
                    return allowed&&terrainIsSolid(support)&&(!body.can_place_on?.length
                        || blockMatchesAny(support,body.can_place_on,ctx.services)) ? bits|bit:bits;
                },0);
                if(bits){
                    ctx.world.setBlock(at,{name:block.name,states:{...block.states,multi_face_direction_bits:bits}});
                    if(!evaluateChance(body.chance_of_spreading??0,ctx))return placementResult(true,at);
                }
                if(Math.abs(at.x-p.x)+Math.abs(at.y-p.y)+Math.abs(at.z-p.z)>=limit)continue;
                for(const offset of Object.values(FACE_OFFSETS))candidates.push(addPosition(at,offset));
            }
            return placementResult([...visited].some(key=>{
                const [x,y,z]=key.split(',').map(Number);
                return ctx.world.getBlock({x,y,z}).name===block.name;
            }),p);
        }
        function heightFilter({body},ctx) {
            const p=ctx.currentPosition, radius=size(body.search_radius,ctx,1,1,16);
            let up=0, down=0;
            for(const face of ['north','east','south','west'])for(let i=1;i<=radius;i++){
                const {x,z}=FACE_OFFSETS[face], surface=ctx.world.getSurfaceY(p.x+x*i,p.z+z*i);
                if(surface===null)return placementResult(false,p);
                up=Math.max(up,surface+1-p.y); down=Math.max(down,p.y-surface-1);
            }
            if(up<(body.min_required_upward_height_diff??0) || up>(body.max_allowed_upward_height_diff??Infinity)
                || down<(body.min_required_downward_height_diff??0) || down>(body.max_allowed_downward_height_diff??Infinity))
                return placementResult(false,p);
            return runtime._place(body.places_feature,ctx);
        }
        function vegetationPatch({body},ctx) {
            const p=ctx.currentPosition, radius=size(body.horizontal_radius,ctx,3,1,10);
            const range=size(body.vertical_range,ctx,5,1,24), depth=size(body.depth,ctx,1,1,8);
            const direction=body.surface==='ceiling'?1:-1, block=resolvePlacementBlock(body.ground_block,ctx);
            let placed=0;
            for(let x=-radius;x<=radius;x++)for(let z=-radius;z<=radius;z++){
                if (x*x+z*z>radius*radius && !evaluateChance(body.extra_edge_column_chance??0,ctx)) continue;
                let base;
                for(let y=-range;y<=range;y++){
                    const at=terrainOffset(p,x,-y*direction,z);
                    if(blockMatchesAny(ctx.world.getBlock(at),body.replaceable_blocks,ctx.services)
                        && terrainIsAir(ctx.world.getBlock(terrainOffset(at,0,-direction,0)))){base=at;break;}
                }
                if(!base)continue;
                const extra=evaluateChance(body.extra_deep_block_chance??0,ctx)?1:0;
                for(let layer=0;layer<depth+extra;layer++){
                    const at=terrainOffset(base,0,direction*layer,0);
                    if(!ctx.world.canWrite(at)||!blockMatchesAny(ctx.world.getBlock(at),body.replaceable_blocks,ctx.services))break;
                    ctx.world.setBlock(at,block); placed++;
                }
                if(body.vegetation_feature && evaluateChance(body.vegetation_chance??0,ctx))
                    runtime._place(body.vegetation_feature,childContext(ctx,{currentPosition:terrainOffset(base,0,-direction,0)}));
            }
            return placementResult(placed>0,p);
        }
        function geode({body},ctx) {
            const p=ctx.currentPosition;
            const shell=[body.filler,body.inner_layer,body.middle_layer,body.outer_layer].map(value=>normalizeBlockState(value));
            const radius=size(body.max_radius??body.max_outer_wall_distance,ctx,6,3,12);
            const alternate=body.alternate_inner_layer&&normalizeBlockState(body.alternate_inner_layer);
            const crack=evaluateChance(body.generate_crack_chance??0,ctx), cross=size(body.base_crack_size,ctx,1,0,4);
            let placed=0;
            for(let x=-radius;x<=radius;x++)for(let y=-radius;y<=radius;y++)for(let z=-radius;z<=radius;z++){
                ctx.services.spend();
                const layer=Math.ceil(Math.hypot(x,y,z))-radius+3;
                if(layer>3)continue;
                const at=terrainOffset(p,x,y,z);
                if(!ctx.world.canWrite(at)||/bedrock|lightflow:occupied/.test(ctx.world.getBlock(at).name))continue;
                const inner=layer===1&&alternate&&evaluateChance(body.use_alternate_layer0_chance??0,ctx);
                let block=inner?alternate:shell[Math.max(0,layer)];
                if(crack&&x>0&&Math.hypot(y,z)<=cross)block=shell[0];
                ctx.world.setBlock(at,block); placed++;
            }
            return placementResult(placed>0,p);
        }
        return {
            tree,ore,cave_carver:carver,nether_cave_carver:carver,underwater_cave_carver:carver,
            multiface,height_difference_filter:heightFilter,vegetation_patch:vegetationPatch,geode,
            structure_template:({body},ctx)=>stampTemplate(templates?.get(body.structure_name),ctx),
            fossil:({body},ctx)=>stampTemplate(fossils?.[nextInt(ctx,fossils.length)],ctx,
                body.ore_block?resolvePlacementBlock(body.ore_block,ctx):null),
        };
    }

    function createTerrainOakFeatureSource(config, identifier = 'lightflow:classic_oak') {
        const layers = classicCanopyLayers(config);
        const zero = {numerator: 0, denominator: 1};
        const source = JSON.stringify({
            format_version: '1.13.0',
            'minecraft:tree_feature': {
                description: {identifier},
                trunk: {trunk_height: {range_min:config.trunkHeight, range_max:config.trunkHeight}, trunk_block: 'minecraft:oak_log'},
                canopy: {canopy_offset: config.canopyOffset, min_width: config.minWidth ?? 1, canopy_slope: config.slope ?? {rise:2,run:1},
                    leaf_block: 'minecraft:oak_leaves', variation_chance: layers.map(() => zero)},
            },
        }, null, 2) + '\n';
        const result = readTerrainFeatureSource(source);
        if (!result.oak) throw new RangeError('The oak exceeds editor limits.');
        return result;
    }

    function createTerrainOakVariantSource(originalEntry, config, identifier) {
        const original = readTerrainFeatureSource(originalEntry?.source);
        if (!original.oak) throw new BedrockFeatureParseError('Only measured oak sources can be edited.');
        const layers = classicCanopyLayers(config);
        const document = parseJsonInput(terrainFeatureJsonWithoutTrivia(original.source));
        const tree = document['minecraft:tree_feature'];
        tree.description.identifier = identifier ?? original.identifier;
        const height = tree.trunk.trunk_height;
        tree.trunk.trunk_height = isObject(height)
            ? {...height, range_min: config.trunkHeight, range_max: config.trunkHeight} : config.trunkHeight;
        const canopy = tree.canopy;
        canopy.canopy_offset = {...canopy.canopy_offset, min: config.canopyOffset.min, max: config.canopyOffset.max};
        const {rise, run} = config.slope ?? {rise:2,run:1};
        canopy.canopy_slope = {...canopy.canopy_slope, rise, run};
        canopy.min_width = config.minWidth ?? 1;
        if (Array.isArray(canopy.variation_chance)) {
            const chance = canopy.variation_chance;
            canopy.variation_chance = layers.map((_, i) => chance[i] ?? chance.at(-1));
        }
        const variant = readTerrainFeatureSource(JSON.stringify(document,null,2) + '\n');
        if (!variant.oak) throw new RangeError('The edited oak exceeds editor limits.');
        return variant;
    }

    function genericKernel(runtime, feature, ctx) {
        const kernel = ctx.services?.kernels?.[feature.type] || ctx.services?.kernels?.[feature.type.replace(/^minecraft:/, '')];
        if (!kernel) {
            throw new BedrockFeatureParityError(
                `No oracle-verified kernel is installed for ${feature.type}.`,
                {featureId: feature.identifier, featureType: feature.type, code: 'KERNEL_REQUIRED'}
            );
        }
        return kernel({runtime, feature, body: feature.body, context: ctx});
    }

    class FeatureRuntime {
        constructor(options = {}) {
            this.registry = options.registry || new FeatureRegistry();
            this.strictParity = options.strictParity !== false;
            this.semantics = Object.freeze({...DEFAULT_SEMANTICS, ...(options.semantics || {})});
            this.services = options.services || Object.create(null);
            this.handlers = new Map();
            this.maxDepth = Math.max(1, asInteger(options.maxDepth, 128));
            this.installDefaultHandlers();
        }

        installDefaultHandlers() {
            this.handlers.set('minecraft:aggregate_feature', this.placeAggregate.bind(this));
            this.handlers.set('minecraft:sequence_feature', this.placeSequence.bind(this));
            this.handlers.set('minecraft:weighted_random_feature', this.placeWeightedRandom.bind(this));
            this.handlers.set('minecraft:scatter_feature', this.placeScatter.bind(this));
            this.handlers.set('minecraft:search_feature', this.placeSearch.bind(this));
            this.handlers.set('minecraft:single_block_feature', this.placeSingleBlock.bind(this));
            this.handlers.set('minecraft:snap_to_surface_feature', this.placeSnapToSurface.bind(this));
            this.handlers.set('minecraft:surface_relative_threshold_feature', this.placeSurfaceRelativeThreshold.bind(this));
            this.handlers.set('minecraft:partially_exposed_blob_feature', this.placePartiallyExposedBlob.bind(this));
            this.handlers.set('minecraft:growing_plant_feature', this.placeGrowingPlant.bind(this));
            for (const type of PRIVATE_KERNEL_TYPES) {
                if (!this.handlers.has(type)) this.handlers.set(type, (feature, ctx) => genericKernel(this, feature, ctx));
            }
        }

        registerHandler(type, handler) {
            if (typeof handler !== 'function') throw new TypeError('Feature handler must be a function.');
            this.handlers.set(String(type), handler);
            return this;
        }

        createContext(options = {}) {
            const world = ensureWorld(options.world);
            const rng = adaptRandom(options.rng, {strictParity: options.strictParity ?? this.strictParity, seed: options.seed});
            const origin = normalizePosition(options.origin || options.position);
            return {
                runtime: this,
                world,
                rng,
                molang: options.molang || this.services.molang || null,
                services: options.services ? {...this.services, ...options.services} : this.services,
                trace: options.trace === false ? null : (options.trace instanceof TraceSink ? options.trace : new TraceSink(true)),
                strictParity: options.strictParity ?? this.strictParity,
                semantics: Object.freeze({...this.semantics, ...(options.semantics || {})}),
                origin,
                currentPosition: normalizePosition(options.position || origin),
                placementBiome: options.placementBiome ?? world.getBiome?.(origin) ?? null,
                variables: options.variables || new Map(),
                iteration: asInteger(options.iteration, 0),
                featureId: options.featureId || null,
                depth: asInteger(options.depth, 0),
                formatVersion: options.formatVersion || null,
            };
        }

        place(featureId, options = {}) {
            const base = options.runtimeContext ? options.runtimeContext : this.createContext(options);
            return this._place(featureId, base);
        }

        _place(featureId, ctx) {
            ctx.services?.spend?.();
            if (ctx.depth >= this.maxDepth) {
                throw new BedrockFeatureError(`Feature recursion exceeded ${this.maxDepth}.`, {code: 'FEATURE_RECURSION_LIMIT', featureId});
            }
            const feature = this.registry.requireFeature(featureId);
            const handler = this.handlers.get(feature.type);
            if (!handler) {
                throw new BedrockFeatureError(`Unsupported feature type '${feature.type}'.`, {
                    code: 'UNSUPPORTED_FEATURE_TYPE', featureId: feature.identifier, featureType: feature.type,
                });
            }
            const local = childContext(ctx, {
                featureId: feature.identifier,
                formatVersion: feature.formatVersion,
                depth: ctx.depth + 1,
            });
            local.trace?.push('feature_begin', {featureId: feature.identifier, featureType: feature.type, position: local.currentPosition});
            let result;
            try {
                result = handler(feature, local);
            } catch (error) {
                local.trace?.push('feature_error', {featureId: feature.identifier, featureType: feature.type, message: error?.message || String(error)});
                throw error;
            }
            if (!result || typeof result.success !== 'boolean') {
                throw new BedrockFeatureError(`Handler for ${feature.type} returned an invalid result.`, {code: 'INVALID_HANDLER_RESULT'});
            }
            local.trace?.push('feature_end', {featureId: feature.identifier, featureType: feature.type, success: result.success, outputPosition: result.outputPosition});
            return result;
        }

        executeRule(ruleId, options = {}) {
            const rule = this.registry.requireRule(ruleId);
            const ctx = this.createContext({...options, formatVersion: rule.formatVersion, featureId: rule.identifier});
            const conditions = rule.conditions || {};
            if (conditions.placement_pass && options.placementPass && conditions.placement_pass !== options.placementPass) {
                return placementResult(false, ctx.currentPosition, {attempts: 0, reason: 'placement_pass'});
            }
            if (conditions['minecraft:biome_filter']) {
                const evaluator = ctx.services?.evaluateBiomeFilter;
                if (!evaluator) {
                    if (ctx.strictParity) throw new BedrockFeatureParityError('Biome filter evaluator is required in strict parity mode.', {code: 'BIOME_FILTER_EVALUATOR_REQUIRED'});
                } else if (!evaluator(conditions['minecraft:biome_filter'], {world: ctx.world, position: ctx.currentPosition, biome: ctx.placementBiome})) {
                    return placementResult(false, ctx.currentPosition, {attempts: 0, reason: 'biome_filter'});
                }
            }
            const distribution = rule.distribution || {};
            if (!evaluateChance(distribution.scatter_chance, ctx, ctx.semantics, 'feature_rule.scatter_chance')) {
                return placementResult(false, ctx.currentPosition, {attempts: 0, reason: 'scatter_chance'});
            }
            const iterations = Math.max(0, asInteger(evalMolang(distribution.iterations ?? 1, ctx, 'feature_rule.iterations'), 1));
            ctx.services?.spend?.(iterations*4);
            const order = String(distribution.coordinate_eval_order || ctx.semantics.defaultCoordinateEvalOrder || 'xzy').toLowerCase();
            let success = false;
            let output = ctx.currentPosition;
            let successes = 0;
            for (let i = 0; i < iterations; i++) {
                const candidate = this.evaluateCoordinates(distribution, ctx, order, i, ctx.currentPosition, 'feature_rule');
                const result = this._place(rule.placesFeature, childContext(ctx, {currentPosition: candidate, iteration: i, featureId: rule.identifier}));
                if (result.success) {
                    success = true;
                    successes++;
                    output = result.outputPosition;
                }
            }
            return placementResult(success, output, {attempts: iterations, successes, ruleId: rule.identifier});
        }

        evaluateCoordinates(distribution, ctx, order, iteration, basePosition, reasonPrefix) {
            const candidate = {...basePosition};
            const normalizedOrder = /^[xyz]{3}$/.test(order) && new Set(order).size === 3 ? order : 'xzy';
            const local = childContext(ctx, {iteration, currentPosition: candidate});
            for (const axis of normalizedOrder) {
                local.currentPosition = {...candidate};
                if (local.molang?.setCurrentPosition) local.molang.setCurrentPosition({...candidate});
                const offset = evaluateDistribution(distribution[axis] ?? 0, local, ctx.semantics, `${reasonPrefix}.${axis}`);
                const absoluteY = axis==='y' && local.services?.terrainPreview && typeof distribution.y==='string'
                    && /(?:query|q)\.(?:heightmap|above_top_solid)\b/i.test(distribution.y);
                candidate[axis] = (absoluteY?0:basePosition[axis]) + asInteger(offset);
                local.currentPosition = {...candidate};
                if (local.molang?.setCurrentPosition) local.molang.setCurrentPosition({...candidate});
            }
            ctx.trace?.push('candidate_position', {featureId: ctx.featureId, iteration, order: normalizedOrder, base: basePosition, candidate});
            return candidate;
        }

        placeAggregate(feature, ctx) {
            const body = feature.body;
            const features = Array.isArray(body.features) ? body.features.map(normalizeIdentifier) : [];
            const earlyOut = body.early_out || 'none';
            let anySuccess = false;
            let output = ctx.currentPosition;
            for (const id of features) {
                const result = this._place(id, childContext(ctx, {currentPosition: ctx.currentPosition}));
                if (result.success) {
                    anySuccess = true;
                    output = result.outputPosition;
                    if (earlyOut === 'first_success') break;
                } else if (earlyOut === 'first_failure') {
                    break;
                }
            }
            return placementResult(anySuccess, output);
        }

        placeSequence(feature, ctx) {
            const features = Array.isArray(feature.body.features) ? feature.body.features.map(normalizeIdentifier) : [];
            let current = ctx.currentPosition;
            for (const id of features) {
                const result = this._place(id, childContext(ctx, {currentPosition: current}));
                if (!result.success) return placementResult(false, current);
                current = result.outputPosition;
            }
            return placementResult(true, current);
        }

        placeWeightedRandom(feature, ctx) {
            const body = feature.body;
            const source = body.features || body.feature_choices || body.choices || [];
            const selected = chooseWeighted(source, ctx, null, 'weighted_random_feature');
            let id = selected;
            if (isObject(selected)) id = selected.feature || selected.places_feature || selected.value;
            if (Array.isArray(selected)) id = selected[0];
            return this._place(normalizeIdentifier(id), childContext(ctx, {currentPosition: ctx.currentPosition}));
        }

        placeScatter(feature, ctx) {
            const body = feature.body;
            const distribution = isObject(body.distribution) ? body.distribution : body;
            const placesFeature = getFeatureReference(body, ['places_feature', 'feature_to_place', 'feature']);
            if (!placesFeature) throw new BedrockFeatureError('scatter_feature is missing places_feature.', {code: 'MISSING_FEATURE_REFERENCE'});
            if (!evaluateChance(distribution.scatter_chance, ctx, ctx.semantics, 'scatter.scatter_chance')) {
                return placementResult(false, ctx.currentPosition, {attempts: 0});
            }
            const iterations = Math.max(0, asInteger(evalMolang(distribution.iterations ?? 1, ctx, 'scatter.iterations'), 1));
            ctx.services?.spend?.(iterations*4);
            const order = String(distribution.coordinate_eval_order || ctx.semantics.defaultCoordinateEvalOrder || 'xzy').toLowerCase();
            let success = false;
            let output = ctx.currentPosition;
            let successes = 0;
            for (let i = 0; i < iterations; i++) {
                const candidate = this.evaluateCoordinates(distribution, ctx, order, i, ctx.currentPosition, 'scatter');
                if (ctx.services?.terrainPreview && body.project_input_to_floor === true) {
                    const surface = ctx.world.getSurfaceY(candidate.x,candidate.z);
                    if (surface === null) continue;
                    candidate.y = surface+1;
                }
                const result = this._place(placesFeature, childContext(ctx, {currentPosition: candidate, iteration: i}));
                if (result.success) {
                    success = true;
                    successes++;
                    output = result.outputPosition;
                }
            }
            return placementResult(success, output, {attempts: iterations, successes});
        }

        placeSearch(feature, ctx) {
            const body = feature.body;
            const placesFeature = getFeatureReference(body, ['places_feature', 'feature_to_place', 'feature']);
            if (!placesFeature) throw new BedrockFeatureError('search_feature is missing places_feature.', {code: 'MISSING_FEATURE_REFERENCE'});
            const volume = body.search_volume || {};
            const min = normalizePosition(volume.min || [-0, -0, -0]);
            const max = normalizePosition(volume.max || [0, 0, 0]);
            ctx.services?.spend?.(Object.keys(min).reduce((n,axis)=>n*(Math.abs(max[axis]-min[axis])+1),1));
            const axisToken = String(body.search_axis || '-y').toLowerCase();
            const axis = axisToken.endsWith('x') ? 'x' : axisToken.endsWith('z') ? 'z' : 'y';
            const positive = axisToken.startsWith('+');
            const required = Math.max(1, asInteger(body.required_successes, ctx.semantics.searchRequiredSuccesses));
            const candidates = this.enumerateSearchVolume(min, max, axis, positive).map(offset => addPosition(ctx.currentPosition, offset));
            const tx = typeof ctx.world.beginTransaction === 'function' ? ctx.world.beginTransaction() : new WorldTransaction(ctx.world);
            const successes = [];
            for (const candidate of candidates) {
                if (successes.length >= required) break;
                const result = this._place(placesFeature, childContext(ctx, {world: tx, currentPosition: candidate}));
                if (result.success) successes.push(result);
            }
            if (successes.length < required) {
                tx.rollback?.();
                return placementResult(false, ctx.currentPosition, {successes: successes.length, required});
            }
            tx.commit?.();
            return placementResult(true, successes[successes.length - 1].outputPosition, {successes: successes.length, required});
        }

        enumerateSearchVolume(min, max, axis, positive) {
            const low = {x: Math.min(min.x, max.x), y: Math.min(min.y, max.y), z: Math.min(min.z, max.z)};
            const high = {x: Math.max(min.x, max.x), y: Math.max(min.y, max.y), z: Math.max(min.z, max.z)};
            const layerValues = [];
            for (let v = low[axis]; v <= high[axis]; v++) layerValues.push(v);
            // Bedrock documentation: for -x, greater x is checked first.
            if (!positive) layerValues.reverse();
            const other = ['x', 'y', 'z'].filter(name => name !== axis);
            const result = [];
            for (const layer of layerValues) {
                for (let a = low[other[0]]; a <= high[other[0]]; a++) {
                    for (let b = low[other[1]]; b <= high[other[1]]; b++) {
                        const p = {x: 0, y: 0, z: 0};
                        p[axis] = layer;
                        p[other[0]] = a;
                        p[other[1]] = b;
                        result.push(p);
                    }
                }
            }
            return result;
        }

        placeSingleBlock(feature, ctx) {
            const body = feature.body;
            const pos = ctx.currentPosition;
            if (!canReplaceAt(ctx.world, pos, body.may_replace, ctx.services)) return placementResult(false, pos);
            if (!checkAttachRules(body, ctx.world, pos, ctx.services)) return placementResult(false, pos);
            let block = resolvePlacementBlock(body.places_block, ctx, 'single_block.places_block');
            if (body.randomize_rotation === true) block = rotateBlockCardinal(block, ctx);
            if (body.enforce_placement_rules === true) {
                const canPlace = ctx.services?.canPlaceBlock;
                if (!canPlace) {
                    if (ctx.strictParity) throw new BedrockFeatureParityError('canPlaceBlock service required to enforce placement rules.', {code: 'BLOCK_PLACEMENT_RULES_REQUIRED'});
                } else if (!canPlace(block, pos, ctx.world)) return placementResult(false, pos);
            }
            if (body.enforce_survivability_rules === true) {
                const canSurvive = ctx.services?.canBlockSurvive;
                if (!canSurvive) {
                    if (ctx.strictParity) throw new BedrockFeatureParityError('canBlockSurvive service required to enforce survivability rules.', {code: 'BLOCK_SURVIVAL_RULES_REQUIRED'});
                } else if (!canSurvive(block, pos, ctx.world)) return placementResult(false, pos);
            }
            ctx.world.setBlock(pos, block);
            ctx.trace?.push('block_write', {featureId: feature.identifier, position: pos, block});
            return placementResult(true, pos, {placed: 1});
        }

        placeSnapToSurface(feature, ctx) {
            const body = feature.body;
            const placesFeature = getFeatureReference(body, ['feature_to_snap', 'places_feature', 'feature_to_place']);
            if (!placesFeature) throw new BedrockFeatureError('snap_to_surface_feature is missing feature_to_snap.', {code: 'MISSING_FEATURE_REFERENCE'});
            const service = ctx.services?.snapToSurface;
            if (service) {
                const snapped = service({body, position: ctx.currentPosition, world: ctx.world, placementBiome: ctx.placementBiome, context: ctx});
                if (!snapped) return placementResult(false, ctx.currentPosition);
                if (ctx.placementBiome != null && ctx.world.getBiome && ctx.world.getBiome(snapped) !== ctx.placementBiome) return placementResult(false, ctx.currentPosition);
                return this._place(placesFeature, childContext(ctx, {currentPosition: normalizePosition(snapped)}));
            }
            if (ctx.strictParity) {
                throw new BedrockFeatureParityError('Exact snap_to_surface requires services.snapToSurface.', {code: 'SNAP_KERNEL_REQUIRED'});
            }
            const surface = String(body.surface || 'floor').toLowerCase();
            const range = Math.max(0, asInteger(body.search_range ?? body.vertical_search_range, 0));
            const snapped = this.fallbackSnap(ctx, surface, range, body);
            if (!snapped) return placementResult(false, ctx.currentPosition);
            return this._place(placesFeature, childContext(ctx, {currentPosition: snapped}));
        }

        fallbackSnap(ctx, surface, range, body) {
            const start = ctx.currentPosition;
            const testSurface = (support, target, face) => {
                const allowed = body.allowed_surface_blocks;
                if (Array.isArray(allowed) && allowed.length && !blockMatchesAny(ctx.world.getBlock(support), allowed, ctx.services)) return null;
                if ((!allowed || !allowed.length) && ctx.world.canSupport && !ctx.world.canSupport(support, face)) return null;
                const embed = body.embed_in_surface === true;
                return embed ? support : target;
            };
            if (surface === 'floor') {
                for (let d = 0; d <= range; d++) {
                    const support = {x: start.x, y: start.y - d, z: start.z};
                    const target = {x: start.x, y: support.y + 1, z: start.z};
                    if (ctx.world.getBlock(support).name !== 'minecraft:air' && ctx.world.getBlock(target).name === 'minecraft:air') return testSurface(support, target, 'up');
                }
            } else if (surface === 'ceiling') {
                for (let d = 0; d <= range; d++) {
                    const support = {x: start.x, y: start.y + d, z: start.z};
                    const target = {x: start.x, y: support.y - 1, z: start.z};
                    if (ctx.world.getBlock(support).name !== 'minecraft:air' && ctx.world.getBlock(target).name === 'minecraft:air') return testSurface(support, target, 'down');
                }
            }
            return null;
        }

        placeSurfaceRelativeThreshold(feature, ctx) {
            const body = feature.body;
            const placesFeature = getFeatureReference(body, ['feature_to_place', 'places_feature']);
            if (!placesFeature) throw new BedrockFeatureError('surface_relative_threshold_feature is missing feature_to_place.', {code: 'MISSING_FEATURE_REFERENCE'});
            const surfaceY = ctx.services?.estimatedSurfaceY
                ? ctx.services.estimatedSurfaceY(ctx.currentPosition.x, ctx.currentPosition.z, ctx)
                : ctx.world.getSurfaceY?.(ctx.currentPosition.x, ctx.currentPosition.z);
            if (!Number.isFinite(surfaceY)) return placementResult(false, ctx.currentPosition);
            const minimum = asInteger(body.minimum_distance_below_surface, 0);
            if (ctx.currentPosition.y > surfaceY - minimum) return placementResult(false, ctx.currentPosition);
            return this._place(placesFeature, childContext(ctx, {currentPosition: ctx.currentPosition}));
        }

        placePartiallyExposedBlob(feature, ctx) {
            const body = feature.body;
            if (ctx.strictParity && !ctx.services?.partiallyExposedBlobSemanticsVerified) {
                const kernel = ctx.services?.kernels?.[feature.type];
                if (kernel) return kernel({runtime: this, feature, body, context: ctx});
                throw new BedrockFeatureParityError('Exact partially_exposed_blob geometry/traversal requires an oracle-verified kernel.', {code: 'PARTIALLY_EXPOSED_BLOB_KERNEL_REQUIRED'});
            }
            const radius = clamp(asInteger(body.placement_radius_around_floor, 1), 1, 8);
            const probability = clamp(Number(body.placement_probability_per_valid_position ?? 1), 0, 1);
            const exposedFace = String(body.exposed_face || 'up').toLowerCase();
            const exposedOffset = FACE_OFFSETS[exposedFace] || FACE_OFFSETS.up;
            const block = normalizeBlockState(body.places_block);
            let placed = 0;
            for (let x = -radius; x <= radius; x++) {
                for (let y = -radius; y <= radius; y++) {
                    for (let z = -radius; z <= radius; z++) {
                        const pos = addPosition(ctx.currentPosition, {x, y, z});
                        if (nextFloat(ctx, 'partially_exposed_blob.probability') >= probability) continue;
                        let valid = true;
                        for (const [face, offset] of Object.entries(FACE_OFFSETS)) {
                            if (face === exposedFace) continue;
                            const neighbor = ctx.world.getBlock(addPosition(pos, offset));
                            if (neighbor.name === 'minecraft:air' || neighbor.name === 'minecraft:water') { valid = false; break; }
                        }
                        if (!valid) continue;
                        const exposedNeighbor = ctx.world.getBlock(addPosition(pos, exposedOffset));
                        if (exposedNeighbor.name !== 'minecraft:air' && exposedNeighbor.name !== 'minecraft:water') continue;
                        ctx.world.setBlock(pos, block);
                        placed++;
                    }
                }
            }
            return placementResult(placed > 0, ctx.currentPosition, {placed});
        }

        placeGrowingPlant(feature, ctx) {
            const body = feature.body;
            if (ctx.strictParity && !ctx.services?.growingPlantSemanticsVerified) {
                const kernel = ctx.services?.kernels?.[feature.type];
                if (kernel) return kernel({runtime: this, feature, body, context: ctx});
                throw new BedrockFeatureParityError('Exact growing_plant weighted/range semantics require an oracle-verified kernel or growingPlantSemanticsVerified=true.', {code: 'GROWING_PLANT_KERNEL_REQUIRED'});
            }
            const direction = String(body.growth_direction || 'UP').toUpperCase() === 'DOWN' ? -1 : 1;
            const heightSpec = chooseWeighted(body.height_distribution || [[{range_min: 1, range_max: 1}, 1]], ctx, null, 'growing_plant.height_distribution');
            const height = Math.max(1, asInteger(evaluateRange(heightSpec, ctx, {reason: 'growing_plant.height'}), 1));
            let placed = 0;
            let last = ctx.currentPosition;
            for (let i = 0; i < height; i++) {
                const pos = {x: ctx.currentPosition.x, y: ctx.currentPosition.y + direction * i, z: ctx.currentPosition.z};
                const existing = ctx.world.getBlock(pos);
                const replaceable = existing.name === 'minecraft:air' || (body.allow_water === true && existing.name === 'minecraft:water');
                if (!replaceable || ctx.services?.terrainPreview && !ctx.world.canWrite(pos)) break;
                const list = i === height - 1 ? body.head_blocks : body.body_blocks;
                let block = resolvePlacementBlock(chooseWeighted(list, ctx, null, 'growing_plant.block'), ctx, 'growing_plant.block');
                if (body.age != null) {
                    const age = asInteger(evaluateRange(body.age, ctx, {reason: 'growing_plant.age'}));
                    block = Object.freeze({name: block.name, states: Object.freeze({...block.states, age})});
                }
                ctx.world.setBlock(pos, block);
                placed++;
                last = pos;
            }
            return placementResult(placed > 0, last, {placed});
        }

        capabilities() {
            return PUBLIC_FEATURE_TYPES.map(type => ({
                type,
                handler: this.handlers.has(type),
                documentedRuntime: !PRIVATE_KERNEL_TYPES.has(type),
                requiresParityKernel: PRIVATE_KERNEL_TYPES.has(type),
            }));
        }
    }

    return Object.freeze({
        PUBLIC_FEATURE_TYPES,
        INTERNAL_OR_LEGACY_FEATURE_TYPES: Object.freeze(Array.from(INTERNAL_OR_LEGACY_FEATURE_TYPES)),
        PRIVATE_KERNEL_TYPES: Object.freeze(Array.from(PRIVATE_KERNEL_TYPES)),
        DEFAULT_SEMANTICS,
        BedrockFeatureError,
        BedrockFeatureParseError,
        BedrockFeatureParityError,
        FeatureRegistry,
        FeatureRuntime,
        SparseWorld,
        WorldTransaction,
        TraceSink,
        SequenceRandom,
        DeterministicFallbackRandom,
        parseFeatureDocument,
        parseFeatureRuleDocument,
        registerBehaviorPackDocuments,
        loadBehaviorPackDirectory,
        normalizeIdentifier,
        normalizePosition,
        normalizeBlockState,
        classicCanopyLayers,
        planTerrainOak,
        readTerrainOakFeature,
        readTerrainFeatureSource,
        terrainFeatureTypeCatalog,
        createTerrainBrushResolver,
        createTerrainPreviewResolver,
        TERRAIN_FEATURE_PASSES,
        terrainFeatureBrushOffsets,
        terrainFeatureJsonWithoutTrivia,
        createTerrainOakFeatureSource,
        createTerrainOakVariantSource,
        blockMatchesDescriptor,
        evaluateDistribution,
        evaluateChance,
        compareVersion,
    });
})();

if (typeof module !== 'undefined' && module.exports) {
    module.exports = BedrockFeatureRuntime;
}

if (typeof window !== 'undefined') {
    window.BedrockFeatureRuntime = BedrockFeatureRuntime;
}

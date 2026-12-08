(function () {
    'use strict';

    const PLUGIN_ID = 'studio_render';
    const STORAGE_KEY = 'studio_render.settings';
    const FRAME_STORAGE_KEY = 'studio_render.frame';
    const PROJECT_CAMERA_PRESETS_PROPERTY = 'studio_render_camera_presets_json';
    const SCENE_COMPOSER_UNDO_ASPECT = 'studio_render_scene_composer';
    const CAMERA_PRESET_SCHEMA_VERSION = 2;
    const MAX_OUTPUT_DIMENSION = 16384;
    const MAX_OUTPUT_PIXELS = 140000000;
    const DEFAULT_TILE_SIZE = 2048;
    const DEFAULT_ZOOM = 42;
    const PROMOTIONAL_RIM_MAX_RENDER_RADIUS = 192;


    const RESOLUTION_PRESETS = {
        hd: [1920, 1080],
        uhd: [3840, 2160],
        dci_4k: [4096, 2160],
        square_4k: [4096, 4096],
        eight_k: [7680, 4320],
        custom: [3840, 2160]
    };

    function createLightflowAspectRatioSVG(width, height) {
        const w = Number(width);
        const h = Number(height);
        const ratio = w / h;

        if (!Number.isFinite(ratio) || ratio <= 0 || w <= 0 || h <= 0) {
            throw new TypeError('Aspect ratio: width and height must be finite positive numbers.');
        }

        // Replica of the crop_square silhouette: 812-unit sides and a 140-unit radius.
        const maxSide = 812;
        const rectWidth = ratio >= 1 ? maxSide : maxSide * ratio;
        const rectHeight = ratio >= 1 ? maxSide / ratio : maxSide;
        const x = (960 - rectWidth) / 2;
        const y = -480 - rectHeight / 2;
        const radius = 140 * Math.min(rectWidth, rectHeight) / maxSide;
        const fmt = (value) => Number(value.toFixed(3));

        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -960 960 960"><rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(rectWidth)}" height="${fmt(rectHeight)}" rx="${fmt(radius)}" fill="#000"/></svg>`;
    }

    const LIGHTFLOW_ASPECT_RATIO_PRESETS = [
        { label: '16:9', width: 16, height: 9, group: 'Classic' },
        { label: '4:3', width: 4, height: 3, group: 'Classic' },
        { label: '3:2', width: 3, height: 2, group: 'Classic' },
        { label: '1:1', width: 1, height: 1, group: 'Square' },
        { label: '4:5', width: 4, height: 5, group: 'Vertical' },
        { label: '9:16', width: 9, height: 16, group: 'Vertical' },
        { label: '2.39:1', width: 2.39, height: 1, group: 'Cinema' }
    ];

    // Result of registerSVG, accessible as LIGHTFLOW_ASPECT_RATIO_ICONS['16:9'].
    const LIGHTFLOW_ASPECT_RATIO_ICONS = Object.create(null);
    const _lightflowAspectIconCache = new Map();

    function getLightManagerIconsApi() {
        if (typeof lightManagerIconsApi !== 'undefined' && lightManagerIconsApi && typeof lightManagerIconsApi.registerSVG === 'function') {
            return lightManagerIconsApi;
        }
        if (typeof window !== 'undefined' && window.LightManagerIcons && typeof window.LightManagerIcons.registerSVG === 'function') {
            return window.LightManagerIcons;
        }
        if (typeof globalThis !== 'undefined' && globalThis.LightManagerIcons && typeof globalThis.LightManagerIcons.registerSVG === 'function') {
            return globalThis.LightManagerIcons;
        }
        return null;
    }

    function getLightflowAspectRatioIcon(width, height) {
        const w = Number(width);
        const h = Number(height);
        const ratio = w / h;

        if (!Number.isFinite(ratio) || ratio <= 0 || w <= 0 || h <= 0) {
            throw new TypeError('Invalid aspect ratio.');
        }

        // A 1920×1080 resolution reuses the same icon as 16:9.
        const key = ratio.toFixed(6);
        if (_lightflowAspectIconCache.has(key)) {
            return _lightflowAspectIconCache.get(key);
        }

        const iconId = `lightflow:aspect-${key.replace('.', '_')}`;
        const svg = createLightflowAspectRatioSVG(w, h);
        const api = getLightManagerIconsApi();

        let icon;
        if (api && typeof api.registerSVG === 'function') {
            icon = api.registerSVG(
                iconId,
                svg,
                {
                    monochrome: true,
                    fallback: 'crop_square'
                }
            );
        } else {
            icon = () => {
                const currentApi = getLightManagerIconsApi();
                if (currentApi && typeof currentApi.registerSVG === 'function') {
                    const registered = currentApi.registerSVG(iconId, svg, {
                        monochrome: true,
                        fallback: 'crop_square'
                    });
                    _lightflowAspectIconCache.set(key, registered);
                    if (typeof Blockbench !== 'undefined' && typeof Blockbench.getIconNode === 'function') {
                        return Blockbench.getIconNode(registered);
                    }
                    return registered;
                }
                if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
                    const span = document.createElement('span');
                    span.className = 'lightflow-aspect-icon light_manager_custom_icon';
                    span.style.display = 'inline-flex';
                    span.style.alignItems = 'center';
                    span.style.justifyContent = 'center';
                    span.style.width = '1.2em';
                    span.style.height = '1.2em';
                    span.innerHTML = svg;
                    const rect = span.firstElementChild;
                    if (rect) rect.setAttribute('fill', 'currentColor');
                    return span;
                }
                return 'crop_square';
            };
            icon.iconId = iconId;
        }

        _lightflowAspectIconCache.set(key, icon);
        return icon;
    }

    function refreshLightflowAspectRatioIcons() {
        const api = getLightManagerIconsApi();
        if (!api || typeof api.registerSVG !== 'function') return;
        for (const preset of LIGHTFLOW_ASPECT_RATIO_PRESETS) {
            const key = (preset.width / preset.height).toFixed(6);
            const iconId = `lightflow:aspect-${key.replace('.', '_')}`;
            const icon = api.registerSVG(
                iconId,
                createLightflowAspectRatioSVG(preset.width, preset.height),
                {
                    monochrome: true,
                    fallback: 'crop_square'
                }
            );
            _lightflowAspectIconCache.set(key, icon);
            preset.icon = icon;
            LIGHTFLOW_ASPECT_RATIO_ICONS[preset.label] = icon;
        }
    }

    // Register the standard aspect ratios and attach each icon to its preset.
    for (const preset of LIGHTFLOW_ASPECT_RATIO_PRESETS) {
        preset.icon = getLightflowAspectRatioIcon(preset.width, preset.height);
        LIGHTFLOW_ASPECT_RATIO_ICONS[preset.label] = preset.icon;
    }

    const DEFAULT_SETTINGS = {
        camera_preset_id: '',
        angle_preset: 'view',
        resolution_preset: 'uhd',
        resolution: [3840, 2160],
        output_scale: 1,
        samples: '4',
        tile_size: 'auto',
        capture_area: 'full',
        match_frame_ratio: true,
        background_mode: 'transparent',
        background_color: '#101218',
        shading: true,
        show_gizmos: false,
        show_tile_grid: false,
        frame_lock_aspect: true,
        frame_guides: false,
        show_advanced: false,
        bloom_enabled: false,
        bloom_threshold: 0.78,
        bloom_soft_knee: 0.22,
        bloom_strength: 0.9,
        bloom_core_strength: 0.28,
        bloom_core_radius: 1.25,
        bloom_halo_strength: 0.72,
        bloom_radius: 24,
        rendercraft_halo_radius: 0.15,
        rendercraft_halo_softness: 1,
        bloom_hdr_strength: 0.75,
        bloom_emissive_strength: 1.25,
        bloom_occlusion: true,
        bloom_pipeline_revision: 3,
        viewport_bloom_enabled: true,
        // 0 follows every viewport render. A numeric value is an optional cap.
        viewport_bloom_fps: 0,
        viewport_bloom_quality: 'adaptive',
        viewport_composer_revision: 3,
        color_grading_enabled: false,
        exposure: 1.0,
        contrast: 1.0,
        saturation: 1.0,
        temperature: 0.0,
        tint: 0.0,
        vignette: 0.0,
        zoom: null,
        destination: 'preview',
        file_name: 'studio_render'
    };

    let exportAction;
    let quickRenderAction;
    let reopenRenderAction;
    let cancelRenderAction;
    let frameAction;
    let resetFrameAction;
    let cameraPresetsAction;
    let activeCameraPresetEditor;
    let activeCameraPresetPrompt;
    let sceneComposerAction;
    let sceneComposerPanel;
    let sceneComposerProjectListener;
    let sceneComposerCloseListener;
    let sceneComposerLifecycleHydrator;
    let sceneComposerFormListener;
    let sceneComposerPanelStyles;
    let sceneComposerAttachmentEstablished = false;
    let sceneComposerAttachmentTimers = [];
    let sceneComposerAttachmentListener;
    let sceneComposerUndoHooks;
    let framePipelineReadyListener;
    let framePipelineDisposedListener;
    let framePipelineRegistration;
    let framePipelineResources = [];
    let activeSceneComposerUndo = null;
    let sceneComposerRefreshFrame = null;
    let sceneComposerRevision = 0;
    let syncingSceneComposerPanel = false;
    let sceneComposerPanelMode = 'essentials';
    const sceneComposerPanelGroupsOpen = {
        preview: true,
        bloom: true,
        rim_halo: true,
        grading: false
    };
    let syncingSceneComposerDialog = false;
    let activeComposerDialog;
    let activeCameraPresetDialog;
    let activeAspectDialog;
    let cameraPresetsProjectProperty;
    let cameraPresetsParsedListener;
    let cameraPositionListener;
    let cameraNavigationMoveHandler;
    let cameraNavigationEndHandler;
    let cameraPresetPersistenceWarningShown = false;
    let stylesheet;
    let activeDialog;
    let currentSettings = Object.assign({}, DEFAULT_SETTINGS);
    let gpuGuidanceShown = false;
    let activeRenderSession = null;
    let studioTexturePauseTime = null;
    let studioTexturePausedDuration = 0;
    let studioRecoveryPreflight = null;
    const studioRecoveryCheckpointClips = new WeakMap();
    let studioRenderAttemptJournal = null;
    const studioRenderPreviewOwner = {
        preview: null,
        familyKey: '',
        project: null,
        generation: 0,
        created: 0,
        retired: 0,
        familyReuses: 0,
        lastRetireReason: ''
    };
    const publishedWindowBindings = new Map();
    const studioRenderReportedWarnings = new Set();
    const studioCameraPresetPreviews = new WeakSet();
    const cameraNavigationIntent = new WeakSet();
    const cameraNavigationBindings = new Map();
    const cameraNavigationStarts = new Map();
    const BLOOM_MASK_STATE = {
        emissiveMaterials: new WeakMap(),
        occluderMaterials: new WeakMap(),
        rendercraftMaterials: new WeakMap(),
        rendercraftBloomSupport: new WeakMap(),
        resources: new Set(),
        derivedResources: new Set()
    };
    const VIEWPORT_COMPOSER_STATE = new Map();
    const BLOOM_PIPELINE_BY_RENDERER = new WeakMap();
    const BLOOM_PIPELINE_INSTANCES = new Set();
    // Capability cache for the 2.3.1 temporal-AA accumulator. The render
    // path prefers RGBA16F linear accumulation and keeps Canvas2D as the
    // compatibility fallback when the framebuffer probe fails.
    const STUDIO_HDR_CAPABILITIES = new WeakMap();
    let activeStudioAccumulatorBytes = 0;
    let lastStudioAccumulationMode = 'cpu_srgb8';

    /*
     * Dialog and panel input is normalized into one settings object. The main
     * render path then plans tiles, drives Blockbench's offscreen preview,
     * composites optional masks/effects, and hands one final image to the
     * selected destination. Viewport Bloom uses a separate preview wrapper.
     */

    function publishWindowBinding(name, value) {
        if (!publishedWindowBindings.has(name)) {
            publishedWindowBindings.set(name, {
                hadOwnValue: Object.prototype.hasOwnProperty.call(window, name),
                previousValue: window[name],
                ownedValue: value
            });
        } else {
            publishedWindowBindings.get(name).ownedValue = value;
        }
        window[name] = value;
        return value;
    }

    function restoreWindowBindings() {
        Array.from(publishedWindowBindings.entries()).reverse().forEach(([name, binding]) => {
            if (window[name] !== binding.ownedValue) return;
            if (binding.hadOwnValue) window[name] = binding.previousValue;
            else delete window[name];
        });
        publishedWindowBindings.clear();
    }

    function claimStudioRenderFlags(session, preview) {
        const values = {
            LightManagerStudioRenderSession: true,
            LightManagerStudioRenderActive: true,
            LightManagerStudioRenderPreview: preview
        };
        session.windowFlags = Object.entries(values).map(([name, ownedValue]) => ({
            name,
            ownedValue,
            hadOwnValue: Object.prototype.hasOwnProperty.call(window, name),
            previousValue: window[name]
        }));
        session.windowFlags.forEach(binding => {
            window[binding.name] = binding.ownedValue;
        });
    }

    function restoreStudioRenderFlags(session) {
        if (!session?.windowFlags) return;
        session.windowFlags.reverse().forEach(binding => {
            if (window[binding.name] !== binding.ownedValue) return;
            if (binding.hadOwnValue) window[binding.name] = binding.previousValue;
            else delete window[binding.name];
        });
        session.windowFlags = null;
        const sourceRenderer = session.sourcePreview?.renderer;
        session.sourcePreview = null;
        // r129 stores native light arrays in shared material uniforms. The
        // offscreen renderer can replace them without changing the viewport's
        // cached light topology. Rebind and upload the live scene on its next
        // draw, after Studio releases ownership and before scheduling repaint.
        try {
            if (sourceRenderer && sourceRenderer.getContext?.()?.isContextLost?.() !== true &&
                typeof Canvas !== 'undefined' && Canvas.scene) {
                window.ShaderEngine?.invalidateRendererSceneLightBindings?.(sourceRenderer, Canvas.scene);
            }
        } catch (error) {
            console.warn('[Studio Render] Failed to restore native light bindings.', error);
        }
        // A scene/material update may have reached its RAF while Studio owned
        // the offscreen compiler. Its causes were intentionally preserved; queue
        // a fresh flush now that material mutation is safe again.
        try {
            if (window.ShaderEngine?.pendingSceneUpdateCauses?.size) {
                window.ShaderEngine.requestSceneUpdate?.('studio_render_release');
            }
        } catch (error) {}
        // Studio pauses the normal shader warm-up queue for the whole async
        // session. Resume it only after shared camera/shadow state is restored.
        try {
            window.ShaderEngine?.scheduleNextShaderWarmup?.();
        } catch (error) {}
        // Non-Studio previews are intentionally frozen while the offscreen
        // renderer owns the GPU. Repaint once ownership is released.
        try {
            window.LightflowRequestPreviewRender?.({ cause: 'studio_render_complete' });
        } catch (error) {}
    }

    const VIEWPORT_BLOOM_PROFILES = Object.freeze({
        adaptive: Object.freeze({
            scale: 1 / 3,
            scaleStates: Object.freeze([0.25, 1 / 3, 0.5, 2 / 3]),
            tier: 1,
            maxLevels: 4,
            minMipSize: 10,
            downsampleKernel: 'hq13_karis_first',
            upsampleKernel: 'tent9',
            maxDimension: 4096,
            adaptive: true
        }),
        performance: Object.freeze({
            scale: 0.25,
            maxLevels: 4,
            minMipSize: 8,
            downsampleKernel: 'dual_kawase',
            upsampleKernel: 'bilinear',
            maxDimension: 2048,
            adaptive: false
        }),
        balanced: Object.freeze({
            scale: 0.5,
            maxLevels: 5,
            minMipSize: 10,
            downsampleKernel: 'hq13_karis_first',
            upsampleKernel: 'tent9',
            maxDimension: 4096,
            adaptive: false
        }),
        high: Object.freeze({
            scale: 2 / 3,
            maxLevels: 6,
            minMipSize: 12,
            downsampleKernel: 'hq13_karis_first',
            upsampleKernel: 'tent9',
            maxDimension: MAX_OUTPUT_DIMENSION,
            adaptive: false
        })
    });
    const STUDIO_BLOOM_PROFILE = Object.freeze({
        ...VIEWPORT_BLOOM_PROFILES.high,
        quality: 'studio_high',
        adaptive: false
    });
    const STUDIO_POST_QUALITY_CONTRACT = Object.freeze({
        version: 'studio-post-max-v1',
        ambientOcclusion: Object.freeze({
            quality: 'studio',
            scale: 1,
            effectiveSPP: 18,
            hierarchyLevels: 0
        }),
        bloom: Object.freeze({
            quality: STUDIO_BLOOM_PROFILE.quality,
            scale: STUDIO_BLOOM_PROFILE.scale,
            maxLevels: STUDIO_BLOOM_PROFILE.maxLevels,
            downsampleKernel: STUDIO_BLOOM_PROFILE.downsampleKernel,
            upsampleKernel: STUDIO_BLOOM_PROFILE.upsampleKernel
        })
    });

    function warnStudioRenderOnce(key, message, error) {
        if (studioRenderReportedWarnings.has(key)) return;
        studioRenderReportedWarnings.add(key);
        console.warn(message, error);
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function toNumber(value, fallback) {
        const number = parseFloat(value);
        return Number.isFinite(number) ? number : fallback;
    }

    function roundDimension(value) {
        return Math.max(1, Math.round(toNumber(value, 1)));
    }

    function readJSON(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return fallback;
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : fallback;
        } catch (error) {
            warnStudioRenderOnce(`storage-read:${key}`, `[Studio Render] Stored data for "${key}" is invalid; using defaults.`, error);
            return fallback;
        }
    }

    function writeJSON(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            warnStudioRenderOnce(`storage-write:${key}`, `[Studio Render] Could not persist "${key}"; the current session remains usable.`, error);
        }
    }

    function translate(key, fallback) {
        if (typeof tl !== 'function') return fallback || key;
        const value = tl(key);
        return value === key ? (fallback || key) : value;
    }

    function isLightflowRenderMode() {
        const selected = window.Modes?.selected;
        if (!!selected && (selected.id === 'render' || selected === window.Modes?.render)) return true;
        const engine = window.ShaderEngine;
        const viewMode = String(engine?.getActiveViewMode?.() || '').toLowerCase();
        if (viewMode === 'lightflow' || viewMode === 'render') return true;
        const globalMode = String(engine?.globalRenderMode || '').toLowerCase();
        return !!globalMode && globalMode !== 'classic' && globalMode !== 'textured';
    }

    function getViewportBloomProfile(settings) {
        return VIEWPORT_BLOOM_PROFILES[settings?.viewport_bloom_quality] || VIEWPORT_BLOOM_PROFILES.adaptive;
    }

    function truncateText(text, maxLength) {
        const value = String(text || '');
        if (value.length <= maxLength) return value;
        return value.slice(0, Math.max(1, maxLength - 3)) + '...';
    }

    function getRendererContext(renderer) {
        try {
            return renderer && typeof renderer.getContext === 'function'
                ? renderer.getContext()
                : null;
        } catch (error) {
            return null;
        }
    }

    function getGLParameter(gl, parameter, fallback) {
        try {
            const value = gl && parameter !== undefined
                ? gl.getParameter(parameter)
                : null;
            return value || fallback;
        } catch (error) {
            return fallback;
        }
    }

    function classifyGpuRenderer(vendor, rendererName) {
        const text = `${vendor || ''} ${rendererName || ''}`.toLowerCase();

        if (/swiftshader|software|llvmpipe|warp|microsoft basic/.test(text)) {
            return 'software';
        }

        if (/nvidia|geforce|rtx|gtx|quadro|tesla|radeon rx|radeon pro|\brx\s*\d|intel\(r\) arc|arc\(tm\) a|arc\(tm\) b/.test(text)) {
            return 'dedicated';
        }

        if (/intel|uhd|iris|hd graphics|integrated|radeon graphics|vega|apple/.test(text)) {
            return 'integrated';
        }

        return 'unknown';
    }

    function getGpuProfile(renderer) {
        const gl = getRendererContext(renderer);

        if (!gl) {
            return {
                available: false,
                vendor: '',
                renderer: '',
                classification: 'unknown',
                maxTextureSize: 4096,
                maxRenderbufferSize: 4096,
                maxViewportSize: 4096
            };
        }

        let debugInfo = null;
        try {
            debugInfo = gl.getExtension && gl.getExtension('WEBGL_debug_renderer_info');
        } catch (error) {
            debugInfo = null;
        }

        const vendor = debugInfo
            ? getGLParameter(gl, debugInfo.UNMASKED_VENDOR_WEBGL, '')
            : getGLParameter(gl, gl.VENDOR, '');

        const rendererName = debugInfo
            ? getGLParameter(gl, debugInfo.UNMASKED_RENDERER_WEBGL, '')
            : getGLParameter(gl, gl.RENDERER, '');

        const viewportDims = getGLParameter(gl, gl.MAX_VIEWPORT_DIMS, null);
        const maxViewportSize = viewportDims && viewportDims.length >= 2
            ? Math.min(Number(viewportDims[0]) || 4096, Number(viewportDims[1]) || 4096)
            : 4096;

        return {
            available: true,
            vendor: String(vendor || ''),
            renderer: String(rendererName || ''),
            classification: classifyGpuRenderer(vendor, rendererName),
            maxTextureSize: Number(getGLParameter(gl, gl.MAX_TEXTURE_SIZE, 4096)) || 4096,
            maxRenderbufferSize: Number(getGLParameter(gl, gl.MAX_RENDERBUFFER_SIZE, 4096)) || 4096,
            maxViewportSize
        };
    }

    function getGpuClassLabel(profile) {
        const key = profile && profile.classification ? profile.classification : 'unknown';
        const labels = {
            dedicated: translate('studio_render.option.gpu.dedicated'),
            integrated: translate('studio_render.option.gpu.integrated'),
            software: translate('studio_render.option.gpu.software'),
            unknown: translate('studio_render.option.gpu.unknown')
        };
        return labels[key] || labels.unknown;
    }

    function getGpuDisplayName(profile) {
        if (!profile || !profile.available) {
            return translate('studio_render.option.gpu.unavailable');
        }
        return profile.renderer || profile.vendor || translate('studio_render.option.gpu.unknown');
    }

    function getGpuStatusLabel(renderer) {
        const profile = getGpuProfile(renderer);
        return truncateText(
            `${getGpuClassLabel(profile)} - ${getGpuDisplayName(profile)}`,
            32
        );
    }

    function getGpuGuidanceMessage(profile) {
        const lines = [
            `${translate('studio_render.field.gpu')}: ${getGpuClassLabel(profile)}`,
            `${translate('studio_render.field.gpu_renderer')}: ${getGpuDisplayName(profile)}`
        ];

        if (profile && profile.available) {
            lines.push(
                `MAX_TEXTURE_SIZE: ${profile.maxTextureSize}`,
                `MAX_RENDERBUFFER_SIZE: ${profile.maxRenderbufferSize}`,
                `MAX_VIEWPORT: ${profile.maxViewportSize}`
            );
        }

        lines.push('');

        if (profile && profile.classification === 'dedicated') {
            lines.push(translate('studio_render.message.gpu_dedicated'));
        } else {
            lines.push(translate('studio_render.message.gpu_guidance'));
        }

        return lines.join('\n');
    }

    function showGpuProfileDetails(renderer) {
        const profile = getGpuProfile(renderer);
        Blockbench.showMessageBox({
            title: translate('studio_render.message.gpu_title'),
            message: getGpuGuidanceMessage(profile),
            icon: profile.classification === 'dedicated' ? 'memory' : 'settings_suggest'
        });
    }

    function showGpuGuidanceIfNeeded(profile) {
        if (
            gpuGuidanceShown ||
            !profile ||
            profile.classification === 'dedicated'
        ) {
            return;
        }

        gpuGuidanceShown = true;
        Blockbench.showMessageBox({
            title: translate('studio_render.message.gpu_title'),
            message: getGpuGuidanceMessage(profile),
            icon: 'settings_suggest'
        });
    }

    function addTranslations() {
        Language.addTranslations('en', {
            'studio_render.plugin.title': 'Studio Render',
            'studio_render.plugin.description': 'Export high-resolution renders with supersampling, transparency and an adjustable capture frame.',
            'studio_render.action.export': 'Studio Render',
            'studio_render.action.export.desc': 'Open the render frame and capture controls.',
            'studio_render.action.reopen_last': 'Reopen Last Render',
            'studio_render.action.quick': 'Quick Render',
            'studio_render.action.draft': 'Render test image',
            'studio_render.action.draft.desc': 'Check this view at up to 960 px with one AA sample. Keeps your final output settings.',
            'studio_render.action.capture_view': 'Render current view',
            'studio_render.action.capture_view.desc': 'Render this view with your current output settings.',
            'studio_render.action.cancel': 'Cancel render',
            'studio_render.action.quick.desc': 'Render the current preview immediately with polished 4K studio defaults.',
            'studio_render.action.frame': 'Render Frame',
            'studio_render.action.frame.desc': 'Show or hide the capture frame.',
            'studio_render.action.reset_frame': 'Reset Render Frame',
            'studio_render.action.reset_frame.desc': 'Fit the frame to visible canvas content.',
            'studio_render.action.capture': 'Render Now',
            'studio_render.action.capture.desc': 'Render the current frame.',
            'studio_render.action.settings': 'Render Settings',
            'studio_render.action.settings.desc': 'Configure resolution, quality and output.',
            'studio_render.action.camera_presets': 'Camera Presets',
            'studio_render.action.camera_presets.desc': 'Save and manage project cameras and framing.',
            'studio_render.action.view_mode': 'Render Mode',
            'studio_render.action.global_material': 'Global Material',
            'studio_render.action.tile_grid': 'Tile Grid',
            'studio_render.action.tile_grid.desc': 'Show or hide render tile divisions.',
            'studio_render.action.close_frame': 'Close Frame',
            'studio_render.dialog.title': 'Studio Render',
            'studio_render.field.angle': 'Camera',
            'studio_render.field.camera_preset': 'Camera Preset',
            'studio_render.field.camera_preset_name': 'Preset Name',
            'studio_render.field.resolution_preset': 'Resolution',
            'studio_render.field.resolution': 'Custom Size',
            'studio_render.field.output_scale': 'Resolution Scale',
            'studio_render.field.samples': 'AA Samples',
            'studio_render.field.tile_size': 'Tile Size',
            'studio_render.field.capture_area': 'Capture Area',
            'studio_render.field.match_frame_ratio': 'Match Frame',
            'studio_render.field.background_mode': 'Background',
            'studio_render.field.background_color': 'Color',
            'studio_render.field.shading': 'Use Shading',
            'studio_render.field.show_gizmos': 'Show Gizmos',
            'studio_render.field.show_tile_grid': 'Show Tile Grid',
            'studio_render.field.show_advanced': 'Advanced',
            'studio_render.field.bloom_enabled': 'Bloom',
            'studio_render.field.bloom_threshold': 'Bloom Threshold',
            'studio_render.field.bloom_soft_knee': 'Threshold Soft Knee',
            'studio_render.field.bloom_strength': 'Bloom Strength',
            'studio_render.field.bloom_core_strength': 'Core Strength',
            'studio_render.field.bloom_core_radius': 'Core Radius',
            'studio_render.field.bloom_halo_strength': 'Halo Strength',
            'studio_render.field.bloom_radius': 'Halo Radius',
            'studio_render.composer.group.rim_halo': 'RenderCraft · Rim Halo',
            'studio_render.field.rendercraft_halo_radius': 'Rim Halo Radius',
            'studio_render.field.rendercraft_halo_softness': 'Rim Halo Softness',
            'studio_render.field.rendercraft_halo_radius.desc': 'Scales RenderCraft’s outer Glow Halo. 1 = material radius; 0 = hidden. Core glow and Bloom are unaffected.',
            'studio_render.field.rendercraft_halo_softness.desc': 'Softens the outer halo in the viewport and render. Does not affect Bloom.',
            'studio_render.field.bloom_hdr_strength': 'Bright Surface Bloom',
            'studio_render.field.bloom_emissive_strength': 'Emissive Texture Bloom',
            'studio_render.field.bloom_occlusion': 'Occlude Bloom',
            'studio_render.field.viewport_bloom_enabled': 'Viewport Bloom Preview',
            'studio_render.field.viewport_bloom_fps': 'Bloom FPS Limit',
            'studio_render.field.viewport_bloom_fps.desc': '0 follows the viewport refresh rate; higher values cap Bloom preview updates.',
            'studio_render.field.viewport_bloom_quality': 'Preview Quality',
            'studio_render.option.viewport_bloom.adaptive': 'Adaptive',
            'studio_render.option.viewport_bloom.performance': 'Performance',
            'studio_render.option.viewport_bloom.balanced': 'Balanced',
            'studio_render.option.viewport_bloom.high': 'High',
            'studio_render.action.open_advanced': 'Advanced Composer...',
            'studio_render.field.color_grading_enabled': 'Color Grading',
            'studio_render.field.exposure': 'Exposure',
            'studio_render.field.contrast': 'Contrast',
            'studio_render.field.saturation': 'Saturation',
            'studio_render.field.temperature': 'Temperature',
            'studio_render.field.tint': 'Tint',
            'studio_render.field.vignette': 'Vignette',
            'studio_render.action.scene_composer': 'Scene Composer...',
            'studio_render.action.scene_composer.desc': 'Adjust viewport and render effects together.',
            'studio_render.panel.composer': 'Output',
            'studio_render.workflow.camera': 'Camera & frame',
            'studio_render.workflow.save': 'Apply settings',
            'studio_render.workflow.quality': 'Quality',
            'studio_render.workflow.draft': 'Draft · 1 sample',
            'studio_render.workflow.standard': 'Balanced · 4 samples',
            'studio_render.workflow.high': 'Fine · 8 samples',
            'studio_render.workflow.more': 'Framing',
            'studio_render.workflow.aspect': 'Aspect ratio',
            'studio_render.workflow.aspect_custom': 'Custom…',
            'studio_render.workflow.aspect_dimensions': 'Width / Height',
            'studio_render.workflow.aspect_invalid': 'Enter two positive values.',
            'studio_render.workflow.sensor': 'Camera sensor…',
            'studio_render.workflow.aspect_more': 'More proportions',
            'studio_render.workflow.aspect_group.cinema': 'Cinema',
            'studio_render.workflow.aspect_group.panoramic': 'Panoramic & Ultrawide',
            'studio_render.workflow.aspect_group.mobile': 'Mobile',
            'studio_render.workflow.aspect_group.social': 'Social Media',
            'studio_render.workflow.aspect_group.vertical': 'Vertical & Portrait',
            'studio_render.workflow.aspect_group.classic': 'Classic & Photo',
            'studio_render.workflow.aspect_group.square': 'Square',
            'studio_render.workflow.aspect_group.paper': 'Paper (ISO 216)',
            'studio_render.workflow.lock': 'Lock proportions',
            'studio_render.workflow.guides': 'Rule of thirds',
            'studio_render.workflow.center': 'Center frame',
            'studio_render.workflow.fit': 'Fit to viewport',
            'studio_render.workflow.reference': 'Match reference image',
            'studio_render.workflow.reference_empty': 'No visible reference images',
            'studio_render.workflow.reference_outside': 'The reference image must fit inside the active viewport.',
            'studio_render.workflow.preview': 'Draft preview · up to 960 px',
            'studio_render.workflow.move_hint': 'Drag to move · Arrows: move · Shift + arrows: resize · Alt: 1 px · Enter / double-click: settings',
            'studio_render.workflow.resize_hint': 'Resize · Shift: toggle proportion lock · Alt: from center · Ctrl: square',
            'studio_render.workflow.frame_hint': 'Navigate inside the frame; drag its size label to reposition it.',
            'studio_render.workflow.size_hint': 'Export size follows the frame proportions. Choose Custom to enter dimensions.',
            'studio_render.workflow.bloom': 'Bloom',
            'studio_render.workflow.grading': 'Color & finishing',
            'studio_render.workflow.preview_group': 'Viewport preview',
            'studio_render.workflow.technical': 'Render performance',
            'studio_render.workflow.more_bloom': 'Bloom detail',
            'studio_render.workflow.more_color': 'White balance',
            'studio_render.workflow.more_output': 'Performance & helpers',
            'studio_render.workflow.essentials': 'Essentials',
            'studio_render.workflow.advanced': 'Advanced',
            'studio_render.workflow.output': 'Output',
            'studio_render.workflow.image': 'Image',
            'studio_render.workflow.preview_off': 'Bloom is enabled for export, but its viewport preview is off.',
            'studio_render.workflow.preview_on': 'Bloom preview enabled · Export uses final quality.',
            'studio_render.workflow.bloom_off': 'Bloom disabled in viewport and export.',
            'studio_render.workflow.no_contribution': 'Bloom is enabled, but the current settings add no visible contribution.',
            'studio_render.workflow.cancel': 'Cancel render',
            'studio_render.workflow.cancelling': 'Cancelling; restoring the scene…',
            'studio_render.composer.summary': 'Realtime Post-Processing',
            'studio_render.composer.summary.desc': 'Coordinate viewport preview and Studio Render finishing effects.',
            'studio_render.composer.status.bloom_on': 'Bloom on',
            'studio_render.composer.status.bloom_off': 'Bloom off',
            'studio_render.composer.status.preview_off': 'Bloom preview off',
            'studio_render.composer.status.no_contribution': 'Bloom has no visible contribution',
            'studio_render.composer.status.rim_off': 'Rim Halo off',
            'studio_render.composer.status.rim_on': 'Rim Halo',
            'studio_render.composer.status.grading_on': 'Color grading on',
            'studio_render.composer.status.grading_off': 'Color grading off',
            'studio_render.composer.group.preview': 'Viewport Preview',
            'studio_render.composer.group.bloom': 'Bloom',
            'studio_render.composer.group.grading': 'Color Grading',
            'studio_render.composer.section.playback': 'Preview Performance',
            'studio_render.composer.section.threshold': 'Threshold & Response',
            'studio_render.composer.section.core': 'Hot Core',
            'studio_render.composer.section.halo': 'Soft Halo',
            'studio_render.composer.section.sources': 'Light Sources',
            'studio_render.composer.section.image': 'Image Balance',
            'studio_render.composer.section.white_balance': 'White Balance',
            'studio_render.composer.section.finishing': 'Finishing',
            'studio_render.composer.action.advanced': 'Advanced Composer',
            'studio_render.undo.edit_composer': 'Edit Scene Composer',
            'studio_render.field.zoom': 'Focal Length',
            'studio_render.field.gpu': 'GPU',
            'studio_render.field.gpu_renderer': 'Renderer',
            'studio_render.field.destination': 'After Render',
            'studio_render.field.file_name': 'File Name',
            'studio_render.group.camera': 'Camera',
            'studio_render.group.camera_presets': 'Project Camera Presets',
            'studio_render.group.output': 'Output',
            'studio_render.group.frame': 'Frame',
            'studio_render.group.look': 'Look',
            'studio_render.group.effects': 'Final Effects',
            'studio_render.group.export': 'Export',
            'studio_render.option.camera.view': 'Current View',
            'studio_render.option.camera_preset.none': 'No Preset Selected',
            'studio_render.option.resolution.hd': 'HD - 1920 x 1080',
            'studio_render.option.resolution.uhd': '4K UHD - 3840 x 2160',
            'studio_render.option.resolution.dci_4k': '4K DCI - 4096 x 2160',
            'studio_render.option.resolution.square_4k': 'Square 4K - 4096 x 4096',
            'studio_render.option.resolution.eight_k': '8K UHD - 7680 x 4320',
            'studio_render.option.resolution.custom': 'Custom',
            'studio_render.option.samples.1': '1 sample',
            'studio_render.option.samples.2': '2 samples',
            'studio_render.option.samples.3': '3 samples',
            'studio_render.option.samples.4': '4 samples',
            'studio_render.option.samples.6': '6 samples',
            'studio_render.option.samples.8': '8 samples',
            'studio_render.option.tile.auto': 'Auto',
            'studio_render.option.tile.1024': '1024 px',
            'studio_render.option.tile.1536': '1536 px',
            'studio_render.option.tile.2048': '2048 px',
            'studio_render.option.tile.3072': '3072 px',
            'studio_render.option.gpu.dedicated': 'Dedicated GPU',
            'studio_render.option.gpu.integrated': 'Integrated GPU',
            'studio_render.option.gpu.software': 'Software Renderer',
            'studio_render.option.gpu.unknown': 'GPU Unknown',
            'studio_render.option.gpu.unavailable': 'WebGL renderer unavailable',
            'studio_render.option.area.full': 'Full Composition',
            'studio_render.option.area.frame': 'Render Frame',
            'studio_render.option.background.transparent': 'Transparent',
            'studio_render.option.background.solid': 'Solid Color',
            'studio_render.option.destination.preview': 'Open Preview',
            'studio_render.option.destination.save': 'Save PNG',
            'studio_render.option.destination.clipboard': 'Copy PNG',
            'studio_render.option.destination.texture': 'Load as Texture',
            'studio_render.button.render': 'Render',
            'studio_render.button.edit_frame': 'Edit Frame',
            'studio_render.button.reset_frame': 'Reset Frame',
            'studio_render.button.open_frame': 'Open Frame',
            'studio_render.button.apply_preset': 'Apply',
            'studio_render.button.create_preset': 'Create',
            'studio_render.button.update_preset': 'Update',
            'studio_render.button.rename_preset': 'Rename',
            'studio_render.button.delete_preset': 'Delete',
            'studio_render.button.save_preset': 'Save Preset',
            'studio_render.status.preparing': 'Preparing studio render...',
            'studio_render.status.tile': 'Rendering tile',
            'studio_render.status.downsample': 'Compositing final image...',
            'studio_render.status.encoding': 'Encoding PNG in the background...',
            'studio_render.status.handoff': 'Handing off rendered frame...',
            'studio_render.message.no_preview': 'No preview is available to render.',
            'studio_render.message.no_offscreen': 'Blockbench offscreen preview is not ready yet. Open a preview once and try again.',
            'studio_render.message.too_large': 'The requested output is too large for a safe browser canvas.',
            'studio_render.message.rendered': 'Studio render complete',
            'studio_render.message.render_in_progress': 'A Studio Render session is already in progress.',
            'studio_render.message.copied': 'Studio render copied to clipboard',
            'studio_render.message.gpu_title': 'Studio Render GPU',
            'studio_render.message.gpu_dedicated': 'Studio Render is already using a renderer that looks like a dedicated GPU.',
            'studio_render.message.gpu_guidance': 'Blockbench chooses the WebGL GPU before plugins run. To force a dedicated GPU, set Blockbench.exe to High performance in Windows Graphics settings or your NVIDIA/AMD control panel, then restart Blockbench.',
            'studio_render.message.preset_select': 'Select a project camera preset first.',
            'studio_render.message.preset_created': 'Camera preset created',
            'studio_render.message.preset_updated': 'Camera preset updated',
            'studio_render.message.preset_applied': 'Camera preset applied',
            'studio_render.message.preset_deleted': 'Camera preset deleted',
            'studio_render.message.preset_delete_confirm': 'Delete camera preset "{name}" from this project?',
            'studio_render.message.preset_temporary': 'Camera presets are temporary in this format. Save as .bbmodel to keep them.',
            'studio_render.message.preset_invalid_clipping': 'Far clipping must be greater than near clipping.',
            'studio_render.dialog.camera_presets': 'Project Camera Presets',
            'studio_render.library.search': 'Find a camera',
            'studio_render.library.capture': 'Save current view',
            'studio_render.library.empty': 'Save a view to return to its camera, frame and output size.',
            'studio_render.library.no_match': 'No matching cameras.',
            'studio_render.library.hint': 'Double-click to apply · ↑/↓ to browse',
            'studio_render.library.actions': 'Camera actions',
            'studio_render.library.duplicate': 'Duplicate camera',
            'studio_render.library.copy': 'copy',
            'studio_render.library.camera_details': 'Lens & projection details',
            'studio_render.library.frame_hint': 'Frame values are fractions of the viewport: 0–1. Use the render frame to compose visually.',
            'studio_render.library.name_required': 'Give this camera a name.',
            'studio_render.library.use_frame': 'Use current render frame',
            'studio_render.library.edit': 'Edit camera',
            'studio_render.dialog.create_camera_preset': 'Create Camera Preset',
            'studio_render.dialog.edit_camera_preset': 'Edit Camera Preset',
            'studio_render.dialog.rename_camera_preset': 'Rename Camera Preset',
            'studio_render.menu.camera_presets.empty': 'No Camera Presets Yet',
            'studio_render.menu.camera.create_physical': 'Camera from Frame',
            'studio_render.menu.camera.angles': 'Angles',
            'studio_render.menu.camera.project': 'Project presets',
            'studio_render.menu.camera.physical': 'Physical cameras',
            'studio_render.menu.camera.no_physical': 'No physical cameras yet',
            'studio_render.menu.camera_presets.create': 'Save Current Camera...',
            'studio_render.menu.camera_presets.update': 'Update from Current View',
            'studio_render.menu.camera_presets.manage': 'Manage Presets...',
            'studio_render.field.rotation_mode': 'Rotation Mode',
            'studio_render.field.camera_position': 'Camera Position',
            'studio_render.field.camera_target': 'Focal Point',
            'studio_render.field.camera_rotation': 'Rotation',
            'studio_render.field.camera_up': 'Up Axis',
            'studio_render.field.fov': 'Field of View',
            'studio_render.field.ortho_height': 'Orthographic Height',
            'studio_render.field.near_clip': 'Near Clipping',
            'studio_render.field.far_clip': 'Far Clipping',
            'studio_render.field.focus_distance': 'Focus Distance',
            'studio_render.field.film_gauge': 'Film Gauge',
            'studio_render.field.lens_shift': 'Lens Shift',
            'studio_render.field.projection_shift': 'Projection Shift',
            'studio_render.field.camera_zoom': 'Camera Zoom',
            'studio_render.field.exact_projection': 'Exact Projection',
            'studio_render.field.frame_position': 'Frame Position',
            'studio_render.field.frame_size': 'Frame Size',
            'studio_render.option.rotation.target': 'Focal Point',
            'studio_render.option.rotation.euler': 'Rotation',
            'studio_render.frame.resize_hint': 'Resize Frame - Alt: Resize from Center, Ctrl: Square, Shift: Lock Aspect Ratio',
            'studio_render.frame.label': 'Studio Render Frame',

            // Scene text and font library
            'studio_render.text.add': 'Add text',
            'studio_render.text.align': 'Alignment',
            'studio_render.text.antialias': 'Antialiasing',
            'studio_render.text.apply': 'Apply',
            'studio_render.text.auto_filter': 'Auto (by font)',
            'studio_render.text.billboard': 'Billboard',
            'studio_render.text.center': 'Center',
            'studio_render.text.color': 'Color',
            'studio_render.text.content': 'Text',
            'studio_render.text.darklight': 'Bottom shade',
            'studio_render.text.description': 'Add text to the 3D scene or over the finished render.',
            'studio_render.text.edit': 'Edit text',
            'studio_render.text.effect_preview': 'Text effects preview',
            'studio_render.text.effects': 'Effects',
            'studio_render.text.style_tab': 'Style',
            'studio_render.text.typography': 'Typography',
            'studio_render.text.finish_placing': 'Done placing',
            'studio_render.text.place_idle_hint': 'Drag on the frame or use the arrow keys.',
            'studio_render.text.empty': 'Enter some text first.',
            'studio_render.text.filter': 'Texture filtering',
            'studio_render.text.font': 'Font',
            'studio_render.text.font_import_failed': 'Could not import the font. Use a valid TTF, OTF or WOFF file up to 4 MB.',
            'studio_render.text.font_library': 'Font Library',
            'studio_render.text.font_library_desc': 'Import fonts available to all Lightflow projects on this device.',
            'studio_render.text.font_library_empty': 'No custom fonts imported yet.',
            'studio_render.text.font_library_hint': 'Import fonts licensed for your intended use. The library is shared across projects in this Blockbench profile.',
            'studio_render.text.font_library_local': 'Imported fonts',
            'studio_render.text.font_storage_failed': 'Could not access the local font library. Check that Blockbench can store local data.',
            'studio_render.text.glow': 'Glow',
            'studio_render.text.glow_radius': 'Radius (% of font size)',
            'studio_render.text.highlight': 'Top highlight',
            'studio_render.text.import_font': 'Import font…',
            'studio_render.text.left': 'Left',
            'studio_render.text.local_font': 'Local font',
            'studio_render.text.local_hint': 'Local fonts come from this Blockbench profile’s library. Import the same file on another device to restore it there.',
            'studio_render.text.missing_font': 'Unavailable',
            'studio_render.text.nearest': 'Nearest (pixelated)',
            'studio_render.text.outline': 'Outline',
            'studio_render.text.overlay': '2D Overlay',
            'studio_render.text.overlay_hint': 'Position is measured from the top left of the render. Size is relative to the shorter side.',
            'studio_render.text.placement': 'Placement',
            'studio_render.text.plane': 'Plane',
            'studio_render.text.right': 'Right',
            'studio_render.text.rotation': 'Rotation (XYZ°)',
            'studio_render.text.screen_position': 'Position (X/Y %)',
            'studio_render.text.screen_size': 'Size (%)',
            'studio_render.text.thickness': 'Thickness (% of font size)',
            'studio_render.text.title': 'Scene Text',
            'studio_render.text.world_position': 'Position (XYZ)',
            'studio_render.text.world_size': 'Size (scene units)',
            'studio_render.text.placeholder': 'Type your text…',
            'studio_render.text.default_text': 'Your text',
            'studio_render.text.layout': 'Position',
            'studio_render.text.advanced_dialog': 'Open dialog',
            'studio_render.text.edit_target': 'Editing',
            'studio_render.text.import_short': 'Add font',
            'studio_render.text.dialog_short': 'Full editor',
            'studio_render.text.align_anchor_short': 'Align',
            'studio_render.text.place_short': 'Place',
            'studio_render.text.letter_spacing': 'Tracking (%)',
            'studio_render.text.line_spacing': 'Line height (%)',
            'studio_render.text.anchor': 'Anchor',
            'studio_render.text.anchor_tl': 'Top left',
            'studio_render.text.anchor_tc': 'Top center',
            'studio_render.text.anchor_tr': 'Top right',
            'studio_render.text.anchor_cl': 'Middle left',
            'studio_render.text.anchor_cc': 'Center',
            'studio_render.text.anchor_cr': 'Middle right',
            'studio_render.text.anchor_bl': 'Bottom left',
            'studio_render.text.anchor_bc': 'Bottom center',
            'studio_render.text.anchor_br': 'Bottom right',
            'studio_render.text.snap': 'Snap to guides',
            'studio_render.text.margin': 'Margin (%)',
            'studio_render.text.place_overlay': 'Place on frame',
            'studio_render.text.move_to_anchor': 'Align to anchor',
            'studio_render.text.nudge_help': 'Drag to place. Arrows move 1%; Shift 5%, Alt 0.1%. Esc exits.'
        });

        Language.addTranslations('es', {
            'studio_render.plugin.title': 'Render de Estudio',
            'studio_render.plugin.description': 'Exporta renders de alta resolución con supermuestreo, transparencia y un marco ajustable.',
            'studio_render.action.export': 'Render de Estudio',
            'studio_render.action.export.desc': 'Abre el marco y los controles de captura.',
            'studio_render.action.reopen_last': 'Reabrir último render',
            'studio_render.action.quick': 'Render rápido',
            'studio_render.action.draft': 'Renderizar prueba',
            'studio_render.action.draft.desc': 'Revisar la vista con un máximo de 960 px y una muestra AA. Conserva los ajustes de salida final.',
            'studio_render.action.capture_view': 'Renderizar vista actual',
            'studio_render.action.capture_view.desc': 'Renderiza la vista con los ajustes actuales.',
            'studio_render.action.cancel': 'Cancelar render',
            'studio_render.action.quick.desc': 'Renderiza la vista con ajustes rápidos de estudio en 4K.',
            'studio_render.action.frame': 'Marco de render',
            'studio_render.action.frame.desc': 'Muestra u oculta el marco de captura.',
            'studio_render.action.reset_frame': 'Restablecer marco',
            'studio_render.action.reset_frame.desc': 'Ajusta el marco al contenido visible.',
            'studio_render.action.capture': 'Renderizar ahora',
            'studio_render.action.capture.desc': 'Renderiza el marco actual.',
            'studio_render.action.settings': 'Ajustes de render',
            'studio_render.action.settings.desc': 'Configura resolución, calidad y salida.',
            'studio_render.action.camera_presets': 'Presets de cámara',
            'studio_render.action.camera_presets.desc': 'Guarda y gestiona cámaras y encuadres del proyecto.',
            'studio_render.action.view_mode': 'Modo de Render',
            'studio_render.action.global_material': 'Material Global',
            'studio_render.action.tile_grid': 'Cuadrícula de render',
            'studio_render.action.tile_grid.desc': 'Muestra u oculta las divisiones del render.',
            'studio_render.action.close_frame': 'Cerrar marco',
            'studio_render.dialog.title': 'Render de Estudio',
            'studio_render.field.angle': 'Cámara',
            'studio_render.field.camera_preset': 'Cámara guardada',
            'studio_render.field.camera_preset_name': 'Nombre del preset',
            'studio_render.field.resolution_preset': 'Resolución',
            'studio_render.field.resolution': 'Tamaño personalizado',
            'studio_render.field.output_scale': 'Escala de resolución',
            'studio_render.field.samples': 'Muestras AA',
            'studio_render.field.tile_size': 'Tamaño de tile',
            'studio_render.field.capture_area': 'Área de captura',
            'studio_render.field.match_frame_ratio': 'Igualar al marco',
            'studio_render.field.background_mode': 'Fondo',
            'studio_render.field.background_color': 'Color',
            'studio_render.field.shading': 'Usar Sombreado',
            'studio_render.field.show_gizmos': 'Mostrar Gizmos',
            'studio_render.field.show_tile_grid': 'Mostrar Tiles',
            'studio_render.field.show_advanced': 'Avanzado',
            'studio_render.field.bloom_enabled': 'Bloom',
            'studio_render.field.bloom_threshold': 'Umbral de Bloom',
            'studio_render.field.bloom_soft_knee': 'Suavidad del umbral',
            'studio_render.field.bloom_strength': 'Fuerza de Bloom',
            'studio_render.field.bloom_core_strength': 'Fuerza del núcleo',
            'studio_render.field.bloom_core_radius': 'Radio del núcleo',
            'studio_render.field.bloom_halo_strength': 'Fuerza del halo',
            'studio_render.field.bloom_radius': 'Radio del halo',
            'studio_render.composer.group.rim_halo': 'RenderCraft · Rim Halo',
            'studio_render.field.rendercraft_halo_radius': 'Radio de Rim Halo',
            'studio_render.field.rendercraft_halo_softness': 'Suavidad de Rim Halo',
            'studio_render.field.rendercraft_halo_radius.desc': 'Escala el Glow Halo exterior de RenderCraft. 1 = radio del material; 0 = oculto. No afecta al núcleo ni al Bloom.',
            'studio_render.field.rendercraft_halo_softness.desc': 'Suaviza el halo exterior en la vista y el render, sin afectar al Bloom.',
            'studio_render.field.bloom_hdr_strength': 'Bloom de superficies brillantes',
            'studio_render.field.bloom_emissive_strength': 'Bloom de texturas emisivas',
            'studio_render.field.bloom_occlusion': 'Ocluir Bloom',
            'studio_render.field.viewport_bloom_enabled': 'Vista previa de Bloom',
            'studio_render.field.viewport_bloom_fps': 'Límite FPS de Bloom',
            'studio_render.field.viewport_bloom_fps.desc': '0 sigue la frecuencia del viewport; valores mayores limitan la actualización del preview de Bloom.',
            'studio_render.field.viewport_bloom_quality': 'Calidad de vista previa',
            'studio_render.option.viewport_bloom.adaptive': 'Adaptativa',
            'studio_render.option.viewport_bloom.performance': 'Rendimiento',
            'studio_render.option.viewport_bloom.balanced': 'Equilibrada',
            'studio_render.option.viewport_bloom.high': 'Alta',
            'studio_render.action.open_advanced': 'Compositor avanzado...',
            'studio_render.field.color_grading_enabled': 'Gradación de color',
            'studio_render.field.exposure': 'Exposición',
            'studio_render.field.contrast': 'Contraste',
            'studio_render.field.saturation': 'Saturación',
            'studio_render.field.temperature': 'Temperatura',
            'studio_render.field.tint': 'Tinte',
            'studio_render.field.vignette': 'Viñeta',
            'studio_render.action.scene_composer': 'Compositor de escena...',
            'studio_render.action.scene_composer.desc': 'Ajusta los efectos de la vista y del render juntos.',
            'studio_render.panel.composer': 'SALIDA',
            'studio_render.workflow.camera': 'Cámara y encuadre',
            'studio_render.workflow.save': 'Aplicar ajustes',
            'studio_render.workflow.quality': 'Calidad',
            'studio_render.workflow.draft': 'Borrador · 1 muestra',
            'studio_render.workflow.standard': 'Equilibrada · 4 muestras',
            'studio_render.workflow.high': 'Fina · 8 muestras',
            'studio_render.workflow.more': 'Encuadre',
            'studio_render.workflow.aspect': 'Proporción del marco',
            'studio_render.workflow.aspect_custom': 'Personalizada…',
            'studio_render.workflow.aspect_dimensions': 'Ancho / Alto',
            'studio_render.workflow.aspect_invalid': 'Introduce dos valores positivos.',
            'studio_render.workflow.sensor': 'Sensor de cámara…',
            'studio_render.workflow.aspect_more': 'Más proporciones',
            'studio_render.workflow.aspect_group.cinema': 'Cine',
            'studio_render.workflow.aspect_group.panoramic': 'Panorámico y ultraancho',
            'studio_render.workflow.aspect_group.mobile': 'Móvil',
            'studio_render.workflow.aspect_group.social': 'Redes sociales',
            'studio_render.workflow.aspect_group.vertical': 'Vertical y retrato',
            'studio_render.workflow.aspect_group.classic': 'Clásico y foto',
            'studio_render.workflow.aspect_group.square': 'Cuadrado',
            'studio_render.workflow.aspect_group.paper': 'Papel (ISO 216)',
            'studio_render.workflow.lock': 'Bloquear proporciones',
            'studio_render.workflow.guides': 'Regla de tercios',
            'studio_render.workflow.center': 'Centrar encuadre',
            'studio_render.workflow.fit': 'Ajustar a la vista',
            'studio_render.workflow.reference': 'Ajustar a imagen de referencia',
            'studio_render.workflow.reference_empty': 'No hay imágenes de referencia visibles',
            'studio_render.workflow.reference_outside': 'La imagen de referencia debe caber dentro de la vista activa.',
            'studio_render.workflow.preview': 'Vista previa · hasta 960 px',
            'studio_render.workflow.move_hint': 'Arrastra para mover · Flechas: mover · Mayús + flechas: tamaño · Alt: 1 px · Intro / doble clic: ajustes',
            'studio_render.workflow.resize_hint': 'Cambiar tamaño · Mayús: alternar bloqueo · Alt: desde el centro · Ctrl: cuadrado',
            'studio_render.workflow.frame_hint': 'Navega dentro del marco; arrastra la etiqueta de tamaño para moverlo.',
            'studio_render.workflow.size_hint': 'El tamaño exportado sigue las proporciones del marco. Usa Personalizado para introducir dimensiones.',
            'studio_render.workflow.bloom': 'Bloom',
            'studio_render.workflow.grading': 'Color y acabado',
            'studio_render.workflow.preview_group': 'Vista previa',
            'studio_render.workflow.technical': 'Rendimiento del render',
            'studio_render.workflow.more_bloom': 'Detalle del bloom',
            'studio_render.workflow.more_color': 'Balance de blancos',
            'studio_render.workflow.more_output': 'Rendimiento y ayudas',
            'studio_render.workflow.essentials': 'Básicos',
            'studio_render.workflow.advanced': 'Avanzados',
            'studio_render.workflow.output': 'Salida',
            'studio_render.workflow.image': 'Imagen',
            'studio_render.workflow.preview_off': 'Bloom activo para exportar, pero su previsualización está desactivada.',
            'studio_render.workflow.preview_on': 'Bloom previsualizado · La exportación usa calidad final.',
            'studio_render.workflow.bloom_off': 'Bloom desactivado en vista y exportación.',
            'studio_render.workflow.no_contribution': 'Bloom está activo, pero los ajustes actuales no aportan un efecto visible.',
            'studio_render.workflow.cancel': 'Cancelar render',
            'studio_render.workflow.cancelling': 'Cancelando; restaurando la escena…',
            'studio_render.composer.summary': 'Postprocesado en tiempo real',
            'studio_render.composer.summary.desc': 'Coordina la previsualización del viewport y el acabado de Studio Render.',
            'studio_render.composer.status.bloom_on': 'Bloom activo',
            'studio_render.composer.status.bloom_off': 'Bloom apagado',
            'studio_render.composer.status.preview_off': 'Vista de Bloom apagada',
            'studio_render.composer.status.no_contribution': 'Bloom sin contribución visible',
            'studio_render.composer.status.rim_off': 'Rim Halo apagado',
            'studio_render.composer.status.rim_on': 'Rim Halo',
            'studio_render.composer.status.grading_on': 'Color activo',
            'studio_render.composer.status.grading_off': 'Color apagado',
            'studio_render.composer.group.preview': 'Previsualización',
            'studio_render.composer.group.bloom': 'Bloom',
            'studio_render.composer.group.grading': 'Corrección de color',
            'studio_render.composer.section.playback': 'Rendimiento del preview',
            'studio_render.composer.section.threshold': 'Umbral y respuesta',
            'studio_render.composer.section.core': 'Núcleo brillante',
            'studio_render.composer.section.halo': 'Halo suave',
            'studio_render.composer.section.sources': 'Fuentes luminosas',
            'studio_render.composer.section.image': 'Balance de imagen',
            'studio_render.composer.section.white_balance': 'Balance de blancos',
            'studio_render.composer.section.finishing': 'Acabado',
            'studio_render.composer.action.advanced': 'Compositor avanzado',
            'studio_render.undo.edit_composer': 'Editar compositor de escena',
            'studio_render.field.zoom': 'Distancia Focal',
            'studio_render.field.gpu': 'GPU',
            'studio_render.field.gpu_renderer': 'Renderer',
            'studio_render.field.destination': 'Despues de Render',
            'studio_render.field.file_name': 'Nombre de Archivo',
            'studio_render.group.camera': 'Cámara',
            'studio_render.group.camera_presets': 'Presets de Cámara del Proyecto',
            'studio_render.group.output': 'Salida',
            'studio_render.group.frame': 'Marco',
            'studio_render.group.look': 'Aspecto',
            'studio_render.group.effects': 'Efectos Finales',
            'studio_render.group.export': 'Exportacion',
            'studio_render.option.camera.view': 'Vista Actual',
            'studio_render.option.camera_preset.none': 'Ningun Preset Seleccionado',
            'studio_render.option.resolution.hd': 'HD - 1920 x 1080',
            'studio_render.option.resolution.uhd': '4K UHD - 3840 x 2160',
            'studio_render.option.resolution.dci_4k': '4K DCI - 4096 x 2160',
            'studio_render.option.resolution.square_4k': 'Cuadrado 4K - 4096 x 4096',
            'studio_render.option.resolution.eight_k': '8K UHD - 7680 x 4320',
            'studio_render.option.resolution.custom': 'Personalizada',
            'studio_render.option.samples.1': '1 muestra',
            'studio_render.option.samples.2': '2 muestras',
            'studio_render.option.samples.3': '3 muestras',
            'studio_render.option.samples.4': '4 muestras',
            'studio_render.option.samples.6': '6 muestras',
            'studio_render.option.samples.8': '8 muestras',
            'studio_render.option.tile.auto': 'Auto',
            'studio_render.option.tile.1024': '1024 px',
            'studio_render.option.tile.1536': '1536 px',
            'studio_render.option.tile.2048': '2048 px',
            'studio_render.option.tile.3072': '3072 px',
            'studio_render.option.gpu.dedicated': 'GPU dedicada',
            'studio_render.option.gpu.integrated': 'GPU integrada',
            'studio_render.option.gpu.software': 'Renderer por software',
            'studio_render.option.gpu.unknown': 'GPU desconocida',
            'studio_render.option.gpu.unavailable': 'Renderer WebGL no disponible',
            'studio_render.option.area.full': 'Composicion Completa',
            'studio_render.option.area.frame': 'Marco de Render',
            'studio_render.option.background.transparent': 'Transparente',
            'studio_render.option.background.solid': 'Color Solido',
            'studio_render.option.destination.preview': 'Abrir Preview',
            'studio_render.option.destination.save': 'Guardar PNG',
            'studio_render.option.destination.clipboard': 'Copiar PNG',
            'studio_render.option.destination.texture': 'Cargar como Textura',
            'studio_render.button.render': 'Renderizar',
            'studio_render.button.edit_frame': 'Editar Marco',
            'studio_render.button.reset_frame': 'Reiniciar Marco',
            'studio_render.button.open_frame': 'Abrir Marco',
            'studio_render.button.apply_preset': 'Aplicar',
            'studio_render.button.create_preset': 'Crear',
            'studio_render.button.update_preset': 'Actualizar',
            'studio_render.button.rename_preset': 'Renombrar',
            'studio_render.button.delete_preset': 'Eliminar',
            'studio_render.button.save_preset': 'Guardar Preset',
            'studio_render.status.preparing': 'Preparando render de estudio...',
            'studio_render.status.tile': 'Renderizando tile',
            'studio_render.status.downsample': 'Componiendo imagen final...',
            'studio_render.status.encoding': 'Codificando PNG en segundo plano...',
            'studio_render.status.handoff': 'Entregando fotograma renderizado...',
            'studio_render.message.no_preview': 'No hay preview disponible para renderizar.',
            'studio_render.message.no_offscreen': 'El preview offscreen de Blockbench no esta listo. Abre un preview e intenta de nuevo.',
            'studio_render.message.too_large': 'La salida solicitada es demasiado grande para un canvas seguro.',
            'studio_render.message.rendered': 'Render de estudio completado',
            'studio_render.message.render_in_progress': 'Ya hay una sesión de Studio Render en curso.',
            'studio_render.message.copied': 'Render de estudio copiado al portapapeles',
            'studio_render.message.gpu_title': 'GPU de Render de Estudio',
            'studio_render.message.gpu_dedicated': 'Render de Estudio ya esta usando un renderer que parece una GPU dedicada.',
            'studio_render.message.gpu_guidance': 'Blockbench elige la GPU WebGL antes de que corran los plugins. Para forzar una GPU dedicada, asigna Blockbench.exe a Alto rendimiento en Graficos de Windows o en el panel NVIDIA/AMD, y reinicia Blockbench.',
            'studio_render.message.preset_select': 'Selecciona primero un preset de camara del proyecto.',
            'studio_render.message.preset_created': 'Preset de camara creado',
            'studio_render.message.preset_updated': 'Preset de camara actualizado',
            'studio_render.message.preset_applied': 'Preset de camara aplicado',
            'studio_render.message.preset_deleted': 'Preset de camara eliminado',
            'studio_render.message.preset_delete_confirm': 'Eliminar el preset de camara "{name}" de este proyecto?',
            'studio_render.message.preset_temporary': 'Los presets de camara son temporales en este formato. Guarda como .bbmodel para conservarlos.',
            'studio_render.message.preset_invalid_clipping': 'El recorte lejano debe ser mayor que el recorte cercano.',
            'studio_render.dialog.camera_presets': 'Presets de Cámara del Proyecto',
            'studio_render.library.search': 'Buscar cámara',
            'studio_render.library.capture': 'Guardar vista actual',
            'studio_render.library.empty': 'Guarda una vista para recuperar su cámara, encuadre y tamaño de salida.',
            'studio_render.library.no_match': 'No hay cámaras coincidentes.',
            'studio_render.library.hint': 'Doble clic para aplicar · ↑/↓ para recorrer',
            'studio_render.library.actions': 'Acciones de cámara',
            'studio_render.library.duplicate': 'Duplicar cámara',
            'studio_render.library.copy': 'copia',
            'studio_render.library.camera_details': 'Detalles de lente y proyección',
            'studio_render.library.frame_hint': 'El encuadre usa fracciones del viewport: 0–1. Usa el marco de render para componer visualmente.',
            'studio_render.library.name_required': 'Ponle un nombre a esta cámara.',
            'studio_render.library.use_frame': 'Usar encuadre actual',
            'studio_render.library.edit': 'Editar cámara',
            'studio_render.dialog.create_camera_preset': 'Crear Preset de Cámara',
            'studio_render.dialog.edit_camera_preset': 'Editar Preset de Cámara',
            'studio_render.dialog.rename_camera_preset': 'Renombrar Preset de Cámara',
            'studio_render.menu.camera_presets.empty': 'Aun no hay Presets de Cámara',
            'studio_render.menu.camera.create_physical': 'Cámara desde vista',
            'studio_render.menu.camera.angles': 'Ángulos',
            'studio_render.menu.camera.project': 'Presets del proyecto',
            'studio_render.menu.camera.physical': 'Cámaras físicas',
            'studio_render.menu.camera.no_physical': 'Aún no hay cámaras físicas',
            'studio_render.menu.camera_presets.create': 'Guardar Cámara Actual...',
            'studio_render.menu.camera_presets.update': 'Actualizar desde la Vista Actual',
            'studio_render.menu.camera_presets.manage': 'Administrar Presets...',
            'studio_render.field.rotation_mode': 'Modo de Rotacion',
            'studio_render.field.camera_position': 'Posicion de Cámara',
            'studio_render.field.camera_target': 'Punto Focal',
            'studio_render.field.camera_rotation': 'Rotacion',
            'studio_render.field.camera_up': 'Eje Superior',
            'studio_render.field.fov': 'Campo de Vision',
            'studio_render.field.ortho_height': 'Altura Ortografica',
            'studio_render.field.near_clip': 'Recorte Cercano',
            'studio_render.field.far_clip': 'Recorte Lejano',
            'studio_render.field.focus_distance': 'Distancia de Enfoque',
            'studio_render.field.film_gauge': 'Tamano de Pelicula',
            'studio_render.field.lens_shift': 'Desplazamiento de Lente',
            'studio_render.field.projection_shift': 'Desplazamiento de Proyeccion',
            'studio_render.field.camera_zoom': 'Zoom de Cámara',
            'studio_render.field.exact_projection': 'Proyeccion Exacta',
            'studio_render.field.frame_position': 'Posicion del Marco',
            'studio_render.field.frame_size': 'Tamano del Marco',
            'studio_render.option.rotation.target': 'Punto Focal',
            'studio_render.option.rotation.euler': 'Rotacion',
            'studio_render.frame.resize_hint': 'Redimensionar Marco - Alt: Desde el Centro, Ctrl: Cuadrado, Shift: Bloquear Proporcion',
            'studio_render.frame.label': 'Marco de Render',

            // Texto de escena y biblioteca de fuentes
            'studio_render.text.add': 'Añadir texto',
            'studio_render.text.align': 'Alineación',
            'studio_render.text.antialias': 'Antialiasing',
            'studio_render.text.apply': 'Aplicar',
            'studio_render.text.auto_filter': 'Automático (según la fuente)',
            'studio_render.text.billboard': 'Billboard',
            'studio_render.text.center': 'Centro',
            'studio_render.text.color': 'Color',
            'studio_render.text.content': 'Texto',
            'studio_render.text.darklight': 'Sombra inferior',
            'studio_render.text.description': 'Añade texto a la escena 3D o sobre el render final.',
            'studio_render.text.edit': 'Editar texto',
            'studio_render.text.effect_preview': 'Vista previa de efectos de texto',
            'studio_render.text.effects': 'Efectos',
            'studio_render.text.style_tab': 'Estilo',
            'studio_render.text.typography': 'Tipografía',
            'studio_render.text.finish_placing': 'Terminar colocación',
            'studio_render.text.place_idle_hint': 'Arrastra en el marco o usa las flechas.',
            'studio_render.text.empty': 'Escribe un texto primero.',
            'studio_render.text.filter': 'Filtrado de textura',
            'studio_render.text.font': 'Fuente',
            'studio_render.text.font_import_failed': 'No se pudo importar la fuente. Usa un TTF, OTF o WOFF válido de hasta 4 MB.',
            'studio_render.text.font_library': 'Biblioteca de fuentes',
            'studio_render.text.font_library_desc': 'Importa fuentes para todos los proyectos de Lightflow en este dispositivo.',
            'studio_render.text.font_library_empty': 'Aún no hay fuentes personalizadas.',
            'studio_render.text.font_library_hint': 'Importa fuentes cuya licencia permita el uso que les darás. La biblioteca se comparte entre los proyectos de este perfil de Blockbench.',
            'studio_render.text.font_library_local': 'Fuentes importadas',
            'studio_render.text.font_storage_failed': 'No se pudo acceder a la biblioteca de fuentes. Comprueba que Blockbench pueda guardar datos locales.',
            'studio_render.text.glow': 'Resplandor',
            'studio_render.text.glow_radius': 'Radio (% del tamaño de fuente)',
            'studio_render.text.highlight': 'Luz superior',
            'studio_render.text.import_font': 'Importar fuente…',
            'studio_render.text.left': 'Izquierda',
            'studio_render.text.local_font': 'Fuente local',
            'studio_render.text.local_hint': 'Las fuentes locales vienen de la biblioteca de este perfil de Blockbench. Importa el mismo archivo en otro dispositivo para recuperarlas allí.',
            'studio_render.text.missing_font': 'No disponible',
            'studio_render.text.nearest': 'Nearest (pixelado)',
            'studio_render.text.outline': 'Contorno',
            'studio_render.text.overlay': 'Superposición 2D',
            'studio_render.text.overlay_hint': 'La posición se mide desde la esquina superior izquierda del render. El tamaño es relativo al lado más corto.',
            'studio_render.text.placement': 'Colocación',
            'studio_render.text.plane': 'Plano',
            'studio_render.text.right': 'Derecha',
            'studio_render.text.rotation': 'Rotación (XYZ°)',
            'studio_render.text.screen_position': 'Posición (X/Y %)',
            'studio_render.text.screen_size': 'Tamaño (%)',
            'studio_render.text.thickness': 'Grosor (% del tamaño de fuente)',
            'studio_render.text.title': 'Texto de escena',
            'studio_render.text.world_position': 'Posición (XYZ)',
            'studio_render.text.world_size': 'Tamaño (unidades de escena)',
            'studio_render.text.placeholder': 'Escribe tu texto…',
            'studio_render.text.default_text': 'Tu texto',
            'studio_render.text.layout': 'Posición',
            'studio_render.text.advanced_dialog': 'Abrir diálogo',
            'studio_render.text.edit_target': 'Editando',
            'studio_render.text.import_short': 'Añadir fuente',
            'studio_render.text.dialog_short': 'Editor completo',
            'studio_render.text.align_anchor_short': 'Alinear',
            'studio_render.text.place_short': 'Colocar',
            'studio_render.text.letter_spacing': 'Letras (%)',
            'studio_render.text.line_spacing': 'Interlineado (%)',
            'studio_render.text.anchor': 'Ancla',
            'studio_render.text.anchor_tl': 'Arriba izquierda',
            'studio_render.text.anchor_tc': 'Arriba centro',
            'studio_render.text.anchor_tr': 'Arriba derecha',
            'studio_render.text.anchor_cl': 'Centro izquierda',
            'studio_render.text.anchor_cc': 'Centro',
            'studio_render.text.anchor_cr': 'Centro derecha',
            'studio_render.text.anchor_bl': 'Abajo izquierda',
            'studio_render.text.anchor_bc': 'Abajo centro',
            'studio_render.text.anchor_br': 'Abajo derecha',
            'studio_render.text.snap': 'Ajustar a guías',
            'studio_render.text.margin': 'Margen (%)',
            'studio_render.text.place_overlay': 'Colocar en marco',
            'studio_render.text.move_to_anchor': 'Alinear al ancla',
            'studio_render.text.nudge_help': 'Arrastra para colocar. Flechas: 1%; Mayús 5%, Alt 0.1%. Esc para salir.'
        });
    }

    function loadSettings() {
        const stored = readJSON(STORAGE_KEY, {});
        const legacyViewportComposer = toNumber(stored.viewport_composer_revision, 0) < 2;
        const legacyBloomPipeline = toNumber(stored.bloom_pipeline_revision, 0) < 2;
        const settings = Object.assign({}, DEFAULT_SETTINGS, stored);
        if (legacyBloomPipeline) {
            const migrateLegacyDefault = (key, previousValue, nextValue) => {
                if (
                    !Object.prototype.hasOwnProperty.call(stored, key) ||
                    Math.abs(toNumber(stored[key], previousValue) - previousValue) < 0.000001
                ) {
                    settings[key] = nextValue;
                }
            };
            migrateLegacyDefault('bloom_threshold', 0.72, DEFAULT_SETTINGS.bloom_threshold);
            migrateLegacyDefault('bloom_strength', 0.8, DEFAULT_SETTINGS.bloom_strength);
            migrateLegacyDefault('bloom_radius', 18, DEFAULT_SETTINGS.bloom_radius);
            migrateLegacyDefault('bloom_hdr_strength', 1, DEFAULT_SETTINGS.bloom_hdr_strength);
            migrateLegacyDefault('bloom_emissive_strength', 1.35, DEFAULT_SETTINGS.bloom_emissive_strength);
        }
        settings.camera_preset_id = typeof settings.camera_preset_id === 'string' ? settings.camera_preset_id : '';
        if (!Array.isArray(settings.resolution)) {
            settings.resolution = DEFAULT_SETTINGS.resolution.slice();
        }
        settings.resolution = [
            roundDimension(settings.resolution[0]),
            roundDimension(settings.resolution[1])
        ];
        settings.output_scale = clamp(toNumber(settings.output_scale, 1), 0.1, 8);
        settings.samples = String(settings.samples || '4');
        settings.tile_size = String(settings.tile_size || 'auto');
        settings.shading = typeof settings.shading === 'boolean'
            ? settings.shading
            : !!settings.shading;
        settings.show_gizmos = !!settings.show_gizmos;
        settings.show_tile_grid = !!settings.show_tile_grid;
        settings.show_advanced = !!settings.show_advanced;
        settings.bloom_enabled = !!settings.bloom_enabled;
        settings.bloom_threshold = clamp(toNumber(settings.bloom_threshold, DEFAULT_SETTINGS.bloom_threshold), 0, 4);
        settings.bloom_soft_knee = clamp(toNumber(settings.bloom_soft_knee, DEFAULT_SETTINGS.bloom_soft_knee), 0, 1);
        settings.bloom_strength = clamp(toNumber(settings.bloom_strength, DEFAULT_SETTINGS.bloom_strength), 0, 3);
        settings.bloom_core_strength = clamp(toNumber(settings.bloom_core_strength, DEFAULT_SETTINGS.bloom_core_strength), 0, 2);
        settings.bloom_core_radius = clamp(toNumber(settings.bloom_core_radius, DEFAULT_SETTINGS.bloom_core_radius), 0.25, 12);
        settings.bloom_halo_strength = clamp(toNumber(settings.bloom_halo_strength, DEFAULT_SETTINGS.bloom_halo_strength), 0, 2);
        settings.bloom_radius = clamp(toNumber(settings.bloom_radius, DEFAULT_SETTINGS.bloom_radius), 1, 128);
        settings.rendercraft_halo_radius = clamp(toNumber(settings.rendercraft_halo_radius, DEFAULT_SETTINGS.rendercraft_halo_radius), 0, 8);
        settings.rendercraft_halo_softness = clamp(toNumber(settings.rendercraft_halo_softness, 1), 0.25, 4);
        settings.bloom_hdr_strength = clamp(toNumber(settings.bloom_hdr_strength, DEFAULT_SETTINGS.bloom_hdr_strength), 0, 4);
        settings.bloom_emissive_strength = clamp(toNumber(settings.bloom_emissive_strength, DEFAULT_SETTINGS.bloom_emissive_strength), 0, 8);
        settings.bloom_occlusion = settings.bloom_occlusion !== false;
        settings.bloom_pipeline_revision = 3;
        settings.viewport_bloom_enabled = settings.viewport_bloom_enabled !== false;
        settings.viewport_bloom_fps = legacyViewportComposer
            ? 0
            : clamp(toNumber(settings.viewport_bloom_fps, 0), 0, 144);
        settings.viewport_bloom_quality = VIEWPORT_BLOOM_PROFILES[settings.viewport_bloom_quality]
            ? settings.viewport_bloom_quality
            : 'adaptive';
        settings.viewport_composer_revision = 3;
        settings.color_grading_enabled = !!settings.color_grading_enabled;
        settings.exposure = clamp(toNumber(settings.exposure, 1), 0.1, 4);
        settings.contrast = clamp(toNumber(settings.contrast, 1), 0, 3);
        settings.saturation = clamp(toNumber(settings.saturation, 1), 0, 3);
        settings.temperature = clamp(toNumber(settings.temperature, 0), -1, 1);
        settings.tint = clamp(toNumber(settings.tint, 0), -1, 1);
        settings.vignette = clamp(toNumber(settings.vignette, 0), 0, 1);
        delete settings.gpu_status;
        settings.background_color = normalizeColor(settings.background_color);
        return settings;
    }

    function saveSettings(settings) {
        currentSettings = Object.assign({}, settings);
        currentSettings.background_color = normalizeColor(currentSettings.background_color);
        writeJSON(STORAGE_KEY, currentSettings);
    }

    function syncFrameAction() {
        if (frameAction) {
            frameAction.value = !!StudioRenderFrame.node;
            frameAction.updateEnabledState?.();
        }
        Blockbench.dispatchEvent('studio_render_frame_visibility', {visible: !!StudioRenderFrame.node});
    }

    function getFrameSettings() {
        currentSettings = normalizeFrameForm(currentSettings);
        const workflow=frameWorkflows.get(StudioRenderFrame.stateOwner);
        const settings = Object.assign({}, currentSettings, workflow?.getSettings?.() || {}, { capture_area: 'frame' });
        return workflow ? normalizeForm(settings) : normalizeFrameForm(settings);
    }

    function openStudioRenderFrame() {
        currentSettings = loadSettings();
        currentSettings.capture_area = 'frame';
        saveSettings(currentSettings);
        StudioRenderFrame.show(getPreview(), currentSettings);
        syncFrameAction();
    }

    function getQuickRenderSettings() {
        const saved = loadSettings();
        const useVisibleFrame = !!StudioRenderFrame.node;
        return normalizeForm({
            ...saved,
            resolution_preset: 'uhd',
            resolution: RESOLUTION_PRESETS.uhd.slice(),
            output_scale: 1,
            destination: 'preview',
            samples: '4',
            tile_size: 'auto',
            capture_area: useVisibleFrame ? 'frame' : 'full',
            match_frame_ratio: true,
            background_mode: 'transparent',
            shading: true,
            show_gizmos: false,
            show_tile_grid: false
        });
    }

    function quickStudioRender() {
        currentSettings = getQuickRenderSettings();
        renderWithSettings(currentSettings, { save: false });
    }

    function getCurrentViewRenderSettings() {
        // A still capture follows the view the artist composed. Preserve all
        // output/effect choices, including auto-crop when no frame is visible.
        const settings = StudioRenderFrame.node && StudioRenderFrame.stateOwner !== 'lightflow_cinematic'
            ? getFrameSettings() : currentSettings;
        return normalizeFrameForm({...settings, angle_preset: 'view', zoom: null, camera_preset_id: ''});
    }

    function captureCurrentView() {
        if (activeRenderSession || window.LightManagerStudioRenderSession) return;
        return renderWithSettings(getCurrentViewRenderSettings(), {save: false, preserveSettings: true});
    }

    function renderDraft() {
        if (activeRenderSession || window.LightManagerStudioRenderSession) return;
        const settings = getCurrentViewRenderSettings();
        const size = resolveOutputSizeForSettings(settings);
        const scale = Math.min(1, 960 / Math.max(size.width, size.height));
        return renderWithSettings({...settings, resolution_preset: 'custom',
            resolution: [Math.max(1, Math.round(size.width * scale)), Math.max(1, Math.round(size.height * scale))],
            output_scale: 1, samples: '1', destination: 'preview'}, {save: false, preserveSettings: true});
    }

    function closeActiveDialog() {
        if (activeDialog) {
            activeDialog.hide();
            activeDialog = null;
        }
    }

    function getPreview() {
        return (typeof Preview !== 'undefined' && Preview.selected) || window.main_preview || null;
    }

    // Mirrors Preview.screenshot({crop: true}): render without gizmos, then
    // use the non-transparent pixel bounds that CanvasFrame.autoCrop() finds.
    function getVisibleCanvasBounds(preview) {
        if (!preview || !preview.canvas) return null;

        const findBounds = () => {
            try {
                preview.render?.();
                const canvas = preview.canvas;
                const ctx = canvas.getContext?.('2d', { willReadFrequently: true });
                if (!ctx || !canvas.width || !canvas.height) return null;

                const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                let left = canvas.width;
                let top = canvas.height;
                let right = -1;
                let bottom = -1;

                for (let index = 3; index < pixels.length; index += 4) {
                    if (pixels[index] === 0) continue;
                    const pixel = (index - 3) / 4;
                    const x = pixel % canvas.width;
                    const y = Math.floor(pixel / canvas.width);
                    if (x < left) left = x;
                    if (x > right) right = x;
                    if (y < top) top = y;
                    if (y > bottom) bottom = y;
                }

                if (right < left || bottom < top) return null;
                return {
                    x: left / canvas.width,
                    y: top / canvas.height,
                    width: (right - left + 1) / canvas.width,
                    height: (bottom - top + 1) / canvas.height
                };
            } catch (error) {
                return null;
            }
        };

        if (typeof window.Canvas?.withoutGizmos === 'function') {
            let bounds = null;
            window.Canvas.withoutGizmos(() => {
                bounds = findBounds();
            });
            return bounds;
        }
        return findBounds();
    }

    function getOffscreenPreview() {
        if (window.Screencam && Screencam.NoAAPreview) return Screencam.NoAAPreview;
        if (window.MediaPreview) return MediaPreview;
        return null;
    }

    function getStudioRendererFamilyKey() {
        const architectKey = window.ShaderArchitectGetStudioRendererFamilyKey?.();
        if (architectKey) return String(architectKey);
        const mode = window.ShaderEngine?.globalRenderMode || 'classic';
        const overrides = window.ShaderEngine?.projectHasMaterialOverrides?.() ? 'overrides' : 'global';
        return `studio_renderer_family_fallback:${mode}:${overrides}`;
    }

    function isStudioPreviewContextLost(preview) {
        try {
            const renderer = preview?.renderer;
            // Three r129 replaces its properties registry on restoration even
            // though getContext() still returns the same WebGL context object.
            // An owned preview from that old generation must be retired.
            return !!renderer?.getContext?.()?.isContextLost?.() ||
                (!!preview?.sa_studio_renderer_properties &&
                    preview.sa_studio_renderer_properties !== renderer?.properties);
        }
        catch (error) { return true; }
    }

    function copyStudioRendererTemplate(preview, template) {
        const renderer = preview?.renderer;
        const templateRenderer = template?.renderer;
        if (!renderer || !templateRenderer) return preview;

        const templateSize = templateRenderer.getSize?.(new THREE.Vector2()) || null;
        const width = roundDimension(template?.width || templateSize?.x || 512);
        const height = roundDimension(template?.height || templateSize?.y || 512);
        preview.width = width;
        preview.height = height;
        const pixelRatio = templateRenderer.getPixelRatio?.() || 1;
        if (renderer.getPixelRatio?.() !== pixelRatio) renderer.setPixelRatio?.(pixelRatio);
        const size = renderer.getSize?.(new THREE.Vector2());
        if (!size || size.x !== width || size.y !== height) renderer.setSize(width, height, false);

        renderer.shadowMap.enabled = !!templateRenderer.shadowMap?.enabled;
        renderer.shadowMap.type = templateRenderer.shadowMap?.type;
        renderer.shadowMap.autoUpdate = !!templateRenderer.shadowMap?.autoUpdate;
        renderer.outputEncoding = templateRenderer.outputEncoding;
        renderer.toneMapping = templateRenderer.toneMapping;
        renderer.toneMappingExposure = templateRenderer.toneMappingExposure;
        renderer.physicallyCorrectLights = templateRenderer.physicallyCorrectLights;
        renderer.localClippingEnabled = templateRenderer.localClippingEnabled;
        renderer.sortObjects = templateRenderer.sortObjects;
        return preview;
    }

    function createOwnedStudioRenderPreview(familyKey, template) {
        if (typeof window.Preview !== 'function' || !template?.renderer) return null;
        const generation = studioRenderPreviewOwner.generation + 1;
        const preview = new window.Preview({
            id: `studio_render_owned_${generation}`,
            offscreen: true,
            antialias: false
        });
        copyStudioRendererTemplate(preview, template);
        preview.sa_studio_owned_preview = true;
        preview.sa_studio_renderer_family = familyKey;
        preview.sa_studio_renderer_generation = generation;
        preview.sa_studio_renderer_properties = preview.renderer?.properties;
        return preview;
    }

    function retireOwnedStudioRenderPreview(preview, reason = 'retired', options = {}) {
        cinematicTemporalSessions.forEach(session => session.releaseRenderer(preview?.renderer));
        cinematicRenderSessions.forEach(session => session.releaseRenderer(preview?.renderer, {
            ...options, contextLost: options.contextLost === true || isStudioPreviewContextLost(preview)
        }));
        if (!preview?.sa_studio_owned_preview) return false;
        preview.sa_studio_intentional_context_retire = true;
        const renderer = preview.renderer;
        const contextLost = options.contextLost === true || isStudioPreviewContextLost(preview);
        try {
            window.LightflowRenderer?.releaseExternal?.(preview, {
                contextLost,
                hibernate: false,
                trimPool: true
            });
        } catch (error) {
            warnStudioRenderOnce(
                'owned-preview-release',
                '[Studio Render] Failed to release the owned offscreen pipeline.',
                error
            );
        }

        // Studio owns a Bloom pipeline outside LightflowFramePipeline's resource
        // pool. Retiring the offscreen renderer without deleting that pipeline
        // leaves BLOOM_PIPELINE_INSTANCES holding the renderer and every Bloom
        // target alive for the rest of the Blockbench session.
        disposeLightflowBloomPipelineForRenderer(renderer, { contextLost });

        let loseContext = null;
        if (!contextLost) {
            try { loseContext = renderer?.getContext?.().getExtension?.('WEBGL_lose_context'); }
            catch (error) {}
        }
        try { renderer?.renderLists?.dispose?.(); } catch (error) {}
        try { renderer?.dispose?.(); } catch (error) {}
        try { preview.node?.remove?.(); } catch (error) {}
        if (Array.isArray(window.Preview?.all)) {
            const index = Preview.all.indexOf(preview);
            if (index >= 0) Preview.all.splice(index, 1);
        }
        try { loseContext?.loseContext?.(); } catch (error) {}

        studioRenderPreviewOwner.retired += 1;
        studioRenderPreviewOwner.lastRetireReason = reason;
        return true;
    }

    function releaseOwnedStudioRenderPreview(reason = 'release', options = {}) {
        const preview = studioRenderPreviewOwner.preview;
        if (!preview) return false;
        if (activeRenderSession?.renderPreview === preview && options.force !== true) {
            activeRenderSession.retireOwnedPreviewOnFinish = true;
            activeRenderSession.retireOwnedPreviewReason = reason;
            if (reason === 'project_change' || reason === 'project_hydrate') {
                activeRenderSession.cancelled = true;
                activeRenderSession.cancelReason = 'project_changed';
            }
            return false;
        }
        studioRenderPreviewOwner.preview = null;
        studioRenderPreviewOwner.familyKey = '';
        studioRenderPreviewOwner.project = null;
        return retireOwnedStudioRenderPreview(preview, reason, options);
    }

    function acquireOwnedStudioRenderPreview(familyKey = getStudioRendererFamilyKey()) {
        const existing = studioRenderPreviewOwner.preview;
        const existingLost = isStudioPreviewContextLost(existing);
        // Three r129 already shares a renderer across mode changes in the
        // viewport. Rebuilding a second ANGLE context for each Studio material
        // family throws away resident programs and forces cold compilation on
        // the next photo. Reuse *only* in this project, after the previous
        // Studio session ended, and while residency stays within a firm cap.
        // Real project switches, context loss and large shader catalogs still
        // retire the complete GL context to bound memory and stale resources.
        const project = getActiveProject();
        const sameProject = !!project && !!existing && studioRenderPreviewOwner.project === project;
        const programCount = existing?.renderer?.info?.programs?.length;
        const programBudgetSafe = Number.isFinite(programCount) && programCount <= 160;
        const reuseFamily = existing && !existingLost && sameProject &&
            !activeRenderSession && programBudgetSafe &&
            !existing.sa_studio_intentional_context_retire;
        if (reuseFamily) {
            copyStudioRendererTemplate(existing, getOffscreenPreview());
            if (studioRenderPreviewOwner.familyKey !== familyKey) {
                // Program residency belongs to the renderer, not the current
                // family name. The next Studio preparation still validates and
                // links every exact material variant before drawing a tile.
                studioRenderPreviewOwner.familyKey = familyKey;
                existing.sa_studio_renderer_family = familyKey;
                studioRenderPreviewOwner.familyReuses += 1;
            }
            return existing;
        }

        const template = getOffscreenPreview();
        const next = createOwnedStudioRenderPreview(familyKey, template);
        if (!next) return null;

        const previous = studioRenderPreviewOwner.preview;
        studioRenderPreviewOwner.preview = next;
        studioRenderPreviewOwner.familyKey = familyKey;
        studioRenderPreviewOwner.project = project;
        studioRenderPreviewOwner.generation = next.sa_studio_renderer_generation;
        studioRenderPreviewOwner.created += 1;
        if (previous) {
            retireOwnedStudioRenderPreview(
                previous,
                existingLost ? 'context_lost' : 'material_family_changed',
                { contextLost: existingLost }
            );
        }
        return next;
    }

    function addStudioRenderHiddenObject(objects, object) {
        if (!object || typeof object.visible !== 'boolean') return;
        objects.add(object);
    }

    function collectStudioRenderHiddenObjects() {
        const objects = new Set();
        const add = object => addStudioRenderHiddenObject(objects, object);
        const canvasApi = window.Canvas;

        if (canvasApi) {
            if (Array.isArray(canvasApi.gizmos)) {
                canvasApi.gizmos.forEach(add);
            }
            [
                'brush_outline',
                'hover_helper_line',
                'hover_helper_vertex',
                'ground_plane',
                'outlines',
                'pivot_marker'
            ].forEach(key => add(canvasApi[key]));
            add(canvasApi.side_grids?.x);
            add(canvasApi.side_grids?.z);
        }

        [
            window.three_grid,
            window.Transformer,
            window.SplineGizmos,
            window.LightManagerAreaGizmos?.group
        ].forEach(add);

        if (window.Outliner && Array.isArray(Outliner.elements)) {
            Outliner.elements.forEach(element => {
                const mesh = element && element.mesh;
                if (!mesh) return;

                if (element.selected && mesh.outline) add(mesh.outline);
                if (mesh.grid_box) add(mesh.grid_box);
                if (mesh.gizmo) add(mesh.gizmo);
                if (mesh.sprite && (element.type === 'light' || element.type === 'locator')) add(mesh.sprite);

                const isLocator = element.type === 'locator' || (window.Locator && element instanceof window.Locator);
                const hideInScreenshot = typeof element.getTypeBehavior === 'function' && element.getTypeBehavior('hide_in_screenshot');
                const isLight = element.type === 'light' || (window.LightElement && element instanceof window.LightElement);

                if (isLocator && mesh.children && mesh.children[0]) add(mesh.children[0]);
                if (isLocator || isLight || hideInScreenshot) add(mesh);
            });
        }

        const scene = canvasApi?.scene || window.scene;
        if (scene && typeof scene.traverse === 'function') {
            scene.traverse(object => {
                if (!object || object.isElement) return;
                const name = String(object.name || '').toLowerCase();
                const type = String(object.type || '').toLowerCase();
                if (
                    name === 'grid_group' ||
                    name === 'side_grid_x' ||
                    name === 'side_grid_z' ||
                    name === 'light_manager_area_gizmos' ||
                    name.includes('gizmo') ||
                    type.includes('transformcontrols')
                ) {
                    add(object);
                }
            });
        }

        return objects;
    }

    async function withoutStudioRenderGizmos(callback) {
        const hiddenObjects = collectStudioRenderHiddenObjects();
        const previousVisibility = new Map();
        const canvasApi = window.Canvas;
        const groundAnimationBefore = canvasApi ? canvasApi.ground_animation : undefined;

        hiddenObjects.forEach(object => {
            previousVisibility.set(object, object.visible);
            object.visible = false;
        });

        if (window.Modes?.display && canvasApi?.ground_animation) {
            canvasApi.ground_animation = false;
        }

        try {
            return await callback();
        } finally {
            previousVisibility.forEach((visible, object) => {
                if (object) object.visible = visible;
            });

            if (window.Modes?.display && groundAnimationBefore && canvasApi) {
                canvasApi.ground_animation = groundAnimationBefore;
            }

        }
    }

    async function withoutStudioRenderHighlights(callback) {
        const snapshots = [];

        [window.Cube, window.Mesh, window.TextureMesh, window.Billboard].forEach(ElementType => {
            if (ElementType && Array.isArray(ElementType.all)) ElementType.all.forEach(cube => {
                const mesh = cube && cube.mesh;
                const attribute = mesh?.geometry?.attributes?.highlight;
                if (!attribute || !attribute.array) return;

                let hasHighlight = false;
                for (let index = 0; index < attribute.array.length; index++) {
                    if (attribute.array[index] !== 0) {
                        hasHighlight = true;
                        break;
                    }
                }
                if (!hasHighlight) return;

                snapshots.push({ element: cube, attribute, selected: !!cube.selected, values: attribute.array.slice(), clearedVersion: (attribute.version || 0) + 1 });
                attribute.array.fill(0);
                attribute.needsUpdate = true;
            });
        });

        try {
            return await callback();
        } finally {
            snapshots.forEach(snapshot => {
                const current = snapshot.element?.mesh?.geometry?.attributes?.highlight;
                if (current !== snapshot.attribute || !!snapshot.element.selected !== snapshot.selected || snapshot.attribute.version !== snapshot.clearedVersion) {
                    snapshot.element.preview_controller?.updateHighlight?.(snapshot.element);
                    return;
                }
                snapshot.attribute.array.set(snapshot.values);
                snapshot.attribute.needsUpdate = true;
            });
        }
    }

    async function withoutStudioRenderArtKeyMarkers(callback) {
        const markers = (window.ArtKeyElement?.all || [])
            .map(element => element?.mesh?.sourceGizmo)
            .filter(Boolean);
        const previousVisibility = markers.map(marker => [marker, marker.visible]);
        markers.forEach(marker => { marker.visible = false; });
        try {
            return await callback();
        } finally {
            previousVisibility.forEach(([marker, visible]) => { marker.visible = visible; });
        }
    }

    function captureStudioRenderBillboards() {
        const snapshots = [];
        const billboards = Array.isArray(window.Billboard?.all) ? Billboard.all : [];
        billboards.forEach(element => {
            const mesh = element?.mesh;
            if (!mesh?.quaternion) return;
            snapshots.push({ mesh, quaternion: mesh.quaternion.clone() });
        });
        return snapshots;
    }

    function restoreStudioRenderBillboards(snapshots) {
        Array.from(snapshots || []).forEach(snapshot => {
            if (!snapshot?.mesh?.quaternion || !snapshot.quaternion) return;
            snapshot.mesh.quaternion.copy(snapshot.quaternion);
            snapshot.mesh.updateMatrixWorld?.(true);
        });
    }

    function updateStudioRenderBillboards(camera) {
        if (!camera) return;
        const billboards = Array.isArray(window.Billboard?.all) ? Billboard.all : [];
        const cameraPosition = new THREE.Vector3();
        const cameraQuaternion = new THREE.Quaternion();
        if (typeof camera.getWorldPosition === 'function') camera.getWorldPosition(cameraPosition);
        else cameraPosition.copy(camera.position);
        if (typeof camera.getWorldQuaternion === 'function') camera.getWorldQuaternion(cameraQuaternion);
        else cameraQuaternion.copy(camera.quaternion);

        billboards.forEach(element => {
            if (element?.visibility === false) return;
            const mesh = element?.mesh;
            if (!mesh) return;
            const mode = element.facing_mode || 'lookat';
            if (mode === 'lookat' || mode === 'lookat_y') {
                const target = cameraPosition.clone();
                if (mode === 'lookat_y') {
                    mesh.updateWorldMatrix?.(true, false);
                    target.y = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld).y;
                }
                mesh.lookAt(target);
            } else {
                const facingQuaternion = cameraQuaternion.clone();
                if (mode === 'rotate_y') {
                    const facingEuler = new THREE.Euler().setFromQuaternion(facingQuaternion, 'YXZ');
                    facingEuler.x = 0;
                    facingEuler.z = 0;
                    facingQuaternion.setFromEuler(facingEuler);
                }
                if (mesh.parent?.getWorldQuaternion) {
                    facingQuaternion.premultiply(
                        mesh.parent.getWorldQuaternion(new THREE.Quaternion()).invert()
                    );
                }
                mesh.quaternion.copy(facingQuaternion);
            }
            mesh.updateMatrixWorld?.(true);
        });
    }

    function getAnglePresetOptions() {
        const options = {
            view: 'studio_render.option.camera.view'
        };
        if (typeof DefaultCameraPresets !== 'undefined') {
            DefaultCameraPresets.forEach(preset => {
                if (!preset || (preset.condition && !Condition(preset.condition))) return;
                options[preset.id] = preset.name ? translate(preset.name, preset.name) : preset.id;
            });
        }
        const custom = readJSON('camera_presets', []);
        if (Array.isArray(custom)) {
            custom.forEach((preset, index) => {
                if (!preset || (preset.condition && !Condition(preset.condition))) return;
                options['custom_' + index] = preset.name || ('Custom ' + (index + 1));
            });
        }
        return options;
    }

    function getAnglePreset(id) {
        if (!id || id === 'view') return null;
        if (typeof DefaultCameraPresets !== 'undefined') {
            const preset = DefaultCameraPresets.find(entry => entry && entry.id === id);
            if (preset) return preset;
        }
        if (String(id).startsWith('custom_')) {
            const index = parseInt(String(id).replace('custom_', ''), 10);
            const custom = readJSON('camera_presets', []);
            return Array.isArray(custom) ? custom[index] : null;
        }
        return null;
    }

    function snapshotCameraSource(preview, fallbackWidth, fallbackHeight) {
        if (!preview) return null;
        return {
            width: preview.width || preview.node?.clientWidth || fallbackWidth || 1,
            height: preview.height || preview.node?.clientHeight || fallbackHeight || 1,
            isOrtho: preview.isOrtho,
            get camera() { return this.isOrtho ? this.camOrtho : this.camPers; },
            controls: {
                unlinked: preview.controls?.unlinked,
                target: preview.controls?.target?.clone ? preview.controls.target.clone() : new THREE.Vector3()
            },
            camPers: preview.camPers?.clone ? preview.camPers.clone() : preview.camPers,
            camOrtho: preview.camOrtho?.clone ? preview.camOrtho.clone() : preview.camOrtho
        };
    }

    function createCameraPresetId() {
        if (typeof guid === 'function') return guid();
        return 'studio_camera_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
    }

    function finiteArray(value, length, fallback) {
        if (!Array.isArray(value) || value.length < length) return fallback.slice();
        const result = value.slice(0, length).map(Number);
        return result.every(Number.isFinite) ? result : fallback.slice();
    }

    function normalizeFrameState(frame) {
        const source = frame && typeof frame === 'object' ? frame : {};
        const width = clamp(toNumber(source.width, 0.82), 0.001, 1);
        const height = clamp(toNumber(source.height, 0.82), 0.001, 1);
        const normalized = {
            x: clamp(toNumber(source.x, (1 - width) / 2), 0, 1 - width),
            y: clamp(toNumber(source.y, (1 - height) / 2), 0, 1 - height),
            width,
            height
        };
        const referenceAspect = Number(source.reference_aspect);
        if (Number.isFinite(referenceAspect) && referenceAspect > 0) {
            normalized.reference_aspect = referenceAspect;
        }
        return normalized;
    }

    function normalizeCameraPreset(entry) {
        if (!entry || typeof entry !== 'object' || !entry.camera) return null;
        const camera = entry.camera;
        const projection = camera.projection === 'orthographic' ? 'orthographic' : 'perspective';
        const output = entry.output && typeof entry.output === 'object' ? entry.output : {};
        const resolution = finiteArray(output.resolution, 2, DEFAULT_SETTINGS.resolution)
            .map(roundDimension);
        const normalized = {
            id: String(entry.id || createCameraPresetId()),
            name: String(entry.name || 'Camera Preset').trim().slice(0, 80) || 'Camera Preset',
            schema: CAMERA_PRESET_SCHEMA_VERSION,
            created_at: toNumber(entry.created_at, Date.now()),
            updated_at: toNumber(entry.updated_at, Date.now()),
            camera: {
                projection,
                position: finiteArray(camera.position, 3, [0, 0, 0]),
                quaternion: finiteArray(camera.quaternion, 4, [0, 0, 0, 1]),
                up: finiteArray(camera.up, 3, [0, 1, 0]),
                target: finiteArray(camera.target, 3, [0, 0, 0]),
                controls_unlinked: !!camera.controls_unlinked,
                exact_projection: !!camera.exact_projection,
                near: Math.max(0.0001, toNumber(camera.near, 0.1)),
                far: Math.max(0.001, toNumber(camera.far, 1000)),
                reference_aspect: Math.max(0.0001, toNumber(camera.reference_aspect, 16 / 9)),
                fov: clamp(toNumber(camera.fov, 45), 0.01, 179),
                zoom: Math.max(0.0001, toNumber(camera.zoom, 1)),
                film_gauge: Math.max(0.0001, toNumber(camera.film_gauge, 35)),
                lens_shift_x: toNumber(camera.lens_shift_x, 0),
                projection_shift_x: camera.projection_shift_x != null && Number.isFinite(Number(camera.projection_shift_x)) ? Number(camera.projection_shift_x) : null,
                projection_shift_y: camera.projection_shift_y != null && Number.isFinite(Number(camera.projection_shift_y)) ? Number(camera.projection_shift_y) : null,
                focus: Math.max(0.0001, toNumber(camera.focus, 10)),
                ortho_world_height: Math.max(0.0001, toNumber(camera.ortho_world_height, 1)),
                layers_mask: Math.floor(toNumber(camera.layers_mask, 1)) >>> 0
            },
            frame: normalizeFrameState(entry.frame),
            output: {
                resolution_preset: RESOLUTION_PRESETS[output.resolution_preset] ? output.resolution_preset : 'custom',
                resolution,
                output_scale: clamp(toNumber(output.output_scale, 1), 0.1, 8),
                capture_area: output.capture_area === 'full' ? 'full' : 'frame',
                match_frame_ratio: output.match_frame_ratio !== false
            }
        };
        normalized.camera.far = Math.max(normalized.camera.near + 0.001, normalized.camera.far);
        return normalized;
    }

    /*
 Copyright 2021 The Pixelify Sans Project Authors (https://github.com/eifetx/Pixelify-Sans)
 Copyright 2012 The Press Start 2P Project Authors (cody@zone38.net), with Reserved Font Name "Press Start 2P".

 This Font Software is licensed under the SIL Open Font License, Version 1.1.
 This license is copied below, and is also available with a FAQ at:
 https://scripts.sil.org/OFL


 -----------------------------------------------------------
 SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
 -----------------------------------------------------------

 PREAMBLE
 The goals of the Open Font License (OFL) are to stimulate worldwide
 development of collaborative font projects, to support the font creation
 efforts of academic and linguistic communities, and to provide a free and
 open framework in which fonts may be shared and improved in partnership
 with others.

 The OFL allows the licensed fonts to be used, studied, modified and
 redistributed freely as long as they are not sold by themselves. The
 fonts, including any derivative works, can be bundled, embedded,
 redistributed and/or sold with any software provided that any reserved
 names are not used by derivative works. The fonts and derivatives,
 however, cannot be released under any other type of license. The
 requirement for fonts to remain under this license does not apply
 to any document created using the fonts or their derivatives.

 DEFINITIONS
 "Font Software" refers to the set of files released by the Copyright
 Holder(s) under this license and clearly marked as such. This may
 include source files, build scripts and documentation.

 "Reserved Font Name" refers to any names specified as such after the
 copyright statement(s).

 "Original Version" refers to the collection of Font Software components as
 distributed by the Copyright Holder(s).

 "Modified Version" refers to any derivative made by adding to, deleting,
 or substituting -- in part or in whole -- any of the components of the
 Original Version, by changing formats or by porting the Font Software to a
 new environment.

 "Author" refers to any designer, engineer, programmer, technical
 writer or other person who contributed to the Font Software.

 PERMISSION & CONDITIONS
 Permission is hereby granted, free of charge, to any person obtaining
 a copy of the Font Software, to use, study, copy, merge, embed, modify,
 redistribute, and sell modified and unmodified copies of the Font
 Software, subject to the following conditions:

 1) Neither the Font Software nor any of its individual components,
 in Original or Modified Versions, may be sold by itself.

 2) Original or Modified Versions of the Font Software may be bundled,
 redistributed and/or sold with any software, provided that each copy
 contains the above copyright notice and this license. These can be
 included either as stand-alone text files, human-readable headers or
 in the appropriate machine-readable metadata fields within text or
 binary files as long as those fields can be easily viewed by the user.

 3) No Modified Version of the Font Software may use the Reserved Font
 Name(s) unless explicit written permission is granted by the corresponding
 Copyright Holder. This restriction only applies to the primary font name as
 presented to the users.

 4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
 Software shall not be used to promote, endorse or advertise any
 Modified Version, except to acknowledge the contribution(s) of the
 Copyright Holder(s) and the Author(s) or with their explicit written
 permission.

 5) The Font Software, modified or unmodified, in part or in whole,
 must be distributed entirely under this license, and must not be
 distributed under any other license. The requirement for fonts to
 remain under this license does not apply to any document created
 using the Font Software.

 TERMINATION
 This license becomes null and void if any of the above conditions are
 not met.

 DISCLAIMER
 THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
 MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
 OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
 COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
 INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
 DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
 FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
 OTHER DEALINGS IN THE FONT SOFTWARE.
    */
    // Gzipped original TTFs from Google Fonts, embedded for standalone offline use.
    const SCENE_TEXT_FONT_DATA = {
        pixelify: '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',
        arcade: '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'
    };

    function createSceneText() {
        const elementType = 'lightflow_scene_text';
        const fonts = new Map();
        const localFonts = new Map();
        const loads = new Map();
        const rasters = new Map();
        const overlays = new Map();
        const linkedTexts = new Set();
        const listeners = [];
        let ElementType, controller, createAction, editAction, libraryAction, legacyProperty, standaloneEntry;
        let previewProject, observer, dialog, textPanel, textPanelListener, textPanelOwner;
        let textPanelRefreshQueued = false, syncingTextPanel = false, textPanelWorkspace = null;
        let textPanelTab = 'text', textPanelTarget = '', textPanelSelectionKey = '';
        let textPanelValues = {};
        let database;
        let previewFrame = 0;
        let refreshQueued = false;
        let generation = 0;
        let enabled = false;

        const label = name => translate('studio_render.text.' + name);
        const modeIcons = {plane: 'crop_landscape', billboard: 'flip_to_front', overlay: 'subtitles'};
        const builtinFonts = {
            pixelify: {name: 'Pixelify Sans', pixel: true},
            arcade: {name: 'Press Start 2P', pixel: true},
            sans: {name: 'Sans Serif', family: 'sans-serif'}
        };
        const textAnchorIds = ['tl', 'tc', 'tr', 'cl', 'cc', 'cr', 'bl', 'bc', 'br'];
        const effectDefaults = {
            glow: {size: 14, color: '#ffc04a', max: 50},
            outline: {size: 5, color: '#201818', max: 20},
            highlight: {size: 7, color: '#fff8cf', max: 25},
            darklight: {size: 7, color: '#853011', max: 30}
        };

        function vector(value, defaults, min, max) {
            return defaults.map((fallback, i) => clamp(toNumber(value?.[i], fallback), min, max));
        }

        function normalizeColor(value, fallback) {
            if (typeof value?.toHexString === 'function') value = value.toHexString();
            return /^#[a-f\d]{6}$/i.test(value) ? value : fallback;
        }

        function normalize(entry) {
            if (typeof entry?.id !== 'string' || !/^[a-z0-9_-]{1,80}$/i.test(entry.id)) return null;
            const effects = Object.fromEntries(Object.entries(effectDefaults).map(([id, defaults]) => {
                const effect = entry.effects?.[id];
                return [id, {
                    enabled: effect?.enabled === true,
                    size: clamp(toNumber(effect?.size, defaults.size), 1, defaults.max),
                    color: normalizeColor(effect?.color, defaults.color)
                }];
            }));
            return {
                id: entry.id,
                text: Array.from(String(entry.text ?? '').slice(0, 1024).replace(/\r\n?/g, '\n'))
                    .slice(0, 512).join('').split('\n').slice(0, 12).join('\n'),
                mode: Object.hasOwn(modeIcons, entry.mode) ? entry.mode : 'plane',
                font: typeof entry.font === 'string' && /^(?:pixelify|arcade|sans|local-[a-f\d]{40})$/.test(entry.font)
                    ? entry.font : 'pixelify',
                fontName: typeof entry.fontName === 'string' ? entry.fontName.slice(0, 100) : '',
                textureFilter: ['nearest', 'antialias'].includes(entry.textureFilter) ? entry.textureFilter : 'auto',
                color: normalizeColor(entry.color, '#ffffff'),
                align: ['left', 'center', 'right'].includes(entry.align) ? entry.align : 'center',
                effects,
                worldPosition: vector(entry.worldPosition, [0, 12, 0], -16384, 16384),
                rotation: vector(entry.rotation, [0, 0, 0], -360, 360),
                worldSize: clamp(toNumber(entry.worldSize, 4), .05, 256),
                screenPosition: vector(entry.screenPosition, [50, 85], 0, 100),
                screenSize: clamp(toNumber(entry.screenSize, 8), .5, 60),
                screenAnchor: textAnchorIds.includes(entry.screenAnchor) ? entry.screenAnchor : 'cc',
                screenSnap: entry.screenSnap !== false,
                screenMargin: clamp(toNumber(entry.screenMargin, 5), 0, 20),
                letterSpacing: clamp(toNumber(entry.letterSpacing, 0), -15, 50),
                lineSpacing: clamp(toNumber(entry.lineSpacing, 100), 50, 240)
            };
        }

        function readLegacy(project) {
            try {
                const data = JSON.parse(project?.[elementType] || 'null');
                if (data?.version !== 1 || !Array.isArray(data.layers)) return null;
                const ids = new Set();
                return data.layers.slice(0, 32).map(normalize).filter(entry => {
                    if (!entry || ids.has(entry.id)) return false;
                    ids.add(entry.id);
                    return true;
                });
            } catch {
                return null;
            }
        }

        function textElements(project = getActiveProject()) {
            return (project?.elements || []).filter(element => element.type === elementType);
        }

        function canEdit() {
            return enabled && !!getActiveProject() && !activeRenderSession && !studioRecoveryPreflight;
        }

        function canCreate() {
            return canEdit() && (Modes.edit || Modes.render);
        }

        function addElement(entry, parent = 'root') {
            const element = new ElementType({}, entry.id);
            element.applyText(entry);
            element.name = entry.text.trim().split('\n')[0].slice(0, 64) || label('title');
            element.sanitizeName();
            if (!element.name) element.name = label('title');
            element.addTo(parent).init();
            element.createUniqueName();
            return element;
        }

        function migrateLayers(project) {
            const legacy = readLegacy(project);
            if (!legacy) return;
            const existing = new Set(project.elements.map(element => element.uuid));
            for (const entry of legacy) {
                if (existing.has(entry.id)) continue;
                if (entry.mode === 'plane' && Format.euler_order && Format.euler_order !== 'XYZ') {
                    const [x, y, z] = entry.rotation.map(angle => angle * Math.PI / 180);
                    const euler = new THREE.Euler(x, y, z, 'XYZ').reorder(Format.euler_order);
                    entry.rotation = [euler.x, euler.y, euler.z].map(angle => angle * 180 / Math.PI);
                }
                addElement(entry);
            }
            project[elementType] = '';
        }

        function openFontDatabase() {
            if (database) return database;
            database = new Promise((resolve, reject) => {
                const request = indexedDB.open('lightflow_scene_text_fonts', 1);
                request.onupgradeneeded = () => {
                    request.result.createObjectStore('fonts', {keyPath: 'id'}).createIndex('name', 'name');
                };
                request.onsuccess = () => {
                    const db = request.result;
                    db.onversionchange = () => { db.close(); database = null; };
                    resolve(db);
                };
                request.onerror = () => reject(request.error);
                request.onblocked = () => reject(new Error('Font library is open in another instance'));
            }).catch(error => { database = null; throw error; });
            return database;
        }

        async function indexLocalFonts() {
            const db = await openFontDatabase();
            const current = generation;
            await new Promise((resolve, reject) => {
                const transaction = db.transaction('fonts');
                const request = transaction.objectStore('fonts').index('name').openKeyCursor();
                const entries = new Map();
                request.onsuccess = () => {
                    const cursor = request.result;
                    if (!cursor) return;
                    entries.set(cursor.primaryKey, cursor.key);
                    cursor.continue();
                };
                transaction.onabort = () => reject(transaction.error);
                transaction.oncomplete = () => {
                    if (enabled && generation === current) for (const [id, name] of entries) localFonts.set(id, name);
                    resolve();
                };
            });
        }

        async function getLocalFont(id) {
            const db = await openFontDatabase();
            return new Promise((resolve, reject) => {
                const request = db.transaction('fonts').objectStore('fonts').get(id);
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });
        }

        async function saveLocalFont(font) {
            const db = await openFontDatabase();
            await new Promise((resolve, reject) => {
                const transaction = db.transaction('fonts', 'readwrite');
                transaction.objectStore('fonts').put(font);
                transaction.oncomplete = () => resolve();
                transaction.onabort = () => reject(transaction.error);
            });
        }

        function installFont(id, details, bytes, persist = null) {
            const current = generation;
            const family = 'LightflowText_' + id.replace(/-/g, '_');
            return new FontFace(family, bytes).load().then(async face => {
                if (!enabled || generation !== current) return null;
                if (persist && await persist() === false) return null;
                if (!enabled || generation !== current) return null;
                if (fonts.has(id)) return fonts.get(id);
                document.fonts.add(face);
                fonts.set(id, {...details, family, face});
                for (const element of textElements()) {
                    if (element.scene_text.font === id) controller.updateGeometry(element);
                }
                for (const linked of linkedTexts) {
                    if (linked.entry.font === id) syncTextNode(linked.node, linked.entry, linked.scale);
                }
                refreshText();
                return fonts.get(id);
            });
        }

        function loadFont(id) {
            if (fonts.has(id) || id === 'sans') return Promise.resolve(true);
            if (loads.has(id)) return loads.get(id);
            const current = generation;
            const promise = Promise.resolve().then(async () => {
                if (id.startsWith('local-')) {
                    const stored = await getLocalFont(id);
                    if (!stored || !enabled || generation !== current) return false;
                    localFonts.set(id, stored.name);
                    return !!await installFont(id, {name: stored.name}, stored.bytes);
                }
                const bytes = Uint8Array.from(atob(SCENE_TEXT_FONT_DATA[id]), char => char.charCodeAt(0));
                const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
                const fontBytes = await new Response(stream).arrayBuffer();
                if (!enabled || generation !== current) return false;
                return !!await installFont(id, builtinFonts[id], fontBytes);
            }).catch(error => {
                console.warn('[Studio Render] Could not load scene text font.', error);
                return false;
            });
            loads.set(id, promise);
            return promise;
        }

        function rasterize(entry, cache = true) {
            const font = fonts.get(entry.font) || builtinFonts.sans;
            const nearest = entry.textureFilter === 'nearest' || (entry.textureFilter === 'auto' && !!font.pixel);
            const signature = JSON.stringify([entry.text, font.family, entry.color, entry.align, entry.effects, nearest, entry.letterSpacing, entry.lineSpacing]);
            const cached = cache ? rasters.get(entry.id) : null;
            if (cached?.signature === signature) return cached;
            const canvas = createCanvas(1, 1);
            const ctx = canvas.getContext('2d');
            // Measure at a stable em size, then limit extreme line lengths without
            // changing the size ratios used by the viewport and final output.
            const em = font.pixel ? 32 : 64;
            const css = `${em}px ${font.family}`;
            const tracking = (entry.letterSpacing || 0) * em / 100 + 'px';
            ctx.font = css;
            if ('letterSpacing' in ctx) ctx.letterSpacing = tracking;
            const lines = entry.text.split('\n');
            const metrics = lines.map(line => ctx.measureText(line));
            const left = Math.ceil(Math.max(0, ...metrics.map(metric => metric.actualBoundingBoxLeft || 0)));
            const width = Math.ceil(Math.max(em / 4, ...metrics.map(metric => Math.max(metric.width, metric.actualBoundingBoxRight || 0))));
            const ascent = Math.ceil(Math.max(em, ...metrics.map(metric => metric.actualBoundingBoxAscent || 0)));
            const descent = Math.ceil(Math.max(em / 4, ...metrics.map(metric => metric.actualBoundingBoxDescent || 0)));
            const lineHeight = (ascent + descent) * (entry.lineSpacing || 100) / 100;
            const {glow, outline, highlight, darklight} = entry.effects;
            const effectSize = effect => effect.enabled ? Math.max(font.pixel ? 1 : .25, em * effect.size / 100) : 0;
            const glowRadius = effectSize(glow);
            const outlineWidth = effectSize(outline);
            const shadeOffset = effectSize(darklight);
            const lightOffset = effectSize(highlight);
            const padding = 2 + Math.ceil(Math.max(glowRadius * 3, outlineWidth) + shadeOffset);
            const logicalWidth = left + width + padding * 2;
            const logicalHeight = Math.ceil(ascent + descent + (lines.length - 1) * lineHeight) + padding * 2;
            const scale = Math.min(1, 2048 / Math.max(logicalWidth, logicalHeight));
            canvas.width = Math.ceil(logicalWidth * scale);
            canvas.height = Math.ceil(logicalHeight * scale);
            const offsets = metrics.map(metric => {
                const remaining = width - metric.width;
                return padding + left + (entry.align === 'center' ? remaining / 2 : entry.align === 'right' ? remaining : 0);
            });
            const paintGlyphs = (target, color, yOffset = 0, stroke = false) => {
                target.font = css;
                if ('letterSpacing' in target) target.letterSpacing = tracking;
                target.fillStyle = target.strokeStyle = color;
                lines.forEach((line, index) => {
                    const y = padding + ascent + index * lineHeight + yOffset;
                    if (stroke) target.strokeText(line, offsets[index], y);
                    else target.fillText(line, offsets[index], y);
                });
            };
            if (glowRadius) {
                const stamp = createCanvas(canvas.width, canvas.height);
                const ink = stamp.getContext('2d');
                ink.scale(scale, scale);
                paintGlyphs(ink, glow.color, shadeOffset);
                if (shadeOffset) paintGlyphs(ink, glow.color);
                ctx.filter = `blur(${glowRadius * scale}px)`;
                ctx.drawImage(stamp, 0, 0);
                ctx.filter = 'none';
            }
            ctx.save();
            ctx.scale(scale, scale);
            if (outlineWidth) {
                ctx.lineWidth = outlineWidth * 2;
                ctx.lineJoin = font.pixel ? 'miter' : 'round';
                paintGlyphs(ctx, outline.color, shadeOffset, true);
                if (shadeOffset) paintGlyphs(ctx, outline.color, 0, true);
            }
            if (shadeOffset) paintGlyphs(ctx, darklight.color, shadeOffset);
            paintGlyphs(ctx, entry.color);
            ctx.restore();
            if (lightOffset) {
                // The portion of the glyph left after subtracting a lowered copy
                // follows every top edge, including the edges inside counters.
                const stamp = createCanvas(canvas.width, canvas.height);
                const ink = stamp.getContext('2d');
                ink.scale(scale, scale);
                paintGlyphs(ink, highlight.color);
                ink.globalCompositeOperation = 'destination-out';
                paintGlyphs(ink, highlight.color, lightOffset);
                ctx.drawImage(stamp, 0, 0);
            }
            const result = {signature, canvas, nearest, width: logicalWidth / em, height: logicalHeight / em};
            if (cache) rasters.set(entry.id, result);
            return result;
        }

        function releaseRenderable(node) {
            const object = node?.userData.sceneTextRenderable;
            if (!object) return;
            object.removeFromParent();
            // Sprites use shared Three.js geometry.
            if (object.isMesh) object.geometry.dispose();
            object.material.map.dispose();
            object.material.dispose();
            delete node.userData.sceneTextRenderable;
        }

        function releaseProjectText(project) {
            for (const element of textElements(project)) releaseRenderable(project.nodes_3d[element.uuid]);
        }

        function sceneTextWorldDimensions(element) {
            const entry = element.textConfig();
            const image = rasterize(entry);
            return [image.width * entry.worldSize, image.height * entry.worldSize];
        }

        function sceneTextScale(value) {
            return Number.isFinite(value) ? Math.max(0.001, value) : 1;
        }

        function syncRenderable(element) {
            const node = element.mesh;
            if (!enabled || !node) return;
            syncTextNode(node, element.textConfig(), element.scale);
        }

        function syncTextNode(node, entry, scale) {
            if (entry.mode === 'overlay' || !entry.text.trim()) {
                releaseRenderable(node);
                return;
            }
            void loadFont(entry.font);
            const image = rasterize(entry);
            const current = node.userData.sceneTextRenderable;
            const billboard = entry.mode === 'billboard';
            const width = image.width * entry.worldSize * sceneTextScale(scale?.[0]);
            const height = image.height * entry.worldSize * sceneTextScale(scale?.[1]);
            if (current?.material.map.image === image.canvas && !!current.isSprite === billboard) {
                current.scale.set(width, height, 1);
                return;
            }
            releaseRenderable(node);
            const map = new THREE.CanvasTexture(image.canvas);
            if (image.nearest) {
                map.magFilter = THREE.NearestFilter;
                map.minFilter = THREE.NearestFilter;
                map.generateMipmaps = false;
            }
            const parameters = {map, transparent: true, depthWrite: false, alphaTest: .01, toneMapped: false};
            const object = billboard
                ? new THREE.Sprite(new THREE.SpriteMaterial(parameters))
                : new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({...parameters, side: THREE.DoubleSide}));
            object.name = node.name;
            object.isElement = true;
            object.scale.set(width, height, 1);
            node.userData.sceneTextRenderable = object;
            node.add(object);
        }

        const linkedTextBridge = {
            normalize,
            mount(node, entry, scale, project) {
                const linked = {node, entry, scale, project};
                linkedTexts.add(linked);
                const update = value => {
                    linked.entry = value;
                    syncTextNode(node, value, scale);
                    scheduleRefresh();
                };
                update(entry);
                return {update, dispose() {
                    if (!linkedTexts.delete(linked)) return;
                    releaseRenderable(node);
                    rasters.delete(linked.entry.id);
                    scheduleRefresh();
                }};
            },
            refresh: scheduleRefresh,
            edit(project, entry, commit) {
                return edit(project, null, entry, commit);
            }
        };

        function refreshText() {
            refreshOverlay();
            window.LightflowRequestPreviewRender?.({cause: 'studio_scene_text'});
        }

        function scheduleRefresh() {
            if (!enabled || refreshQueued) return;
            refreshQueued = true;
            queueMicrotask(() => {
                refreshQueued = false;
                if (enabled) refreshText();
            });
        }

        function activateProject(project = getActiveProject()) {
            if (!enabled || !project || project !== getActiveProject()) return;
            previewProject = project;
            migrateLayers(project);
            for (const element of textElements(project)) controller.updateAll(element);
            refreshText();
        }

        // Frame-relative title coordinates: the anchor is a point inside the title,
        // not a text alignment setting. Preview and export share the same layout.
        function overlayAnchor(entry) {
            const [vertical, horizontal] = entry.screenAnchor || 'cc';
            return [horizontal === 'l' ? 0 : horizontal === 'r' ? 1 : 0.5,
                vertical === 't' ? 0 : vertical === 'b' ? 1 : 0.5];
        }

        function overlayBounds(entry, image, width, height) {
            const unit = Math.min(width, height) / 100;
            const w = image.width * entry.screenSize * unit;
            const h = image.height * entry.screenSize * unit;
            const [ax, ay] = overlayAnchor(entry);
            const px = width * entry.screenPosition[0] / 100;
            const py = height * entry.screenPosition[1] / 100;
            return {x: px - w * ax, y: py - h * ay, w, h, px, py};
        }

        function drawOverlay(ctx, width, height, layers) {
            ctx.save();
            for (const {entry, image} of layers) {
                const {x, y, w, h} = overlayBounds(entry, image, width, height);
                ctx.imageSmoothingEnabled = !image.nearest;
                ctx.drawImage(image.canvas, x, y, w, h);
            }
            ctx.restore();
        }


        function visibleOverlayEntries(project) {
            if (!project || project !== getActiveProject()) return [];
            const hasLinkedOverlay = [...linkedTexts].some(linked => linked.project === project && linked.entry.mode === 'overlay');
            if (!hasLinkedOverlay && !textElements(project).some(element => element.scene_text.mode === 'overlay')) return [];
            const entries = [];
            const append = entry => {
                if (entry.mode === 'overlay' && entry.text.trim()) entries.push(entry);
            };
            function visit(elements) {
                for (const element of elements) {
                    if (element.visibility === false) continue;
                    if (element.type === elementType) append(element.textConfig());
                    if (hasLinkedOverlay && element.type === 'lightflow_scene_instance') {
                        for (const entry of window.LightflowSceneLinks?.visibleSceneTextOverlays?.(element) || []) append(entry);
                    }
                    if (Array.isArray(element.children)) visit(element.children);
                }
            }
            visit(Outliner.root || []);
            return entries;
        }

        function overlayLayers(project) {
            return visibleOverlayEntries(project).map(entry => {
                void loadFont(entry.font);
                return {entry, image: rasterize(entry)};
            });
        }

        function refreshOverlay() {
            if (!enabled) return;
            const layers = overlayLayers(previewProject);
            const previews = layers.length ? [...collectStudioRenderPreviews()].filter(preview =>
                preview.canvas?.parentElement === preview.node && preview.node?.isConnected) : [];
            for (const [preview, canvas] of overlays) {
                if (previews.includes(preview)) continue;
                observer?.unobserve(preview.node);
                canvas.remove();
                overlays.delete(preview);
            }
            for (const preview of previews) {
                let canvas = overlays.get(preview);
                if (!canvas) {
                    canvas = createCanvas(1, 1);
                    canvas.className = 'studio_render_scene_text_overlay';
                    canvas.setAttribute('aria-hidden', 'true');
                    canvas.style.cssText = 'position:absolute;pointer-events:none;z-index:2;';
                    preview.node.append(canvas);
                    overlays.set(preview, canvas);
                    observer?.observe(preview.node);
                }
                const rect = StudioRenderFrame.node && StudioRenderFrame.preview === preview
                    ? getFrameRectForPreview(preview, currentSettings)
                    : {x: 0, y: 0, width: preview.node.clientWidth, height: preview.node.clientHeight};
                const p = preview.canvas;
                canvas.style.left = `${p.offsetLeft + rect.x}px`;
                canvas.style.top = `${p.offsetTop + rect.y}px`;
                canvas.style.width = `${rect.width}px`;
                canvas.style.height = `${rect.height}px`;
                const density = Math.min(devicePixelRatio || 1, 2);
                const width = Math.max(1, Math.round(rect.width * density));
                const height = Math.max(1, Math.round(rect.height * density));
                if (canvas.width !== width) canvas.width = width;
                if (canvas.height !== height) canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.clearRect(0, 0, width, height);
                const active = activeOverlayText();
                const activeLayer = active && layers.find(layer => layer.entry.id === active.uuid);
                canvas.style.pointerEvents = activeLayer ? 'auto' : 'none';
                canvas.style.cursor = activeLayer ? 'crosshair' : '';
                canvas.style.touchAction = activeLayer ? 'none' : '';
                let placement = overlayGesture || overlayKeyEdit;
                if (placement?.element !== active) placement = null;
                const positioned = placement?.position && activeLayer
                    ? {...activeLayer.entry, screenPosition: placement.position} : activeLayer?.entry;
                drawOverlay(ctx, width, height, positioned && positioned !== activeLayer?.entry
                    ? layers.map(layer => layer === activeLayer ? {...layer, entry: positioned} : layer)
                    : layers);
                if (activeLayer) drawOverlayGuides(ctx, width, height, positioned, activeLayer.image,
                    placement?.snapped, density);
            }
        }

        let overlayTool, previousOverlayTool, overlayGesture, overlayKeyEdit, overlayToolListeners;
        const overlayArrowAxes = {
            ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
        };

        function selectedOverlayText() {
            if (!canCreate() || Outliner.selected.length !== 1) return null;
            const element = Outliner.selected[0];
            if (element.type !== elementType || element.locked || element.scene_text.mode !== 'overlay'
                || !element.scene_text.text.trim() || !getActiveProject()?.elements?.includes(element)) return null;
            for (let node = element; node && node !== 'root'; node = node.parent) {
                if (node.visibility === false) return null;
            }
            return element;
        }

        function activeOverlayText() {
            return overlayTool && Toolbox.selected === overlayTool && !dialog ? selectedOverlayText() : null;
        }

        function selectOverlayTool() {
            if (!overlayTool || !selectedOverlayText()) return false;
            if (Toolbox.selected !== overlayTool) {
                previousOverlayTool = Toolbox.selected;
                overlayTool.select();
            }
            return Toolbox.selected === overlayTool;
        }

        function leaveOverlayTool() {
            if (!overlayTool || Toolbox.selected !== overlayTool) return;
            const previous = previousOverlayTool;
            const fallback = BarItems.move_tool;
            if (previous !== overlayTool && previous?.select && Condition(previous.condition)) previous.select();
            else fallback?.select();
        }

        function drawOverlayGuides(ctx, width, height, entry, image, snapped, density) {
            const margin = entry.screenMargin / 100;
            const x = width * margin, y = height * margin;
            const bounds = overlayBounds(entry, image, width, height);
            const guideLines = [
                [width / 2, 0, width / 2, height],
                [0, height / 2, width, height / 2]
            ];
            const activeLines = [];
            if (snapped?.[0] != null) activeLines.push([snapped[0] * width / 100, 0, snapped[0] * width / 100, height]);
            if (snapped?.[1] != null) activeLines.push([0, snapped[1] * height / 100, width, snapped[1] * height / 100]);
            function lines(segments) {
                ctx.beginPath();
                for (const line of segments) {
                    ctx.moveTo(line[0], line[1]);
                    ctx.lineTo(line[2], line[3]);
                }
                ctx.stroke();
            }
            ctx.save();
            ctx.lineWidth = density;
            ctx.shadowColor = '#141416';
            ctx.shadowBlur = 2 * density;
            ctx.strokeStyle = 'rgba(242, 245, 250, .54)';
            ctx.setLineDash([4 * density, 4 * density]);
            if (margin) ctx.strokeRect(x, y, width - 2 * x, height - 2 * y);
            lines(guideLines);
            ctx.setLineDash([]);
            const accent = getComputedStyle(document.body).getPropertyValue('--color-accent').trim() || '#58b8fd';
            ctx.strokeStyle = accent;
            ctx.fillStyle = accent;
            lines(activeLines);
            ctx.strokeRect(bounds.x, bounds.y, bounds.w, bounds.h);
            ctx.fillRect(bounds.px - 2.5 * density, bounds.py - 2.5 * density, 5 * density, 5 * density);
            ctx.restore();
        }

        function overlayPoint(event, rect) {
            return [(event.clientX - rect.left) * 100 / rect.width,
                (event.clientY - rect.top) * 100 / rect.height];
        }

        function roundOverlayPosition(value) {
            return Math.min(100, Math.max(0, Math.round(value * 100) / 100));
        }

        function snapOverlayPosition(position, entry, image, layers, rect, free) {
            const snapped = [null, null];
            if (!entry.screenSnap || free) return {position: position.map(roundOverlayPosition), snapped};
            const bounds = overlayBounds(entry, image, rect.width, rect.height);
            const offsets = [[bounds.x - bounds.px, bounds.x + bounds.w / 2 - bounds.px, bounds.x + bounds.w - bounds.px],
                [bounds.y - bounds.py, bounds.y + bounds.h / 2 - bounds.py, bounds.y + bounds.h - bounds.py]];
            return {position: position.map((percent, axis) => {
                const dimension = axis ? rect.height : rect.width;
                const raw = percent * dimension / 100;
                let chosen = raw, best = 7;
                const consider = (target, offset, guide = target) => {
                    const value = target - offset;
                    const distance = Math.abs(value - raw);
                    if (value < 0 || value > dimension || distance >= best) return;
                    best = distance;
                    chosen = value;
                    snapped[axis] = guide * 100 / dimension;
                };
                const margin = entry.screenMargin * dimension / 100;
                const [start, middle, end] = offsets[axis];
                // Place the visual box, not just its pivot, on the safe frame.
                consider(margin, start);
                consider(dimension / 2, middle);
                consider(dimension - margin, end);
                for (const other of layers) {
                    if (other.entry.id === entry.id) continue;
                    const box = overlayBounds(other.entry, other.image, rect.width, rect.height);
                    const a = axis ? box.y : box.x, size = axis ? box.h : box.w;
                    consider(a + size / 2, middle);
                    consider(a, start);
                    consider(a + size, end);
                    // Consistent gap between adjacent titles, scaled to the frame.
                    const gap = Math.min(rect.width, rect.height) * 0.02;
                    consider(a - gap, end, a);
                    consider(a + size + gap, start, a + size);
                }
                return roundOverlayPosition(chosen * 100 / dimension);
            }), snapped};
        }

        function overlayMove(event) {
            const gesture = overlayGesture;
            if (!gesture || gesture.pointerId !== event.pointerId) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (activeOverlayText() !== gesture.element || !gesture.canvas.isConnected) return endOverlayGesture(false);
            const rect = gesture.canvas.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return endOverlayGesture(false);
            const point = overlayPoint(event, rect).map((value, i) => value + gesture.offset[i]);
            const current = gesture.element.textConfig();
            const result = snapOverlayPosition(point, current, rasterize(current), gesture.layers, rect, event.altKey);
            gesture.position = result.position;
            gesture.snapped = result.snapped;
            scheduleOverlayToolDraw();
        }

        let overlayToolFrame = 0;
        function scheduleOverlayToolDraw() {
            if (overlayToolFrame) return;
            overlayToolFrame = requestAnimationFrame(() => {
                overlayToolFrame = 0;
                refreshOverlay();
            });
        }

        function commitOverlayPosition(edit) {
            if (!edit || activeOverlayText() !== edit.element || !edit.position) return;
            const entry = edit.element.textConfig();
            if (entry.screenPosition.some((value, i) => value !== edit.position[i])) {
                commitTextEdit(edit.element, {...entry, screenPosition: edit.position});
            }
        }

        function endOverlayGesture(commit) {
            const gesture = overlayGesture;
            if (!gesture) return;
            overlayGesture = null;
            if (gesture.canvas.hasPointerCapture?.(gesture.pointerId)) gesture.canvas.releasePointerCapture(gesture.pointerId);
            if (commit) commitOverlayPosition(gesture);
            refreshOverlay();
        }

        function finishOverlayKeyEdit(commit) {
            const edit = overlayKeyEdit;
            overlayKeyEdit = null;
            if (commit) commitOverlayPosition(edit);
            if (edit) scheduleOverlayToolDraw();
        }

        function registerOverlayTools() {
            overlayTool = new Tool('studio_render_place_scene_text', {
                name: 'studio_render.text.place_overlay',
                description: 'studio_render.text.nudge_help',
                icon: 'open_with', category: 'tools', modes: ['edit', 'render'], selectElements: false,
                condition: () => !!selectedOverlayText(),
                onSelect() { refreshOverlay(); queueMicrotask(syncTextPlacementState); },
                onUnselect() {
                    endOverlayGesture(false);
                    finishOverlayKeyEdit(false);
                    refreshOverlay();
                    queueMicrotask(syncTextPlacementState);
                }
            });
            const scope = overlayToolListeners = new AbortController();
            const listen = (target, type, fn) => target.addEventListener(type, fn, {capture: true, signal: scope.signal});
            listen(window, 'pointerdown', event => {
                const element = activeOverlayText();
                const canvas = event.target;
                if (!element || overlayGesture || Undo.current_save || event.button !== 0 || !event.isPrimary
                    || !canvas.classList?.contains('studio_render_scene_text_overlay')) return;
                const rect = canvas.getBoundingClientRect();
                if (rect.width <= 0 || rect.height <= 0) return;
                finishOverlayKeyEdit(true);
                const entry = element.textConfig(), point = overlayPoint(event, rect);
                const box = overlayBounds(entry, rasterize(entry), rect.width, rect.height);
                const x = point[0] * rect.width / 100, y = point[1] * rect.height / 100;
                const inside = x >= box.x && y >= box.y && x <= box.x + box.w && y <= box.y + box.h;
                event.preventDefault();
                event.stopImmediatePropagation();
                overlayGesture = {element, canvas, pointerId: event.pointerId, start: point,
                    offset: inside ? entry.screenPosition.map((value, i) => value - point[i]) : [0, 0],
                    layers: overlayLayers(getActiveProject()), waitForDrag: inside};
                canvas.setPointerCapture?.(event.pointerId);
                if (!inside) overlayMove(event);
            });
            listen(window, 'pointermove', event => {
                const gesture = overlayGesture;
                if (gesture?.pointerId !== event.pointerId) return;
                if (gesture.waitForDrag) {
                    const rect = gesture.canvas.getBoundingClientRect();
                    const point = overlayPoint(event, rect);
                    if (Math.hypot((point[0] - gesture.start[0]) * rect.width, (point[1] - gesture.start[1]) * rect.height) / 100 < 2) return;
                    gesture.waitForDrag = false;
                }
                overlayMove(event);
            });
            listen(window, 'pointerup', event => {
                if (overlayGesture?.pointerId !== event.pointerId) return;
                if (!overlayGesture.waitForDrag) overlayMove(event);
                endOverlayGesture(true);
                event.preventDefault();
                event.stopImmediatePropagation();
            });
            for (const type of ['pointercancel', 'lostpointercapture']) listen(window, type, event => {
                if (overlayGesture?.pointerId === event.pointerId) endOverlayGesture(false);
            });
            listen(window, 'blur', event => {
                if (event.target !== window) return;
                endOverlayGesture(false);
                finishOverlayKeyEdit(false);
            });
            listen(window, 'keydown', event => {
                const element = activeOverlayText();
                if (!element || event.ctrlKey || event.metaKey || event.isComposing || Dialog.open || Menu.open || document.querySelector('dialog[open]')
                    || event.target.closest?.('input, textarea, select, [contenteditable], [role="textbox"], [role="spinbutton"]')) return;
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopImmediatePropagation();
                    endOverlayGesture(false);
                    finishOverlayKeyEdit(false);
                    leaveOverlayTool();
                    return;
                }
                const move = overlayArrowAxes[event.key];
                const widget = event.target.closest?.('button, [role="button"], [role="tab"], [role="menuitem"]');
                if (!move || overlayGesture || Undo.current_save ||
                    (widget && widget !== textPanel?.form?.form_data.place?.node)) return;
                event.preventDefault();
                event.stopImmediatePropagation();
                if (overlayKeyEdit?.element !== element) overlayKeyEdit = {
                    element, position: element.textConfig().screenPosition, held: new Set()
                };
                overlayKeyEdit.held.add(event.key);
                const step = event.altKey ? 0.1 : event.shiftKey ? 5 : 1;
                overlayKeyEdit.position = overlayKeyEdit.position.map((value, i) => roundOverlayPosition(value + step * move[i]));
                scheduleOverlayToolDraw();
            });
            listen(window, 'keyup', event => {
                if (!overlayKeyEdit?.held.delete(event.key)) return;
                event.stopImmediatePropagation();
                if (!overlayKeyEdit.held.size) finishOverlayKeyEdit(true);
            });
            listeners.push(Blockbench.on('update_selection select_project unselect_project close_project select_mode', () => {
                if (overlayGesture?.element !== activeOverlayText()) endOverlayGesture(false);
                if (overlayKeyEdit?.element !== activeOverlayText()) finishOverlayKeyEdit(false);
                if (Toolbox.selected === overlayTool && !selectedOverlayText()) leaveOverlayTool();
                scheduleOverlayToolDraw();
            }));
        }

        function disposeOverlayTools() {
            endOverlayGesture(false);
            finishOverlayKeyEdit(false);
            leaveOverlayTool();
            overlayToolListeners?.abort();
            overlayToolListeners = null;
            if (overlayToolFrame) cancelAnimationFrame(overlayToolFrame);
            overlayToolFrame = 0;
            overlayTool?.delete();
            overlayTool = previousOverlayTool = null;
        }


        function closeDialog() {
            if (previewFrame) cancelAnimationFrame(previewFrame);
            previewFrame = 0;
            dialog?.hide();
            dialog = null;
        }

        function selectLocalFont(callback) {
            const input = document.createElement('input');
            input.type = 'file';
            input.accept = '.ttf,.otf,.woff,.woff2';
            const current = generation;
            input.addEventListener('change', async () => {
                const file = input.files?.[0];
                if (!file || !enabled || generation !== current) return;
                try {
                    if (file.size > 4 * 1024 * 1024 || !/\.(ttf|otf|woff2?)$/i.test(file.name)) throw new Error('Unsupported font');
                    const bytes = await file.arrayBuffer();
                    const hash = new Uint8Array(await window.crypto.subtle.digest('SHA-256', bytes));
                    const id = 'local-' + [...hash.slice(0, 20)].map(value => value.toString(16).padStart(2, '0')).join('');
                    if (!enabled || generation !== current) return;
                    const name = localFonts.get(id) || file.name.replace(/\.[^.]+$/, '').slice(0, 100);
                    const font = await installFont(id, {name}, bytes, () => saveLocalFont({id, name, bytes}).catch(error => {
                        if (enabled && generation === current) Blockbench.showQuickMessage(label('font_storage_failed'), 3500);
                        return false;
                    }));
                    if (!font || !enabled || generation !== current) return;
                    localFonts.set(id, name);
                    loads.delete(id);
                    callback(id);
                } catch (error) {
                    if (enabled && generation === current) Blockbench.showQuickMessage(label('font_import_failed'), 3500);
                }
            }, {once: true});
            input.click();
        }

        async function openFontLibrary(selected) {
            const current = generation;
            try { await indexLocalFonts(); }
            catch {
                if (enabled && generation === current) Blockbench.showQuickMessage(label('font_storage_failed'), 3500);
                return;
            }
            if (!enabled || generation !== current) return;
            closeDialog();
            const options = Object.fromEntries(localFonts);
            const entries = Object.keys(options);
            const owner = dialog = new Dialog({
                id: 'studio_render_font_library', title: label('font_library'), width: 440,
                form: {
                    hint: {type: 'info', text: label('font_library_hint')},
                    ...(entries.length ? {
                        font: {type: 'select', label: label('font_library_local'), options, value: options[selected] ? selected : entries[0]}
                    } : {empty: {type: 'info', text: label('font_library_empty')}})
                },
                buttons: [label('import_font'), 'dialog.close'], confirmIndex: 0, cancelIndex: 1,
                onConfirm() {
                    selectLocalFont(id => { if (dialog === owner) void openFontLibrary(id); });
                    return false;
                },
                onCancel() { closeDialog(); return false; }
            });
            owner.show();
        }

        function sceneTextEditorForm(entry, panel = false) {
            const options = Object.fromEntries(Object.entries(builtinFonts).map(([id, font]) => [id, font.name]));
            for (const [id, name] of localFonts) options[id] = name;
            if (!options[entry.font]) options[entry.font] = `${entry.fontName || label('local_font')} (${label('missing_font')})`;
            const field = (type, name, value, extra = {}) => ({type, label: label(name), value, ...extra});
            const world = result => result.mode !== 'overlay';
            const overlay = result => result.mode === 'overlay';
            const editEffects = result => result?.tab === 'effects';
            const editLayout = result => panel ? result?.tab === 'layout' : !editEffects(result);
            const editText = result => !editEffects(result) && (!panel || result?.tab !== 'layout');
            const tabs = {text: label('content'), effects: label(panel ? 'style_tab' : 'effects'), ...(panel ? {layout: label('layout')} : {})};
            const tab = panel ? textPanelTab : 'text';
            const sharedTabs = window.LightManagerUI?.formDesign?.tabs?.({value: tab, label: label('title'),
                options: Object.fromEntries(Object.entries(tabs).map(([id, name]) => [id, {name}]))});
            const form = {
                tab: sharedTabs || {type: 'select', value: tab, options: tabs},
                text: field('textarea', 'content', entry.text, {height: panel ? 76 : 80, placeholder: label('placeholder')}),
                mode: field('select', 'placement', entry.mode, {options: Object.fromEntries(Object.keys(modeIcons).map(id => [id, label(id)]))}),
                font: field('select', 'font', entry.font, {options}),
                textureFilter: field('select', 'filter', entry.textureFilter, {
                    options: {auto: label('auto_filter'), nearest: label('nearest'), antialias: label('antialias')}
                }),
                color: field('color', 'color', entry.color),
                align: field('select', 'align', entry.align, {options: {left: label('left'), center: label('center'), right: label('right')}}),
                worldPosition: field('vector', 'world_position', entry.worldPosition, {dimensions: 3, step: .25, condition: world}),
                rotation: field('vector', 'rotation', entry.rotation, {dimensions: 3, step: 1, condition: result => result.mode === 'plane'}),
                worldSize: field('number', 'world_size', entry.worldSize, {min: .05, max: 256, step: .25, condition: world}),
                screenPosition: field('vector', 'screen_position', entry.screenPosition, {dimensions: 2, min: 0, max: 100, step: 1, condition: overlay}),
                screenSize: field('number', 'screen_size', entry.screenSize, {min: .5, max: 60, step: .5, condition: overlay}),
                screenAnchor: field('select', 'anchor', entry.screenAnchor, {options: Object.fromEntries(textAnchorIds.map(id => [id, label('anchor_' + id)])), condition: overlay}),
                screenSnap: field('checkbox', 'snap', entry.screenSnap, {condition: overlay}),
                screenMargin: field('number', 'margin', entry.screenMargin, {min: 0, max: 20, step: 1, condition: overlay}),
                letterSpacing: field('number', 'letter_spacing', entry.letterSpacing, {min: -15, max: 50, step: 1}),
                lineSpacing: field('number', 'line_spacing', entry.lineSpacing, {min: 50, max: 240, step: 5}),
                hint: {type: 'info', text: label('overlay_hint'), condition: overlay},
                local: {type: 'info', text: label('local_hint'), condition: result => result.font?.startsWith('local-')}
            };
            for (const [id, row] of Object.entries(form)) {
                if (id === 'tab') continue;
                const condition = row.condition;
                const placement = ['mode', 'worldPosition', 'rotation', 'worldSize', 'screenPosition', 'screenSize', 'screenAnchor', 'screenSnap', 'screenMargin', 'hint'].includes(id);
                row.condition = result => (placement ? editLayout(result) : editText(result)) && (!condition || condition(result));
            }
            const effectPreview = !panel && window.LightManagerUI?.formDesign?.preview?.({
                alt: 'studio_render.text.effect_preview', height: 88, condition: editEffects
            });
            if (effectPreview) form.preview = effectPreview;
            for (const [id, defaults] of Object.entries(effectDefaults)) {
                const effect = entry.effects[id];
                const showDetails = result => editEffects(result) && result[id];
                form[id] = field('checkbox', id, effect.enabled, {condition: editEffects});
                form[id + 'Size'] = field('number', id === 'glow' ? 'glow_radius' : 'thickness', effect.size,
                    {condition: showDetails, min: 1, max: defaults.max, step: 1});
                form[id + 'Color'] = field('color', 'color', effect.color, {condition: showDetails});
            }
            return {form, effectPreview, editEffects};
        }

        function textFromForm(entry, result) {
            return normalize({...entry, ...result,
                fontName: !Object.hasOwn(result, 'font') || result.font === entry.font ? (localFonts.get(entry.font) || entry.fontName) : (localFonts.get(result.font) || ''),
                effects: Object.fromEntries(Object.keys(effectDefaults).map(id => [id, {
                    enabled: result[id] ?? entry.effects[id].enabled,
                    size: result[id + 'Size'] ?? entry.effects[id].size,
                    color: result[id + 'Color'] ?? entry.effects[id].color
                }]))
            });
        }

        function commitTextEdit(element, candidate, undoLabel = label('edit')) {
            const project = getActiveProject();
            if (!candidate || !canEdit() || !project?.elements.includes(element) || element.locked || Undo.current_save) return false;
            const before = element.textConfig();
            const next = normalize({...before, ...candidate, id: element.uuid});
            if (JSON.stringify(next) === JSON.stringify(before)) return false;
            Undo.initEdit({elements: [element]});
            element.applyText(next);
            controller.updateAll(element);
            Undo.finishEdit(undoLabel);
            if (next.mode !== before.mode) window.updateSelection?.();
            scheduleRefresh();
            scheduleTextPanel();
            return true;
        }

        async function edit(project, element = null, draft = {}, commitLinked = null) {
            await indexLocalFonts().catch(() => {});
            if (!canEdit() || project !== getActiveProject() || (element && !project.elements.includes(element))) return;
            closeDialog();
            const editing = element || commitLinked;
            const entry = normalize({...element?.textConfig(), ...draft, id: commitLinked ? draft.id : element?.uuid || guid()});
            const {form, effectPreview, editEffects} = sceneTextEditorForm(entry);
            const entryFromForm = result => textFromForm(entry, result);
            const owner = dialog = new Dialog({
                id: 'studio_render_scene_text', title: label(editing ? 'edit' : 'add'), width: 460,
                form: (window.LightManagerUI?.prepareForm || (value => value))(form),
                buttons: [label(editing ? 'apply' : 'add'), label('import_font'), 'dialog.cancel'],
                confirmIndex: 0, cancelIndex: 2,
                onFormChange(result) {
                    if (!effectPreview || !editEffects(result)) return;
                    if (previewFrame) cancelAnimationFrame(previewFrame);
                    previewFrame = requestAnimationFrame(async () => {
                        previewFrame = 0;
                        const value = entryFromForm(result);
                        await loadFont(value.font);
                        if (dialog !== owner || !editEffects(owner.getFormResult())) return;
                        const current = entryFromForm(owner.getFormResult());
                        const {canvas, nearest} = rasterize({...current, text: current.text.trim() || 'Aa'}, false);
                        const scale = Math.min(2, 400 / canvas.width, 140 / canvas.height);
                        const sample = createCanvas(Math.max(1, Math.round(canvas.width * scale)), Math.max(1, Math.round(canvas.height * scale)));
                        const ctx = sample.getContext('2d');
                        ctx.imageSmoothingEnabled = !nearest;
                        ctx.drawImage(canvas, 0, 0, sample.width, sample.height);
                        const preview = owner.form.form_data.preview;
                        if (preview?.image) preview.image.style.imageRendering = nearest ? 'pixelated' : 'auto';
                        preview?.setValue(sample.toDataURL());
                    });
                },
                onConfirm(result) {
                    const layer = entryFromForm(result);
                    if (!commitLinked && !layer.text.trim()) {
                        Blockbench.showQuickMessage(label('empty'), 2000);
                        return false;
                    }
                    if (!canEdit() || project !== getActiveProject() || Undo.current_save) return false;
                    if (commitLinked) {
                        if (!commitLinked(layer)) return false;
                    } else if (element) {
                        if (!project.elements.includes(element) || element.locked) return false;
                        commitTextEdit(element, layer);
                    } else {
                        if (!canCreate()) return false;
                        Undo.initEdit({outliner: true, elements: [], selection: true});
                        const created = addElement(layer, getCurrentGroup() || 'root');
                        unselectAll();
                        created.select();
                        Undo.finishEdit(label('add'), {outliner: true, elements: [created], selection: true});
                    }
                    scheduleRefresh();
                    closeDialog();
                    return false;
                },
                onButton(index) {
                    if (index === 1) {
                        selectLocalFont(font => {
                            if (dialog === owner) void edit(project, element, {...entryFromForm(owner.getFormResult()), font}, commitLinked);
                        });
                        return false;
                    }
                },
                onCancel() { closeDialog(); return false; }
            });
            owner.show();
        }

        function selectedTexts() {
            const project = getActiveProject();
            const selected = Outliner.selected;
            if (!project || !selected.length || Group.selected?.length
                || !selected.every(element => element.type === elementType && project.elements.includes(element))) return [];
            return selected;
        }

        function selectedText(selection = selectedTexts()) {
            return selection.find(element => element.uuid === textPanelTarget) || selection[selection.length - 1] || null;
        }

        function placeTextAtAnchor(element) {
            const cfg = element.textConfig();
            if (cfg.mode !== 'overlay') return false;
            const [vertical, horizontal] = cfg.screenAnchor;
            const margin = cfg.screenMargin;
            return commitTextEdit(element, {screenPosition: [horizontal === 'l' ? margin : horizontal === 'r' ? 100 - margin : 50,
                vertical === 't' ? margin : vertical === 'b' ? 100 - margin : 50]}, label('move_to_anchor'));
        }

        function textPanelForm(element, selection) {
            if (!element) return {};
            const {form} = sceneTextEditorForm(element.textConfig(), true);
            const action = (id, shortId, icon, click, condition, primary = false) => ({
                type: 'action_button', text: shortId ? label(shortId) : '', title: label(id), icon, semantic_button: true,
                click, condition, background: primary ? 'var(--color-button)' : 'transparent'
            });
            const forOwner = fn => () => {
                if (element === selectedText() && !element.locked && canEdit()) fn(element);
            };
            const overlay = r => r.tab === 'layout' && r.mode === 'overlay';
            const canPlace = result => selection.length === 1 && overlay(result);
            form.place = action('place_overlay', 'place_overlay', 'open_with', forOwner(() => {
                if (Toolbox.selected === overlayTool) leaveOverlayTool();
                else selectOverlayTool();
                syncTextPlacementState();
            }), canPlace, true);
            form.alignAnchor = action('move_to_anchor', null, 'my_location', forOwner(placeTextAtAnchor), overlay);
            form.nudgeHint = {type: 'info', text: label('nudge_help'),
                condition: result => canPlace(result) && Toolbox.selected === overlayTool};
            form.importFont = action('import_font', null, 'font_download', forOwner(owner => {
                selectLocalFont(font => {
                    if (owner !== selectedText()) return;
                    commitTextEdit(owner, {font, fontName: localFonts.get(font) || ''});
                    syncTextPanel(true);
                });
            }), r => r.tab === 'text');
            form.dialog = action('advanced_dialog', 'dialog_short', 'open_in_new', forOwner(owner => void edit(getActiveProject(), owner)), r => r.tab === 'text');
            const target = selection.length > 1 ? {editTarget: {
                type: 'select', label: label('edit_target'), value: element.uuid,
                options: Object.fromEntries(selection.map((item, index) => [item.uuid, (index + 1) + '. ' + item.name]))
            }} : {};
            const {tab, text, font, color, align, letterSpacing, lineSpacing, textureFilter, importFont, dialog,
                mode, worldPosition, rotation, worldSize, screenAnchor, screenPosition, screenSize, screenSnap, screenMargin,
                place, alignAnchor, nudgeHint, hint, local, ...effects} = form;
            const styleTab = result => result.tab === 'effects';
            const design = window.LightManagerUI?.formDesign;
            const formatRow = labelKey => design?.subsection?.({value: label(labelKey), condition: styleTab}) ||
                {type: 'info', text: label(labelKey), condition: styleTab};
            const alignIcons = {left: 'format_align_left', center: 'format_align_center', right: 'format_align_right'};
            const alignment = design?.inlineSelect?.({
                label: label('align'), description: label('align'), value: align.value, condition: align.condition,
                multi_select: false, options: Object.fromEntries(Object.entries(align.options)
                    .map(([id, name]) => [id, {name, icon: alignIcons[id]}]))
            }) || align;
            font.searchable = Object.keys(font.options).length > 7;
            Object.assign(letterSpacing, {condition: styleTab, reset_value: 0});
            Object.assign(lineSpacing, {condition: styleTab, reset_value: 100});
            textureFilter.condition = styleTab;
            screenPosition.default = [50, 85];
            const positionVector = FormElement.types.custom_vector && design?.vector
                ? design.vector({...screenPosition, type: 'custom_vector', axis_labels: true})
                : screenPosition;
            return {...target, tab, text, font, importFont, color, align: alignment, local, dialog,
                typographyHeader: formatRow('typography'), letterSpacing, lineSpacing, textureFilter,
                effectsHeader: formatRow('effects'), ...effects,
                mode, place, nudgeHint, screenAnchor, alignAnchor, screenPosition: positionVector, screenSize, screenSnap, screenMargin,
                worldPosition, rotation, worldSize};
        }

        function bindTextWorkspace() {
            const workspace = window.LightManagerUI?.workspace;
            if (!textPanel || workspace === textPanelWorkspace) return;
            textPanelWorkspace?.unregister?.(textPanel);
            textPanelWorkspace = workspace || null;
            textPanelWorkspace?.register?.(textPanel);
        }

        function syncTextPlacementState() {
            const form = textPanel?.form;
            const button = form?.form_data.place?.node;
            if (!button) return;
            const active = !!overlayTool && Toolbox.selected === overlayTool && selectedOverlayText() === textPanelOwner;
            const title = label(active ? 'finish_placing' : 'place_overlay');
            button.setAttribute('aria-pressed', String(active));
            button.setAttribute('aria-label', title);
            button.title = active ? label('nudge_help') : label('place_idle_hint');
            const caption = button.querySelector('span');
            if (caption) caption.textContent = title;
            form.update?.();
        }

        function syncTextPanel(rebuild = false) {
            if (!enabled || !textPanel?.form || syncingTextPanel) return;
            bindTextWorkspace();
            const selection = selectedTexts();
            const element = selectedText(selection), form = textPanel.form;
            const selectionKey = selection.length > 1 ? JSON.stringify(selection.map(item => [item.uuid, item.name])) : '';
            const next = textPanelForm(element, selection);
            const changedOwner = textPanelOwner !== element;
            if (changedOwner || rebuild || textPanelSelectionKey !== selectionKey) {
                syncingTextPanel = true;
                try {
                    textPanelOwner = element;
                    textPanelSelectionKey = selectionKey;
                    textPanelTarget = element?.uuid || '';
                    form.form_config = (window.LightManagerUI?.prepareForm || (fields => fields))(next);
                    form.buildForm();
                    textPanel.node.querySelector('textarea')?.setAttribute('aria-label', label('content'));
                    if (form.form_data.screenPosition?.options?.type === 'vector')
                        form.form_data.screenPosition.inputs_container?.classList.add('lf-text-screen-axes');
                    syncTextPlacementState();
                    form.updateValues?.({cause: 'setup'});
                    textPanelValues = form.getResult();
                } finally { syncingTextPanel = false; }
                if (changedOwner && element && Modes.render) textPanelWorkspace?.select?.(textPanel);
                textPanelWorkspace?.refreshEditInspector?.();
                if (changedOwner && element && element.scene_text.font?.startsWith('local-')) void loadFont(element.scene_text.font);
                return;
            }
            if (!element) return;
            syncingTextPanel = true;
            try {
                for (const [key, spec] of Object.entries(next)) {
                    if (!Object.hasOwn(spec, 'value') || key === 'tab') continue;
                    const field = form.form_data[key];
                    if (!field || JSON.stringify(normalizeTextPanelValue(field.getValue?.())) === JSON.stringify(spec.value)) continue;
                    field.setValue?.(spec.value);
                }
                form.updateValues?.({cause: 'setup'});
                textPanelValues = form.getResult();
            } finally { syncingTextPanel = false; }
        }

        function normalizeTextPanelValue(value) {
            return typeof value?.toHexString === 'function' ? value.toHexString() : value;
        }

        function scheduleTextPanel() {
            if (!enabled || textPanelRefreshQueued) return;
            textPanelRefreshQueued = true;
            queueMicrotask(() => {
                textPanelRefreshQueued = false;
                syncTextPanel();
            });
        }

        function registerTextPanel() {
            textPanel = new Panel('studio_render_text_properties', {
                name: label('title'), icon: 'title', growable: true, resizable: true, fixed_height: false,
                condition: {project: true, method: () => !!selectedText()
                    && (Modes.render || window.LightManagerUI?.workspace?.isEditInspector?.('studio_render_text_properties'))},
                default_position: {slot: 'right_bar', height: 325, sidebar_index: 1, float_size: [330, 360]},
                mode_positions: {edit: {slot: 'left_bar', attached_to: 'uv', attached_index: 1, sidebar_index: 1},
                    render: {slot: 'right_bar', height: 325, folded: false, sidebar_index: 2,
                    attached_to: Panels.light_properties ? 'light_properties' : '', attached_index: 5}},
                insert_after: 'transform', form: {}
            });
            bindTextWorkspace();
            textPanelListener = textPanel.form.on('change', ({result, changed_keys}) => {
                if (syncingTextPanel || !result || !textPanelOwner || textPanelOwner !== selectedText()) return;
                if (['text', 'effects', 'layout'].includes(result.tab)) textPanelTab = result.tab;
                if (result.editTarget && result.editTarget !== textPanelOwner.uuid && selectedTexts().some(item => item.uuid === result.editTarget)) {
                    textPanelTarget = result.editTarget;
                    syncTextPanel(true);
                    textPanel.form.form_data.editTarget?.node?.querySelector('[tabindex="0"]')?.focus();
                    return;
                }
                const previous = textPanelValues;
                textPanelValues = result;
                const keys = Array.isArray(changed_keys) && changed_keys.length ? changed_keys : Object.keys(result).filter(key =>
                    JSON.stringify(normalizeTextPanelValue(result[key])) !== JSON.stringify(normalizeTextPanelValue(previous[key])));
                const entry = textPanelOwner.textConfig();
                const fields = Object.fromEntries(keys.filter(key => Object.hasOwn(entry, key) ||
                    Object.keys(effectDefaults).some(id => [id, id + 'Size', id + 'Color'].includes(key)))
                    .map(key => [key, result[key]]));
                if (!Object.keys(fields).length) return;
                if (!commitTextEdit(textPanelOwner, textFromForm(entry, fields))) scheduleTextPanel();
            });
            listeners.push(
                Blockbench.addCSS(`
                    #panel_studio_render_text_properties {
                        container: lf-text-inspector / inline-size;
                        min-width: 0;
                        min-height: 0;
                        overflow: auto;
                    }
                    #panel_studio_render_text_properties > .form {
                        display: grid;
                        grid-template-columns: minmax(0, 1fr) 72px 30px;
                        align-content: start;
                        align-items: center;
                        gap: 4px 6px;
                        padding: 8px 10px 12px;
                        min-width: 0;
                    }
                    #panel_studio_render_text_properties > .form > .dialog_bar {
                        grid-column: 1 / -1;
                        min-width: 0;
                        max-width: 100%;
                        margin: 0;
                    }
                    #panel_studio_render_text_properties .form_bar_tab { margin-bottom: 4px; }
                    #panel_studio_render_text_properties .form_bar_text {
                        display: block;
                        padding: 0;
                        margin: 0 0 4px;
                        height: auto !important;
                    }
                    #panel_studio_render_text_properties .form_bar_text > .name_space_left { display: none; }
                    #panel_studio_render_text_properties .form_bar_text textarea {
                        box-sizing: border-box;
                        display: block;
                        width: 100% !important;
                        min-height: 64px;
                        padding: 8px 10px;
                        border: 1px solid var(--color-border);
                        border-radius: var(--lf-radius-control, 8px);
                        background: var(--color-back);
                        color: var(--color-text);
                        font: inherit;
                        line-height: 1.4;
                        resize: vertical;
                    }
                    #panel_studio_render_text_properties :is(button, textarea, [role="button"]):focus-visible {
                        outline: 2px solid var(--color-accent);
                        outline-offset: -2px;
                    }
                    #panel_studio_render_text_properties .lf-dropdown-row { padding-inline: 0 !important; }
                    #panel_studio_render_text_properties .lf-dropdown-label { color: var(--color-subtle_text) !important; }
                    #panel_studio_render_text_properties > .form > :is(.form_bar_font, .form_bar_screenAnchor) { grid-column: 1 / 3; }
                    #panel_studio_render_text_properties > .form > :is(.form_bar_importFont, .form_bar_alignAnchor) { grid-column: 3; }
                    #panel_studio_render_text_properties :is(.form_bar_importFont, .form_bar_alignAnchor) .light_manager_action_button {
                        width: 30px !important;
                        min-width: 30px !important;
                        background: var(--color-button) !important;
                    }
                    #panel_studio_render_text_properties .form_bar_align .horizontal_select_label {
                        display: none;
                    }
                    #panel_studio_render_text_properties .form_bar_align .light_manager_horizontal_select {
                        max-width: 118px;
                        margin-inline-start: auto;
                    }
                    #panel_studio_render_text_properties .form_bar_align .horizontal_select_icon { margin: 0 !important; }
                    #panel_studio_render_text_properties .form_bar_align .horizontal_select_btn { min-height: 28px; }
                    #panel_studio_render_text_properties .form_bar_dialog .light_manager_action_button {
                        color: var(--color-subtle_text) !important;
                        justify-content: flex-start;
                    }
                    #panel_studio_render_text_properties .form_bar_place .light_manager_action_button {
                        width: 100% !important;
                        min-height: 32px;
                    }
                    #panel_studio_render_text_properties .form_bar_place button[aria-pressed="true"] {
                        background: var(--color-accent) !important;
                        color: var(--color-accent_text, var(--color-back)) !important;
                    }
                    #panel_studio_render_text_properties .form_bar_place button[aria-pressed="true"] > .icon { color: inherit !important; }
                    #panel_studio_render_text_properties :is(.form_bar_nudgeHint, .form_bar_local) {
                        margin: 0 0 4px !important;
                    }
                    #panel_studio_render_text_properties :is(.form_bar_nudgeHint, .form_bar_local) > * {
                        font-size: 11px !important;
                        line-height: 1.4 !important;
                        color: var(--color-subtle_text) !important;
                    }
                    #panel_studio_render_text_properties :is(.form_bar_screenPosition, .form_bar_worldPosition, .form_bar_rotation) {
                        flex-direction: column !important;
                        flex-wrap: nowrap !important;
                        align-items: stretch !important;
                        height: auto !important;
                    }
                    #panel_studio_render_text_properties .lf-text-screen-axes {
                        flex-direction: row !important;
                        gap: 8px !important;
                    }
                    #panel_studio_render_text_properties .lf-text-screen-axes > div { flex: 1 1 0; min-width: 0; }
                    #panel_studio_render_text_properties .lf-text-screen-axes input[type="range"] { display: none !important; }
                    #panel_studio_render_text_properties .lf-text-screen-axes .slider_input_combo { min-width: 0 !important; }
                    #panel_studio_render_text_properties .lf-text-screen-axes .numeric_input { flex: 1 1 0 !important; min-width: 0; }
                    #panel_studio_render_text_properties .lf-text-screen-axes input[type="number"],
                    #panel_studio_render_text_properties .lf-text-screen-axes .lf-number-input { min-width: 0 !important; }
                    #panel_studio_render_text_properties :is(.form_bar_letterSpacing, .form_bar_lineSpacing, .form_bar_screenSize, .form_bar_screenMargin) .lf-slider-track {
                        display: none !important;
                    }
                    #panel_studio_render_text_properties :is(.form_bar_letterSpacing, .form_bar_lineSpacing, .form_bar_screenSize, .form_bar_screenMargin) > .tool.widget {
                        display: grid !important;
                        grid-template-columns: minmax(0, 1fr) 58px auto !important;
                        align-items: center;
                        height: 30px !important;
                        min-height: 30px !important;
                        width: 100% !important;
                        margin: 0 !important;
                        padding-inline: 0 !important;
                    }
                    #panel_studio_render_text_properties :is(.form_bar_letterSpacing, .form_bar_lineSpacing, .form_bar_screenSize, .form_bar_screenMargin) .slider_input_combo {
                        grid-area: 1 / 2 !important;
                        justify-content: flex-end;
                        min-width: 0 !important;
                        width: 100% !important;
                        margin: 0 !important;
                    }
                    #panel_studio_render_text_properties :is(.form_bar_letterSpacing, .form_bar_lineSpacing, .form_bar_screenSize, .form_bar_screenMargin) .numeric_input {
                        flex: 1 1 0 !important;
                        min-width: 0 !important;
                    }
                    #panel_studio_render_text_properties :is(.form_bar_letterSpacing, .form_bar_lineSpacing, .form_bar_screenSize, .form_bar_screenMargin) .combo_slider_label {
                        grid-area: 1 / 1 !important;
                        width: auto !important;
                        min-width: 0 !important;
                        white-space: normal !important;
                        line-height: 1.2;
                    }
                    #panel_studio_render_text_properties :is(.form_bar_letterSpacing, .form_bar_lineSpacing, .form_bar_screenSize, .form_bar_screenMargin) .lf-slider-reset {
                        grid-area: 1 / 3 !important;
                    }
                    #panel_studio_render_text_properties :is(.lf-text-screen-axes, .form_bar_letterSpacing, .form_bar_lineSpacing, .form_bar_screenSize, .form_bar_screenMargin) .lf-number-input {
                        background: var(--color-back) !important;
                        border: 1px solid var(--color-border) !important;
                        border-radius: var(--lf-radius-control, 8px);
                    }
                    @container lf-text-inspector (min-width: 235px) {
                        #panel_studio_render_text_properties > .form > .form_bar_color { grid-column: 1; }
                        #panel_studio_render_text_properties > .form > .form_bar_align { grid-column: 2 / 4; }
                        #panel_studio_render_text_properties .form_bar_align .light_manager_horizontal_select { width: 108px !important; }
                    }
                `),
                Blockbench.on('update_selection finished_edit undo redo select_project unselect_project close_project select_mode', scheduleTextPanel),
                Blockbench.on('plugin_loaded', plugin => { if (plugin?.id === 'light_manager') syncTextPanel(true); })
            );
            void indexLocalFonts().then(() => syncTextPanel(true)).catch(() => {});
            syncTextPanel(true);
        }

        function createTextFromPanel() {
            if (!canCreate() || Undo.current_save) return;
            const layer = normalize({id: guid(), text: label('default_text')});
            Undo.initEdit({outliner: true, elements: [], selection: true});
            const element = addElement(layer, getCurrentGroup() || 'root');
            unselectAll();
            element.select();
            Undo.finishEdit(label('add'), {outliner: true, elements: [element], selection: true});
            textPanelTab = 'text';
            syncTextPanel(true);
            if (Modes.render) {
                textPanelWorkspace?.select?.(textPanel);
                (textPanel?.getHostPanel?.() || textPanel)?.fold?.(false);
            } else textPanelWorkspace?.refreshEditInspector?.();
            scheduleRefresh();
            requestAnimationFrame(() => {
                if (selectedText() !== element) return;
                const input = textPanel?.node.querySelector('textarea');
                input?.focus();
                input?.select();
            });
        }

        function registerElement() {
            class SceneTextElement extends OutlinerElement {
                constructor(data, uuid) {
                    super(data, uuid);
                    for (const property of Object.values(SceneTextElement.properties)) property.reset(this);
                    this.extend(data || {});
                }

                get origin() { return this.position; }
                get icon() { return modeIcons[this.scene_text.mode] || 'title'; }
                get movable() { return enabled && this.scene_text.mode !== 'overlay'; }
                get rotatable() { return enabled && this.scene_text.mode === 'plane'; }
                get resizable() { return this.movable; }

                // Blockbench's Resize gizmo snapshots size() and passes cumulative world-space
                // deltas. The Transform size sliders pass a modifier of the current dimension.
                size() {
                    const [width, height] = sceneTextWorldDimensions(this);
                    return [width * this.scale[0], height * this.scale[1], 0];
                }

                getSize(axis) { return this.size()[axis]; }

                resize(value, axis, negative = false) {
                    if (!this.resizable || (axis !== 0 && axis !== 1)) return;
                    const dimension = sceneTextWorldDimensions(this)[axis];
                    if (!(dimension > 0)) return;
                    const size = typeof value === 'function'
                        ? value(this.getSize(axis))
                        : (this.temp_data?.old_size?.[axis] ?? this.getSize(axis)) + value * (negative ? -1 : 1);
                    this.scale[axis] = sceneTextScale(size / dimension);
                    this.preview_controller.updateGeometry(this);
                }

                getWorldCenter() { return this.mesh.getWorldPosition(new THREE.Vector3()); }

                getTypeBehavior(key) {
                    if (key === 'movable') return this.movable;
                    if (key === 'rotatable') return this.rotatable;
                    if (key === 'resizable') return this.resizable;
                    return super.getTypeBehavior(key);
                }

                extend(data) {
                    for (const property of Object.values(SceneTextElement.properties)) property.merge(this, data);
                    this.scale = [sceneTextScale(this.scale?.[0]), sceneTextScale(this.scale?.[1]), 1];
                    this.applyText(normalize({...this.scene_text, id: this.uuid, worldPosition: this.position, rotation: this.rotation}));
                    this.sanitizeName();
                    return this;
                }

                applyText({id, worldPosition, rotation, ...appearance}) {
                    this.position = worldPosition;
                    this.rotation = rotation;
                    this.scene_text = appearance;
                }

                textConfig() {
                    return normalize({...this.scene_text, id: this.uuid, worldPosition: this.position, rotation: this.rotation});
                }

                static behavior = {unique_name: true, movable: true, rotatable: true, resizable: true, parent_types: ['root', 'group', 'armature_bone']};
            }

            ElementType = SceneTextElement;
            Object.assign(ElementType.prototype, {
                title: label('title'), type: elementType, needsUniqueName: true,
                name_regex: () => Format.node_name_regex ?? 'a-zA-Z0-9_',
                buttons: [Outliner.buttons.locked, Outliner.buttons.visibility],
                menu: new Menu(['studio_render_edit_scene_text', '_', ...Outliner.control_menu_group, '_', 'rename', 'delete'])
            });
            for (const [name, type, value] of [
                ['name', 'string', label('title')], ['position', 'vector', [0, 12, 0]], ['rotation', 'vector', [0, 0, 0]],
                ['scale', 'vector', [1, 1, 1]], ['visibility', 'boolean', true], ['scene_text', 'object', {}]
            ]) new Property(ElementType, type, name, {default: value});

            controller = new NodePreviewController(ElementType, {
                setup(element) {
                    NodePreviewController.prototype.setup.call(this, element);
                    const node = element.mesh;
                    // The native picker queries element roots without recursing.
                    node.geometry = new THREE.BufferGeometry();
                    node.raycast = (raycaster, intersections) => {
                        if (Modes.paint) return;
                        for (let parent = node; parent; parent = parent.parent) if (!parent.visible) return;
                        node.userData.sceneTextRenderable?.raycast(raycaster, intersections);
                    };
                    this.updateGeometry(element);
                },
                updateTransform(element) {
                    NodePreviewController.prototype.updateTransform.call(this, element);
                    if (element.scene_text.mode !== 'plane') element.mesh.rotation.set(0, 0, 0);
                },
                updateGeometry(element) {
                    syncRenderable(element);
                    scheduleRefresh();
                },
                updateVisibility(element) {
                    NodePreviewController.prototype.updateVisibility.call(this, element);
                    scheduleRefresh();
                },
                remove(element) {
                    releaseRenderable(element.mesh);
                    rasters.delete(element.uuid);
                    NodePreviewController.prototype.remove.call(this, element);
                    scheduleRefresh();
                }
            });
            // Existing projects keep their Outliner records when the plugin reloads.
            for (const project of ModelProject.all) {
                for (const element of textElements(project)) {
                    if (!Array.isArray(element.scale)) ElementType.properties.scale.reset(element);
                    Object.setPrototypeOf(element, ElementType.prototype);
                }
            }
            OutlinerElement.registerType(ElementType, elementType);
        }

        function register() {
            enabled = true;
            if (typeof ResizeObserver === 'function') observer = new ResizeObserver(refreshOverlay);
            legacyProperty = new Property(ModelProject, 'string', elementType, {default: '', export: false});
            registerElement();
            if (typeof registerOverlayTools === 'function') registerOverlayTools();
            registerTextPanel();
            createAction = new Action('studio_render_scene_text', {
                name: 'studio_render.text.add', description: 'studio_render.text.description', icon: 'title', category: 'edit',
                condition: canCreate, click: createTextFromPanel
            });
            editAction = new Action('studio_render_edit_scene_text', {
                name: 'studio_render.text.advanced_dialog', icon: 'edit', category: 'edit',
                condition: () => canEdit() && !!selectedText() && !selectedText().locked,
                click() { const element = selectedText(); if (element) void edit(getActiveProject(), element); }
            });
            libraryAction = new Action('studio_render_font_library', {
                name: 'studio_render.text.font_library', description: 'studio_render.text.font_library_desc',
                icon: 'font_download', category: 'tools', click: () => void openFontLibrary()
            });
            MenuBar.addAction(libraryAction, MenuBar.menus.filter ? 'filter' : 'tools');
            standaloneEntry = {id: 'studio_render_scene_text_standalone', name: createAction.name, icon: createAction.icon,
                condition: () => !BarItems.light_manager_add_light_menu && canCreate(), click: createAction.click};
            BarItems.add_element?.side_menu?.addAction(standaloneEntry);
            listeners.push(
                Blockbench.on('select_project', ({project} = {}) => activateProject(project)),
                Blockbench.on('unselect_project close_project', ({project} = {}) => {
                    if (project && previewProject !== project) return;
                    releaseProjectText(previewProject);
                    previewProject = null;
                    rasters.clear();
                    closeDialog();
                    refreshOverlay();
                }),
                Blockbench.on('update_interface studio_render_frame_visibility', refreshOverlay),
                Blockbench.on('finished_edit undo redo', () => {
                    if (overlays.size || linkedTexts.size) scheduleRefresh();
                }),
                window.Codecs?.project?.on?.('parsed', () => activateProject())
            );
            activateProject();
            window.LightflowSceneText = linkedTextBridge;
            Blockbench.dispatchEvent('lightflow_scene_text_bridge_changed');
        }

        function dispose() {
            enabled = false;
            generation++;
            if (window.LightflowSceneText === linkedTextBridge) {
                delete window.LightflowSceneText;
                Blockbench.dispatchEvent('lightflow_scene_text_bridge_changed');
            }
            for (const linked of linkedTexts) releaseRenderable(linked.node);
            linkedTexts.clear();
            closeDialog();
            if (typeof disposeOverlayTools === 'function') disposeOverlayTools();
            textPanelListener?.delete?.();
            if (textPanel) {
                textPanelWorkspace?.unregister?.(textPanel);
                textPanel.delete?.();
            }
            textPanel = textPanelOwner = textPanelWorkspace = null;
            BarItems.add_element?.side_menu?.removeAction(standaloneEntry);
            createAction?.delete();
            editAction?.delete();
            libraryAction?.delete();
            legacyProperty?.delete();
            listeners.splice(0).forEach(listener => listener?.delete?.());
            observer?.disconnect();
            observer = null;
            overlays.forEach(canvas => canvas.remove());
            overlays.clear();
            for (const project of ModelProject.all) releaseProjectText(project);
            rasters.clear();
            fonts.forEach(font => document.fonts.delete(font.face));
            fonts.clear();
            localFonts.clear();
            loads.clear();
            database?.then(db => db.close(), () => {});
            database = null;
            previewProject = null;
            window.LightflowRequestPreviewRender?.({cause: 'studio_scene_text_unload'});
        }

        return {register, dispose, refreshOverlay, async prepare(project) {
            if (!enabled) return [];
            const entries = textElements(project);
            const fontIds = new Set(entries.map(element => element.scene_text.font));
            for (const linked of linkedTexts) {
                if (linked.project === project) fontIds.add(linked.entry.font);
            }
            await Promise.all([...fontIds].map(loadFont));
            return enabled ? overlayLayers(project) : [];
        }, composite(canvas, layers) {
            if (layers.length) drawOverlay(canvas.getContext('2d'), canvas.width, canvas.height, layers);
        }};
    }

    const sceneText = createSceneText();

    function getActiveProject() {
        return typeof Project !== 'undefined' ? Project : null;
    }

    function registerCameraPresetProjectProperty() {
        if (cameraPresetsProjectProperty || typeof Property === 'undefined') return cameraPresetsProjectProperty;
        const project = getActiveProject();
        const projectClass = typeof ModelProject !== 'undefined'
            ? ModelProject
            : (project?.constructor && project.constructor !== Object ? project.constructor : null);
        if (!projectClass) return null;
        cameraPresetsProjectProperty = new Property(projectClass, 'string', PROJECT_CAMERA_PRESETS_PROPERTY, {
            default: '',
            exposed: true
        });
        return cameraPresetsProjectProperty;
    }

    function hydrateCameraPresetProject(project, model) {
        if (!project) return;
        if (
            (!project[PROJECT_CAMERA_PRESETS_PROPERTY] || !String(project[PROJECT_CAMERA_PRESETS_PROPERTY]).trim()) &&
            typeof model?.[PROJECT_CAMERA_PRESETS_PROPERTY] === 'string'
        ) {
            project[PROJECT_CAMERA_PRESETS_PROPERTY] = model[PROJECT_CAMERA_PRESETS_PROPERTY];
        }
    }

    function getProjectCameraPresetDocument(project = getActiveProject()) {
        const empty = {
            version: CAMERA_PRESET_SCHEMA_VERSION,
            presets: [],
            active_frame: null
        };
        if (!project) return empty;
        try {
            const raw = project[PROJECT_CAMERA_PRESETS_PROPERTY];
            if (!raw || !String(raw).trim()) return empty;
            const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
            const entries = Array.isArray(parsed) ? parsed : parsed?.presets;
            return {
                version: CAMERA_PRESET_SCHEMA_VERSION,
                presets: Array.isArray(entries) ? entries.map(normalizeCameraPreset).filter(Boolean) : [],
                active_frame: parsed?.active_frame ? normalizeFrameState(parsed.active_frame) : null
            };
        } catch (error) {
            warnStudioRenderOnce('camera-preset-document', '[Studio Render] Camera preset data is invalid; using an empty document.', error);
            return empty;
        }
    }

    function getProjectCameraPresets(project = getActiveProject()) {
        return getProjectCameraPresetDocument(project).presets;
    }

    function isBBModelProject(project = getActiveProject()) {
        if (!project) return false;
        const savePath = typeof project.save_path === 'string' ? project.save_path.toLowerCase() : '';
        return savePath.endsWith('.bbmodel') || project.format?.id === 'free' || window.Format?.id === 'free';
    }

    function saveProjectCameraPresetDocument(document, project = getActiveProject(), options = {}) {
        if (!project) return false;
        registerCameraPresetProjectProperty();
        project[PROJECT_CAMERA_PRESETS_PROPERTY] = JSON.stringify({
            version: CAMERA_PRESET_SCHEMA_VERSION,
            presets: (Array.isArray(document?.presets) ? document.presets : []).map(normalizeCameraPreset).filter(Boolean),
            active_frame: document?.active_frame ? normalizeFrameState(document.active_frame) : null
        });
        if (typeof project.saved === 'boolean') project.saved = false;
        if (options.warn !== false && !isBBModelProject(project) && !cameraPresetPersistenceWarningShown) {
            cameraPresetPersistenceWarningShown = true;
            Blockbench.showQuickMessage(translate('studio_render.message.preset_temporary'), 4200);
        }
        return true;
    }

    function saveProjectCameraPresets(presets, project = getActiveProject()) {
        const document = getProjectCameraPresetDocument(project);
        document.presets = Array.isArray(presets) ? presets : [];
        return saveProjectCameraPresetDocument(document, project);
    }

    function getProjectFrameState(project = getActiveProject()) {
        return getProjectCameraPresetDocument(project).active_frame;
    }

    function saveProjectFrameState(frame, project = getActiveProject()) {
        if (!project || !frame) return false;
        const document = getProjectCameraPresetDocument(project);
        document.active_frame = normalizeFrameState(frame);
        return saveProjectCameraPresetDocument(document, project, { warn: false });
    }

    function getCameraPresetOptions() {
        const options = {
            '': 'studio_render.option.camera_preset.none'
        };
        getProjectCameraPresets().forEach(preset => {
            options[preset.id] = preset.name;
        });
        return options;
    }

    function getCameraPresetById(id) {
        if (!id) return null;
        return getProjectCameraPresets().find(preset => preset.id === id) || null;
    }

    function getEffectiveCameraForPreset(preview, settings) {
        const source = preview?.isOrtho ? preview.camOrtho : preview?.camPers;
        if (!source) return null;
        const camera = source.clone?.() || source;
        if (Number.isFinite(settings?.zoom) && settings.zoom > 0) {
            if (preview.isOrtho) {
                camera.zoom = Math.max(0.01, settings.zoom / 100);
            } else if (typeof camera.setFocalLength === 'function') {
                camera.setFocalLength(settings.zoom);
            }
        }
        camera.updateProjectionMatrix?.();
        return camera;
    }

    function captureCameraPreset(name, preview = getPreview(), settings = currentSettings, existing = null, options = {}) {
        if (!preview) return null;
        const normalizedSettings = normalizeForm(settings);
        const camera = getEffectiveCameraForPreset(preview, normalizedSettings);
        if (!camera) return null;
        const width = Math.max(1, preview.width || preview.node?.clientWidth || 1);
        const height = Math.max(1, preview.height || preview.node?.clientHeight || 1);
        const frame = StudioRenderFrame.preview === preview && StudioRenderFrame.state
            ? StudioRenderFrame.state
            : StudioRenderFrame.getState(preview, normalizedSettings);
        const filmWidth = typeof camera.getFilmWidth === 'function' ? camera.getFilmWidth() : 35;
        const projectionShift = getCameraProjectionShift(camera);
        const now = Date.now();
        return normalizeCameraPreset({
            id: existing?.id || createCameraPresetId(),
            name,
            created_at: existing?.created_at || now,
            updated_at: now,
            camera: {
                projection: preview.isOrtho ? 'orthographic' : 'perspective',
                position: camera.position?.toArray?.() || [0, 0, 0],
                quaternion: camera.quaternion?.toArray?.() || [0, 0, 0, 1],
                up: camera.up?.toArray?.() || [0, 1, 0],
                target: preview.controls?.target?.toArray?.() || [0, 0, 0],
                controls_unlinked: !!preview.controls?.unlinked,
                exact_projection: options.exact_projection === true || existing?.camera?.exact_projection === true,
                near: camera.near,
                far: camera.far,
                reference_aspect: width / height,
                fov: camera.fov,
                zoom: camera.zoom,
                film_gauge: camera.filmGauge,
                lens_shift_x: filmWidth ? toNumber(camera.filmOffset, 0) / filmWidth : 0,
                projection_shift_x: projectionShift.x,
                projection_shift_y: projectionShift.y,
                focus: camera.focus,
                layers_mask: camera.layers?.mask,
                ortho_world_height: preview.isOrtho
                    ? (height / 40) / Math.max(0.0001, camera.zoom)
                    : 1
            },
            frame,
            output: {
                resolution_preset: normalizedSettings.resolution_preset,
                resolution: normalizedSettings.resolution.slice(),
                output_scale: normalizedSettings.output_scale,
                capture_area: normalizedSettings.capture_area,
                match_frame_ratio: normalizedSettings.match_frame_ratio
            }
        });
    }

    function adaptCameraPresetFrame(preset, targetAspect) {
        const frame = normalizeFrameState(preset.frame);
        const referenceAspect = Math.max(0.0001, preset.camera.reference_aspect);
        const aspectRatio = referenceAspect / Math.max(0.0001, targetAspect);
        const left = 2 * frame.x - 1;
        const right = 2 * (frame.x + frame.width) - 1;
        const top = 1 - 2 * frame.y;
        const bottom = 1 - 2 * (frame.y + frame.height);
        const extent = Math.max(
            Math.abs(aspectRatio * left),
            Math.abs(aspectRatio * right),
            Math.abs(top),
            Math.abs(bottom),
            0.0001
        );
        const scale = Math.min(1, 0.999 / extent);
        return {
            scale,
            frame: normalizeFrameState({
                x: (1 + scale * aspectRatio * left) / 2,
                y: (1 - scale * top) / 2,
                width: scale * aspectRatio * frame.width,
                height: scale * frame.height
            })
        };
    }

    function releaseStudioCameraPreset(preview, options = {}) {
        if (!preview) return false;
        const wasStudioPreset = (
            studioCameraPresetPreviews.has(preview) ||
            (!!currentSettings.camera_preset_id && preview === getPreview())
        );
        if (!wasStudioPreset && !options.force) return false;

        studioCameraPresetPreviews.delete(preview);
        cameraNavigationIntent.delete(preview);
        cameraNavigationStarts.delete(preview);
        const controls = preview.controls;
        const activeCamera = preview.camera;
        if (controls) {
            controls.unlinked = false;
            controls.enabled = true;
            controls.enableRotate = true;
            controls.object = activeCamera;
        }

        [preview.camPers, preview.camOrtho].forEach(camera => {
            if (!camera) return;
            clearCameraViewOffset(camera);
            camera.up?.set?.(0, 1, 0);
            if ('filmOffset' in camera) camera.filmOffset = 0;
            camera.updateProjectionMatrix?.();
        });

        const nativeFov = Number(
            typeof Settings !== 'undefined' && typeof Settings.get === 'function'
                ? Settings.get('fov')
                : window.settings?.fov?.value
        );
        const projectFov = Number(getActiveProject()?.lightflow_viewport_fov);
        const defaultFov = Number.isFinite(projectFov) && projectFov > 0
            ? clamp(projectFov, 1, 179)
            : nativeFov;

        if (options.loadDefault && typeof DefaultCameraPresets !== 'undefined' && DefaultCameraPresets[0]) {
            preview.setProjectionMode?.(false);
            preview.loadAnglePreset?.(DefaultCameraPresets[0]);
        } else if (activeCamera && controls?.target) {
            activeCamera.lookAt?.(controls.target);
            activeCamera.updateMatrixWorld?.(true);
        }
        if (Number.isFinite(defaultFov) && defaultFov > 0) {
            if (typeof preview.setFOV === 'function') {
                preview.setFOV(defaultFov);
            } else if (preview.camPers) {
                preview.camPers.fov = defaultFov;
                preview.camPers.updateProjectionMatrix?.();
            }
        }

        currentSettings.camera_preset_id = '';
        saveSettings(currentSettings);
        refreshCameraPresetForms();
        return true;
    }

    function resetStudioCameraPresetsForProjectChange() {
        const previews = typeof Preview !== 'undefined' && Array.isArray(Preview.all)
            ? Preview.all
            : [];
        const activePreview = getPreview();
        if (activePreview && !previews.includes(activePreview)) previews.push(activePreview);
        previews.forEach(preview => {
            if (
                studioCameraPresetPreviews.has(preview) ||
                (!!currentSettings.camera_preset_id && preview === activePreview)
            ) {
                releaseStudioCameraPreset(preview, { force: true, loadDefault: true });
            }
        });
    }

    function bindStudioCameraNavigation(preview) {
        if (!preview?.node || cameraNavigationBindings.has(preview)) return;
        const beginNavigation = event => {
            if (!studioCameraPresetPreviews.has(preview)) return;
            // Toolbar overlays live inside preview.node as well, but clicking
            // them must not count as camera navigation.
            if (event.target !== preview.canvas) return;
            if (event.target?.closest?.('#studio_render_frame')) return;
            cameraNavigationIntent.add(preview);
            if (event.type === 'wheel') {
                releaseStudioCameraPreset(preview);
                return;
            }
            const point = event.touches?.[0] || event;
            cameraNavigationStarts.set(preview, {
                x: Number(point.clientX) || 0,
                y: Number(point.clientY) || 0
            });
        };
        preview.node.addEventListener('pointerdown', beginNavigation, true);
        preview.node.addEventListener('touchstart', beginNavigation, true);
        preview.node.addEventListener('wheel', beginNavigation, { capture: true, passive: true });
        cameraNavigationBindings.set(preview, () => {
            preview.node?.removeEventListener?.('pointerdown', beginNavigation, true);
            preview.node?.removeEventListener?.('touchstart', beginNavigation, true);
            preview.node?.removeEventListener?.('wheel', beginNavigation, true);
        });
    }

    function bindStudioCameraNavigationPreviews() {
        const previews = typeof Preview !== 'undefined' && Array.isArray(Preview.all)
            ? Preview.all
            : [];
        previews.forEach(bindStudioCameraNavigation);
        bindStudioCameraNavigation(getPreview());
    }

    function applyCameraPreset(id, options = {}) {
        const preset = typeof id === 'object' ? normalizeCameraPreset(id) : getCameraPresetById(id);
        const preview = options.preview || getPreview();
        if (!preset || !preview) return false;
        const width = Math.max(1, preview.width || preview.node?.clientWidth || 1);
        const height = Math.max(1, preview.height || preview.node?.clientHeight || 1);
        const targetAspect = width / height;
        const adaptsRenderFrame = preset.output.capture_area === 'frame';
        const adapted = adaptsRenderFrame
            ? adaptCameraPresetFrame(preset, targetAspect)
            : { scale: 1, frame: normalizeFrameState(preset.frame) };
        const isOrtho = preset.camera.projection === 'orthographic';
        const hasExactProjectionShift = !isOrtho && preset.camera.exact_projection === true && (
            Number.isFinite(preset.camera.projection_shift_x) ||
            Number.isFinite(preset.camera.projection_shift_y)
        );
        // Keep off-axis rays invariant when the saved render frame is fitted to a new viewport aspect.
        const projectionShiftScaleX = adaptsRenderFrame
            ? adapted.scale * preset.camera.reference_aspect / Math.max(0.0001, targetAspect)
            : 1;
        const projectionShiftScaleY = adaptsRenderFrame ? adapted.scale : 1;
        const exactProjectionShiftX = (Number(preset.camera.projection_shift_x) || 0) * projectionShiftScaleX;
        const exactProjectionShiftY = (Number(preset.camera.projection_shift_y) || 0) * projectionShiftScaleY;

        preview.setProjectionMode?.(isOrtho);
        const camera = isOrtho ? preview.camOrtho : preview.camPers;
        if (!camera) return false;
        clearCameraViewOffset(camera);
        camera.position.fromArray(preset.camera.position);
        camera.quaternion.fromArray(preset.camera.quaternion);
        camera.up?.fromArray?.(preset.camera.up);
        if (camera.layers) camera.layers.mask = preset.camera.layers_mask;
        camera.near = preset.camera.near;
        camera.far = preset.camera.far;
        camera.focus = preset.camera.focus;

        if (isOrtho) {
            camera.left = -width / 80;
            camera.right = width / 80;
            camera.top = height / 80;
            camera.bottom = -height / 80;
            const fullWorldHeight = preset.camera.ortho_world_height / adapted.scale;
            camera.zoom = Math.max(0.0001, (camera.top - camera.bottom) / fullWorldHeight);
        } else {
            camera.aspect = targetAspect;
            camera.zoom = preset.camera.zoom;
            const tangent = Math.tan(THREE.MathUtils.degToRad(preset.camera.fov) / 2) / adapted.scale;
            camera.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(tangent)), 0.01, 179);
            camera.filmGauge = preset.camera.film_gauge;
            const filmWidth = typeof camera.getFilmWidth === 'function' ? camera.getFilmWidth() : camera.filmGauge;
            camera.filmOffset = hasExactProjectionShift ? 0 : preset.camera.lens_shift_x * filmWidth;
        }

        if (preview.controls?.target) preview.controls.target.fromArray(preset.camera.target);
        if (preview.controls) preview.controls.unlinked = preset.camera.controls_unlinked;
        studioCameraPresetPreviews.add(preview);
        bindStudioCameraNavigation(preview);
        camera.updateProjectionMatrix?.();
        if (hasExactProjectionShift) {
            applyCameraProjectionShift(
                camera,
                width,
                height,
                exactProjectionShiftX,
                exactProjectionShiftY
            );
        }
        camera.updateMatrixWorld?.(true);
        preview.controls?.update?.();
        camera.position.fromArray(preset.camera.position);
        camera.quaternion.fromArray(preset.camera.quaternion);
        if (hasExactProjectionShift) {
            applyCameraProjectionShift(
                camera,
                width,
                height,
                exactProjectionShiftX,
                exactProjectionShiftY
            );
        }
        camera.updateMatrixWorld?.(true);

        if (options.transient !== true) {
            currentSettings = normalizeForm({
                ...currentSettings,
                ...preset.output,
                resolution: preset.output.resolution.slice(),
                camera_preset_id: preset.id,
                angle_preset: 'view',
                zoom: null
            });
            saveSettings(currentSettings);
            StudioRenderFrame.setState(adapted.frame, preview, currentSettings);
            if (currentSettings.capture_area === 'frame') {
                StudioRenderFrame.show(preview, currentSettings);
            } else {
                StudioRenderFrame.remove(false);
            }
        }
        renderPreviewWithExactCameraPose(preview);
        if (options.transient !== true) {
            syncFrameAction();
            refreshSceneComposerPreviews();
        }
        if (options.notify !== false) {
            Blockbench.showQuickMessage(translate('studio_render.message.preset_applied') + ': ' + preset.name);
        }
        return true;
    }

    function fitFrameOutputResolution(settings, previous, frameRect) {
        if (settings.capture_area !== 'frame' || settings.angle_preset !== 'view' || !settings.match_frame_ratio ||
            !frameRect || !(frameRect.width > 1 && frameRect.height > 1)) return settings;
        const ratio = frameRect.width / frameRect.height;
        let [width, height] = settings.resolution;
        const custom = settings.resolution_preset === 'custom';
        const widthChanged = width !== previous?.resolution?.[0];
        const heightChanged = height !== previous?.resolution?.[1];
        if (custom && heightChanged && !widthChanged) width = height * ratio;
        else if (custom && widthChanged) height = width / ratio;
        else {
            // Resolution presets control detail, while the frame owns shape.
            const edge = Math.max(width, height);
            width = ratio >= 1 ? edge : edge * ratio;
            height = width / ratio;
        }
        const scale = Math.min(1, MAX_OUTPUT_DIMENSION / Math.max(width, height));
        return {...settings, resolution:[roundDimension(width * scale), roundDimension(height * scale)]};
    }

    function normalizeFrameForm(form, previous = currentSettings) {
        const settings = normalizeForm(form);
        // Studio's frame is a crop, never an anisotropic resize. Migrate saved
        // Match Frame=false settings too; other frame workflows own their sizes.
        if (settings.capture_area === 'frame' && settings.angle_preset === 'view' &&
            !frameWorkflows.has(StudioRenderFrame.stateOwner)) settings.match_frame_ratio = true;
        const rect = StudioRenderFrame.node && !frameWorkflows.has(StudioRenderFrame.stateOwner) ? StudioRenderFrame.getPixelRect() : null;
        return fitFrameOutputResolution(settings, previous, rect);
    }

    function normalizeForm(form) {
        const settings = Object.assign({}, DEFAULT_SETTINGS, form || {});
        delete settings._studio_workflow_tab;
        delete settings._studio_summary;
        Object.keys(settings).filter(key => key.startsWith('_studio_') || key.startsWith('studio_section')).forEach(key => delete settings[key]);
        settings.camera_preset_id = typeof settings.camera_preset_id === 'string' ? settings.camera_preset_id : '';
        if (!Array.isArray(settings.resolution)) {
            settings.resolution = DEFAULT_SETTINGS.resolution.slice();
        }
        const preset = RESOLUTION_PRESETS[settings.resolution_preset] || RESOLUTION_PRESETS.custom;
        if (settings.resolution_preset !== 'custom') {
            settings.resolution = preset.slice();
        } else {
            settings.resolution = [
                roundDimension(settings.resolution[0]),
                roundDimension(settings.resolution[1])
            ];
        }
        settings.output_scale = clamp(toNumber(settings.output_scale, 1), 0.1, 8);
        settings.samples = String(settings.samples || '4');
        settings.tile_size = String(settings.tile_size || 'auto');
        settings.match_frame_ratio = !!settings.match_frame_ratio;
        settings.shading = !!settings.shading;
        settings.show_gizmos = !!settings.show_gizmos;
        settings.show_tile_grid = !!settings.show_tile_grid;
        settings.frame_lock_aspect = settings.frame_lock_aspect !== false;
        settings.frame_guides = !!settings.frame_guides;
        settings.show_advanced = !!settings.show_advanced;
        settings.bloom_enabled = !!settings.bloom_enabled;
        settings.bloom_threshold = clamp(toNumber(settings.bloom_threshold, DEFAULT_SETTINGS.bloom_threshold), 0, 4);
        settings.bloom_soft_knee = clamp(toNumber(settings.bloom_soft_knee, DEFAULT_SETTINGS.bloom_soft_knee), 0, 1);
        settings.bloom_strength = clamp(toNumber(settings.bloom_strength, DEFAULT_SETTINGS.bloom_strength), 0, 3);
        settings.bloom_core_strength = clamp(toNumber(settings.bloom_core_strength, DEFAULT_SETTINGS.bloom_core_strength), 0, 2);
        settings.bloom_core_radius = clamp(toNumber(settings.bloom_core_radius, DEFAULT_SETTINGS.bloom_core_radius), 0.25, 12);
        settings.bloom_halo_strength = clamp(toNumber(settings.bloom_halo_strength, DEFAULT_SETTINGS.bloom_halo_strength), 0, 2);
        settings.bloom_radius = clamp(toNumber(settings.bloom_radius, DEFAULT_SETTINGS.bloom_radius), 1, 128);
        settings.rendercraft_halo_radius = clamp(toNumber(settings.rendercraft_halo_radius, DEFAULT_SETTINGS.rendercraft_halo_radius), 0, 8);
        settings.rendercraft_halo_softness = clamp(toNumber(settings.rendercraft_halo_softness, 1), 0.25, 4);
        settings.bloom_hdr_strength = clamp(toNumber(settings.bloom_hdr_strength, DEFAULT_SETTINGS.bloom_hdr_strength), 0, 4);
        settings.bloom_emissive_strength = clamp(toNumber(settings.bloom_emissive_strength, DEFAULT_SETTINGS.bloom_emissive_strength), 0, 8);
        settings.bloom_occlusion = settings.bloom_occlusion !== false;
        settings.bloom_pipeline_revision = 3;
        settings.viewport_bloom_enabled = settings.viewport_bloom_enabled !== false;
        settings.viewport_bloom_fps = clamp(toNumber(settings.viewport_bloom_fps, 0), 0, 144);
        settings.viewport_bloom_quality = VIEWPORT_BLOOM_PROFILES[settings.viewport_bloom_quality]
            ? settings.viewport_bloom_quality
            : 'adaptive';
        settings.viewport_composer_revision = 3;
        settings.color_grading_enabled = !!settings.color_grading_enabled;
        settings.exposure = clamp(toNumber(settings.exposure, 1), 0.1, 4);
        settings.contrast = clamp(toNumber(settings.contrast, 1), 0, 3);
        settings.saturation = clamp(toNumber(settings.saturation, 1), 0, 3);
        settings.temperature = clamp(toNumber(settings.temperature, 0), -1, 1);
        settings.tint = clamp(toNumber(settings.tint, 0), -1, 1);
        settings.vignette = clamp(toNumber(settings.vignette, 0), 0, 1);
        settings.zoom = settings.zoom === null || settings.zoom === undefined || settings.zoom === ''
            ? null
            : toNumber(settings.zoom, DEFAULT_ZOOM);
        settings.file_name = String(settings.file_name || DEFAULT_SETTINGS.file_name).trim() || DEFAULT_SETTINGS.file_name;
        delete settings.camera_preset_tools;
        delete settings.camera_preset_apply;
        delete settings.camera_preset_manage;
        delete settings.camera_preset_create;
        delete settings.camera_preset_update;
        delete settings.camera_preset_rename;
        delete settings.camera_preset_delete;
        delete settings.frame_edit;
        delete settings.frame_reset;
        delete settings.gpu_status;
        return settings;
    }

    function getEnvironmentBloomProfile(sourceSettings) {
        const getter = window.LightflowEnvironment?.getBloomSettings;
        if (typeof getter !== 'function') return null;
        try {
            const profile = getter.call(window.LightflowEnvironment, {
                studioBloomEnabled: !!sourceSettings?.bloom_enabled
            });
            return profile && typeof profile === 'object' ? profile : null;
        } catch (error) {
            warnStudioRenderOnce(
                'environment_bloom_profile',
                '[Studio Render] Lightflow Environment Bloom settings could not be read.',
                error
            );
            return null;
        }
    }

    function resolveBloomSettings(sourceSettings) {
        const resolved = Object.assign({}, DEFAULT_SETTINGS, sourceSettings || {});
        delete resolved.bloomProfileSources;
        const profile = getEnvironmentBloomProfile(resolved);
        /*
         * Studio Render owns the master switch. Environment contributes its
         * live profile only while its own Bloom is enabled. Keep both profiles:
         * replacing the scene profile truncates authored geometry's broad halos.
         */
        if (profile?.enabled === true) {
            const geometrySettings = { ...resolved };
            const assignAlias = (targetKey, aliases) => {
                const key = aliases.find(alias => profile[alias] !== undefined);
                if (key !== undefined) resolved[targetKey] = profile[key];
            };
            assignAlias('bloom_threshold', ['bloom_threshold', 'threshold']);
            assignAlias('bloom_soft_knee', ['bloom_soft_knee', 'soft_knee', 'softKnee']);
            assignAlias('bloom_strength', ['bloom_strength', 'strength']);
            assignAlias('bloom_core_strength', ['bloom_core_strength', 'core_strength', 'coreStrength']);
            assignAlias('bloom_core_radius', ['bloom_core_radius', 'core_radius', 'coreRadius']);
            assignAlias('bloom_halo_strength', ['bloom_halo_strength', 'halo_strength', 'haloStrength']);
            assignAlias('bloom_radius', ['bloom_radius', 'halo_radius', 'haloRadius']);
            assignAlias('bloom_hdr_strength', ['bloom_hdr_strength', 'hdr_strength', 'hdrStrength']);
            assignAlias('bloom_emissive_strength', ['bloom_emissive_strength', 'emissive_strength', 'emissiveStrength']);
            assignAlias('bloom_occlusion', ['bloom_occlusion', 'occlusion']);
            resolved.bloomProfileSources = [geometrySettings, { ...resolved }];
            // Extraction and legacy fallbacks share a signal. Environment may
            // extend its response, but cannot reduce geometry's gain or range.
            for (const key of ['bloom_strength', 'bloom_core_strength', 'bloom_core_radius',
                'bloom_halo_strength', 'bloom_radius', 'bloom_hdr_strength', 'bloom_emissive_strength',
                'bloom_soft_knee']) {
                resolved[key] = Math.max(toNumber(geometrySettings[key], DEFAULT_SETTINGS[key]),
                    toNumber(resolved[key], DEFAULT_SETTINGS[key]));
            }
            resolved.bloom_threshold = Math.min(toNumber(geometrySettings.bloom_threshold, DEFAULT_SETTINGS.bloom_threshold),
                toNumber(resolved.bloom_threshold, DEFAULT_SETTINGS.bloom_threshold));
            resolved.bloom_occlusion = geometrySettings.bloom_occlusion;
        }
        resolved.bloom_enabled = !!resolved.bloom_enabled;
        resolved.bloom_threshold = clamp(toNumber(resolved.bloom_threshold, DEFAULT_SETTINGS.bloom_threshold), 0, 4);
        resolved.bloom_soft_knee = clamp(toNumber(resolved.bloom_soft_knee, DEFAULT_SETTINGS.bloom_soft_knee), 0, 1);
        resolved.bloom_strength = clamp(toNumber(resolved.bloom_strength, DEFAULT_SETTINGS.bloom_strength), 0, 3);
        resolved.bloom_core_strength = clamp(toNumber(resolved.bloom_core_strength, DEFAULT_SETTINGS.bloom_core_strength), 0, 2);
        resolved.bloom_core_radius = clamp(toNumber(resolved.bloom_core_radius, DEFAULT_SETTINGS.bloom_core_radius), 0.25, 12);
        resolved.bloom_halo_strength = clamp(toNumber(resolved.bloom_halo_strength, DEFAULT_SETTINGS.bloom_halo_strength), 0, 2);
        resolved.bloom_radius = clamp(toNumber(resolved.bloom_radius, DEFAULT_SETTINGS.bloom_radius), 1, 128);
        resolved.bloom_hdr_strength = clamp(toNumber(resolved.bloom_hdr_strength, DEFAULT_SETTINGS.bloom_hdr_strength), 0, 4);
        resolved.bloom_emissive_strength = clamp(toNumber(resolved.bloom_emissive_strength, DEFAULT_SETTINGS.bloom_emissive_strength), 0, 8);
        resolved.bloom_occlusion = resolved.bloom_occlusion !== false;
        return resolved;
    }

    function normalizeColor(value) {
        if (!value) return DEFAULT_SETTINGS.background_color;
        if (typeof value === 'string') return value;
        if (typeof value.toHexString === 'function') return value.toHexString();
        // Native color fields return TinyColor objects. Older saved settings
        // serialized their channels without the prototype; recover those too.
        if ([value._r, value._g, value._b].every(Number.isFinite)) {
            return '#' + [value._r, value._g, value._b].map(channel => Math.round(clamp(channel, 0, 255)).toString(16).padStart(2, '0')).join('');
        }
        if (typeof value.toString === 'function') return value.toString();
        return DEFAULT_SETTINGS.background_color;
    }

    function computeOutputSize(settings, frameRect) {
        let width = roundDimension(settings.resolution[0] * settings.output_scale);
        let height = roundDimension(settings.resolution[1] * settings.output_scale);

        if (
            settings.capture_area === 'frame' &&
            settings.match_frame_ratio &&
            frameRect &&
            frameRect.width > 1 &&
            frameRect.height > 1
        ) {
            const edge = Math.max(width, height);
            const ratio = frameRect.width / frameRect.height;
            width = ratio >= 1 ? edge : edge * ratio;
            height = width / ratio;
        }

        const scale = Math.min(1, MAX_OUTPUT_DIMENSION / Math.max(width, height));
        return { width: roundDimension(width * scale), height: roundDimension(height * scale) };
    }

    function resolveOutputSizeForSettings(inputSettings, options = {}) {
        const normalized = normalizeFrameForm(inputSettings);
        const preview = options.preview || getPreview();
        const anglePreset = getAnglePreset(normalized.angle_preset);
        const frameRect = normalized.capture_area === 'frame' && !anglePreset
            ? getFrameRectForPreview(preview, normalized, options.frameState)
            : null;
        return computeOutputSize(normalized, frameRect);
    }

    function validateOutputSize(size) {
        if (!size || size.width < 1 || size.height < 1) return false;
        if (size.width > MAX_OUTPUT_DIMENSION || size.height > MAX_OUTPUT_DIMENSION) return false;
        return (size.width * size.height) <= MAX_OUTPUT_PIXELS;
    }

    // Studio tile safety is learned per renderer + workload family. The cold
    // start for heavy Lightflow/Rendercraft is intentionally conservative:
    // the user's RTX 5050 report proved that a legal 1920x1080/2048-class
    // single tile can still trigger a device reset. Capability limits answer
    // "can this texture exist?"; they do not answer "can this shader finish
    // this many pixels without tripping the GPU watchdog?".
    const studioTileSafetyByRenderer = new WeakMap();
    const STUDIO_HEAVY_TILE_TIERS = Object.freeze([512, 768, 1024, 1280, 1536]);

    function getStudioWorkloadTileCeiling(workloadClass) {
        // Live RTX 5050 validation certifies Rendercraft at 1024 (16 tiles for
        // 4096², 87 ms max fence). 1280 keeps the same tile count while raising
        // watchdog pressure, so it cannot improve that workload's throughput.
        return workloadClass === 'rendercraft' ? 1024 : 1536;
    }

    function getStudioWorkloadClass() {
        // Linked models and per-face overrides can carry Rendercraft while the
        // project's global material is Classic. Budget the actual visible work.
        const engine = window.ShaderEngine;
        const modes = new Set([String(engine?.globalRenderMode || '').toLowerCase()]);
        const scene = window.Canvas?.scene;
        scene?.traverseVisible?.(object => {
            const material = engine?.getEffectiveMeshMaterial?.(object) || object.material;
            for (const item of Array.isArray(material) ? material : [material]) {
                if (item?.sa_shader_id) modes.add(String(item.sa_shader_id).toLowerCase());
            }
        });
        if (modes.has('cinematic_craft') || modes.has('luma_forge')) return 'rendercraft';
        if (['lightflow', 'shaded_lightflow', 'pixelated_shaded_lightflow'].some(id => modes.has(id))) return 'lightflow';
        if (modes.has('pbr') || modes.has('realview_pbr')) return 'pbr';
        return isLightflowRenderMode() ? 'lightflow_other' : 'classic';
    }

    function isStudioHeavyWorkloadClass(workloadClass) {
        return workloadClass === 'rendercraft' ||
            workloadClass === 'lightflow' ||
            workloadClass === 'lightflow_other';
    }

    function getStudioTileSafetyState(renderer, workloadClass = getStudioWorkloadClass()) {
        if (!renderer || (typeof renderer !== 'object' && typeof renderer !== 'function')) {
            return { workloadClass, target: 768, contextLosses: 0, successes: 0, consecutiveSuccesses: 0, lastFenceMs: 0 };
        }
        let byWorkload = studioTileSafetyByRenderer.get(renderer);
        if (!byWorkload) {
            byWorkload = new Map();
            studioTileSafetyByRenderer.set(renderer, byWorkload);
        }
        let state = byWorkload.get(workloadClass);
        if (!state) {
            state = {
                workloadClass,
                target: 768,
                contextLosses: 0,
                successes: 0,
                consecutiveSuccesses: 0,
                lastFenceMs: 0,
                lastTileSize: 0,
                lastOutcome: 'cold'
            };
            byWorkload.set(workloadClass, state);
        }
        return state;
    }

    function getAdaptiveStudioHeavyTileTarget(renderer, sampleCount = 1, workloadClass = getStudioWorkloadClass()) {
        const state = getStudioTileSafetyState(renderer, workloadClass);
        const multiSample = Math.max(1, Number(sampleCount) || 1) > 1;
        // Multisample renders multiply the exact same heavy fragment work; do
        // not exceed the currently certified single-sample tier. Native 2048 x
        // 2560 Rendercraft-linked 8x + MRT Bloom exhausted the sample fence on
        // tile tier 768 (113 fences before the watchdog); choose a smaller
        // physical work unit instead of stretching the 9s GPU fence deadline.
        // More 512px tiles preserve every output pixel, temporal sample and
        // compositing rule without letting one tile monopolize ANGLE.
        const target = Math.min(
            getStudioWorkloadTileCeiling(workloadClass),
            Math.max(512, Number(state.target) || 768)
        );
        return multiSample ? Math.min(target, Number(sampleCount) >= 8 ? 512 : 768) : target;
    }

    function recordStudioTileSafetySuccess(renderer, session) {
        if (!renderer || !session || !session.heavyLightflowSession || session.studioContextLost) return;
        const state = getStudioTileSafetyState(renderer, session.workloadClass);
        state.successes += 1;
        state.consecutiveSuccesses = Math.max(0, Number(state.consecutiveSuccesses) || 0) + 1;
        state.lastFenceMs = Math.max(0, Number(session.maxGpuFenceMs) || 0);
        state.lastTileSize = Math.max(0, Number(session.tileSize) || 0);
        state.lastOutcome = 'success';

        // Promote only between renders, never mid-render. A full certified tile
        // with bounded fence latency earns one tier for the next invocation.
        // This keeps cold-start correctness while allowing fast hardware to
        // recover throughput naturally without any vendor-name heuristic.
        const certifiedTiers = STUDIO_HEAVY_TILE_TIERS.filter(
            value => value <= getStudioWorkloadTileCeiling(session.workloadClass)
        );
        const currentIndex = certifiedTiers.indexOf(state.target);
        const fullTierWasExercised = state.lastTileSize >= state.target * 0.95;
        if (
            currentIndex >= 0 &&
            currentIndex < certifiedTiers.length - 1 &&
            fullTierWasExercised &&
            state.lastFenceMs > 0 &&
            state.lastFenceMs <= 260 &&
            state.consecutiveSuccesses >= 2
        ) {
            state.target = certifiedTiers[currentIndex + 1];
            state.consecutiveSuccesses = 0;
            state.lastOutcome = 'promoted';
        }
    }

    function recordStudioTileSafetyFailure(renderer, session) {
        if (!renderer || !session) return;
        const state = getStudioTileSafetyState(renderer, session.workloadClass);
        state.contextLosses += 1;
        state.consecutiveSuccesses = 0;
        state.lastFenceMs = Math.max(0, Number(session.maxGpuFenceMs) || 0);
        state.lastTileSize = Math.max(0, Number(session.tileSize) || 0);
        state.lastOutcome = 'context_lost';
        const current = Math.max(512, Number(state.target) || 768);
        const lower = STUDIO_HEAVY_TILE_TIERS.filter(value => value < current).pop();
        state.target = lower || 512;
    }

    function resolveTileSize(settings, renderer, sampleFactor, sampleCount = 1) {
        const gpuProfile = getGpuProfile(renderer);
        const maxTextureSize = Math.max(
            sampleFactor,
            Math.min(
                gpuProfile.maxTextureSize || 4096,
                gpuProfile.maxRenderbufferSize || 4096,
                gpuProfile.maxViewportSize || 4096
            )
        );

        // Resource legality and workload safety are separate contracts. Heavy
        // Lightflow/Rendercraft starts at a watchdog-safe tier and can only grow
        // after this exact renderer/workload has completed a certified render.
        const workloadClass = getStudioWorkloadClass();
        const heavyLightflowSession = isStudioHeavyWorkloadClass(workloadClass);
        const multiSample = Math.max(1, Number(sampleCount) || 1) > 1;
        const portableWorkloadTarget = heavyLightflowSession
            ? getAdaptiveStudioHeavyTileTarget(renderer, sampleCount, workloadClass)
            : 2048;
        const autoTileSize = Math.min(maxTextureSize, portableWorkloadTarget);

        const requested = settings.tile_size === 'auto'
            ? autoTileSize
            : parseInt(settings.tile_size, 10);

        /*
            Reserve space for left and right bleed.
            This applies to both center tiles and edge tiles with
            Render Frame overscan.
        */
        const maxBleed = Math.max(
            32,
            sampleFactor * 32,
            PROMOTIONAL_RIM_MAX_RENDER_RADIUS + 4
        );

        const safeRenderExtent = Math.floor(
            maxTextureSize * 0.75
        );

        const safeCoreExtent = Math.max(
            sampleFactor,
            safeRenderExtent - maxBleed * 2
        );

        const safeMax = Math.max(
            sampleFactor,
            Math.floor(safeCoreExtent / sampleFactor) *
            sampleFactor
        );

        const minimumTile = Math.min(256, safeMax);

        const workloadCap = heavyLightflowSession
            ? Math.min(safeMax, portableWorkloadTarget)
            : safeMax;
        const tile = clamp(
            requested || DEFAULT_TILE_SIZE,
            minimumTile,
            Math.min(safeMax, workloadCap)
        );

        return Math.max(sampleFactor, Math.floor(tile / sampleFactor) * sampleFactor);
    }

    function resolveTileBleed(sampleFactor, tileSize) {
        /*
            The rim can reach up to 192 internal pixels after Render Frame zoom.
            This margin prevents cropped frame edges and visible tile seams.
        */
        const requiredBleed = Math.max(
            32,
            sampleFactor * 32,
            PROMOTIONAL_RIM_MAX_RENDER_RADIUS + 4
        );

        return Math.max(
            0,
            Math.min(
                Math.floor(tileSize / 2),
                requiredBleed
            )
        );
    }

    function createCanvas(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        return canvas;
    }

    function prepareFinalCanvas(size, settings) {
        const canvas = createCanvas(size.width, size.height);
        const ctx = canvas.getContext('2d', { alpha: true });
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (settings.background_mode === 'solid') {
            ctx.fillStyle = normalizeColor(settings.background_color);
            ctx.fillRect(0, 0, size.width, size.height);
        }
        return { canvas, ctx };
    }

    function copyPreviewCamera(renderPreview, sourcePreview, settings, baseWidth, baseHeight) {
        if (renderPreview.isOrtho !== sourcePreview.isOrtho) {
            renderPreview.setProjectionMode(sourcePreview.isOrtho);
        }
        renderPreview.controls.unlinked = sourcePreview.controls.unlinked;
        renderPreview.controls.target.copy(sourcePreview.controls.target);

        const sourceCamera = sourcePreview.isOrtho ? sourcePreview.camOrtho : sourcePreview.camPers;
        const sourceViewShift = sourcePreview.isOrtho ? { x: 0, y: 0 } : getCameraViewOffsetShift(sourceCamera);
        const camera = renderPreview.camera;
        clearCameraViewOffset(camera);
        camera.position.copy(sourceCamera.position);
        camera.quaternion.copy(sourceCamera.quaternion);
        camera.up.copy(sourceCamera.up);
        camera.near = sourceCamera.near;
        camera.far = sourceCamera.far;
        camera.zoom = sourceCamera.zoom;
        if (sourceCamera.layers && camera.layers) {
            camera.layers.mask = sourceCamera.layers.mask;
        }

        if (sourcePreview.isOrtho) {
            camera.left = -baseWidth / 80;
            camera.right = baseWidth / 80;
            camera.top = baseHeight / 80;
            camera.bottom = -baseHeight / 80;
            const sourceHeight = Math.max(
                1,
                sourcePreview.height || sourcePreview.node?.clientHeight || baseHeight
            );
            const sourceWorldHeight = (sourceHeight / 40) / Math.max(0.0001, sourceCamera.zoom);
            camera.zoom = (baseHeight / 40) / Math.max(0.0001, sourceWorldHeight);
            if (Number.isFinite(settings.zoom) && settings.zoom > 0) {
                camera.zoom = Math.max(0.01, settings.zoom / 100);
            }
        } else {
            camera.aspect = baseWidth / baseHeight;
            camera.fov = sourceCamera.fov;
            camera.focus = sourceCamera.focus;
            camera.filmGauge = sourceCamera.filmGauge;
            // Convert the physical film offset at the effective render FOV
            // into a normalized shift. Perspective Matcher's view offset is
            // added separately so regular Studio zoom overrides remain stable.
            camera.filmOffset = sourceCamera.filmOffset;
            if (Number.isFinite(settings.zoom) && settings.zoom > 0) {
                camera.setFocalLength(settings.zoom);
            }
        }
        camera.updateProjectionMatrix();
        const filmShift = sourcePreview.isOrtho ? { x: 0, y: 0 } : getCameraProjectionShift(camera);
        renderPreview.studio_render_projection_shift = {
            x: sourceViewShift.x + filmShift.x,
            y: sourceViewShift.y + filmShift.y
        };
        if (!sourcePreview.isOrtho) {
            camera.filmOffset = 0;
            camera.updateProjectionMatrix();
        }
    }

    function freezeStudioNativeParticles() {
        const emitterPrototype = window.Wintersky?.Emitter?.prototype;
        const particleScenes = [window.WinterskyScene, window.LightflowParticleScene].filter(Boolean);
        if (!particleScenes.length || typeof emitterPrototype?.tick !== 'function') return null;
        const childParticleCullState = [];
        const seenMeshes = new Set();
        for (const scene of particleScenes) {
            for (const emitter of scene?.emitters || []) {
                if (!emitter?.parent_emitter) continue;
                for (const particle of emitter.particles || []) {
                    const mesh = particle?.mesh;
                    if (!mesh || seenMeshes.has(mesh) || typeof mesh.frustumCulled !== 'boolean') continue;
                    seenMeshes.add(mesh);
                    childParticleCullState.push([mesh, mesh.frustumCulled]);
                    // Wintersky child particles inherit an emitter-space transform
                    // that Three's tiled Studio frustum test can reject even while
                    // the resulting world position is inside the export camera.
                    // Keep their frozen Studio pose drawable for every tile/sample;
                    // the exact pre-export culling state is restored below.
                    mesh.frustumCulled = false;
                }
            }
        }
        const originalTick = emitterPrototype.tick;
        const originalJumpTo = emitterPrototype.jumpTo;
        const frozenTick = function() { return this; };
        const frozenJumpTo = function() { return this; };
        // Wintersky runs its own timers and Timeline may seek while Studio awaits
        // GPU fences. Hold one particle state across every tile and AA sample.
        emitterPrototype.tick = frozenTick;
        if (typeof originalJumpTo === 'function') emitterPrototype.jumpTo = frozenJumpTo;
        return () => {
            if (emitterPrototype.tick === frozenTick) emitterPrototype.tick = originalTick;
            if (emitterPrototype.jumpTo === frozenJumpTo) emitterPrototype.jumpTo = originalJumpTo;
            for (const [mesh, frustumCulled] of childParticleCullState) {
                mesh.frustumCulled = frustumCulled;
            }
        };
    }

    function updateStudioNativeParticleFacing(camera) {
        if (!camera) return;
        window.WinterskyScene?.updateFacingRotation?.(camera);
        window.LightflowParticleScene?.updateFacingRotation?.(camera);
    }

    function withStudioShadowSample(tile, sampleIndex, draw) {
        const scope = window.ShaderArchitectWithStudioShadowSample;
        if (typeof scope !== 'function') return draw();
        // Sample coordinates are physical output pixels. viewX/Y can instead
        // be in source-camera units for a framed capture. WebGL starts at the
        // bottom of the tile, including its rendered overlap.
        const x = tile.sampleX - tile.cropX;
        const y = tile.cropY - tile.sampleY - tile.renderHeight;
        return scope(x, y, sampleIndex, draw);
    }

    function renderPreviewWithExactCameraPose(renderPreview, options = {}) {
        const camera = renderPreview?.camera;
        const controls = renderPreview?.controls;
        if (!camera || !controls || typeof controls.update !== 'function') {
            updateStudioNativeParticleFacing(camera);
            return renderPreview?.render?.();
        }

        const exactPosition = camera.position.clone();
        const exactQuaternion = camera.quaternion.clone();
        const exactUp = camera.up.clone();
        const originalControlsUpdate = controls.update;
        const restoreExactPose = () => {
            camera.position.copy(exactPosition);
            camera.quaternion.copy(exactQuaternion);
            camera.up.copy(exactUp);
            camera.updateMatrixWorld?.(true);
        };

        /*
         * Preview.render() always calls controls.update() before drawing.
         * OrbitControls can rebuild an exact/unlinked camera from its target
         * and world-up axis, removing the roll stored by camera presets and
         * Perspective Matcher. Let the controls update their internal state,
         * then restore the immutable Studio pose before renderer.render().
         */
        const exactCameraUpdate = function studioRenderExactCameraUpdate(...args) {
            const result = originalControlsUpdate.apply(this, args);
            restoreExactPose();
            updateStudioNativeParticleFacing(camera);
            return result;
        };
        controls.update = exactCameraUpdate;

        try {
            restoreExactPose();
            updateStudioNativeParticleFacing(camera);
            if (typeof window.LightflowRenderer?.renderExternal === 'function') {
                return window.LightflowRenderer.renderExternal(renderPreview, {
                    profile: 'studio',
                    exactCameraPose: true,
                    requiredResources: options.requiredResources,
                    onFrameResources: options.onFrameResources
                });
            }
            return renderPreview.render();
        } finally {
            if (controls.update === exactCameraUpdate) {
                controls.update = originalControlsUpdate;
            }
            restoreExactPose();
        }
    }


    function getCameraProjectionShift(camera) {
        if (!camera) return { x: 0, y: 0 };
        camera.updateProjectionMatrix?.();
        const elements = camera.projectionMatrix?.elements || [];
        return {
            x: Number.isFinite(elements[8]) ? -elements[8] : 0,
            y: Number.isFinite(elements[9]) ? -elements[9] : 0
        };
    }

    function getCameraViewOffsetShift(camera) {
        if (!camera?.view?.enabled) return { x: 0, y: 0 };
        const clone = camera.clone?.();
        if (!clone) return getCameraProjectionShift(camera);
        clone.filmOffset = 0;
        clone.updateProjectionMatrix?.();
        return getCameraProjectionShift(clone);
    }

    function applyCameraProjectionShift(camera, width, height, shiftX, shiftY) {
        if (!camera) return;
        clearCameraViewOffset(camera);
        const safeWidth = Math.max(1, Number(width) || 1);
        const safeHeight = Math.max(1, Number(height) || 1);
        if (typeof camera.setViewOffset === 'function' && (Math.abs(shiftX) > 1e-10 || Math.abs(shiftY) > 1e-10)) {
            camera.setViewOffset(
                safeWidth,
                safeHeight,
                -shiftX * safeWidth * 0.5,
                shiftY * safeHeight * 0.5,
                safeWidth,
                safeHeight
            );
        }
        camera.updateProjectionMatrix?.();
    }

    function clearCameraViewOffset(camera) {
        if (camera && typeof camera.clearViewOffset === 'function') {
            camera.clearViewOffset();
        } else if (camera && camera.view) {
            camera.view = null;
            camera.updateProjectionMatrix();
        }
    }

    function applyOrthographicTileFallback(camera, base, fullWidth, fullHeight, x, y, width, height) {
        const viewLeft = base.left + (base.right - base.left) * (x / fullWidth);
        const viewRight = base.left + (base.right - base.left) * ((x + width) / fullWidth);
        const viewTop = base.top - (base.top - base.bottom) * (y / fullHeight);
        const viewBottom = base.top - (base.top - base.bottom) * ((y + height) / fullHeight);
        camera.left = viewLeft;
        camera.right = viewRight;
        camera.top = viewTop;
        camera.bottom = viewBottom;
        camera.updateProjectionMatrix();
    }

    function getStudioSampleJitters(sampleCount) {
        const count = Math.max(1, Math.floor(Number(sampleCount) || 1));
        if (count === 1) return [{ x: 0, y: 0 }];
        const halton = (index, base) => {
            let result = 0;
            let fraction = 1 / base;
            let value = index;
            while (value > 0) {
                result += fraction * (value % base);
                value = Math.floor(value / base);
                fraction /= base;
            }
            return result;
        };
        const samples = Array.from({ length: count }, (unused, index) => ({
            x: halton(index + 1, 2) - 0.5,
            y: halton(index + 1, 3) - 0.5
        }));
        const mean = samples.reduce(
            (sum, sample) => ({ x: sum.x + sample.x, y: sum.y + sample.y }),
            { x: 0, y: 0 }
        );
        mean.x /= count;
        mean.y /= count;
        samples.forEach(sample => {
            sample.x -= mean.x;
            sample.y -= mean.y;
        });
        return samples;
    }

    function configureTileCamera(renderPreview, sourcePreview, settings, tile, sampleJitter = null) {
        const baseWidth = tile.fullViewWidth;
        const baseHeight = tile.fullViewHeight;
        const renderWidth = Math.max(1, Number(tile.renderWidth || tile.sampleWidth) || 1);
        const renderHeight = Math.max(1, Number(tile.renderHeight || tile.sampleHeight) || 1);
        const jitterX = Number(sampleJitter?.x) || 0;
        const jitterY = Number(sampleJitter?.y) || 0;
        const jitteredViewX = tile.viewX + jitterX * tile.viewWidth / renderWidth;
        const jitteredViewY = tile.viewY + jitterY * tile.viewHeight / renderHeight;

        copyPreviewCamera(renderPreview, sourcePreview, settings, baseWidth, baseHeight);
        // Projection changes replace the active camera, including on tile one.
        const camera = renderPreview.camera;
        camera.userData.lightflowToonOutline = tile.toonOutline;

        // Camera shadows need the shifted full-frame projection before tile
        // cropping and sample jitter. Preserve it outside camera.userData so
        // Three's Camera.clone() does not serialize a recursive camera object.
        const shadowProjectionShift = renderPreview.studio_render_projection_shift || { x: 0, y: 0 };
        applyCameraProjectionShift(camera, baseWidth, baseHeight, shadowProjectionShift.x, shadowProjectionShift.y);
        renderPreview.lightflow_shadow_full_projection = renderPreview.lightflow_shadow_full_projection || new THREE.Matrix4();
        renderPreview.lightflow_shadow_full_projection.copy(camera.projectionMatrix);

        if (typeof camera.setViewOffset === 'function') {
            const projectionShift = renderPreview.studio_render_projection_shift || { x: 0, y: 0 };
            camera.setViewOffset(
                tile.fullViewWidth,
                tile.fullViewHeight,
                jitteredViewX - projectionShift.x * tile.fullViewWidth * 0.5,
                jitteredViewY + projectionShift.y * tile.fullViewHeight * 0.5,
                tile.viewWidth,
                tile.viewHeight
            );
            camera.updateProjectionMatrix();
        } else if (sourcePreview.isOrtho) {
            applyOrthographicTileFallback(
                camera,
                {
                    left: camera.left,
                    right: camera.right,
                    top: camera.top,
                    bottom: camera.bottom
                },
                tile.fullViewWidth,
                tile.fullViewHeight,
                jitteredViewX,
                jitteredViewY,
                tile.viewWidth,
                tile.viewHeight
            );
        }
    }

    function getFrameRectForPreview(preview, settings, frameState = null) {
        if (!preview) return null;
        const state = frameState
            ? normalizeFrameState(frameState)
            : StudioRenderFrame.node && StudioRenderFrame.preview === preview && StudioRenderFrame.state
                ? StudioRenderFrame.state
                : StudioRenderFrame.getState(preview, settings);
        const width = preview.width || preview.node?.clientWidth || 1;
        const height = preview.height || preview.node?.clientHeight || 1;
        return {
            x: clamp(state.x, 0, 0.98) * width,
            y: clamp(state.y, 0, 0.98) * height,
            width: clamp(state.width, 0.001, 1) * width,
            height: clamp(state.height, 0.001, 1) * height
        };
    }

    function buildTileList(size, sampleFactor, tileSize, preview, settings, frameRect) {
        const sampleWidth = size.width * sampleFactor;
        const sampleHeight = size.height * sampleFactor;

        const tiles = [];

        const useFrame = settings.capture_area === 'frame' && frameRect;

        const sourceWidth = Math.max(
            1,
            preview.width || preview.node?.clientWidth || size.width
        );

        const sourceHeight = Math.max(
            1,
            preview.height || preview.node?.clientHeight || size.height
        );

        /*
            The rim scales from final output pixels to the actually captured
            area. The geometric mean keeps circular screen-space dilation
            stable when the frame aspect ratio differs from the viewport.
        */
        const rimReferenceWidth = useFrame
            ? Math.max(frameRect.width, 1)
            : sourceWidth;

        const rimReferenceHeight = useFrame
            ? Math.max(frameRect.height, 1)
            : sourceHeight;

        const rimScaleX = size.width / rimReferenceWidth;
        const rimScaleY = size.height / rimReferenceHeight;

        const frameScale = Math.sqrt(rimScaleX * rimScaleY);
        const promotionalRimFrameScale = Math.max(1.0, frameScale);

        /*
            Shared tile bleed also acts as outer frame overscan. It is larger
            than the maximum rim radius so screen-space dilation has source data.
        */
        const bleed = resolveTileBleed(sampleFactor, tileSize);
        // Both Toon modes use the full frame scale, with room for the alpha feather.
        const toonOutline = {
            scale: frameScale * sampleFactor,
            maxRadius: Math.max(0, Math.min(bleed, PROMOTIONAL_RIM_MAX_RENDER_RADIUS) - 1)
        };

        for (let y = 0; y < sampleHeight; y += tileSize) {
            const tileHeight = Math.min(
                tileSize,
                sampleHeight - y
            );

            for (let x = 0; x < sampleWidth; x += tileSize) {
                const tileWidth = Math.min(
                    tileSize,
                    sampleWidth - x
                );

                /*
                    Shared bleed between neighboring tiles.
                */
                const sharedBleedLeft = Math.min(bleed, x);
                const sharedBleedTop = Math.min(bleed, y);
                const sharedBleedRight = Math.min(
                    bleed,
                    sampleWidth - (x + tileWidth)
                );
                const sharedBleedBottom = Math.min(
                    bleed,
                    sampleHeight - (y + tileHeight)
                );

                /*
                    Extra overscan outside the render frame, only on the outer
                    frame edges.
                */
                const frameBleedLeft =
                    useFrame && x === 0 ? bleed : 0;

                const frameBleedTop =
                    useFrame && y === 0 ? bleed : 0;

                const frameBleedRight =
                    useFrame && x + tileWidth === sampleWidth
                        ? bleed
                        : 0;

                const frameBleedBottom =
                    useFrame && y + tileHeight === sampleHeight
                        ? bleed
                        : 0;

                const cropX =
                    sharedBleedLeft +
                    frameBleedLeft;

                const cropY =
                    sharedBleedTop +
                    frameBleedTop;

                const cropRight =
                    sharedBleedRight +
                    frameBleedRight;

                const cropBottom =
                    sharedBleedBottom +
                    frameBleedBottom;

                const renderX = x - cropX;
                const renderY = y - cropY;

                const renderWidth =
                    tileWidth +
                    cropX +
                    cropRight;

                const renderHeight =
                    tileHeight +
                    cropY +
                    cropBottom;

                let fullViewWidth = sampleWidth;
                let fullViewHeight = sampleHeight;

                let viewX = renderX;
                let viewY = renderY;
                let viewWidth = renderWidth;
                let viewHeight = renderHeight;

                if (useFrame) {
                    fullViewWidth = sourceWidth;
                    fullViewHeight = sourceHeight;

                    /*
                        renderX/renderY can go negative on frame edges. That is
                        intentional: the camera renders beyond the final crop so
                        the rim pass has enough source pixels.
                    */
                    viewX =
                        frameRect.x +
                        (renderX / sampleWidth) *
                        frameRect.width;

                    viewY =
                        frameRect.y +
                        (renderY / sampleHeight) *
                        frameRect.height;

                    viewWidth =
                        (renderWidth / sampleWidth) *
                        frameRect.width;

                    viewHeight =
                        (renderHeight / sampleHeight) *
                        frameRect.height;
                }

                tiles.push({
                    sampleX: x,
                    sampleY: y,

                    sampleWidth: tileWidth,
                    sampleHeight: tileHeight,

                    renderWidth,
                    renderHeight,

                    cropX,
                    cropY,

                    promotionalRimFrameScale,
                    toonOutline,

                    outputX: x / sampleFactor,
                    outputY: y / sampleFactor,

                    outputWidth: tileWidth / sampleFactor,
                    outputHeight: tileHeight / sampleFactor,

                    fullViewWidth,
                    fullViewHeight,

                    viewX,
                    viewY,
                    viewWidth,
                    viewHeight
                });
            }
        }

        return tiles;
    }

    function prepareRendererForTile(
        renderPreview,
        sourcePreview,
        settings,
        tile,
        renderSession,
        sampleJitter = null,
        sampleIndex = 0
    ) {
        const renderWidth = tile.renderWidth || tile.sampleWidth;
        const renderHeight = tile.renderHeight || tile.sampleHeight;
        const renderer = renderPreview.renderer;

        /*
            The physical canvas must match tile and rim units instead of
            inheriting monitor DPI.
        */
        if (renderer && typeof renderer.setPixelRatio === 'function' && renderer.getPixelRatio?.() !== 1) {
            renderer.setPixelRatio(1);
        }

        // Native Preview.resize -> renderer.setSize resets canvas storage even
        // at the same size. Supersamples only change the projection jitter.
        if (
            renderPreview.width !== renderWidth || renderPreview.height !== renderHeight ||
            renderPreview.canvas?.width !== renderWidth || renderPreview.canvas?.height !== renderHeight
        ) {
            renderPreview.resize(renderWidth, renderHeight);
        }
        configureTileCamera(renderPreview, sourcePreview, settings, tile, sampleJitter);
        updateStudioRenderBillboards(renderPreview.camera);
        if (typeof renderPreview.renderer?.setClearColor === 'function') {
            renderPreview.renderer.setClearColor(0x000000, 0);
        }
        if (typeof renderPreview.renderer?.setViewport === 'function') {
            renderPreview.renderer.setViewport(0, 0, renderWidth, renderHeight);
        }
        if (typeof renderPreview.renderer?.setScissorTest === 'function') {
            renderPreview.renderer.setScissorTest(false);
        }
        const studioSampleScale = 1;
        const studioFrameScale = Math.max(
            1.0,
            Number(tile.promotionalRimFrameScale) || 1.0
        );
        if (typeof window.ShaderArchitectSetStudioRenderSampleScale === 'function') {
            window.ShaderArchitectSetStudioRenderSampleScale(
                studioSampleScale,
                studioFrameScale,
                sampleIndex
            );
        }

        let lightManagerPrepared = !!renderSession?.lightManagerPrepared;
        if (!lightManagerPrepared && typeof window.LightManagerPrepareRender === 'function') {
            window.LightManagerPrepareRender(renderPreview, { studio: true });
            lightManagerPrepared = true;
            if (renderSession) renderSession.lightManagerPrepared = true;
        }
        if (typeof Blockbench !== 'undefined' && typeof Blockbench.dispatchEvent === 'function') {
            const event = {
                preview: renderPreview,
                source_preview: renderSession?.sourcePreview || sourcePreview,
                tile,
                settings,
                sampleIndex,
                lightManagerPrepared,

                promotionalRimFrameScale: Math.max(
                    1.0,
                    Number(tile.promotionalRimFrameScale) || 1.0
                )
            };
            if (sampleIndex === 0) {
                Blockbench.dispatchEvent('studio_render_pre_tile', event);
            }
            Blockbench.dispatchEvent('studio_render_pre_sample', event);
        }
    }

    function previewHasPromotionalRimPreparation(preview, sampleScale, frameScale) {
        if (!preview) return false;
        const currentSampleScale = Number(preview.sa_promotional_rim_sample_scale);
        const currentFrameScale = Number(preview.sa_promotional_rim_frame_scale);

        return (
            Number.isFinite(currentSampleScale) &&
            Number.isFinite(currentFrameScale) &&
            Math.abs(currentSampleScale - sampleScale) < 0.0001 &&
            Math.abs(currentFrameScale - frameScale) < 0.0001
        );
    }

    function synchronizeStudioRenderLighting(renderPreview, renderSession) {
        if (renderSession?.lightingPrepared) return;
        /*
         * Fancy Shader materials calculate their direct light and shadow index
         * uniforms manually. Keep them synchronized immediately before the
         * tile's warmup/final renders, rather than waiting for a queued preview
         * refresh which is intentionally suppressed during the Studio session.
         */
        if (typeof window.UpdateShaderArchitectLights === 'function') {
            window.UpdateShaderArchitectLights({
                studio: true,
                preview: renderPreview,
                source: 'studio_render_pre_tile'
            });
        } else if (typeof window.updateLights === 'function') {
            window.updateLights({
                studio: true,
                preview: renderPreview,
                source: 'studio_render_pre_tile'
            });
        }
        if (renderSession) renderSession.lightingPrepared = true;
    }

    function freezeStudioShadowMapAfterFirstTile(renderPreview, renderSession) {
        if (
            !renderSession ||
            renderSession.shadowMapPrimed ||
            !renderSession.lightManagerPrepared
        ) return;
        const shadowMap = renderPreview?.renderer?.shadowMap;
        if (!shadowMap) return;

        /*
         * Every tile sees the same static scene and lights. Once Three has
         * populated the Studio shadow targets on the first beauty render, keep
         * them for all remaining camera view-offset tiles instead of drawing
         * every shadow caster again for every tile.
         */
        shadowMap.autoUpdate = false;
        shadowMap.needsUpdate = false;
        renderPreview.sa_studio_render_reuse_shadows = true;
        renderSession.shadowMapPrimed = true;
    }

    async function prepareStudioShadowMapsCooperatively(preview, session) {
        const renderer = preview?.renderer;
        const shadowMap = renderer?.shadowMap;
        const scene = window.Canvas?.scene;
        if (!scene || !shadowMap?.enabled || typeof renderer.render !== 'function' ||
            typeof renderer.renderBufferDirect !== 'function') return;
        const lights = [];
        scene.traverseVisible?.(object => {
            if (object.isLight && object.castShadow && object.shadow &&
                (!preview.camera?.layers || preview.camera.layers.test(object.layers))) lights.push(object);
        });
        if (!lights.length) return;
        scene.updateMatrixWorld?.(true);
        preview.camera.updateMatrixWorld?.(true);
        const saved = lights.map(light => ({light, auto: light.shadow.autoUpdate, needs: light.shadow.needsUpdate}));
        const previousAuto = shadowMap.autoUpdate, previousNeeds = shadowMap.needsUpdate;
        let complete = false;
        try {
            for (const light of lights) {
                if (session.cancelled) return;
                // Pass the complete light list through the native/Light Manager
                // hook so camera-shadow ownership and light indices stay stable.
                // Only this light's native atlas is dirty for this submission.
                lights.forEach(item => { item.shadow.autoUpdate = false; item.shadow.needsUpdate = item === light; });
                shadowMap.autoUpdate = false;
                shadowMap.needsUpdate = true;
                beginStudioWebGLErrorScope(renderer);
                // Enter through Three's renderer so render-state light arrays,
                // geometry/skeleton updates and per-object shadow callbacks match
                // a real frame. Calling shadowMap.render directly bypasses that
                // setup and can silently drop self-shadows on linked models.
                const previousDirect = renderer.renderBufferDirect;
                const snapshot = snapshotViewportRendererState(renderer);
                renderer.renderBufferDirect = function (camera, drawScene) {
                    if (drawScene === null) return previousDirect.apply(this, arguments);
                };
                try { renderer.render(scene, preview.camera); }
                finally {
                    renderer.renderBufferDirect = previousDirect;
                    restoreViewportRendererState(renderer, snapshot);
                }
                await requireStudioGpuFence(renderer, session);
                if (session.cancelled) return;
                assertStudioWebGLHealthy(renderer, 'shadow preparation', session);
            }
            complete = true;
        } finally {
            saved.forEach(({light, auto, needs}) => {
                light.shadow.autoUpdate = auto;
                light.shadow.needsUpdate = complete ? false : needs;
            });
            shadowMap.autoUpdate = previousAuto;
            shadowMap.needsUpdate = previousNeeds;
            if (complete) freezeStudioShadowMapAfterFirstTile(preview, session);
        }
    }

    function compositeStudioRenderPostEffects(
        renderPreview,
        settings,
        tile,
        destinationTarget = null
    ) {
        const manager = window.MinecraftPromotionalSilhouetteManager;
        if (!manager || typeof manager.renderSilhouette !== 'function') return;

        const renderer = renderPreview && renderPreview.renderer;
        if (!renderer) return;

        const sampleScale = 1;
        const frameScale = Math.max(
            1.0,
            Number(tile.promotionalRimFrameScale) || 1.0
        );

        if (typeof manager.preparePreviewForRender === 'function') {
            if (!previewHasPromotionalRimPreparation(renderPreview, sampleScale, frameScale)) {
                manager.preparePreviewForRender(renderPreview, {
                    sampleScale,
                    frameScale
                });
            }
        }

        const previousTarget = typeof renderer.getRenderTarget === 'function'
            ? renderer.getRenderTarget()
            : undefined;
        const previousViewport = typeof renderer.getViewport === 'function' && window.THREE
            ? renderer.getViewport(new THREE.Vector4())
            : null;
        const previousScissor = typeof renderer.getScissor === 'function' && window.THREE
            ? renderer.getScissor(new THREE.Vector4())
            : null;
        const previousScissorTest = typeof renderer.getScissorTest === 'function'
            ? renderer.getScissorTest()
            : null;

        try {
            if (typeof renderer.setRenderTarget === 'function') {
                renderer.setRenderTarget(destinationTarget);
            }
            if (typeof renderer.setViewport === 'function') {
                renderer.setViewport(
                    0,
                    0,
                    tile.renderWidth || tile.sampleWidth,
                    tile.renderHeight || tile.sampleHeight
                );
            }
            if (typeof renderer.setScissorTest === 'function') {
                renderer.setScissorTest(false);
            }

            manager.renderSilhouette(renderPreview);
        } finally {
            if (previousTarget !== undefined && typeof renderer.setRenderTarget === 'function') {
                renderer.setRenderTarget(previousTarget);
            }
            if (previousViewport && typeof renderer.setViewport === 'function') {
                renderer.setViewport(previousViewport);
            }
            if (previousScissor && typeof renderer.setScissor === 'function') {
                renderer.setScissor(previousScissor);
            }
            if (previousScissorTest !== null && typeof renderer.setScissorTest === 'function') {
                renderer.setScissorTest(previousScissorTest);
            }
        }
    }

    function getSemanticAlphaTest(material) {
        const semantic = material?.userData?.saSemanticAlphaTest;
        return material?.isShaderMaterial && material.alphaTest === 0 && Number.isFinite(semantic)
            ? semantic : material?.alphaTest;
    }

    function getMaterialUniformValue(material, name, fallback) {
        const uniform = material?.uniforms?.[name];
        return uniform ? uniform.value : fallback;
    }

    function getMaterialTexture(material, name, fallback = null) {
        const value = getMaterialUniformValue(material, name, null);
        if (value && value.isTexture) return value;
        if (name === 'map' && material?.map?.isTexture) return material.map;
        return fallback;
    }

    function getMaterialEmissiveState(material) {
        if (!material) return { active: false, mode: 0 };
        if (material.userData?.lightflowParticleNative) {
            return { active: Number(material.userData.lightflowParticleBloom) > 0, mode: 0, nativeParticle: true };
        }
        if (material.userData?.lightflowGodRay) {
            const look = material.uniforms?.uLook?.value;
            return { active: !!(look && look.x > 0 && look.y > 0 && look.w > 0), mode: 0, godRay: true };
        }

        const shaderId = String(material.sa_shader_id || '').toLowerCase();
        const isRendercraftMaterial = !!(
            (shaderId === 'cinematic_craft' || shaderId === 'luma_forge') &&
            material.uniforms?.SA_RENDERCRAFT_OUTPUT_MODE &&
            material.vertexShader &&
            material.fragmentShader
        );
        let supportsSelectiveRendercraftBloom = false;
        if (isRendercraftMaterial) {
            let support = BLOOM_MASK_STATE.rendercraftBloomSupport.get(material);
            if (!support || support.source !== material.fragmentShader) {
                support = {
                    source: material.fragmentShader,
                    supported: /SA_RENDERCRAFT_OUTPUT_MODE\s*==\s*2/.test(material.fragmentShader)
                };
                BLOOM_MASK_STATE.rendercraftBloomSupport.set(material, support);
            }
            supportsSelectiveRendercraftBloom = support.supported;
        }
        const renderMode = String(material.sa_source_render_mode || '').toLowerCase();
        const emissiveMode = renderMode === 'emissive' ||
            getMaterialUniformValue(material, 'EMISSIVE', false) === true;
        const merMap = getMaterialTexture(material, 'uMetallicRoughnessMap');
        const emissiveMap = getMaterialTexture(material, 'uEmissiveMap', material.emissiveMap || null);
        const useMERMap = !!(
            merMap &&
            getMaterialUniformValue(material, 'uUseBlockbenchMERMap', false) === true
        );
        const useShaderEmissiveMap = !!(
            emissiveMap &&
            getMaterialUniformValue(material, 'uUseEmissiveMap', false) === true
        );
        const useStandardEmissiveMap = !!(material.emissiveMap && material.emissiveMap.isTexture);
        const useEmissiveMap = useShaderEmissiveMap || useStandardEmissiveMap;
        const useTextureEmission = getMaterialUniformValue(material, 'uEmissiveUseTexture', false) === true;
        const hasShaderEmission = !!material.uniforms?.uEmissiveStrength;
        const fallbackEmissiveStrength = Number.isFinite(Number(material.emissiveIntensity))
            ? Number(material.emissiveIntensity)
            : 1;
        const emissiveStrength = Math.max(
            0,
            Number(getMaterialUniformValue(material, 'uEmissiveStrength', fallbackEmissiveStrength)) || 0
        );
        const emissiveColor = getMaterialUniformValue(material, 'uEmissiveColor', material.emissive || null);
        const emissiveColorEnergy = emissiveColor
            ? Math.max(
                Number(emissiveColor.x ?? emissiveColor.r) || 0,
                Number(emissiveColor.y ?? emissiveColor.g) || 0,
                Number(emissiveColor.z ?? emissiveColor.b) || 0
            )
            : 0;
        const useShaderEmission = !!(
            hasShaderEmission &&
            emissiveStrength > 0.0005 &&
            (useTextureEmission || emissiveColorEnergy > 0.0005)
        );
        const hasStandardEmissiveColor = !!(
            material.emissive &&
            typeof material.emissive.getHex === 'function' &&
            material.emissive.getHex() !== 0
        );
        const useStandardColorEmission = !!(
            hasStandardEmissiveColor &&
            !useStandardEmissiveMap &&
            emissiveStrength > 0.0005
        );
        const useMapEmission = !!(useEmissiveMap && emissiveStrength > 0.0005);
        const useMEREmission = !!(useMERMap && emissiveStrength > 0.0005);
        const bevelGlowIntensity = getMaterialUniformValue(
            material,
            'BEVEL_GLOW_SYNC_TO_PROMO_RIM',
            false
        ) === true &&
            Number(getMaterialUniformValue(material, 'BEVEL_GLOW_MODE', 0)) !== 1 &&
            Number(getMaterialUniformValue(material, 'PROMO_RIM_COLOR_MODE', 0)) !== 3
            ? Number(getMaterialUniformValue(material, 'PROMO_RIM_INTENSITY', 0)) || 0
            : Number(getMaterialUniformValue(material, 'BEVEL_GLOW_INTENSITY', 0)) || 0;
        const hasExplicitEmission = !!(
            emissiveMode ||
            useShaderEmission ||
            useStandardColorEmission ||
            useMEREmission ||
            useMapEmission
        );
        const hasRendercraftEdgeEmission = !!(
            supportsSelectiveRendercraftBloom &&
            getMaterialUniformValue(material, 'BEVEL_GLOW_ENABLED', false) === true &&
            Number(getMaterialUniformValue(material, 'BEVEL_GLOW_WIDTH', 0)) > 0.00001 &&
            bevelGlowIntensity > 0.0005
        );
        const useRendercraftBloom = !!(
            supportsSelectiveRendercraftBloom &&
            (hasExplicitEmission || hasRendercraftEdgeEmission)
        );

        return {
            active: useRendercraftBloom || hasExplicitEmission,
            mode: emissiveMode ? 1 : 0,
            useRendercraftBloom,
            hasRendercraftEdgeEmission,
            useShaderEmission: useShaderEmission || useStandardColorEmission,
            useTextureEmission,
            useMERMap: useMEREmission,
            useEmissiveMap: useMapEmission,
            tintEmissiveMap: useStandardEmissiveMap && !useShaderEmissiveMap,
            emissiveStrength,
            baseMap: getMaterialTexture(material, 'map'),
            baseColorMap: getMaterialTexture(material, 'uBaseColorMap'),
            emissiveMap,
            merMap,
            emissiveColor,
            baseColor: getMaterialUniformValue(material, 'uBaseColor', material.color || null),
            forceOpaque: Number(getMaterialUniformValue(material, 'uSAAlphaMode', 0)) === 1,
            baseAlpha: Math.max(
                0,
                Number(getMaterialUniformValue(
                    material,
                    'uBaseAlpha',
                    material.opacity !== undefined ? material.opacity : 1
                )) * clamp(Number(getMaterialUniformValue(material, 'uSAOpacity', 1)) || 0, 0, 1) || 0
            ),
            useBaseColorMap: getMaterialUniformValue(material, 'uUseBaseColorMap', false) === true,
            autoTile: getMaterialUniformValue(material, 'AUTO_TILE', false) === true,
            tiling: getMaterialUniformValue(material, 'TILING', null),
            textureSize: getMaterialUniformValue(material, 'TEXTURE_SIZE', null),
            baseColorMapScale: getMaterialUniformValue(material, 'uBaseColorMapScale', null),
            emissiveMapScale: getMaterialUniformValue(material, 'uEmissiveMapScale', null),
            merMapScale: getMaterialUniformValue(material, 'uMetallicRoughnessMapScale', null)
        };
    }

    function copyColorToVector(target, value) {
        if (!value) return target.set(1, 1, 1);
        if (value.isColor) return target.set(value.r, value.g, value.b);
        if (value.x !== undefined) return target.set(value.x, value.y, value.z);
        if (value.r !== undefined) return target.set(value.r, value.g, value.b);
        return target.set(1, 1, 1);
    }

    function copyScaleToVector(target, value, fallbackX = 1, fallbackY = 1) {
        if (Array.isArray(value)) {
            return target.set(
                Number.isFinite(Number(value[0])) ? Number(value[0]) : fallbackX,
                Number.isFinite(Number(value[1])) ? Number(value[1]) : fallbackY
            );
        }
        if (value && value.x !== undefined) {
            return target.set(
                Number.isFinite(Number(value.x)) ? Number(value.x) : fallbackX,
                Number.isFinite(Number(value.y)) ? Number(value.y) : fallbackY
            );
        }
        return target.set(fallbackX, fallbackY);
    }

    function getBloomFallbackTexture(white) {
        const key = white ? 'whiteTexture' : 'blackTexture';
        if (BLOOM_MASK_STATE[key]) return BLOOM_MASK_STATE[key];
        const channel = white ? 255 : 0;
        const texture = new THREE.DataTexture(
            new Uint8Array([channel, channel, channel, 255]),
            1,
            1,
            THREE.RGBAFormat
        );
        texture.name = white
            ? 'StudioRender_BloomWhiteFallback'
            : 'StudioRender_BloomBlackFallback';
        texture.needsUpdate = true;
        BLOOM_MASK_STATE[key] = texture;
        BLOOM_MASK_STATE.resources.add(texture);
        return texture;
    }

    function disposeBloomDerivedResources() {
        BLOOM_MASK_STATE.derivedResources.forEach(resource => {
            const lifetime = resource?.userData?.saBloomSourceLifetime;
            if (lifetime) {
                lifetime.sourceRef.deref()?.removeEventListener?.('dispose', lifetime.retire);
                delete resource.userData.saBloomSourceLifetime;
            }
            resource?.dispose?.();
        });
        BLOOM_MASK_STATE.derivedResources.clear();
        BLOOM_MASK_STATE.emissiveMaterials = new WeakMap();
        BLOOM_MASK_STATE.occluderMaterials = new WeakMap();
        BLOOM_MASK_STATE.rendercraftMaterials = new WeakMap();
        BLOOM_MASK_STATE.rendercraftBloomSupport = new WeakMap();
    }

    function trackBloomDerivedSource(source, material, cache) {
        if (!source || !material) return material;
        const sourceRef = typeof WeakRef === 'function' ? new WeakRef(source) : { deref: () => source };
        const retire = () => {
            const owner = sourceRef.deref();
            if (owner) {
                cache.delete(owner);
                owner.removeEventListener?.('dispose', retire);
            }
            BLOOM_MASK_STATE.derivedResources.delete(material);
            if (material.userData?.saBloomSourceLifetime?.retire === retire) {
                delete material.userData.saBloomSourceLifetime;
            }
            material.dispose?.();
        };
        material.userData = material.userData || {};
        material.userData.saBloomSourceLifetime = { sourceRef, retire };
        source.addEventListener?.('dispose', retire);
        return material;
    }

    // Specialized Studio passes are derived from the immutable base shader
    // source recorded by Shader Architect's program recipe. Studio never
    // removes MRT declarations with regular expressions and never mutates the
    // interactive beauty program to create an auxiliary pass.
    function getStudioPassShaderSource(sourceMaterial, pass, features = {}) {
        const glowRecipe = sourceMaterial?.userData?.lightflowProgramRecipe;
        if (pass === 'studio_bloom' && sourceMaterial?.uniforms?.BEVEL_GLOW_ENABLED?.value &&
            glowRecipe?.baseVertexShader && glowRecipe?.baseFragmentShader?.includes('SA_RENDERCRAFT_GLOW_BLOOM')) {
            return {
                vertexShader: glowRecipe.baseVertexShader,
                fragmentShader: '#define SA_RENDERCRAFT_GLOW_BLOOM 1\n' + glowRecipe.baseFragmentShader
            };
        }
        const resolved = window.LightflowRenderer?.getPassShaderSource?.(
            sourceMaterial,
            { pass, features }
        );
        if (resolved?.vertexShader && resolved?.fragmentShader) return resolved;

        const metadata = sourceMaterial?.userData?.lightflowProgramRecipe;
        if (metadata?.baseVertexShader && metadata?.baseFragmentShader) {
            return {
                recipe: metadata.recipe || null,
                vertexShader: metadata.baseVertexShader,
                fragmentShader: metadata.baseFragmentShader,
                sourceAudit: null
            };
        }

        // Legacy/non-Lightflow materials are safe only if they are already
        // single-output. An MRT beauty shader is never heuristically rewritten.
        const vertexShader = String(sourceMaterial?.vertexShader || '');
        const fragmentShader = String(sourceMaterial?.fragmentShader || '');
        if (
            vertexShader.includes('SA_LIGHTFLOW_MRT_VERTEX') ||
            fragmentShader.includes('SA_LIGHTFLOW_MRT_FRAGMENT')
        ) {
            console.warn('[Studio Render] Refusing to derive studio_bloom from an MRT beauty shader without a program recipe.');
            return null;
        }
        return { vertexShader, fragmentShader, recipe: null, sourceAudit: null };
    }

    function getRendercraftBloomMaterial(sourceMaterial) {
        let material = BLOOM_MASK_STATE.rendercraftMaterials.get(sourceMaterial);
        const sourceUniforms = sourceMaterial.uniforms || {};
        const selectiveOutputMode = 2;
        const passSource = getStudioPassShaderSource(sourceMaterial, 'studio_bloom', {
            selectiveBloom: true
        });
        if (!passSource) return null;
        const studioVertexShader = passSource.vertexShader;
        const studioFragmentShader = passSource.fragmentShader;

        if (!material) {
            const uniforms = {};
            Object.entries(sourceUniforms).forEach(([name, uniform]) => {
                uniforms[name] = { value: uniform?.value };
            });
            uniforms.SA_RENDERCRAFT_OUTPUT_MODE = { value: selectiveOutputMode };
            material = new THREE.ShaderMaterial({
                uniforms,
                vertexShader: studioVertexShader,
                fragmentShader: studioFragmentShader,
                defines: {
                    ...(sourceMaterial.defines || {}),
                    SA_RENDERCRAFT_STUDIO_BLOOM: 1
                },
                lights: !!sourceMaterial.lights,
                fog: !!sourceMaterial.fog,
                clipping: !!sourceMaterial.clipping,
                extensions: {
                    ...(sourceMaterial.extensions || {}),
                    derivatives: true
                },
                depthTest: sourceMaterial.depthTest !== false,
                depthWrite: true,
                transparent: false,
                blending: THREE.NoBlending,
                side: sourceMaterial.side !== undefined
                    ? sourceMaterial.side
                    : THREE.FrontSide
            });
            material.name = 'StudioRender_RendercraftLinearBloomMask';
            material.toneMapped = false;
            material.glslVersion = null;
            material.userData = material.userData || {};
            material.userData.saStudioSingleOutput = true;
            if (material.extensions && Object.prototype.hasOwnProperty.call(material.extensions, 'drawBuffers')) {
                delete material.extensions.drawBuffers;
            }
            BLOOM_MASK_STATE.rendercraftMaterials.set(sourceMaterial, material);
            BLOOM_MASK_STATE.derivedResources.add(material);
            trackBloomDerivedSource(sourceMaterial, material, BLOOM_MASK_STATE.rendercraftMaterials);
        }

        let programChanged = false;
        if (material.vertexShader !== studioVertexShader) {
            material.vertexShader = studioVertexShader;
            programChanged = true;
        }
        if (material.fragmentShader !== studioFragmentShader) {
            material.fragmentShader = studioFragmentShader;
            programChanged = true;
        }
        if (!!material.lights !== !!sourceMaterial.lights) {
            material.lights = !!sourceMaterial.lights;
            programChanged = true;
        }
        const sourceDefines = {
            ...(sourceMaterial.defines || {}),
            SA_RENDERCRAFT_STUDIO_BLOOM: 1
        };
        const currentDefines = material.defines || {};
        const sourceDefineKeys = Object.keys(sourceDefines);
        const currentDefineKeys = Object.keys(currentDefines);
        const definesChanged = sourceDefineKeys.length !== currentDefineKeys.length ||
            sourceDefineKeys.some(key => currentDefines[key] !== sourceDefines[key]);
        if (definesChanged) {
            material.defines = sourceDefines;
            programChanged = true;
        }
        Object.entries(sourceUniforms).forEach(([name, uniform]) => {
            if (name === 'SA_RENDERCRAFT_OUTPUT_MODE') return;
            if (!material.uniforms[name]) material.uniforms[name] = { value: uniform?.value };
            else material.uniforms[name].value = uniform?.value;
        });
        material.uniforms.SA_RENDERCRAFT_OUTPUT_MODE =
            material.uniforms.SA_RENDERCRAFT_OUTPUT_MODE || { value: selectiveOutputMode };
        material.uniforms.SA_RENDERCRAFT_OUTPUT_MODE.value = selectiveOutputMode;
        material.side = sourceMaterial.side !== undefined
            ? sourceMaterial.side
            : THREE.FrontSide;
        // This is the native program parameter, not the authored discard
        // threshold; the specialized pass already copies source uniforms.
        material.alphaTest = sourceMaterial.alphaTest || 0.01;
        material.depthTest = sourceMaterial.depthTest !== false;
        material.depthWrite = true;
        material.uniformsNeedUpdate = true;
        if (programChanged) material.needsUpdate = true;
        return material;
    }

    function getBloomMaskMaterial(sourceMaterial, emissive, state = getMaterialEmissiveState(sourceMaterial)) {
        if (state.nativeParticle && sourceMaterial.userData?.lightflowParticleBloomMaterial) {
            return sourceMaterial.userData.lightflowParticleBloomMaterial;
        }
        // God Rays own their beauty and emission programs. Sharing the exact
        // ribbon/gradient uniforms preserves coverage in viewport and tiled export.
        if (state.godRay && sourceMaterial.userData?.lightflowBloomMaterial) {
            return sourceMaterial.userData.lightflowBloomMaterial;
        }
        // Explicit Rendercraft emission does not need the 181K beauty shader.
        // The generic Studio emission pass below already preserves base/emissive/MER
        // semantics and linear bloom encoding. Only edge-glow still needs the current
        // Rendercraft-specialized path until that bevel module is split in Phase 2.
        if (emissive && state.hasRendercraftEdgeEmission) {
            const specializedMaterial = getRendercraftBloomMaterial(sourceMaterial);
            if (specializedMaterial) return specializedMaterial;
        }

        const cache = emissive
            ? BLOOM_MASK_STATE.emissiveMaterials
            : BLOOM_MASK_STATE.occluderMaterials;
        let material = cache.get(sourceMaterial);

        if (!material) {
            material = new THREE.ShaderMaterial({
                uniforms: {
                    map: { value: null },
                    uBaseColorMap: { value: null },
                    uEmissiveMap: { value: null },
                    uMERMap: { value: null },
                    uBaseColor: { value: new THREE.Vector3(1, 1, 1) },
                    uEmissiveColor: { value: new THREE.Vector3(1, 1, 1) },
                    uBaseAlpha: { value: 1 },
                    uForceOpaque: { value: false },
                    uAutoTile: { value: false },
                    uTiling: { value: new THREE.Vector2(1, 1) },
                    uTextureSize: { value: new THREE.Vector2(16, 16) },
                    uBaseColorMapScale: { value: new THREE.Vector2(1, 1) },
                    uEmissiveMapScale: { value: new THREE.Vector2(1, 1) },
                    uMERMapScale: { value: new THREE.Vector2(1, 1) },
                    uMode: { value: 0 },
                    uUseShaderEmission: { value: false },
                    uUseTextureEmission: { value: false },
                    uUseBaseColorMap: { value: false },
                    uUseEmissiveMap: { value: false },
                    uTintEmissiveMap: { value: false },
                    uUseMERMap: { value: false },
                    uEmissiveStrength: { value: 1 },
                    uAlphaCutoff: { value: 0.01 },
                    uEmit: { value: emissive }
                },
                vertexShader: `
                    attribute vec2 globalFaceSize;
                    attribute vec2 normalizedFaceUv;
                    attribute vec2 uvSize;
                    attribute float autoTile;
                    attribute vec4 autoTileBasis;
                    uniform bool uAutoTile;
                    uniform vec2 uTiling;
                    uniform vec2 uTextureSize;
                    varying vec2 vMapUv;
                    varying vec2 vLocalUv;
                    varying vec2 vRepeatCount;
                    varying vec4 vAutoTileBasis;
                    void main() {
                        float useAutoTile = max(autoTile, uAutoTile ? 1.0 : 0.0);
                        vRepeatCount = useAutoTile > 0.5
                            ? max(abs(globalFaceSize), vec2(0.000001)) /
                                max(abs(uvSize * globalFaceSize), vec2(0.000001))
                            : uTiling;
                        vMapUv = uv;
                        vLocalUv = normalizedFaceUv;
                        vAutoTileBasis = autoTileBasis;
                        vec4 localPosition = vec4(position, 1.0);
                        #ifdef USE_INSTANCING
                        localPosition = instanceMatrix * localPosition;
                        #endif
                        gl_Position = projectionMatrix * modelViewMatrix * localPosition;
                    }
                `,
                fragmentShader: `
                    precision highp float;
                    uniform sampler2D map;
                    uniform sampler2D uBaseColorMap;
                    uniform sampler2D uEmissiveMap;
                    uniform sampler2D uMERMap;
                    uniform vec3 uBaseColor;
                    uniform vec3 uEmissiveColor;
                    uniform float uBaseAlpha;
                    uniform bool uForceOpaque;
                    uniform vec2 uBaseColorMapScale;
                    uniform vec2 uEmissiveMapScale;
                    uniform vec2 uMERMapScale;
                    uniform int uMode;
                    uniform bool uUseShaderEmission;
                    uniform bool uUseTextureEmission;
                    uniform bool uUseBaseColorMap;
                    uniform bool uUseEmissiveMap;
                    uniform bool uTintEmissiveMap;
                    uniform bool uUseMERMap;
                    uniform float uEmissiveStrength;
                    uniform float uAlphaCutoff;
                    uniform bool uEmit;
                    varying vec2 vMapUv;
                    varying vec2 vLocalUv;
                    varying vec2 vRepeatCount;
                    varying vec4 vAutoTileBasis;

                    vec2 bloomResolveMaterialUv() {
                        float basisDeterminant =
                            vAutoTileBasis.x * vAutoTileBasis.w -
                            vAutoTileBasis.z * vAutoTileBasis.y;
                        if (abs(basisDeterminant) > 1e-12) {
                            vec2 tiledLocalUv = vLocalUv;
                            if (abs(vRepeatCount.x - 1.0) > 0.000001) {
                                tiledLocalUv.x = fract(vLocalUv.x * vRepeatCount.x);
                            }
                            if (abs(vRepeatCount.y - 1.0) > 0.000001) {
                                tiledLocalUv.y = fract(vLocalUv.y * vRepeatCount.y);
                            }
                            return vMapUv +
                                mat2(vAutoTileBasis.xy, vAutoTileBasis.zw) *
                                (tiledLocalUv - vLocalUv);
                        }
                        return vMapUv * vRepeatCount;
                    }

                    vec3 bloomSRGBToLinear(vec3 color) {
                        vec3 lower = color / 12.92;
                        vec3 upper = pow(
                            max((color + 0.055) / 1.055, vec3(0.0)),
                            vec3(2.4)
                        );
                        return mix(lower, upper, step(vec3(0.04045), color));
                    }

                    vec3 encodeBloomSignal(vec3 linearColor) {
                        const float inverseLogRange = 0.2446505421;
                        return log2(
                            vec3(1.0) +
                            clamp(linearColor, vec3(0.0), vec3(16.0))
                        ) * inverseLogRange;
                    }

                    void main() {
                        vec2 vMaterialUv = bloomResolveMaterialUv();
                        vec4 base = texture2D(map, vMaterialUv);
                        base.rgb *= uBaseColor;
                        float sourceAlpha = base.a;
                        if (uForceOpaque) base.a = 1.0;
                        base.a *= clamp(uBaseAlpha, 0.0, 1.0);
                        if (uUseBaseColorMap) {
                            base.rgb *= texture2D(
                                uBaseColorMap,
                                vMaterialUv * uBaseColorMapScale
                            ).rgb;
                        }
                        if (base.a <= 0.0 || base.a < uAlphaCutoff) discard;
                        vec3 baseLinear = bloomSRGBToLinear(
                            clamp(base.rgb, vec3(0.0), vec3(1.0))
                        );

                        if (!uEmit) {
                            gl_FragColor = vec4(
                                0.0,
                                0.0,
                                0.0,
                                clamp(base.a, 0.0, 1.0)
                            );
                            return;
                        }

                        vec3 emission = vec3(0.0);
                        if (uMode == 1) {
                            // Native texture emission is encoded in inverse alpha.
                            // Opaque atlas texels keep their depth without emitting.
                            emission += baseLinear * (1.0 - clamp(sourceAlpha, 0.0, 1.0));
                        }
                        if (uUseShaderEmission) {
                            emission += (
                                uUseTextureEmission
                                    ? baseLinear
                                    : bloomSRGBToLinear(clamp(
                                        uEmissiveColor,
                                        vec3(0.0),
                                        vec3(1.0)
                                    ))
                            ) * uEmissiveStrength;
                        }
                        if (uUseEmissiveMap) {
                            vec3 mapEmission = bloomSRGBToLinear(texture2D(
                                uEmissiveMap,
                                vMaterialUv * uEmissiveMapScale
                            ).rgb);
                            if (uTintEmissiveMap) {
                                mapEmission *= uEmissiveColor;
                            }
                            emission += mapEmission * uEmissiveStrength;
                        }
                        if (uUseMERMap) {
                            emission += baseLinear * texture2D(
                                uMERMap,
                                vMaterialUv * uMERMapScale
                            ).g * uEmissiveStrength;
                        }

                        float energy = max(emission.r, max(emission.g, emission.b));
                        if (energy <= 0.0005) {
                            /*
                                A material can contain both emissive and ordinary
                                texels (atlas textures and MER maps). Discarding an
                                ordinary texel also discarded its depth, turning a
                                foreground nose/limb into a hole through which an
                                emissive surface behind it leaked into Bloom.

                                Keep the fragment in the depth buffer, but leave
                                its mask coverage transparent. This blocks hidden
                                emitters during the GPU depth test without making
                                the final 2D blocker erase Bloom from every
                                ordinary surface in a close-up render.
                            */
                            gl_FragColor = vec4(0.0);
                            return;
                        }
                        gl_FragColor = vec4(
                            encodeBloomSignal(max(emission, vec3(0.0))),
                            clamp(base.a, 0.0, 1.0)
                        );
                    }
                `,
                depthTest: true,
                depthWrite: true,
                transparent: false,
                blending: THREE.NoBlending,
                side: sourceMaterial.side !== undefined ? sourceMaterial.side : THREE.FrontSide
            });
            material.name = emissive ? 'StudioRender_EmissiveMask' : 'StudioRender_BloomOccluder';
            cache.set(sourceMaterial, material);
            BLOOM_MASK_STATE.derivedResources.add(material);
            trackBloomDerivedSource(sourceMaterial, material, cache);
        }

        const whiteFallback = getBloomFallbackTexture(true);
        const blackFallback = getBloomFallbackTexture(false);
        const fallback = sourceMaterial.map || getMaterialTexture(sourceMaterial, 'map') || whiteFallback;
        material.uniforms.map.value = state.baseMap || fallback;
        material.uniforms.uBaseColorMap.value = state.baseColorMap || whiteFallback;
        material.uniforms.uEmissiveMap.value = state.emissiveMap || blackFallback;
        material.uniforms.uMERMap.value = state.merMap || blackFallback;
        copyColorToVector(material.uniforms.uBaseColor.value, state.baseColor);
        material.uniforms.uBaseAlpha.value = state.baseAlpha;
        material.uniforms.uForceOpaque.value = !!state.forceOpaque;
        material.uniforms.uAutoTile.value = !!state.autoTile;
        copyScaleToVector(material.uniforms.uTiling.value, state.tiling);
        copyScaleToVector(material.uniforms.uTextureSize.value, state.textureSize, 16, 16);
        copyScaleToVector(material.uniforms.uBaseColorMapScale.value, state.baseColorMapScale);
        copyScaleToVector(material.uniforms.uEmissiveMapScale.value, state.emissiveMapScale);
        copyScaleToVector(material.uniforms.uMERMapScale.value, state.merMapScale);
        material.uniforms.uMode.value = state.mode || 0;
        material.uniforms.uUseShaderEmission.value = !!state.useShaderEmission;
        material.uniforms.uUseTextureEmission.value = !!state.useTextureEmission;
        material.uniforms.uUseBaseColorMap.value = !!state.useBaseColorMap;
        material.uniforms.uUseEmissiveMap.value = !!state.useEmissiveMap;
        material.uniforms.uTintEmissiveMap.value = !!state.tintEmissiveMap;
        material.uniforms.uUseMERMap.value = !!state.useMERMap;
        material.uniforms.uEmissiveStrength.value = state.emissiveStrength;
        copyColorToVector(material.uniforms.uEmissiveColor.value, state.emissiveColor);
        material.uniforms.uAlphaCutoff.value = Math.max(0.001, Number(getSemanticAlphaTest(sourceMaterial)) || 0.01);
        material.uniforms.uEmit.value = !!emissive;
        material.side = sourceMaterial.side !== undefined ? sourceMaterial.side : THREE.FrontSide;
        window.ShaderEngine?.configureRenderBatchAtlasAuxMaterial?.(material, sourceMaterial);
        return material;
    }

    function buildBloomMaskManifest(scene) {
        const changes = [];
        const visit = object => {
            if (!object || !object.visible || !(object.isMesh || object.isSprite) || !object.material) return;
            if (object.userData?.saToonOutlinePass) return;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            if (!materials.some(material => material?.visible !== false)) return;
            changes.push({
                object,
                material: object.material,
                replacement: null
            });
        };
        if (typeof scene.traverseVisible === 'function') scene.traverseVisible(visit);
        else scene.traverse(visit);
        return changes;
    }

    function bloomMaskManifestIsValid(changes) {
        return Array.isArray(changes) && changes.every(change => (
            change?.object && change.object.material === change.material
        ));
    }

    function createBloomMaskMaterialResolver() {
        // Uniforms may animate without material.version changing. Share work
        // within this pass only, so the next frame always reads current values.
        const statesBySource = new Map();
        const replacementsBySource = new Map();
        const getState = source => {
            if (!statesBySource.has(source)) {
                statesBySource.set(source, getMaterialEmissiveState(source));
            }
            return statesBySource.get(source);
        };
        const getReplacement = source => {
            if (replacementsBySource.has(source)) return replacementsBySource.get(source);
            const state = getState(source);
            const replacement = getBloomMaskMaterial(source, state.active, state);
            replacementsBySource.set(source, replacement);
            return replacement;
        };
        return { getState, getReplacement };
    }

    function refreshBloomMaskManifest(changes, resolver = createBloomMaskMaterialResolver()) {
        changes.forEach(change => {
            const sources = Array.isArray(change.material)
                ? change.material
                : [change.material];
            const replacements = sources.map(resolver.getReplacement);
            change.replacement = Array.isArray(change.material)
                ? replacements
                : replacements[0];
        });
    }

    function renderBloomMaskTileFallback(renderPreview, targetContext, tile, sampleFactor, renderSession = null) {
        if (!renderPreview?.renderer || !targetContext || !window.Canvas?.scene) return;

        const scene = Canvas.scene;
        const renderer = renderPreview.renderer;
        const gl = renderer.getContext?.();
        if (gl?.isContextLost?.()) {
            throw new Error('Studio Render WebGL context was lost before the bloom mask pass.');
        }
        let changes = renderSession?.bloomMaskManifest;
        let refreshManifest = false;

        /*
         * The object/material topology is stable for a Studio Render session.
         * Retain it across tiles and only refresh one mask material per unique
         * source material. This avoids traversing the complete scene and
         * resolving the same emissive state for every object on every tile.
         */
        if (!bloomMaskManifestIsValid(changes)) {
            changes = buildBloomMaskManifest(scene);
            refreshManifest = true;
            if (renderSession) renderSession.bloomMaskManifest = changes;
        }
        if (refreshManifest || changes.some(change => !change.replacement)) {
            refreshBloomMaskManifest(changes);
        }

        const previousTarget = renderer.getRenderTarget?.();
        const previousAutoClear = renderer.autoClear;
        const previousShadowAutoUpdate = renderer.shadowMap ? renderer.shadowMap.autoUpdate : undefined;
        const previousClearColor = new THREE.Color();
        const previousClearAlpha = renderer.getClearAlpha?.() ?? 1;
        renderer.getClearColor?.(previousClearColor);

        try {
            changes.forEach(change => {
                change.object.material = change.replacement;
            });
            renderer.autoClear = true;
            if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
            renderer.setRenderTarget?.(null);
            renderer.setClearColor?.(0x000000, 0);
            renderer.clear?.(true, true, true);
            renderer.render(scene, renderPreview.camera);
            if (window.LightflowAtmosphere && typeof window.LightflowAtmosphere.composite === 'function') {
                window.LightflowAtmosphere.composite(renderPreview, {
                    studio: true,
                    bloomMask: true
                });
            }
            drawTile(targetContext, renderPreview, tile, sampleFactor);
        } finally {
            for (let index = changes.length - 1; index >= 0; index--) {
                changes[index].object.material = changes[index].material;
            }
            renderer.setRenderTarget?.(previousTarget || null);
            renderer.autoClear = previousAutoClear;
            if (renderer.shadowMap && previousShadowAutoUpdate !== undefined) renderer.shadowMap.autoUpdate = previousShadowAutoUpdate;
            renderer.setClearColor?.(previousClearColor, previousClearAlpha);
        }
    }

    function getStudioUniformValue(uniform) {
        if (uniform && typeof uniform === 'object' && 'value' in uniform) {
            return uniform.value;
        }
        return uniform;
    }

    function isStudioUniformEnabled(uniform) {
        const value = getStudioUniformValue(uniform);
        return value === true || value === 1 || value === '1' || value === 'true';
    }

    function materialUsesStudioSurfaceDetail(material) {
        const uniforms = material?.uniforms;
        if (!uniforms) return false;

        const reliefEnabled =
            Object.prototype.hasOwnProperty.call(uniforms, 'TEXTURE_RELIEF_ENABLED') &&
            isStudioUniformEnabled(uniforms.TEXTURE_RELIEF_ENABLED);
        const reliefStrength = Number(
            getStudioUniformValue(uniforms.TEXTURE_RELIEF_STRENGTH) || 0
        );
        const reliefWidthUniform = uniforms.TEXTURE_RELIEF_WIDTH;
        const reliefWidth = reliefWidthUniform === undefined
            ? 1
            : Number(getStudioUniformValue(reliefWidthUniform) || 0);
        const rendercraftRelief =
            reliefEnabled && reliefStrength > 0.0001 && reliefWidth > 0.00001;

        const nativePbrUniform = uniforms.uUseNativePBR;
        const nativePbrEnabled = nativePbrUniform === undefined ||
            isStudioUniformEnabled(nativePbrUniform);
        const heightDetail =
            nativePbrEnabled &&
            isStudioUniformEnabled(uniforms.uUseHeightMap) &&
            Math.abs(Number(getStudioUniformValue(uniforms.uHeightScale) || 0)) > 0.0001;
        const normalDetail =
            nativePbrEnabled &&
            isStudioUniformEnabled(uniforms.uUseNormalMap) &&
            Math.abs(Number(getStudioUniformValue(uniforms.uNormalScale) || 0)) > 0.0001;

        return rendercraftRelief || heightDetail || normalDetail;
    }

    function sceneUsesStudioSurfaceDetail() {
        if (typeof window.ShaderArchitectGetStudioRenderCapabilities === 'function') {
            try {
                const capabilities = window.ShaderArchitectGetStudioRenderCapabilities();
                if (
                    capabilities &&
                    typeof capabilities === 'object' &&
                    Object.prototype.hasOwnProperty.call(capabilities, 'requiresDetailResolve')
                ) {
                    return capabilities.requiresDetailResolve === true;
                }
            } catch (error) {
                console.warn('[Studio Render] Shader Architect capability query failed:', error);
            }
        }

        const scene = window.Canvas?.scene;
        if (!scene || typeof scene.traverse !== 'function') return false;
        let found = false;
        scene.traverse(object => {
            if (found || object?.visible === false || !object?.material) return;
            const materials = Array.isArray(object.material)
                ? object.material
                : [object.material];
            found = materials.some(materialUsesStudioSurfaceDetail);
        });
        return found;
    }

    const studioSurfaceDetailResolveScratch = [];

    function getStudioSurfaceDetailResolveScratch(index, width, height) {
        let canvas = studioSurfaceDetailResolveScratch[index];
        if (!canvas) {
            canvas = document.createElement('canvas');
            studioSurfaceDetailResolveScratch[index] = canvas;
        }
        const safeWidth = Math.max(1, Math.ceil(width));
        const safeHeight = Math.max(1, Math.ceil(height));
        if (canvas.width !== safeWidth) canvas.width = safeWidth;
        if (canvas.height !== safeHeight) canvas.height = safeHeight;
        return canvas;
    }

    function releaseStudioSurfaceDetailResolveScratch() {
        studioSurfaceDetailResolveScratch.forEach(canvas => {
            if (!canvas) return;
            /* Resizing releases Chromium's retained backing store. */
            canvas.width = 1;
            canvas.height = 1;
        });
        studioSurfaceDetailResolveScratch.length = 0;
    }

    function resolveStudioSurfaceDetailSource(
        sourceCanvas,
        sourceWidth,
        sourceHeight,
        destinationWidth,
        destinationHeight
    ) {
        /*
         * Chromium's one-step 4x/8x canvas reduction can erase narrow normal
         * lighting bands. Progressively halve the tile until it is at most 2x
         * the output size. This keeps the resolve deterministic, bounds memory
         * to two tile-sized scratch canvases and avoids sampling one arbitrary
         * sub-pixel directly from the original 4x/8x image.
         */
        const detailWidth = Math.max(1, Math.ceil(destinationWidth * 2));
        const detailHeight = Math.max(1, Math.ceil(destinationHeight * 2));
        let currentCanvas = sourceCanvas;
        let currentWidth = Math.max(1, Math.ceil(sourceWidth));
        let currentHeight = Math.max(1, Math.ceil(sourceHeight));
        let scratchIndex = 0;

        while (currentWidth > detailWidth || currentHeight > detailHeight) {
            const nextWidth = Math.max(detailWidth, Math.ceil(currentWidth / 2));
            const nextHeight = Math.max(detailHeight, Math.ceil(currentHeight / 2));
            if (nextWidth === currentWidth && nextHeight === currentHeight) break;

            const nextCanvas = getStudioSurfaceDetailResolveScratch(
                scratchIndex % 2,
                nextWidth,
                nextHeight
            );
            const nextContext = nextCanvas.getContext('2d', { alpha: true });
            nextContext.save();
            nextContext.setTransform(1, 0, 0, 1, 0, 0);
            nextContext.globalCompositeOperation = 'copy';
            nextContext.globalAlpha = 1;
            nextContext.imageSmoothingEnabled = true;
            if ('imageSmoothingQuality' in nextContext) {
                nextContext.imageSmoothingQuality = 'high';
            }
            nextContext.clearRect(0, 0, nextWidth, nextHeight);
            nextContext.drawImage(
                currentCanvas,
                0,
                0,
                currentWidth,
                currentHeight,
                0,
                0,
                nextWidth,
                nextHeight
            );
            nextContext.restore();

            currentCanvas = nextCanvas;
            currentWidth = nextWidth;
            currentHeight = nextHeight;
            scratchIndex++;
        }

        return {
            canvas: currentCanvas,
            width: currentWidth,
            height: currentHeight
        };
    }

    function drawTile(
        ctx,
        renderPreview,
        tile,
        sampleFactor,
        preserveSurfaceDetail = false,
        sourceCanvas = null
    ) {
        const scale = Math.max(1, Number(sampleFactor) || 1);

        const cropLeft = Number(tile.cropX || 0);
        const cropTop = Number(tile.cropY || 0);

        const sourceWidth = Number(
            tile.renderWidth ||
            (tile.sampleWidth + cropLeft + Number(tile.cropRight || 0))
        );

        const sourceHeight = Number(
            tile.renderHeight ||
            (tile.sampleHeight + cropTop + Number(tile.cropBottom || 0))
        );

        const destinationX = tile.outputX - cropLeft / scale;
        const destinationY = tile.outputY - cropTop / scale;
        const destinationWidth = sourceWidth / scale;
        const destinationHeight = sourceHeight / scale;

        ctx.save();

        ctx.beginPath();
        ctx.rect(
            tile.outputX,
            tile.outputY,
            tile.outputWidth,
            tile.outputHeight
        );
        ctx.clip();

        const renderCanvas = sourceCanvas || renderPreview.canvas;
        const resolvedSource = preserveSurfaceDetail && scale > 1
            ? resolveStudioSurfaceDetailSource(
                renderCanvas,
                sourceWidth,
                sourceHeight,
                destinationWidth,
                destinationHeight
            )
            : {
                canvas: renderCanvas,
                width: sourceWidth,
                height: sourceHeight
            };

        ctx.imageSmoothingEnabled = true;
        if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(
            resolvedSource.canvas,
            0,
            0,
            resolvedSource.width,
            resolvedSource.height,
            destinationX,
            destinationY,
            destinationWidth,
            destinationHeight
        );

        /*
         * Do not blend a nearest-neighbour copy over the resolved tile. Even a
         * deterministic 2x source still selects one phase of the supersample
         * grid and can produce tile seams, false edge contrast and AA-dependent
         * material changes. Texture Relief now guarantees its own final-pixel
         * coverage in the shader, so progressive high-quality reduction is the
         * only resolve required here.
         */

        ctx.restore();
    }

    async function waitForFrame() {
        await new Promise(resolve => {
            // Electron can suspend animation frames when minimized/occluded.
            // Keep render cancellation and its finally cleanup reachable there.
            let frame = null;
            let settled = false;
            const finish = () => {
                if (settled) return;
                settled = true;
                clearTimeout(fallback);
                if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
                resolve();
            };
            const fallback = setTimeout(finish, typeof document !== 'undefined' && document.hidden ? 0 : 250);
            if (typeof requestAnimationFrame === 'function') {
                frame = requestAnimationFrame(finish);
            }
        });
    }

    async function recoverPreviewShadowsAfterStudioRender(sourcePreview, renderPreview) {
        const targetPreview = sourcePreview || renderPreview;
        if (!targetPreview) return;

        /*
         * THREE.Light shadow maps are shared by every preview. Restore their
         * normal resolution/state once; forcing both renderers and then forcing
         * the source again caused the visible pause after every photograph.
         * Light Manager already detects whether resolution/quality changed and
         * marks the map dirty only when required.
         */
        if (typeof window.LightManagerPrepareRender === 'function') {
            window.LightManagerPrepareRender(targetPreview, {
                studio: false,
                source: 'studio_render_restore',
                allowStudioRestore: true
            });
        }

        const updateContext = {
            studio: true,
            preview: targetPreview,
            source: 'studio_render_restore'
        };
        if (typeof window.UpdateShaderArchitectLights === 'function') {
            window.UpdateShaderArchitectLights(updateContext);
        } else if (typeof window.updateLights === 'function') {
            window.updateLights(updateContext);
        }

        // Do not render the source preview while Studio still owns the shared
        // GPU/shadow state. restoreStudioRenderFlags() schedules exactly one
        // repaint after every restore step has completed.
    }

    async function encodeCanvasWithWorker(canvas) {
        if (
            typeof Worker === 'undefined' ||
            typeof OffscreenCanvas === 'undefined' ||
            typeof createImageBitmap !== 'function' ||
            typeof URL === 'undefined' ||
            typeof Blob === 'undefined'
        ) return null;

        const workerSource = `
            self.onmessage = async event => {
                const payload = event.data || {};
                try {
                    let canvas;
                    try {
                        canvas = new OffscreenCanvas(payload.width, payload.height);
                        const context = canvas.getContext('2d', { alpha: true });
                        if (!context) throw new Error('Offscreen 2D context is unavailable.');
                        context.drawImage(payload.bitmap, 0, 0);
                    } finally {
                        payload.bitmap?.close?.();
                    }
                    const blob = await canvas.convertToBlob({ type: 'image/png' });
                    self.postMessage({ ok: true, blob });
                } catch (error) {
                    self.postMessage({
                        ok: false,
                        message: error && error.message ? error.message : String(error)
                    });
                }
            };
        `;

        const workerUrl = URL.createObjectURL(new Blob([workerSource], {
            type: 'text/javascript'
        }));
        let worker = null;
        let bitmap = null;
        let timeout = null;

        try {
            bitmap = await createImageBitmap(canvas);
            return await new Promise((resolve, reject) => {
                worker = new Worker(workerUrl);
                timeout = setTimeout(() => {
                    reject(new Error('Background PNG encoding timed out.'));
                }, 120000);

                worker.onmessage = event => {
                    const payload = event.data || {};
                    if (payload.ok && payload.blob) resolve(payload.blob);
                    else reject(new Error(payload.message || 'Background PNG encoding failed.'));
                };
                worker.onerror = event => {
                    reject(event.error || new Error(event.message || 'Background PNG worker failed.'));
                };
                worker.onmessageerror = () => reject(new Error('Background PNG worker returned an unreadable message.'));
                worker.postMessage({
                    bitmap,
                    width: canvas.width,
                    height: canvas.height
                }, [bitmap]);
                bitmap = null;
            });
        } finally {
            if (timeout !== null) clearTimeout(timeout);
            bitmap?.close?.();
            worker?.terminate?.();
            URL.revokeObjectURL(workerUrl);
        }
    }

    async function canvasToPngBlob(canvas) {
        if (!canvas) throw new Error('Studio Render canvas is unavailable.');

        try {
            const workerBlob = await encodeCanvasWithWorker(canvas);
            if (workerBlob) return workerBlob;
        } catch (error) {
            warnStudioRenderOnce(
                'png-worker-fallback',
                '[Studio Render] Background PNG encoding was unavailable; using the canvas fallback.',
                error
            );
        }

        if (typeof canvas.toBlob === 'function') {
            return new Promise((resolve, reject) => {
                canvas.toBlob(result => {
                    if (result) resolve(result);
                    else reject(new Error('PNG encoding returned an empty image.'));
                }, 'image/png');
            });
        }

        const response = await fetch(canvas.toDataURL('image/png'));
        return response.blob();
    }

    async function blobToDataUrl(blob) {
        if (!blob) return '';
        if (typeof FileReader === 'undefined') {
            // Native image export requires a data URL. A blob URL cannot be
            // substituted here and would also have no owner to revoke it.
            const bytes = new Uint8Array(await blob.arrayBuffer());
            const chunks = [];
            const chunkSize = 24576; // Multiple of 3; only the last chunk pads.
            for (let offset = 0; offset < bytes.length; offset += chunkSize) {
                chunks.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))));
            }
            return `data:${blob.type || 'application/octet-stream'};base64,${chunks.join('')}`;
        }
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = () => reject(reader.error || new Error('Could not read the encoded PNG.'));
            reader.onabort = () => reject(new Error('Reading the encoded PNG was cancelled.'));
            reader.readAsDataURL(blob);
        });
    }

    async function copyImageToClipboard(image) {
        if (!navigator.clipboard || !navigator.clipboard.write || typeof ClipboardItem === 'undefined') {
            Blockbench.showQuickMessage('message.screenshot.right_click');
            return false;
        }
        const blob = image instanceof Blob
            ? image
            : await (await fetch(image)).blob();
        await navigator.clipboard.write([
            new ClipboardItem({
                [blob.type || 'image/png']: blob
            })
        ]);
        Blockbench.showQuickMessage(translate('studio_render.message.copied'));
        return true;
    }

    function studioBloomHasVisibleContribution(settings) {
        if (!settings?.bloom_enabled) return false;
        const strength = clamp(
            toNumber(settings.bloom_strength, DEFAULT_SETTINGS.bloom_strength),
            0,
            3
        );
        const coreStrength = clamp(
            toNumber(settings.bloom_core_strength, DEFAULT_SETTINGS.bloom_core_strength),
            0,
            2
        );
        const haloStrength = clamp(
            toNumber(settings.bloom_halo_strength, DEFAULT_SETTINGS.bloom_halo_strength),
            0,
            2
        );
        const hdrStrength = clamp(
            toNumber(settings.bloom_hdr_strength, DEFAULT_SETTINGS.bloom_hdr_strength),
            0,
            4
        );
        const emissiveStrength = clamp(
            toNumber(settings.bloom_emissive_strength, DEFAULT_SETTINGS.bloom_emissive_strength),
            0,
            8
        );
        return strength > 0 &&
            (coreStrength > 0 || haloStrength > 0) &&
            (hdrStrength > 0 || emissiveStrength > 0);
    }

    const CPU_FALLBACK_BLOOM_DIVISORS = Object.freeze([2, 4, 8]);

    function createCPUFallbackBloomPyramidPlan(width, height, settings, radiusScale = 1) {
        const safeWidth = Math.max(1, Math.round(width || 1));
        const safeHeight = Math.max(1, Math.round(height || 1));
        const strength = clamp(toNumber(settings.bloom_strength, DEFAULT_SETTINGS.bloom_strength), 0, 3);
        const coreStrength = clamp(toNumber(settings.bloom_core_strength, DEFAULT_SETTINGS.bloom_core_strength), 0, 2);
        const haloStrength = clamp(toNumber(settings.bloom_halo_strength, DEFAULT_SETTINGS.bloom_halo_strength), 0, 2);
        const coreRadius = clamp(
            toNumber(settings.bloom_core_radius, DEFAULT_SETTINGS.bloom_core_radius),
            0.25,
            12
        ) * radiusScale;
        const haloRadius = clamp(
            toNumber(settings.bloom_radius, DEFAULT_SETTINGS.bloom_radius),
            1,
            128
        ) * radiusScale;
        const weights = [coreStrength, haloStrength * 0.62, haloStrength * 0.38];
        return Object.freeze(CPU_FALLBACK_BLOOM_DIVISORS.map((divisor, index) => Object.freeze({
            index,
            divisor,
            width: Math.max(2, Math.round(safeWidth / divisor)),
            height: Math.max(2, Math.round(safeHeight / divisor)),
            sourceRadius: index === 0 ? coreRadius : haloRadius,
            weight: weights[index] * strength
        })));
    }

    async function applyFinalBloomGPUCanvas(canvas, sourceMask, preview, settings, profile, tiles, renderSession) {
        if (!canvas || !sourceMask || renderSession?.cancelled) return false;
        let pipeline = null, session = null, emissionTexture = null, sceneTexture = null, composedCanvas = null;
        try {
            pipeline = getLightflowBloomPipeline(preview);
            if (!pipeline) return false;
            session = pipeline.beginStudio(preview, {width:canvas.width,height:canvas.height}, settings, profile);
            if (!session) return false;
            const resizeSource = source => {
                const target = createCanvas(session.width, session.height);
                target.getContext('2d', {alpha:true}).drawImage(source,0,0,target.width,target.height);
                const texture = new THREE.CanvasTexture(target);
                texture.generateMipmaps = false;
                texture.minFilter = texture.magFilter = THREE.LinearFilter;
                return texture;
            };
            emissionTexture = resizeSource(sourceMask);
            if (Number(settings.bloom_hdr_strength) > 0) sceneTexture = resizeSource(canvas);
            session.result = pipeline.run({emissionTexture,sceneTexture,settings,profile,
                width:session.width,height:session.height,emissionUsesCoverageAlpha:true,sourceMode:'canvas_emission_gpu'});
            if (!session.result || renderSession?.cancelled) return false;
            session.result.studioSourceResolution = [session.width,session.height];
            // Keep beauty intact if a tile fails and CPU fallback is needed.
            composedCanvas = createCanvas(canvas.width, canvas.height);
            composedCanvas.getContext('2d', {alpha:true}).drawImage(canvas,0,0);
            if (!await session.compositeCanvas(composedCanvas,tiles,preview,renderSession) || renderSession?.cancelled) return false;
            const output = canvas.getContext('2d', {alpha:true});
            output.save();
            try {
                output.globalCompositeOperation = 'copy'; output.globalAlpha = 1; output.filter = 'none';
                output.drawImage(composedCanvas,0,0);
            } finally { output.restore(); }
            if (window.LightflowStudioRenderDiagnostics) {
                const result = session.result;
                Object.assign(window.LightflowStudioRenderDiagnostics, {
                    bloomSourceMode:result.sourceMode,bloomWorkingFormat:result.workingFormat,
                    bloomLevels:result.plan.length,bloomDownsampleKernel:result.downsampleKernel,
                    bloomUpsampleKernel:result.upsampleKernel,bloomActiveTargets:result.activeTargets,
                    bloomEstimatedBytes:result.estimatedBytes,bloomDrawCalls:result.drawCalls,
                    studioBloomSourceResolution:result.studioSourceResolution
                });
            }
            return true;
        } catch (error) {
            if (getRendererContext(preview?.renderer)?.isContextLost?.()) throw error;
            warnStudioRenderOnce('canvas-bloom-gpu', '[Studio Render] Canvas Bloom GPU path unavailable; using CPU fallback.', error);
            return false;
        } finally {
            if (pipeline?.extractMaterial?.uniforms?.tEmission?.value === emissionTexture) pipeline.extractMaterial.uniforms.tEmission.value = null;
            if (pipeline?.extractMaterial?.uniforms?.tScene?.value === sceneTexture) pipeline.extractMaterial.uniforms.tScene.value = null;
            emissionTexture?.dispose(); sceneTexture?.dispose();
            if (composedCanvas) composedCanvas.width = composedCanvas.height = 1;
            session?.dispose?.({ contextLost: !!getRendererContext(preview?.renderer)?.isContextLost?.() });
        }
    }

    function applyFinalBloomCPUFallback(canvas, settings, sourceMaskCanvas, options = {}) {
        if (!canvas || !studioBloomHasVisibleContribution(settings)) return canvas;

        const sourceMask = sourceMaskCanvas || canvas;
        const maxMaskDimension = Math.max(64, Number(options.maxDimension) || 4096);
        const sourceScale = Math.min(
            1,
            maxMaskDimension / Math.max(canvas.width || 1, canvas.height || 1)
        );
        const width = Math.max(1, Math.round(Number(options.processingWidth) || canvas.width * sourceScale));
        const height = Math.max(1, Math.round(Number(options.processingHeight) || canvas.height * sourceScale));
        const radiusScale = Math.min(width / Math.max(canvas.width || 1, 1), height / Math.max(canvas.height || 1, 1)) *
            Math.max(canvas.height || 1, 1) / Math.max(1, toNumber(options.visualReferenceHeight, canvas.height || 1));
        const threshold = clamp(toNumber(settings.bloom_threshold, DEFAULT_SETTINGS.bloom_threshold), 0, 4);
        const softKnee = clamp(toNumber(settings.bloom_soft_knee, DEFAULT_SETTINGS.bloom_soft_knee), 0, 1);
        const hdrStrength = clamp(toNumber(settings.bloom_hdr_strength, DEFAULT_SETTINGS.bloom_hdr_strength), 0, 4);
        const emissiveStrength = clamp(toNumber(settings.bloom_emissive_strength, DEFAULT_SETTINGS.bloom_emissive_strength), 0, 8);
        const useOcclusion = settings.bloom_occlusion !== false;
        const includeSceneSignal = options.emissiveOnly !== true;
        const workspace = options.workspace || null;
        const getSizedWorkingCanvas = (key, targetWidth, targetHeight) => {
            let target = workspace?.[key];
            if (!target) {
                target = document.createElement('canvas');
                if (workspace) workspace[key] = target;
            }
            if (target.width !== targetWidth) target.width = targetWidth;
            if (target.height !== targetHeight) target.height = targetHeight;
            return target;
        };
        const getWorkingCanvas = key => getSizedWorkingCanvas(key, width, height);

        const mask = getWorkingCanvas('processingMask');
        const maskContext = mask.getContext('2d', { willReadFrequently: true });
        maskContext.clearRect(0, 0, width, height);
        maskContext.drawImage(sourceMask, 0, 0, width, height);

        let sceneImage = null;
        if (includeSceneSignal) {
            const sceneSample = getWorkingCanvas('sceneSample');
            const sceneContext = sceneSample.getContext('2d', { willReadFrequently: true });
            sceneContext.clearRect(0, 0, width, height);
            sceneContext.drawImage(canvas, 0, 0, width, height);
            sceneImage = sceneContext.getImageData(0, 0, width, height);
        }

        const blocker = getWorkingCanvas('blocker');
        const blockerContext = blocker.getContext('2d', { willReadFrequently: true });

        const maskImage = maskContext.getImageData(0, 0, width, height);
        const blockerImage = blockerContext.createImageData(width, height);
        const pixels = maskImage.data;
        const scenePixels = sceneImage?.data || null;
        const blockerPixels = blockerImage.data;
        const bloomLogRange = 4.0874628413;
        const decodeBloomChannel = value => Math.max(
            0,
            Math.pow(2, clamp(value, 0, 1) * bloomLogRange) - 1
        );
        const sRGBToLinearChannel = value => value <= 0.04045
            ? value / 12.92
            : Math.pow((value + 0.055) / 1.055, 2.4);
        const bloomContribution = signal => {
            if (signal <= 0.000001) return 0;
            if (softKnee <= 0.000001 || threshold <= 0.000001) {
                return clamp((signal - threshold) / signal, 0, 1);
            }
            const knee = Math.max(threshold * softKnee, 0.00001);
            let soft = clamp(signal - threshold + knee, 0, 2 * knee);
            soft = soft * soft / Math.max(4 * knee, 0.00001);
            return clamp(Math.max(signal - threshold, soft) / signal, 0, 1);
        };

        for (let index = 0; index < pixels.length; index += 4) {
            const geometryAlpha = pixels[index + 3] / 255;
            const emissionR = decodeBloomChannel(pixels[index] / 255) * emissiveStrength;
            const emissionG = decodeBloomChannel(pixels[index + 1] / 255) * emissiveStrength;
            const emissionB = decodeBloomChannel(pixels[index + 2] / 255) * emissiveStrength;
            const sceneR = scenePixels
                ? sRGBToLinearChannel(scenePixels[index] / 255) * hdrStrength
                : 0;
            const sceneG = scenePixels
                ? sRGBToLinearChannel(scenePixels[index + 1] / 255) * hdrStrength
                : 0;
            const sceneB = scenePixels
                ? sRGBToLinearChannel(scenePixels[index + 2] / 255) * hdrStrength
                : 0;

            const hdrSignal = geometryAlpha > 0.001
                ? sceneR * 0.2126 + sceneG * 0.7152 + sceneB * 0.0722
                : 0;
            const emissiveSignal = Math.max(emissionR, emissionG, emissionB);
            const emissiveContribution = emissiveSignal > 0.000001 ? 1 : 0;
            const hdrContribution = bloomContribution(hdrSignal);
            const contribution = Math.max(emissiveContribution, hdrContribution);

            const combinedR = Math.max(
                sceneR * hdrContribution,
                emissionR * emissiveContribution
            );
            const combinedG = Math.max(
                sceneG * hdrContribution,
                emissionG * emissiveContribution
            );
            const combinedB = Math.max(
                sceneB * hdrContribution,
                emissionB * emissiveContribution
            );
            const combinedPeak = Math.max(combinedR, combinedG, combinedB, 0.0001);
            const mappedPeak = clamp(
                Math.log2(1 + combinedPeak) / bloomLogRange,
                0,
                1
            );
            const bloomScale = mappedPeak / combinedPeak;
            pixels[index] = Math.round(255 * clamp(combinedR * bloomScale, 0, 1));
            pixels[index + 1] = Math.round(255 * clamp(combinedG * bloomScale, 0, 1));
            pixels[index + 2] = Math.round(255 * clamp(combinedB * bloomScale, 0, 1));
            pixels[index + 3] = Math.round(255 * contribution * geometryAlpha);

            // Visibility was resolved when capturing the source mask; a 2D
            // destination blocker cannot determine whether geometry is behind the emitter.
            const blockerAlpha = 0;
            blockerPixels[index] = 0;
            blockerPixels[index + 1] = 0;
            blockerPixels[index + 2] = 0;
            blockerPixels[index + 3] = Math.round(255 * clamp(blockerAlpha, 0, 1));
        }
        maskContext.putImageData(maskImage, 0, 0);
        blockerContext.putImageData(blockerImage, 0, 0);

        const bloomLayer = getWorkingCanvas('bloomLayer');
        const bloomContext = bloomLayer.getContext('2d');
        bloomContext.clearRect(0, 0, width, height);
        bloomContext.globalCompositeOperation = 'lighter';
        bloomContext.filter = 'none';

        const pyramidPlan = createCPUFallbackBloomPyramidPlan(width, height, settings, radiusScale);
        let pyramidInput = mask;
        pyramidPlan.forEach(level => {
            const levelCanvas = getSizedWorkingCanvas(
                `bloomPyramid${level.index}`,
                level.width,
                level.height
            );
            const levelContext = levelCanvas.getContext('2d');
            levelContext.clearRect(0, 0, level.width, level.height);
            levelContext.globalCompositeOperation = 'copy';
            levelContext.globalAlpha = 1;
            levelContext.filter = `blur(${Math.max(0.5, level.sourceRadius / level.divisor)}px)`;
            levelContext.drawImage(pyramidInput, 0, 0, level.width, level.height);
            levelContext.filter = 'none';
            pyramidInput = levelCanvas;

            if (level.weight <= 0.000001) return;
            bloomContext.globalAlpha = clamp(level.weight, 0, 1);
            bloomContext.drawImage(levelCanvas, 0, 0, width, height);
        });

        if (useOcclusion) {
            bloomContext.globalCompositeOperation = 'destination-out';
            bloomContext.globalAlpha = 1;
            bloomContext.filter = 'none';
            bloomContext.drawImage(blocker, 0, 0, width, height);
        }

        const output = canvas.getContext('2d');
        output.save();
        output.globalCompositeOperation = 'lighter';
        output.globalAlpha = 1;
        output.filter = 'none';
        output.drawImage(bloomLayer, 0, 0, canvas.width, canvas.height);
        output.restore();
        return canvas;
    }

    function applyFinalColorGrade(canvas, settings, region = null) {
        if (!canvas || !settings?.color_grading_enabled) return canvas;
        const width = canvas.width || 1;
        const height = canvas.height || 1;
        const exposure = clamp(toNumber(settings.exposure, 1), 0.1, 4);
        const contrast = clamp(toNumber(settings.contrast, 1), 0, 3);
        const saturation = clamp(toNumber(settings.saturation, 1), 0, 3);
        const temperature = clamp(toNumber(settings.temperature, 0), -1, 1);
        const tint = clamp(toNumber(settings.tint, 0), -1, 1);
        const vignette = clamp(toNumber(settings.vignette, 0), 0, 1);
        if (exposure === 1 && contrast === 1 && saturation === 1 &&
            temperature === 0 && tint === 0 && vignette === 0) return canvas;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        const startY = Math.max(0, Math.min(height - 1, Math.floor(region?.startY || 0)));
        const rows = Math.max(1, Math.min(height - startY, Math.floor(region?.rows || height)));
        const image = context.getImageData(0, startY, width, rows);
        const pixels = image.data;
        const redShift = temperature * 0.12 + tint * 0.025;
        const greenShift = -Math.abs(tint) * 0.07;
        const blueShift = -temperature * 0.12 + tint * 0.025;
        // Match the viewport's display-space grade in one unclipped sequence.
        // CSS filters clamp intermediate values and soft-light/source-over
        // overlays change coverage, especially on transparent exports.
        for (let y = 0; y < rows; y++) {
            const v = (startY + y + 0.5) / height - 0.5;
            for (let x = 0; x < width; x++) {
                const index = (y * width + x) * 4;
                if (pixels[index + 3] === 0) continue;
                let red = (pixels[index] / 255 * exposure - 0.5) * contrast + 0.5;
                let green = (pixels[index + 1] / 255 * exposure - 0.5) * contrast + 0.5;
                let blue = (pixels[index + 2] / 255 * exposure - 0.5) * contrast + 0.5;
                const luminance = red * 0.2126 + green * 0.7152 + blue * 0.0722;
                red = luminance + (red - luminance) * saturation + redShift;
                green = luminance + (green - luminance) * saturation + greenShift;
                blue = luminance + (blue - luminance) * saturation + blueShift;
                let edgeScale = 1;
                if (vignette > 0) {
                    const u = (x + 0.5) / width - 0.5;
                    const edge = clamp((Math.sqrt(u * u + v * v) - 0.38) / 0.4, 0, 1);
                    edgeScale -= edge * edge * (3 - 2 * edge) * vignette * 0.82;
                }
                pixels[index] = Math.round(255 * clamp(red * edgeScale, 0, 1));
                pixels[index + 1] = Math.round(255 * clamp(green * edgeScale, 0, 1));
                pixels[index + 2] = Math.round(255 * clamp(blue * edgeScale, 0, 1));
            }
        }
        context.putImageData(image, 0, startY);
        return canvas;
    }

    async function applyFinalColorGradeCooperatively(canvas, settings, session) {
        if (!canvas || !settings?.color_grading_enabled) return canvas;
        // Bound CPU work and readback storage independently of 4K/8K output.
        // Vignette coordinates still refer to the complete image, not each strip.
        const rows = Math.max(1, Math.floor(131072 / Math.max(1, canvas.width)));
        let yieldedAt = performance.now();
        for (let startY = 0; startY < canvas.height; startY += rows) {
            if (session?.cancelled) return canvas;
            applyFinalColorGrade(canvas, settings, { startY, rows });
            if (performance.now() - yieldedAt >= 8) {
                if (session?.cinematicOffline && typeof session.yieldForProgress === 'function') await session.yieldForProgress();
                else await waitForFrame();
                yieldedAt = performance.now();
            }
        }
        return canvas;
    }

    function configureViewportPostTarget(target, width, height) {
        if (!target) return;
        if (target.width !== width || target.height !== height) target.setSize(width, height);
        target.viewport?.set?.(0, 0, width, height);
        target.scissor?.set?.(0, 0, width, height);
        target.scissorTest = false;
    }

    function supportsViewportHalfFloat(renderer) {
        if (!renderer || THREE.HalfFloatType === undefined) return false;
        const centralCapabilities = window.LightflowRenderer?.getCapabilities?.(renderer, {
            probeHalfFloat: true
        });
        if (centralCapabilities && typeof centralCapabilities.halfFloatRenderable === 'boolean') {
            return centralCapabilities.halfFloatRenderable;
        }
        const extensions = renderer.extensions;
        const hasExtension = name => !!(
            extensions?.has?.(name) ||
            extensions?.get?.(name)
        );
        if (renderer.capabilities?.isWebGL2) {
            return hasExtension('EXT_color_buffer_float') ||
                hasExtension('EXT_color_buffer_half_float');
        }
        return hasExtension('OES_texture_half_float') &&
            hasExtension('EXT_color_buffer_half_float');
    }

    function probeStudioHalfFloatFramebuffer(renderer) {
        if (!renderer || THREE.HalfFloatType === undefined || !THREE.WebGLRenderTarget) {
            return false;
        }
        if (STUDIO_HDR_CAPABILITIES.has(renderer)) {
            return STUDIO_HDR_CAPABILITIES.get(renderer);
        }
        const centralCapabilities = window.LightflowRenderer?.getCapabilities?.(renderer, {
            probeHalfFloat: true
        });
        if (centralCapabilities && typeof centralCapabilities.halfFloatRenderable === 'boolean') {
            STUDIO_HDR_CAPABILITIES.set(renderer, centralCapabilities.halfFloatRenderable);
            return centralCapabilities.halfFloatRenderable;
        }
        if (!supportsViewportHalfFloat(renderer)) {
            STUDIO_HDR_CAPABILITIES.set(renderer, false);
            return false;
        }

        let target = null;
        let supported = false;
        const snapshot = snapshotViewportRendererState(renderer);
        try {
            target = new THREE.WebGLRenderTarget(2, 2, {
                minFilter: THREE.NearestFilter,
                magFilter: THREE.NearestFilter,
                format: THREE.RGBAFormat,
                type: THREE.HalfFloatType,
                depthBuffer: false,
                stencilBuffer: false
            });
            target.texture.generateMipmaps = false;
            if (THREE.LinearEncoding !== undefined) target.texture.encoding = THREE.LinearEncoding;
            renderer.setRenderTarget(target);
            renderer.clear(true, false, false);
            const gl = renderer.getContext?.();
            supported = !!(
                gl &&
                gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
            );
        } catch (error) {
            supported = false;
        } finally {
            restoreViewportRendererState(renderer, snapshot);
            target?.dispose?.();
        }
        STUDIO_HDR_CAPABILITIES.set(renderer, supported);
        return supported;
    }

    const STUDIO_SRGB_TO_LINEAR_LUT = (() => {
        const lut = new Float32Array(256);
        for (let i = 0; i < 256; i++) {
            const value = i / 255;
            lut[i] = value <= 0.04045
                ? value / 12.92
                : Math.pow((value + 0.055) / 1.055, 2.4);
        }
        return lut;
    })();

    function studioLinearToSRGB(value) {
        const v = Math.max(0, Math.min(1, Number(value) || 0));
        return v <= 0.0031308
            ? v * 12.92
            : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    }

    function studioDither01(x, y, seed) {
        // Deterministic integer hash: stable across tiles/runs, no Math.sin cost.
        let h = ((x + 1) * 0x1f123bb5) ^ ((y + 1) * 0x05491333) ^ ((seed | 0) * 0x27d4eb2d);
        h ^= h >>> 15;
        h = Math.imul(h, 0x85ebca6b);
        h ^= h >>> 13;
        return ((h >>> 24) & 255) / 255;
    }

    function createStudioCpuLinearAccumulator(width, height) {
        const scratchCanvas = createCanvas(width, height);
        const scratchContext = scratchCanvas?.getContext('2d', {
            alpha: true,
            willReadFrequently: true
        }) || null;
        const outputCanvas = createCanvas(width, height);
        const outputContext = outputCanvas?.getContext('2d', {
            alpha: true,
            willReadFrequently: true
        }) || null;
        if (!scratchContext || !outputContext) return null;

        let average = new Float32Array(width * height * 4);
        let disposed = false;
        activeStudioAccumulatorBytes = average.byteLength + width * height * 8;
        lastStudioAccumulationMode = 'cpu_linear_float32';

        return {
            canvas: outputCanvas,
            async accumulate(sampleIndex, sourceCanvas) {
                if (disposed || !sourceCanvas) return false;
                scratchContext.setTransform(1, 0, 0, 1, 0, 0);
                scratchContext.globalCompositeOperation = 'copy';
                scratchContext.globalAlpha = 1;
                scratchContext.drawImage(sourceCanvas, 0, 0, width, height);
                const pixels = scratchContext.getImageData(0, 0, width, height).data;
                const weight = 1 / Math.max(1, sampleIndex + 1);
                const lut = STUDIO_SRGB_TO_LINEAR_LUT;
                const length = pixels.length;
                for (let i = 0; i < length; i += 4) {
                    const alpha = pixels[i + 3] / 255;
                    // ImageData exposes straight-alpha RGB. Accumulate the same
                    // premultiplied linear signal as the GPU path so transparent
                    // jitter samples contribute coverage without bleeding their
                    // hidden RGB into antialiased silhouettes.
                    average[i] += (lut[pixels[i]] * alpha - average[i]) * weight;
                    average[i + 1] += (lut[pixels[i + 1]] * alpha - average[i + 1]) * weight;
                    average[i + 2] += (lut[pixels[i + 2]] * alpha - average[i + 2]) * weight;
                    average[i + 3] += (alpha - average[i + 3]) * weight;
                }
                // Give Chromium a delivery point for context-loss/input events
                // between supersamples instead of monopolizing one JS turn.
                await waitForFrame();
                return true;
            },
            resolveToCanvas(seed = 0) {
                if (disposed) return outputCanvas;
                const image = outputContext.createImageData(width, height);
                const out = image.data;
                let pixelIndex = 0;
                for (let i = 0; i < out.length; i += 4, pixelIndex++) {
                    const x = pixelIndex % width;
                    const y = Math.floor(pixelIndex / width);
                    const dither = (studioDither01(x, y, seed) - 0.5) / 255;
                    const alpha = Math.max(0, Math.min(1, average[i + 3]));
                    const inverseAlpha = alpha > 0.000001 ? 1 / alpha : 0;
                    out[i] = Math.max(0, Math.min(255, Math.round((studioLinearToSRGB(average[i] * inverseAlpha) + dither) * 255)));
                    out[i + 1] = Math.max(0, Math.min(255, Math.round((studioLinearToSRGB(average[i + 1] * inverseAlpha) + dither) * 255)));
                    out[i + 2] = Math.max(0, Math.min(255, Math.round((studioLinearToSRGB(average[i + 2] * inverseAlpha) + dither) * 255)));
                    out[i + 3] = Math.max(0, Math.min(255, Math.round(alpha * 255)));
                }
                outputContext.putImageData(image, 0, 0);
                return outputCanvas;
            },
            dispose() {
                if (disposed) return;
                disposed = true;
                average = new Float32Array(0);
                scratchCanvas.width = scratchCanvas.height = 1;
                outputCanvas.width = outputCanvas.height = 1;
                activeStudioAccumulatorBytes = 0;
            }
        };
    }

    function getStudioWebGLErrorName(gl, error) {
        if (!gl) return String(error);
        const names = [
            'INVALID_ENUM', 'INVALID_VALUE', 'INVALID_OPERATION',
            'INVALID_FRAMEBUFFER_OPERATION', 'OUT_OF_MEMORY', 'CONTEXT_LOST_WEBGL'
        ];
        return names.find(name => gl[name] === error) || `0x${Number(error).toString(16)}`;
    }

    function drainStudioWebGLErrors(renderer) {
        const central = window.LightflowRenderer?.drainErrors?.(renderer);
        if (Array.isArray(central)) return central;
        const gl = getRendererContext(renderer);
        if (!gl?.getError) return [];
        const errors = [];
        for (let index = 0; index < 16; index++) {
            const error = gl.getError();
            if (error === gl.NO_ERROR) break;
            errors.push(error);
        }
        return errors;
    }

    function beginStudioWebGLErrorScope(renderer) {
        drainStudioWebGLErrors(renderer);
    }

    function assertStudioWebGLHealthy(renderer, stage, session = null) {
        const gl = getRendererContext(renderer);
        if (!gl || gl.isContextLost?.()) {
            throw new Error(`Studio Render lost its WebGL context during ${stage}.`);
        }
        const errors = drainStudioWebGLErrors(renderer);
        if (!errors.length) return true;
        const names = errors.map(error => getStudioWebGLErrorName(gl, error));
        if (session) {
            session.webglErrorCount = (session.webglErrorCount || 0) + errors.length;
            session.lastWebGLErrorStage = stage;
            session.lastWebGLErrors = names.slice();
        }
        throw new Error(`Studio Render WebGL error during ${stage}: ${names.join(', ')}`);
    }

    function quarantineStudioRenderSession(session, reason) {
        if (!session) return;
        session.retireOwnedPreviewOnFinish = true;
        session.retireOwnedPreviewReason = reason;
        if (window.LightflowStudioRenderDiagnostics) {
            window.LightflowStudioRenderDiagnostics.submissionFailure = reason;
        }
    }

    async function waitForStudioGpuFence(renderer, session = null, maxFrames = 180) {
        const fenceStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const finishFenceTelemetry = outcome => {
            if (!session) return;
            const finishedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            const durationMs = Math.max(0, finishedAt - fenceStartedAt);
            session.gpuFenceCount = (session.gpuFenceCount || 0) + 1;
            session.maxGpuFenceMs = Math.max(Number(session.maxGpuFenceMs) || 0, durationMs);
            // Include all waits, not just the largest one. A Studio run may
            // spend most of its wall time in dozens of individually short
            // fences, or in a single cold driver realization.
            const stage = session.gpuFenceStage || 'unspecified';
            const fenceStages = session.gpuFenceStages || (session.gpuFenceStages = {});
            const stageStats = fenceStages[stage] || (fenceStages[stage] = {
                count: 0, totalMs: 0, maxMs: 0
            });
            stageStats.count++;
            stageStats.totalMs += durationMs;
            stageStats.maxMs = Math.max(stageStats.maxMs, durationMs);
            session.lastGpuFenceOutcome = outcome || 'unknown';
            session.lastGpuFenceStage = session.gpuFenceStage || 'unspecified';
            session.lastGpuFenceTile = session.gpuFenceTile || 0;
            session.lastGpuFenceSample = session.gpuFenceSample || 0;
            if (outcome === 'failed') session.gpuFenceFailures = (session.gpuFenceFailures || 0) + 1;
            if (outcome === 'timeout') session.gpuFenceTimeouts = (session.gpuFenceTimeouts || 0) + 1;
            if (window.LightflowStudioRenderDiagnostics) {
                window.LightflowStudioRenderDiagnostics.gpuFenceCount = session.gpuFenceCount;
                window.LightflowStudioRenderDiagnostics.maxGpuFenceMs = session.maxGpuFenceMs;
                window.LightflowStudioRenderDiagnostics.gpuFenceStages = fenceStages;
                window.LightflowStudioRenderDiagnostics.lastGpuFenceOutcome = session.lastGpuFenceOutcome;
                window.LightflowStudioRenderDiagnostics.lastGpuFencePhase = session.gpuPreparationPending ? 'preparation' : 'sample';
                window.LightflowStudioRenderDiagnostics.lastGpuFenceStage = session.lastGpuFenceStage;
                window.LightflowStudioRenderDiagnostics.lastGpuFenceTile = session.lastGpuFenceTile;
                window.LightflowStudioRenderDiagnostics.lastGpuFenceSample = session.lastGpuFenceSample;
                window.LightflowStudioRenderDiagnostics.gpuFenceFailures = session.gpuFenceFailures || 0;
                window.LightflowStudioRenderDiagnostics.gpuFenceTimeouts = session.gpuFenceTimeouts || 0;
            }
        };
        const gl = getRendererContext(renderer);
        const rendererProperties = renderer?.properties;
        const contextInvalid = () => !!session?.studioContextLost || !gl ||
            !!gl.isContextLost?.() || renderer?.properties !== rendererProperties;
        if (contextInvalid()) {
            quarantineStudioRenderSession(session, 'gpu_context_lost');
            if (session) session.studioContextLost = true;
            throw new Error('Studio Render WebGL context was lost while waiting for the GPU.');
        }
        if (typeof gl.fenceSync !== 'function' || typeof gl.clientWaitSync !== 'function') {
            await waitForFrame();
            if (contextInvalid()) {
                quarantineStudioRenderSession(session, 'gpu_context_lost');
                if (session) session.studioContextLost = true;
                throw new Error('Studio Render WebGL context was lost while waiting for the GPU.');
            }
            finishFenceTelemetry('frame_fallback');
            return true;
        }
        let sync = null;
        try {
            sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            if (!sync) {
                finishFenceTelemetry('failed');
                quarantineStudioRenderSession(session, 'gpu_fence_unavailable');
                return false;
            }
            gl.flush();
            // Offline video need not wait for a display refresh to observe a
            // completed fence. Keep the same worst-case 50ms/frame timeout
            // budget, with short asynchronous polls and all loss/error checks.
            const offline = session?.cinematicOffline === true;
            // KHR link completion does not cover ANGLE's first draw-pipeline
            // realization. Keep that cold phase responsive and bounded without
            // applying a steady-state sample timeout to a healthy cold driver.
            const preparing = session?.gpuPreparationPending === true;
            const fenceNow = () => typeof performance !== 'undefined' ? performance.now() : Date.now();
            const fenceDeadline = fenceNow() + (preparing ? 45000 : maxFrames * 50);
            for (let frame = 0; fenceNow() < fenceDeadline && (offline || preparing || frame < maxFrames); frame++) {
                if (contextInvalid()) {
                    if (session) session.studioContextLost = true;
                    throw new Error('Studio Render WebGL context was lost while the GPU was finishing a tile.');
                }
                if (session?.cancelled) {
                    finishFenceTelemetry('cancelled');
                    quarantineStudioRenderSession(session, 'cancelled_gpu_work_pending');
                    return false;
                }
                const status = gl.clientWaitSync(sync, 0, 0);
                if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
                    finishFenceTelemetry('signaled');
                    return true;
                }
                if (status === gl.WAIT_FAILED) {
                    finishFenceTelemetry('failed');
                    quarantineStudioRenderSession(session, 'gpu_fence_failed');
                    return false;
                }
                if (offline) {
                    // Reset nested timer scheduling with a task continuation, but
                    // always include a timer so ANGLE/browser IPC can complete.
                    // Priority continuations alone can starve driver completion.
                    if (typeof window.scheduler?.yield === 'function') await window.scheduler.yield();
                    await new Promise(resolve => setTimeout(resolve, 1));
                } else await waitForFrame();
            }
            if (contextInvalid()) {
                if (session) session.studioContextLost = true;
                throw new Error('Studio Render WebGL context was lost while the GPU was finishing a tile.');
            }
            finishFenceTelemetry('timeout');
            quarantineStudioRenderSession(session, 'gpu_fence_timeout');
            return false;
        } catch (error) {
            quarantineStudioRenderSession(session, 'gpu_fence_exception');
            throw error;
        } finally {
            if (sync && !contextInvalid()) {
                try { gl.deleteSync(sync); } catch (error) {}
            }
        }
    }

    async function requireStudioGpuFence(renderer, session = null, maxFrames = 180) {
        const completed = await waitForStudioGpuFence(renderer, session, maxFrames);
        if (!completed && !session?.cancelled) {
            const location = session?.lastGpuFenceTile
                ? ` Tile ${session.lastGpuFenceTile}/${session.tileCount || '?'} sample ${session.lastGpuFenceSample || '?'}/${session.sampleCount || '?'} (${session.lastGpuFenceStage || 'GPU'}).`
                : '';
            throw new Error('Studio Render GPU fence failed or timed out; refusing to read or reuse incomplete GPU work.' + location);
        }
        return completed;
    }

    function shouldUseStudioGpuAccumulator(renderer, sampleCount = 1) {
        if (Math.max(1, Number(sampleCount) || 1) <= 1) return false;
        if (!renderer?.capabilities?.isWebGL2) return false;
        // Capability-driven only. Vendor/renderer strings are diagnostics, not
        // correctness or feature gates.
        return probeStudioHalfFloatFramebuffer(renderer);
    }

    function createStudioGpuAccumulator(renderer, width, height, linearHDR, sampleCount = 1, premultiplied = false) {
        if (!probeStudioHalfFloatFramebuffer(renderer)) return null;
        const rendererProperties = renderer.properties;
        const targetOptions = {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            type: THREE.HalfFloatType,
            depthBuffer: false,
            stencilBuffer: false
        };
        const averageTarget = new THREE.WebGLRenderTarget(width, height, targetOptions);
        averageTarget.texture.name = 'StudioRender_AverageAdditive';
        averageTarget.texture.generateMipmaps = false;
        if (THREE.LinearEncoding !== undefined) averageTarget.texture.encoding = THREE.LinearEncoding;
        configureViewportPostTarget(averageTarget, width, height);

        const geometry = new (THREE.PlaneGeometry || THREE.PlaneBufferGeometry)(2, 2);
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const scene = new THREE.Scene();
        const accumulationMaterial = new THREE.ShaderMaterial({
            depthTest: false,
            depthWrite: false,
            transparent: true,
            toneMapped: false,
            blending: THREE.CustomBlending,
            blendEquation: THREE.AddEquation,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
            blendEquationAlpha: THREE.AddEquation,
            blendSrcAlpha: THREE.OneFactor,
            blendDstAlpha: THREE.OneFactor,
            uniforms: {
                tSample: { value: null },
                uWeight: { value: 1 / Math.max(1, Number(sampleCount) || 1) },
                uDecodeSRGB: { value: linearHDR ? 0 : 1 },
                uPremultiply: { value: premultiplied ? 1 : 0 }
            },
            vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
            fragmentShader: `
                precision highp float;
                varying vec2 vUv;
                uniform sampler2D tSample;
                uniform float uWeight;
                uniform float uDecodeSRGB;
                uniform float uPremultiply;
                vec3 srgbToLinear(vec3 value) {
                    vec3 lower = value / 12.92;
                    vec3 upper = pow(max((value + 0.055) / 1.055, vec3(0.0)), vec3(2.4));
                    return mix(lower, upper, step(vec3(0.04045), value));
                }
                void main() {
                    vec4 sampleValue = texture2D(tSample, vUv);
                    if (uDecodeSRGB > 0.5) sampleValue.rgb = srgbToLinear(sampleValue.rgb);
                    if (uPremultiply > 0.5) sampleValue.rgb *= sampleValue.a;
                    gl_FragColor = sampleValue * uWeight;
                }
            `
        });
        const resolveMaterial = new THREE.ShaderMaterial({
            depthTest: false,
            depthWrite: false,
            transparent: false,
            toneMapped: false,
            uniforms: {
                tAverage: { value: averageTarget.texture },
                uApplyToneMap: { value: linearHDR ? 1 : 0 },
                uUnpremultiply: { value: premultiplied ? 1 : 0 },
                uCanvasPremultiplied: { value: renderer.getContext?.().getContextAttributes?.()?.premultipliedAlpha ? 1 : 0 },
                uResolution: { value: new THREE.Vector2(width, height) },
                uDitherSeed: { value: 0 }
            },
            vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
            fragmentShader: `
                precision highp float;
                varying vec2 vUv;
                uniform sampler2D tAverage;
                uniform float uApplyToneMap;
                uniform float uUnpremultiply;
                uniform float uCanvasPremultiplied;
                uniform vec2 uResolution;
                uniform float uDitherSeed;
                vec3 neutralToneMap(vec3 color) {
                    color = max(color, vec3(0.0));
                    float startCompression = 0.76;
                    float desaturation = 0.15;
                    float darkest = min(color.r, min(color.g, color.b));
                    float offset = darkest < 0.08
                        ? darkest - 6.25 * darkest * darkest
                        : 0.04;
                    color -= vec3(offset);
                    float peak = max(color.r, max(color.g, color.b));
                    if (peak < startCompression) return max(color, vec3(0.0));
                    float distanceToWhite = 1.0 - startCompression;
                    float compressedPeak = 1.0 - distanceToWhite * distanceToWhite /
                        max(peak + distanceToWhite - startCompression, 0.0001);
                    color *= compressedPeak / max(peak, 0.0001);
                    float amount = 1.0 - 1.0 /
                        (desaturation * max(peak - compressedPeak, 0.0) + 1.0);
                    return mix(color, vec3(compressedPeak), amount);
                }
                vec3 linearToSRGB(vec3 value) {
                    value = max(value, vec3(0.0));
                    vec3 lower = value * 12.92;
                    vec3 upper = 1.055 * pow(value, vec3(1.0 / 2.4)) - 0.055;
                    return mix(lower, upper, step(vec3(0.0031308), value));
                }
                float noise(vec2 pixel) {
                    return fract(sin(dot(pixel + uDitherSeed, vec2(12.9898, 78.233))) * 43758.5453);
                }
                void main() {
                    vec4 averageValue = texture2D(tAverage, vUv);
                    if (uUnpremultiply > 0.5) averageValue.rgb /= max(averageValue.a, 0.00001);
                    vec3 linearColor = uApplyToneMap > 0.5
                        ? neutralToneMap(averageValue.rgb)
                        : max(averageValue.rgb, vec3(0.0));
                    vec3 outputColor = linearToSRGB(linearColor);
                    float dither = (noise(gl_FragCoord.xy) - 0.5) / 255.0;
                    outputColor = clamp(outputColor + dither, 0.0, 1.0);
                    // CanvasTexture uploads straight RGB, while Blockbench's
                    // canvas expects premultiplied sRGB. Encode first, then
                    // restore coverage to avoid a second unpremultiply on copy.
                    if (uCanvasPremultiplied > 0.5) outputColor *= averageValue.a;
                    gl_FragColor = vec4(outputColor, averageValue.a);
                }
            `
        });
        const quad = new THREE.Mesh(geometry, accumulationMaterial);
        quad.frustumCulled = false;
        scene.add(quad);
        let disposed = false;
        let cleared = false;
        // One RGBA16F additive target plus the RGBA8 canvas upload. Compared
        // with the old ping-pong average this halves half-float residency and
        // removes the previous-average texture fetch from every sample.
        const accumulatorBytes = width * height * (8 + 4);
        activeStudioAccumulatorBytes += accumulatorBytes;
        const abandon = () => {
            if (disposed) return;
            disposed = true;
            activeStudioAccumulatorBytes = Math.max(0, activeStudioAccumulatorBytes - accumulatorBytes);
        };
        lastStudioAccumulationMode = linearHDR ? 'gpu_additive_linear_hdr' : 'gpu_additive_linear_sdr';

        const renderFullscreen = material => {
            quad.material = material;
            renderer.render(scene, camera);
        };
        const primePrograms = () => {
            // Framebuffer dimensions do not make GLSL translation/link cheaper.
            // Compile with the exact target/output contexts and a 1x1 viewport so
            // helper programs are discovered before a full-tile draw without doing
            // meaningful raster work. Rendercraft itself is precompiled separately.
            const snapshot = snapshotViewportRendererState(renderer);
            try {
                renderer.setRenderTarget(averageTarget);
                renderer.setViewport(0, 0, 1, 1);
                renderer.setScissorTest(false);
                quad.material = accumulationMaterial;
                renderer.compile(scene, camera);

                renderer.setRenderTarget(null);
                renderer.setViewport(0, 0, 1, 1);
                renderer.setScissorTest(false);
                quad.material = resolveMaterial;
                renderer.compile(scene, camera);
            } finally {
                quad.material = accumulationMaterial;
                restoreViewportRendererState(renderer, snapshot);
            }
            return true;
        };
        return {
            linearHDR,
            abandon,
            texture: averageTarget.texture,
            primePrograms,
            accumulate(sampleIndex, sampleTexture) {
                if (!sampleTexture?.isTexture) return false;
                const snapshot = snapshotViewportRendererState(renderer);
                try {
                    accumulationMaterial.uniforms.tSample.value = sampleTexture;
                    renderer.autoClear = false;
                    renderer.setRenderTarget(averageTarget);
                    renderer.setViewport(0, 0, width, height);
                    renderer.setScissorTest(false);
                    if (!cleared || sampleIndex === 0) {
                        const oldColor = new THREE.Color();
                        renderer.getClearColor?.(oldColor);
                        const oldAlpha = renderer.getClearAlpha?.() ?? 1;
                        renderer.setClearColor?.(0x000000, 0);
                        renderer.clear(true, false, false);
                        renderer.setClearColor?.(oldColor, oldAlpha);
                        cleared = true;
                    }
                    renderFullscreen(accumulationMaterial);
                } finally {
                    restoreViewportRendererState(renderer, snapshot);
                }
                return true;
            },
            resolveToCanvas(seed = 0, texture = averageTarget.texture) {
                resolveMaterial.uniforms.tAverage.value = texture;
                resolveMaterial.uniforms.uDitherSeed.value = Number(seed) || 0;
                renderer.autoClear = true;
                renderer.setRenderTarget(null);
                renderer.setViewport(0, 0, width, height);
                renderer.setScissorTest(false);
                renderer.clear(true, true, true);
                renderFullscreen(resolveMaterial);
            },
            dispose() {
                if (disposed) return;
                abandon();
                if (renderer.properties !== rendererProperties ||
                    isStudioPreviewContextLost({ renderer })) return;
                averageTarget.dispose?.();
                accumulationMaterial.dispose?.();
                resolveMaterial.dispose?.();
                geometry.dispose?.();
            }
        };
    }

    // Cinematics owns these sessions across Studio's per-frame lifetime. No preview history.
    const cinematicTemporalSessions = new Set();

    // A clip owns retention, never a global cross-job cache. Renderer retirement,
    // context loss, changed dimensions/settings, and every job exit release it.
    const cinematicRenderSessions = new Set();
    function createCinematicRenderSession() {
        const project = getActiveProject();
        let lease = null, preview = null, disposed = false;
        const accumulators = new Map();
        const releaseAccumulators = (contextLost = false) => {
            const resources = Array.from(accumulators.values());
            accumulators.clear();
            let failure = null;
            resources.forEach(item => {
                try { if (contextLost) item.resource.abandon?.(); else item.resource.dispose(); }
                catch (error) { failure ||= error; }
            });
            if (failure) throw failure;
        };
        const release = (options = {}) => {
            const previous = lease;
            lease = null;
            if (previous && !previous.pipeline.disposed) previous.pipeline.releaseStudioResources(options);
        };
        const releasePreview = () => {
            if (preview && !isStudioPreviewContextLost(preview)) {
                window.LightflowRenderer?.releaseExternal?.(preview, { hibernate: true, trimPool: true });
            }
            preview = null;
        };
        const session = {
            bindPreview(value) {
                if (disposed || project !== getActiveProject()) return false;
                if (preview !== value) {
                    const contextLost = !!preview && isStudioPreviewContextLost(preview);
                    release({ contextLost }); releaseAccumulators(contextLost); releasePreview(); preview = value;
                }
                return true;
            },
            acquireAccumulator(index, width, height, samples, create) {
                if (disposed) return null;
                const key = [width, height, samples].join(':');
                let item = accumulators.get(index);
                if (item && item.key !== key) { item.resource.dispose(); accumulators.delete(index); item = null; }
                if (!item) {
                    const bytes = width * height * 12;
                    const retainedBytes = Array.from(accumulators.values()).reduce((sum, entry) => sum + entry.bytes, 0);
                    if (retainedBytes + bytes > 192 * 1024 * 1024) return null;
                    const resource = create();
                    if (!resource) return null;
                    item = { key, bytes, resource }; accumulators.set(index, item);
                }
                return item.resource;
            },
            retainBloom(pipeline, key) {
                if (disposed || project !== getActiveProject() || pipeline.disposed) return false;
                if (lease?.pipeline !== pipeline || lease.key !== key) {
                    release();
                    lease = { pipeline, key, primeKey: '' };
                }
                return true;
            },
            bloomPrimed(pipeline, key) {
                return lease?.pipeline === pipeline && lease.primeKey === key && lease.storageKey ===
                    JSON.stringify(pipeline.getActiveTargets?.().map(target => [target.texture?.uuid || target.uuid, target.width, target.height]) || []);
            },
            markBloomPrimed(pipeline, key) {
                if (lease?.pipeline === pipeline) {
                    lease.primeKey = key;
                    lease.storageKey = JSON.stringify(pipeline.getActiveTargets?.().map(target => [target.texture?.uuid || target.uuid, target.width, target.height]) || []);
                }
            },
            retainsBloom(pipeline) { return !disposed && lease?.pipeline === pipeline; },
            releaseRenderer(renderer, options = {}) {
                if (lease?.pipeline.renderer === renderer) release(options);
                // The renderer retirement path owns external cleanup.
                if (preview?.renderer === renderer) { releaseAccumulators(options.contextLost === true); preview = null; }
            },
            dispose() {
                if (disposed) return;
                disposed = true;
                const contextLost = !!preview && isStudioPreviewContextLost(preview);
                try { release({ contextLost }); }
                finally {
                    try { releaseAccumulators(contextLost); }
                    finally {
                        try { releasePreview(); }
                        finally { cinematicRenderSessions.delete(session); }
                    }
                }
            }
        };
        cinematicRenderSessions.add(session);
        return session;
    }

    function getCinematicSampleJitters(frame, count) {
        // Antithetic Halton pairs: exactly centered at every 2/4/8-sample frame.
        // One-sample diagnostic mode is centered over its 16-frame cycle.
        const halton = (n, base) => {
            let value = 0, scale = 1;
            while (n > 0) { scale /= base; value += (n % base) * scale; n = Math.floor(n / base); }
            return value;
        };
        const phase = ((Math.trunc(frame) % 16) + 16) % 16;
        return Array.from({ length: count }, (_, i) => {
            const pair = count === 1 ? Math.floor(phase / 2) : (phase * count / 2 + Math.floor(i / 2)) % 32;
            const sign = (count === 1 ? phase : i) % 2 ? -1 : 1;
            return { x: sign * (halton(pair + 1, 2) - 0.5), y: sign * (halton(pair + 1, 3) - 0.5) };
        });
    }

    function cinematicHistoryResetReason(previous, current) {
        if (!previous) return 'first_frame';
        for (const key of ['project', 'renderer', 'sequence', 'camera', 'mode', 'layout', 'configuration']) {
            if (previous[key] !== current[key]) return key;
        }
        if (current.cut) return 'camera_cut';
        if (previous.projection !== current.projection) return 'projection';
        if (previous.pose && current.pose) {
            const dot = Math.abs(previous.pose.quaternion.reduce((sum, value, i) => sum + value * current.pose.quaternion[i], 0));
            if (dot < Math.cos(Math.PI / 8) || Math.abs(Math.log(current.pose.fov / previous.pose.fov)) > .25) return 'camera_cut';
        }
        if (current.frame !== previous.frame + 1) return 'frame_discontinuity';
        if (!(current.time > previous.time) || Math.abs(current.time - previous.time - current.step) > 1e-5) return 'seek';
        if (current.scene !== previous.scene) return 'scene_change';
        return '';
    }

    const cinematicTemporalTimeUsage = new WeakMap();
    function cinematicMaterialUsesTime(material) {
        let cached = cinematicTemporalTimeUsage.get(material);
        if (!cached || cached.vertex !== material.vertexShader || cached.fragment !== material.fragmentShader) {
            const text = (material.vertexShader || '') + '\n' + (material.fragmentShader || '');
            // A declaration alone is harmless. Without per-object velocity, a
            // procedural shader that reads its clock must reject changing history.
            cached = { vertex: material.vertexShader, fragment: material.fragmentShader,
                used: (text.match(/\buTime\b/g) || []).length > 1 };
            cinematicTemporalTimeUsage.set(material, cached);
        }
        return cached.used;
    }

    function inspectCinematicTemporalScene(scene) {
        // Include external chunks, batch proxies, lights, and arbitrary scene meshes.
        // General deformation/transparent motion has no velocity contract yet: use current-frame spatial AA.
        const parts = [];
        let unsafe = '';
        scene?.updateMatrixWorld?.(true);
        scene?.traverseVisible?.(object => {
            if (!object.isMesh && !object.isPoints && !object.isSprite && !object.isLight) return;
            parts.push(object.uuid, ...(object.matrixWorld?.elements || []));
            if (object.isLight) parts.push(object.intensity, object.color?.getHex?.(), object.distance, object.decay);
            if (object.isSkinnedMesh || object.isInstancedMesh || object.isPoints || object.isSprite || object.morphTargetInfluences?.some(Boolean)) unsafe = 'deformation_or_particles';
            const geometry = object.geometry;
            if (geometry) {
                parts.push(geometry.uuid, geometry.index?.version, geometry.drawRange?.count);
                for (const [name, attribute] of Object.entries(geometry.attributes || {})) {
                    if (name !== 'highlight') parts.push(name, attribute.version, attribute.count);
                }
            }
            for (const material of (Array.isArray(object.material) ? object.material : [object.material])) {
                if (!material || material.visible === false) continue;
                const alphaTest = getSemanticAlphaTest(material);
                parts.push(material.uuid, material.version, material.opacity, alphaTest, material.side,
                    material.color?.getHex?.(), material.emissive?.getHex?.(), material.roughness, material.metalness);
                if ((material.transparent && !(alphaTest > 0)) || material.opacity < 1 ||
                    (material.blending !== undefined && material.blending !== THREE.NormalBlending && material.blending !== THREE.NoBlending)) unsafe = 'transparency';
                for (const name of ['map', 'alphaMap', 'normalMap', 'roughnessMap', 'emissiveMap']) {
                    const texture = material[name];
                    if (texture) parts.push(name, texture.uuid, texture.version, ...(texture.matrix?.elements || []));
                }
                for (const [name, uniform] of Object.entries(material.uniforms || {})) {
                    const value = uniform?.value;
                    if (value?.isTexture) parts.push(name, value.uuid, value.version);
                    else if ((/^(TEXTURE_|PBR_|BEVEL_|ROUGH|METAL|EMISS|ALPHA|AUTO)/.test(name) ||
                        (name === 'uTime' && cinematicMaterialUsesTime(material))) &&
                        (typeof value === 'number' || typeof value === 'boolean')) parts.push(name, value);
                }
                // Unknown procedural shaders cannot promise deterministic deformation/coverage.
                if (material.isShaderMaterial && !material.uniforms?.SA_RENDERCRAFT_OUTPUT_MODE &&
                    !/^SA_classic_/.test(material.name || '')) unsafe = 'custom_shader';
            }
        });
        return { signature: parts.join('|'), unsafe };
    }

    function createCinematicTemporalTile(renderer, width, height, samples) {
        const owned = [];
        const own = resource => { if (resource) owned.push(resource); return resource; };
        try {
        const accumulator = own(createStudioGpuAccumulator(renderer, width, height, false, samples, true));
        if (!accumulator) return null;
        const makeTarget = (name, type, filter) => {
            const target = new THREE.WebGLRenderTarget(width, height, { type, format: THREE.RGBAFormat,
                minFilter: filter, magFilter: filter, depthBuffer: false, stencilBuffer: false });
            target.texture.name = name;
            target.texture.generateMipmaps = false;
            own(target);
            return target;
        };
        const colors = [0, 1].map(i => makeTarget('CinematicHistoryColor' + i, THREE.HalfFloatType, THREE.LinearFilter));
        const depths = [0, 1].map(i => makeTarget('CinematicHistoryDepth' + i, THREE.UnsignedByteType, THREE.NearestFilter));
        const upload = own(new THREE.CanvasTexture(renderer.domElement));
        upload.generateMipmaps = false;
        upload.minFilter = upload.magFilter = THREE.LinearFilter;
        const vertexShader = 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
        const depthMaterial = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false,
            uniforms: { tDepth: { value: null }, uOffset: { value: new THREE.Vector2() } }, vertexShader,
            fragmentShader: `precision highp float;
                #include <packing>
                varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 uOffset;
                void main(){float d=texture2D(tDepth,clamp(vUv+uOffset,0.,1.)).r;
                    gl_FragColor=d>=1. ? vec4(1.) : packDepthToRGBA(d);}` });
        own(depthMaterial);
        const resolveMaterial = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false,
            uniforms: { tCurrent: { value: null }, tHistory: { value: null }, tDepth: { value: null }, tPreviousDepth: { value: null },
                uTexel: { value: new THREE.Vector2(1 / width, 1 / height) }, uColorOffset: { value: new THREE.Vector2() },
                uInverseVP: { value: new THREE.Matrix4() },
                uPreviousVP: { value: new THREE.Matrix4() }, uPreviousInverseProjection: { value: new THREE.Matrix4() },
                uWeight: { value: 0 }, uStaticHistory: { value: false } }, vertexShader,
            fragmentShader: `precision highp float;
                #include <packing>
                varying vec2 vUv;
                uniform sampler2D tCurrent,tHistory,tDepth,tPreviousDepth;
                uniform vec2 uTexel,uColorOffset; uniform float uWeight; uniform bool uStaticHistory;
                uniform mat4 uInverseVP,uPreviousVP,uPreviousInverseProjection;
                vec3 yc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),.5*c.r-.5*c.b,-.25*c.r+.5*c.g-.25*c.b);}
                vec3 rgb(vec3 c){return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
                float distanceAt(vec2 uv,float d){vec4 p=uPreviousInverseProjection*vec4(uv*2.-1.,d*2.-1.,1.);return abs(p.z/p.w);}
                void main(){
                    vec4 current=texture2D(tCurrent,vUv+uColorOffset);
                    if(uWeight<=0.){gl_FragColor=current;return;}
                    // Exact same VP + inspected scene: integrate coverage too.
                    // Motion rejection/variance clipping would bias static thin
                    // edges toward whichever jitter happens to cover them now.
                    if(uStaticHistory){gl_FragColor=mix(current,texture2D(tHistory,vUv),uWeight);return;}
                    float depth=unpackRGBAToDepth(texture2D(tDepth,vUv));
                    vec4 world=uInverseVP*vec4(vUv*2.-1.,depth*2.-1.,1.);
                    vec4 oldClip=uPreviousVP*world;
                    vec3 oldNdc=oldClip.xyz/oldClip.w; vec2 oldUv=oldNdc.xy*.5+.5;
                    float weight=uWeight;
                    if(oldClip.w<=0. || depth>=.999999 || any(lessThan(oldUv,uTexel*.5)) ||
                        any(greaterThan(oldUv,vec2(1.)-uTexel*.5)) || abs(oldNdc.z)>1.) weight=0.;
                    float oldDepth=unpackRGBAToDepth(texture2D(tPreviousDepth,oldUv));
                    float predicted=distanceAt(oldUv,oldNdc.z*.5+.5), observed=distanceAt(oldUv,oldDepth);
                    // Relative view distance, independent of near/far and perspective/ortho depth packing.
                    if(abs(predicted-observed)>max(.001,predicted*.003)) weight=0.;
                    vec3 lo=vec3(1e10),hi=vec3(-1e10),mean=vec3(0.),moment=vec3(0.);
                    float alphaLo=1.,alphaHi=0.;
                    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
                        vec4 s=texture2D(tCurrent,vUv+uColorOffset+vec2(float(x),float(y))*uTexel);
                        vec3 c=yc(s.rgb); lo=min(lo,c);hi=max(hi,c);mean+=c;moment+=c*c;
                        alphaLo=min(alphaLo,s.a);alphaHi=max(alphaHi,s.a);
                    }
                    mean/=9.; vec3 sigma=sqrt(max(moment/9.-mean*mean,vec3(0.)));
                    lo=max(lo,mean-1.5*sigma); hi=min(hi,mean+1.5*sigma);
                    vec4 history=texture2D(tHistory,oldUv); vec3 h=yc(history.rgb),c=yc(current.rgb);
                    // Motion and changing highlights reduce confidence before clipping.
                    float pixels=length((oldUv-vUv)/uTexel);
                    weight*=exp2(-pixels/32.);
                    weight*=1.-smoothstep(.1,.5,abs(h.x-c.x)/max(.05,max(h.x,c.x)));
                    if(abs(history.a-current.a)>.5) weight=0.;
                    gl_FragColor=vec4(mix(current.rgb,max(rgb(clamp(h,lo,hi)),vec3(0.)),weight),
                        mix(current.a,clamp(history.a,alphaLo,alphaHi),weight));
                }` });
        own(resolveMaterial);
        const geometry = own(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene();
        const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const quad = new THREE.Mesh(geometry, depthMaterial);
        quad.frustumCulled = false;
        scene.add(quad);
        let index = 0, age = 0, depthCaptured = false, disposed = false;
        const previousVP = new THREE.Matrix4(), previousInverseProjection = new THREE.Matrix4();
        const draw = (material, target) => {
            const snapshot = snapshotViewportRendererState(renderer);
            try {
                renderer.autoClear = true; renderer.setRenderTarget(target);
                renderer.setViewport(0, 0, width, height); renderer.setScissorTest(false);
                quad.material = material; renderer.render(scene, camera);
            } finally { restoreViewportRendererState(renderer, snapshot); }
        };
        return {
            width, height, samples, bytes: width * height * 36,
            begin(reset) { if (reset) age = 0; depthCaptured = false; },
            captureDepth(texture, jitter) {
                if (!texture?.isTexture) throw new Error('Cinematic temporal depth unavailable; using spatial reference.');
                depthMaterial.uniforms.tDepth.value = texture;
                depthMaterial.uniforms.uOffset.value.set(-jitter.x / width, jitter.y / height);
                resolveMaterial.uniforms.uColorOffset.value.copy(depthMaterial.uniforms.uOffset.value).multiplyScalar(samples === 1 ? 1 : 0);
                draw(depthMaterial, depths[index]); depthCaptured = true;
            },
            accumulate(sample) { upload.needsUpdate = true; accumulator.accumulate(sample, upload); },
            resolve(unjitteredCamera) {
                if (!depthCaptured) throw new Error('Cinematic temporal depth was not captured; using spatial reference.');
                const vp = new THREE.Matrix4().multiplyMatrices(unjitteredCamera.projectionMatrix, unjitteredCamera.matrixWorldInverse);
                const u = resolveMaterial.uniforms;
                u.tCurrent.value = accumulator.texture; u.tHistory.value = colors[1 - index].texture;
                u.tDepth.value = depths[index].texture; u.tPreviousDepth.value = depths[1 - index].texture;
                u.uInverseVP.value.copy(vp).invert(); u.uPreviousVP.value.copy(previousVP);
                u.uPreviousInverseProjection.value.copy(previousInverseProjection);
                u.uWeight.value = age / (age + 1);
                u.uStaticHistory.value = age > 0 && vp.equals(previousVP);
                draw(resolveMaterial, colors[index]);
                accumulator.resolveToCanvas(0, colors[index].texture);
                previousVP.copy(vp);
                previousInverseProjection.copy(unjitteredCamera.projectionMatrix).invert();
                index = 1 - index; age = depthCaptured ? Math.min(age + 1, 7) : 0;
                return { age, depthCaptured };
            },
            dispose() {
                if (disposed) return; disposed = true;
                owned.forEach(resource => resource.dispose());
            }
        };
        } catch (error) {
            owned.forEach(resource => resource.dispose());
            throw error;
        }
    }

    function createCinematicTemporalSession() {
        let previous = null, scenePrevious = null, renderer = null, lostListener = null, disposed = false;
        const tiles = new Map();
        const clear = () => { tiles.forEach(tile => tile.dispose()); tiles.clear(); previous = null; };
        const session = {
            diagnostics: null,
            prepare(metadata, scene) {
                if (disposed) return false;
                const inspected = inspectCinematicTemporalScene(scene);
                const sceneChanged = scenePrevious !== null && scenePrevious !== inspected.signature;
                scenePrevious = inspected.signature;
                const current = { ...metadata, scene: inspected.signature };
                let reason = cinematicHistoryResetReason(previous, current);
                if (renderer !== metadata.renderer) {
                    renderer?.domElement?.removeEventListener('webglcontextlost', lostListener);
                    clear(); renderer = metadata.renderer;
                    lostListener = () => { clear(); scenePrevious = null; };
                    renderer.domElement?.addEventListener('webglcontextlost', lostListener);
                }
                if (reason) clear();
                const fallback = inspected.unsafe || (sceneChanged ? 'scene_motion' : '') ||
                    (typeof window.LightflowRenderer?.renderExternal !== 'function' ? 'missing_frame_resources' : '') ||
                    (!renderer.capabilities?.isWebGL2 || !probeStudioHalfFloatFramebuffer(renderer) ? 'unsupported_gpu' : '') ||
                    (metadata.bytes > 384 * 1024 * 1024 ? 'memory_budget' : '');
                if (fallback) clear();
                previous = fallback ? null : current;
                session.diagnostics = { active: !fallback, fallback, reset: reason, tiles: 0, bytes: 0,
                    accumulation: 'linearized_display_rgba16f', objectMotion: 'spatial_same_sample_count' };
                return !fallback;
            },
            tile(key, width, height, samples) {
                if (disposed) return null;
                let tile = tiles.get(key);
                if (!tile) {
                    tile = createCinematicTemporalTile(renderer, width, height, samples);
                    if (!tile) throw new Error('Cinematic temporal allocation unavailable; using spatial reference.');
                    tiles.set(key, tile);
                }
                if (tile) tile.begin(!!session.diagnostics?.reset);
                session.diagnostics.tiles = tiles.size;
                session.diagnostics.bytes = Array.from(tiles.values()).reduce((sum, item) => sum + item.bytes, 0);
                return tile;
            },
            reset() { clear(); scenePrevious = null; },
            releaseRenderer(value) {
                if (renderer !== value) return;
                clear(); scenePrevious = null;
                renderer?.domElement?.removeEventListener('webglcontextlost', lostListener); renderer = null;
            },
            dispose() {
                if (disposed) return; disposed = true; clear();
                renderer?.domElement?.removeEventListener('webglcontextlost', lostListener);
                cinematicTemporalSessions.delete(session); renderer = null; scenePrevious = null;
            }
        };
        cinematicTemporalSessions.add(session);
        return session;
    }

    function createViewportPostTarget(
        width,
        height,
        name,
        depthBuffer = false,
        hdr = false,
        renderer = null
    ) {
        const useHalfFloat = hdr && supportsViewportHalfFloat(renderer);
        const target = new THREE.WebGLRenderTarget(width, height, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
            depthBuffer,
            stencilBuffer: false
        });
        target.texture.name = name;
        target.texture.userData = target.texture.userData || {};
        target.texture.userData.studioRenderHDR = useHalfFloat;
        target.texture.generateMipmaps = false;
        configureViewportPostTarget(target, width, height);
        return target;
    }

    function restoreViewportRendererState(renderer, snapshot) {
        if (!renderer || !snapshot) return;
        if (snapshot.target) {
            if (snapshot.targetViewport && snapshot.target.viewport) snapshot.target.viewport.copy(snapshot.targetViewport);
            if (snapshot.targetScissor && snapshot.target.scissor) snapshot.target.scissor.copy(snapshot.targetScissor);
            snapshot.target.scissorTest = snapshot.targetScissorTest;
            renderer.setRenderTarget?.(snapshot.target);
        } else {
            renderer.setRenderTarget?.(null);
            if (snapshot.viewport) renderer.setViewport?.(snapshot.viewport);
            if (snapshot.scissor) renderer.setScissor?.(snapshot.scissor);
            renderer.setScissorTest?.(snapshot.scissorTest);
        }
        renderer.autoClear = snapshot.autoClear;
        renderer.setClearColor?.(snapshot.clearColor, snapshot.clearAlpha);
        if (renderer.shadowMap && snapshot.shadowAutoUpdate !== undefined) {
            renderer.shadowMap.autoUpdate = snapshot.shadowAutoUpdate;
        }
    }

    function snapshotViewportRendererState(renderer) {
        const target = renderer.getRenderTarget?.() || null;
        const clearColor = new THREE.Color();
        renderer.getClearColor?.(clearColor);
        return {
            target,
            targetViewport: target?.viewport?.clone?.() || null,
            targetScissor: target?.scissor?.clone?.() || null,
            targetScissorTest: target?.scissorTest ?? false,
            viewport: renderer.getViewport?.(new THREE.Vector4()) || null,
            currentViewport: renderer.getCurrentViewport?.(new THREE.Vector4()) || null,
            scissor: renderer.getScissor?.(new THREE.Vector4()) || null,
            scissorTest: renderer.getScissorTest?.() ?? false,
            autoClear: renderer.autoClear,
            clearColor,
            clearAlpha: renderer.getClearAlpha?.() ?? 1,
            shadowAutoUpdate: renderer.shadowMap?.autoUpdate
        };
    }

    function getBloomVisualProfile(state, profile, preview, frameRect = null) {
        const pixelRatio = Math.max(0.01, Number(preview?.renderer?.getPixelRatio?.()) || 1);
        const viewportHeight = toNumber(preview?.height || preview?.node?.clientHeight ||
            preview?.canvas?.clientHeight || (preview?.canvas?.height / pixelRatio), 540);
        const referenceHeight = Math.max(1, toNumber(frameRect?.height, viewportHeight));
        const legalDimension = Math.max(1, Math.min(Number(profile.maxDimension) || 4096,
            Number(window.LightflowRenderer?.getCapabilities?.(preview?.renderer)?.maxTextureSize) || 4096));
        if (state?.bloomVisualBase === profile && state.bloomVisualHeight === referenceHeight &&
            state.bloomVisualLimit === legalDimension) return state.bloomVisualProfile;
        const visualProfile = {...profile, visualReferenceHeight: referenceHeight,
            visualMaxDimension: legalDimension, downsampleKernel:'hq13_karis_first', upsampleKernel:'tent9'};
        if (state) {
            state.bloomVisualBase = profile; state.bloomVisualHeight = referenceHeight;
            state.bloomVisualLimit = legalDimension; state.bloomVisualProfile = visualProfile;
        }
        return visualProfile;
    }

    function createBloomLevelPlan(width, height, settings, profile) {
        if (settings.bloomProfileSources?.length) {
            const plans = settings.bloomProfileSources.map(source => createBloomLevelPlan(width, height, source, profile));
            const levels = plans.reduce((longest, plan) => plan.length > longest.length ? plan : longest, []);
            // Preserve each spatial band's energy. Merely taking the larger
            // radius/strength still redistributes normalized weights and dims
            // some geometry halos when Environment's profile is enabled.
            return levels.map((level, index) => ({ ...level,
                weight: Math.max(...plans.map(plan => plan[index]?.weight || 0)) }));
        }
        const haloRadius = clamp(toNumber(settings.bloom_radius, DEFAULT_SETTINGS.bloom_radius), 1, 128);
        const referenceHeight = Math.max(1, Number(profile.visualReferenceHeight) || 540);
        const referenceScale = 2 / 3;
        const referenceLevels = clamp(2 + Math.ceil(Math.log2(1 + haloRadius / 4)), 2, 6);
        const aspect = Math.max(1, width) / Math.max(1, height);
        const legalDimension = Math.max(1, Number(profile.visualMaxDimension) || Number(profile.maxDimension) || 4096);
        const referenceMaskHeight = Math.max(1, Math.min(referenceHeight * referenceScale, legalDimension / Math.max(1, aspect)));
        const levels = [{width: Math.max(1,width), height: Math.max(1,height),index:0,weight:0}];
        while(levels[levels.length-1].height/2 > referenceMaskHeight){
            const previous=levels[levels.length-1];
            levels.push({width:Math.max(1,Math.round(previous.width/2)),height:Math.max(1,Math.round(previous.height/2)),index:levels.length,weight:0});
        }
        const referenceIndices=[];
        if(levels[levels.length-1].height > referenceMaskHeight + .5){
            levels.push({width:Math.max(1,Math.round(referenceMaskHeight*aspect)),height:Math.max(1,Math.round(referenceMaskHeight)),index:levels.length,weight:0});
        }
        // The unfiltered band remains the full-resolution source, preserving the hot core.
        referenceIndices.push(0);
        for(let index=1;index<referenceLevels;index++){
            const targetHeight=Math.max(1,Math.round(referenceMaskHeight/Math.pow(2,index)));
            levels.push({width:Math.max(1,Math.round(targetHeight*aspect)),height:targetHeight,index:levels.length,weight:0});
            referenceIndices.push(levels.length-1);
        }
        const strength = clamp(toNumber(settings.bloom_strength, DEFAULT_SETTINGS.bloom_strength), 0, 3);
        const coreStrength = clamp(toNumber(settings.bloom_core_strength, DEFAULT_SETTINGS.bloom_core_strength), 0, 2);
        const haloStrength = clamp(toNumber(settings.bloom_halo_strength, DEFAULT_SETTINGS.bloom_halo_strength), 0, 2);
        const coreRadius = clamp(toNumber(settings.bloom_core_radius, DEFAULT_SETTINGS.bloom_core_radius), 0.25, 12);
        const coreSigma = Math.max(0.55, Math.log2(coreRadius + 1) * 0.55);
        const haloCenter = clamp(Math.log2(Math.max(2, haloRadius * referenceScale)) - 0.5, 1, referenceLevels - 1);
        const haloSigma = Math.max(0.8, haloCenter * 0.42);
        const indices = Array.from({length:referenceLevels}, (_,index)=>index);
        const coreRaw = indices.map(index=>Math.exp(-(index*index)/(2*coreSigma*coreSigma)));
        const haloRaw = indices.map(index=>Math.exp(-Math.pow(index-haloCenter,2)/(2*haloSigma*haloSigma)));
        const coreTotal = Math.max(0.000001, coreRaw.reduce((sum,value)=>sum+value,0));
        const haloTotal = Math.max(0.000001, haloRaw.reduce((sum,value)=>sum+value,0));
        indices.forEach(index=>{
            const weight = strength*(coreStrength*coreRaw[index]/coreTotal + haloStrength*haloRaw[index]/haloTotal);
            levels[referenceIndices[index]].weight += weight;
        });
        return levels;
    }

    function getAdaptiveBloomProfile(state, baseProfile) {
        if (!baseProfile?.adaptive) return baseProfile;
        const states = baseProfile.scaleStates || [0.25, 1 / 3, 0.5, 2 / 3];
        const tier = clamp(Math.round(Number(state.adaptiveTier ?? baseProfile.tier ?? 2)), 0, states.length - 1);
        if (
            state.adaptiveProfileBase === baseProfile &&
            state.adaptiveProfileTier === tier &&
            state.adaptiveProfile
        ) {
            return state.adaptiveProfile;
        }
        state.adaptiveProfileBase = baseProfile;
        state.adaptiveProfileTier = tier;
        state.adaptiveProfile = {
            ...baseProfile,
            scale: states[tier],
            maxLevels: tier <= 1 ? 4 : (tier >= 3 ? 6 : 5),
            downsampleKernel: tier <= 1 ? 'dual_kawase' : 'hq13_karis_first',
            upsampleKernel: tier <= 1 ? 'bilinear' : 'tent9',
            tier
        };
        return state.adaptiveProfile;
    }

    // PNG/source-over cannot carry pure additive light independently of alpha.
    // Encode the halo with the smallest useful coverage (its display peak),
    // keeping opaque composition and bloom-disabled coverage unchanged.
    const BLOOM_ALPHA_COMPOSITE_FRAGMENT = /* glsl */`
        vec4 composeBloomCoverage(vec4 beauty, vec3 bloom, bool inputPremultiplied) {
            float coverage = clamp(beauty.a, 0.0, 1.0);
            vec3 base = coverage > 0.000001
                ? (inputPremultiplied ? beauty.rgb / coverage : beauty.rgb)
                : vec3(0.0);
            // Add light to the visible, associated beauty. A faint rim can
            // have saturated straight RGB; adding before applying coverage
            // clipped Bloom away until that rim's alpha reached zero.
            vec3 associatedBase = base * coverage;
            vec3 combined = clamp(linearToSRGB(srgbToLinear(associatedBase) + bloom), 0.0, 1.0);
            vec3 light = max(combined - associatedBase, vec3(0.0));
            float halo = clamp(max(light.r, max(light.g, light.b)), 0.0, 1.0);
            float alpha = coverage + (1.0 - coverage) * halo;
            vec3 premultiplied = associatedBase + light;
            vec3 color = alpha > 0.000001 ? premultiplied / alpha : vec3(0.0);
            return vec4(clamp(color, 0.0, 1.0), alpha);
        }
    `;

    class LightflowBloomPipeline {
        constructor(renderer, preview = null) {
            this.renderer = renderer;
            this.preview = preview;
            this.rendererProperties = renderer.properties;
            this.capabilities = window.LightflowRenderer?.getCapabilities?.(renderer, { probeHalfFloat: true }) || null;
            this.generation = Number(this.capabilities?.generation) || 0;
            this.useHalfFloat = !!(
                THREE.HalfFloatType !== undefined &&
                this.capabilities?.halfFloatRenderable
            );
            this.sourceTarget = null;
            this.compatibilityTarget = null;
            this.downTargets = [];
            this.upTargets = [];
            this.studioGlobalTarget = null;
            this.studioSampleTarget = null;
            this.studioAverageTargets = [null, null];
            this.lastResult = null;
            this.lastDiagnostics = null;
            this.levelPlanCacheKey = '';
            this.levelPlanCache = null;
            this.disposed = false;
            this.createResources();
        }

        getLevelPlan(width, height, settings, profile) {
            const key = [
                width,
                height,
                clamp(toNumber(settings?.bloom_radius, DEFAULT_SETTINGS.bloom_radius), 1, 128),
                clamp(toNumber(settings?.bloom_strength, DEFAULT_SETTINGS.bloom_strength), 0, 3),
                clamp(toNumber(settings?.bloom_core_strength, DEFAULT_SETTINGS.bloom_core_strength), 0, 2),
                clamp(toNumber(settings?.bloom_halo_strength, DEFAULT_SETTINGS.bloom_halo_strength), 0, 2),
                clamp(toNumber(settings?.bloom_core_radius, DEFAULT_SETTINGS.bloom_core_radius), 0.25, 12),
                settings?.bloomProfileSources?.map(source => [source.bloom_radius, source.bloom_strength,
                    source.bloom_core_strength, source.bloom_halo_strength, source.bloom_core_radius].join(',')).join(';') || '',
                Number(profile?.scale) || 0,
                Number(profile?.maxLevels) || 0,
                Number(profile?.minMipSize) || 0,
                Number(profile?.visualReferenceHeight) || 0,
                Number(profile?.visualMaxDimension) || 0
            ].join('|');
            if (key === this.levelPlanCacheKey && this.levelPlanCache) {
                return this.levelPlanCache;
            }
            this.levelPlanCacheKey = key;
            this.levelPlanCache = createBloomLevelPlan(width, height, settings, profile);
            return this.levelPlanCache;
        }

        createResources() {
            const vertexShader = `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = vec4(position.xy, 0.0, 1.0);
                }
            `;
            this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
            this.scene = new THREE.Scene();
            this.geometry = new (THREE.PlaneGeometry || THREE.PlaneBufferGeometry)(2, 2);
            this.quad = new THREE.Mesh(this.geometry, null);
            this.quad.frustumCulled = false;
            this.scene.add(this.quad);

            this.extractMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    tEmission: { value: null },
                    uFrameRegion_tEmission: { value: new THREE.Vector4(1, 1, 0, 0) },
                    tScene: { value: null },
                    uFrameRegion_tScene: { value: new THREE.Vector4(1, 1, 0, 0) },
                    tCompatibility: { value: null },
                    tDepth: { value: null },
                    uFrameRegion_tDepth: { value: new THREE.Vector4(1, 1, 0, 0) },
                    uHasEmission: { value: 0 },
                    uHasScene: { value: 0 },
                    uHasCompatibility: { value: 0 },
                    uHasDepth: { value: 0 },
                    uEmissionUsesCoverageAlpha: { value: 0 },
                    uUvScale: { value: new THREE.Vector2(1, 1) },
                    uUvOffset: { value: new THREE.Vector2(0, 0) },
                    uThreshold: { value: DEFAULT_SETTINGS.bloom_threshold },
                    uSoftKnee: { value: DEFAULT_SETTINGS.bloom_soft_knee },
                    uHDRStrength: { value: DEFAULT_SETTINGS.bloom_hdr_strength },
                    uEmissiveStrength: { value: DEFAULT_SETTINGS.bloom_emissive_strength },
                    uOcclusion: { value: 1 }
                },
                vertexShader,
                fragmentShader: `
                    precision highp float;
                    varying vec2 vUv;
                    uniform sampler2D tEmission;
 uniform vec4 uFrameRegion_tEmission;
 #define SA_FRAME_UV_tEmission(uv) clamp((uv)*uFrameRegion_tEmission.xy,uFrameRegion_tEmission.zw,uFrameRegion_tEmission.xy-uFrameRegion_tEmission.zw)

                    uniform sampler2D tScene;
 uniform vec4 uFrameRegion_tScene;
 #define SA_FRAME_UV_tScene(uv) clamp((uv)*uFrameRegion_tScene.xy,uFrameRegion_tScene.zw,uFrameRegion_tScene.xy-uFrameRegion_tScene.zw)

                    uniform sampler2D tCompatibility;
                    uniform sampler2D tDepth;
 uniform vec4 uFrameRegion_tDepth;
 #define SA_FRAME_UV_tDepth(uv) clamp((uv)*uFrameRegion_tDepth.xy,uFrameRegion_tDepth.zw,uFrameRegion_tDepth.xy-uFrameRegion_tDepth.zw)

                    uniform float uHasEmission;
                    uniform float uHasScene;
                    uniform float uHasCompatibility;
                    uniform float uHasDepth;
                    uniform float uEmissionUsesCoverageAlpha;
                    uniform vec2 uUvScale;
                    uniform vec2 uUvOffset;
                    uniform float uThreshold;
                    uniform float uSoftKnee;
                    uniform float uHDRStrength;
                    uniform float uEmissiveStrength;
                    uniform float uOcclusion;

                    vec3 decodeBloomSignal(vec3 encodedColor) {
                        return exp2(clamp(encodedColor, vec3(0.0), vec3(1.0)) * 4.0874628413) - vec3(1.0);
                    }
                    vec3 srgbToLinear(vec3 color) {
                        vec3 lower = color / 12.92;
                        vec3 upper = pow(max((color + 0.055) / 1.055, vec3(0.0)), vec3(2.4));
                        return mix(lower, upper, step(vec3(0.04045), color));
                    }
                    float bloomContribution(float signal) {
                        if (signal <= 0.000001) return 0.0;
                        if (uSoftKnee <= 0.000001 || uThreshold <= 0.000001) {
                            return clamp((signal - uThreshold) / signal, 0.0, 1.0);
                        }
                        float knee = max(uThreshold * uSoftKnee, 0.00001);
                        float soft = clamp(signal - uThreshold + knee, 0.0, 2.0 * knee);
                        soft = soft * soft / max(4.0 * knee, 0.00001);
                        return clamp(max(signal - uThreshold, soft) / signal, 0.0, 1.0);
                    }
                    void main() {
                        vec2 uv = uUvOffset + vUv * uUvScale;
                        vec3 emission = vec3(0.0);
                        float coverage = 0.0;
                        float compatibilityCoverage = 0.0;
                        if (uHasDepth > 0.5) {
                            coverage = 1.0 - step(0.99999, texture2D(tDepth, SA_FRAME_UV_tDepth(uv)).x);
                        }
                        if (uHasEmission > 0.5) {
                            vec4 encoded = texture2D(tEmission, SA_FRAME_UV_tEmission(uv));
                            float emissionCoverage = mix(1.0, encoded.a, uEmissionUsesCoverageAlpha);
                            emission = decodeBloomSignal(encoded.rgb) * uEmissiveStrength * emissionCoverage;
                            coverage = max(coverage, encoded.a * uEmissionUsesCoverageAlpha);
                        }
                        if (uHasCompatibility > 0.5) {
                            vec4 compatibility = texture2D(tCompatibility, uv);
                            emission += max(compatibility.rgb, vec3(0.0)) * uEmissiveStrength;
                            compatibilityCoverage = compatibility.a;
                            // Sky/cloud coverage suppresses duplicate background HDR.
                            // It is not geometric occlusion of the blurred halo.
                        }
                        vec3 sceneSignal = vec3(0.0);
                        if (uHasScene > 0.5) {
                            vec4 sceneSample = texture2D(tScene, SA_FRAME_UV_tScene(uv));
                            sceneSignal = srgbToLinear(sceneSample.rgb) * uHDRStrength * sceneSample.a;
                            if (uHasCompatibility > 0.5 && uHasDepth > 0.5) {
                                float depth = texture2D(tDepth, SA_FRAME_UV_tDepth(uv)).x;
                                float background = step(0.99999, depth);
                                sceneSignal *= 1.0 - background * clamp(compatibilityCoverage, 0.0, 1.0);
                            }
                        }
                        // Authored emission (render mode, emissive map or MER)
                        // is already a selective Bloom signal. The luminance
                        // threshold belongs only to ordinary bright surfaces;
                        // applying it again erased dark-colored emitters.
                        float emissionSignal = max(emission.r, max(emission.g, emission.b));
                        float emissionContribution = step(0.000001, emissionSignal);
                        float sceneLuminance = dot(sceneSignal, vec3(0.2126, 0.7152, 0.0722));
                        float sceneContribution = bloomContribution(sceneLuminance);
                        vec3 color = max(
                            emission * emissionContribution,
                            sceneSignal * sceneContribution
                        );
                        float contribution = max(emissionContribution, sceneContribution);
                        // Source visibility is resolved by the depth-tested emission/beauty pass.
                        // A destination coverage mask has no emitter depth and erases a
                        // foreground emitter's halo against geometry behind it (including links).
                        float blocker = 0.0;
                        gl_FragColor = vec4(color, blocker);
                    }
                `,
                depthTest: false,
                depthWrite: false,
                transparent: false,
                blending: THREE.NoBlending,
                toneMapped: false
            });
            this.extractMaterial.name = 'Lightflow_BloomV3_Source';

            this.downsampleMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    tInput: { value: null },
                    uTexel: { value: new THREE.Vector2(1, 1) },
                    uHighQuality: { value: 1 },
                    uKaris: { value: 0 }
                },
                vertexShader,
                fragmentShader: `
                    precision highp float;
                    varying vec2 vUv;
                    uniform sampler2D tInput;
                    uniform vec2 uTexel;
                    uniform float uHighQuality;
                    uniform float uKaris;
                    float luma(vec3 color) { return dot(color, vec3(0.2126, 0.7152, 0.0722)); }
                    float sampleWeight(vec3 color) {
                        // uKaris is authored as an exact 0/1 mode switch. Avoid
                        // luminance + reciprocal work on every non-first HQ
                        // downsample (and every cheap tier) when it is disabled.
                        if (uKaris < 0.5) return 1.0;
                        return 1.0 / (1.0 + luma(color));
                    }
                    void main() {
                        vec2 d = uTexel;
                        vec4 s0 = texture2D(tInput, vUv + vec2(-d.x, -d.y));
                        vec4 s1 = texture2D(tInput, vUv + vec2( d.x, -d.y));
                        vec4 s2 = texture2D(tInput, vUv + vec2(-d.x,  d.y));
                        vec4 s3 = texture2D(tInput, vUv + vec2( d.x,  d.y));
                        float w0 = sampleWeight(s0.rgb);
                        float w1 = sampleWeight(s1.rgb);
                        float w2 = sampleWeight(s2.rgb);
                        float w3 = sampleWeight(s3.rgb);
                        vec3 cheap = (
                            s0.rgb * w0 + s1.rgb * w1 +
                            s2.rgb * w2 + s3.rgb * w3
                        ) / max(w0 + w1 + w2 + w3, 0.00001);
                        float blocker = max(max(s0.a, s1.a), max(s2.a, s3.a));
                        if (uHighQuality < 0.5) {
                            gl_FragColor = vec4(cheap, blocker);
                            return;
                        }
                        vec4 a = texture2D(tInput, vUv + vec2(-2.0 * d.x, -2.0 * d.y));
                        vec4 b = texture2D(tInput, vUv + vec2(0.0, -2.0 * d.y));
                        vec4 c = texture2D(tInput, vUv + vec2(2.0 * d.x, -2.0 * d.y));
                        vec4 e = texture2D(tInput, vUv + vec2(-2.0 * d.x, 0.0));
                        vec4 f = texture2D(tInput, vUv);
                        vec4 g = texture2D(tInput, vUv + vec2(2.0 * d.x, 0.0));
                        vec4 h = texture2D(tInput, vUv + vec2(-2.0 * d.x, 2.0 * d.y));
                        vec4 i = texture2D(tInput, vUv + vec2(0.0, 2.0 * d.y));
                        vec4 j = texture2D(tInput, vUv + vec2(2.0 * d.x, 2.0 * d.y));
                        float wa = sampleWeight(a.rgb);
                        float wb = sampleWeight(b.rgb);
                        float wc = sampleWeight(c.rgb);
                        float we = sampleWeight(e.rgb);
                        float wf = sampleWeight(f.rgb);
                        float wg = sampleWeight(g.rgb);
                        float wh = sampleWeight(h.rgb);
                        float wi = sampleWeight(i.rgb);
                        float wj = sampleWeight(j.rgb);
                        vec3 high = (a.rgb * wa + c.rgb * wc + h.rgb * wh + j.rgb * wj) * 0.03125;
                        high += (b.rgb * wb + e.rgb * we + g.rgb * wg + i.rgb * wi) * 0.0625;
                        high += f.rgb * wf * 0.125;
                        high += (s0.rgb * w0 + s1.rgb * w1 + s2.rgb * w2 + s3.rgb * w3) * 0.125;
                        float highWeight = (wa + wc + wh + wj) * 0.03125;
                        highWeight += (wb + we + wg + wi) * 0.0625;
                        highWeight += wf * 0.125;
                        highWeight += (w0 + w1 + w2 + w3) * 0.125;
                        high /= max(highWeight, 0.00001);
                        blocker = max(blocker, max(max(a.a, c.a), max(h.a, j.a)));
                        gl_FragColor = vec4(mix(cheap, high, uHighQuality), blocker);
                    }
                `,
                depthTest: false,
                depthWrite: false,
                transparent: false,
                blending: THREE.NoBlending,
                toneMapped: false
            });
            this.downsampleMaterial.name = 'Lightflow_BloomV3_Downsample';

            this.upsampleMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    tHigh: { value: null },
                    tLow: { value: null },
                    uLowTexel: { value: new THREE.Vector2(1, 1) },
                    uHighWeight: { value: 1 },
                    uLowWeight: { value: 1 },
                    uTent: { value: 1 }
                },
                vertexShader,
                fragmentShader: `
                    precision highp float;
                    varying vec2 vUv;
                    uniform sampler2D tHigh;
                    uniform sampler2D tLow;
                    uniform vec2 uLowTexel;
                    uniform float uHighWeight;
                    uniform float uLowWeight;
                    uniform float uTent;
                    vec3 lowFrequency() {
                        vec3 center = texture2D(tLow, vUv).rgb;
                        // Bilinear tiers set uTent to exactly zero. Returning the
                        // center sample is byte-identical to mix(center, tent, 0)
                        // and avoids the remaining eight low-frequency fetches.
                        if (uTent < 0.5) return center;
                        vec2 d = uLowTexel;
                        vec3 tent = center * 4.0;
                        tent += texture2D(tLow, vUv + vec2(-d.x, 0.0)).rgb * 2.0;
                        tent += texture2D(tLow, vUv + vec2( d.x, 0.0)).rgb * 2.0;
                        tent += texture2D(tLow, vUv + vec2(0.0, -d.y)).rgb * 2.0;
                        tent += texture2D(tLow, vUv + vec2(0.0,  d.y)).rgb * 2.0;
                        tent += texture2D(tLow, vUv + vec2(-d.x, -d.y)).rgb;
                        tent += texture2D(tLow, vUv + vec2( d.x, -d.y)).rgb;
                        tent += texture2D(tLow, vUv + vec2(-d.x,  d.y)).rgb;
                        tent += texture2D(tLow, vUv + vec2( d.x,  d.y)).rgb;
                        return tent / 16.0;
                    }
                    void main() {
                        vec4 high = texture2D(tHigh, vUv);
                        vec3 color = high.rgb * uHighWeight + lowFrequency() * uLowWeight;
                        gl_FragColor = vec4(color, high.a);
                    }
                `,
                depthTest: false,
                depthWrite: false,
                transparent: false,
                blending: THREE.NoBlending,
                toneMapped: false
            });
            this.upsampleMaterial.name = 'Lightflow_BloomV3_Upsample';

            this.copyMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    tInput: { value: null },
                    uUvScale: { value: new THREE.Vector2(1, 1) },
                    uUvOffset: { value: new THREE.Vector2(0, 0) },
                    uWeight: { value: 1 }
                },
                vertexShader,
                fragmentShader: `
                    precision highp float;
                    varying vec2 vUv;
                    uniform sampler2D tInput;
                    uniform vec2 uUvScale;
                    uniform vec2 uUvOffset;
                    uniform float uWeight;
                    void main() {
                        gl_FragColor = texture2D(tInput, uUvOffset + vUv * uUvScale) * uWeight;
                    }
                `,
                depthTest: false,
                depthWrite: false,
                transparent: false,
                blending: THREE.NoBlending,
                toneMapped: false
            });
            this.copyMaterial.name = 'Lightflow_BloomV3_Copy';

            this.averageMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    tPrevious: { value: null },
                    tSample: { value: null },
                    uWeight: { value: 1 }
                },
                vertexShader,
                fragmentShader: `
                    precision highp float;
                    varying vec2 vUv;
                    uniform sampler2D tPrevious;
                    uniform sampler2D tSample;
                    uniform float uWeight;
                    void main() {
                        gl_FragColor = mix(texture2D(tPrevious, vUv), texture2D(tSample, vUv), uWeight);
                    }
                `,
                depthTest: false,
                depthWrite: false,
                transparent: false,
                blending: THREE.NoBlending,
                toneMapped: false
            });
            this.averageMaterial.name = 'Lightflow_BloomV3_StudioAverage';

            this.studioCompositeMaterial = new THREE.ShaderMaterial({
                uniforms: {
                    tBeauty: { value: null },
                    tBloom: { value: null },
                    uOutputPremultiplied: { value: true },
                    uGradeEnabled: { value: false },
                    uGrade: { value: new THREE.Vector4(1, 1, 1, 0) },
                    uGradeShift: { value: new THREE.Vector3() },
                    uBloomUvScale: { value: new THREE.Vector2(1, 1) },
                    uBloomUvOffset: { value: new THREE.Vector2(0, 0) }
                },
                vertexShader,
                fragmentShader: `
                    precision highp float;
                    varying vec2 vUv;
                    uniform sampler2D tBeauty;
                    uniform sampler2D tBloom;
                    uniform bool uOutputPremultiplied;
                    uniform vec2 uBloomUvScale;
                    uniform vec2 uBloomUvOffset;
                    uniform bool uGradeEnabled;
                    uniform vec4 uGrade;
                    uniform vec3 uGradeShift;
                    vec3 srgbToLinear(vec3 color) {
                        vec3 lower = color / 12.92;
                        vec3 upper = pow(max((color + 0.055) / 1.055, vec3(0.0)), vec3(2.4));
                        return mix(lower, upper, step(vec3(0.04045), color));
                    }
                    vec3 linearToSRGB(vec3 color) {
                        color = max(color, vec3(0.0));
                        vec3 lower = color * 12.92;
                        vec3 upper = 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055;
                        return mix(lower, upper, step(vec3(0.0031308), color));
                    }
                    ${BLOOM_ALPHA_COMPOSITE_FRAGMENT}
                    void main() {
                        vec4 beauty = texture2D(tBeauty, vUv);
                        vec4 bloom = texture2D(tBloom, uBloomUvOffset + vUv * uBloomUvScale);
                        vec4 color = composeBloomCoverage(beauty, bloom.rgb * (1.0 - bloom.a), false);
                        if (uGradeEnabled && color.a > 0.) {
                            // Same display-space order as the CPU grade, after Bloom
                            // and before premultiplication. Vignette uses full-image UVs.
                            vec3 graded = (clamp(color.rgb, 0., 1.) * uGrade.x - .5) * uGrade.y + .5;
                            float luminance = dot(graded, vec3(.2126, .7152, .0722));
                            graded = mix(vec3(luminance), graded, uGrade.z) + uGradeShift;
                            vec2 fullUv = uBloomUvOffset + vUv * uBloomUvScale;
                            graded *= 1. - smoothstep(.38, .78, length(fullUv - .5)) * uGrade.w * .82;
                            color.rgb = clamp(graded, 0., 1.);
                        }
                        gl_FragColor = vec4(uOutputPremultiplied ? color.rgb * color.a : color.rgb, color.a);
                    }
                `,
                depthTest: false,
                depthWrite: false,
                transparent: false,
                blending: THREE.NoBlending,
                toneMapped: false
            });
            this.studioCompositeMaterial.name = 'Lightflow_BloomV3_StudioComposite';
        }

        profile(name, callback) {
            const profiler = window.LightflowRenderer?.profilePass;
            const profilerMode = window.LightflowFrameProfiler?.getMode?.();
            if (typeof profiler !== 'function' || profilerMode === 'normal') {
                return callback();
            }
            return profiler(this.preview, name, callback);
        }

        ensureTarget(target, width, height, name, hdr = true) {
            const expectedType = hdr && this.useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
            if (target && target.texture?.type !== expectedType) {
                target.dispose?.();
                target = null;
            }
            if (!target) {
                target = createViewportPostTarget(width, height, name, false, hdr && this.useHalfFloat, this.renderer);
            } else {
                configureViewportPostTarget(target, width, height);
            }
            return target;
        }

        renderTarget(target, material, passName) {
            this.quad.material = material;
            // Every Bloom render target reaches this helper through
            // ensureTarget(), which has already applied size/viewport/scissor.
            // Repeating configureViewportPostTarget here performed the same
            // vector writes once more for every extract/down/up draw.
            const profiler = window.LightflowRenderer?.profilePass;
            const profilerMode = window.LightflowFrameProfiler?.getMode?.();
            if (typeof profiler !== 'function' || profilerMode === 'normal') {
                this.renderer.setRenderTarget(target);
                this.renderer.render(this.scene, this.camera);
                return;
            }
            return profiler(this.preview, passName, () => {
                this.renderer.setRenderTarget(target);
                this.renderer.render(this.scene, this.camera);
            });
        }

        clearTarget(target) {
            const oldColor = new THREE.Color();
            this.renderer.getClearColor?.(oldColor);
            const oldAlpha = this.renderer.getClearAlpha?.() ?? 1;
            this.renderer.setRenderTarget(target);
            this.renderer.setScissorTest?.(false);
            this.renderer.setClearColor?.(0x000000, 0);
            this.renderer.clear?.(true, false, false);
            this.renderer.setClearColor?.(oldColor, oldAlpha);
        }

        getCompatibilitySourceState(preview) {
            const atmosphere = window.LightflowAtmosphere;
            const environment = window.LightflowEnvironment;
            const godRays = window.LightflowGodRays;
            const hasGodRays = !!godRays?.hasBloom?.();
            const particles = window.LightflowParticleBloom;
            const hasParticles = !!particles?.hasBloom?.();
            const volumes = atmosphere?.settings?.enabled
                ? atmosphere.getActiveVolumes?.(preview?.camera)
                : null;
            const hasAtmosphere = !!(
                typeof atmosphere?.composite === 'function' &&
                Array.isArray(volumes) &&
                volumes.length
            );
            const environmentBloom = environment?.getBloomSettings?.({ studioBloomEnabled: true });
            const hasEnvironment = !!(
                environmentBloom?.active &&
                typeof environment?.renderBloomContribution === 'function'
            );
            return {
                atmosphere,
                environment,
                volumes,
                environmentBloom,
                hasAtmosphere,
                hasEnvironment,
                godRays,
                hasGodRays,
                particles,
                hasParticles
            };
        }

        extractInto(target, options = {}) {
            const emissionTexture = options.emissionTexture || null;
            const sceneTexture = options.sceneTexture || null;
            const compatibilityTexture = options.compatibilityTexture || null;
            const depthTexture = options.depthTexture || null;
            const fallbackTexture = emissionTexture || sceneTexture || compatibilityTexture || depthTexture;
            if (!fallbackTexture) return false;
            const uniforms = this.extractMaterial.uniforms;
            uniforms.tEmission.value = emissionTexture || fallbackTexture;
            uniforms.tScene.value = sceneTexture || fallbackTexture;
            uniforms.tCompatibility.value = compatibilityTexture || fallbackTexture;
            uniforms.tDepth.value = depthTexture || fallbackTexture;
            for (const name of ['tEmission', 'tScene', 'tDepth']) {
                const region = uniforms[name].value?.userData?.saFrameActiveRegion;
                const u = uniforms['uFrameRegion_' + name].value;
                if (region) u.set(region.uvScale[0], region.uvScale[1], region.halfTexel[0], region.halfTexel[1]);
                else u.set(1, 1, 0, 0);
            }
            uniforms.uHasEmission.value = emissionTexture ? 1 : 0;
            uniforms.uHasScene.value = sceneTexture ? 1 : 0;
            uniforms.uHasCompatibility.value = compatibilityTexture ? 1 : 0;
            uniforms.uHasDepth.value = depthTexture ? 1 : 0;
            uniforms.uEmissionUsesCoverageAlpha.value = options.emissionUsesCoverageAlpha ? 1 : 0;
            uniforms.uUvScale.value.copy(options.uvScale || new THREE.Vector2(1, 1));
            uniforms.uUvOffset.value.copy(options.uvOffset || new THREE.Vector2(0, 0));
            uniforms.uThreshold.value = clamp(toNumber(options.settings?.bloom_threshold, DEFAULT_SETTINGS.bloom_threshold), 0, 4);
            uniforms.uSoftKnee.value = clamp(toNumber(options.settings?.bloom_soft_knee, DEFAULT_SETTINGS.bloom_soft_knee), 0, 1);
            uniforms.uHDRStrength.value = clamp(toNumber(options.settings?.bloom_hdr_strength, DEFAULT_SETTINGS.bloom_hdr_strength), 0, 4);
            uniforms.uEmissiveStrength.value = clamp(toNumber(options.settings?.bloom_emissive_strength, DEFAULT_SETTINGS.bloom_emissive_strength), 0, 8);
            uniforms.uOcclusion.value = options.settings?.bloom_occlusion === false ? 0 : 1;
            this.renderTarget(target, this.extractMaterial, options.passName || 'bloom_source');
            return true;
        }

        renderCompatibilitySource(preview, width, height, studio = false, preserveRendererState = true) {
            const compatibilityState = this.getCompatibilitySourceState(preview);
            const {
                atmosphere,
                environment,
                hasAtmosphere,
                hasEnvironment,
                godRays,
                hasGodRays,
                particles,
                hasParticles
            } = compatibilityState;
            this.lastCompatibilityDiagnostics = null;
            if (!hasAtmosphere && !hasEnvironment && !hasGodRays && !hasParticles) return null;
            this.compatibilityTarget = this.ensureTarget(
                this.compatibilityTarget,
                width,
                height,
                'Lightflow_BloomV3_Compatibility',
                true
            );
            const snapshot = preserveRendererState
                ? snapshotViewportRendererState(this.renderer)
                : null;
            try {
                this.clearTarget(this.compatibilityTarget);
                let rendered = false;
                let environmentResult = null;
                const beforeCalls = Number(this.renderer.info?.render?.calls) || 0;
                if (hasEnvironment) {
                    environmentResult = environment.renderBloomContribution(preview, {
                        studio,
                        target: this.compatibilityTarget,
                        depthTexture: window.LightflowFramePipeline?.getFrameResources?.(preview)?.depthTexture
                    });
                    this.lastEnvironmentContribution = environmentResult || null;
                    rendered = !!environmentResult;
                }
                if (hasAtmosphere) {
                    rendered = atmosphere.composite(preview, {
                        studio,
                        bloomMask: true,
                        linearBloom: true,
                        target: this.compatibilityTarget
                    }) || rendered;
                }
                if (hasGodRays) {
                    rendered = godRays.renderBloomContribution(preview, {
                        target: this.compatibilityTarget,
                        depthTexture: window.LightflowFramePipeline?.getFrameResources?.(preview)?.depthTexture
                    }) || rendered;
                }
                if (hasParticles) {
                    rendered = particles.renderBloomContribution(preview, {
                        target: this.compatibilityTarget,
                        depthTexture: window.LightflowFramePipeline?.getFrameResources?.(preview)?.depthTexture
                    }) || rendered;
                }
                this.lastCompatibilityDiagnostics = {
                    rendered,
                    drawCalls: Math.max(
                        0,
                        (Number(this.renderer.info?.render?.calls) || 0) - beforeCalls
                    ),
                    extraGeometrySubmissions: Math.max(
                        0,
                        Number(environmentResult?.submissions) || 0
                    ),
                    extraGeometryDrawCalls: Math.max(
                        0,
                        Number(environmentResult?.drawCalls) || 0
                    ),
                    atmospherePasses: hasAtmosphere ? 1 : 0
                };
                return rendered ? this.compatibilityTarget.texture : null;
            } finally {
                if (snapshot) restoreViewportRendererState(this.renderer, snapshot);
            }
        }

        runHierarchy(sourceTexture, width, height, settings, profile, sourceMode) {
            const plan = this.getLevelPlan(width, height, settings, profile);
            let inputTexture = sourceTexture;
            let inputWidth = width;
            let inputHeight = height;
            for (let index = 1; index < plan.length; index++) {
                const level = plan[index];
                this.downTargets[index - 1] = this.ensureTarget(
                    this.downTargets[index - 1],
                    level.width,
                    level.height,
                    'Lightflow_BloomV3_Down' + index,
                    true
                );
                const uniforms = this.downsampleMaterial.uniforms;
                uniforms.tInput.value = inputTexture;
                uniforms.uTexel.value.set(1 / Math.max(1, inputWidth), 1 / Math.max(1, inputHeight));
                uniforms.uHighQuality.value = profile.downsampleKernel === 'dual_kawase' ? 0 : 1;
                uniforms.uKaris.value = index === 1 && profile.downsampleKernel === 'hq13_karis_first' ? 1 : 0;
                this.renderTarget(this.downTargets[index - 1], this.downsampleMaterial, `bloom_downsample_${index - 1}`);
                inputTexture = this.downTargets[index - 1].texture;
                inputWidth = level.width;
                inputHeight = level.height;
            }
            while (this.downTargets.length > plan.length - 1) this.downTargets.pop()?.dispose?.();

            let lowTexture = inputTexture;
            let lowWidth = inputWidth;
            let lowHeight = inputHeight;
            for (let index = plan.length - 2; index >= 0; index--) {
                const level = plan[index];
                const highTexture = index === 0
                    ? sourceTexture
                    : this.downTargets[index - 1].texture;
                this.upTargets[index] = this.ensureTarget(
                    this.upTargets[index],
                    level.width,
                    level.height,
                    'Lightflow_BloomV3_Up' + index,
                    true
                );
                const uniforms = this.upsampleMaterial.uniforms;
                uniforms.tHigh.value = highTexture;
                uniforms.tLow.value = lowTexture;
                uniforms.uLowTexel.value.set(1 / Math.max(1, lowWidth), 1 / Math.max(1, lowHeight));
                uniforms.uHighWeight.value = plan[index].weight;
                uniforms.uLowWeight.value = index === plan.length - 2
                    ? plan[index + 1].weight
                    : 1;
                uniforms.uTent.value = profile.upsampleKernel === 'tent9' ? 1 : 0;
                this.renderTarget(this.upTargets[index], this.upsampleMaterial, `bloom_upsample_${index}`);
                lowTexture = this.upTargets[index].texture;
                lowWidth = level.width;
                lowHeight = level.height;
            }
            while (this.upTargets.length > plan.length - 1) this.upTargets.pop()?.dispose?.();

            const finalTexture = plan.length > 1 ? this.upTargets[0].texture : sourceTexture;
            const bytes = this.estimateBytes();
            this.lastResult = {
                texture: finalTexture,
                sourceTexture,
                width,
                height,
                plan,
                sourceMode,
                initialScale: profile.scale || 1,
                workingFormat: this.useHalfFloat ? 'rgba16f_linear' : 'rgba8_linear_clamped',
                downsampleKernel: profile.downsampleKernel,
                upsampleKernel: profile.upsampleKernel,
                estimatedBytes: bytes,
                activeTargets: this.getActiveTargets().length,
                drawCalls: Math.max(0, (plan.length - 1) * 2),
                targetSwitches: Math.max(0, (plan.length - 1) * 2)
            };
            this.lastDiagnostics = this.lastResult;
            return this.lastResult;
        }

        run(options = {}) {
            const settings = options.settings || DEFAULT_SETTINGS;
            const profile = options.profile || VIEWPORT_BLOOM_PROFILES.balanced;
            const width = Math.max(2, Math.round(options.width || 2));
            const height = Math.max(2, Math.round(options.height || 2));
            this.sourceTarget = this.ensureTarget(
                this.sourceTarget,
                width,
                height,
                'Lightflow_BloomV3_Source',
                true
            );
            const preserveRendererState = options.preserveRendererState !== false;
            const snapshot = preserveRendererState
                ? snapshotViewportRendererState(this.renderer)
                : null;
            try {
                if (!this.extractInto(this.sourceTarget, options)) return null;
                const result = this.runHierarchy(
                    this.sourceTarget.texture,
                    width,
                    height,
                    settings,
                    profile,
                    options.sourceMode || 'mrt'
                );
                result.drawCalls += 1;
                result.targetSwitches += 1;
                const compatibility = options.compatibilityTexture
                    ? this.lastCompatibilityDiagnostics
                    : null;
                result.compatibilityDrawCalls = Math.max(0, Number(compatibility?.drawCalls) || 0);
                result.extraGeometrySubmissions = Math.max(
                    0,
                    Number(compatibility?.extraGeometrySubmissions) || 0
                );
                result.extraGeometryDrawCalls = Math.max(
                    0,
                    Number(compatibility?.extraGeometryDrawCalls) || 0
                );
                result.drawCalls += result.compatibilityDrawCalls;
                if (compatibility?.rendered) result.targetSwitches += 1;
                return result;
            } finally {
                if (snapshot) restoreViewportRendererState(this.renderer, snapshot);
            }
        }

        beginStudio(preview, outputSize, settings, profile, clipSession = null) {
            const retained = clipSession?.retainBloom(this, JSON.stringify([outputSize, settings, profile]));
            this.preview = preview;
            const maxTextureSize = Math.max(64, Number(this.capabilities?.maxTextureSize) || 4096);
            const maxDimension = Math.min(
                maxTextureSize,
                Math.max(1024, Math.min(4096, Number(profile.maxDimension) || 4096))
            );
            const scale = Math.min(
                profile.scale,
                maxDimension / Math.max(outputSize.width, outputSize.height)
            );
            const width = Math.max(2, Math.round(outputSize.width * scale));
            const height = Math.max(2, Math.round(outputSize.height * scale));
            this.studioGlobalTarget = this.ensureTarget(
                this.studioGlobalTarget,
                width,
                height,
                'Lightflow_BloomV3_StudioGlobal',
                true
            );
            const snapshot = snapshotViewportRendererState(this.renderer);
            try { this.clearTarget(this.studioGlobalTarget); }
            finally { restoreViewportRendererState(this.renderer, snapshot); }
            const pipeline = this;
            const resolveTileStorage = tile => {
                const x0 = Math.round(tile.outputX / outputSize.width * width);
                const x1 = Math.round((tile.outputX + tile.outputWidth) / outputSize.width * width);
                const y0 = height - Math.round((tile.outputY + tile.outputHeight) / outputSize.height * height);
                const y1 = height - Math.round(tile.outputY / outputSize.height * height);
                const tileWidth = Math.max(1, x1 - x0);
                const tileHeight = Math.max(1, y1 - y0);
                const renderWidth = Math.max(1, Number(tile.renderWidth || tile.sampleWidth) || 1);
                const renderHeight = Math.max(1, Number(tile.renderHeight || tile.sampleHeight) || 1);
                const sampleWidth = Math.max(1, Number(tile.sampleWidth) || renderWidth);
                const sampleHeight = Math.max(1, Number(tile.sampleHeight) || renderHeight);
                const compatibilityWidth = Math.max(
                    tileWidth,
                    Math.round(tileWidth / Math.max(0.000001, sampleWidth / renderWidth))
                );
                const compatibilityHeight = Math.max(
                    tileHeight,
                    Math.round(tileHeight / Math.max(0.000001, sampleHeight / renderHeight))
                );
                return {
                    x0,
                    y0,
                    tileWidth,
                    tileHeight,
                    renderWidth,
                    renderHeight,
                    compatibilityWidth,
                    compatibilityHeight
                };
            };
            const session = {
                width,
                height,
                scale,
                outputSize,
                settings,
                profile,
                sourceMode: 'mrt',
                extraGeometrySubmissions: 0,
                extraGeometryDrawCalls: 0,
                compatibilityDrawCalls: 0,
                compatibilityTargetPasses: 0,
                capturedSamples: 0,
                committedTiles: 0,
                currentAverage: null,
                tileBounds: null,
                result: null,
                async primeResources(tile, renderSession) {
                    if (!tile) return { success: true, targets: 0 };
                    const storage = resolveTileStorage(tile);
                    const compatibility = pipeline.getCompatibilitySourceState(preview);
                    const primeKey = JSON.stringify([storage, compatibility.hasAtmosphere,
                        compatibility.hasEnvironment, compatibility.hasGodRays,
                        pipeline.extractMaterial.version, pipeline.copyMaterial.version,
                        pipeline.averageMaterial.version, pipeline.downsampleMaterial.version,
                        pipeline.upsampleMaterial.version, pipeline.studioCompositeMaterial.version]);
                    if (retained && clipSession.bloomPrimed(pipeline, primeKey)) {
                        return { success: true, targets: 0, reused: true };
                    }
                    const snapshot = snapshotViewportRendererState(pipeline.renderer);
                    const previousQuadMaterial = pipeline.quad.material;
                    let success = true;
                    let realizedTargets = 0;
                    try {
                        pipeline.studioSampleTarget = pipeline.ensureTarget(
                            pipeline.studioSampleTarget,
                            storage.tileWidth,
                            storage.tileHeight,
                            'Lightflow_BloomV3_StudioSample',
                            true
                        );
                        pipeline.studioAverageTargets[0] = pipeline.ensureTarget(
                            pipeline.studioAverageTargets[0],
                            storage.tileWidth,
                            storage.tileHeight,
                            'Lightflow_BloomV3_StudioAverageA',
                            true
                        );
                        pipeline.studioAverageTargets[1] = pipeline.ensureTarget(
                            pipeline.studioAverageTargets[1],
                            storage.tileWidth,
                            storage.tileHeight,
                            'Lightflow_BloomV3_StudioAverageB',
                            true
                        );

                        const compatibilityState = pipeline.getCompatibilitySourceState(preview);
                        if (compatibilityState.hasAtmosphere || compatibilityState.hasEnvironment || compatibilityState.hasGodRays) {
                            pipeline.compatibilityTarget = pipeline.ensureTarget(
                                pipeline.compatibilityTarget,
                                storage.compatibilityWidth,
                                storage.compatibilityHeight,
                                'Lightflow_BloomV3_Compatibility',
                                true
                            );
                        }

                        const plan = pipeline.getLevelPlan(width, height, settings, profile);
                        for (let index = 1; index < plan.length; index++) {
                            const level = plan[index];
                            pipeline.downTargets[index - 1] = pipeline.ensureTarget(
                                pipeline.downTargets[index - 1],
                                level.width,
                                level.height,
                                'Lightflow_BloomV3_Down' + index,
                                true
                            );
                        }
                        while (pipeline.downTargets.length > plan.length - 1) {
                            pipeline.downTargets.pop()?.dispose?.();
                        }
                        for (let index = plan.length - 2; index >= 0; index--) {
                            const level = plan[index];
                            pipeline.upTargets[index] = pipeline.ensureTarget(
                                pipeline.upTargets[index],
                                level.width,
                                level.height,
                                'Lightflow_BloomV3_Up' + index,
                                true
                            );
                        }
                        while (pipeline.upTargets.length > plan.length - 1) {
                            pipeline.upTargets.pop()?.dispose?.();
                        }

                        const targets = Array.from(new Set([
                            pipeline.studioGlobalTarget,
                            pipeline.studioSampleTarget,
                            ...pipeline.studioAverageTargets,
                            pipeline.compatibilityTarget,
                            ...pipeline.downTargets,
                            ...pipeline.upTargets
                        ].filter(Boolean)));
                        for (const target of targets) {
                            if (renderSession?.cancelled) return { success: false, targets: realizedTargets };
                            pipeline.renderer.setRenderTarget(target);
                            pipeline.renderer.clear?.(true, false, false);
                            realizedTargets += 1;
                            // Do not queue the entire 4K hierarchy and then ask
                            // the driver for synchronous shader reflection data.
                            await requireStudioGpuFence(pipeline.renderer, renderSession);
                        }

                        const compilePairs = [
                            [pipeline.extractMaterial, pipeline.studioSampleTarget],
                            [pipeline.copyMaterial, pipeline.studioAverageTargets[0]],
                            [pipeline.averageMaterial, pipeline.studioAverageTargets[1]],
                            [pipeline.downsampleMaterial, pipeline.downTargets[0] || pipeline.studioGlobalTarget],
                            [pipeline.upsampleMaterial, pipeline.upTargets[0] || pipeline.studioGlobalTarget],
                            [pipeline.studioCompositeMaterial, null]
                        ];
                        for (const [material, target] of compilePairs) {
                            if (!material) continue;
                            if (renderSession?.cancelled) return { success: false, targets: realizedTargets };
                            pipeline.quad.material = material;
                            await waitForFrame();
                            const engine = window.ShaderEngine;
                            if (typeof engine?.compileRendererSceneCooperatively === 'function') {
                                const compiled = await engine.compileRendererSceneCooperatively(
                                    pipeline.renderer, pipeline.scene, pipeline.camera, null, {
                                        renderTarget: target,
                                        allowExternalPreview: true,
                                        isTaskValid: () => !renderSession?.cancelled && !renderSession?.studioContextLost
                                    }
                                );
                                if (!compiled) throw new Error('Studio Bloom program preparation failed.');
                            } else {
                                pipeline.renderer.setRenderTarget(target);
                                pipeline.renderer.compile?.(pipeline.scene, pipeline.camera);
                            }
                        }
                    } catch (error) {
                        success = false;
                        console.warn('[Studio Render] Bloom resource prime failed.', error);
                    } finally {
                        pipeline.quad.material = previousQuadMaterial;
                        restoreViewportRendererState(pipeline.renderer, snapshot);
                    }
                    if (success && retained) clipSession.markBloomPrimed(pipeline, primeKey);
                    return { success, targets: realizedTargets, reused: false };
                },
                captureSample(resources, tile, sampleIndex, sampleCount) {
                    const storage = resolveTileStorage(tile);
                    const { x0, y0, tileWidth, tileHeight } = storage;
                    session.tileBounds = { x: x0, y: y0, width: tileWidth, height: tileHeight };
                    pipeline.studioSampleTarget = pipeline.ensureTarget(
                        pipeline.studioSampleTarget,
                        tileWidth,
                        tileHeight,
                        'Lightflow_BloomV3_StudioSample',
                        true
                    );
                    pipeline.studioAverageTargets[0] = pipeline.ensureTarget(
                        pipeline.studioAverageTargets[0],
                        tileWidth,
                        tileHeight,
                        'Lightflow_BloomV3_StudioAverageA',
                        true
                    );
                    pipeline.studioAverageTargets[1] = pipeline.ensureTarget(
                        pipeline.studioAverageTargets[1],
                        tileWidth,
                        tileHeight,
                        'Lightflow_BloomV3_StudioAverageB',
                        true
                    );
                    const renderWidth = Math.max(1, Number(tile.renderWidth) || resources.width || 1);
                    const renderHeight = Math.max(1, Number(tile.renderHeight) || resources.height || 1);
                    const cropBottom = Math.max(
                        0,
                        renderHeight - Number(tile.cropY || 0) - Number(tile.sampleHeight || renderHeight)
                    );
                    const uvScale = new THREE.Vector2(
                        Math.max(0.000001, Number(tile.sampleWidth || renderWidth) / renderWidth),
                        Math.max(0.000001, Number(tile.sampleHeight || renderHeight) / renderHeight)
                    );
                    const uvOffset = new THREE.Vector2(
                        Math.max(0, Number(tile.cropX || 0) / renderWidth),
                        Math.max(0, cropBottom / renderHeight)
                    );
                    const compatibilityTexture = pipeline.renderCompatibilitySource(
                        preview,
                        Math.max(tileWidth, Math.round(tileWidth / uvScale.x)),
                        Math.max(tileHeight, Math.round(tileHeight / uvScale.y)),
                        true
                    );
                    const compatibilityDiagnostics = pipeline.lastCompatibilityDiagnostics || {};
                    const snapshot = snapshotViewportRendererState(pipeline.renderer);
                    try {
                        pipeline.extractInto(pipeline.studioSampleTarget, {
                            emissionTexture: resources.emissionTexture,
                            sceneTexture: resources.colorTexture,
                            compatibilityTexture,
                            depthTexture: resources.depthTexture,
                            emissionUsesCoverageAlpha: false,
                            uvScale,
                            uvOffset,
                            settings,
                            passName: 'studio_bloom_source_accumulation'
                        });
                        if (sampleIndex === 0) {
                            pipeline.copyMaterial.uniforms.tInput.value = pipeline.studioSampleTarget.texture;
                            pipeline.copyMaterial.uniforms.uUvScale.value.set(1, 1);
                            pipeline.copyMaterial.uniforms.uUvOffset.value.set(0, 0);
                            pipeline.copyMaterial.uniforms.uWeight.value = 1;
                            pipeline.renderTarget(
                                pipeline.studioAverageTargets[0],
                                pipeline.copyMaterial,
                                'studio_bloom_average_0'
                            );
                            session.currentAverage = pipeline.studioAverageTargets[0];
                        } else {
                            const next = session.currentAverage === pipeline.studioAverageTargets[0]
                                ? pipeline.studioAverageTargets[1]
                                : pipeline.studioAverageTargets[0];
                            pipeline.averageMaterial.uniforms.tPrevious.value = session.currentAverage.texture;
                            pipeline.averageMaterial.uniforms.tSample.value = pipeline.studioSampleTarget.texture;
                            pipeline.averageMaterial.uniforms.uWeight.value = 1 / Math.max(1, sampleIndex + 1);
                            pipeline.renderTarget(next, pipeline.averageMaterial, `studio_bloom_average_${sampleIndex}`);
                            session.currentAverage = next;
                        }
                        session.capturedSamples += 1;
                        const compatibility = resources.compatibilityOccluders || {};
                        session.extraGeometrySubmissions += Math.max(0, Number(compatibility.submissions) || 0);
                        session.extraGeometryDrawCalls += Math.max(0, Number(compatibility.drawCalls) || 0);
                        session.extraGeometrySubmissions += Math.max(
                            0,
                            Number(compatibilityDiagnostics.extraGeometrySubmissions) || 0
                        );
                        session.extraGeometryDrawCalls += Math.max(
                            0,
                            Number(compatibilityDiagnostics.extraGeometryDrawCalls) || 0
                        );
                        session.compatibilityDrawCalls += Math.max(
                            0,
                            Number(compatibilityDiagnostics.drawCalls) || 0
                        );
                        if (compatibilityTexture) session.compatibilityTargetPasses += 1;
                        if (compatibility.submissions > 0 && compatibilityTexture) {
                            session.sourceMode = 'mrt_plus_compatibility';
                        } else if (compatibility.submissions > 0) {
                            session.sourceMode = 'mrt_plus_compatibility_occluders';
                        } else if (compatibilityTexture) {
                            session.sourceMode = 'mrt_plus_environment_atmosphere';
                        }
                        if (sampleIndex === sampleCount - 1) session.commitTile();
                    } finally {
                        restoreViewportRendererState(pipeline.renderer, snapshot);
                    }
                },
                commitTile() {
                    if (!session.currentAverage || !session.tileBounds) return false;
                    const target = pipeline.studioGlobalTarget;
                    const previousViewport = target.viewport?.clone?.() || null;
                    const previousScissor = target.scissor?.clone?.() || null;
                    const previousScissorTest = target.scissorTest;
                    const snapshot = snapshotViewportRendererState(pipeline.renderer);
                    try {
                        target.viewport?.set?.(
                            session.tileBounds.x,
                            session.tileBounds.y,
                            session.tileBounds.width,
                            session.tileBounds.height
                        );
                        target.scissorTest = false;
                        pipeline.copyMaterial.uniforms.tInput.value = session.currentAverage.texture;
                        pipeline.copyMaterial.uniforms.uUvScale.value.set(1, 1);
                        pipeline.copyMaterial.uniforms.uUvOffset.value.set(0, 0);
                        pipeline.copyMaterial.uniforms.uWeight.value = 1;
                        pipeline.quad.material = pipeline.copyMaterial;
                        pipeline.profile('studio_bloom_commit_tile', () => {
                            pipeline.renderer.autoClear = false;
                            pipeline.renderer.setRenderTarget(target);
                            pipeline.renderer.setScissorTest?.(false);
                            pipeline.renderer.render(pipeline.scene, pipeline.camera);
                        });
                        session.committedTiles += 1;
                        return true;
                    } finally {
                        if (previousViewport && target.viewport) target.viewport.copy(previousViewport);
                        if (previousScissor && target.scissor) target.scissor.copy(previousScissor);
                        target.scissorTest = previousScissorTest;
                        configureViewportPostTarget(target, width, height);
                        restoreViewportRendererState(pipeline.renderer, snapshot);
                    }
                },
                finish() {
                    const snapshot = snapshotViewportRendererState(pipeline.renderer);
                    try {
                        session.result = pipeline.runHierarchy(
                            pipeline.studioGlobalTarget.texture,
                            width,
                            height,
                            settings,
                            profile,
                            session.sourceMode
                        );
                        session.result.studioSourceResolution = [width, height];
                        session.result.initialScale = scale;
                        session.result.extraGeometrySubmissions = session.extraGeometrySubmissions;
                        session.result.extraGeometryDrawCalls = session.extraGeometryDrawCalls;
                        session.result.sourcePasses = session.capturedSamples;
                        session.result.accumulationPasses = session.capturedSamples;
                        session.result.tileCommitPasses = session.committedTiles;
                        session.result.compatibilityDrawCalls = session.compatibilityDrawCalls;
                        session.result.drawCalls += session.capturedSamples * 2 +
                            session.committedTiles + session.compatibilityDrawCalls;
                        session.result.targetSwitches += session.capturedSamples * 2 +
                            session.committedTiles + session.compatibilityTargetPasses;
                        return session.result;
                    } finally {
                        restoreViewportRendererState(pipeline.renderer, snapshot);
                    }
                },
                async compositeCanvas(canvas, tiles, renderPreview, renderSession) {
                    if (!canvas || !session.result?.texture) return false;
                    const outputContext = canvas.getContext('2d', { alpha: true });
                    const scratch = createCanvas(2, 2);
                    const scratchContext = scratch.getContext('2d', { alpha: true });
                    const beautyTexture = new THREE.CanvasTexture(scratch);
                    beautyTexture.generateMipmaps = false;
                    beautyTexture.minFilter = THREE.LinearFilter;
                    beautyTexture.magFilter = THREE.LinearFilter;
                    const material = pipeline.studioCompositeMaterial;
                    material.uniforms.tBeauty.value = beautyTexture;
                    material.uniforms.tBloom.value = session.result.texture;
                    const grade = renderSession?.colorGradeSettings;
                    material.uniforms.uGradeEnabled.value = !!grade?.color_grading_enabled;
                    if (material.uniforms.uGradeEnabled.value) {
                        const temperature = clamp(toNumber(grade.temperature, 0), -1, 1);
                        const tint = clamp(toNumber(grade.tint, 0), -1, 1);
                        material.uniforms.uGrade.value.set(clamp(toNumber(grade.exposure, 1), .1, 4),
                            clamp(toNumber(grade.contrast, 1), 0, 3), clamp(toNumber(grade.saturation, 1), 0, 3),
                            clamp(toNumber(grade.vignette, 0), 0, 1));
                        material.uniforms.uGradeShift.value.set(temperature * .12 + tint * .025,
                            -Math.abs(tint) * .07, -temperature * .12 + tint * .025);
                    }
                    const gl = getRendererContext(pipeline.renderer);
                    material.uniforms.uOutputPremultiplied.value =
                        gl?.getContextAttributes?.()?.premultipliedAlpha !== false;
                    const snapshot = snapshotViewportRendererState(pipeline.renderer);
                    try {
                        for (let index = 0; index < tiles.length; index++) {
                            const tile = tiles[index];
                            const x0 = Math.max(0, Math.round(tile.outputX));
                            const y0 = Math.max(0, Math.round(tile.outputY));
                            const x1 = Math.min(canvas.width, Math.round(tile.outputX + tile.outputWidth));
                            const y1 = Math.min(canvas.height, Math.round(tile.outputY + tile.outputHeight));
                            const tileWidth = Math.max(1, x1 - x0);
                            const tileHeight = Math.max(1, y1 - y0);
                            scratch.width = tileWidth;
                            scratch.height = tileHeight;
                            scratchContext.globalCompositeOperation = 'copy';
                            scratchContext.globalAlpha = 1;
                            scratchContext.drawImage(canvas, x0, y0, tileWidth, tileHeight, 0, 0, tileWidth, tileHeight);
                            beautyTexture.needsUpdate = true;
                            material.uniforms.uBloomUvScale.value.set(
                                tileWidth / canvas.width,
                                tileHeight / canvas.height
                            );
                            material.uniforms.uBloomUvOffset.value.set(
                                x0 / canvas.width,
                                1 - y1 / canvas.height
                            );
                            pipeline.renderer.setSize?.(tileWidth, tileHeight, false);
                            pipeline.renderer.setRenderTarget(null);
                            pipeline.renderer.setScissorTest?.(false);
                            pipeline.renderer.autoClear = true;
                            pipeline.renderer.setClearColor?.(0x000000, 0);
                            if (gl) gl.viewport(0, 0, tileWidth, tileHeight);
                            pipeline.quad.material = material;
                            pipeline.profile('studio_bloom_composite', () => (
                                pipeline.renderer.render(pipeline.scene, pipeline.camera)
                            ));
                            await requireStudioGpuFence(pipeline.renderer, renderSession);
                            if (renderSession?.cancelled) return false;
                            outputContext.save();
                            outputContext.beginPath();
                            outputContext.rect(x0, y0, tileWidth, tileHeight);
                            outputContext.clip();
                            outputContext.clearRect(x0, y0, tileWidth, tileHeight);
                            outputContext.globalCompositeOperation = 'source-over';
                            outputContext.globalAlpha = 1;
                            outputContext.drawImage(
                                renderPreview.canvas,
                                0,
                                0,
                                tileWidth,
                                tileHeight,
                                x0,
                                y0,
                                tileWidth,
                                tileHeight
                            );
                            outputContext.restore();
                        }
                        if (renderSession) renderSession.colorGradeApplied = material.uniforms.uGradeEnabled.value;
                        session.result.compositePasses = tiles.length;
                        session.result.drawCalls += tiles.length;
                        session.result.targetSwitches += tiles.length;
                        return true;
                    } finally {
                        beautyTexture.dispose?.();
                        scratch.width = scratch.height = 1;
                        restoreViewportRendererState(pipeline.renderer, snapshot);
                    }
                },
                dispose(options = {}) {
                    if (options.contextLost || options.failed || !retained || !clipSession.retainsBloom(pipeline)) {
                        clipSession?.releaseRenderer(pipeline.renderer, options);
                        pipeline.releaseStudioResources(options);
                    }
                }
            };
            return session;
        }

        getActiveTargets() {
            return Array.from(new Set([
                this.sourceTarget,
                this.compatibilityTarget,
                this.studioGlobalTarget,
                this.studioSampleTarget,
                ...this.studioAverageTargets,
                ...this.downTargets,
                ...this.upTargets
            ].filter(Boolean)));
        }

        estimateBytes() {
            const targets = this.getActiveTargets();
            let bytes = 0;
            targets.forEach(target => {
                const type = target.texture?.type;
                const bytesPerChannel = type === THREE.FloatType ? 4 : (type === THREE.HalfFloatType ? 2 : 1);
                bytes += Math.max(1, target.width || 1) * Math.max(1, target.height || 1) * 4 * bytesPerChannel;
            });
            return bytes;
        }

        releaseStudioResources(options = {}) {
            if (this.renderer?.properties !== this.rendererProperties) {
                this.dispose({ contextLost: true });
                return;
            }
            if (options.contextLost !== true) {
                this.studioGlobalTarget?.dispose?.();
                this.studioSampleTarget?.dispose?.();
                this.studioAverageTargets.forEach(target => target?.dispose?.());
                // Keep lightweight shader owners warm, not high-resolution
                // framebuffer storage from the previous photograph.
                [this.sourceTarget, this.compatibilityTarget, ...this.downTargets, ...this.upTargets]
                    .forEach(target => target?.setSize?.(2, 2));
            }
            this.studioGlobalTarget = null;
            this.studioSampleTarget = null;
            this.studioAverageTargets = [null, null];
            this.lastResult = null;
            for (const material of [this.extractMaterial, this.downsampleMaterial, this.upsampleMaterial,
                this.copyMaterial, this.averageMaterial, this.studioCompositeMaterial]) {
                for (const [name, uniform] of Object.entries(material?.uniforms || {})) {
                    if (name.startsWith('t')) uniform.value = null;
                }
            }
        }

        dispose(options = {}) {
            if (this.disposed) return;
            this.disposed = true;
            if (options.contextLost !== true && this.renderer?.properties === this.rendererProperties) {
                [
                    this.sourceTarget,
                    this.compatibilityTarget,
                    this.studioGlobalTarget,
                    this.studioSampleTarget,
                    ...this.studioAverageTargets,
                    ...this.downTargets,
                    ...this.upTargets
                ].forEach(target => target?.dispose?.());
                [
                    this.extractMaterial,
                    this.downsampleMaterial,
                    this.upsampleMaterial,
                    this.copyMaterial,
                    this.averageMaterial,
                    this.studioCompositeMaterial,
                    this.geometry
                ].forEach(resource => resource?.dispose?.());
            }
            this.sourceTarget = null;
            this.compatibilityTarget = null;
            this.studioGlobalTarget = null;
            this.studioSampleTarget = null;
            this.studioAverageTargets = [null, null];
            this.downTargets = [];
            this.upTargets = [];
            this.lastResult = null;
            this.lastDiagnostics = null;
            this.lastCompatibilityDiagnostics = null;
            this.lastEnvironmentContribution = null;
            BLOOM_PIPELINE_INSTANCES.delete(this);
            this.levelPlanCacheKey = '';
            this.levelPlanCache = null;
        }
    }

    function disposeLightflowBloomPipelineForRenderer(previewOrRenderer, options = {}) {
        const renderer = previewOrRenderer?.renderer || previewOrRenderer;
        if (!renderer) return false;
        const pipeline = BLOOM_PIPELINE_BY_RENDERER.get(renderer);
        if (!pipeline) return false;
        BLOOM_PIPELINE_BY_RENDERER.delete(renderer);
        pipeline.dispose({ contextLost: options.contextLost === true });
        return true;
    }

    function getLightflowBloomPipeline(preview) {
        const renderer = preview?.renderer;
        if (!renderer) return null;
        const capabilities = window.LightflowRenderer?.getCapabilities?.(renderer, { probeHalfFloat: true }) || null;
        const generation = Number(capabilities?.generation) || 0;
        let pipeline = BLOOM_PIPELINE_BY_RENDERER.get(renderer);
        if (pipeline && (pipeline.disposed || pipeline.generation !== generation || capabilities?.lost ||
            pipeline.rendererProperties !== renderer.properties)) {
            pipeline.dispose({ contextLost: !!capabilities?.lost || pipeline.generation !== generation ||
                pipeline.rendererProperties !== renderer.properties });
            BLOOM_PIPELINE_BY_RENDERER.delete(renderer);
            pipeline = null;
        }
        if (!pipeline && !capabilities?.lost) {
            pipeline = new LightflowBloomPipeline(renderer, preview);
            BLOOM_PIPELINE_BY_RENDERER.set(renderer, pipeline);
            BLOOM_PIPELINE_INSTANCES.add(pipeline);
        }
        if (pipeline) pipeline.preview = preview;
        return pipeline;
    }

    function renderViewportBloomMaskFallback(preview, state, width, height) {
        const renderer = preview?.renderer;
        const scene = window.Canvas?.scene;
        if (!renderer || !scene || !THREE.WebGLRenderTarget) return false;

        let maskSizeChanged = false;
        if (!state.maskTarget) {
            state.maskTarget = createViewportPostTarget(
                width,
                height,
                'Lightflow_ViewportBloomMask',
                true,
                true,
                renderer
            );
            maskSizeChanged = true;
        } else {
            maskSizeChanged = state.maskTarget.width !== width || state.maskTarget.height !== height;
            configureViewportPostTarget(state.maskTarget, width, height);
        }

        const snapshot = snapshotViewportRendererState(renderer);
        const hiddenVisibility = new Map();
        let materialChanges = [];
        let succeeded = false;
        try {
            collectStudioRenderHiddenObjects().forEach(object => {
                if (!object || hiddenVisibility.has(object)) return;
                hiddenVisibility.set(object, object.visible);
                object.visible = false;
            });
            // Visit the visible hierarchy once. Thousands of cubes can share a
            // source material: resolve its emission and mask uniforms once per
            // pass, including the detection step, instead of once per face.
            materialChanges = buildBloomMaskManifest(scene);
            const resolver = createBloomMaskMaterialResolver();
            const hasEncodedEmission = materialChanges.some(change => {
                const materials = Array.isArray(change.material) ? change.material : [change.material];
                return materials.some(material => (
                    material?.visible !== false && resolver.getState(material).active
                ));
            });
            const atmosphere = window.LightflowAtmosphere;
            const atmosphereVolumes = atmosphere?.settings?.enabled
                ? atmosphere.getActiveVolumes?.(preview.camera)
                : null;
            const hasAtmosphereEmission = Array.isArray(atmosphereVolumes) && atmosphereVolumes.length > 0;
            if (!hasEncodedEmission && !hasAtmosphereEmission) {
                if (state.maskIsBlack && !maskSizeChanged) return true;
                renderer.autoClear = true;
                if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
                configureViewportPostTarget(state.maskTarget, width, height);
                renderer.setRenderTarget(state.maskTarget);
                renderer.setClearColor?.(0x000000, 0);
                renderer.clear?.(true, true, true);
                state.maskIsBlack = true;
                return true;
            }
            refreshBloomMaskManifest(materialChanges, resolver);
            materialChanges.forEach(change => {
                change.object.material = change.replacement;
            });
            renderer.autoClear = true;
            if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
            /*
             * In Three r129 setViewport() always multiplies by renderer DPR,
             * even when a render target is active. The target viewport is
             * already expressed in physical target pixels, so calling it here
             * produced the exact 1.25x offset seen with Windows scaling at 125%.
             * setRenderTarget() consumes target.viewport without a second DPR.
             */
            configureViewportPostTarget(state.maskTarget, width, height);
            renderer.setRenderTarget(state.maskTarget);
            renderer.setClearColor?.(0x000000, 0);
            renderer.clear?.(true, true, true);
            const renderFallbackMask = () => renderer.render(scene, preview.camera);
            if (typeof window.LightflowRenderer?.profilePass === 'function') {
                window.LightflowRenderer.profilePass(
                    preview,
                    'bloom_fallback_mask_geometry',
                    renderFallbackMask
                );
            } else {
                renderFallbackMask();
            }
            if (window.LightflowAtmosphere?.composite) {
                // Viewport Bloom consumes the current preview-quality Atmosphere
                // integration. Marking this as Studio forced a different frame
                // signature and could trigger a second volumetric raymarch.
                window.LightflowAtmosphere.composite(preview, { studio: false, bloomMask: true });
                renderer.setRenderTarget(state.maskTarget);
            }
            state.maskIsBlack = false;
            succeeded = true;
        } finally {
            for (let index = materialChanges.length - 1; index >= 0; index--) {
                materialChanges[index].object.material = materialChanges[index].material;
            }
            hiddenVisibility.forEach((visible, object) => { object.visible = visible; });
            restoreViewportRendererState(renderer, snapshot);
        }
        return succeeded;
    }

    function createViewportComposerResources(state) {
        if (state.postScene) return;
        state.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        state.postScene = new THREE.Scene();
        state.postGeometry = new THREE.PlaneGeometry(2, 2);

        state.compositeMaterial = new THREE.ShaderMaterial({
            uniforms: {
                tBeauty: { value: null },
                tBloom: { value: null },
                uUseBeauty: { value: false },
                uUseBloom: { value: true },
                uUseColorGrade: { value: false },
                uBeautyPremultiplied: { value: true },
                uOutputPremultiplied: { value: true },
                uExposure: { value: 1 },
                uContrast: { value: 1 },
                uSaturation: { value: 1 },
                uTemperature: { value: 0 },
                uTint: { value: 0 },
                uVignette: { value: 0 }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = vec4(position.xy, 0.0, 1.0);
                }
            `,
            fragmentShader: `
                precision highp float;
                uniform sampler2D tBeauty;
                uniform sampler2D tBloom;
                uniform bool uUseBeauty;
                uniform bool uUseBloom;
                uniform bool uUseColorGrade;
                uniform bool uBeautyPremultiplied;
                uniform bool uOutputPremultiplied;
                uniform float uExposure;
                uniform float uContrast;
                uniform float uSaturation;
                uniform float uTemperature;
                uniform float uTint;
                uniform float uVignette;
                varying vec2 vUv;

                vec3 srgbToLinear(vec3 color) {
                    vec3 lower = color / 12.92;
                    vec3 upper = pow(max((color + 0.055) / 1.055, vec3(0.0)), vec3(2.4));
                    return mix(lower, upper, step(vec3(0.04045), color));
                }
                vec3 linearToSRGB(vec3 color) {
                    color = max(color, vec3(0.0));
                    vec3 lower = color * 12.92;
                    vec3 upper = 1.055 * pow(color, vec3(1.0 / 2.4)) - 0.055;
                    return mix(lower, upper, step(vec3(0.0031308), color));
                }

                ${BLOOM_ALPHA_COMPOSITE_FRAGMENT}
                vec3 colorGrade(vec3 color) {
                    color *= uExposure;
                    color = (color - 0.5) * uContrast + 0.5;
                    float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
                    color = mix(vec3(luminance), color, uSaturation);
                    color += vec3(uTemperature * 0.12 + uTint * 0.025, -abs(uTint) * 0.07, -uTemperature * 0.12 + uTint * 0.025);
                    float edge = smoothstep(0.38, 0.78, length(vUv - 0.5));
                    color *= 1.0 - edge * uVignette * 0.82;
                    return max(color, vec3(0.0));
                }

                void main() {
                    vec4 beauty = texture2D(tBeauty, vUv);
                    vec3 bloom = vec3(0.0);
                    if (uUseBloom) {
                        vec4 bloomSample = texture2D(tBloom, vUv);
                        bloom = bloomSample.rgb * (1.0 - bloomSample.a);
                    }
                    vec4 color = composeBloomCoverage(beauty, bloom, uBeautyPremultiplied);
                    if (uUseColorGrade) color.rgb = clamp(colorGrade(color.rgb), 0.0, 1.0);
                    gl_FragColor = vec4(uOutputPremultiplied ? color.rgb * color.a : color.rgb, color.a);
                }
            `,
            depthTest: false,
            depthWrite: false,
            transparent: true,
            blending: THREE.CustomBlending,
            blendEquation: THREE.AddEquation,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
            blendEquationAlpha: THREE.AddEquation,
            blendSrcAlpha: THREE.ZeroFactor,
            blendDstAlpha: THREE.OneFactor
        });
        state.compositeMaterial.name = 'Lightflow_ViewportGPUComposer';
        state.postQuad = new THREE.Mesh(state.postGeometry, state.compositeMaterial);
        state.postQuad.frustumCulled = false;
        state.postScene.add(state.postQuad);
    }

    function ensureViewportBeautyTexture(state, renderer, snapshot, width, height) {
        let needsInitialization = false;
        if (!state.beautyTarget) {
            state.beautyTarget = createViewportPostTarget(
                width,
                height,
                'Lightflow_ViewportBeauty',
                false,
                false,
                renderer
            );
            needsInitialization = true;
        } else {
            needsInitialization = state.beautyTarget.width !== width || state.beautyTarget.height !== height;
            configureViewportPostTarget(state.beautyTarget, width, height);
        }
        // Initializing a WebGLRenderTarget gives r129 copyFramebufferToTexture
        // a real GPU texture without allocating or reading a CPU-side image.
        if (needsInitialization) {
            renderer.setRenderTarget(state.beautyTarget);
            restoreViewportRendererState(renderer, snapshot);
        }
        return state.beautyTarget.texture;
    }

    function getViewportBeautyTexture(state) {
        return state?.sharedBeautyTexture || state?.beautyTarget?.texture || null;
    }

    function renderViewportGPUComposite(preview, state, snapshot, bloomSettings, useBloom, useColorGrade) {
        const renderer = preview.renderer;
        createViewportComposerResources(state);
        const material = state.compositeMaterial;
        const uniforms = material.uniforms;
        const beautyTexture = getViewportBeautyTexture(state);
        const fallback = state.bloomResult?.texture || state.sharedEmissionTexture || state.maskTarget?.texture || beautyTexture;
        uniforms.tBeauty.value = beautyTexture || fallback;
        uniforms.tBloom.value = state.bloomResult?.texture || fallback;
        uniforms.uUseBeauty.value = true;
        const canvasPremultiplied = renderer.getContext?.().getContextAttributes?.()?.premultipliedAlpha !== false;
        uniforms.uBeautyPremultiplied.value = canvasPremultiplied;
        uniforms.uOutputPremultiplied.value = canvasPremultiplied;
        uniforms.uUseBloom.value = !!useBloom;
        uniforms.uUseColorGrade.value = !!useColorGrade;
        uniforms.uExposure.value = clamp(toNumber(currentSettings.exposure, 1), 0.1, 4);
        uniforms.uContrast.value = clamp(toNumber(currentSettings.contrast, 1), 0, 3);
        uniforms.uSaturation.value = clamp(toNumber(currentSettings.saturation, 1), 0, 3);
        uniforms.uTemperature.value = clamp(toNumber(currentSettings.temperature, 0), -1, 1);
        uniforms.uTint.value = clamp(toNumber(currentSettings.tint, 0), -1, 1);
        uniforms.uVignette.value = clamp(toNumber(currentSettings.vignette, 0), 0, 1);

        state.postQuad.material = material;
        // The copied final framebuffer already includes native overlays.
        // Replace it once so the halo can carry alpha beyond the geometry.
        material.transparent = false;
        material.blending = THREE.NoBlending;
        renderer.setRenderTarget?.(null);
        if (snapshot.viewport) renderer.setViewport?.(snapshot.viewport);
        if (snapshot.scissor) renderer.setScissor?.(snapshot.scissor);
        renderer.setScissorTest?.(snapshot.scissorTest);
        renderer.autoClear = false;
        const profilePass = window.LightflowRenderer?.profilePass;
        const profilerMode = window.LightflowFrameProfiler?.getMode?.();
        if (typeof profilePass === 'function' && profilerMode !== 'normal') {
            profilePass(preview, 'bloom_composite', () => renderer.render(state.postScene, state.postCamera));
        } else {
            renderer.render(state.postScene, state.postCamera);
        }
    }

    function getViewportComposerState(preview) {
        if (!preview?.canvas || !preview.renderer) return null;
        let state = VIEWPORT_COMPOSER_STATE.get(preview);
        if (state) return state;
        state = {
            preview,
            maskTarget: null,
            maskIsBlack: false,
            sharedEmissionTexture: null,
            bloomResult: null,
            beautyTarget: null,
            copyPosition: new THREE.Vector2(),
            postScene: null,
            postCamera: null,
            postQuad: null,
            postGeometry: null,
            compositeMaterial: null,
            adaptiveTier: VIEWPORT_BLOOM_PROFILES.adaptive.tier,
            adaptiveProfileBase: null,
            adaptiveProfileTier: -1,
            adaptiveProfile: null,
            dynamicScale: VIEWPORT_BLOOM_PROFILES.adaptive.scale,
            composerMs: 0,
            adaptiveFrames: 0,
            lastRender: 0,
            rendering: false,
            scheduled: false,
            disposed: false
        };
        VIEWPORT_COMPOSER_STATE.set(preview, state);
        return state;
    }

    function updateAdaptiveViewportBloom(state, elapsed, profile) {
        if (!profile.adaptive) return;
        state.composerMs = state.composerMs > 0 ? state.composerMs * 0.9 + elapsed * 0.1 : elapsed;
        const budget = window.LightflowFrameBudget?.get?.() || {};
        const bloomScale = clamp(toNumber(budget.bloomScale, 1), 0.5, 1);
        const pressure = bloomScale < 0.82;
        const spare = bloomScale > 0.98;
        state.adaptivePressureFrames = pressure ? (state.adaptivePressureFrames || 0) + 1 : 0;
        state.adaptiveSpareFrames = spare ? (state.adaptiveSpareFrames || 0) + 1 : 0;
        const states = profile.scaleStates || [0.25, 1 / 3, 0.5, 2 / 3];
        let tier = clamp(Math.round(Number(state.adaptiveTier ?? profile.tier ?? 2)), 0, states.length - 1);
        if (state.adaptivePressureFrames >= 90 && tier > 0) {
            tier -= 1;
            state.adaptivePressureFrames = 0;
            state.adaptiveSpareFrames = 0;
        } else if (state.adaptiveSpareFrames >= 180 && tier < states.length - 1) {
            tier += 1;
            state.adaptivePressureFrames = 0;
            state.adaptiveSpareFrames = 0;
        }
        state.adaptiveTier = tier;
        state.dynamicScale = states[tier];
    }

    function renderViewportComposer(preview) {
        if (!preview?.renderer || !preview.canvas || window.LightManagerStudioRenderSession || preview.sa_studio_render_active) return;
        if (window.ShaderEngine?.shouldDeferProjectPreviewEffect?.(3, preview)) return;
        if (!isLightflowRenderMode()) return;
        const measureFirstDraw = (label, callback) => (
            typeof window.ShaderEngine?.measureFirstPreviewDrawPhase === 'function'
                ? window.ShaderEngine.measureFirstPreviewDrawPhase(`viewport_composer.${label}`, callback)
                : callback()
        );
        const bloomSettings = resolveBloomSettings(currentSettings);
        const useBloom = !!(
            currentSettings.viewport_bloom_enabled &&
            studioBloomHasVisibleContribution(bloomSettings)
        );
        const useColorGrade = !!currentSettings.color_grading_enabled;
        if (!useBloom && !useColorGrade) return;

        const state = measureFirstDraw('get_state', () => getViewportComposerState(preview));
        if (!state || state.rendering || state.disposed) return;
        const now = performance.now();
        // Bloom preview's FPS cap must never throttle Color Grading by itself.
        // Without Bloom the grading pass should follow every viewport frame.
        const fpsLimit = useBloom ? clamp(toNumber(currentSettings.viewport_bloom_fps, 0), 0, 144) : 0;
        const interval = fpsLimit > 0 ? 1000 / fpsLimit : 0;
        if (interval > 0 && now - state.lastRender < interval) return;

        const renderer = preview.renderer;
        const snapshot = measureFirstDraw('snapshot_renderer', () => snapshotViewportRendererState(renderer));
        // The compositor is designed for the visible framebuffer. Nested
        // Studio/SSR/AO render-target passes must finish before it runs.
        if (snapshot.target) return;
        const currentViewport = snapshot.currentViewport;
        const drawingBuffer = renderer.getDrawingBufferSize?.(new THREE.Vector2()) || null;
        const viewWidth = Math.max(1, Math.round(currentViewport?.z || drawingBuffer?.x || preview.canvas.width || 1));
        const viewHeight = Math.max(1, Math.round(currentViewport?.w || drawingBuffer?.y || preview.canvas.height || 1));
        const baseProfile = getViewportBloomProfile(currentSettings);
        const profile = getBloomVisualProfile(state, getAdaptiveBloomProfile(state, baseProfile), preview);
        const rendererCapabilities = window.LightflowRenderer?.getCapabilities?.(renderer) || {};
        const legalDimension = Math.max(64, Number(rendererCapabilities.maxTextureSize) || profile.maxDimension);
        const bloomScale = Math.min(
            profile.scale,
            Math.min(profile.maxDimension, legalDimension) / Math.max(viewWidth, viewHeight)
        );
        const maskWidth = Math.max(2, Math.round(viewWidth * bloomScale));
        const maskHeight = Math.max(2, Math.round(viewHeight * bloomScale));
        const started = performance.now();

        state.rendering = true;
        try {
            const sharedFrame = measureFirstDraw(
                'get_frame_resources',
                () => window.LightflowFramePipeline?.getFrameResources?.(preview)
            );
            const canonicalSceneTexture = sharedFrame?.colorTexture || null;
            // The final framebuffer includes AO, atmosphere and native overlays.
            // Use its exact encoded beauty for the linear bloom addition; the
            // canonical scene texture remains the bright-surface extraction input.
            state.sharedBeautyTexture = null;
            state.sharedEmissionTexture = useBloom ? (sharedFrame?.emissionTexture || null) : null;
            const needsBeautyTexture = useColorGrade || useBloom;
            if (!needsBeautyTexture && canonicalSceneTexture && state.beautyTarget) {
                state.beautyTarget.dispose?.();
                state.beautyTarget = null;
            }
            if ((!useBloom || state.sharedEmissionTexture) && state.maskTarget) {
                state.maskTarget.dispose?.();
                state.maskTarget = null;
                state.maskIsBlack = false;
            }
            if (needsBeautyTexture && !state.sharedBeautyTexture) {
                const beauty = ensureViewportBeautyTexture(state, renderer, snapshot, viewWidth, viewHeight);
                if (!beauty || typeof renderer.copyFramebufferToTexture !== 'function') return;
                const originX = Math.max(0, Math.round(currentViewport?.x || 0));
                const originY = Math.max(0, Math.round(currentViewport?.y || 0));
                renderer.copyFramebufferToTexture(state.copyPosition.set(originX, originY), beauty);
            }
            let bloomReady = false;
            state.bloomResult = null;
            if (useBloom) {
                const bloomPipeline = measureFirstDraw(
                    'get_bloom_pipeline',
                    () => getLightflowBloomPipeline(preview)
                );
                let emissionTexture = state.sharedEmissionTexture;
                let emissionUsesCoverageAlpha = false;
                let compatibilityTexture = null;
                let sourceMode = emissionTexture ? 'mrt' : 'fallback_mask';
                if (emissionTexture && bloomPipeline) {
                    compatibilityTexture = measureFirstDraw(
                        'compatibility_source',
                        () => bloomPipeline.renderCompatibilitySource(
                            preview,
                            maskWidth,
                            maskHeight,
                            false,
                            false
                        )
                    );
                    if (sharedFrame?.compatibilityOccluders?.submissions > 0) {
                        sourceMode = 'mrt_plus_compatibility_occluders';
                    }
                    if (compatibilityTexture) {
                        sourceMode = sharedFrame?.compatibilityOccluders?.submissions > 0
                            ? 'mrt_plus_compatibility'
                            : 'mrt_plus_environment_atmosphere';
                    }
                } else if (renderViewportBloomMaskFallback(preview, state, maskWidth, maskHeight)) {
                    emissionTexture = state.maskTarget?.texture || null;
                    emissionUsesCoverageAlpha = true;
                }
                if (bloomPipeline && (emissionTexture || canonicalSceneTexture || getViewportBeautyTexture(state))) {
                    state.bloomResult = measureFirstDraw('bloom_run', () => bloomPipeline.run({
                            emissionTexture,
                            sceneTexture: canonicalSceneTexture || getViewportBeautyTexture(state),
                            compatibilityTexture,
                            depthTexture: sharedFrame?.depthTexture || null,
                            emissionUsesCoverageAlpha,
                            settings: bloomSettings,
                            profile,
                            width: maskWidth,
                            height: maskHeight,
                            sourceMode,
                            // renderViewportComposer owns the renderer snapshot for
                            // the entire post chain. Avoid a redundant nested state
                            // query/restore here; the following composite explicitly
                            // binds the visible framebuffer and viewport.
                            preserveRendererState: false
                        }));
                    bloomReady = !!state.bloomResult;
                }
            }
            measureFirstDraw('gpu_composite', () => {
                renderViewportGPUComposite(preview, state, snapshot, bloomSettings, bloomReady, useColorGrade);
            });
            state.lastRender = now;
        } catch (error) {
            if (!state.failureReported) {
                state.failureReported = true;
                console.warn('[Studio Render] realtime GPU composer failed', error);
            }
        } finally {
            measureFirstDraw('restore_renderer', () => restoreViewportRendererState(renderer, snapshot));
            state.sharedBeautyTexture = null;
            state.sharedEmissionTexture = null;
            state.rendering = false;
            updateAdaptiveViewportBloom(state, performance.now() - started, baseProfile);
        }
    }

    function getViewportComposerPrimeDescriptor(preview, rendererSnapshot = null) {
        if (!preview?.renderer || !preview.canvas || window.LightManagerStudioRenderSession || preview.sa_studio_render_active) {
            return { active: false, key: 'inactive' };
        }
        if (!isLightflowRenderMode()) return { active: false, key: 'inactive' };

        const bloomSettings = resolveBloomSettings(currentSettings);
        const useBloom = !!(
            currentSettings.viewport_bloom_enabled &&
            studioBloomHasVisibleContribution(bloomSettings)
        );
        const useColorGrade = !!currentSettings.color_grading_enabled;
        if (!useBloom && !useColorGrade) return { active: false, key: 'inactive' };

        const state = getViewportComposerState(preview);
        if (!state || state.disposed) return { active: false, key: 'unavailable' };
        const renderer = preview.renderer;
        const snapshot = rendererSnapshot || snapshotViewportRendererState(renderer);
        const currentViewport = snapshot.currentViewport;
        const drawingBuffer = renderer.getDrawingBufferSize?.(new THREE.Vector2()) || null;
        const viewWidth = Math.max(
            1,
            Math.round(currentViewport?.z || drawingBuffer?.x || preview.canvas.width || 1)
        );
        const viewHeight = Math.max(
            1,
            Math.round(currentViewport?.w || drawingBuffer?.y || preview.canvas.height || 1)
        );
        const baseProfile = getViewportBloomProfile(currentSettings);
        const profile = getBloomVisualProfile(state, getAdaptiveBloomProfile(state, baseProfile), preview);
        const rendererCapabilities = window.LightflowRenderer?.getCapabilities?.(renderer) || {};
        const legalDimension = Math.max(
            64,
            Number(rendererCapabilities.maxTextureSize) || profile.maxDimension
        );
        const bloomScale = Math.min(
            profile.scale,
            Math.min(profile.maxDimension, legalDimension) / Math.max(viewWidth, viewHeight)
        );
        const maskWidth = Math.max(2, Math.round(viewWidth * bloomScale));
        const maskHeight = Math.max(2, Math.round(viewHeight * bloomScale));
        const levelPlan = useBloom
            ? createBloomLevelPlan(maskWidth, maskHeight, bloomSettings, profile)
            : [];
        const key = [
            'display-linear-bloom-alpha-v5',
            useBloom ? 1 : 0,
            useColorGrade ? 1 : 0,
            Math.round(Number(currentViewport?.x) || 0),
            Math.round(Number(currentViewport?.y) || 0),
            viewWidth,
            viewHeight,
            Number(renderer.getPixelRatio?.()) || Number(window.devicePixelRatio) || 1,
            Number(rendererCapabilities.generation) || 0,
            Number(renderer.outputEncoding) || 0,
            Number(renderer.toneMapping) || 0,
            supportsViewportHalfFloat(renderer) ? 'half' : 'byte',
            profile?.quality || currentSettings.viewport_bloom_quality || '',
            Number(profile?.tier) || 0,
            Number(profile?.scale) || 0,
            Number(profile?.maxLevels) || 0,
            Number(profile?.minMipSize) || 0,
            legalDimension,
            maskWidth,
            maskHeight,
            levelPlan.map(level => `${level.width}x${level.height}`).join(','),
            Number(bloomSettings.bloom_radius) || 0,
            Number(bloomSettings.bloom_core_radius) || 0
        ].join('|');
        return {
            active: true,
            key,
            state,
            renderer,
            snapshot,
            bloomSettings,
            useBloom,
            useColorGrade,
            profile,
            viewWidth,
            viewHeight,
            maskWidth,
            maskHeight,
            levelPlan
        };
    }

    function getViewportComposerPrimeKey(preview) {
        return getViewportComposerPrimeDescriptor(preview)?.key || 'inactive';
    }

    function primeViewportComposerResources(preview) {
        const descriptor = getViewportComposerPrimeDescriptor(preview);
        if (!descriptor?.active) {
            return {
                success: descriptor?.key !== 'unavailable',
                durationMs: 0,
                targets: 0
            };
        }
        const {
            bloomSettings,
            useBloom,
            useColorGrade,
            state,
            renderer,
            snapshot,
            profile,
            viewWidth,
            viewHeight,
            maskWidth,
            maskHeight,
            levelPlan
        } = descriptor;
        if (state.rendering) return { success: false, durationMs: 0, targets: 0 };
        const startedAt = performance.now();
        let realizedTargets = 0;
        let success = true;
        try {
            createViewportComposerResources(state);
            // The realtime composer presents this fullscreen material directly to
            // the default framebuffer. Resource-only priming used to allocate the
            // Bloom hierarchy but leave this exact outputEncoding program variant
            // for the first visible frame to compile. Compile it against the same
            // framebuffer context now; renderer.compile() does not rasterize or
            // present any pixels, and the renderer snapshot is restored below.
            renderer.setRenderTarget?.(null);
            renderer.compile?.(state.postScene, state.postCamera);

            if (useColorGrade || useBloom) {
                state.beautyTarget = state.beautyTarget || createViewportPostTarget(
                    viewWidth,
                    viewHeight,
                    'Lightflow_ViewportBeauty',
                    false,
                    false,
                    renderer
                );
                configureViewportPostTarget(state.beautyTarget, viewWidth, viewHeight);
                renderer.setRenderTarget(state.beautyTarget);
                renderer.setClearColor?.(0x000000, 0);
                renderer.clear?.(true, false, false);
                realizedTargets += 1;
            }

            if (useBloom) {
                const pipeline = getLightflowBloomPipeline(preview);
                if (!pipeline) return { success: false, durationMs: 0, targets: realizedTargets };
                pipeline.sourceTarget = pipeline.ensureTarget(
                    pipeline.sourceTarget,
                    maskWidth,
                    maskHeight,
                    'Lightflow_BloomV3_Source',
                    true
                );
                const plan = pipeline.getLevelPlan(maskWidth, maskHeight, bloomSettings, profile);
                if (
                    plan.length !== levelPlan.length ||
                    plan.some((level, index) => (
                        level.width !== levelPlan[index]?.width ||
                        level.height !== levelPlan[index]?.height
                    ))
                ) {
                    success = false;
                    throw new Error('Viewport composer prime descriptor drifted during allocation.');
                }
                for (let index = 1; index < plan.length; index++) {
                    const level = plan[index];
                    pipeline.downTargets[index - 1] = pipeline.ensureTarget(
                        pipeline.downTargets[index - 1],
                        level.width,
                        level.height,
                        'Lightflow_BloomV3_Down' + index,
                        true
                    );
                }
                for (let index = plan.length - 2; index >= 0; index--) {
                    const level = plan[index];
                    pipeline.upTargets[index] = pipeline.ensureTarget(
                        pipeline.upTargets[index],
                        level.width,
                        level.height,
                        'Lightflow_BloomV3_Up' + index,
                        true
                    );
                }
                while (pipeline.downTargets.length > plan.length - 1) pipeline.downTargets.pop()?.dispose?.();
                while (pipeline.upTargets.length > plan.length - 1) pipeline.upTargets.pop()?.dispose?.();
                [
                    pipeline.sourceTarget,
                    ...pipeline.downTargets,
                    ...pipeline.upTargets
                ].filter(Boolean).forEach(target => {
                    renderer.setRenderTarget(target);
                    renderer.setScissorTest?.(false);
                    renderer.setClearColor?.(0x000000, 0);
                    renderer.clear?.(true, false, false);
                    realizedTargets += 1;
                });

                // Resource binding above realizes the exact live-size Bloom
                // storage, but Three r129 still defers each fullscreen material's
                // target-encoding program until its first draw. Compile the three
                // realtime hierarchy families against their actual offscreen
                // target class so no visible frame has to discover them. This is
                // compile-only: no Bloom pixels are generated or presented here.
                const previousQuadMaterial = pipeline.quad.material;
                try {
                    const bloomCompileUnits = [
                        [pipeline.extractMaterial, pipeline.sourceTarget],
                        [pipeline.downsampleMaterial, pipeline.downTargets[0] || null],
                        [pipeline.upsampleMaterial, pipeline.upTargets[0] || null]
                    ];
                    bloomCompileUnits.forEach(([material, target]) => {
                        if (!material || !target) return;
                        pipeline.quad.material = material;
                        renderer.setRenderTarget(target);
                        renderer.compile?.(pipeline.scene, pipeline.camera);
                    });
                } finally {
                    pipeline.quad.material = previousQuadMaterial;
                }
            }
        } catch (error) {
            success = false;
            console.warn('[Studio Render] viewport composer resource prime failed', error);
        } finally {
            restoreViewportRendererState(renderer, snapshot);
        }
        return {
            success,
            durationMs: Math.max(0, performance.now() - startedAt),
            targets: realizedTargets
        };
    }

    function collectStudioRenderPreviews() {
        const previews = new Set();
        if (window.Preview?.selected) previews.add(Preview.selected);
        if (Array.isArray(window.Preview?.all)) Preview.all.forEach(preview => previews.add(preview));
        [window.main_preview, window.MediaPreview, window.Screencam?.NoAAPreview].forEach(preview => {
            if (preview) previews.add(preview);
        });
        return previews;
    }

    function collectStudioRenderRenderers() {
        const renderers = [];
        const canvases = new Set();
        collectStudioRenderPreviews().forEach(preview => {
            const renderer = preview?.renderer;
            const canvas = renderer?.domElement;
            if (!renderer || !canvas || canvases.has(canvas)) return;
            canvases.add(canvas);
            renderers.push(renderer);
        });
        return renderers;
    }

    function patchViewportComposer(preview) {
        if (!preview?.renderer || typeof preview.render !== 'function') return;
        if (window.LightflowFramePipeline?.disposed === false) {
            window.LightflowFramePipeline.patchPreview?.(preview);
            return;
        }
        const existingState = VIEWPORT_COMPOSER_STATE.get(preview);
        if (existingState && !existingState.wrapperDetached) return;
        const originalRender = preview.render;
        const patchedRender = function lightflowSceneComposerRender() {
            const result = originalRender.apply(this, arguments);
            scheduleViewportComposer(this);
            return result;
        };
        const state = getViewportComposerState(preview);
        if (!state) return;
        state.originalRender = originalRender;
        state.patchedRender = patchedRender;
        state.wrapperDetached = false;
        preview.render = patchedRender;
    }

    function scheduleViewportComposer(preview) {
        const state = getViewportComposerState(preview);
        if (!state || state.scheduled) return;
        state.scheduled = true;
        const scheduledRevision = sceneComposerRevision;
        const scheduledProject = window.Project || null;
        const run = () => {
            state.scheduled = false;
            if (state.disposed) return;
            if (scheduledRevision !== sceneComposerRevision || scheduledProject !== (window.Project || null)) return;
            const activePreview = getPreview();
            if (activePreview && preview !== activePreview) return;
            renderViewportComposer(preview);
        };
        // A microtask runs after every synchronous preview wrapper (including
        // AO and Atmosphere) but before the browser presents the frame. This
        // avoids both the old AO load-order race and a one-frame Bloom lag.
        if (typeof queueMicrotask === 'function') {
            queueMicrotask(run);
        } else if (typeof Promise !== 'undefined') {
            Promise.resolve().then(run);
        } else {
            setTimeout(run, 0);
        }
    }

    function patchAllViewportComposers() {
        if (window.LightflowFramePipeline?.disposed === false) {
            attachViewportComposerToFramePipeline();
            return;
        }
        collectStudioRenderPreviews().forEach(patchViewportComposer);
    }

    function attachViewportComposerToFramePipeline() {
        if (framePipelineRegistration || window.LightflowFramePipeline?.disposed !== false) return;
        const registerResource = (name, descriptor) => {
            const registration = window.LightflowFramePipeline.registerResource?.(name, descriptor);
            if (registration) framePipelineResources.push(registration);
        };
        registerResource('viewportComposerBeauty', {
            owner: 'studio_viewport', format: 'rgba8', scale: 1
        });
        registerResource('viewportBloomSource', {
            owner: 'studio_viewport', format: 'rgba16f', scale: 0.5
        });
        for (let index = 1; index <= 5; index++) {
            registerResource(`viewportBloomDown${index}`, {
                owner: 'studio_viewport',
                format: 'rgba16f',
                scale: Math.pow(0.5, index + 1)
            });
            registerResource(`viewportBloomUp${index - 1}`, {
                owner: 'studio_viewport',
                format: 'rgba16f',
                scale: Math.pow(0.5, index)
            });
        }
        const bloomActive = () => !!(
            currentSettings.viewport_bloom_enabled &&
            studioBloomHasVisibleContribution(resolveBloomSettings(currentSettings))
        );
        const gradingActive = () => !!currentSettings.color_grading_enabled;
        framePipelineRegistration = window.LightflowFramePipeline.registerPass?.('viewport_composer', {
            priority: 300,
            reads: ['framebuffer'],
            dynamicReads: () => bloomActive()
                ? ['sceneColor', 'sceneDepth', 'sceneEmission']
                : [],
            writes: ['framebuffer'],
            dynamicWrites: () => [
                ...(gradingActive() ? ['viewportComposerBeauty'] : []),
                ...(bloomActive() ? [
                    'viewportBloomSource',
                    'viewportBloomDown1', 'viewportBloomDown2', 'viewportBloomDown3',
                    'viewportBloomDown4', 'viewportBloomDown5',
                    'viewportBloomUp0', 'viewportBloomUp1', 'viewportBloomUp2',
                    'viewportBloomUp3', 'viewportBloomUp4'
                ] : [])
            ],
            dependsOn: ['rendercraft_rim', 'atmosphere'],
            enabled: preview => !!(
                preview &&
                !preview.sa_studio_render_active &&
                !window.LightManagerStudioRenderSession &&
                isLightflowRenderMode() &&
                (
                    bloomActive() || gradingActive()
                )
            ),
            execute: preview => renderViewportComposer(preview)
        }) || null;
    }

    function detachViewportComposerFromFramePipeline() {
        framePipelineRegistration?.delete?.();
        framePipelineRegistration = null;
        framePipelineResources.forEach(registration => registration?.delete?.());
        framePipelineResources = [];
    }

    function estimateViewportTargetBytes(target) {
        if (!target) return 0;
        const textureCount = Array.isArray(target.texture) ? target.texture.length : 1;
        const type = Array.isArray(target.texture) ? target.texture[0]?.type : target.texture?.type;
        const bytesPerChannel = type === THREE.FloatType ? 4 : (type === THREE.HalfFloatType ? 2 : 1);
        const colorBytes = Math.max(1, target.width || 1) * Math.max(1, target.height || 1) * 4 * bytesPerChannel * textureCount;
        const depthBytes = target.depthBuffer ? Math.max(1, target.width || 1) * Math.max(1, target.height || 1) * 4 : 0;
        return colorBytes + depthBytes;
    }

    function releaseViewportComposerResources(state) {
        if (!state) return;
        state.maskTarget?.dispose?.();
        state.beautyTarget?.dispose?.();
        state.compositeMaterial?.dispose?.();
        state.postGeometry?.dispose?.();
        state.maskTarget = null;
        state.beautyTarget = null;
        state.compositeMaterial = null;
        state.postGeometry = null;
        state.postQuad = null;
        state.postScene = null;
        state.postCamera = null;
        state.sharedBeautyTexture = null;
        state.sharedEmissionTexture = null;
        state.maskIsBlack = false;
        state.rendering = false;
    }

    function pruneViewportComposers(activePreviews = collectStudioRenderPreviews()) {
        const active = activePreviews instanceof Set
            ? activePreviews
            : new Set(activePreviews || []);
        VIEWPORT_COMPOSER_STATE.forEach((state, preview) => {
            if (active.has(preview)) return;
            if (preview?.render === state.patchedRender) preview.render = state.originalRender;
            releaseViewportComposerResources(state);
            const renderer = preview?.renderer;
            const activeRendererPreview = renderer
                ? Array.from(active).find(candidate => candidate?.renderer === renderer) || null
                : null;
            if (activeRendererPreview) {
                const pipeline = BLOOM_PIPELINE_BY_RENDERER.get(renderer);
                if (pipeline?.preview === preview) pipeline.preview = activeRendererPreview;
            } else {
                disposeLightflowBloomPipelineForRenderer(renderer, {
                    contextLost: isStudioPreviewContextLost(preview)
                });
            }
            state.disposed = true;
            VIEWPORT_COMPOSER_STATE.delete(preview);
        });
    }

    function getStudioResourceDiagnostics() {
        let renderTargets = 0;
        let estimatedBytes = 0;
        VIEWPORT_COMPOSER_STATE.forEach(state => {
            [state.maskTarget, state.beautyTarget].forEach(target => {
                if (!target) return;
                renderTargets += 1;
                estimatedBytes += estimateViewportTargetBytes(target);
            });
        });
        const bloomPipelines = Array.from(BLOOM_PIPELINE_INSTANCES).filter(pipeline => !pipeline.disposed);
        const latestBloom = bloomPipelines
            .map(pipeline => pipeline.lastDiagnostics)
            .filter(Boolean)
            .sort((left, right) => (right.estimatedBytes || 0) - (left.estimatedBytes || 0))[0] || null;
        const bloomEstimatedBytes = bloomPipelines.reduce(
            (sum, pipeline) => sum + pipeline.estimateBytes(),
            0
        );
        const bloomTargetCount = bloomPipelines.reduce(
            (sum, pipeline) => sum + pipeline.getActiveTargets().length,
            0
        );
        return {
            bloomPipeline: 'native-mip-progressive-v3',
            bloomSourceMode: latestBloom?.sourceMode || 'inactive',
            bloomWorkingFormat: latestBloom?.workingFormat || 'unallocated',
            bloomInitialScale: latestBloom?.initialScale || 0,
            bloomExtractPasses: latestBloom?.sourcePasses || (latestBloom ? 1 : 0),
            bloomLevels: latestBloom?.plan?.length || 0,
            bloomDownsampleKernel: latestBloom?.downsampleKernel || 'none',
            bloomUpsampleKernel: latestBloom?.upsampleKernel || 'none',
            bloomActiveTargets: bloomTargetCount,
            bloomEstimatedBytes,
            bloomExtraGeometrySubmissions: latestBloom?.extraGeometrySubmissions || 0,
            bloomDrawCalls: latestBloom?.drawCalls || 0,
            bloomTargetSwitches: latestBloom?.targetSwitches || 0,
            studioBloomSourceResolution: latestBloom?.studioSourceResolution || null,
            bloomDerivedMaterials: BLOOM_MASK_STATE.derivedResources.size,
            pluginResources: BLOOM_MASK_STATE.resources.size,
            viewportComposerStates: VIEWPORT_COMPOSER_STATE.size,
            viewportComposerRenderTargets: renderTargets,
            viewportComposerEstimatedBytes: estimatedBytes,
            studioAccumulationMode: lastStudioAccumulationMode,
            studioAccumulatorBytes: activeStudioAccumulatorBytes,
            ownedPreview: !!studioRenderPreviewOwner.preview,
            ownedPreviewFamily: studioRenderPreviewOwner.familyKey || null,
            ownedPreviewGeneration: studioRenderPreviewOwner.generation,
            ownedPreviewCreated: studioRenderPreviewOwner.created,
            ownedPreviewRetired: studioRenderPreviewOwner.retired,
            ownedPreviewFamilyReuses: studioRenderPreviewOwner.familyReuses,
            ownedPreviewLastRetireReason: studioRenderPreviewOwner.lastRetireReason || null,
            ownedPreviewPrograms: studioRenderPreviewOwner.preview?.renderer?.info?.programs?.length || 0,
            ownedPreviewContextLost: isStudioPreviewContextLost(studioRenderPreviewOwner.preview)
        };
    }

    function resetSceneComposerLifecycle() {
        sceneComposerRevision += 1;
        if (typeof sceneComposerRefreshFrame === 'number' && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(sceneComposerRefreshFrame);
        }
        sceneComposerRefreshFrame = null;
        disposeBloomDerivedResources();
        pruneViewportComposers();
        VIEWPORT_COMPOSER_STATE.forEach(state => {
            state.scheduled = false;
            releaseViewportComposerResources(state);
        });
    }

    function detachViewportComposerWrappers() {
        VIEWPORT_COMPOSER_STATE.forEach((state, preview) => {
            if (preview?.render !== state.patchedRender) return;
            preview.render = state.originalRender;
            state.wrapperDetached = true;
        });
    }

    function disposeViewportComposers() {
        VIEWPORT_COMPOSER_STATE.forEach((state, preview) => {
            if (preview?.render === state.patchedRender) preview.render = state.originalRender;
            state.disposed = true;
            releaseViewportComposerResources(state);
        });
        VIEWPORT_COMPOSER_STATE.clear();
    }

    async function exportPngBlob(blob, name, type) {
        /*
         * Blockbench desktop expects image exports as data URLs. A binary
         * Buffer/Uint8Array export may silently return without opening the
         * native save dialog, so keep the proven savetype "image" route.
         */
        const dataUrl = await blobToDataUrl(blob);
        if (!dataUrl || !dataUrl.startsWith('data:image/png')) {
            throw new Error('Studio Render could not prepare a valid PNG for export.');
        }
        Blockbench.export({
            resource_id: 'studio_render',
            extensions: ['png'],
            type,
            savetype: 'image',
            name,
            content: dataUrl
        });
        return dataUrl;
    }

    let finishedImageViewer = null;
    let lastRenderedImage = null;
    async function openLastStudioRender(preparedDataUrl) {
        const result=lastRenderedImage;
        if(!result)return false;
        const dataUrl=preparedDataUrl || await blobToDataUrl(result.blob);
        if(lastRenderedImage!==result)return false;
        if(window.LightManagerUI?.mediaViewer?.openImage){
            finishedImageViewer?.dispose();
            finishedImageViewer=window.LightManagerUI.mediaViewer.openImage({src:dataUrl,name:result.name,
                save:()=>exportPngBlob(result.blob,result.name,translate('data.image','Image')),
                copy:()=>copyImageToClipboard(result.blob)});
        }else if(window.Screencam?.returnScreenshot)Screencam.returnScreenshot(dataUrl);
        else return false;
        return true;
    }
    async function deliverRender(imageBlob, size, settings) {
        const name = settings.file_name.replace(/[\\/:*?"<>|]+/g, '_') || DEFAULT_SETTINGS.file_name;
        lastRenderedImage={blob:imageBlob,name};
        if (settings.destination === 'save') {
            await exportPngBlob(imageBlob, name, translate('data.image', 'Image'));
        } else if (settings.destination === 'clipboard') {
            await copyImageToClipboard(imageBlob);
        } else {
            // Blockbench image codecs and screenshot preview reliably consume
            // data URLs, while blob: URLs can be rejected by Electron.
            const dataUrl = await blobToDataUrl(imageBlob);
            if (settings.destination === 'texture' && window.Codecs?.image) {
                const existingTextures = new Set(Texture.all || []);
                const loaded = await Codecs.image.load(dataUrl, '', [size.width, size.height]);
                const newTextures = (Texture.all || []).filter(texture => !existingTextures.has(texture));
                // The codec may insert or return the imported texture. Never
                // rename Texture.all[0], which might be an author's existing asset.
                const imported = newTextures.includes(loaded) ? loaded
                    : newTextures.length === 1 ? newTextures[0] : null;
                if (imported) imported.name = name;
            } else if (window.LightManagerUI?.mediaViewer?.openImage) {
                await openLastStudioRender(dataUrl);
            } else if (window.Screencam?.returnScreenshot) {
                Screencam.returnScreenshot(dataUrl);
            } else {
                Blockbench.export({
                    resource_id: 'studio_render',
                    extensions: ['png'],
                    type: 'PNG Image',
                    savetype: 'image',
                    name,
                    content: dataUrl
                });
            }
        }
        Blockbench.showQuickMessage(translate('studio_render.message.rendered'));
    }

    function waitForStudioContextRestore(renderer, timeoutMs = 8000) {
        const gl = getRendererContext(renderer);
        if (!gl?.isContextLost?.()) return Promise.resolve(true);
        const canvas = renderer?.domElement;
        if (!canvas?.addEventListener) return Promise.resolve(false);
        return new Promise(resolve => {
            let settled = false;
            let timer = null;
            const finish = value => {
                if (settled) return;
                settled = true;
                canvas.removeEventListener('webglcontextrestored', onRestored, false);
                if (timer !== null) clearTimeout(timer);
                resolve(value);
            };
            const onRestored = () => finish(true);
            canvas.addEventListener('webglcontextrestored', onRestored, false);
            timer = setTimeout(() => finish(false), Math.max(250, Number(timeoutMs) || 8000));
        });
    }

    async function waitForAllStudioContextRestores(timeoutMs = 10000) {
        const renderers = collectStudioRenderRenderers();
        if (!renderers.length) return true;
        const results = await Promise.all(renderers.map(renderer => (
            waitForStudioContextRestore(renderer, timeoutMs)
        )));
        const restored = results.every(Boolean);
        // Three rebuilds renderer internals synchronously from its restored event,
        // but Lightflow/Blockbench managers repaint from RAF/microtask callbacks.
        // Do not release Studio ownership into that same event turn.
        if (restored) {
            await waitForFrame();
            await waitForFrame();
        }
        return restored;
    }

    function attachStudioContextMonitor(session) {
        if (!session) return;
        session.contextListeners = [];
        collectStudioRenderRenderers().forEach(renderer => {
            const canvas = renderer?.domElement;
            if (!canvas?.addEventListener) return;
            const onLost = event => {
                const preview = canvas.preview || null;
                if (preview?.sa_studio_intentional_context_retire) return;
                const studioRendererLost = renderer === session.renderRenderer;
                const statusMessage = event?.statusMessage || '';
                session.anyContextLost = true;
                session.contextLossCount = (session.contextLossCount || 0) + 1;
                if (statusMessage) session.contextStatusMessages.push(statusMessage);
                if (studioRendererLost) {
                    session.studioContextLost = true;
                    if (!session.tileSafetyDowngraded) {
                        session.tileSafetyDowngraded = true;
                        recordStudioTileSafetyFailure(session.renderRenderer, session);
                    }
                }
                if (window.LightflowStudioRenderDiagnostics) {
                    window.LightflowStudioRenderDiagnostics.anyContextLost = true;
                    window.LightflowStudioRenderDiagnostics.contextLost = !!session.studioContextLost;
                    window.LightflowStudioRenderDiagnostics.contextLossCount = session.contextLossCount;
                    window.LightflowStudioRenderDiagnostics.contextStatusMessages = session.contextStatusMessages.slice();
                    if (studioRendererLost) {
                        window.LightflowStudioRenderDiagnostics.tileSafetyOutcome = 'context_lost';
                    }
                }
            };
            const onRestored = () => {
                session.contextRestoreCount = (session.contextRestoreCount || 0) + 1;
                if (window.LightflowStudioRenderDiagnostics) {
                    window.LightflowStudioRenderDiagnostics.contextRestoreCount = session.contextRestoreCount;
                }
            };
            canvas.addEventListener('webglcontextlost', onLost, false);
            canvas.addEventListener('webglcontextrestored', onRestored, false);
            session.contextListeners.push({ canvas, onLost, onRestored });
        });
    }

    function detachStudioContextMonitor(session) {
        (session?.contextListeners || []).forEach(record => {
            try { record.canvas.removeEventListener('webglcontextlost', record.onLost, false); } catch (error) {}
            try { record.canvas.removeEventListener('webglcontextrestored', record.onRestored, false); } catch (error) {}
        });
        if (session) session.contextListeners = [];
    }

    function journalStudioRenderAttempt(phase, details = {}) {
        try {
            const key = 'studio_render_last_attempt_v1';
            if (phase === 'checkpoint') {
                const previous = JSON.parse(localStorage.getItem(key) || 'null');
                if (previous?.active) localStorage.setItem('studio_render_interrupted_attempt_v1', JSON.stringify(previous));
                studioRenderAttemptJournal = { startedAt: Date.now(), active: true };
            }
            if (!studioRenderAttemptJournal) return;
            Object.assign(studioRenderAttemptJournal, details, { phase, updatedAt: Date.now() });
            localStorage.setItem(key, JSON.stringify(studioRenderAttemptJournal));
        } catch (error) {
            // Diagnostics must never prevent rendering when storage is disabled/full.
        }
    }

    async function quiesceViewportWarmupForStudio(preflight) {
        const engine = window.ShaderEngine;
        if (!engine?.pauseViewportShaderWarmupForStudio) return { preempted: false, waitedMs: 0 };
        const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const preempted = engine.pauseViewportShaderWarmupForStudio() === true;
        // KHR completion polling is cooperative, but submitting the last
        // viewport program may already be inside ANGLE. Allow its callback to
        // relinquish GPU ownership before starting an IndexedDB transaction;
        // otherwise the transaction timer can fire while the renderer is busy.
        const hasActiveJobs = () => !!engine.shaderWarmupCurrentTask ||
            !!engine.shaderWarmupParallelTask ||
            Number(engine.shaderWarmupParallelStats?.activeJobs) > 0;
        let frames = 0;
        while (hasActiveJobs() && !preflight?.cancelled) {
            await waitForFrame();
            frames++;
            // Never run the recovery transaction concurrently with a stuck
            // viewport compiler. Report the actual blocked stage rather than
            // calling a busy IndexedDB transaction a checkpoint timeout.
            if ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt > 120000 && hasActiveJobs()) {
                throw new Error('Studio Render could not quiesce the viewport shader compiler.');
            }
        }
        if (preempted && !preflight?.cancelled) {
            // Allow an async prepareSceneSources/submit callback that was
            // already queued before preemption to observe its revoked owner.
            await waitForFrame();
            await waitForFrame();
        }
        return {
            preempted,
            waitedMs: Math.max(0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt),
            frames
        };
    }

    async function checkpointStudioRenderProject(project, options = {}) {
        const db = window.AutoBackup?.db;
        if (!project || !db?.objectStoreNames?.contains('projects') ||
            typeof window.Codecs?.project?.compile !== 'function') {
            return { saved: false, reason: 'native-recovery-unavailable' };
        }
        const clip = cinematicRenderSessions.has(options.cinematicSession) ? options.cinematicSession : null;
        if (clip && studioRecoveryCheckpointClips.get(clip) === project) {
            return { saved: true, reason: 'clip-already-checkpointed' };
        }
        const startedAt = performance.now();
        // Match Blockbench's native recovery record. Serialize before opening the
        // transaction: compiling a large model must not let IndexedDB auto-commit
        // an empty transaction. Never write the author's .bbmodel or saved flag.
        const model = window.Codecs.project.compile({ compressed: false, backup: true, raw: true });
        const record = { uuid: project.uuid, data: JSON.stringify(model), name: project.name,
            date: Math.round(Date.now() / 1000) };
        await new Promise((resolve, reject) => {
            const transaction = db.transaction('projects', 'readwrite');
            let settled = false;
            let timer;
            const finish = error => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (error) reject(error);
                else resolve();
            };
            transaction.oncomplete = () => finish();
            transaction.onerror = transaction.onabort = () => finish(
                new Error(`Studio Render recovery checkpoint failed: ${transaction.error?.message || 'transaction aborted'}`)
            );
            timer = setTimeout(() => {
                finish(new Error('Studio Render recovery checkpoint timed out.'));
                try { transaction.abort(); } catch (error) {}
            }, 10000);
            try { transaction.objectStore('projects').put(record); }
            catch (error) {
                finish(error);
                try { transaction.abort(); } catch (abortError) {}
            }
        });
        if (clip) studioRecoveryCheckpointClips.set(clip, project);
        return { saved: true, date: record.date, characters: record.data.length,
            durationMs: Math.max(0, performance.now() - startedAt) };
    }

    function pauseStudioTextureAnimations() {
        const started = performance.now();
        studioTexturePauseTime = started;
        const animator = window.TextureAnimator;
        // Older hosts capture nextFrame in a running interval rather than
        // looking up the method when the tick fires.
        const legacyInterval = animator?.isPlaying && animator.interval;
        if (legacyInterval) clearInterval(legacyInterval);
        const guards = new Map();
        let paused = true;
        // The regular viewport clock and the animation timeline both call the
        // native animator. Leave its playing flag and displayed frame intact.
        for (const name of ['playAnimationFrame', 'nextFrame']) {
            const original = animator?.[name];
            if (typeof original !== 'function') continue;
            const guard = function (...args) {
                if (!paused) return original.apply(this, args);
            };
            animator[name] = guard;
            guards.set(name, {original, guard});
        }
        return () => {
            const now = performance.now();
            studioTexturePausedDuration += now - started;
            studioTexturePauseTime = null;
            paused = false;
            for (const [name, {original, guard}] of guards) {
                if (animator[name] === guard) animator[name] = original;
            }
            if (animator?.isPlaying && Number.isFinite(animator.start_timecode)) {
                animator.start_timecode += Math.max(0, now - Math.max(started, animator.start_timecode));
            }
            if (legacyInterval && animator.isPlaying && animator.interval === legacyInterval) {
                const frame = animator.frame_total;
                animator.start();
                animator.frame_total = frame;
            }
        };
    }

    async function renderWithSettings(inputSettings, options = {}) {
        const sourcePreview = getPreview();
        if (!sourcePreview) {
            Blockbench.showQuickMessage(translate('studio_render.message.no_preview'));
            return;
        }

        const normalized = normalizeFrameForm(inputSettings);
        if (options.save !== false) {
            saveSettings(normalized);
        } else if (options.preserveSettings !== true) {
            currentSettings = Object.assign({}, normalized);
        }
        const bloomSettings = resolveBloomSettings(normalized);
        const anglePreset = getAnglePreset(normalized.angle_preset);
        const frameRect = normalized.capture_area === 'frame' && !anglePreset
            ? getFrameRectForPreview(sourcePreview, normalized, options.frameState)
            : null;
        const outputSize = computeOutputSize(normalized, frameRect);

        if (!validateOutputSize(outputSize)) {
            Blockbench.showMessageBox({
                title: translate('studio_render.plugin.title'),
                message: translate('studio_render.message.too_large'),
                icon: 'broken_image'
            });
            return;
        }

        if (activeRenderSession || studioRecoveryPreflight || studioTexturePauseTime !== null || window.LightManagerStudioRenderSession) {
            Blockbench.showQuickMessage(translate('studio_render.message.render_in_progress'));
            return;
        }

        const resumeTextures = pauseStudioTextureAnimations();
        try {
            return await renderStudioFrame({sourcePreview, normalized, bloomSettings, anglePreset, frameRect, outputSize}, options);
        } finally {
            resumeTextures();
        }
    }

    async function renderStudioFrame({sourcePreview, normalized, bloomSettings, anglePreset, frameRect, outputSize}, options) {
        // Capture the same viewport state used to resolve the crop, before
        // checkpointing, global shading changes or user input between tiles.
        let cameraSourcePreview = anglePreset ? null : snapshotCameraSource(sourcePreview);
        const checkpointProject = getActiveProject();
        const preflight = { project: checkpointProject, cancelled: false };
        studioRecoveryPreflight = preflight;
        journalStudioRenderAttempt('checkpoint', { width: outputSize.width, height: outputSize.height,
            samples: normalized.samples });
        let recoveryCheckpoint;
        let textLayers;
        try {
            // The reservation above prevents NEW viewport jobs. Preempt a
            // cooperative job that was already compiling before this click.
            // Its task stays queued and resumes after Studio releases GPU
            // ownership, including when checkpointing fails or is cancelled.
            const warmupPause = await quiesceViewportWarmupForStudio(preflight);
            journalStudioRenderAttempt('checkpoint_ready', {
                viewportWarmupPreempted: warmupPause.preempted,
                viewportWarmupQuiesceMs: warmupPause.waitedMs,
                viewportWarmupQuiesceFrames: warmupPause.frames
            });
            if (preflight.cancelled || checkpointProject !== getActiveProject()) {
                journalStudioRenderAttempt('cancelled', {active: false});
                return { ok:false, cancelled:true, cancelReason: preflight.cancelReason || 'project_changed',
                    delivered:false, consumed:false };
            }
            recoveryCheckpoint = await checkpointStudioRenderProject(checkpointProject, options);
            textLayers = await sceneText.prepare(checkpointProject);
            if (preflight.cancelled || checkpointProject !== getActiveProject()) {
                journalStudioRenderAttempt('cancelled', { active: false });
                return { ok: false, cancelled: true, cancelReason: preflight.cancelReason || 'project_changed',
                    delivered: false, consumed: false };
            }
        } catch (error) {
            journalStudioRenderAttempt('checkpoint_failed', { active: false, error: error.message });
            console.error('[Studio Render] Recovery checkpoint failed; render was not submitted.', error);
            if (options.silent !== true) Blockbench.showMessageBox({
                title: translate('studio_render.plugin.title'), message: error.message, icon: 'error'
            });
            return { ok: false, delivered: false, consumed: false, error: error.message };
        } finally {
            if (studioRecoveryPreflight === preflight) {
                studioRecoveryPreflight = null;
                // A viewport callback may have deferred while recovery owned the
                // reservation. Resume on failure/cancel too; a successful render
                // claims its GPU session synchronously before that callback runs.
                window.ShaderEngine?.scheduleNextShaderWarmup?.();
            }
        }

        journalStudioRenderAttempt('renderer_acquire', { recoverySaved: recoveryCheckpoint?.saved === true });
        const renderFamilyKey = getStudioRendererFamilyKey();
        const renderPreview = acquireOwnedStudioRenderPreview(renderFamilyKey);
        if (!renderPreview) {
            journalStudioRenderAttempt('renderer_unavailable', { active: false });
            Blockbench.showQuickMessage(translate('studio_render.message.no_offscreen'));
            return;
        }

        const clipSession = cinematicRenderSessions.has(options.cinematicSession) ? options.cinematicSession : null;
        const clipOwnsPreview = clipSession?.bindPreview(renderPreview) === true;
        const temporalRequest = options.cinematicTemporal;
        const temporalSession = temporalRequest?.session;
        let temporalEnabled = false;
        let sampleCount = clamp(parseInt(normalized.samples, 10) || 1, 1, 8);
        const rasterScale = 1;
        Blockbench.setStatusBarText(translate('studio_render.status.preparing'));
        Blockbench.setProgress(0);
        const blockbenchShading = window.settings && window.settings.shading;
        const oldShading = blockbenchShading ? blockbenchShading.value : undefined;
        const previousState = capturePreviewState(renderPreview);
        const gpuProfile = getGpuProfile(renderPreview.renderer);
        const renderSession = {
            sourcePreview,
            startedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
            cinematicOffline: options.cinematicOffline === true,
            yieldForProgress: options.yieldForProgress,
            colorGradeSettings: options.cinematicOffline === true ? normalized : null,
            cancelled: false,
            lightManagerPrepared: false,
            lightingPrepared: false,
            shadowMapPrimed: false,
            shaderBakeVisible: false,
            preserveSurfaceDetail: false,
            studioContextLost: false,
            anyContextLost: false,
            contextLossCount: 0,
            contextRestoreCount: 0,
            contextStatusMessages: [],
            contextListeners: [],
            gpuFenceCount: 0,
            maxGpuFenceMs: 0,
            gpuFenceStages: {},
            tileTimings: [],
            sampleTimings: [],
            gpuPreparationPending: true,
            tileSize: 0,
            tileCount: 0,
            sampleCount,
            workloadClass: getStudioWorkloadClass(),
            heavyLightflowSession: false,
            renderPreview,
            renderRenderer: renderPreview.renderer,
            renderFamilyKey,
            renderPreviewGeneration: renderPreview.sa_studio_renderer_generation || 0,
            tileSafetyDowngraded: false
        };
        renderSession.billboardSnapshots = captureStudioRenderBillboards();
        renderSession.heavyLightflowSession = isStudioHeavyWorkloadClass(renderSession.workloadClass);
        // Reserve the session before the first await. Otherwise two invocations
        // in the same animation-frame gap can both pass the active-session guard.
        activeRenderSession = renderSession;
        StudioRenderFrame.updateToolbarState();
        Blockbench.dispatchEvent('studio_render_started', {source_preview: sourcePreview, settings: normalized});
        if (options.silent !== true && sourcePreview?.node) {
            const node = document.createElement('div');
            node.className = 'lightflow_render_progress';
            const label = document.createElement('span');
            label.setAttribute('role', 'status');
            label.setAttribute('aria-live', 'polite');
            label.textContent = translate('studio_render.status.preparing');
            const cancel = document.createElement('button');
            cancel.type = 'button';
            cancel.textContent = translate('studio_render.workflow.cancel');
            cancel.addEventListener('click', () => {
                renderSession.cancelled = true;
                renderSession.cancelReason = 'ui_cancel';
                cancel.disabled = true;
                label.textContent = translate('studio_render.workflow.cancelling');
            });
            const activity = window.LightManagerUI?.progress?.loadingIndicatorHTML?.();
            if (activity) node.insertAdjacentHTML('afterbegin', activity);
            node.append(label, cancel);
            sourcePreview.node.append(node);
            renderSession.progressUI = {node, label};
        }
        let renderResult = null;
        let frameConsumed = false;
        let frameConsumerStarted = false;
        const cancelledRenderResult = () => {
            // A cancelled compiler job can still be running in ANGLE. Never
            // put that context back into the warm renderer cache.
            quarantineStudioRenderSession(renderSession, 'render_cancelled');
            return (renderResult = {
            ok: false,
            cancelled: true,
            cancelReason: renderSession.cancelReason || 'cancelled',
            delivered: false,
            consumed: frameConsumed,
            width: outputSize.width,
            height: outputSize.height,
            samples: sampleCount,
            tileSize: renderSession.tileSize,
            tileCount: renderSession.tileCount,
            imageBytes: null
            });
        };
        let canvas = null;
        let ctx = null;
        let bloomMaskCanvas = null;
        let bloomMaskContext = null;
        let studioBloomPipeline = null;
        let studioBloomSession = null;
        let studioBloomGpuEnabled = false;
        const studioBloomProfile = getBloomVisualProfile(null, STUDIO_BLOOM_PROFILE, sourcePreview, frameRect);
        window.LightflowStudioRenderDiagnostics = {
            active: true,
            recoveryCheckpoint,
            postQualityContract: STUDIO_POST_QUALITY_CONTRACT.version,
            ambientOcclusion: null,
            aoQualityTarget: STUDIO_POST_QUALITY_CONTRACT.ambientOcclusion.quality,
            aoScaleTarget: STUDIO_POST_QUALITY_CONTRACT.ambientOcclusion.scale,
            aoEffectiveSPPTarget: STUDIO_POST_QUALITY_CONTRACT.ambientOcclusion.effectiveSPP,
            aoQualityForced: false,
            bloomPipeline: 'native-mip-progressive-v3',
            bloomRequestedQuality: String(normalized.viewport_bloom_quality || 'adaptive'),
            bloomRuntimeQuality: studioBloomProfile.quality,
            bloomQualityForced: true,
            bloomProfile: {
                scale: studioBloomProfile.scale,
                maxLevels: studioBloomProfile.maxLevels,
                minMipSize: studioBloomProfile.minMipSize,
                downsampleKernel: studioBloomProfile.downsampleKernel,
                upsampleKernel: studioBloomProfile.upsampleKernel,
                maxDimension: studioBloomProfile.maxDimension
            },
            bloomCpuFallbackProfile: {
                maxDimension: 4096,
                divisors: CPU_FALLBACK_BLOOM_DIVISORS.slice()
            },
            bloomSourceMode: 'disabled',
            bloomWorkingFormat: 'unallocated',
            bloomInitialScale: 0,
            bloomLevels: 0,
            bloomDownsampleKernel: 'none',
            bloomUpsampleKernel: 'none',
            bloomActiveTargets: 0,
            bloomEstimatedBytes: 0,
            bloomExtraGeometrySubmissions: 0,
            bloomDrawCalls: 0,
            bloomTargetSwitches: 0,
            studioBloomSourceResolution: [0, 0],
            outputWidth: outputSize.width,
            outputHeight: outputSize.height,
            samples: sampleCount,
            tileSize: 0,
            tileCount: 0,
            accumulationMode: '',
            contextLost: false,
            anyContextLost: false,
            contextLossCount: 0,
            contextRestoreCount: 0,
            contextStatusMessages: [],
            gpuFenceCount: 0,
            maxGpuFenceMs: 0,
            // Keep the same bounded collections as the live session. Timing
            // samples are appended during tile rendering; a detached or absent
            // diagnostic array would silently lose the per-sample evidence.
            gpuFenceStages: renderSession.gpuFenceStages,
            tileTimings: renderSession.tileTimings,
            sampleTimings: renderSession.sampleTimings,
            gpuAccumulatorEnabled: false,
            gpuFenceCadence: 0,
            shaderPrepareMs: 0,
            shaderPrepareProgramDelta: 0,
            shaderPrepareResult: null,
            tileRenderMs: 0,
            finalCompositeMs: 0,
            encodeMs: 0,
            totalMs: 0,
            workloadClass: renderSession.workloadClass,
            adaptiveTileTarget: renderSession.heavyLightflowSession
                ? getAdaptiveStudioHeavyTileTarget(renderPreview.renderer, sampleCount, renderSession.workloadClass)
                : null,
            renderPreviewOwned: true,
            renderPreviewFamily: renderFamilyKey,
            renderPreviewGeneration: renderSession.renderPreviewGeneration,
            tileSafetyOutcome: 'pending'
        };
        try {
            // Keep all post-reservation work inside the guarded lifetime. Even UI
            // guidance can throw through host/plugin integrations; the finally
            // below must always own cleanup once activeRenderSession is reserved.
            // Diagnostic/Test Lab renders are intentionally silent and must never
            // show a misleading "GPU unknown" modal after a poisoned context.
            if (options.silent !== true) showGpuGuidanceIfNeeded(gpuProfile);

            // Claim exclusive Studio ownership before preflight or shader
            // preparation. Those phases can await for many frames and must not
            // race the main preview warm-up/shadow pipeline.
            claimStudioRenderFlags(renderSession, renderPreview);
            attachStudioContextMonitor(renderSession);

            // Let the click/progress feedback paint only after the session has
            // been reserved. Canvas allocation can be large and must not reopen
            // the double-start race while yielding to requestAnimationFrame.
            if (options.cinematicOffline === true && typeof options.yieldForProgress === 'function') {
                await options.yieldForProgress();
            } else await waitForFrame();
            if (renderSession.cancelled) return cancelledRenderResult();
            ({ canvas, ctx } = prepareFinalCanvas(outputSize, normalized));

            const studioGl = getRendererContext(renderPreview.renderer);
            if (!studioGl) {
                throw new Error('Studio Render preflight failed: WebGL context unavailable.');
            }
            if (studioGl.isContextLost?.()) {
                throw new Error('Studio Render preflight failed: offscreen WebGL context is already lost.');
            }
            beginStudioWebGLErrorScope(renderPreview.renderer);
            assertStudioWebGLHealthy(renderPreview.renderer, 'preflight', renderSession);

            if (blockbenchShading && blockbenchShading.value !== normalized.shading) {
                blockbenchShading.set(normalized.shading);
            }
            // Native Textured/shading changes can replace the live face
            // materials. Bind Classic overrides before compiling/capturing the
            // offscreen scene, so their unlit and alpha settings survive.
            const materialEngine = window.ShaderEngine;
            if (materialEngine?.getViewModeMaterialPolicy?.() === 'classic' &&
                materialEngine.projectHasMaterialOverrides?.()) {
                materialEngine.updateAllCubes('studio_render_classic_overrides', { scheduleWarmup: false });
            }

            if (anglePreset) {
                renderPreview.loadAnglePreset(anglePreset);
                cameraSourcePreview = snapshotCameraSource(renderPreview, outputSize.width, outputSize.height);
            }

            const tileSize = resolveTileSize(normalized, renderPreview.renderer, rasterScale, temporalSession ? 8 : sampleCount);
            const tiles = buildTileList(outputSize, rasterScale, tileSize, cameraSourcePreview, normalized, frameRect);
            if (temporalSession) {
                const temporalPrepareStarted = performance.now();
                temporalEnabled = await withoutStudioRenderArtKeyMarkers(() => withoutStudioRenderGizmos(async () => temporalSession.prepare({
                    ...temporalRequest.frame,
                    project: getActiveProject(), renderer: renderPreview.renderer,
                    mode: sampleCount,
                    projection: cameraSourcePreview.camera?.type,
                    pose: { quaternion: cameraSourcePreview.camera.quaternion.toArray(), fov: cameraSourcePreview.camera.fov || 1 },
                    layout: JSON.stringify(tiles), configuration: JSON.stringify({ studio: normalized,
                        mode: window.ShaderEngine?.globalRenderMode,
                        ao: window.LightflowAmbientOcclusion?.settings,
                        ssr: window.ScreenSpaceReflectionManager?.settings,
                        environment: window.LightflowEnvironment?.settings,
                        atmosphere: window.LightflowAtmosphere?.settings,
                        toneMapping: renderPreview.renderer.toneMapping,
                        exposure: renderPreview.renderer.toneMappingExposure,
                        encoding: renderPreview.renderer.outputEncoding }),
                    bytes: tiles.reduce((sum, tile) => sum + (tile.renderWidth || tile.sampleWidth) *
                        (tile.renderHeight || tile.sampleHeight) * 36, 0)
                }, Canvas.scene)));
                // Unsupported history uses the chosen spatial budget; it must
                // never silently turn Adaptive 2/4 into eight scene renders.
                renderSession.sampleCount = sampleCount;
                window.LightflowStudioRenderDiagnostics.samples = sampleCount;
                window.LightflowStudioRenderDiagnostics.temporal = temporalSession.diagnostics;
                window.LightflowStudioRenderDiagnostics.temporalPrepareMs = performance.now() - temporalPrepareStarted;
            }
            renderSession.tileSize = tileSize;
            renderSession.tileCount = tiles.length;
            if (window.LightflowStudioRenderDiagnostics) {
                window.LightflowStudioRenderDiagnostics.tileSize = tileSize;
                window.LightflowStudioRenderDiagnostics.tileCount = tiles.length;
            }
            if (studioBloomHasVisibleContribution(bloomSettings)) {
                const rendererCapabilities = window.LightflowRenderer?.getCapabilities?.(
                    renderPreview.renderer,
                    { probeHalfFloat: true }
                ) || null;
                const mrtAvailable = !!(
                    renderPreview.renderer?.capabilities?.isWebGL2 &&
                    Number(rendererCapabilities?.maxDrawBuffers) >= 3 &&
                    Number(rendererCapabilities?.maxColorAttachments) >= 3 &&
                    typeof window.LightflowRenderer?.renderExternal === 'function'
                );
                if (mrtAvailable) {
                    studioBloomPipeline = getLightflowBloomPipeline(renderPreview);
                    studioBloomSession = studioBloomPipeline?.beginStudio(
                        renderPreview,
                        outputSize,
                        bloomSettings,
                        studioBloomProfile,
                        clipOwnsPreview ? clipSession : null
                    ) || null;
                    studioBloomGpuEnabled = !!studioBloomSession;
                }
                if (!studioBloomGpuEnabled) {
                    bloomMaskCanvas = createCanvas(outputSize.width, outputSize.height);
                    bloomMaskContext = bloomMaskCanvas.getContext('2d', { alpha: true });
                }
                if (window.LightflowStudioRenderDiagnostics) {
                    window.LightflowStudioRenderDiagnostics.bloomSourceMode = studioBloomGpuEnabled
                        ? 'mrt'
                        : 'cpu_fallback';
                    window.LightflowStudioRenderDiagnostics.bloomWorkingFormat = studioBloomPipeline?.useHalfFloat
                        ? 'rgba16f_linear'
                        : (studioBloomGpuEnabled ? 'rgba8_linear_clamped' : 'canvas2d_encoded');
                    window.LightflowStudioRenderDiagnostics.bloomInitialScale = studioBloomSession?.scale || 0;
                    window.LightflowStudioRenderDiagnostics.studioBloomSourceResolution = studioBloomSession
                        ? [studioBloomSession.width, studioBloomSession.height]
                        : [outputSize.width, outputSize.height];
                }
            }
            const sampleJitters = temporalEnabled
                ? getCinematicSampleJitters(temporalRequest.frame.frame, sampleCount)
                : getStudioSampleJitters(sampleCount);
            // Compile against Studio's real camera/light/shadow state. The old
            // order prepared viewport topology and changed it on the first draw.
            if (tiles[0]) {
                prepareRendererForTile(renderPreview, cameraSourcePreview, normalized,
                    tiles[0], renderSession, sampleJitters[0], 0);
                synchronizeStudioRenderLighting(renderPreview, renderSession);
            }
            StudioRenderFrame.prepareTileProgress(tiles, outputSize, normalized);

            Blockbench.setStatusBarText(
                translate('studio_render.status.preparing') +
                ' - ' +
                getGpuClassLabel(gpuProfile)
            );
            Blockbench.setProgress(0);

            if (typeof window.ShaderArchitectBeginStudioRenderBake === 'function') {
                renderSession.shaderBakeVisible =
                    window.ShaderArchitectBeginStudioRenderBake(renderPreview) === true;
                if (renderSession.shaderBakeVisible) {
                    // Paint the panel before the exact offscreen renderer links.
                    await waitForFrame();
                    await waitForFrame();
                    if (renderSession.cancelled) return cancelledRenderResult();
                }
            }

            // Studio owns a different WebGLRenderer/context, so viewport programs are
            // not reusable here. Compile that context explicitly before tile timing;
            // otherwise the first tile/fence misleadingly absorbs 20-60 seconds of
            // cold shader linking and a compile failure is discovered halfway through
            // an image instead of during preparation.
            if (typeof window.ShaderArchitectPrepareStudioRenderer === 'function') {
                journalStudioRenderAttempt('shader_prepare');
                const shaderPrepareStartedAt = typeof performance !== 'undefined'
                    ? performance.now()
                    : Date.now();
                const firstTile = tiles[0] || null;
                const resourceWidth = Math.max(
                    1,
                    Number(firstTile?.renderWidth || firstTile?.sampleWidth) || renderPreview.width || 1
                );
                const resourceHeight = Math.max(
                    1,
                    Number(firstTile?.renderHeight || firstTile?.sampleHeight) || renderPreview.height || 1
                );
                const previousStudioActive = renderPreview.sa_studio_render_active;
                renderPreview.sa_studio_render_active = true;
                let prepareResult = null;
                try {
                    if (renderPreview.renderer?.getPixelRatio?.() !== 1) {
                        renderPreview.renderer?.setPixelRatio?.(1);
                    }
                    if (
                        renderPreview.width !== resourceWidth || renderPreview.height !== resourceHeight ||
                        renderPreview.canvas?.width !== resourceWidth || renderPreview.canvas?.height !== resourceHeight
                    ) {
                        renderPreview.resize(resourceWidth, resourceHeight);
                    }
                    renderPreview.renderer?.setViewport?.(0, 0, resourceWidth, resourceHeight);
                    renderPreview.renderer?.setScissorTest?.(false);
                    prepareResult = await window.ShaderArchitectPrepareStudioRenderer(
                        renderPreview,
                        {
                            targetRenderMode: window.ShaderEngine?.globalRenderMode || '',
                            isTaskValid: () => !renderSession.cancelled && !renderSession.studioContextLost,
                            afterProgramStage: () => requireStudioGpuFence(renderPreview.renderer, renderSession),
                            afterResourceStage: () => requireStudioGpuFence(renderPreview.renderer, renderSession)
                        }
                    );
                    if (renderSession.cancelled) return cancelledRenderResult();
                    if (prepareResult?.success === false) {
                        throw new Error(`Studio shader preparation failed: ${prepareResult.reason || 'unknown warm-up failure'}`);
                    }
                    journalStudioRenderAttempt('bloom_prepare');
                    const bloomPrime = await studioBloomSession?.primeResources?.(firstTile, renderSession) || null;
                    if (bloomPrime?.success === false) {
                        throw new Error('Studio Bloom resource preparation failed.');
                    }
                } finally {
                    if (previousStudioActive === undefined) delete renderPreview.sa_studio_render_active;
                    else renderPreview.sa_studio_render_active = previousStudioActive;
                }
                const shaderPrepareFinishedAt = typeof performance !== 'undefined'
                    ? performance.now()
                    : Date.now();
                if (renderSession.cancelled) return cancelledRenderResult();
                if (window.LightflowStudioRenderDiagnostics) {
                    window.LightflowStudioRenderDiagnostics.shaderPrepareMs = Math.max(
                        0,
                        shaderPrepareFinishedAt - shaderPrepareStartedAt
                    );
                    window.LightflowStudioRenderDiagnostics.shaderPrepareProgramDelta =
                        Number(prepareResult?.programDelta) || 0;
                    window.LightflowStudioRenderDiagnostics.shaderPrepareResult = prepareResult || null;
                }
                if (prepareResult && prepareResult.success === false) {
                    throw new Error(
                        `Studio shader preparation failed: ${prepareResult.reason || 'unknown warm-up failure'}`
                    );
                }
            }

            /*
             * Shader Architect may rebuild or pool materials during the bake.
             * Synchronize the newly active materials even when the global scale
             * already equals the physical raster scale, then inspect the
             * post-bake scene. Samples are camera jitters, not a linear
             * framebuffer multiplier.
             */
            window.ShaderArchitectSetStudioRenderSampleScale?.(
                rasterScale,
                Math.max(1.0, Number(tiles[0]?.promotionalRimFrameScale) || 1.0),
                0
            );
            // Warm-up can replace the active material set. Refresh its light
            // packets too, even though the physical lights were prepared earlier.
            renderSession.lightingPrepared = false;
            synchronizeStudioRenderLighting(renderPreview, renderSession);
            renderSession.preserveSurfaceDetail = sceneUsesStudioSurfaceDetail();
            renderSession.restoreNativeParticles = freezeStudioNativeParticles();

            const renderTiles = async () => {
                for (let index = 0; index < tiles.length; index++) {
                    if (renderSession.cancelled) return;
                    const tileStartedAt = performance.now();
                    const tile = tiles[index];
                    StudioRenderFrame.setTileProgress(index, 'rendering');
                    Blockbench.setStatusBarText(
                        translate('studio_render.status.tile') + ' ' + (index + 1) + ' / ' + tiles.length
                    );
                    renderPreview.sa_studio_render_manual_silhouette = true;
                    renderPreview.sa_studio_render_active = true;
                    if (index === 0) {
                        journalStudioRenderAttempt('shadow_prepare');
                        await prepareStudioShadowMapsCooperatively(renderPreview, renderSession);
                        if (renderSession.cancelled) return;
                        journalStudioRenderAttempt('tiles');
                    }
                    const accumulationWidth = Math.max(
                        1,
                        Number(tile.renderWidth || tile.sampleWidth) || 1
                    );
                    const accumulationHeight = Math.max(
                        1,
                        Number(tile.renderHeight || tile.sampleHeight) || 1
                    );
                    // Phase 1.6: the Phase 1.5 CPU Float32 accumulator proved
                    // stable, but a 4K x8 render spent enormous time doing
                    // getImageData + per-pixel JS conversion for every sample.
                    // Dedicated WebGL2 GPUs now use a single-target additive
                    // RGBA16F accumulator (sample / N), under exclusive Studio
                    // ownership and explicit GPU backpressure.
                    // Integrated/software paths retain the conservative CPU fallback.
                    const temporalTile = temporalEnabled ? temporalSession.tile(index, accumulationWidth, accumulationHeight, sampleCount) : null;
                    const useGpuAccumulator = !temporalTile && shouldUseStudioGpuAccumulator(
                        renderPreview.renderer,
                        sampleCount
                    );
                    const makeAccumulator = () => {
                        const accumulator = createStudioGpuAccumulator(renderPreview.renderer,
                            accumulationWidth, accumulationHeight, false, sampleCount, true);
                        if (!accumulator) return null;
                        let texture = null;
                        try {
                            accumulator.primePrograms?.();
                            texture = new THREE.CanvasTexture(renderPreview.canvas);
                            texture.generateMipmaps = false;
                            texture.minFilter = texture.magFilter = THREE.LinearFilter;
                            return { accumulator, texture,
                                abandon() { accumulator.abandon(); },
                                dispose() { try { texture.dispose(); } finally { accumulator.dispose(); } } };
                        } catch (error) { texture?.dispose(); accumulator.dispose(); throw error; }
                    };
                    const retainedAccumulator = useGpuAccumulator && clipOwnsPreview
                        ? clipSession.acquireAccumulator(index, accumulationWidth, accumulationHeight, sampleCount, makeAccumulator) : null;
                    const sampleResources = retainedAccumulator || (useGpuAccumulator ? makeAccumulator() : null);
                    const gpuAccumulator = sampleResources?.accumulator || null;
                    const gpuSampleTexture = sampleResources?.texture || null;
                    const linearAccumulator = sampleCount > 1 && !gpuAccumulator && !temporalTile
                        ? createStudioCpuLinearAccumulator(
                            accumulationWidth,
                            accumulationHeight
                        )
                        : null;
                    const accumulationCanvas = gpuAccumulator || linearAccumulator || temporalTile
                        ? null
                        : createCanvas(accumulationWidth, accumulationHeight);
                    const accumulationContext = accumulationCanvas?.getContext('2d', {
                        alpha: true
                    }) || null;
                    accumulationContext?.clearRect(
                        0,
                        0,
                        accumulationWidth,
                        accumulationHeight
                    );
                    if (!gpuAccumulator && !linearAccumulator) {
                        lastStudioAccumulationMode = 'direct_single_sample';
                    }
                    if (window.LightflowStudioRenderDiagnostics) {
                        window.LightflowStudioRenderDiagnostics.accumulationMode = lastStudioAccumulationMode;
                        window.LightflowStudioRenderDiagnostics.gpuAccumulatorEnabled = !!gpuAccumulator;
                        window.LightflowStudioRenderDiagnostics.gpuFenceCadence = gpuAccumulator ? 1 : 0;
                    }
                    try {
                        for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
                            if (renderSession.cancelled) return;
                            const sampleStartedAt = performance.now();
                            renderSession.gpuFenceTile = index + 1;
                            renderSession.gpuFenceSample = sampleIndex + 1;
                            renderSession.gpuFenceStage = 'beauty';
                            if (index !== 0 || sampleIndex !== 0) prepareRendererForTile(
                                renderPreview,
                                cameraSourcePreview,
                                normalized,
                                tile,
                                renderSession,
                                sampleJitters[sampleIndex],
                                sampleIndex
                            );
                            synchronizeStudioRenderLighting(renderPreview, renderSession);
                            if (index === 0 && sampleIndex === 0 && !renderSession.preserveSurfaceDetail) {
                                renderSession.preserveSurfaceDetail = sceneUsesStudioSurfaceDetail();
                            }

                            beginStudioWebGLErrorScope(renderPreview.renderer);
                            withStudioShadowSample(tile, sampleIndex, () => renderPreviewWithExactCameraPose(renderPreview, studioBloomGpuEnabled || temporalTile ? {
                                requiredResources: studioBloomGpuEnabled ? ['sceneColor', 'sceneDepth', 'sceneEmission'] : ['sceneColor', 'sceneDepth'],
                                onFrameResources: resources => {
                                    if (sampleIndex === 0 && temporalTile) temporalTile.captureDepth(resources.depthTexture, sampleJitters[0]);
                                    if (studioBloomGpuEnabled) studioBloomSession.captureSample(
                                        resources,
                                        tile,
                                        sampleIndex,
                                        sampleCount
                                    );
                                }
                            } : {}));
                            const beautySubmittedAt = performance.now();
                            freezeStudioShadowMapAfterFirstTile(renderPreview, renderSession);
                            if (index === 0 && sampleIndex === 0) {
                                // The first beauty submission also fills native
                                // shadow atlases. Drain it before post-effects can
                                // trigger synchronous driver program introspection.
                                await requireStudioGpuFence(renderPreview.renderer, renderSession);
                                if (renderSession.cancelled) return;
                            }
                            renderSession.gpuFenceStage = 'sample_post_effects';
                            compositeStudioRenderPostEffects(
                                renderPreview,
                                normalized,
                                tile,
                                null
                            );
                            if (temporalTile) {
                                temporalTile.accumulate(sampleIndex);
                            } else if (gpuAccumulator && gpuSampleTexture) {
                                // GPU command ordering guarantees that the canvas
                                // sample precedes this upload/accumulation pass. Keep
                                // the running average in RGBA16F and quantize only once
                                // when the tile resolves.
                                gpuSampleTexture.needsUpdate = true;
                                gpuAccumulator.accumulate(sampleIndex, gpuSampleTexture);
                            } else {
                                // CPU readback must wait for the beauty pass to finish;
                                // this remains the conservative fallback for iGPUs and
                                // contexts without a proven half-float framebuffer.
                                await requireStudioGpuFence(renderPreview.renderer, renderSession);
                                if (renderSession.cancelled) return;
                                if (linearAccumulator) {
                                    await linearAccumulator.accumulate(sampleIndex, renderPreview.canvas);
                                    if (renderSession.cancelled) return;
                                } else if (accumulationContext) {
                                    accumulationContext.save();
                                    accumulationContext.globalCompositeOperation = 'copy';
                                    accumulationContext.globalAlpha = 1;
                                    accumulationContext.drawImage(renderPreview.canvas, 0, 0);
                                    accumulationContext.restore();
                                }
                            }

                            if (bloomMaskContext) {
                                bloomMaskContext.save();
                                bloomMaskContext.globalCompositeOperation = 'lighter';
                                bloomMaskContext.globalAlpha = 1 / sampleCount;
                                withStudioShadowSample(tile, sampleIndex, () => renderBloomMaskTileFallback(
                                    renderPreview,
                                    bloomMaskContext,
                                    tile,
                                    rasterScale,
                                    renderSession
                                ));
                                bloomMaskContext.restore();
                            }

                            // One fence for the complete GPU sample is enough.
                            // Phase 1.5 fenced beauty and bloom separately (576 fences
                            // in the user's 4K x8 run). A dedicated 2048px 4K render
                            // needs only 4*8 = 32 sample fences (+ one resolve fence
                            // per tile) while still bounding queue depth to one sample.
                            if (gpuAccumulator || temporalTile) {
                                await requireStudioGpuFence(renderPreview.renderer, renderSession);
                            } else if (bloomMaskContext) {
                                await requireStudioGpuFence(renderPreview.renderer, renderSession);
                            }
                            if (renderSession.cancelled) return;

                            // getError synchronizes pending driver work on some
                            // GPUs. Inspect errors after the existing asynchronous
                            // sample fence, including accumulation and bloom.
                            assertStudioWebGLHealthy(
                                renderPreview.renderer,
                                `tile ${index + 1}/${tiles.length} sample ${sampleIndex + 1}/${sampleCount}`,
                                renderSession
                            );
                            const sampleCompletedAt = performance.now();
                            const sampleTimings = window.LightflowStudioRenderDiagnostics?.sampleTimings;
                            if (Array.isArray(sampleTimings) && sampleTimings.length < 512) {
                                sampleTimings.push({
                                    tile: index + 1, sample: sampleIndex + 1,
                                    beautySubmitMs: Math.max(0, beautySubmittedAt - sampleStartedAt),
                                    postAndDrainMs: Math.max(0, sampleCompletedAt - beautySubmittedAt),
                                    totalMs: Math.max(0, sampleCompletedAt - sampleStartedAt)
                                });
                            }
                            if (index === 0 && sampleIndex === 0) renderSession.gpuPreparationPending = false;
                            if (index === 0 && sampleIndex === 0 && renderSession.shaderBakeVisible) {
                                window.ShaderArchitectFinishStudioRenderBake?.(true);
                                renderSession.shaderBakeVisible = false;
                            }

                            const completedSamples = index * sampleCount + sampleIndex + 1;
                            const totalSamples = Math.max(1, tiles.length * sampleCount);
                            Blockbench.setProgress(completedSamples / totalSamples);
                            if (renderSession.progressUI && !renderSession.cancelled) renderSession.progressUI.label.textContent = `${Math.round(completedSamples / totalSamples * 100)}% · ${outputSize.width} × ${outputSize.height} px`;
                        }
                        let resolvedTileCanvas = accumulationCanvas || renderPreview.canvas;
                        renderSession.gpuFenceStage = 'tile_resolve';
                        if (temporalTile) {
                            configureTileCamera(renderPreview, cameraSourcePreview, normalized, tile, null);
                            renderPreview.camera.updateMatrixWorld(true);
                            const temporalResult = temporalTile.resolve(renderPreview.camera);
                            window.LightflowStudioRenderDiagnostics.temporal.lastTile = temporalResult;
                            await requireStudioGpuFence(renderPreview.renderer, renderSession);
                            if (renderSession.cancelled) return;
                            resolvedTileCanvas = renderPreview.canvas;
                        } else if (gpuAccumulator) {
                            gpuAccumulator.resolveToCanvas(index * 131 + sampleCount * 17);
                            await requireStudioGpuFence(renderPreview.renderer, renderSession);
                            if (renderSession.cancelled) return;
                            resolvedTileCanvas = renderPreview.canvas;
                        } else if (linearAccumulator) {
                            resolvedTileCanvas = linearAccumulator.resolveToCanvas(
                                index * 131 + sampleCount * 17
                            );
                        }
                        drawTile(
                            ctx,
                            renderPreview,
                            tile,
                            rasterScale,
                            false,
                            resolvedTileCanvas
                        );
                    } finally {
                        // A lost context has already invalidated every GPU object.
                        // Calling Three .dispose() after ANGLE restored a replacement
                        // context emits "object does not belong to this context" and
                        // can contaminate the next diagnostic render. Abandon those
                        // handles; the lost context owns their destruction.
                        if (!retainedAccumulator) {
                            if (renderSession.studioContextLost) sampleResources?.abandon();
                            else sampleResources?.dispose();
                        }
                        linearAccumulator?.dispose?.();
                        delete renderPreview.sa_studio_render_manual_silhouette;
                        delete renderPreview.sa_studio_render_active;
                    }
                    StudioRenderFrame.setTileProgress(index, 'done');
                    const tileTimings = window.LightflowStudioRenderDiagnostics?.tileTimings;
                    if (Array.isArray(tileTimings) && tileTimings.length < 512) {
                        tileTimings.push({tile: index + 1, totalMs: Math.max(0, performance.now() - tileStartedAt)});
                    }
                    if (index % 3 === 0) {
                        if (options.cinematicOffline === true && typeof options.yieldForProgress === 'function') {
                            await options.yieldForProgress();
                        } else await waitForFrame();
                        if (renderSession.cancelled) return;
                    }
                }
            };

            const tileRenderStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            await withoutStudioRenderArtKeyMarkers(() => withoutStudioRenderHighlights(async () => {
                if (normalized.show_gizmos) {
                    await renderTiles();
                } else {
                    await withoutStudioRenderGizmos(renderTiles);
                }
            }));
            const tileRenderFinishedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (window.LightflowStudioRenderDiagnostics) {
                window.LightflowStudioRenderDiagnostics.tileRenderMs =
                    Math.max(0, tileRenderFinishedAt - tileRenderStartedAt);
                const ambientOcclusion = window.LightflowAmbientOcclusion?.getDiagnostics?.(
                    renderPreview
                ) || null;
                window.LightflowStudioRenderDiagnostics.ambientOcclusion = ambientOcclusion;
                window.LightflowStudioRenderDiagnostics.aoQualityForced = !!(
                    ambientOcclusion &&
                    ambientOcclusion.quality === STUDIO_POST_QUALITY_CONTRACT.ambientOcclusion.quality &&
                    Math.abs(
                        Number(ambientOcclusion.scale) -
                        STUDIO_POST_QUALITY_CONTRACT.ambientOcclusion.scale
                    ) < 0.0001 &&
                    Number(ambientOcclusion.effectiveSPP) ===
                        STUDIO_POST_QUALITY_CONTRACT.ambientOcclusion.effectiveSPP &&
                    Number(ambientOcclusion.hierarchyLevels) ===
                        STUDIO_POST_QUALITY_CONTRACT.ambientOcclusion.hierarchyLevels
                );
            }

            if (renderSession.cancelled) return cancelledRenderResult();

            recordStudioTileSafetySuccess(renderPreview.renderer, renderSession);
            if (window.LightflowStudioRenderDiagnostics) {
                const safetyState = getStudioTileSafetyState(renderPreview.renderer, renderSession.workloadClass);
                window.LightflowStudioRenderDiagnostics.tileSafetyOutcome = safetyState.lastOutcome;
                window.LightflowStudioRenderDiagnostics.nextAdaptiveTileTarget = safetyState.target;
            }

            journalStudioRenderAttempt('composite');
            const compositeStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            Blockbench.setStatusBarText(translate('studio_render.status.downsample'));
            if (studioBloomGpuEnabled && studioBloomSession) {
                const bloomResult = studioBloomSession.finish();
                await studioBloomSession.compositeCanvas(canvas, tiles, renderPreview, renderSession);
                if (renderSession.cancelled) return cancelledRenderResult();
                if (window.LightflowStudioRenderDiagnostics && bloomResult) {
                    window.LightflowStudioRenderDiagnostics.bloomSourceMode = bloomResult.sourceMode;
                    window.LightflowStudioRenderDiagnostics.bloomWorkingFormat = bloomResult.workingFormat;
                    window.LightflowStudioRenderDiagnostics.bloomLevels = bloomResult.plan?.length || 0;
                    window.LightflowStudioRenderDiagnostics.bloomDownsampleKernel = bloomResult.downsampleKernel;
                    window.LightflowStudioRenderDiagnostics.bloomUpsampleKernel = bloomResult.upsampleKernel;
                    window.LightflowStudioRenderDiagnostics.bloomActiveTargets =
                        bloomResult.activeTargets || studioBloomPipeline?.getActiveTargets?.().length || 0;
                    window.LightflowStudioRenderDiagnostics.bloomEstimatedBytes = bloomResult.estimatedBytes || 0;
                    window.LightflowStudioRenderDiagnostics.bloomExtraGeometrySubmissions =
                        bloomResult.extraGeometrySubmissions || 0;
                    window.LightflowStudioRenderDiagnostics.bloomDrawCalls = bloomResult.drawCalls || 0;
                    window.LightflowStudioRenderDiagnostics.bloomTargetSwitches = bloomResult.targetSwitches || 0;
                    window.LightflowStudioRenderDiagnostics.studioBloomSourceResolution =
                        bloomResult.studioSourceResolution || [studioBloomSession.width, studioBloomSession.height];
                }
            } else {
                const canvasGpuBloom = await applyFinalBloomGPUCanvas(canvas, bloomMaskCanvas, renderPreview, bloomSettings, studioBloomProfile, tiles, renderSession);
                if (renderSession.cancelled) return cancelledRenderResult();
                if (!canvasGpuBloom) {
                applyFinalBloomCPUFallback(canvas, bloomSettings, bloomMaskCanvas, {
                    maxDimension: Math.min(4096, studioBloomProfile.maxDimension),
                    visualReferenceHeight: studioBloomProfile.visualReferenceHeight
                });
                }
            }
            if (!renderSession.colorGradeApplied) await applyFinalColorGradeCooperatively(canvas, normalized, renderSession);
            window.LightflowStudioRenderDiagnostics.colorGradeMode = renderSession.colorGradeApplied ? 'gpu_fused' : 'cpu';
            if (renderSession.cancelled) return cancelledRenderResult();
            sceneText.composite(canvas, textLayers);
            const compositeFinishedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (window.LightflowStudioRenderDiagnostics) {
                window.LightflowStudioRenderDiagnostics.finalCompositeMs =
                    Math.max(0, compositeFinishedAt - compositeStartedAt);
            }
            if (typeof options.consumeFrame === 'function') {
                Blockbench.setStatusBarText(translate('studio_render.status.handoff'));
                if (options.cinematicOffline === true && typeof options.yieldForProgress === 'function') {
                    await options.yieldForProgress();
                } else await waitForFrame();
                if (renderSession.cancelled) return cancelledRenderResult();
                frameConsumerStarted = true;
                await options.consumeFrame({
                    canvas,
                    width: outputSize.width,
                    height: outputSize.height,
                    settings: Object.assign({}, normalized, {
                        resolution: normalized.resolution.slice()
                    }),
                    samples: sampleCount,
                    tileSize: renderSession.tileSize,
                    tileCount: renderSession.tileCount
                });
                frameConsumed = true;
                if (renderSession.cancelled) return cancelledRenderResult();
                renderResult = {
                    ok: true,
                    delivered: false,
                    consumed: true,
                    width: outputSize.width,
                    height: outputSize.height,
                    samples: sampleCount,
                    tileSize: renderSession.tileSize,
                    tileCount: renderSession.tileCount,
                    imageBytes: null
                };
            } else {
                Blockbench.setStatusBarText(translate('studio_render.status.encoding'));
                await waitForFrame();
                if (renderSession.cancelled) return cancelledRenderResult();
                journalStudioRenderAttempt('encode');
                const encodeStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
                const imageBlob = await canvasToPngBlob(canvas);
                if (renderSession.cancelled) return cancelledRenderResult();
                if (options.deliver !== false) {
                    journalStudioRenderAttempt('deliver');
                    await deliverRender(imageBlob, outputSize, normalized);
                    if (renderSession.cancelled) return cancelledRenderResult();
                }
                const encodeFinishedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
                if (window.LightflowStudioRenderDiagnostics) {
                    window.LightflowStudioRenderDiagnostics.encodeMs =
                        Math.max(0, encodeFinishedAt - encodeStartedAt);
                }
                renderResult = {
                    ok: true,
                    delivered: options.deliver !== false,
                    consumed: false,
                    width: outputSize.width,
                    height: outputSize.height,
                    samples: sampleCount,
                    tileSize: renderSession.tileSize,
                    tileCount: renderSession.tileCount,
                    imageBytes: imageBlob?.size ?? null
                };
            }
        } catch (error) {
            quarantineStudioRenderSession(renderSession, renderSession.cancelled ? 'render_cancelled' : 'render_failed');
            if (renderSession.cancelled) return cancelledRenderResult();
            const gl = getRendererContext(renderPreview?.renderer);
            renderSession.studioContextLost = !!(renderSession.studioContextLost || gl?.isContextLost?.());
            if (window.LightflowStudioRenderDiagnostics) {
                window.LightflowStudioRenderDiagnostics.contextLost = renderSession.studioContextLost;
                window.LightflowStudioRenderDiagnostics.error = error?.message || String(error);
            }
            renderResult = {
                ok: false,
                delivered: false,
                consumed: frameConsumerStarted,
                error: error?.message || String(error),
                contextLost: !!renderSession.studioContextLost
            };
            console.error('[Studio Render] Render failed.', error);
            if (options.silent !== true) Blockbench.showMessageBox({
                title: translate('studio_render.plugin.title'),
                message: error && error.message ? error.message : String(error),
                icon: 'error'
            });
        } finally {
            journalStudioRenderAttempt('cleanup');
            const cleanupStage = (name, callback) => {
                try { callback(); }
                catch (error) { console.warn(`[Studio Render] Failed to clean up ${name}.`, error); }
            };
            try {
                cleanupStage('output canvases', () => {
                    if (canvas) canvas.width = canvas.height = 1;
                    if (bloomMaskCanvas) bloomMaskCanvas.width = bloomMaskCanvas.height = 1;
                    ctx = null;
                    bloomMaskContext = null;
                });
                cleanupStage('native particles', () => renderSession.restoreNativeParticles?.());
                if (temporalSession && (!renderResult?.ok || renderSession.cancelled || renderSession.studioContextLost)) {
                    cleanupStage('temporal session', () => temporalSession.reset());
                }
                // Keep Studio ownership until every shared renderer/camera/shadow
                // restore is complete. Releasing the flags earlier lets a queued
                // main-preview repaint observe Studio state for one frame.
                if (renderSession.anyContextLost || renderSession.studioContextLost) {
                    try {
                        const restored = await waitForAllStudioContextRestores(10000);
                        if (window.LightflowStudioRenderDiagnostics) {
                            window.LightflowStudioRenderDiagnostics.contextRestoredBeforeRelease = restored;
                        }
                    } catch (error) {}
                }
                if (renderSession.shaderBakeVisible) {
                    cleanupStage('shader bake', () => window.ShaderArchitectFinishStudioRenderBake?.(false));
                    renderSession.shaderBakeVisible = false;
                }
                delete renderPreview.sa_studio_render_reuse_shadows;
                delete renderPreview.sa_studio_render_active;
                delete renderPreview.sa_studio_render_manual_silhouette;
                delete renderPreview.lightflow_shadow_full_projection;
                cleanupStage('billboards', () => restoreStudioRenderBillboards(renderSession.billboardSnapshots));
                cleanupStage('shader sample scale', () => window.ShaderArchitectSetStudioRenderSampleScale?.(1, 1, 0));
                cleanupStage('surface resolve', () => releaseStudioSurfaceDetailResolveScratch());
                cleanupStage('tile progress', () => StudioRenderFrame.clearTileProgress());
                cleanupStage('bloom session', () => studioBloomSession?.dispose?.({
                    contextLost: !!renderSession.studioContextLost,
                    failed: !renderResult?.ok
                }));
                studioBloomSession = null;

                try {
                    if (blockbenchShading && typeof oldShading === 'boolean' && blockbenchShading.value !== oldShading) {
                        blockbenchShading.set(oldShading);
                    }
                } catch (error) {
                    console.warn('[Studio Render] Failed to restore Blockbench shading state.', error);
                }
                try {
                    restorePreviewState(renderPreview, previousState);
                    clearCameraViewOffset(renderPreview.camera);
                } catch (error) {
                    console.warn('[Studio Render] Failed to restore offscreen preview camera state.', error);
                }
                try {
                    const externalRelease = clipOwnsPreview && renderResult?.ok && !renderSession.cancelled && !renderSession.studioContextLost
                        ? { retainedForClip: true }
                        : window.LightflowRenderer?.releaseExternal?.(renderPreview, {
                            contextLost: !!renderSession.studioContextLost,
                            hibernate: true,
                            trimPool: true
                        }) || null;
                    if (window.LightflowStudioRenderDiagnostics) {
                        window.LightflowStudioRenderDiagnostics.externalRelease = externalRelease;
                    }
                } catch (error) {
                    console.warn('[Studio Render] Failed to release Lightflow offscreen resources.', error);
                }
                try {
                    await recoverPreviewShadowsAfterStudioRender(sourcePreview, renderPreview);
                } catch (error) {
                    console.warn('[Studio Render] Failed to restore preview shadow state.', error);
                }

            } finally {
                // Integration cleanup can throw. Always relinquish ownership so
                // a failed render cannot leave every native preview frozen.
                try { detachStudioContextMonitor(renderSession); }
                finally {
                    if (activeRenderSession === renderSession) activeRenderSession = null;
                    restoreStudioRenderFlags(renderSession);
                }
            }
            updateStudioNativeParticleFacing(window.Preview?.selected?.camera);

            if (window.LightflowStudioRenderDiagnostics) {
                window.LightflowStudioRenderDiagnostics.active = false;
                window.LightflowStudioRenderDiagnostics.accumulationMode = lastStudioAccumulationMode;
                const finishedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
                window.LightflowStudioRenderDiagnostics.totalMs =
                    Math.max(0, finishedAt - (Number(renderSession.startedAt) || finishedAt));
            }
            if (typeof Blockbench !== 'undefined' && typeof Blockbench.dispatchEvent === 'function') {
                Blockbench.dispatchEvent('studio_render_complete', {
                    preview: renderPreview,
                    source_preview: sourcePreview,
                    settings: normalized,
                    result: renderResult,
                    cancelled: !!renderSession.cancelled
                });
            }
            Blockbench.setProgress();
            renderSession.progressUI?.node.remove();
            Blockbench.setStatusBarText();
            if (activeRenderSession === renderSession) activeRenderSession = null;
            StudioRenderFrame.updateToolbarState();
            if (renderPreview?.sa_studio_owned_preview) {
                const mustRetirePreview = !!(
                    renderSession.studioContextLost ||
                    renderSession.retireOwnedPreviewOnFinish
                );
                const retireReason = mustRetirePreview
                    ? (renderSession.retireOwnedPreviewReason || 'studio_context_lost')
                    : 'retained_for_reuse';
                const retired = mustRetirePreview
                    ? releaseOwnedStudioRenderPreview(retireReason, {
                        contextLost: !!renderSession.studioContextLost
                    })
                    : false;
                if (window.LightflowStudioRenderDiagnostics) {
                    window.LightflowStudioRenderDiagnostics.renderPreviewRetired = retired;
                    window.LightflowStudioRenderDiagnostics.renderPreviewRetireReason = retireReason;
                }
            }
            journalStudioRenderAttempt('finished', { active: false, ok: renderResult?.ok === true,
                cancelled: !!renderSession.cancelled, error: renderResult?.error || '' });
        }
        return renderResult;
    }

    function capturePreviewState(preview) {
        if (!preview) return null;
        return {
            width: preview.width,
            height: preview.height,
            isOrtho: preview.isOrtho,
            controlsTarget: preview.controls?.target?.clone?.(),
            controlsUnlinked: preview.controls?.unlinked,
            camPers: preview.camPers?.clone?.(),
            camOrtho: preview.camOrtho?.clone?.(),
            cameraPosition: preview.camera?.position?.clone?.(),
            cameraQuaternion: preview.camera?.quaternion?.clone?.(),
            promotionalRimSampleScale: preview.sa_promotional_rim_sample_scale,
            hadPromotionalRimSampleScale: Object.prototype.hasOwnProperty.call(
                preview,
                'sa_promotional_rim_sample_scale'
            ),

            promotionalRimFrameScale: preview.sa_promotional_rim_frame_scale,
            hadPromotionalRimFrameScale: Object.prototype.hasOwnProperty.call(
                preview,
                'sa_promotional_rim_frame_scale'
            ),
            manualSilhouette: preview.sa_studio_render_manual_silhouette,
            hadManualSilhouette: Object.prototype.hasOwnProperty.call(preview, 'sa_studio_render_manual_silhouette')
        };
    }

    function restorePreviewState(preview, state) {
        if (!preview || !state) return;
        try {
            preview.setProjectionMode(state.isOrtho);
            if (state.controlsTarget && preview.controls?.target) preview.controls.target.copy(state.controlsTarget);
            if (typeof state.controlsUnlinked === 'boolean' && preview.controls) preview.controls.unlinked = state.controlsUnlinked;
            if (state.width && state.height) preview.resize(state.width, state.height);
            if (state.camPers && preview.camPers) preview.camPers.copy(state.camPers);
            if (state.camOrtho && preview.camOrtho) preview.camOrtho.copy(state.camOrtho);
            clearCameraViewOffset(preview.camPers);
            clearCameraViewOffset(preview.camOrtho);
            if (state.hadPromotionalRimSampleScale) {
                preview.sa_promotional_rim_sample_scale = state.promotionalRimSampleScale;
            } else {
                delete preview.sa_promotional_rim_sample_scale;
            }
            if (state.hadPromotionalRimFrameScale) {
                preview.sa_promotional_rim_frame_scale =
                    state.promotionalRimFrameScale;
            } else {
                delete preview.sa_promotional_rim_frame_scale;
            }
            if (state.hadManualSilhouette) {
                preview.sa_studio_render_manual_silhouette = state.manualSilhouette;
            } else {
                delete preview.sa_studio_render_manual_silhouette;
            }
            preview.camPers?.updateProjectionMatrix?.();
            preview.camOrtho?.updateProjectionMatrix?.();
        } catch (error) {
            console.warn('[Studio Render] Failed to restore the offscreen preview state.', error);
        }
    }

    function constrainFrameResize(options) {
        const {
            original,
            pointerX,
            pointerY,
            xEdge,
            yEdge,
            previewWidth,
            previewHeight,
            pixelAspect,
            fromCenter = false
        } = options;
        const centerX = original.x + original.width / 2;
        const centerY = original.y + original.height / 2;
        const anchorX = fromCenter
            ? centerX
            : (xEdge === 'left' ? original.x + original.width : original.x);
        const anchorY = fromCenter
            ? centerY
            : (yEdge === 'top' ? original.y + original.height : original.y);
        const sizeFactor = fromCenter ? 2 : 1;
        const rawWidth = Math.max(0, (
            xEdge === 'left' ? anchorX - pointerX : pointerX - anchorX
        ) * previewWidth * sizeFactor);
        const rawHeight = Math.max(0, (
            yEdge === 'top' ? anchorY - pointerY : pointerY - anchorY
        ) * previewHeight * sizeFactor);
        const aspect = Math.max(0.0001, toNumber(pixelAspect, 1));

        // Project the pointer onto the constrained diagonal. Taking the larger
        // axis prevented shrinking whenever the other axis had not moved.
        let height = (rawWidth * aspect + rawHeight) / (aspect * aspect + 1);
        let width = height * aspect;

        const maxWidth = (fromCenter
            ? 2 * Math.min(anchorX, 1 - anchorX)
            : (xEdge === 'left' ? anchorX : 1 - anchorX)) * previewWidth;
        const maxHeight = (fromCenter
            ? 2 * Math.min(anchorY, 1 - anchorY)
            : (yEdge === 'top' ? anchorY : 1 - anchorY)) * previewHeight;
        const minHeight = Math.max(0.05 * previewHeight, (0.05 * previewWidth) / aspect);
        const maxConstrainedHeight = Math.max(0, Math.min(maxHeight, maxWidth / aspect));
        height = Math.min(Math.max(height, Math.min(minHeight, maxConstrainedHeight)), maxConstrainedHeight);
        width = height * aspect;

        const normalizedWidth = width / previewWidth;
        const normalizedHeight = height / previewHeight;
        return {
            x: clamp(fromCenter
                ? anchorX - normalizedWidth / 2
                : (xEdge === 'left' ? anchorX - normalizedWidth : anchorX), 0, 1 - normalizedWidth),
            y: clamp(fromCenter
                ? anchorY - normalizedHeight / 2
                : (yEdge === 'top' ? anchorY - normalizedHeight : anchorY), 0, 1 - normalizedHeight),
            width: normalizedWidth,
            height: normalizedHeight
        };
    }

    function getStudioPreviewAspect(preview) {
        const width = Math.max(1, preview?.width || preview?.node?.clientWidth || 16);
        const height = Math.max(1, preview?.height || preview?.node?.clientHeight || 9);
        return width / height;
    }

    function stampFrameReferenceAspect(frame, preview) {
        return normalizeFrameState(Object.assign({}, frame, {
            reference_aspect: getStudioPreviewAspect(preview)
        }));
    }

    function fitFramePixelAspect(frame, preview, pixelAspect) {
        const normalized = normalizeFrameState(frame);
        const previewAspect = getStudioPreviewAspect(preview);
        const safePixelAspect = Math.max(0.0001, toNumber(pixelAspect, previewAspect));
        const centerX = normalized.x + normalized.width / 2;
        const centerY = normalized.y + normalized.height / 2;
        const maxWidth = Math.max(0.05, 2 * Math.min(centerX, 1 - centerX));
        const maxHeight = Math.max(0.05, 2 * Math.min(centerY, 1 - centerY));
        let height = Math.min(normalized.height, maxHeight);
        let width = height * safePixelAspect / previewAspect;
        if (width > maxWidth) {
            width = maxWidth;
            height = width * previewAspect / safePixelAspect;
        }
        const minHeight = Math.max(.05, .05 * previewAspect / safePixelAspect);
        const maxConstrainedHeight = Math.min(maxHeight, maxWidth * previewAspect / safePixelAspect);
        height = clamp(height, Math.min(minHeight, maxConstrainedHeight), maxConstrainedHeight);
        width = height * safePixelAspect / previewAspect;
        return normalizeFrameState({
            x: centerX - width / 2,
            y: centerY - height / 2,
            width,
            height,
            reference_aspect: previewAspect
        });
    }

    function resolveStoredFrameState(stored, preview, settings) {
        if (!stored || !Number.isFinite(stored.x) || !Number.isFinite(stored.y)) return null;
        const frame = normalizeFrameState(stored);
        const previewAspect = getStudioPreviewAspect(preview);
        const storedReference = Number(stored.reference_aspect);
        if (Number.isFinite(storedReference) && storedReference > 0) {
            const pixelAspect = frame.width * storedReference / Math.max(0.0001, frame.height);
            return Math.abs(storedReference - previewAspect) > 0.0001
                ? fitFramePixelAspect(frame, preview, pixelAspect)
                : stampFrameReferenceAspect(frame, preview);
        }

        const pixelAspect = frame.width * previewAspect / Math.max(0.0001, frame.height);
        const outputAspect = settings?.resolution?.[0] && settings?.resolution?.[1]
            ? settings.resolution[0] / settings.resolution[1]
            : 16 / 9;
        const aspectRatio = pixelAspect / Math.max(0.0001, outputAspect);
        // Older frame records had no viewport reference. A drastic mismatch is
        // normally stale normalized geometry from another sidebar/canvas size,
        // which produced outputs such as 7680 x 14185 on open.
        if (settings?.match_frame_ratio !== false && (aspectRatio < 0.55 || aspectRatio > 1.82)) {
            return null;
        }
        return stampFrameReferenceAspect(frame, preview);
    }

    const frameWorkflows = new Map();
    const StudioRenderFrame = {
        node: null,
        label: null,
        toolbar: null,
        tileGrid: null,
        tileButton: null,
        tileProgressNodes: [],
        preview: null,
        state: null,
        menu: null,
        resizeObserver: null,
        resizeFrame: null,
        layoutReference: null,
        pointerInteractionCleanup: null,
        persistProjectState: true,
        stateOwner: '',

        getDefaultState(preview, settings, extent = .82) {
            const width = Math.max(1, preview?.width || preview?.node?.clientWidth || 16);
            const height = Math.max(1, preview?.height || preview?.node?.clientHeight || 9);
            const aspect = settings?.resolution?.[0] && settings?.resolution?.[1]
                ? settings.resolution[0] / settings.resolution[1]
                : 16 / 9;
            let normalizedWidth = extent;
            let normalizedHeight = normalizedWidth * width / aspect / height;
            if (normalizedHeight > extent) {
                normalizedHeight = extent;
                normalizedWidth = normalizedHeight * height * aspect / width;
            }
            return {
                x: (1 - normalizedWidth) / 2,
                y: (1 - normalizedHeight) / 2,
                width: normalizedWidth,
                height: normalizedHeight,
                reference_aspect: width / height
            };
        },

        getState(preview, settings) {
            const project = getActiveProject();
            const stored = getProjectFrameState(project) || (!project ? readJSON(FRAME_STORAGE_KEY, null) : null);

            const resolved = resolveStoredFrameState(stored, preview, settings);
            if (resolved) return resolved;
            return this.getDefaultState(preview, settings);
        },

        saveState(projectScoped = false) {
            if (!this.state) return;
            const persists = this.persistProjectState !== false;
            if (persists) writeJSON(FRAME_STORAGE_KEY, this.state);
            if (projectScoped && persists) saveProjectFrameState(this.state);
            if (projectScoped) {
                Blockbench.dispatchEvent('studio_render_frame_changed', {
                    frame: Object.assign({}, this.state),
                    preview: this.preview || getPreview(),
                    owner: this.stateOwner || '',
                    projectScoped: persists
                });
            }
        },

        setState(state, preview = getPreview(), settings = currentSettings, options = {}) {
            this.layoutReference = null;
            this.persistProjectState = options.persistProjectState !== false;
            this.stateOwner = String(options.owner || '');
            this.state = stampFrameReferenceAspect(state, preview);
            this.saveState(true);
            if (this.node && this.preview === preview) {
                this.applyWorkflow();
                this.updateNode();
            } else if (settings?.capture_area === 'frame') {
                this.show(preview, settings, {
                    state: this.state,
                    persistProjectState: this.persistProjectState,
                    owner: this.stateOwner
                });
            }
            return Object.assign({}, this.state);
        },

        show(preview = getPreview(), settings = currentSettings, options = {}) {
            if (!preview || !preview.node) {
                Blockbench.showQuickMessage(translate('studio_render.message.no_preview'));
                return;
            }
            this.persistProjectState = options.persistProjectState !== false;
            this.stateOwner = String(options.owner || '');
            if (this.node && this.preview === preview) {
                if (options.state) {this.layoutReference = null; this.state = stampFrameReferenceAspect(options.state, preview);}
                this.applyWorkflow();
                this.updateNode();
                syncFrameAction();
                return;
            }
            this.remove(false);
            this.preview = preview;
            this.persistProjectState = options.persistProjectState !== false;
            this.stateOwner = String(options.owner || '');
            this.state = options.state
                ? stampFrameReferenceAspect(options.state, preview)
                : this.getState(preview, settings);
            this.node = Interface.createElement('div', {
                id: 'studio_render_frame',
                class: 'studio_render_frame'
            });
            this.label = Interface.createElement('div', {
                class: 'studio_render_frame_label',
                tabindex: '0',
                role: 'button',
                title: translate('studio_render.workflow.move_hint')
            });
            this.node.append(this.label);
            const guides = Interface.createElement('div', {class: 'studio_render_composition_guides', 'aria-hidden': 'true'});
            ['vertical', 'horizontal'].forEach(direction => [1, 2].forEach(index => {
                const line = Interface.createElement('div', {class: direction});
                line.style[direction === 'vertical' ? 'left' : 'top'] = index * 100 / 3 + '%';
                guides.append(line);
            }));
            this.node.append(guides);

            this.tileGrid = Interface.createElement('div', {
                class: 'studio_render_tile_grid'
            });
            this.node.append(this.tileGrid);

            const handles = [
                ['nw', 'left', 'top'],
                ['ne', 'right', 'top'],
                ['se', 'right', 'bottom'],
                ['sw', 'left', 'bottom']
            ];
            handles.forEach(([name, xEdge, yEdge]) => {
                const handle = Interface.createElement('div', {
                    class: 'studio_render_frame_handle studio_render_' + name,
                    title: translate('studio_render.workflow.resize_hint'),
                    'aria-label': translate('studio_render.workflow.resize_hint')
                });
                handle.tabIndex = 0;
                handle.setAttribute('role', 'button');
                handle.addEventListener('keydown', event => {
                    if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); event.stopPropagation(); this.openAspectMenu(event);}
                    else this.adjustWithKeyboard(event, {xEdge, yEdge});
                });
                handle.addEventListener('mousedown', event => this.startResize(event, xEdge, yEdge));
                handle.addEventListener('touchstart', event => this.startResize(event, xEdge, yEdge), { passive: false });
                this.node.append(handle);
            });

            this.toolbar = this.createToolbar();
            this.node.append(this.toolbar);
            this.applyWorkflow();
            this.node.addEventListener('mousedown', event => {
                if (event.target === this.node) this.startDrag(event);
            });
            this.node.addEventListener('touchstart', event => {
                if (event.target === this.node) this.startDrag(event);
            }, { passive: false });
            this.label.addEventListener('mousedown', event => this.startDrag(event));
            this.label.addEventListener('touchstart', event => this.startDrag(event), { passive: false });
            this.label.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); event.stopPropagation(); this.openSettings();}
                else this.adjustWithKeyboard(event);
            });
            this.label.addEventListener('dblclick', event => {event.stopPropagation(); this.openSettings();});
            preview.node.append(this.node);
            this.resizeObserver = new ResizeObserver(() => {
                if (this.resizeFrame !== null) cancelAnimationFrame(this.resizeFrame);
                this.resizeFrame = requestAnimationFrame(() => {this.resizeFrame = null; this.updateNode();});
            });
            this.resizeObserver.observe(preview.node);
            this.updateNode();
            syncFrameAction();
        },

        createButton(className, icon, titleKey, fallback, onClick, color) {
            const button = Interface.createElement('button', {
                type: 'button',
                class: 'studio_render_frame_button ' + className,
                title: translate(titleKey, fallback),
                'aria-label': translate(titleKey, fallback)
            }, Blockbench.getIconNode(icon, color));
            if (
                className.includes('studio_render_camera_presets_button') ||
                className.includes('studio_render_view_mode_button') ||
                className.includes('studio_render_global_material_button')
            ) {
                button.setAttribute('aria-haspopup', 'menu');
            }
            button.addEventListener('mousedown', event => event.stopPropagation());
            button.addEventListener('touchstart', event => event.stopPropagation(), { passive: false });
            button.addEventListener('click', event => {
                event.preventDefault();
                event.stopPropagation();
                onClick(event, button);
            });
            return button;
        },

        createToolbar() {
            const workflow=frameWorkflows.get(this.stateOwner);
            const toolbar = Interface.createElement('div', {
                class: 'studio_render_frame_controls', role: 'toolbar',
                'aria-label': translate('studio_render.action.frame')
            });
            toolbar.append(
                this.createButton(
                    'studio_render_capture_button',
                    workflow?.primary?.icon || 'photo_camera',
                    'studio_render.action.capture',
                    'Render Now',
                    () => {
                        const active=frameWorkflows.get(this.stateOwner);
                        if(active?.primary)active.primary.click();
                        else renderWithSettings(getFrameSettings());
                    }
                ),
                this.createButton(
                    'studio_render_settings_button',
                    'tune',
                    'studio_render.action.settings',
                    'Render Settings',
                    () => this.openSettings()
                ),
                this.createButton(
                    'studio_render_aspect_button', 'aspect_ratio',
                    'studio_render.workflow.aspect', 'Frame proportions',
                    event => this.openAspectMenu(event)
                ),
                this.createButton(
                    'studio_render_camera_presets_button',
                    'videocam',
                    'studio_render.action.camera_presets',
                    'Camera Presets',
                    event => {
                        openCameraPresetMenu(event);
                    }
                ),
                this.createButton(
                    'studio_render_more_button', 'more_horiz',
                    'studio_render.workflow.more', 'Frame tools',
                    event => this.openToolsMenu(event)
                )
            );
            toolbar.append(
                this.createButton(
                    'studio_render_close_button',
                    'close',
                    'studio_render.action.close_frame',
                    'Close Frame',
                    () => this.remove(true)
                )
            );
            const capture = toolbar.querySelector('.studio_render_capture_button');
            capture.append(document.createTextNode(workflow?.primary?.label || translate('studio_render.button.render')));
            toolbar.querySelector('.studio_render_aspect_button').setAttribute('aria-haspopup', 'menu');
            toolbar.querySelector('.studio_render_more_button').setAttribute('aria-haspopup', 'menu');
            toolbar.addEventListener('keydown', event => {
                const buttons = [...toolbar.querySelectorAll('button:not(:disabled)')];
                const index = buttons.indexOf(document.activeElement);
                if (index < 0) return;
                const direction = ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 0;
                if (!direction && !['Home', 'End'].includes(event.key)) return;
                event.preventDefault(); event.stopPropagation();
                buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (index + direction + buttons.length) % buttons.length].focus();
            });
            return toolbar;
        },

        applyWorkflow() {
            if(!this.node)return;
            const workflow=frameWorkflows.get(this.stateOwner);
            this.node.classList.toggle('studio_render_record_frame',!!workflow);
            this.node.dataset.workflowOwner=this.stateOwner;
            if(workflow?.accent)this.node.style.setProperty('--studio-frame-accent',workflow.accent);
            else this.node.style.removeProperty('--studio-frame-accent');
            this.updateToolbarState();
        },

        openSettings() {
            const workflow=frameWorkflows.get(this.stateOwner);
            if(workflow?.settings)workflow.settings();
            else openStudioRenderDialog('output');
        },

        openAspectMenu(event) {
            const rect = this.getPixelRect();
            const ratio = rect.width / rect.height;

            const createAspectItem = (preset) => {
                const presetRatio = preset.width / preset.height;
                const isSelected = Math.abs(ratio - presetRatio) < 0.01;
                return {
                    id: 'studio_frame_aspect_' + preset.label.replace(/[^a-zA-Z0-9_]/g, '_'),
                    name: preset.label,
                    icon: preset.icon || getLightflowAspectRatioIcon(preset.width, preset.height),
                    marked: isSelected,
                    click: () => this.setAspect(presetRatio)
                };
            };

            const items = LIGHTFLOW_ASPECT_RATIO_PRESETS.map(createAspectItem);
            const workflow=frameWorkflows.get(this.stateOwner);
            if(workflow?.sensorSettings)items.unshift({id:'studio_frame_camera_sensor',name:'studio_render.workflow.sensor',icon:'crop',click:()=>workflow.sensorSettings?.()},'_');
            items.push('_', {
                id:'studio_frame_aspect_custom',name:'studio_render.workflow.aspect_custom',icon:'tune',
                marked:!LIGHTFLOW_ASPECT_RATIO_PRESETS.some(p=>Math.abs(ratio-p.width/p.height)<.01),
                click:()=>this.openCustomAspect()
            });

            items.push('_', {
                id: 'studio_frame_aspect_lock',
                name: 'studio_render.workflow.lock',
                icon: currentSettings.frame_lock_aspect ? 'check_box' : 'check_box_outline_blank',
                click: () => {
                    currentSettings.frame_lock_aspect = !currentSettings.frame_lock_aspect;
                    saveSettings(currentSettings);
                    this.updateNode();
                }
            });

            this.menu = new Menu('studio_frame_aspects', items);
            this.menu.open(event.currentTarget || event.target);
        },

        openCustomAspect() {
            if(!this.node||activeRenderSession)return;
            const frameNode=this.node,project=getActiveProject(),rect=this.getPixelRect(),initial=[Number((rect.width/rect.height).toFixed(4)),1];
            activeAspectDialog?.hide();
            activeAspectDialog=new Dialog({
                id:'studio_render_custom_aspect',title:'studio_render.workflow.aspect_custom',width:400,
                form:(window.LightManagerUI?.prepareForm||(form=>form))({
                    ratio:{type:FormElement.types.custom_vector?'custom_vector':'vector',dimensions:2,
                        label:'studio_render.workflow.aspect_dimensions',value:initial,min:.001,step:.01}
                }),
                onConfirm:form=>{
                    const [width,height]=form.ratio.map(Number);
                    if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0){Blockbench.showQuickMessage(translate('studio_render.workflow.aspect_invalid'));return false;}
                    if(this.node===frameNode&&getActiveProject()===project&&(width!==initial[0]||height!==initial[1]))this.setAspect(width/height);
                    activeAspectDialog=null;
                },
                onCancel(){activeAspectDialog=null;}
            });
            activeAspectDialog.show();
        },

        setAspect(ratioOrPreset, options = {}) {
            let ratio = ratioOrPreset;
            if (typeof ratioOrPreset === 'string') {
                const preset = LIGHTFLOW_ASPECT_RATIO_PRESETS.find(p => p.label === ratioOrPreset);
                if (preset) {
                    ratio = preset.width / preset.height;
                } else if (ratioOrPreset.includes(':')) {
                    const [w, h] = ratioOrPreset.split(':').map(Number);
                    if (w > 0 && h > 0) ratio = w / h;
                } else {
                    ratio = Number(ratioOrPreset);
                }
            } else if (ratioOrPreset && typeof ratioOrPreset === 'object' && ratioOrPreset.width && ratioOrPreset.height) {
                ratio = Number(ratioOrPreset.width) / Number(ratioOrPreset.height);
            }
            ratio = Number(ratio);
            if (!Number.isFinite(ratio) || ratio <= 0) return;

            this.layoutReference = null;
            if (!this.state || !this.preview || activeRenderSession) return;
            const rect = this.getPixelRect(), pw = this.preview.width, ph = this.preview.height;
            let width = Math.sqrt(rect.width * rect.height * ratio), height = width / ratio;
            const scale = Math.min(1, pw * .96 / width, ph * .96 / height);
            width *= scale; height *= scale;
            this.state.width = width / pw; this.state.height = height / ph;
            this.state.x = clamp((rect.x + rect.width / 2 - width / 2) / pw, 0, 1 - this.state.width);
            this.state.y = clamp((rect.y + rect.height / 2 - height / 2) / ph, 0, 1 - this.state.height);
            const workflow=frameWorkflows.get(this.stateOwner);
            const edge = Math.max(...getFrameSettings().resolution);
            const resolution=ratio >= 1 ? [edge, Math.round(edge / ratio)] : [Math.round(edge * ratio), edge];
            if(workflow?.setResolution)workflow.setResolution(resolution,{aspect:ratio});
            else {
                currentSettings.resolution_preset = 'custom';
                currentSettings.resolution = resolution;
                currentSettings.angle_preset = 'view';
                currentSettings.zoom = null;
                if (options.save !== false) saveSettings(currentSettings);
            }
            this.updateNode();
            if (options.save !== false) this.saveState(true);
        },

        matchReferenceImage(reference) {
            if (!this.node || !this.preview || activeRenderSession || !reference?.node?.isConnected ||
                !reference.visibility || reference.view_mode === 'plane' || !reference.resolveCondition()) return;
            const viewport = this.preview.node.getBoundingClientRect();
            const content = reference.is_video ? reference.video : reference.img;
            const rect = (content || reference.node).getBoundingClientRect();
            if (!(viewport.width > 0 && viewport.height > 0 && rect.width > 0 && rect.height > 0) ||
                rect.left < viewport.left - 0.5 || rect.top < viewport.top - 0.5 ||
                rect.right > viewport.right + 0.5 || rect.bottom > viewport.bottom + 0.5) {
                Blockbench.showQuickMessage(translate('studio_render.workflow.reference_outside'));
                return;
            }
            const x = clamp((rect.left - viewport.left) / viewport.width, 0, 1);
            const y = clamp((rect.top - viewport.top) / viewport.height, 0, 1);
            const width = Math.min(rect.width / viewport.width, 1 - x);
            const height = Math.min(rect.height / viewport.height, 1 - y);
            this.setAspect(rect.width / rect.height);
            this.layoutReference = null;
            this.state = stampFrameReferenceAspect({x, y, width, height}, this.preview);
            this.updateNode();
            this.saveState(true);
        },

        openToolsMenu(event) {
            const workflow=frameWorkflows.get(this.stateOwner);
            const references = (typeof ReferenceImage !== 'undefined' ? ReferenceImage.active : [])
                .filter(ref => ref.visibility && ref.view_mode !== 'plane' && ref.node?.isConnected && ref.image_is_loaded);
            const referenceItems = references.map((ref, index) => ({
                name: ref.name || ('Reference ' + (index + 1)), icon: 'image',
                click: () => this.matchReferenceImage(ref)
            }));
            if (!referenceItems.length) referenceItems.push({name: 'studio_render.workflow.reference_empty', icon: 'image', disabled: true});
            this.menu = new Menu('studio_frame_tools', [
                {name:workflow?.reopen?.name || 'studio_render.action.reopen_last',icon:'history',condition:()=>workflow?.reopen?workflow.reopen.condition():!!lastRenderedImage,click:()=>workflow?.reopen?workflow.reopen.click():openLastStudioRender()},
                {name: 'studio_render.workflow.preview', icon: 'preview', condition:()=>!workflow, click: () => this.renderDraft()},
                '_',
                {name: 'studio_render.workflow.guides', icon: currentSettings.frame_guides ? 'check_box' : 'check_box_outline_blank', click: () => {
                    currentSettings.frame_guides = !currentSettings.frame_guides; saveSettings(currentSettings); this.updateNode();
                }},
                {name: 'studio_render.workflow.reference', icon: 'image', children: referenceItems},
                {name: 'studio_render.workflow.center', icon: 'center_focus_weak', click: () => {
                    this.layoutReference = null;
                    this.state.x = (1 - this.state.width) / 2; this.state.y = (1 - this.state.height) / 2;
                    this.updateNode(); this.saveState(true);
                }},
                {name: 'studio_render.workflow.fit', icon: 'fit_screen', click: () => {
                    this.layoutReference = null;
                    this.state = this.getDefaultState(this.preview, getFrameSettings(), 1); this.updateNode(); this.saveState(true);
                }},
                {name: 'studio_render.button.reset_frame', icon: 'crop', click: () => this.reset(this.preview, getFrameSettings())},
                '_',
                {name: 'studio_render.action.tile_grid', icon: currentSettings.show_tile_grid ? 'check_box' : 'check_box_outline_blank', click: () => this.toggleTileGrid()}
            ]);
            this.menu.open(event.currentTarget || event.target);
        },

        async renderDraft() {
            if (activeRenderSession) return;
            const saved = {...currentSettings, resolution: currentSettings.resolution.slice()};
            const size = computeOutputSize(getFrameSettings(), this.getPixelRect());
            const scale = Math.min(1, 960 / Math.max(size.width, size.height));
            try {
                await renderWithSettings({...getFrameSettings(), resolution_preset: 'custom', resolution: [Math.round(size.width * scale), Math.round(size.height * scale)], output_scale: 1, samples: '1', destination: 'preview'}, {save: false});
            } finally {
                currentSettings = saved; this.updateNode();
            }
        },

        adjustWithKeyboard(event, resize = false) {
            if (event.key === 'Escape') {event.preventDefault(); event.stopPropagation(); this.remove(true); return;}
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || activeRenderSession) return;
            event.preventDefault(); event.stopPropagation();
            this.layoutReference = null;
            const step = event.altKey ? 1 : 10;
            const dx = (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0) / this.preview.width;
            const dy = (event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0) / this.preview.height;
            if (resize || event.shiftKey) {
                const ratio = this.state.width * this.preview.width / (this.state.height * this.preview.height);
                const xEdge = resize?.xEdge || 'right', yEdge = resize?.yEdge || 'bottom';
                const locked = resize && event.shiftKey ? !currentSettings.frame_lock_aspect : currentSettings.frame_lock_aspect;
                if (locked) {
                    Object.assign(this.state, constrainFrameResize({
                        original: {...this.state}, xEdge, yEdge,
                        pointerX: (xEdge === 'left' ? this.state.x : this.state.x + this.state.width) + dx,
                        pointerY: (yEdge === 'top' ? this.state.y : this.state.y + this.state.height) + dy,
                        previewWidth: this.preview.width, previewHeight: this.preview.height, pixelAspect: ratio
                    }));
                } else {
                    const right = this.state.x + this.state.width, bottom = this.state.y + this.state.height;
                    const left = xEdge === 'left' ? clamp(this.state.x + dx, 0, right - .05) : this.state.x;
                    const top = yEdge === 'top' ? clamp(this.state.y + dy, 0, bottom - .05) : this.state.y;
                    this.state.width = (xEdge === 'right' ? clamp(right + dx, left + .05, 1) : right) - left;
                    this.state.height = (yEdge === 'bottom' ? clamp(bottom + dy, top + .05, 1) : bottom) - top;
                    this.state.x = left; this.state.y = top;
                }
            } else {
                this.state.x = clamp(this.state.x + dx, 0, 1 - this.state.width);
                this.state.y = clamp(this.state.y + dy, 0, 1 - this.state.height);
            }
            this.updateNode(); this.saveState(true);
        },

        toggle() {
            if (this.node) {
                this.remove(true);
            } else {
                openStudioRenderFrame();
            }
        },

        toggleTileGrid() {
            currentSettings.show_tile_grid = !currentSettings.show_tile_grid;
            saveSettings(currentSettings);
            this.updateTileGrid();
            this.updateToolbarState();
        },

        reset(preview = getPreview(), settings = currentSettings) {
            this.layoutReference = null;
            if (this.persistProjectState !== false) {
                localStorage.removeItem(FRAME_STORAGE_KEY);
                const document = getProjectCameraPresetDocument();
                document.active_frame = null;
                saveProjectCameraPresetDocument(document, getActiveProject(), { warn: false });
            }
            const visibleBounds = getVisibleCanvasBounds(preview);
            this.state = visibleBounds || (
                this.persistProjectState === false
                    ? this.getDefaultState(preview, settings)
                    : this.getState(preview, settings)
            );
            this.state = stampFrameReferenceAspect(this.state, preview);
            this.saveState(true);
            if (this.node) this.updateNode();
        },

        remove(save) {
            activeAspectDialog?.hide();activeAspectDialog=null;
            this.resizeObserver?.disconnect(); this.resizeObserver = null;
            if (this.resizeFrame !== null) cancelAnimationFrame(this.resizeFrame);
            this.resizeFrame = null;
            this.layoutReference = null;
            if (this.menu && Menu.open === this.menu) this.menu.hide();
            this.menu = null;
            if (save) this.saveState(true);
            this.cancelPointerInteraction();
            if (this.node && this.node.parentNode) this.node.parentNode.removeChild(this.node);
            this.node = null;
            this.label = null;
            this.toolbar = null;
            this.tileGrid = null;
            this.tileButton = null;
            this.tileProgressNodes = [];
            this.preview = null;
            this.persistProjectState = true;
            this.stateOwner = '';
            syncFrameAction();
        },

        cancelPointerInteraction() {
            if (typeof this.pointerInteractionCleanup === 'function') {
                this.pointerInteractionCleanup();
            }
            this.pointerInteractionCleanup = null;
        },

        bindPointerInteraction(move, onStop) {
            this.cancelPointerInteraction();
            const stop = () => {
                this.cancelPointerInteraction();
                onStop?.();
            };
            addEventListeners(document, 'mousemove touchmove', move);
            addEventListeners(document, 'mouseup touchend', stop);
            this.pointerInteractionCleanup = () => {
                removeEventListeners(document, 'mousemove touchmove', move);
                removeEventListeners(document, 'mouseup touchend', stop);
            };
        },

        getPixelRect() {
            if (!this.preview || !this.state) return null;
            const width = this.preview.width || this.preview.node?.clientWidth || 1;
            const height = this.preview.height || this.preview.node?.clientHeight || 1;
            return {
                x: this.state.x * width,
                y: this.state.y * height,
                width: this.state.width * width,
                height: this.state.height * height
            };
        },

        updateNode() {
            if (!this.node || !this.preview || !this.state) return;
            const aspect = getStudioPreviewAspect(this.preview);
            if (this.state.reference_aspect && Math.abs(this.state.reference_aspect - aspect) > .0001) {
                this.layoutReference ||= {...this.state};
                const reference = this.layoutReference;
                this.state = fitFramePixelAspect(reference, this.preview, reference.width * reference.reference_aspect / reference.height);
            }
            const rect = this.getPixelRect();
            this.node.style.left = rect.x + 'px';
            this.node.style.top = rect.y + 'px';
            this.node.style.width = rect.width + 'px';
            this.node.style.height = rect.height + 'px';
            this.node.style.setProperty('--studio-frame-top',rect.y+'px');this.node.style.setProperty('--studio-frame-left',rect.x+'px');
            this.node.style.setProperty('--studio-frame-bottom',Math.max(0,this.preview.height-rect.y-rect.height)+'px');this.node.style.setProperty('--studio-frame-right',Math.max(0,this.preview.width-rect.x-rect.width)+'px');
            const workflow=frameWorkflows.get(this.stateOwner);
            const labelWidth = Math.min(workflow?Math.max(148,Math.min(320,(workflow.label?.length||0)*8+125)):148, Math.max(20, this.preview.width - 16));
            this.label.style.width = labelWidth + 'px';
            this.label.style.maxWidth = labelWidth + 'px';
            this.label.style.left = clamp(rect.width / 2, labelWidth / 2 - rect.x, this.preview.width - rect.x - labelWidth / 2) + 'px';
            this.label.style.top = rect.width < 180 ? Math.max(-24, 2 - rect.y) + 'px' : '';
            this.updateLabel();
            this.updateTileGrid();
            this.updateToolbarLayout(rect);
            this.updateToolbarState();
            this.saveState();
            sceneText.refreshOverlay();
        },

        updateLabel() {
            if (!this.label || !this.preview) return;
            const rect = this.getPixelRect();
            const size = computeOutputSize(getFrameSettings(), rect);
            const workflow=frameWorkflows.get(this.stateOwner);
            this.label.textContent = (workflow?.label ? workflow.label+' · ' : '') + size.width + ' × ' + size.height;
            this.label.setAttribute('aria-label', this.label.textContent + ' · ' + translate('studio_render.workflow.move_hint'));
        },

        updateToolbarState() {
            if (!this.node) return;
            this.node.classList.toggle('show_tile_grid', !!currentSettings.show_tile_grid);
            this.node.classList.toggle('show_composition_guides', !!currentSettings.frame_guides);
            this.toolbar?.querySelectorAll('button').forEach(button => {button.disabled = !!activeRenderSession;});
            const workflow=frameWorkflows.get(this.stateOwner),capture=this.toolbar?.querySelector('.studio_render_capture_button');
            if(capture){
                const primary=workflow?.primary,icon=primary?.icon || 'photo_camera',label=primary?.label || translate('studio_render.button.render');
                const signature=icon+'|'+label;
                if(capture.dataset.actionSignature!==signature){
                    capture.replaceChildren(Blockbench.getIconNode(icon),document.createTextNode(label));
                    capture.dataset.actionSignature=signature;
                }
                capture.title=primary?.description || label;capture.setAttribute('aria-label',capture.title);
                if(primary)capture.disabled=primary.enabled===false;
            }
            if (this.tileButton) {
                this.tileButton.classList.toggle('active', !!currentSettings.show_tile_grid);
            }
            const aspectButton = this.toolbar?.querySelector('.studio_render_aspect_button');
            if (aspectButton && typeof Blockbench !== 'undefined' && typeof Blockbench.getIconNode === 'function') {
                const rect = this.getPixelRect();
                if (rect && rect.height > 0) {
                    const currentRatio = rect.width / rect.height;
                    const matchingPreset = LIGHTFLOW_ASPECT_RATIO_PRESETS.find(p => Math.abs(currentRatio - (p.width / p.height)) < 0.01);
                    const aspectIcon = matchingPreset
                        ? (matchingPreset.icon || getLightflowAspectRatioIcon(matchingPreset.width, matchingPreset.height))
                        : 'aspect_ratio';
                    const iconKey = typeof aspectIcon === 'string' ? aspectIcon : (aspectIcon?.iconId || 'custom');
                    if (aspectButton.dataset.aspectIcon !== iconKey) {
                        aspectButton.dataset.aspectIcon = iconKey;
                        const iconNode = Blockbench.getIconNode(aspectIcon);
                        if (iconNode) aspectButton.replaceChildren(iconNode);
                    }
                }
            }
        },

        updateToolbarLayout(rect = this.getPixelRect()) {
            if (!this.node || !this.toolbar || !this.preview || !rect) return;
            const previewWidth = Math.max(1, this.preview.width || this.preview.node?.clientWidth || 1);
            const previewHeight = Math.max(1, this.preview.height || this.preview.node?.clientHeight || 1);
            // Measure the horizontal footprint independently of the current
            // orientation, so a narrow frame does not flip layouts repeatedly.
            const controlsWidth = 94 + Math.max(0, this.toolbar.children.length - 1) * 39 + 6;
            const controlsHeight = 42;
            const controlsGap = 8;
            const availableBelow = previewHeight - (rect.y + rect.height);
            const centerLeft = rect.x + rect.width / 2 - controlsWidth / 2;
            const centerRight = centerLeft + controlsWidth;
            const overflowsHorizontally = centerLeft < 0 || centerRight > previewWidth;
            const vertical = rect.width < controlsWidth || previewWidth < 260 || overflowsHorizontally;
            const side = vertical && previewWidth - (rect.x + rect.width) >= controlsHeight + controlsGap;
            const outside = !vertical && availableBelow >= controlsHeight + controlsGap + 4;
            const localLeft = clamp(
                rect.width / 2,
                controlsWidth / 2 - rect.x,
                previewWidth - rect.x - controlsWidth / 2
            );

            this.node.classList.toggle('controls_outside', outside);
            this.node.classList.toggle('controls_side', side);
            this.node.classList.toggle('controls_inside', !outside && !side);
            this.node.classList.toggle('controls_vertical', vertical);
            const verticalLeft = side ? rect.x + rect.width + controlsGap
                : rect.x >= controlsHeight + controlsGap ? rect.x - controlsHeight - controlsGap
                : clamp(rect.x + rect.width / 2 - controlsHeight / 2, 4, previewWidth - controlsHeight - 4);
            this.toolbar.style.left = vertical ? verticalLeft - rect.x + 'px' : localLeft + 'px';
            this.toolbar.style.right = vertical ? 'auto' : '';
            this.toolbar.style.top = vertical ? clamp(rect.y + rect.height / 2, this.toolbar.scrollHeight / 2 + 4, previewHeight - this.toolbar.scrollHeight / 2 - 4) - rect.y + 'px' : '';
            this.toolbar.style.bottom = vertical ? 'auto' : '';
            this.toolbar.style.transform = vertical ? 'translateY(-50%)' : '';
        },

        updateTileGrid() {
            if (!this.tileGrid || !this.preview) return;
            this.tileGrid.innerHTML = '';
            this.tileProgressNodes = [];
            if (!currentSettings.show_tile_grid) return;

            const rect = this.getPixelRect();
            if (!rect || rect.width < 1 || rect.height < 1) return;

            const settings = getFrameSettings();
            const size = computeOutputSize(settings, rect);
            const sampleFactor = 1;
            const sampleCount = clamp(parseInt(settings.samples, 10) || 1, 1, 8);
            const renderPreview = getOffscreenPreview();
            const tileSize = resolveTileSize(settings, renderPreview?.renderer, sampleFactor, sampleCount);
            const sampleWidth = size.width * sampleFactor;
            const sampleHeight = size.height * sampleFactor;

            for (let x = tileSize; x < sampleWidth; x += tileSize) {
                const line = Interface.createElement('div', {
                    class: 'studio_render_tile_line vertical'
                });
                line.style.left = (x / sampleWidth * 100) + '%';
                this.tileGrid.append(line);
            }
            for (let y = tileSize; y < sampleHeight; y += tileSize) {
                const line = Interface.createElement('div', {
                    class: 'studio_render_tile_line horizontal'
                });
                line.style.top = (y / sampleHeight * 100) + '%';
                this.tileGrid.append(line);
            }
        },

        prepareTileProgress(tiles, outputSize, settings) {
            this.clearTileProgress();
            if (!this.tileGrid || !this.node || !settings?.show_tile_grid || settings.capture_area !== 'frame') return;
            if (!Array.isArray(tiles) || !tiles.length || !outputSize?.width || !outputSize?.height) return;

            this.tileProgressNodes = tiles.map((tile, index) => {
                const cell = Interface.createElement('div', {
                    class: 'studio_render_tile_progress pending'
                });
                cell.style.left = (tile.outputX / outputSize.width * 100) + '%';
                cell.style.top = (tile.outputY / outputSize.height * 100) + '%';
                cell.style.width = (tile.outputWidth / outputSize.width * 100) + '%';
                cell.style.height = (tile.outputHeight / outputSize.height * 100) + '%';
                cell.dataset.tileIndex = String(index);
                this.tileGrid.append(cell);
                return cell;
            });
        },

        setTileProgress(index, state) {
            const cell = this.tileProgressNodes?.[index];
            if (!cell) return;
            cell.classList.toggle('rendering', state === 'rendering');
            cell.classList.toggle('done', state === 'done');
            cell.classList.toggle('pending', state !== 'rendering' && state !== 'done');
        },

        clearTileProgress() {
            if (this.tileProgressNodes?.length) {
                this.tileProgressNodes.forEach(node => node?.parentNode?.removeChild(node));
            }
            this.tileProgressNodes = [];
        },

        startDrag(event) {
            if (activeRenderSession || (event.button !== undefined && event.button !== 0)) return;
            this.layoutReference = null;
            convertTouchEvent(event);
            event.preventDefault();
            const startX = event.clientX;
            const startY = event.clientY;
            const original = Object.assign({}, this.state);
            const previewWidth = Math.max(1, this.preview.width || this.preview.node?.clientWidth || 1);
            const previewHeight = Math.max(1, this.preview.height || this.preview.node?.clientHeight || 1);

            const move = moveEvent => {
                convertTouchEvent(moveEvent);
                const dx = (moveEvent.clientX - startX) / previewWidth;
                const dy = (moveEvent.clientY - startY) / previewHeight;
                this.state.x = clamp(original.x + dx, 0, 1 - original.width);
                this.state.y = clamp(original.y + dy, 0, 1 - original.height);
                this.updateNode();
            };
            this.bindPointerInteraction(move, () => {
                this.state = stampFrameReferenceAspect(this.state, this.preview);
                this.saveState(true);
            });
        },

        startResize(event, xEdge, yEdge) {
            if (activeRenderSession || (event.button !== undefined && event.button !== 0)) return;
            this.layoutReference = null;
            convertTouchEvent(event);
            event.preventDefault();
            event.stopPropagation();
            const startX = event.clientX;
            const startY = event.clientY;
            const original = Object.assign({}, this.state);
            const previewWidth = Math.max(1, this.preview.width || this.preview.node?.clientWidth || 1);
            const previewHeight = Math.max(1, this.preview.height || this.preview.node?.clientHeight || 1);

            const move = moveEvent => {
                convertTouchEvent(moveEvent);
                const dx = (moveEvent.clientX - startX) / previewWidth;
                const dy = (moveEvent.clientY - startY) / previewHeight;
                const lockSquare = !!(moveEvent.ctrlKey || moveEvent.metaKey);
                const lockCurrentAspect = !lockSquare && (currentSettings.frame_lock_aspect ? !moveEvent.shiftKey : !!moveEvent.shiftKey);
                const fromCenter = !!moveEvent.altKey;
                if (lockSquare || lockCurrentAspect) {
                    const constrained = constrainFrameResize({
                        original,
                        pointerX: (xEdge === 'left' ? original.x : original.x + original.width) + dx,
                        pointerY: (yEdge === 'top' ? original.y : original.y + original.height) + dy,
                        xEdge,
                        yEdge,
                        previewWidth,
                        previewHeight,
                        fromCenter,
                        pixelAspect: lockSquare
                            ? 1
                            : (original.width * previewWidth) / Math.max(0.0001, original.height * previewHeight)
                    });
                    Object.assign(this.state, constrained);
                    this.updateNode();
                    return;
                }
                let left = original.x;
                let top = original.y;
                let right = original.x + original.width;
                let bottom = original.y + original.height;

                if (fromCenter) {
                    const centerX = original.x + original.width / 2;
                    const centerY = original.y + original.height / 2;
                    const widthDelta = (xEdge === 'left' ? -dx : dx) * 2;
                    const heightDelta = (yEdge === 'top' ? -dy : dy) * 2;
                    const width = clamp(
                        original.width + widthDelta,
                        0.05,
                        2 * Math.min(centerX, 1 - centerX)
                    );
                    const height = clamp(
                        original.height + heightDelta,
                        0.05,
                        2 * Math.min(centerY, 1 - centerY)
                    );
                    left = centerX - width / 2;
                    right = centerX + width / 2;
                    top = centerY - height / 2;
                    bottom = centerY + height / 2;
                } else {

                    if (xEdge === 'left') left = clamp(original.x + dx, 0, right - 0.05);
                    if (xEdge === 'right') right = clamp(original.x + original.width + dx, left + 0.05, 1);
                    if (yEdge === 'top') top = clamp(original.y + dy, 0, bottom - 0.05);
                    if (yEdge === 'bottom') bottom = clamp(original.y + original.height + dy, top + 0.05, 1);
                }

                this.state.x = left;
                this.state.y = top;
                this.state.width = right - left;
                this.state.height = bottom - top;
                this.updateNode();
            };
            this.bindPointerInteraction(move, () => {
                this.state = stampFrameReferenceAspect(this.state, this.preview);
                this.saveState(true);
            });
        }
    };

    function getCameraPresetDialogSettings(dialog) {
        const result = dialog?.getFormResult?.() || {};
        currentSettings = normalizeForm({ ...currentSettings, ...result });
        return currentSettings;
    }

    function refreshCameraPresetForms() {
        if (activeDialog?.form) {
            activeDialog.form.form_config = (window.LightManagerUI?.prepareForm || (form => form))(createStudioWorkflowForm(currentSettings));
            activeDialog.form.buildForm?.();
            applyStudioRenderFormLayout(activeDialog);

        }
        activeCameraPresetDialog?.refreshLibrary?.();
    }

    function promptCameraPresetName(options = {}) {
        const preset = options.preset || null;
        const dialog = new Dialog({
            id: options.rename ? 'studio_render_rename_camera_preset' : 'studio_render_create_camera_preset',
            title: options.rename
                ? 'studio_render.dialog.rename_camera_preset'
                : 'studio_render.dialog.create_camera_preset',
            width: 420,
            form: (window.LightManagerUI?.prepareForm || (form => form))({
                name: {
                    type: 'text',
                    label: 'studio_render.field.camera_preset_name',
                    value: preset?.name || ''
                }
            }),
            buttons: ['studio_render.button.save_preset', 'dialog.cancel'],
            onConfirm(form) {
                const name = String(form?.name || '').trim().slice(0, 80);
                if (!name) return false;
                this.hide();
                activeCameraPresetPrompt = null;
                options.onConfirm?.(name);
            },
            onCancel() {
                activeCameraPresetPrompt = null;
                options.onCancel?.();
            }
        });
        activeCameraPresetPrompt = dialog;
        dialog.show();
    }

    function createProjectCameraPreset(name, settings = currentSettings, options = {}) {
        const preset = captureCameraPreset(name, getPreview(), settings, null, options);
        if (!preset) return null;
        const presets = getProjectCameraPresets();
        presets.push(preset);
        if (!saveProjectCameraPresets(presets)) return null;
        currentSettings.camera_preset_id = preset.id;
        saveSettings(currentSettings);
        refreshCameraPresetForms();
        Blockbench.showQuickMessage(translate('studio_render.message.preset_created') + ': ' + preset.name);
        return preset;
    }

    function updateProjectCameraPreset(id, settings = currentSettings) {
        const presets = getProjectCameraPresets();
        const index = presets.findIndex(preset => preset.id === id);
        if (index < 0) return false;
        const captureSettings = normalizeForm({
            ...settings,
            angle_preset: 'view',
            zoom: null
        });
        const updated = captureCameraPreset(
            presets[index].name,
            getPreview(),
            captureSettings,
            presets[index],
            { exact_projection: presets[index].camera?.exact_projection === true }
        );
        if (!updated) return false;
        presets[index] = updated;
        saveProjectCameraPresets(presets);
        currentSettings.camera_preset_id = updated.id;
        saveSettings(currentSettings);
        refreshCameraPresetForms();
        Blockbench.showQuickMessage(translate('studio_render.message.preset_updated') + ': ' + updated.name);
        return true;
    }

    function renameProjectCameraPreset(id, name) {
        const presets = getProjectCameraPresets();
        const preset = presets.find(entry => entry.id === id);
        if (!preset) return false;
        preset.name = name;
        preset.updated_at = Date.now();
        saveProjectCameraPresets(presets);
        currentSettings.camera_preset_id = preset.id;
        saveSettings(currentSettings);
        refreshCameraPresetForms();
        Blockbench.showQuickMessage(translate('studio_render.message.preset_updated') + ': ' + preset.name);
        return true;
    }

    function deleteProjectCameraPreset(id) {
        const presets = getProjectCameraPresets();
        const preset = presets.find(entry => entry.id === id);
        if (!preset) return false;
        const message = translate('studio_render.message.preset_delete_confirm').replace('{name}', preset.name);
        Blockbench.showMessageBox({
            title: translate('studio_render.dialog.camera_presets'),
            message,
            icon: 'delete',
            buttons: ['studio_render.button.delete_preset', 'dialog.cancel'],
            confirm: 0,
            cancel: 1
        }, result => {
            if (result !== 0 && result !== 'studio_render.button.delete_preset') return;
            saveProjectCameraPresets(presets.filter(entry => entry.id !== id));
            if (currentSettings.camera_preset_id === id) currentSettings.camera_preset_id = '';
            saveSettings(currentSettings);
            refreshCameraPresetForms();
            Blockbench.showQuickMessage(translate('studio_render.message.preset_deleted') + ': ' + preset.name);
        });
        return true;
    }

    function roundCameraValue(value) {
        return Math.round(toNumber(value, 0) * 10000) / 10000;
    }

    function roundCameraVector(value, length = 3) {
        return finiteArray(value, length, new Array(length).fill(0)).map(roundCameraValue);
    }

    function getCameraPresetEuler(preset) {
        const quaternion = new THREE.Quaternion().fromArray(preset.camera.quaternion);
        const euler = new THREE.Euler().setFromQuaternion(quaternion, 'YXZ');
        return [euler.x, euler.y, euler.z].map(value =>
            roundCameraValue(THREE.MathUtils.radToDeg(value))
        );
    }

    function getCameraPresetQuaternion(position, target, up = [0, 1, 0]) {
        const camera = new THREE.PerspectiveCamera();
        camera.position.fromArray(position);
        camera.up.fromArray(up);
        camera.lookAt(new THREE.Vector3().fromArray(target));
        return camera.quaternion.toArray();
    }

    function getCameraTargetFromRotation(position, rotation, distance) {
        const euler = new THREE.Euler(
            THREE.MathUtils.degToRad(toNumber(rotation?.[0], 0)),
            THREE.MathUtils.degToRad(toNumber(rotation?.[1], 0)),
            THREE.MathUtils.degToRad(toNumber(rotation?.[2], 0)),
            'YXZ'
        );
        const direction = new THREE.Vector3(0, 0, -1).applyEuler(euler);
        return new THREE.Vector3().fromArray(position)
            .addScaledVector(direction, Math.max(0.0001, toNumber(distance, 16)))
            .toArray();
    }

    function saveEditedCameraPreset(sourcePreset, form) {
        const presets = getProjectCameraPresets();
        const index = presets.findIndex(entry => entry.id === sourcePreset.id);
        const position = roundCameraVector(form.position);
        const up = roundCameraVector(form.up);
        const oldDistance = new THREE.Vector3().fromArray(sourcePreset.camera.position)
            .distanceTo(new THREE.Vector3().fromArray(sourcePreset.camera.target));
        const target = form.rotation_mode === 'rotation'
            ? getCameraTargetFromRotation(position, form.rotation, oldDistance)
            : roundCameraVector(form.target);
        const quaternion = form.rotation_mode === 'rotation'
            ? new THREE.Quaternion().setFromEuler(new THREE.Euler(
                THREE.MathUtils.degToRad(toNumber(form.rotation?.[0], 0)),
                THREE.MathUtils.degToRad(toNumber(form.rotation?.[1], 0)),
                THREE.MathUtils.degToRad(toNumber(form.rotation?.[2], 0)),
                'YXZ'
            )).toArray()
            : getCameraPresetQuaternion(position, target, up);
        const framePosition = finiteArray(form.frame_position, 2, [sourcePreset.frame.x, sourcePreset.frame.y]);
        const frameSize = finiteArray(form.frame_size, 2, [sourcePreset.frame.width, sourcePreset.frame.height]);
        const resolutionPreset = RESOLUTION_PRESETS[form.resolution_preset] ? form.resolution_preset : 'custom';
        const resolution = resolutionPreset === 'custom'
            ? finiteArray(form.resolution, 2, sourcePreset.output.resolution).map(roundDimension)
            : RESOLUTION_PRESETS[resolutionPreset].slice();
        const edited = normalizeCameraPreset({
            ...sourcePreset,
            name: String(form.name || '').trim().slice(0, 80),
            updated_at: Date.now(),
            camera: {
                ...sourcePreset.camera,
                projection: form.projection,
                position,
                quaternion,
                up,
                target,
                exact_projection: !!form.exact_projection,
                near: form.near,
                far: form.far,
                fov: form.fov,
                focus: form.focus,
                film_gauge: form.film_gauge,
                lens_shift_x: form.lens_shift,
                projection_shift_x: form.exact_projection ? toNumber(form.projection_shift?.[0], 0) : null,
                projection_shift_y: form.exact_projection ? toNumber(form.projection_shift?.[1], 0) : null,
                zoom: form.camera_zoom,
                ortho_world_height: form.ortho_height
            },
            frame: {
                ...sourcePreset.frame,
                x: framePosition[0],
                y: framePosition[1],
                width: frameSize[0],
                height: frameSize[1]
            },
            output: {
                ...sourcePreset.output,
                resolution_preset: resolutionPreset,
                resolution,
                output_scale: form.output_scale,
                capture_area: form.capture_area,
                match_frame_ratio: !!form.match_frame_ratio
            }
        });
        if (!edited || !edited.name) return false;
        if (index < 0) {
            presets.push(edited);
        } else {
            presets[index] = edited;
        }
        if (!saveProjectCameraPresets(presets)) return false;
        currentSettings.camera_preset_id = edited.id;
        saveSettings(currentSettings);
        refreshCameraPresetForms();
        Blockbench.showQuickMessage(translate(
            index < 0 ? 'studio_render.message.preset_created' : 'studio_render.message.preset_updated',
            index < 0 ? 'Camera preset created' : 'Camera preset updated'
        ) + ': ' + edited.name);
        return edited;
    }

    function createCameraPresetEditorForm(preset) {
        return {
            name: {
                type: 'text',
                label: 'studio_render.field.camera_preset_name',
                value: preset.name
            },
            projection: {
                type: 'select',
                label: 'dialog.save_angle.projection',
                value: preset.camera.projection,
                options: {
                    perspective: 'dialog.save_angle.projection.perspective',
                    orthographic: 'dialog.save_angle.projection.orthographic'
                }
            },
            divider_camera: '_',
            rotation_mode: {
                type: 'inline_select',
                label: 'studio_render.field.rotation_mode',
                value: 'target',
                options: {
                    target: 'studio_render.option.rotation.target',
                    rotation: 'studio_render.option.rotation.euler'
                }
            },
            position: {
                type: 'vector',
                dimensions: 3,
                label: 'studio_render.field.camera_position',
                value: roundCameraVector(preset.camera.position)
            },
            target: {
                type: 'vector',
                dimensions: 3,
                label: 'studio_render.field.camera_target',
                value: roundCameraVector(preset.camera.target),
                condition: form => form.rotation_mode === 'target'
            },
            rotation: {
                type: 'vector',
                dimensions: 3,
                label: 'studio_render.field.camera_rotation',
                value: getCameraPresetEuler(preset),
                condition: form => form.rotation_mode === 'rotation'
            },
            up: {
                type: 'vector',
                dimensions: 3,
                label: 'studio_render.field.camera_up',
                value: roundCameraVector(preset.camera.up)
            },
            fov: {
                type: 'number',
                label: 'studio_render.field.fov',
                value: roundCameraValue(preset.camera.fov),
                min: 0.01,
                max: 179,
                condition: form => form.projection === 'perspective'
            },
            ortho_height: {
                type: 'number',
                label: 'studio_render.field.ortho_height',
                value: roundCameraValue(preset.camera.ortho_world_height),
                min: 0.0001,
                condition: form => form.projection === 'orthographic'
            },
            near: {
                type: 'number',
                label: 'studio_render.field.near_clip',
                value: roundCameraValue(preset.camera.near),
                min: 0.0001
            },
            far: {
                type: 'number',
                label: 'studio_render.field.far_clip',
                value: roundCameraValue(preset.camera.far),
                min: 0.001
            },
            focus: {
                type: 'number',
                label: 'studio_render.field.focus_distance',
                value: roundCameraValue(preset.camera.focus),
                min: 0.0001,
                condition: form => form.projection === 'perspective'
            },
            film_gauge: {
                type: 'number',
                label: 'studio_render.field.film_gauge',
                value: roundCameraValue(preset.camera.film_gauge),
                min: 0.0001,
                condition: form => form.projection === 'perspective'
            },
            lens_shift: {
                type: 'number',
                label: 'studio_render.field.lens_shift',
                value: roundCameraValue(preset.camera.lens_shift_x),
                condition: form => form.projection === 'perspective'
            },
            camera_zoom: {
                type: 'number',
                label: 'studio_render.field.camera_zoom',
                value: roundCameraValue(preset.camera.zoom),
                min: 0.0001,
                condition: form => form.projection === 'perspective'
            },
            exact_projection: {
                type: 'checkbox',
                label: 'studio_render.field.exact_projection',
                value: preset.camera.exact_projection
            },
            projection_shift: {
                type: 'vector',
                dimensions: 2,
                label: 'studio_render.field.projection_shift',
                value: [
                    toNumber(preset.camera.projection_shift_x, 0),
                    toNumber(preset.camera.projection_shift_y, 0)
                ].map(roundCameraValue),
                condition: form => form.projection === 'perspective' && form.exact_projection
            },
            divider_frame: '_',
            frame_position: {
                type: 'vector',
                dimensions: 2,
                label: 'studio_render.field.frame_position',
                value: [preset.frame.x, preset.frame.y].map(roundCameraValue),
                min: 0,
                max: 1
            },
            frame_size: {
                type: 'vector',
                dimensions: 2,
                label: 'studio_render.field.frame_size',
                value: [preset.frame.width, preset.frame.height].map(roundCameraValue),
                min: 0.001,
                max: 1
            },
            resolution_preset: {
                type: 'select',
                label: 'studio_render.field.resolution_preset',
                value: preset.output.resolution_preset,
                options: {
                    hd: 'studio_render.option.resolution.hd',
                    uhd: 'studio_render.option.resolution.uhd',
                    dci_4k: 'studio_render.option.resolution.dci_4k',
                    square_4k: 'studio_render.option.resolution.square_4k',
                    eight_k: 'studio_render.option.resolution.eight_k',
                    custom: 'studio_render.option.resolution.custom'
                }
            },
            resolution: {
                type: 'vector',
                dimensions: 2,
                label: 'studio_render.field.resolution',
                value: preset.output.resolution.slice(),
                min: 1,
                condition: form => form.resolution_preset === 'custom'
            },
            output_scale: {
                type: 'number',
                label: 'studio_render.field.output_scale',
                value: preset.output.output_scale,
                min: 0.1,
                max: 8,
                step: 0.25
            },
            capture_area: {
                type: 'select',
                label: 'studio_render.field.capture_area',
                value: preset.output.capture_area,
                options: {
                    full: 'studio_render.option.area.full',
                    frame: 'studio_render.option.area.frame'
                }
            },
            match_frame_ratio: {
                type: 'checkbox',
                label: 'studio_render.field.match_frame_ratio',
                value: preset.output.match_frame_ratio,
                condition: form => form.capture_area === 'frame'
            }
        };
    }

    function openCameraPresetEditor(preset = null) {
        const isNew = !preset;
        const source = preset || captureCameraPreset(
            'Camera ' + (getProjectCameraPresets().length + 1),
            getPreview(),
            normalizeForm({ ...currentSettings, angle_preset: 'view', zoom: null }),
            null,
            { exact_projection: true }
        );
        if (!source) return;
        const returnToLibrary = !!activeCameraPresetDialog;
        activeCameraPresetDialog?.closeLibraryMenu?.();
        activeCameraPresetDialog?.hide?.();
        let rotationMode = 'target';
        const editorSource = createCameraPresetEditorForm(source);
        const editorForm = {
            name: editorSource.name,
            _camera_editor_tab: {
                type: FormElement.types.tab_select ? 'tab_select' : getStudioRenderFormUI() ? 'horizontal_select' : 'inline_select',
                presentation:'flat',
                options: getStudioRenderFormUI() ? {
                    camera: {name: 'studio_render.group.camera', icon: 'videocam'},
                    frame: {name: 'studio_render.group.frame', icon: 'lightflow:renderframe'},
                    output: {name: 'studio_render.group.output', icon: 'photo_size_select_large'}
                } : {camera: 'studio_render.group.camera', frame: 'studio_render.group.frame', output: 'studio_render.group.output'},
                value: 'camera', expand: true, allow_empty: false
            }
        };
        const append = (tab, keys, detail = false) => keys.forEach(key => {
            const field = editorSource[key];
            editorForm[key] = {...field, condition: form => form._camera_editor_tab === tab &&
                (!detail || form._camera_editor_detail) && (!field.condition || Condition(field.condition, form))};
        });
        append('camera', ['projection', 'position', 'rotation_mode', 'target', 'rotation', 'fov', 'ortho_height']);
        if (getStudioRenderFormUI()) {
            editorForm.rotation_mode.type = 'horizontal_select';
            editorForm.rotation_mode.options = {
                target: {name: 'studio_render.option.rotation.target', icon: 'gps_fixed'},
                rotation: {name: 'studio_render.option.rotation.euler', icon: 'rotate_right'}
            };
        }
        editorForm._camera_editor_detail = {
            type: 'checkbox', label: 'studio_render.library.camera_details', value: false,
            condition: form => form._camera_editor_tab === 'camera'
        };
        append('camera', ['up', 'near', 'far', 'focus', 'film_gauge', 'lens_shift', 'camera_zoom', 'exact_projection', 'projection_shift'], true);
        editorForm._camera_editor_frame_hint = {
            type: 'info', text: translate('studio_render.library.frame_hint'),
            condition: form => form._camera_editor_tab === 'frame'
        };
        append('frame', ['frame_position', 'frame_size']);
        if (getStudioRenderFormUI()) editorForm._camera_editor_use_frame = makeStudioRenderAction(
            'studio_render.library.use_frame', 'lightflow:renderframe', () => {
                const frame = StudioRenderFrame.getState(getPreview());
                activeCameraPresetEditor?.setFormValues({frame_position: [frame.x, frame.y], frame_size: [frame.width, frame.height]});
            }, {condition: form => form._camera_editor_tab === 'frame'}
        );
        append('output', ['resolution_preset', 'resolution', 'capture_area', 'match_frame_ratio', 'output_scale']);
        const finish = () => {
            activeCameraPresetEditor = null;
            if (returnToLibrary) openCameraPresetManagerDialog();
        };
        const dialog = new Dialog({
            id: isNew ? 'studio_render_create_camera_preset' : 'studio_render_edit_camera_preset',
            title: isNew
                ? 'studio_render.dialog.create_camera_preset'
                : 'studio_render.dialog.edit_camera_preset',
            width: 560,
            form: (window.LightManagerUI?.prepareForm || (form => form))(enhanceStudioRenderForm(editorForm)),
            buttons: ['studio_render.button.save_preset', 'dialog.cancel'],
            onFormChange(form) {
                if (form.rotation_mode === rotationMode) return;
                rotationMode = form.rotation_mode;
                if (rotationMode === 'rotation') {
                    const quaternion = getCameraPresetQuaternion(form.position, form.target, form.up);
                    const euler = new THREE.Euler().setFromQuaternion(
                        new THREE.Quaternion().fromArray(quaternion),
                        'YXZ'
                    );
                    this.setFormValues({
                        rotation: [euler.x, euler.y, euler.z].map(value =>
                            roundCameraValue(THREE.MathUtils.radToDeg(value))
                        )
                    });
                } else {
                    const distance = new THREE.Vector3().fromArray(source.camera.position)
                        .distanceTo(new THREE.Vector3().fromArray(source.camera.target));
                    this.setFormValues({
                        target: getCameraTargetFromRotation(form.position, form.rotation, distance)
                            .map(roundCameraValue)
                    });
                }
            },
            onConfirm(form) {
                if (!String(form?.name || '').trim()) {
                    Blockbench.showQuickMessage(translate('studio_render.library.name_required'));
                    this.object.querySelector('.form_bar_name input')?.focus();
                    return false;
                }
                if (toNumber(form.far, 0) <= toNumber(form.near, 0)) {
                    Blockbench.showQuickMessage(translate('studio_render.message.preset_invalid_clipping'));
                    this.setFormValues({_camera_editor_tab: 'camera', _camera_editor_detail: true});
                    return false;
                }
                const saved = saveEditedCameraPreset(source, form);
                if (!saved) return false;
                this.hide();
                finish();
            },
            onCancel() {
                finish();
            }
        });
        activeCameraPresetEditor = dialog;
        dialog.show();
    }

    function createCameraPresetMenuItems() {
        const presets = getProjectCameraPresets();
        const capturePhysical = () => captureCameraPreset('Camera', getPreview(), StudioRenderFrame.node ? getFrameSettings() : currentSettings, null, {exact_projection:true});
        const adoptView = () => frameWorkflows.get(StudioRenderFrame.stateOwner)?.cameraViewChanged?.(capturePhysical());
        const usePreset = preset => {
            const workflow = frameWorkflows.get(StudioRenderFrame.stateOwner);
            if (!workflow) return applyCameraPreset(preset);
            const preview = getPreview();
            applyCameraPreset(preset, {transient:true});
            const frame = adaptCameraPresetFrame(preset, getStudioPreviewAspect(preview)).frame;
            StudioRenderFrame.state = stampFrameReferenceAspect(frame, preview);
            StudioRenderFrame.updateNode(); StudioRenderFrame.saveState(true);
            adoptView();
        };
        const items = presets.map(preset => ({
            id: 'studio_render_camera_preset_' + preset.id,
            name: preset.name,
            description: preset.name,
            icon: preset.camera.projection === 'orthographic' ? 'videocam' : 'photo_camera',
            children: [
                {name:'studio_render.button.apply_preset',icon:'check',click:()=>usePreset(preset)},
                {name:translate('studio_render.menu.camera.create_physical'),icon:'add_a_photo',
                    condition:()=>!!window.LightflowCinematic?.createCameraFromShot,
                    click:()=>window.LightflowCinematic.createCameraFromShot(preset)},
                '_',
                {
                    icon: 'edit',
                    name: 'studio_render.dialog.edit_camera_preset',
                    click: () => openCameraPresetEditor(preset)
                },
                {
                    icon: 'save',
                    name: 'studio_render.menu.camera_presets.update',
                    click: () => updateProjectCameraPreset(preset.id, currentSettings)
                },
                {
                    icon: 'drive_file_rename_outline',
                    name: 'studio_render.button.rename_preset',
                    click: () => promptCameraPresetName({
                        rename: true,
                        preset,
                        onConfirm: name => renameProjectCameraPreset(preset.id, name)
                    })
                },
                {
                    icon: 'delete',
                    name: 'studio_render.button.delete_preset',
                    click: () => deleteProjectCameraPreset(preset.id)
                }
            ]
        }));
        if (!items.length) {
            items.push({
                name: 'studio_render.menu.camera_presets.empty',
                icon: 'bookmark_border',
                click() {}
            });
        }
        const actions = [
            '_',
            {
                id: 'studio_render_camera_preset_create',
                name: 'studio_render.menu.camera_presets.create',
                icon: 'add_a_photo',
                click: () => openCameraPresetEditor()
            },
            {
                id: 'studio_render_camera_preset_manage',
                name: 'studio_render.menu.camera_presets.manage',
                icon: 'video_settings',
                click: () => openCameraPresetManagerDialog()
            }
        ];
        const physical = window.LightflowCinematic?.document?.cameras || [];
        const cameras = physical.map(camera => ({id:'physical_'+camera.id,name:camera.name,icon:'videocam',click:()=>window.LightflowCinematic.viewCamera(camera.id)}));
        return [
            {id:'studio_camera_presets',name:'studio_render.menu.camera.project',icon:'bookmarks',searchable:presets.length>8,children:items},
            {id:'studio_camera_physical',name:'studio_render.menu.camera.physical',icon:'videocam',searchable:cameras.length>8,
                children:cameras.length?cameras:[{name:'studio_render.menu.camera.no_physical',icon:'videocam_off'}]},
            ...actions,
            {name:translate('studio_render.menu.camera.create_physical'),icon:'add_a_photo',
                condition:()=>!!window.LightflowCinematic?.createCameraFromShot,
                click:()=>window.LightflowCinematic.createCameraFromShot(capturePhysical())}
        ];
    }

    function openCameraPresetMenu(anchor) {
        if (typeof Menu === 'undefined') {
            openCameraPresetManagerDialog();
            return;
        }
        const menu = new Menu(
            'studio_render_camera_presets_menu',
            createCameraPresetMenuItems(),
            { class: 'studio_render_camera_presets_menu' }
        );
        const node = anchor?.currentTarget || anchor?.target || anchor || cameraPresetsAction?.node;
        menu.open(node);
        window.LightManagerUI?.prepareScrollableMenu?.(menu);
    }

    function openStudioRenderSelectorMenu(anchor, id, options, currentValue, onSelect) {
        if (typeof Menu === 'undefined') return;
        const source = typeof options === 'function' ? options() : (options || {});
        const items = Object.entries(source).map(([key, option]) => {
            const normalized = option && typeof option === 'object'
                ? option
                : { name: option || key };
            return {
                id: id + '_' + key,
                name: normalized.name || key,
                icon: normalized.icon || (key === currentValue ? 'radio_button_checked' : 'radio_button_unchecked'),
                color: normalized.color,
                condition: normalized.condition,
                marked: key === currentValue,
                click: event => onSelect(key, event)
            };
        });
        if (!items.length) return;
        new Menu(id, items, { class: 'studio_render_quick_selector_menu' })
            .open(anchor?.currentTarget || anchor?.target || anchor);
    }

    function requireSelectedCameraPreset(settings) {
        const preset = getCameraPresetById(settings.camera_preset_id);
        if (preset) return preset;
        Blockbench.showQuickMessage(translate('studio_render.message.preset_select'));
        return null;
    }

    function handleCameraPresetCommand(index, dialog) {
        const settings = getCameraPresetDialogSettings(dialog);
        if (index === 0) {
            const preset = requireSelectedCameraPreset(settings);
            if (!preset) return;
            activeDialog?.hide?.();
            activeDialog = null;
            activeCameraPresetDialog?.hide?.();
            activeCameraPresetDialog = null;
            applyCameraPreset(preset);
            return;
        }
        if (index === 1) {
            openCameraPresetEditor();
            return;
        }

        const preset = requireSelectedCameraPreset(settings);
        if (!preset) return;
        if (index === 2) {
            openCameraPresetEditor(preset);
        } else if (index === 3) {
            updateProjectCameraPreset(preset.id, settings);
        } else if (index === 4) {
            deleteProjectCameraPreset(preset.id);
        }
    }

    const STUDIO_RENDER_SECTION_META = {
        _camera_presets: { label: 'studio_render.group.camera_presets', icon: 'photo_camera' },
        _camera: { label: 'studio_render.group.camera', icon: 'videocam' },
        _output: { label: 'studio_render.group.output', icon: 'photo_size_select_large' },
        _frame: { label: 'studio_render.group.frame', icon: 'lightflow:renderframe' },
        _look: { label: 'studio_render.group.look', icon: 'palette' },
        _effects: { label: 'studio_render.group.effects', icon: 'auto_awesome' },
        _export: { label: 'studio_render.group.export', icon: 'save_alt' }
    };

    const STUDIO_RENDER_SELECT_ICONS = {
        camera_preset_id: { '': 'center_focus_weak' },
        angle_preset: { view: 'visibility' },
        resolution_preset: {
            hd: 'crop_landscape', uhd: 'photo_size_select_large', dci_4k: 'movie',
            square_4k: 'crop_square', eight_k: 'high_quality', custom: 'tune'
        },
        samples: { 1: 'filter_1', 2: 'filter_2', 3: 'filter_3', 4: 'filter_4', 6: 'filter_6', 8: 'filter_8' },
        tile_size: { auto: 'auto_awesome', 1024: 'grid_4x4', 1536: 'grid_4x4', 2048: 'grid_on', 3072: 'grid_on' },
        capture_area: { full: 'fullscreen', frame: 'lightflow:renderframe' },
        background_mode: { transparent: 'texture', solid: 'format_color_fill' },
        viewport_bloom_quality: { adaptive: 'auto_awesome', performance: 'speed', balanced: 'balance', high: 'high_quality' },
        destination: { preview: 'visibility', save: 'save_alt', clipboard: 'content_copy', texture: 'texture' }
    };

    function getStudioRenderFormUI() {
        const api = window.LightManagerUI;
        const required = ['bar_display', 'combo_slider', 'compact_select', 'horizontal_select', 'custom_checkbox', 'action_button', 'panel_search'];
        return api && required.every(type => api.formElementTypes?.includes(type)) ? api : null;
    }

    function getStudioRenderSelectOptions(key, options) {
        const source = typeof options === 'function' ? options() : (options || {});
        const iconMap = STUDIO_RENDER_SELECT_ICONS[key] || {};
        const fallbackIcon = key === 'camera_preset_id' ? 'photo_camera' : 'tune';
        return Object.fromEntries(Object.entries(source).map(([optionKey, option]) => {
            if (option && typeof option === 'object') {
                return [optionKey, {
                    ...option,
                    name: translate(option.name || optionKey, option.name || optionKey),
                    icon: option.icon || iconMap[optionKey] || fallbackIcon
                }];
            }
            return [optionKey, {
                name: translate(option, option || optionKey),
                icon: iconMap[optionKey] || fallbackIcon
            }];
        }));
    }

    function makeStudioRenderAction(text, icon, click, extra = {}) {
        return {
            type: 'action_button',
            text,
            title: text,
            icon,
            background: 'var(--color-button)',
            click,
            ...extra
        };
    }

    function enhanceStudioRenderForm(form, options = {}) {
        if (!getStudioRenderFormUI()) return form;
        const enhanced = {};

        Object.entries(form).forEach(([key, original]) => {
            const section = STUDIO_RENDER_SECTION_META[key];
            if (section) {
                enhanced[`studio_section${key}`] = {
                    type: 'bar_display',
                    icon: section.icon,
                    value: translate(section.label, section.label),
                    expand: true,
                    color: 'var(--color-text)'
                };
                return;
            }

            if (key === 'camera_preset_tools') {
                if (options.manager) {
                    const definitions = [
                        ['camera_preset_apply', 'studio_render.button.apply_preset', 'check', 0],
                        ['camera_preset_create', 'studio_render.button.create_preset', 'add', 1],
                        ['camera_preset_edit', 'studio_render.dialog.edit_camera_preset', 'edit', 2],
                        ['camera_preset_update', 'studio_render.button.update_preset', 'save', 3],
                        ['camera_preset_delete', 'studio_render.button.delete_preset', 'delete', 4]
                    ];
                    definitions.forEach(([id, text, icon, index]) => {
                        enhanced[id] = makeStudioRenderAction(text, icon, () => original.click(index));
                    });
                } else {
                    enhanced.camera_preset_apply = makeStudioRenderAction(
                        'studio_render.button.apply_preset', 'check', () => original.click(0)
                    );
                    enhanced.camera_preset_manage = makeStudioRenderAction(
                        'studio_render.action.camera_presets', 'video_settings', () => {
                    saveSettings(getCameraPresetDialogSettings(activeDialog));
                    closeActiveDialog();
                            openCameraPresetManagerDialog();
                        }
                    );
                }
                return;
            }

            if (key === 'frame_tools') {
                enhanced.frame_edit = makeStudioRenderAction(
                    'studio_render.button.edit_frame', 'lightflow:renderframe', () => original.click(0)
                );
                enhanced.frame_reset = makeStudioRenderAction(
                    'studio_render.button.reset_frame', 'restart_alt', () => original.click(1)
                );
                return;
            }

            if (!original || typeof original !== 'object') {
                enhanced[key] = original;
                return;
            }

            if (original.type === 'select') {
                const selectOptions = getStudioRenderSelectOptions(key, original.options);
                if (key === 'capture_area' || key === 'background_mode') {
                    enhanced[key] = {
                        ...original,
                        type: 'horizontal_select',
                        options: selectOptions,
                        multi_select: false,
                        allow_empty: false,
                        expand: true
                    };
                } else {
                    enhanced[key] = {
                        ...original,
                        type: 'compact_select',
                        options: selectOptions,
                        show_value_text: true,
                        expand: true
                    };
                }
                return;
            }

            if (original.type === 'checkbox') {
                enhanced[key] = {
                    ...original,
                    type: 'custom_checkbox',
                    layout: 'space_between',
                    icon_on: 'check_box',
                    icon_off: 'check_box_outline_blank',
                    icon_size: '24px',
                    icon_color_on: 'var(--color-accent)',
                    icon_color_off: 'var(--color-subtle_text)'
                };
                return;
            }

            if (original.type === 'range' || key === 'output_scale' || key === 'zoom') {
                const defaultValue = DEFAULT_SETTINGS[key];
                enhanced[key] = {
                    ...original,
                    type: 'combo_slider',
                    inline_toggle: !!original.toggle_enabled,

                    resettable: Number.isFinite(defaultValue),
                    reset_value: Number.isFinite(defaultValue) ? defaultValue : original.value,
                    color: key.startsWith('bloom_') ? 'var(--color-accent)' : undefined
                };
                return;
            }

            enhanced[key] = original;
        });

        return enhanced;
    }

    function applyStudioRenderFormLayout(dialog, manager = false) {
        const api = getStudioRenderFormUI();
        if (!api || !dialog?.form) return;
        const groups = manager
            ? [{
                elements: ['camera_preset_apply', 'camera_preset_create', 'camera_preset_edit', 'camera_preset_update', 'camera_preset_delete'],
                gap: '6px'
            }]
            : [
                { elements: ['frame_edit', 'frame_reset'], gap: '6px' }
            ];
        api.applyFormGroups(dialog.form, groups);
    }

    function openCameraPresetManagerDialog() {
        activeCameraPresetDialog?.closeLibraryMenu?.();
        activeCameraPresetDialog?.hide?.();
        let query = '';
        let libraryMenu = null;
        const closeMenu = () => { if (libraryMenu && Menu.open === libraryMenu) libraryMenu.hide(); libraryMenu = null; };
        const dialog = new Dialog({
            id: 'studio_render_camera_presets',
            title: 'studio_render.dialog.camera_presets',
            width: 560,
            lines: ['<div class="studio_camera_library"><div class="studio_camera_library_tools"></div><ul class="studio_camera_library_list"></ul><div class="studio_camera_library_hint"></div></div>'],
            buttons: ['studio_render.button.apply_preset', 'studio_render.library.edit', 'dialog.close'],
            confirmIndex: 0,
            cancelIndex: 2,
            onConfirm() {
                const preset = getCameraPresetById(currentSettings.camera_preset_id);
                if (!preset || !preset.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) return false;
                closeMenu();
                saveSettings(currentSettings);
                activeCameraPresetDialog = null;
                applyCameraPreset(preset);
            },
            onButton(index) {
                if (index !== 1) return;
                const preset = getCameraPresetById(currentSettings.camera_preset_id);
                if (!preset) return false;
                closeMenu();
                openCameraPresetEditor(preset);
                // The editor owns visibility; keep the library reference for the return path.
                return false;
            },
            onCancel() {
                closeMenu();
                saveSettings(currentSettings);
                activeCameraPresetDialog = null;
            }
        });
        activeCameraPresetDialog = dialog;
        dialog.closeLibraryMenu = closeMenu;
        dialog.show();
        const root = dialog.object.querySelector('.studio_camera_library');
        const tools = root.querySelector('.studio_camera_library_tools');
        const list = root.querySelector('ul');
        const hint = root.querySelector('.studio_camera_library_hint');
        list.id = 'studio_camera_library_list';
        list.setAttribute('aria-label', translate('studio_render.dialog.camera_presets'));
        hint.setAttribute('role', 'status');
        const button = (text, icon, click) => {
            const node = document.createElement('button');
            node.type = 'button'; node.title = text; node.setAttribute('aria-label', text);
            node.append(Blockbench.getIconNode(icon));
            if (text) {const label = document.createElement('span'); label.textContent = text; node.append(label);}
            node.addEventListener('click', click); return node;
        };
        const search = document.createElement('input');
        search.type = 'search'; search.className = 'dark_bordered';
        search.placeholder = translate('studio_render.library.search');
        search.setAttribute('aria-label', search.placeholder);
        search.setAttribute('aria-controls', list.id);
        search.addEventListener('input', () => {query = search.value; dialog.refreshLibrary();});
        search.addEventListener('keydown', event => {
            if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) return;
            event.preventDefault(); event.stopPropagation();
            const rows = [...list.querySelectorAll('[data-camera-id]')];
            if (!rows.length) return;
            const row = rows.find(node => node.dataset.cameraId === currentSettings.camera_preset_id) || rows[0];
            select(row.dataset.cameraId);
            if (event.key === 'Enter') dialog.confirm(); else row.focus();
        });
        tools.append(search, button(translate('studio_render.library.capture'), 'add', () => {
            closeMenu();
            promptCameraPresetName({onConfirm: name => {
                createProjectCameraPreset(name, normalizeForm({...currentSettings, angle_preset: 'view', zoom: null}), {exact_projection: true});
                openCameraPresetManagerDialog();
            }, onCancel: () => openCameraPresetManagerDialog()});
        }));
        const select = id => {
            currentSettings.camera_preset_id = id;
            saveSettings(currentSettings);
            dialog.refreshLibrary(true);
        };
        const rename = preset => promptCameraPresetName({
            rename: true, preset,
            onConfirm: name => {renameProjectCameraPreset(preset.id, name); openCameraPresetManagerDialog();},
            onCancel: () => openCameraPresetManagerDialog()
        });
        dialog.refreshLibrary = (selectionOnly = false) => {
            const focused = list.contains(document.activeElement) ? document.activeElement?.dataset?.cameraId : null;
            const presets = getProjectCameraPresets();
            const filtered = presets.filter(p => p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
            const selected = getCameraPresetById(currentSettings.camera_preset_id);
            const footer = dialog.object.querySelectorAll('.button_bar button');
            [footer[0], footer[1]].forEach(node => {if (node) node.disabled = !selected || !filtered.some(p => p.id === selected.id);});
            if (selectionOnly) {
                list.querySelectorAll('[data-camera-id]').forEach(node => {
                    const checked = node.dataset.cameraId === selected?.id;
                    node.setAttribute('aria-pressed', String(checked)); node.parentElement.classList.toggle('selected', checked);
                });
                return;
            }
            list.replaceChildren();
            hint.textContent = filtered.length + ' / ' + presets.length + ' · ' + translate('studio_render.library.hint');
            hint.hidden = !presets.length;
            if (!filtered.length) {
                const empty = document.createElement('li'); empty.className = 'studio_camera_library_empty';
                empty.append(Blockbench.getIconNode(presets.length ? 'search_off' : 'videocam'));
                const text = document.createElement('p');
                text.textContent = translate(presets.length ? 'studio_render.library.no_match' : 'studio_render.library.empty',
                    presets.length ? 'No matching cameras.' : 'Save a view to return to its camera, frame and output size.');
                empty.append(text); list.append(empty); return;
            }
            filtered.forEach(preset => {
                const row = document.createElement('li');
                const isSelected = preset.id === selected?.id;
                row.classList.toggle('selected', isSelected);
                const main = document.createElement('button'); main.type = 'button'; main.className = 'studio_camera_library_camera';
                main.dataset.cameraId = preset.id; main.setAttribute('aria-pressed', String(isSelected));
                main.append(Blockbench.getIconNode(preset.camera.projection === 'orthographic' ? 'videocam' : 'photo_camera'));
                const info = document.createElement('span');
                const name = document.createElement('strong'); name.textContent = preset.name;
                const summary = document.createElement('small');
                const dimensions = preset.output.resolution_preset === 'custom' ? preset.output.resolution : RESOLUTION_PRESETS[preset.output.resolution_preset] || preset.output.resolution;
                summary.textContent = translate('dialog.save_angle.projection.' + preset.camera.projection, preset.camera.projection) + ' · ' + dimensions.join(' × ');
                info.append(name, summary); main.append(info); main.title = preset.name + '\n' + summary.textContent;
                main.addEventListener('click', () => select(preset.id));
                main.addEventListener('dblclick', () => {select(preset.id); dialog.confirm();});
                main.addEventListener('keydown', event => {
                    const index = filtered.findIndex(p => p.id === preset.id);
                    let next = null;
                    if (event.key === 'ArrowDown') next = filtered[Math.min(index + 1, filtered.length - 1)];
                    if (event.key === 'ArrowUp') next = filtered[Math.max(index - 1, 0)];
                    if (event.key === 'Home') next = filtered[0];
                    if (event.key === 'End') next = filtered[filtered.length - 1];
                    if (next) {event.preventDefault(); event.stopPropagation(); select(next.id); [...list.querySelectorAll('[data-camera-id]')].find(node => node.dataset.cameraId === next.id)?.focus();}
                    if (event.key === 'Enter') {event.preventDefault(); event.stopPropagation(); select(preset.id); dialog.confirm();}
                    if (event.key === 'F2' || event.key === 'Delete') {
                        event.preventDefault(); event.stopPropagation(); select(preset.id);
                        if (event.key === 'F2') rename(preset); else deleteProjectCameraPreset(preset.id);
                    }
                });
                const more = button(translate('studio_render.library.actions'), 'more_horiz', event => {
                    closeMenu(); select(preset.id);
                    libraryMenu = new Menu('studio_render_camera_library_menu', [
                        {name: 'studio_render.dialog.edit_camera_preset', icon: 'edit', click: () => openCameraPresetEditor(preset)},
                        {name: 'studio_render.button.rename_preset', icon: 'drive_file_rename_outline', click: () => rename(preset)},
                        {name: 'studio_render.menu.camera_presets.update', icon: 'save', click: () => updateProjectCameraPreset(preset.id, currentSettings)},
                        {name: 'studio_render.library.duplicate', icon: 'content_copy', click: () => {
                            const copy = normalizeCameraPreset({...preset, id: createCameraPresetId(), name: preset.name + ' ' + translate('studio_render.library.copy'), created_at: Date.now(), updated_at: Date.now()});
                            if (!copy) return;
                            if (!saveProjectCameraPresets([...getProjectCameraPresets(), copy])) return;
                            select(copy.id); dialog.refreshLibrary();
                        }},
                        '_', {name: 'studio_render.button.delete_preset', icon: 'delete', click: () => deleteProjectCameraPreset(preset.id)}
                    ]);
                    libraryMenu.open(event.currentTarget);
                });
                more.className = 'studio_camera_library_more'; more.replaceChildren(Blockbench.getIconNode('more_horiz'));
                row.append(main, more); list.append(row);
            });
            if (focused) [...list.querySelectorAll('[data-camera-id]')].find(node => node.dataset.cameraId === focused)?.focus();
        };
        dialog.refreshLibrary();
    }

    function createDialogForm(settings) {
        return enhanceStudioRenderForm({
            _camera_presets: '_',
            camera_preset_id: {
                type: 'select',
                label: 'studio_render.field.camera_preset',
                value: getCameraPresetById(settings.camera_preset_id) ? settings.camera_preset_id : '',
                options: getCameraPresetOptions
            },
            camera_preset_tools: {
                type: 'buttons',
                buttons: [
                    'studio_render.button.apply_preset',
                    'studio_render.button.create_preset',
                    'studio_render.dialog.edit_camera_preset',
                    'studio_render.button.update_preset',
                    'studio_render.button.delete_preset'
                ],
                click(index) {
                    handleCameraPresetCommand(index, activeDialog);
                }
            },
            _camera: '_',
            angle_preset: {
                type: 'select',
                label: 'studio_render.field.angle',
                value: settings.angle_preset,
                options: getAnglePresetOptions
            },
            zoom: {
                type: 'number',
                label: 'studio_render.field.zoom',
                value: settings.zoom || DEFAULT_ZOOM,
                min: 1,
                max: 200,
                step: 1,
                toggle_enabled: true,
                toggle_default: settings.zoom !== null && settings.zoom !== undefined
            },
            _output: '_',
            resolution_preset: {
                type: 'select',
                label: 'studio_render.field.resolution_preset',
                value: settings.resolution_preset,
                options: {
                    hd: 'studio_render.option.resolution.hd',
                    uhd: 'studio_render.option.resolution.uhd',
                    dci_4k: 'studio_render.option.resolution.dci_4k',
                    square_4k: 'studio_render.option.resolution.square_4k',
                    eight_k: 'studio_render.option.resolution.eight_k',
                    custom: 'studio_render.option.resolution.custom'
                }
            },
            resolution: {
                type: 'vector',
                label: 'studio_render.field.resolution',
                dimensions: 2,
                value: settings.resolution,
                min: 1,
                linked_ratio: false,
                condition: form => form.resolution_preset === 'custom'
            },
            output_scale: {
                type: 'number',
                label: 'studio_render.field.output_scale',
                value: settings.output_scale,
                min: 0.1,
                max: 8,
                step: 0.25,
                condition: form => !!form.show_advanced
            },
            samples: {
                type: 'select',
                label: 'studio_render.field.samples',
                value: settings.samples,
                options: {
                    1: 'studio_render.option.samples.1',
                    2: 'studio_render.option.samples.2',
                    3: 'studio_render.option.samples.3',
                    4: 'studio_render.option.samples.4',
                    6: 'studio_render.option.samples.6',
                    8: 'studio_render.option.samples.8'
                }
            },
            show_advanced: {
                type: 'checkbox',
                label: 'studio_render.field.show_advanced',
                value: settings.show_advanced
            },
            tile_size: {
                type: 'select',
                label: 'studio_render.field.tile_size',
                value: settings.tile_size,
                options: {
                    auto: 'studio_render.option.tile.auto',
                    1024: 'studio_render.option.tile.1024',
                    1536: 'studio_render.option.tile.1536',
                    2048: 'studio_render.option.tile.2048',
                    3072: 'studio_render.option.tile.3072'
                },
                condition: form => !!form.show_advanced
            },
            gpu_status: {
                type: 'buttons',
                label: 'studio_render.field.gpu',
                buttons: [
                    getGpuStatusLabel(
                        getOffscreenPreview()?.renderer ||
                        getPreview()?.renderer
                    )
                ],
                click() {
                    const preview =
                        getOffscreenPreview() ||
                        getPreview();
                    showGpuProfileDetails(preview && preview.renderer);
                },
                condition: form => !!form.show_advanced
            },
            _frame: '_',
            capture_area: {
                type: 'select',
                label: 'studio_render.field.capture_area',
                value: settings.capture_area,
                options: {
                    full: 'studio_render.option.area.full',
                    frame: 'studio_render.option.area.frame'
                }
            },
            match_frame_ratio: {
                type: 'checkbox',
                label: 'studio_render.field.match_frame_ratio',
                value: settings.match_frame_ratio,
                condition: form => form.capture_area === 'frame'
            },
            frame_tools: {
                type: 'buttons',
                buttons: ['studio_render.button.edit_frame', 'studio_render.button.reset_frame'],
                click(index) {
                    const formValues = activeDialog?.getFormResult ? activeDialog.getFormResult() : currentSettings;
                    currentSettings = normalizeForm(formValues);
                    currentSettings.capture_area = 'frame';
                    saveSettings(currentSettings);
                    closeActiveDialog();
                    if (index === 0) {
                        StudioRenderFrame.show(getPreview(), currentSettings);
                    } else {
                        StudioRenderFrame.reset(getPreview(), currentSettings);
                        StudioRenderFrame.show(getPreview(), currentSettings);
                    }
                }
            },
            _look: '_',
            background_mode: {
                type: 'select',
                label: 'studio_render.field.background_mode',
                value: settings.background_mode,
                options: {
                    transparent: 'studio_render.option.background.transparent',
                    solid: 'studio_render.option.background.solid'
                }
            },
            background_color: {
                type: 'color',
                label: 'studio_render.field.background_color',
                value: settings.background_color,
                condition: form => form.background_mode === 'solid'
            },
            shading: {
                type: 'checkbox',
                label: 'studio_render.field.shading',
                value: settings.shading
            },
            show_gizmos: {
                type: 'checkbox',
                label: 'studio_render.field.show_gizmos',
                value: settings.show_gizmos,
                condition: form => !!form.show_advanced
            },
            show_tile_grid: {
                type: 'checkbox',
                label: 'studio_render.field.show_tile_grid',
                value: settings.show_tile_grid,
                condition: form => !!form.show_advanced
            },
            _effects: '_',
            bloom_enabled: {
                type: 'checkbox',
                label: 'studio_render.field.bloom_enabled',
                value: settings.bloom_enabled
            },
            bloom_threshold: {
                type: 'range',
                label: 'studio_render.field.bloom_threshold',
                value: settings.bloom_threshold,
                min: 0,
                max: 4,
                step: 0.01,
                condition: form => !!form.bloom_enabled && !!form.show_advanced
            },
            bloom_soft_knee: {
                type: 'range',
                label: 'studio_render.field.bloom_soft_knee',
                value: settings.bloom_soft_knee,
                min: 0,
                max: 1,
                step: 0.01,
                condition: form => !!form.bloom_enabled && !!form.show_advanced
            },
            bloom_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_strength',
                value: settings.bloom_strength,
                min: 0,
                max: 3,
                step: 0.05,
                condition: form => !!form.bloom_enabled
            },
            bloom_core_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_core_strength',
                value: settings.bloom_core_strength,
                min: 0,
                max: 2,
                step: 0.02,
                condition: form => !!form.bloom_enabled && !!form.show_advanced
            },
            bloom_core_radius: {
                type: 'range',
                label: 'studio_render.field.bloom_core_radius',
                value: settings.bloom_core_radius,
                min: 0.25,
                max: 12,
                step: 0.05,
                condition: form => !!form.bloom_enabled && !!form.show_advanced
            },
            bloom_halo_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_halo_strength',
                value: settings.bloom_halo_strength,
                min: 0,
                max: 2,
                step: 0.02,
                condition: form => !!form.bloom_enabled && !!form.show_advanced
            },
            bloom_radius: {
                type: 'range',
                label: 'studio_render.field.bloom_radius',
                value: settings.bloom_radius,
                min: 1,
                max: 128,
                step: 1,
                condition: form => !!form.bloom_enabled && !!form.show_advanced
            },
            bloom_hdr_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_hdr_strength',
                value: settings.bloom_hdr_strength,
                min: 0,
                max: 4,
                step: 0.05,
                condition: form => !!form.bloom_enabled && !!form.show_advanced
            },
            bloom_emissive_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_emissive_strength',
                value: settings.bloom_emissive_strength,
                min: 0,
                max: 6,
                step: 0.05,
                condition: form => !!form.bloom_enabled
            },
            bloom_occlusion: {
                type: 'checkbox',
                label: 'studio_render.field.bloom_occlusion',
                value: settings.bloom_occlusion,
                condition: form => !!form.bloom_enabled && !!form.show_advanced
            },
            _rendercraft_halo: {type: 'info', text: translate('studio_render.composer.group.rim_halo')},
            rendercraft_halo_radius: {
                type: 'range', label: 'studio_render.field.rendercraft_halo_radius',
                description: 'studio_render.field.rendercraft_halo_radius.desc',
                value: settings.rendercraft_halo_radius, min: 0, max: 8, step: 0.05
            },
            rendercraft_halo_softness: {
                type: 'range', label: 'studio_render.field.rendercraft_halo_softness',
                description: 'studio_render.field.rendercraft_halo_softness.desc',
                value: settings.rendercraft_halo_softness, min: 0.25, max: 4, step: 0.05
            },
            viewport_bloom_enabled: {
                type: 'checkbox',
                label: 'studio_render.field.viewport_bloom_enabled',
                value: settings.viewport_bloom_enabled,
                condition: form => !!form.bloom_enabled
            },
            viewport_bloom_fps: {
                type: 'range',
                label: 'studio_render.field.viewport_bloom_fps',
                description: 'studio_render.field.viewport_bloom_fps.desc',
                value: settings.viewport_bloom_fps,
                min: 0,
                max: 144,
                step: 1,
                condition: form => !!form.bloom_enabled && !!form.viewport_bloom_enabled && !!form.show_advanced
            },
            viewport_bloom_quality: {
                type: 'select',
                label: 'studio_render.field.viewport_bloom_quality',
                value: settings.viewport_bloom_quality,
                options: {
                    adaptive: 'studio_render.option.viewport_bloom.adaptive',
                    performance: 'studio_render.option.viewport_bloom.performance',
                    balanced: 'studio_render.option.viewport_bloom.balanced',
                    high: 'studio_render.option.viewport_bloom.high'
                },
                condition: form => !!form.bloom_enabled && !!form.viewport_bloom_enabled && !!form.show_advanced
            },
            color_grading_enabled: {
                type: 'checkbox',
                label: 'studio_render.field.color_grading_enabled',
                value: settings.color_grading_enabled
            },
            exposure: {
                type: 'range',
                label: 'studio_render.field.exposure',
                value: settings.exposure,
                min: 0.1,
                max: 4,
                step: 0.05,
                condition: form => !!form.color_grading_enabled
            },
            contrast: {
                type: 'range',
                label: 'studio_render.field.contrast',
                value: settings.contrast,
                min: 0,
                max: 3,
                step: 0.05,
                condition: form => !!form.color_grading_enabled
            },
            saturation: {
                type: 'range',
                label: 'studio_render.field.saturation',
                value: settings.saturation,
                min: 0,
                max: 3,
                step: 0.05,
                condition: form => !!form.color_grading_enabled
            },
            temperature: {
                type: 'range',
                label: 'studio_render.field.temperature',
                value: settings.temperature,
                min: -1,
                max: 1,
                step: 0.02,
                condition: form => !!form.color_grading_enabled && !!form.show_advanced
            },
            tint: {
                type: 'range',
                label: 'studio_render.field.tint',
                value: settings.tint,
                min: -1,
                max: 1,
                step: 0.02,
                condition: form => !!form.color_grading_enabled && !!form.show_advanced
            },
            vignette: {
                type: 'range',
                label: 'studio_render.field.vignette',
                value: settings.vignette,
                min: 0,
                max: 1,
                step: 0.02,
                condition: form => !!form.color_grading_enabled
            },
            _export: '_',
            destination: {
                type: 'select',
                label: 'studio_render.field.destination',
                value: settings.destination,
                options: {
                    preview: 'studio_render.option.destination.preview',
                    save: 'studio_render.option.destination.save',
                    clipboard: 'studio_render.option.destination.clipboard',
                    texture: 'studio_render.option.destination.texture'
                }
            },
            file_name: {
                type: 'text',
                label: 'studio_render.field.file_name',
                value: settings.file_name
            }
        });
    }

    function createSceneComposerForm(settings) {
        const environment = window.LightflowEnvironment?.settings || {};
        return {
            _realtime: '_',
            viewport_bloom_enabled: {
                type: 'checkbox',
                label: 'studio_render.field.viewport_bloom_enabled',
                value: settings.viewport_bloom_enabled
            },
            viewport_bloom_fps: {
                type: 'range',
                label: 'studio_render.field.viewport_bloom_fps',
                value: settings.viewport_bloom_fps,
                min: 0,
                max: 144,
                step: 1,
                condition: form => !!form.viewport_bloom_enabled
            },
            viewport_bloom_quality: {
                type: 'select',
                label: 'studio_render.field.viewport_bloom_quality',
                value: settings.viewport_bloom_quality,
                options: {
                    adaptive: 'studio_render.option.viewport_bloom.adaptive',
                    performance: 'studio_render.option.viewport_bloom.performance',
                    balanced: 'studio_render.option.viewport_bloom.balanced',
                    high: 'studio_render.option.viewport_bloom.high'
                },
                condition: form => !!form.viewport_bloom_enabled
            },
            _bloom: '_',
            bloom_enabled: {
                type: 'checkbox',
                label: 'studio_render.field.bloom_enabled',
                value: settings.bloom_enabled
            },
            bloom_threshold: {
                type: 'range',
                label: 'studio_render.field.bloom_threshold',
                value: settings.bloom_threshold,
                min: 0,
                max: 4,
                step: 0.01,
                condition: form => !!form.bloom_enabled
            },
            bloom_soft_knee: {
                type: 'range',
                label: 'studio_render.field.bloom_soft_knee',
                value: settings.bloom_soft_knee,
                min: 0,
                max: 1,
                step: 0.01,
                condition: form => !!form.bloom_enabled
            },
            bloom_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_strength',
                value: settings.bloom_strength,
                min: 0,
                max: 3,
                step: 0.05,
                condition: form => !!form.bloom_enabled
            },
            bloom_core_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_core_strength',
                value: settings.bloom_core_strength,
                min: 0,
                max: 2,
                step: 0.02,
                condition: form => !!form.bloom_enabled
            },
            bloom_core_radius: {
                type: 'range',
                label: 'studio_render.field.bloom_core_radius',
                value: settings.bloom_core_radius,
                min: 0.25,
                max: 12,
                step: 0.05,
                condition: form => !!form.bloom_enabled
            },
            bloom_halo_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_halo_strength',
                value: settings.bloom_halo_strength,
                min: 0,
                max: 2,
                step: 0.02,
                condition: form => !!form.bloom_enabled
            },
            bloom_radius: {
                type: 'range',
                label: 'studio_render.field.bloom_radius',
                value: settings.bloom_radius,
                min: 1,
                max: 128,
                step: 1,
                condition: form => !!form.bloom_enabled
            },
            bloom_hdr_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_hdr_strength',
                value: settings.bloom_hdr_strength,
                min: 0,
                max: 4,
                step: 0.05,
                condition: form => !!form.bloom_enabled
            },
            bloom_emissive_strength: {
                type: 'range',
                label: 'studio_render.field.bloom_emissive_strength',
                value: settings.bloom_emissive_strength,
                min: 0,
                max: 6,
                step: 0.05,
                condition: form => !!form.bloom_enabled
            },
            bloom_occlusion: {
                type: 'checkbox',
                label: 'studio_render.field.bloom_occlusion',
                value: settings.bloom_occlusion,
                condition: form => !!form.bloom_enabled
            },
            _rendercraft_halo: {type: 'info', text: translate('studio_render.composer.group.rim_halo')},
            rendercraft_halo_radius: {
                type: 'range', label: 'studio_render.field.rendercraft_halo_radius',
                description: 'studio_render.field.rendercraft_halo_radius.desc',
                value: settings.rendercraft_halo_radius, min: 0, max: 8, step: 0.05
            },
            rendercraft_halo_softness: {
                type: 'range', label: 'studio_render.field.rendercraft_halo_softness',
                description: 'studio_render.field.rendercraft_halo_softness.desc',
                value: settings.rendercraft_halo_softness, min: 0.25, max: 4, step: 0.05
            },
            _grade: '_',
            color_grading_enabled: {
                type: 'checkbox',
                label: 'studio_render.field.color_grading_enabled',
                value: settings.color_grading_enabled
            },
            exposure: {
                type: 'range',
                label: 'studio_render.field.exposure',
                value: settings.exposure,
                min: 0.1,
                max: 4,
                step: 0.05,
                condition: form => !!form.color_grading_enabled
            },
            contrast: {
                type: 'range',
                label: 'studio_render.field.contrast',
                value: settings.contrast,
                min: 0,
                max: 3,
                step: 0.05,
                condition: form => !!form.color_grading_enabled
            },
            saturation: {
                type: 'range',
                label: 'studio_render.field.saturation',
                value: settings.saturation,
                min: 0,
                max: 3,
                step: 0.05,
                condition: form => !!form.color_grading_enabled
            },
            temperature: {
                type: 'range',
                label: 'studio_render.field.temperature',
                value: settings.temperature,
                min: -1,
                max: 1,
                step: 0.02,
                condition: form => !!form.color_grading_enabled
            },
            tint: {
                type: 'range',
                label: 'studio_render.field.tint',
                value: settings.tint,
                min: -1,
                max: 1,
                step: 0.02,
                condition: form => !!form.color_grading_enabled
            },
            vignette: {
                type: 'range',
                label: 'studio_render.field.vignette',
                value: settings.vignette,
                min: 0,
                max: 1,
                step: 0.02,
                condition: form => !!form.color_grading_enabled
            },
            _environment: '_',
            environment_enabled: {
                type: 'checkbox',
                label: 'lightflow_environment.field.enabled',
                value: environment.enabled !== false,
                condition: () => !!window.LightflowEnvironment
            },
            environment_preset: {
                type: 'select',
                label: 'lightflow_environment.field.preset',
                value: environment.preset || 'vanilla',
                options: {
                    vanilla: 'Minecraft Vanilla',
                    vibrant_visuals: 'Minecraft Vibrant Visuals',
                    rendercraft: 'Rendercraft'
                },
                condition: () => !!window.LightflowEnvironment
            },
            environment_time: {
                type: 'range',
                label: 'lightflow_environment.field.time',
                value: Number(environment.time) || 6000,
                min: 0,
                max: 23999,
                step: 100,
                condition: () => !!window.LightflowEnvironment
            },
            environment_strength: {
                type: 'range',
                label: 'lightflow_environment.field.environment',
                value: Number(environment.environment_strength) || 0.75,
                min: 0,
                max: 4,
                step: 0.05,
                condition: () => !!window.LightflowEnvironment
            }
        };
    }

    function refreshSceneComposerPreviews() {
        const preview = getPreview();
        if (!preview) return;
        patchViewportComposer(preview);
        if (typeof window.LightflowRequestPreviewRender === 'function') {
            window.LightflowRequestPreviewRender({ cause: 'scene_composer_update' });
            return;
        }
        if (sceneComposerRefreshFrame !== null) return;
        const revision = sceneComposerRevision;
        const project = window.Project || null;
        const render = () => {
            sceneComposerRefreshFrame = null;
            if (revision !== sceneComposerRevision || project !== (window.Project || null)) return;
            const activePreview = getPreview();
            activePreview?.render?.();
        };
        if (typeof requestAnimationFrame === 'function') {
            sceneComposerRefreshFrame = requestAnimationFrame(render);
        } else {
            sceneComposerRefreshFrame = 'microtask';
            queueMicrotask(render);
        }
    }

    function beginSceneComposerUndo() {
        if (activeSceneComposerUndo || typeof Undo === 'undefined') return !!activeSceneComposerUndo;
        const aspects = { [SCENE_COMPOSER_UNDO_ASPECT]: true };
        Undo.initEdit(aspects);
        activeSceneComposerUndo = { aspects, changed: false };
        return true;
    }

    function markSceneComposerUndoChanged() {
        if (activeSceneComposerUndo) activeSceneComposerUndo.changed = true;
    }

    function finishSceneComposerUndo() {
        const active = activeSceneComposerUndo;
        if (!active) return false;
        activeSceneComposerUndo = null;
        if (active.changed) Undo.finishEdit(translate('studio_render.undo.edit_composer'), active.aspects);
        else Undo.cancelEdit(false);
        return true;
    }

    function cancelSceneComposerUndo(revert = false) {
        if (!activeSceneComposerUndo) return false;
        activeSceneComposerUndo = null;
        Undo.cancelEdit(!!revert);
        return true;
    }

    function registerSceneComposerUndoHooks() {
        if (sceneComposerUndoHooks || typeof Blockbench === 'undefined') return;
        const createSaveListener = Blockbench.on('create_undo_save', event => {
            if (!event?.aspects?.[SCENE_COMPOSER_UNDO_ASPECT] || !event.save) return;
            event.save[SCENE_COMPOSER_UNDO_ASPECT] = JSON.stringify(currentSettings);
        });
        const loadSaveListener = Blockbench.on('load_undo_save', event => {
            const serialized = event?.save?.[SCENE_COMPOSER_UNDO_ASPECT];
            if (serialized === undefined) return;
            try {
                currentSettings = normalizeForm(Object.assign({}, DEFAULT_SETTINGS, JSON.parse(serialized)));
                saveSettings(currentSettings);
                syncSceneComposerPanel();
                refreshSceneComposerPreviews();
            } catch (error) {
                console.warn('[Studio Render] Could not restore Scene Composer undo state.', error);
            }
        });
        sceneComposerUndoHooks = {
            delete() {
                createSaveListener?.delete?.();
                loadSaveListener?.delete?.();
                sceneComposerUndoHooks = null;
            }
        };
    }

    const SCENE_COMPOSER_PANEL_GROUP_PREFIX = '_composer_group_';
    const SCENE_COMPOSER_PANEL_GROUPS = [
        {
            id: 'preview', label: 'studio_render.composer.group.preview', icon: 'visibility', color: '#75D7FF',
            entries: [
                { subsection: 'studio_render.composer.section.playback', icon: 'speed' },
                'viewport_bloom_enabled', 'viewport_bloom_quality', 'viewport_bloom_fps'
            ]
        },
        {
            id: 'bloom', label: 'studio_render.composer.group.bloom', icon: 'flare', color: '#F58BC4',
            entries: [
                'bloom_enabled',
                { subsection: 'studio_render.composer.section.threshold', icon: 'filter_alt' },
                'bloom_threshold', 'bloom_soft_knee', 'bloom_strength',
                { subsection: 'studio_render.composer.section.core', icon: 'brightness_high' },
                'bloom_core_strength', 'bloom_core_radius',
                { subsection: 'studio_render.composer.section.halo', icon: 'blur_on' },
                'bloom_halo_strength', 'bloom_radius',
                { subsection: 'studio_render.composer.section.sources', icon: 'auto_awesome' },
                'bloom_hdr_strength', 'bloom_emissive_strength', 'bloom_occlusion'
            ]
        },
        {
            id: 'rim_halo', label: 'studio_render.composer.group.rim_halo', icon: 'radio_button_unchecked', color: '#F58BC4',
            entries: ['rendercraft_halo_radius', 'rendercraft_halo_softness']
        },
        {
            id: 'grading', label: 'studio_render.composer.group.grading', icon: 'palette', color: '#C5A6E8',
            entries: [
                'color_grading_enabled',
                { subsection: 'studio_render.composer.section.image', icon: 'tonality' },
                'exposure', 'contrast', 'saturation',
                { subsection: 'studio_render.composer.section.white_balance', icon: 'thermostat' },
                'temperature', 'tint',
                { subsection: 'studio_render.composer.section.finishing', icon: 'center_focus_weak' },
                'vignette'
            ]
        }
    ];

    const SCENE_COMPOSER_ESSENTIAL_ENTRIES = Object.freeze({
        preview: new Set(['viewport_bloom_enabled']),
        rim_halo: new Set(['rendercraft_halo_radius', 'rendercraft_halo_softness']),
        bloom: new Set(['bloom_enabled', 'bloom_threshold', 'bloom_strength', 'bloom_halo_strength', 'bloom_radius']),
        grading: new Set(['color_grading_enabled', 'exposure', 'contrast', 'saturation'])
    });

    function sceneComposerValuesEqual(left, right) {
        if (typeof left === 'boolean' || typeof right === 'boolean') return left === right;
        if (left === '' || right === '' || left === null || right === null) return left === right;
        if (Number.isFinite(Number(left)) && Number.isFinite(Number(right))) {
            return Math.abs(Number(left) - Number(right)) < 1e-6;
        }
        return left === right;
    }

    function getSceneComposerGroupState(group, settings) {
        const keys = group.entries.filter(entry => typeof entry === 'string');
        const modified = keys.some(key => Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key)
            && !sceneComposerValuesEqual(settings[key], DEFAULT_SETTINGS[key]));
        const enabledKey = keys.find(key => /_enabled$/.test(key));
        // Rim Halo has no toggle: a radius of zero actually disables its
        // visible contribution. The group state must reflect that fact.
        const active = group.id === 'rim_halo'
            ? Number(settings.rendercraft_halo_radius) > 0
            : enabledKey ? settings[enabledKey] !== false : true;
        const summaries = {
            preview: `${translate('studio_render.field.viewport_bloom_quality')}: ${settings.viewport_bloom_quality || 'adaptive'}`,
            bloom: `${Number(settings.bloom_strength || 0).toFixed(2)} · Halo ${Number(settings.bloom_halo_strength || 0).toFixed(2)}`,
            rim_halo: `${Number(settings.rendercraft_halo_radius ?? 1).toFixed(2)}× · ${Number(settings.rendercraft_halo_softness ?? 1).toFixed(2)}×`,
            grading: `Exp ${Number(settings.exposure || 0).toFixed(2)} · Sat ${Number(settings.saturation || 0).toFixed(2)}`
        };
        return { modified, active, summary: summaries[group.id] || '' };
    }

    function refreshSceneComposerGroupMetadata() {
        // Group summaries must exist even when a section starts expanded: the
        // user can collapse it later without rebuilding the form.
        for (const group of SCENE_COMPOSER_PANEL_GROUPS) {
            const element = sceneComposerPanel?.form?.form_data?.[SCENE_COMPOSER_PANEL_GROUP_PREFIX + group.id];
            if (!element) continue;
            const state = getSceneComposerGroupState(group, currentSettings);
            element.node?.classList.toggle('light_manager_group_active', state.active);
            if (element.summary_node) {
                element.summary_node.textContent = state.summary;
                element.summary_node.title = state.summary;
                element.summary_node.style.display = element.getValue?.() === false ? '' : 'none';
            }
        }
    }

    function combineSceneComposerPanelCondition(groupKey, groupOpen, originalCondition) {
        return form => {
            const isOpen = form && Object.prototype.hasOwnProperty.call(form, groupKey)
                ? form[groupKey] !== false
                : groupOpen;
            if (!isOpen) return false;
            if (!originalCondition) return true;
            if (typeof Condition === 'function') return Condition(originalCondition, form);
            return typeof originalCondition === 'function' ? !!originalCondition(form) : !!originalCondition;
        };
    }

    function createSceneComposerPanelControl(key, source, groupKey, groupOpen, color) {
        const design = window.LightManagerUI.formDesign;
        const control = {
            ...source,
            default: DEFAULT_SETTINGS[key],
            modified: result => !sceneComposerValuesEqual(result?.[key] ?? source.value, DEFAULT_SETTINGS[key]),
            title: source.description || source.label,
            // A label is already visible; duplicating it as a description adds
            // a meaningless question-mark help icon to every output row.
            description: source.description,
            condition: combineSceneComposerPanelCondition(groupKey, groupOpen, source.condition)
        };
        const originalOnBefore = control.onBefore;
        const originalOnAfter = control.onAfter;
        const withUndo = config => Object.assign(config, {
            onBefore: event => {
                beginSceneComposerUndo();
                originalOnBefore?.(event);
            },
            onAfter: event => {
                try {
                    originalOnAfter?.(event);
                } finally {
                    finishSceneComposerUndo();
                }
            }
        });
        if (control.type === 'select') {
            control.options = getStudioRenderSelectOptions(key, control.options);
            delete control.type;
            return withUndo(design.enum(control));
        }
        if (control.type === 'checkbox') {
            delete control.type;
            return withUndo(design.checkbox({ ...control, icon_size: '22px' }));
        }
        if (control.type === 'range' || control.type === 'number') {
            const defaultValue = Number(DEFAULT_SETTINGS[key]);
            return withUndo({
                ...control,
                type: 'combo_slider',
                color,
                /*full_track: true,*/
                resettable: Number.isFinite(defaultValue),
                reset_value: Number.isFinite(defaultValue) ? defaultValue : control.value
            });
        }
        return withUndo(control);
    }

    function sceneComposerBloomStatusKey(settings) {
        if (!settings.bloom_enabled) return 'studio_render.workflow.bloom_off';
        if (!settings.viewport_bloom_enabled) return 'studio_render.workflow.preview_off';
        return studioBloomHasVisibleContribution(resolveBloomSettings(settings))
            ? 'studio_render.workflow.preview_on' : 'studio_render.workflow.no_contribution';
    }

    function sceneComposerViewportStatus(settings) {
        const bloomKey = sceneComposerBloomStatusKey(settings);
        const suffix = {
            'studio_render.workflow.bloom_off': 'bloom_off',
            'studio_render.workflow.preview_off': 'preview_off',
            'studio_render.workflow.preview_on': 'bloom_on',
            'studio_render.workflow.no_contribution': 'no_contribution'
        }[bloomKey] || 'bloom_off';
        const radius = Number(settings.rendercraft_halo_radius);
        const rim = Number.isFinite(radius) && radius > 0
            ? `${translate('studio_render.composer.status.rim_on')} ${radius.toFixed(2)}×`
            : translate('studio_render.composer.status.rim_off');
        const grading = translate(settings.color_grading_enabled
            ? 'studio_render.composer.status.grading_on'
            : 'studio_render.composer.status.grading_off');
        return `${translate('studio_render.composer.status.' + suffix)} · ${rim} · ${grading}`;
    }

    function createSceneComposerPanelForm(settings) {
        const design = window.LightManagerUI?.formDesign;
        if (!design?.tabs || !design?.search) {
            return {
                viewport_bloom_enabled: {
                    type: 'checkbox', label: 'studio_render.field.viewport_bloom_enabled', value: settings.viewport_bloom_enabled
                },
                bloom_enabled: {
                    type: 'checkbox', label: 'studio_render.field.bloom_enabled', value: settings.bloom_enabled
                },
                bloom_strength: {
                    type: 'range', label: 'studio_render.field.bloom_strength', value: settings.bloom_strength,
                    min: 0, max: 3, step: 0.05, condition: form => !!form.bloom_enabled
                },
                _rim_halo: {type: 'info', text: translate('studio_render.composer.group.rim_halo')},
                rendercraft_halo_radius: {
                    type: 'range', label: 'studio_render.field.rendercraft_halo_radius',
                    description: 'studio_render.field.rendercraft_halo_radius.desc',
                    value: settings.rendercraft_halo_radius, min: 0, max: 8, step: 0.05
                },
                rendercraft_halo_softness: {
                    type: 'range', label: 'studio_render.field.rendercraft_halo_softness',
                    description: 'studio_render.field.rendercraft_halo_softness.desc',
                    value: settings.rendercraft_halo_softness, min: 0.25, max: 4, step: 0.05
                },
                composer_advanced: {
                    type: 'buttons', buttons: ['studio_render.action.open_advanced'], click: openSceneComposerDialog
                }
            };
        }
        const source = createSceneComposerForm(settings);
        const bloomStatusKey = sceneComposerBloomStatusKey(settings);
        const form = {
            _composer_status: {
                type: 'bar_display', value: sceneComposerViewportStatus(settings), search_ignore: true,
                paragraph: true, expand: true,
                color: bloomStatusKey === 'studio_render.workflow.no_contribution'
                    ? 'var(--color-warning)' : 'var(--color-subtle_text)', font_size: '12px'
            },
            _composer_mode: design.tabs({
                value: sceneComposerPanelMode,
                description: 'studio_render.workflow.technical',
                options: {
                    essentials: { name: translate('studio_render.workflow.essentials') },
                    advanced: { name: translate('studio_render.workflow.advanced') }
                }
            }),
            _composer_search: design.search({
                placeholder: 'Find setting', active_label: 'Active only',
                collapse_label: 'Collapse all'
            })
        };

        SCENE_COMPOSER_PANEL_GROUPS.forEach(group => {
            const groupKey = SCENE_COMPOSER_PANEL_GROUP_PREFIX + group.id;
            const groupOpen = sceneComposerPanelGroupsOpen[group.id] !== false;
            const groupState = getSceneComposerGroupState(group, settings);
            form[groupKey] = design.group({
                condition: group.id === 'preview' ? result => !!result.bloom_enabled : undefined,
                label: group.label,
                label_icon: group.icon,
                label_icon_color: group.color,
                value: groupOpen,
                icon_size: '20px',
                icon_color_on: group.color,
                icon_color_off: `color-mix(in srgb, ${group.color} 55%, var(--color-subtle_text))`,
                description: group.label,
                summary: groupState.summary,
                modified: form => group.entries.filter(entry => typeof entry === 'string').some(key => (
                    Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key) &&
                    !sceneComposerValuesEqual(
                        form && Object.prototype.hasOwnProperty.call(form, key) ? form[key] : settings[key],
                        DEFAULT_SETTINGS[key]
                    )
                )),
                modified_label: 'Contains modified settings',
                modified_color: group.color,
                active: groupState.active
            });
            let subsectionIndex = 0;
            group.entries.forEach(entry => {
                if (entry && typeof entry === 'object' && entry.subsection) {
                    const subsectionKey = `_composer_subsection_${group.id}_${subsectionIndex++}`;
                    form[subsectionKey] = design.subsection({
                        panel_category_visible: sceneComposerPanelMode !== 'essentials',
                        value: translate(entry.subsection, entry.subsection),
                        icon: entry.icon,
                        icon_color: group.color,
                        separator_color: `color-mix(in srgb, ${group.color} 58%, var(--color-border))`,
                        border_left: `1px solid color-mix(in srgb, ${group.color} 72%, var(--color-border))`,
                        background: `color-mix(in srgb, ${group.color} 4%, transparent)`,
                        margin_left: '4px',
                        margin_right: '4px',
                        // Subheadings are presentation, not editable settings.
                        // Do not leave orphaned headings when their effect is
                        // switched off (verified in native Blockbench 5.2.2).
                        condition: result => combineSceneComposerPanelCondition(groupKey, groupOpen)(result)
                            && (group.id !== 'preview' && group.id !== 'bloom' || !!result.bloom_enabled)
                            && (group.id !== 'grading' || !!result.color_grading_enabled)
                    });
                    return;
                }
                if (source[entry]) {
                    form[entry] = createSceneComposerPanelControl(entry, source[entry], groupKey, groupOpen, group.color);
                    if (group.id === 'preview') {
                        const condition = form[entry].condition;
                        form[entry].condition = result => !!result.bloom_enabled && (!condition || Condition(condition, result));
                    }
                    form[entry].panel_category_visible = sceneComposerPanelMode !== 'essentials' || !!SCENE_COMPOSER_ESSENTIAL_ENTRIES[group.id]?.has(entry);
                }
            });
        });
        return form;
    }

    function syncSceneComposerPanel() {
        if (!sceneComposerPanel?.form || syncingSceneComposerPanel) return;
        syncingSceneComposerPanel = true;
        const scrollContainer = sceneComposerPanel.node?.querySelector?.('.form');
        const scrollTop = scrollContainer?.scrollTop || 0;
        sceneComposerPanel.form.form_config = (window.LightManagerUI?.prepareForm || (form => form))(createSceneComposerPanelForm(currentSettings));
        sceneComposerPanel.form.buildForm();
        refreshSceneComposerGroupMetadata();
        const nextScrollContainer = sceneComposerPanel.node?.querySelector?.('.form');
        if (nextScrollContainer) nextScrollContainer.scrollTop = scrollTop;
        syncingSceneComposerPanel = false;
    }

    function establishSceneComposerPanelAttachment() {
        if (window.LightManagerUI?.workspace && sceneComposerPanel) {
            sceneComposerAttachmentEstablished = true;
            return window.LightManagerUI.workspace.register(sceneComposerPanel);
        }
        if (sceneComposerAttachmentEstablished || !sceneComposerPanel) return false;
        const overridesPanel = window.Panels?.material_properties;
        if (!overridesPanel) return false;
        if (sceneComposerPanel.getHostPanel?.() !== overridesPanel) {
            overridesPanel.attachPanel(sceneComposerPanel, 2);
        } else {
            overridesPanel.update?.();
        }
        sceneComposerAttachmentEstablished = true;
        return true;
    }

    function applySceneComposerForm(form, persist) {
        const previousSettings = JSON.stringify(currentSettings);
        const next = Object.assign({}, currentSettings, form || {});
        delete next.environment_enabled;
        delete next.environment_preset;
        delete next.environment_time;
        delete next.environment_strength;
        currentSettings = normalizeForm(next);
        if (previousSettings !== JSON.stringify(currentSettings)) markSceneComposerUndoChanged();
        if (persist) saveSettings(currentSettings);

        if (window.LightflowEnvironment && form) {
            const environmentSettings = {};
            let appliedEnvironmentPreset = false;
            if (Object.prototype.hasOwnProperty.call(form, 'environment_enabled')) environmentSettings.enabled = form.environment_enabled;
            const requestedEnvironmentPreset = Object.prototype.hasOwnProperty.call(form, 'environment_preset')
                ? form.environment_preset
                : null;
            const currentEnvironmentPreset = window.LightflowEnvironment.settings?.preset;
            if (
                requestedEnvironmentPreset &&
                requestedEnvironmentPreset !== currentEnvironmentPreset &&
                typeof window.LightflowEnvironment.applyPreset === 'function'
            ) {
                window.LightflowEnvironment.applyPreset(requestedEnvironmentPreset, {
                    cause: 'scene_composer_preset',
                    render: false,
                    forceShadow: false,
                    syncPanel: true
                });
                appliedEnvironmentPreset = true;
            } else if (requestedEnvironmentPreset) {
                environmentSettings.preset = requestedEnvironmentPreset;
            }
            if (Object.prototype.hasOwnProperty.call(form, 'environment_time')) environmentSettings.time = form.environment_time;
            if (!appliedEnvironmentPreset && Object.prototype.hasOwnProperty.call(form, 'environment_strength')) {
                environmentSettings.environment_strength = form.environment_strength;
            }
            if (Object.keys(environmentSettings).length) {
                window.LightflowEnvironment.setSettings(environmentSettings, {
                    cause: 'scene_composer',
                    render: false,
                    forceShadow: false
                });
            }
            if (appliedEnvironmentPreset && activeComposerDialog?.form) {
                syncingSceneComposerDialog = true;
                try {
                    activeComposerDialog.form.form_config = (window.LightManagerUI?.prepareForm || (form => form))(createSceneComposerForm(currentSettings));
                    activeComposerDialog.form.buildForm();
                } finally {
                    syncingSceneComposerDialog = false;
                }
            }
        }

        refreshSceneComposerPreviews();
    }

    function openSceneComposerDialog() {
        currentSettings = loadSettings();
        const initialEnvironment = window.LightflowEnvironment?.settings || null;
        beginSceneComposerUndo();
        activeComposerDialog = new Dialog('lightflow_scene_composer_dialog', {
            title: 'studio_render.action.scene_composer',
            width: 680,
            form: (window.LightManagerUI?.prepareForm || (form => form))(createSceneComposerForm(currentSettings)),
            onFormChange(form) {
                if (syncingSceneComposerDialog) return;
                applySceneComposerForm(form, false);
            },
            onConfirm(form) {
                applySceneComposerForm(form, true);
                finishSceneComposerUndo();
                activeComposerDialog = null;
            },
            onCancel() {
                currentSettings = loadSettings();
                if (initialEnvironment && window.LightflowEnvironment) {
                    window.LightflowEnvironment.setSettings(initialEnvironment, {
                        cause: 'scene_composer_cancel',
                        render: false,
                        forceShadow: true
                    });
                }
                refreshSceneComposerPreviews();
                cancelSceneComposerUndo(false);
                activeComposerDialog = null;
            }
        });
        activeComposerDialog.show();
    }

    let studioWorkflowTab = 'output';
    function studioOutputSummary(settings) {
        const normalized = normalizeFrameForm(settings, settings);
        const rect = normalized.capture_area === 'frame' && !getAnglePreset(normalized.angle_preset)
            ? (StudioRenderFrame.preview === getPreview() && StudioRenderFrame.node
                ? StudioRenderFrame.getPixelRect() : getFrameRectForPreview(getPreview(), normalized)) : null;
        const size = computeOutputSize(normalized, rect);
        return `${size.width} × ${size.height} px · ${translate('studio_render.option.background.' + settings.background_mode, settings.background_mode)} · ${translate('studio_render.option.samples.' + (settings.samples || 1), settings.samples || 1)}`;
    }
    function createStudioWorkflowForm(settings) {
        const source = createDialogForm(settings);
        // Reuse the capture bindings; disclosure belongs to each task, not a
        // global switch that reveals unrelated technical settings at once.
        const form = {
            _studio_workflow_tab: {
                type: FormElement.types.tab_select ? 'tab_select' : FormElement.types.horizontal_select ? 'horizontal_select' : 'select',
                presentation:'flat',
                label: false, value: studioWorkflowTab,
                options: FormElement.types.horizontal_select
                    ? {camera: {name: 'studio_render.workflow.camera', icon: 'lightflow:renderframe'}, output: {name: 'studio_render.workflow.output', icon: 'photo_size_select_large'}, image: {name: 'studio_render.workflow.image', icon: 'auto_fix_high'}}
                    : {camera: 'studio_render.workflow.camera', output: 'studio_render.workflow.output', image: 'studio_render.workflow.image'}
            },
            _studio_summary: {type: 'info', text: studioOutputSummary(settings)}
        };
        const inTab = (result, tab) => (result._studio_workflow_tab || studioWorkflowTab) === tab;
        const add = (tab, keys, detail, extraCondition) => keys.forEach(key => {
            const original = source[key];
            if (!original) return;
            form[key] = {...original, condition: result => inTab(result, tab) && (!extraCondition || extraCondition(result)) &&
                (!original.condition || Condition(original.condition, {...result, show_advanced: detail ? !!result[detail] : true}))};
            if (key === 'camera_preset_apply') form[key].condition = result => inTab(result, tab) && !!getCameraPresetById(result.camera_preset_id);
            if (key === 'file_name') form[key].condition = result => inTab(result, tab) && result.destination !== 'clipboard';
        });
        const section = (tab, id, title, icon, condition) => {
            form['_studio_' + id] = {type: 'bar_display', value: translate(title, title), icon, expand: true,
                condition: result => inTab(result, tab) && (!condition || condition(result))};
        };
        const detail = (tab, id, title, condition) => {
            form[id] = {...source.show_advanced, label: title, value: !!settings.show_advanced,
                condition: result => inTab(result, tab) && (!condition || condition(result))};
        };
        section('output', 'size', 'studio_render.group.output', 'photo_size_select_large');
        add('output', ['resolution_preset', 'resolution', 'samples']);
        form.samples.label = 'studio_render.workflow.quality';
        for (const [value, title] of [['1','draft'], ['4','standard'], ['8','high']]) {
            const name = 'studio_render.workflow.' + title;
            form.samples.options[value] = {name: translate(name, title), icon: value === '1' ? 'speed' : value === '4' ? 'photo' : 'high_quality'};
        }
        form._studio_size_hint = {type: 'info', text: translate('studio_render.workflow.size_hint'), condition: result => inTab(result, 'output') && result.capture_area === 'frame' && result.match_frame_ratio};
        section('output', 'background', 'studio_render.field.background_mode', 'wallpaper');
        add('output', ['background_mode', 'background_color']);
        section('output', 'destination', 'studio_render.group.export', 'output');
        add('output', ['destination', 'file_name']);
        detail('output', '_studio_output_detail', 'studio_render.workflow.more_output');
        section('output', 'technical', 'studio_render.workflow.technical', 'tune', result => result._studio_output_detail);
        add('output', ['output_scale', 'tile_size', 'gpu_status', 'show_gizmos', 'show_tile_grid'], '_studio_output_detail');

        section('camera', 'camera', 'studio_render.group.camera', 'videocam');
        add('camera', ['angle_preset', 'zoom']);
        section('camera', 'frame', 'studio_render.group.frame', 'lightflow:renderframe');
        add('camera', ['capture_area']);
        add('camera', ['frame_edit', 'frame_reset'], null, result => result.capture_area === 'frame');
        form._studio_frame_hint = {type: 'info', text: translate('studio_render.workflow.frame_hint'), condition: result => inTab(result, 'camera') && result.capture_area === 'frame'};
        section('camera', 'presets', 'studio_render.group.camera_presets', 'bookmark_border');
        add('camera', ['camera_preset_id', 'camera_preset_manage']);

        add('image', ['shading']);
        add('image', ['bloom_enabled', 'bloom_strength', 'bloom_emissive_strength']);
        detail('image', '_studio_bloom_detail', 'studio_render.workflow.more_bloom', result => result.bloom_enabled);
        add('image', ['bloom_threshold', 'bloom_soft_knee', 'bloom_core_strength', 'bloom_core_radius', 'bloom_halo_strength', 'bloom_radius', 'bloom_hdr_strength', 'bloom_occlusion'], '_studio_bloom_detail');
        section('image', 'rim_halo', 'studio_render.composer.group.rim_halo', 'radio_button_unchecked');
        add('image', ['rendercraft_halo_radius', 'rendercraft_halo_softness']);
        add('image', ['color_grading_enabled', 'exposure', 'contrast', 'saturation', 'vignette']);
        form.color_grading_enabled.label = 'studio_render.workflow.grading';
        detail('image', '_studio_color_detail', 'studio_render.workflow.more_color', result => result.color_grading_enabled);
        add('image', ['temperature', 'tint'], '_studio_color_detail');
        section('image', 'preview', 'studio_render.workflow.preview_group', 'visibility', result => result.bloom_enabled);
        add('image', ['viewport_bloom_enabled']);
        form._studio_bloom_status = {type: 'info', text: translate('studio_render.workflow.preview_off'), condition: result => inTab(result, 'image') && result.bloom_enabled && !result.viewport_bloom_enabled};
        detail('image', '_studio_preview_detail', 'studio_render.workflow.technical', result => result.bloom_enabled && result.viewport_bloom_enabled);
        add('image', ['viewport_bloom_fps', 'viewport_bloom_quality'], '_studio_preview_detail');
        if (form.exposure.type === 'combo_slider') form.exposure.marks = [{value: .5, label: '½'}, {value: 1, icon: 'brightness_6', title: '1×'}, {value: 2, label: '2×'}];
        return form;
    }

    function openStudioRenderDialog(tab) {
        if (activeRenderSession) return;
        if (['camera', 'output', 'image'].includes(tab)) studioWorkflowTab = tab;
        activeDialog?.hide?.();
        currentSettings = loadSettings();
        const initialFrame = StudioRenderFrame.state ? {...StudioRenderFrame.state} : null;
        activeDialog = new Dialog({
            id: 'studio_render',
            title: 'studio_render.dialog.title',
            width: 600,
            form: (window.LightManagerUI?.prepareForm || (form => form))(createStudioWorkflowForm(currentSettings)),
            buttons: ['studio_render.button.render', 'studio_render.workflow.save', 'dialog.cancel'],
            confirmIndex: 0, cancelIndex: 2,
            onFormChange(form) {
                if (['camera', 'output', 'image'].includes(form._studio_workflow_tab)) studioWorkflowTab = form._studio_workflow_tab;
                if (form.camera_preset_id && form.camera_preset_id !== currentSettings.camera_preset_id) {
                    applyCameraPreset(form.camera_preset_id);
                    for (const [key,value] of Object.entries(currentSettings)) this.form.form_data[key]?.setValue?.(value, false);
                    this.form.setToggles?.({zoom:false}, false);
                    this.form.form_data.zoom?.syncInlineToggle?.();
                    form = {...form,...currentSettings};
                }
                const next = normalizeFrameForm({...currentSettings, ...form});
                this.form.form_data.resolution?.setValue(next.resolution, false);
                currentSettings = next;
                const summary = this.form?.form_data?._studio_summary?.bar?.querySelector('.small_text');
                if (summary) summary.textContent = studioOutputSummary(next);
                StudioRenderFrame.updateNode();
                refreshSceneComposerPreviews();
            },
            onConfirm(form) {
                const settings = normalizeFrameForm({...currentSettings, ...form});
                saveSettings(settings);
                if (StudioRenderFrame.node) StudioRenderFrame.saveState(true);
                this.hide();
                activeDialog = null;
                renderWithSettings(settings);
            },
            onButton(index) {
                if (index !== 1) return;
                saveSettings(normalizeFrameForm({...currentSettings, ...this.getFormResult()}));
                if (StudioRenderFrame.node) StudioRenderFrame.saveState(true);
                StudioRenderFrame.updateNode(); refreshSceneComposerPreviews();
                activeDialog = null;
            },
            onCancel() {
                currentSettings = loadSettings();
                if (initialFrame && StudioRenderFrame.node) StudioRenderFrame.state = initialFrame;
                StudioRenderFrame.updateNode();
                refreshSceneComposerPreviews();
                activeDialog = null;
            }
        });
        activeDialog.show();
        applyStudioRenderFormLayout(activeDialog);
        const zoomToggle = activeDialog.object?.querySelector('#zoom_toggle');
        if (zoomToggle) zoomToggle.setAttribute('aria-label', translate('studio_render.field.zoom'));

    }

    function addStyles() {
        const palette = Array.isArray(globalThis.markerColors) ? globalThis.markerColors : [];
        const previewColor = palette[0]?.pastel || '#A2EBFF';
        const bloomColor = palette[8]?.pastel || '#FFA5D5';
        stylesheet = Blockbench.addCSS(`
            #studio_render_camera_presets,
            #studio_render_create_camera_preset,
            #studio_render_edit_camera_preset { max-width: calc(100vw - 32px); }
            #studio_render_create_camera_preset:has(.form_bar__camera_editor_tab) .dialog_content,
            #studio_render_edit_camera_preset .dialog_content { height: min(320px, calc(100vh - 190px)); overflow-y: auto; scrollbar-gutter: stable; }
            #studio_render_create_camera_preset .form_bar__camera_editor_tab,
            #studio_render_edit_camera_preset .form_bar__camera_editor_tab { position: sticky; top: 0; z-index: 2; background: var(--color-ui); padding-block: 4px; }
            #studio_render_create_camera_preset .horizontal_select_button,
            #studio_render_edit_camera_preset .horizontal_select_button { min-height: 30px; }
            #studio_render_create_camera_preset .form,
            #studio_render_edit_camera_preset .form { --max_label_width: 128px !important; }
            #studio_render_create_camera_preset .form_bar > .name_space_left,
            #studio_render_edit_camera_preset .form_bar > .name_space_left { width: 120px; flex: 0 0 120px; white-space: normal; overflow-wrap: anywhere; }
            #studio_render_create_camera_preset .form_bar > .half,
            #studio_render_edit_camera_preset .form_bar > .half { width: auto; flex: 1 1 0; min-width: 0; }
            #studio_render_create_camera_preset .compact_dropdown_select,
            #studio_render_edit_camera_preset .compact_dropdown_select { min-width: 0; }
            #studio_render_create_camera_preset .form_bar:has(.compact_dropdown_select) > div > span,
            #studio_render_edit_camera_preset .form_bar:has(.compact_dropdown_select) > div > span { flex: 0 0 120px; white-space: normal !important; line-height: 1.25; }
            #studio_render_create_camera_preset .form_bar__camera_editor_detail,
            #studio_render_edit_camera_preset .form_bar__camera_editor_detail { margin-top: 10px; border-top: 1px solid var(--color-border); }
            .studio_camera_library_tools { display: flex; gap: 8px; margin-bottom: 10px; }
            .studio_camera_library_tools input { min-width: 0; flex: 1; height: 32px; }
            .studio_camera_library button { display: flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; min-width: 0; margin: 0; }
            .studio_camera_library_tools button { flex-shrink: 0; }
            .studio_camera_library_list { list-style: none; padding: 0; margin: 0; height: min(240px, calc(100vh - 285px)); overflow-y: auto; background: var(--color-back); border: 1px solid var(--color-border); border-radius: 3px; }
            .studio_camera_library_list li { display: flex; align-items: center; gap: 4px; padding: 4px; border-bottom: 1px solid var(--color-border); }
            .studio_camera_library_list li:last-child { border-bottom: 0; }
            .studio_camera_library_list li.selected { background: var(--color-selected); }
            .studio_camera_library button,
            .studio_camera_library .studio_camera_library_camera,
            .studio_camera_library .studio_camera_library_more {
                box-shadow: none !important;
            }
            .studio_camera_library_list button { background: transparent; color: var(--color-text); border: 0; }
            .studio_camera_library_list .studio_camera_library_camera { flex: 1; min-width: 0; justify-content: flex-start; padding: 4px 8px; text-align: left; gap: 10px; }
            .studio_camera_library_camera > span { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
            .studio_camera_library_camera strong { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .studio_camera_library_camera small { color: var(--color-subtle_text); font-size: 12px; }
            .studio_camera_library_camera > .icon { flex-shrink: 0; }
            .studio_camera_library_list .studio_camera_library_more { width: 32px; flex: 0 0 32px; background: var(--color-button); border-radius: 3px; }
            .studio_camera_library_list button:hover { background: var(--color-button); }
            .studio_camera_library button:focus-visible { outline: 2px solid var(--lf-focus-color, var(--color-text)); outline-offset: -2px; }
            .studio_camera_library_list .studio_camera_library_empty { border: 0; flex-direction: column; justify-content: center; height: 100%; padding: 24px; text-align: center; color: var(--color-subtle_text); }
            .studio_camera_library_empty p { max-width: 320px; line-height: 1.5; }
            .studio_camera_library_hint { color: var(--color-subtle_text); font-size: 12px; padding-top: 8px; }
            #studio_render_camera_presets .button_bar { display: flex; gap: 6px; flex-wrap: wrap; }
            #studio_render_camera_presets .button_bar button { min-width: 0; min-height: 32px; }
            #studio_render_camera_presets .button_bar .confirm_btn { background: var(--color-accent); color: var(--color-accent_text); }
            #studio_render_camera_presets button:disabled { opacity: .45; cursor: default; }
            #studio_render_camera_presets {container-type:inline-size;container-name:lightflow-camera-library;}
            @container lightflow-camera-library (max-width: 540px) {
                .studio_camera_library_tools { flex-wrap: wrap; }
                .studio_camera_library_tools input { flex-basis: 100%; }
                #studio_render_camera_presets .button_bar button { padding-inline: 8px; flex: 1; }
            }
            .lightflow_render_progress {
                --lf-progress-radius: 12px; --lf-progress-padding: 4px; --lf-progress-border: 1px;
                position: absolute; left: 12px; bottom: 12px; z-index: 35;
                display: flex; align-items: center; gap: 12px; box-sizing: border-box; max-width: calc(100% - 24px);
                padding: var(--lf-progress-padding); border: var(--lf-progress-border) solid var(--color-border); border-radius: var(--lf-progress-radius);
                background: var(--color-ui); color: var(--color-text); font-size: 13px;
            }
            .lightflow_render_progress span { min-width: 0; padding-inline-start: 4px; overflow-wrap: anywhere; }
            .lightflow_render_progress button { min-height: 28px; flex-shrink: 0; border-radius: max(0px, calc(var(--lf-progress-radius) - var(--lf-progress-padding) - var(--lf-progress-border))); }
            #studio_render .form_bar__studio_workflow_tab { position: sticky; top: 0; z-index: 2; background: var(--color-ui); }
            #studio_render .dialog_content {
                scrollbar-gutter: stable;
                height: min(460px, calc(100vh - 190px));
                overflow-y: auto;
            }
            #studio_render { max-width: calc(100vw - 32px); container-type:inline-size; container-name:lightflow-studio; }
            #studio_render .form { --max_label_width: 138px !important; }
            #studio_render .form_bar[form_type] > .name_space_left { width: 130px; flex: 0 0 130px; overflow-wrap: anywhere; }
            #studio_render .form_bar[form_type] > .half { width: auto; flex: 1 1 0; min-width: 0; }
            #studio_render .form_bar[form_type] { padding-inline: 4px; }
            #studio_render .form_bar:has(.compact_dropdown_select) > div > span { flex: 0 0 130px; white-space: normal !important; line-height: 1.25; }
            #studio_render [class*="form_bar__studio_"][class*="hint"] .small_text { font-size: 12px; line-height: 1.4; color: var(--color-subtle_text); }
            #studio_render .form_bar_bloom_enabled,
            #studio_render .form_bar_color_grading_enabled { margin: 10px 0 3px; border-bottom: 1px solid var(--color-border); }
            #studio_render .form_bar_bloom_enabled .custom_checkbox span,
            #studio_render .form_bar_color_grading_enabled .custom_checkbox span { font-weight: 600; color: var(--color-text); }
            #studio_render [class*="form_bar__studio_"] .bar_display {
                padding: 0; min-height: 30px; justify-content: flex-start;
                color: var(--color-text); font-weight: 600; gap: 8px;
            }
            #studio_render [class*="form_bar__studio_"]:has(.bar_display) {
                margin: 10px 0 3px; padding: 0 !important;
                border-bottom: 1px solid var(--color-border);
            }
            #studio_render .form_bar__studio_summary .small_text { color: var(--color-text); font-variant-numeric: tabular-nums; }
            #studio_render .form_bar__studio_summary { padding: 8px 0 6px; }
            #studio_render .form_bar__studio_output_detail,
            #studio_render .form_bar__studio_bloom_detail,
            #studio_render .form_bar__studio_color_detail,
            #studio_render .form_bar__studio_preview_detail {
                margin-top: 6px; border-top: 1px solid var(--color-border);
            }
            #studio_render .form_bar__studio_workflow_tab .horizontal_select_button { min-height: 30px; }
            #studio_render .light_manager_combo_slider { min-width: 0; }
            #studio_render .button_bar .confirm_btn { background: var(--color-accent); color: var(--color-accent_text); }
            #studio_render .button_bar button { min-height: 30px; }
            @container lightflow-studio (max-width: 650px) {
                #studio_render .form { --max_label_width: 100px !important; }
                #studio_render .button_bar { gap: 4px; }
                #studio_render .button_bar button { min-width: 0; padding-inline: 8px; }
            }
            #studio_render .form_bar_studio_section_camera_presets,
            #studio_render .form_bar_studio_section_camera,
            #studio_render .form_bar_studio_section_output,
            #studio_render .form_bar_studio_section_frame,
            #studio_render .form_bar_studio_section_look,
            #studio_render .form_bar_studio_section_effects,
            #studio_render .form_bar_studio_section_export,
            #studio_render_camera_presets .form_bar_studio_section_camera_presets {
                min-height: 34px;
                margin: 12px 0 5px;
                padding: 0 !important;
                border-left: 3px solid ${previewColor};
                border-bottom: 1px solid var(--color-border);
                background: color-mix(in srgb, var(--color-back) 78%, transparent) !important;
            }
            #studio_render .form_bar_studio_section_camera_presets,
            #studio_render_camera_presets .form_bar_studio_section_camera_presets {
                margin-top: 0;
            }
            #studio_render .form_bar_studio_section_effects {
                border-left-color: ${bloomColor};
            }
            #studio_render [class*="form_bar_studio_section_"] .bar_display,
            #studio_render_camera_presets [class*="form_bar_studio_section_"] .bar_display {
                min-height: 34px;
                padding: 0 10px;
                gap: 8px;
                justify-content: flex-start !important;
                letter-spacing: 0.02em;
            }
            #studio_render .compact_dropdown_select,
            #studio_render_camera_presets .compact_dropdown_select {
                min-width: 148px;
            }
            #studio_render .compact_dropdown_select:focus-visible,
            #studio_render .custom_checkbox:focus-visible,
            #studio_render .light_manager_action_button:focus-visible,
            #studio_render_camera_presets .compact_dropdown_select:focus-visible,
            #studio_render_camera_presets .light_manager_action_button:focus-visible {
                outline: 2px solid var(--lf-focus-color, var(--color-text));
                outline-offset: -2px;
            }
            #studio_render .custom_checkbox,
            #studio_render .light_manager_action_button,
            #studio_render_camera_presets .light_manager_action_button {
                border-radius: var(--lf-radius-control,8px);
                transition: background-color 120ms ease, color 120ms ease;
            }
            #studio_render .custom_checkbox:hover,
            #studio_render .light_manager_action_button:hover,
            #studio_render_camera_presets .light_manager_action_button:hover {
                background-color: var(--color-button);
            }
            #studio_render .form_row_group,
            #studio_render_camera_presets .form_row_group {
                margin: 3px 0;
            }
            #studio_render_frame {
                position: absolute;
                z-index: 30;
                box-sizing: border-box;
                border: 2px dashed var(--color-accent);
                outline: 1px solid rgba(0, 0, 0, 0.55);
                background: transparent;
                cursor: move;
                pointer-events: none;
                min-width: 0;
                min-height: 0;
            }
            #studio_render_frame::before {
                content: "";
                position: absolute;
                inset: 0;
                box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.23);
                pointer-events: none;
            }
            #studio_render_frame.studio_render_record_frame {border-color:var(--studio-frame-accent,var(--color-accent));border-style:dashed;border-radius:0;}
            #studio_render_frame.studio_render_record_frame::before {clip-path:inset(calc(-1 * var(--studio-frame-top)) calc(-1 * var(--studio-frame-right)) calc(-1 * var(--studio-frame-bottom)) calc(-1 * var(--studio-frame-left)));}
            .studio_render_record_frame .studio_render_frame_button.studio_render_capture_button {background:var(--studio-frame-accent,var(--color-accent));color:var(--color-light);}


            .studio_render_frame_label {
                position: absolute;
                left: 50%;
                top: 0px;
                transform: translateX(-50%);
                display: block;
                text-align: center;
                min-height: 22px;
                max-width: calc(100% - 16px);
                padding: 1px 10px;
                box-sizing: border-box;
                background: rgba(18, 22, 29, 0.86);
                color: #f1f3f5;
                //border: 1px solid rgba(45, 143, 255, 0.70);
                border-radius: 3px;
                //font-size: 12px;
                line-height: 16px;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                user-select: none;
                font-family: var(--font-code);
                font-size: 13px;
                pointer-events: auto;
                cursor: move;
            }
            .studio_render_frame_label:focus-visible,
            .studio_render_frame_handle:focus-visible,
            .studio_render_frame_button:focus-visible { outline: 2px solid var(--lf-focus-color, var(--color-text)); outline-offset: 2px; }
            .studio_render_composition_guides { position: absolute; inset: 0; pointer-events: none; display: none; }
            #studio_render_frame.show_composition_guides .studio_render_composition_guides { display: block; }
            .studio_render_composition_guides .vertical { position: absolute; top: 0; bottom: 0; border-left: 1px dashed rgba(255,255,255,.45); }
            .studio_render_composition_guides .horizontal { position: absolute; left: 0; right: 0; border-top: 1px dashed rgba(255,255,255,.45); }
            .studio_render_frame_handle {
                position: absolute;
                width: 20px;
                height: 20px;
                box-sizing: border-box;
                background: transparent;
                border-color: rgba(230, 236, 248, 0.96);
                border-style: solid;
                border-width: 0;
                filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.75));
                pointer-events: auto;
            }
            .studio_render_nw {
                left: 3px;
                top: 3px;
                border-left-width: 3px;
                border-top-width: 3px;
                cursor: nwse-resize;
            }
            .studio_render_ne {
                right: 3px;
                top: 3px;
                border-right-width: 3px;
                border-top-width: 3px;
                cursor: nesw-resize;
            }
            .studio_render_se {
                right: 3px;
                bottom: 3px;
                border-right-width: 3px;
                border-bottom-width: 3px;
                cursor: nwse-resize;
            }
            .studio_render_sw {
                left: 3px;
                bottom: 3px;
                border-left-width: 3px;
                border-bottom-width: 3px;
                cursor: nesw-resize;
            }
            .studio_render_frame_controls {
                position: absolute;
                left: 50%;
                transform: translateX(-50%);
                display: flex;
                align-items: center;
                justify-content: center;
                gap: 3px;
                min-height: 26px;
                padding: 2px;
                box-sizing: border-box;
                background: var(--color-ui);
                border: 1px solid var(--color-border);
                border-radius: 10px;
                box-shadow: none;
                cursor: default;
                pointer-events: auto;
            }
            #studio_render_frame.controls_inside .studio_render_frame_controls {
                bottom: 8px;
            }
            #studio_render_frame.controls_outside .studio_render_frame_controls {
                top: calc(100% + 8px);
            }
            #studio_render_frame.controls_vertical .studio_render_frame_controls {
                flex-direction: column;
            }
            #studio_render_frame.controls_side .studio_render_frame_controls {
                left: calc(100% + 8px);
                top: 50%;
                bottom: auto;
                transform: translateY(-50%);
            }
            #studio_render_frame.controls_vertical.controls_inside .studio_render_frame_controls {
                left: auto;
                right: 8px;
                bottom: 8px;
                transform: none;
            }
            .studio_render_frame_button {
                display: grid;
                place-items: center;
                position: relative;
                width: 36px;
                min-width: 36px;
                max-width: 36px;
                height: 36px;
                min-height: 36px;
                max-height: 36px;
                margin: 0;
                padding: 0;
                box-sizing: border-box;
                background: transparent;
                color: var(--color-light);
                border: 0;
                border-radius: 8px;
                cursor: pointer;
            }
            .studio_render_frame_button { box-shadow: none !important; }
            .studio_render_frame_button:hover,
            .studio_render_frame_button.active {
                background: var(--color-accent);
                color: var(--color-accent_text);
            }
            .studio_render_frame_button > * {
                display: block;
                margin: 0;
                padding: 0;
            }
            .studio_render_frame_button i,
            .studio_render_frame_button svg,
            .studio_render_frame_button .icon {
                display: block;
                width: 22px;
                height: 22px;
                font-size: 22px;
                line-height: 1;
                text-align: center;
                pointer-events: none;
            }
            .studio_render_camera_presets_menu {
                min-width: 270px;
            }
            .studio_render_camera_presets_menu li[menu_item="studio_camera_presets"] > ul.contextMenu.sub {
                max-width: min(360px, calc(100vw - 16px)) !important;
            }
            .studio_render_camera_presets_menu li[menu_item^="studio_render_camera_preset_"] > span {
                flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
            }
            .studio_render_quick_selector_menu {
                min-width: 220px;
            }
            .studio_render_capture_button i {
                font-size: 22px;
            }
            .studio_render_frame_button.studio_render_capture_button {
                width: auto; min-width: 94px; max-width: none;
                display: flex; align-items: center; justify-content: center; gap: 6px; padding: 0 8px;
                background: var(--color-accent); color: var(--color-light); font-size: 13px;
            }
            .studio_render_frame_button:disabled { opacity: .45; cursor: default; }
            #studio_render_frame.controls_vertical .studio_render_capture_button { min-width: 36px; width: 36px; font-size: 0; gap: 0; padding: 0; }
            #studio_render_frame.controls_vertical .studio_render_capture_button i { font-size: 22px; }
            .studio_render_reset_button i {
                font-size: 22px;
            }
            .studio_render_tile_grid {
                position: absolute;
                inset: 0;
                overflow: hidden;
                pointer-events: none;
                display: none;
            }
            #studio_render_frame.show_tile_grid .studio_render_tile_grid {
                display: block;
            }
            .studio_render_tile_line {
                position: absolute;
                opacity: 0.72;
            }
            .studio_render_tile_line.vertical {
                top: 0;
                bottom: 0;
                width: 1px;
                background: repeating-linear-gradient(
                    to bottom,
                    rgba(66, 170, 255, 0.36) 0,
                    rgba(66, 170, 255, 0.36) 7px,
                    transparent 7px,
                    transparent 13px
                );
            }
            .studio_render_tile_line.horizontal {
                left: 0;
                right: 0;
                height: 1px;
                background: repeating-linear-gradient(
                    to right,
                    rgba(66, 170, 255, 0.36) 0,
                    rgba(66, 170, 255, 0.36) 7px,
                    transparent 7px,
                    transparent 13px
                );
            }
            .studio_render_tile_progress {
                position: absolute;
                box-sizing: border-box;
                border: 1px solid transparent;
                background: transparent;
                pointer-events: none;
                transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
            }
            .studio_render_tile_progress.rendering {
                border-color: rgba(255, 255, 255, 0.42);
                background: rgba(255, 255, 255, 0.06);
                box-shadow: inset 0 0 0 1px rgba(45, 143, 255, 0.38);
            }
            .studio_render_tile_progress.done {
                border-color: rgba(72, 210, 125, 0.42);
                background: rgba(72, 210, 125, 0.12);
                box-shadow: inset 0 0 0 1px rgba(72, 210, 125, 0.24);
            }
        `);
    }

    function unloadPlugin() {
        sceneText.dispose();
        if (studioRecoveryPreflight) {
            studioRecoveryPreflight.cancelled = true;
            studioRecoveryPreflight.cancelReason = 'plugin_unload';
        }
        finishedImageViewer?.dispose(); finishedImageViewer = null;lastRenderedImage=null;
        cinematicTemporalSessions.forEach(session => session.dispose());
        if (!activeRenderSession) cinematicRenderSessions.forEach(session => session.dispose());
        if (activeRenderSession) {
            // Cancellation is cooperative. Keep Studio ownership until the async
            // render reaches its finally block, where camera/shadow/context state
            // is restored before the flags are released.
            activeRenderSession.cancelled = true;
            activeRenderSession.retireOwnedPreviewOnFinish = true;
            activeRenderSession.retireOwnedPreviewReason = 'plugin_unload';
        } else {
            releaseOwnedStudioRenderPreview('plugin_unload');
        }
        resetStudioCameraPresetsForProjectChange();
        if (cameraPositionListener) cameraPositionListener.delete?.();
        if (cameraNavigationMoveHandler) {
            removeEventListeners(document, 'pointermove touchmove', cameraNavigationMoveHandler);
        }
        if (cameraNavigationEndHandler) {
            removeEventListeners(document, 'pointerup pointercancel touchend touchcancel', cameraNavigationEndHandler);
        }
        cameraNavigationBindings.forEach(cleanup => cleanup());
        cameraNavigationBindings.clear();
        cameraNavigationStarts.clear();
        StudioRenderFrame.remove(false);
        frameWorkflows.clear();
        if (activeDialog) {
            activeDialog.hide();
            activeDialog = null;
        }
        if (activeComposerDialog) {
            activeComposerDialog.hide();
            activeComposerDialog = null;
        }
        if (activeCameraPresetDialog) {
            activeCameraPresetDialog.closeLibraryMenu?.();
            activeCameraPresetDialog.hide();
            activeCameraPresetDialog = null;
        }
        if (activeCameraPresetEditor) {
            activeCameraPresetEditor.hide();
            activeCameraPresetEditor = null;
        }
        if (activeCameraPresetPrompt) {
            activeCameraPresetPrompt.hide();
            activeCameraPresetPrompt = null;
        }
        if (exportAction) exportAction.delete();
        if (quickRenderAction) quickRenderAction.delete();
        reopenRenderAction?.delete();
        if (cancelRenderAction) cancelRenderAction.delete();
        if (frameAction) frameAction.delete();
        if (resetFrameAction) resetFrameAction.delete();
        if (cameraPresetsAction) cameraPresetsAction.delete();
        if (sceneComposerAction) sceneComposerAction.delete();
        if (sceneComposerFormListener) sceneComposerFormListener.delete?.();
        cancelSceneComposerUndo(false);
        if (sceneComposerUndoHooks) sceneComposerUndoHooks.delete?.();
        if (sceneComposerAttachmentListener) sceneComposerAttachmentListener.delete?.();
        sceneComposerAttachmentTimers.forEach(timer => clearTimeout(timer));
        sceneComposerAttachmentTimers = [];
        sceneComposerAttachmentEstablished = false;
        window.LightManagerUI?.workspace?.unregister?.(sceneComposerPanel);
        if (sceneComposerPanelStyles) sceneComposerPanelStyles.delete?.();
        if (sceneComposerPanel) sceneComposerPanel.delete();
        if (sceneComposerProjectListener) sceneComposerProjectListener.delete?.();
        if (sceneComposerCloseListener) sceneComposerCloseListener.delete?.();
        if (sceneComposerLifecycleHydrator) sceneComposerLifecycleHydrator.delete?.();
        if (cameraPresetsParsedListener) cameraPresetsParsedListener.delete?.();
        if (cameraPresetsProjectProperty) cameraPresetsProjectProperty.delete?.();
        if (framePipelineReadyListener) {
            window.removeEventListener('lightflow_frame_pipeline_ready', framePipelineReadyListener);
        }
        if (framePipelineDisposedListener) {
            window.removeEventListener('lightflow_frame_pipeline_disposed', framePipelineDisposedListener);
        }
        detachViewportComposerFromFramePipeline();
        cameraPresetsProjectProperty = null;
        resetSceneComposerLifecycle();
        disposeViewportComposers();
        if (stylesheet && typeof stylesheet.delete === 'function') stylesheet.delete();
        BLOOM_MASK_STATE.resources.forEach(resource => resource?.dispose?.());
        BLOOM_MASK_STATE.resources.clear();
        disposeBloomDerivedResources();
        BLOOM_PIPELINE_INSTANCES.forEach(pipeline => pipeline.dispose({
            contextLost: isStudioPreviewContextLost({ renderer: pipeline?.renderer })
        }));
        BLOOM_PIPELINE_INSTANCES.clear();
        restoreWindowBindings();
        exportAction = null;
        quickRenderAction = null;reopenRenderAction=null;
        cancelRenderAction = null;
        frameAction = null;
        resetFrameAction = null;
        cameraPresetsAction = null;
        sceneComposerAction = null;
        sceneComposerPanel = null;
        sceneComposerPanelStyles = null;
        sceneComposerAttachmentListener = null;
        sceneComposerUndoHooks = null;
        framePipelineReadyListener = null;
        framePipelineDisposedListener = null;
        framePipelineRegistration = null;
        sceneComposerFormListener = null;
        sceneComposerProjectListener = null;
        sceneComposerCloseListener = null;
        sceneComposerLifecycleHydrator = null;
        cameraPresetsParsedListener = null;
        cameraPositionListener = null;
        cameraNavigationMoveHandler = null;
        cameraNavigationEndHandler = null;
        stylesheet = null;
    }

    Plugin.register(PLUGIN_ID, {
        title: 'Studio Render',
        icon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABYAAAAWCAYAAADEtGw7AAABZ0lEQVR4AbyQP0vDUBTFD53UQdGKiFLaIO6C4KSbWdXBQdwURFDcBPEbSEdRlyA4uAgNiItQ8B8OKjgLarRB6VgHwUWQmhO4IVeaEmhiyHnnvnvv+3Hfy+TzhXoayiClLwC7bgVJSOYMwEwUbaAVkSFSYEkm4f8P7u4EohTnRk0nXjJr+Ks4UPY0BbMByHqWxfDynK9iyYRVNnH8sqDkNak/Blj1x94ocPhNe7w3jk3xGnnWs+BX4CCrghqcLQOnhoPntS9snD9g+szBolX2u8T9TWhR4N3XflBS3y7NwL7jG0tGu0DFw1UFHjpoA8WGj0+gvesa1fcJXIxWcLn/janVHEt4GhzD7cgs6ntVnAyM+7FfCC0KLHlOTVkrfTjcfAR9Z/0Hb/NXEL+fPPJvx5zEcp7eEMypqVxvB0Tci3hQ4rAzL2oIlmKUExZVk7wC2zcuWpFA6QrMRFJKH1woGEhCcuPUJv4FAAD//23Xvc0AAAAGSURBVAMAreruK8FX2OIAAAAASUVORK5CYII=',
        author: 'MidFord327',
        description: 'Export polished Blockbench studio renders with tiled supersampling, 4K/8K-safe output, transparency, GPU guidance, and an adjustable frame. Complements Light Manager and Shader Architect in the Lightflow suite.',
        tags: ['Lightflow', 'Rendering', 'Export'],
        version: '1.10.0',
        min_version: '4.9.0',
        variant: 'both',
        onload() {
            if(this.source==='file')this.new_repository_format=false;
            addTranslations();
            refreshLightflowAspectRatioIcons();
            registerSceneComposerUndoHooks();
            addStyles();
            registerCameraPresetProjectProperty();
            currentSettings = loadSettings();
            sceneText.register();
            bindStudioCameraNavigationPreviews();
            cameraPositionListener = Blockbench.on('update_camera_position', event => {
                const preview = event?.preview;
                if (!preview || !cameraNavigationIntent.has(preview)) return;
                if (window.Transformer?.dragging) {
                    cameraNavigationIntent.delete(preview); cameraNavigationStarts.delete(preview); return;
                }
                releaseStudioCameraPreset(preview);
            });
            cameraNavigationMoveHandler = event => {
                if (window.Transformer?.dragging) {
                    cameraNavigationStarts.forEach((_, preview) => cameraNavigationIntent.delete(preview));
                    cameraNavigationStarts.clear(); return;
                }
                const point = event.touches?.[0] || event;
                const x = Number(point.clientX) || 0;
                const y = Number(point.clientY) || 0;
                cameraNavigationStarts.forEach((start, preview) => {
                    const dx = x - start.x;
                    const dy = y - start.y;
                    if (dx * dx + dy * dy <= 12) return;
                    cameraNavigationStarts.delete(preview);
                    releaseStudioCameraPreset(preview);
                });
            };
            cameraNavigationEndHandler = () => {
                const previews = typeof Preview !== 'undefined' && Array.isArray(Preview.all)
                    ? Preview.all
                    : [];
                previews.forEach(preview => cameraNavigationIntent.delete(preview));
                cameraNavigationStarts.clear();
            };
            addEventListeners(document, 'pointermove touchmove', cameraNavigationMoveHandler);
            addEventListeners(document, 'pointerup pointercancel touchend touchcancel', cameraNavigationEndHandler);

            exportAction = new Action('studio_render_export', {
                name: 'studio_render.action.export',
                description: 'studio_render.action.export.desc',
                icon: 'photo_camera',
                category: 'file',
                condition: () => !!getPreview(),
                click: openStudioRenderFrame
            });

            quickRenderAction = new Action('studio_render_quick', {
                name: 'studio_render.action.quick',
                description: 'studio_render.action.quick.desc',
                icon: 'bolt',
                category: 'file',
                condition: () => !!getPreview(),
                click: quickStudioRender
            });

            reopenRenderAction = new Action('studio_render_reopen_last', {
                name:'studio_render.action.reopen_last',icon:'history',category:'view',
                condition:()=>!!lastRenderedImage,click:()=>openLastStudioRender().catch(error=>Blockbench.showQuickMessage(error.message))
            });

            cancelRenderAction = new Action('studio_render_cancel', {
                name: 'studio_render.action.cancel', icon: 'stop', category: 'file', keybind: new Keybind({}),
                condition: () => !!activeRenderSession,
                click() { if (activeRenderSession) { activeRenderSession.cancelled = true; activeRenderSession.cancelReason = 'toolbar_cancel'; } }
            });

            frameAction = new Toggle('studio_render_toggle_frame', {
                name: 'studio_render.action.frame',
                description: 'studio_render.action.frame.desc',
                icon: 'lightflow:renderframe',
                category: 'view',
                condition: () => !!getPreview(),
                value: false,
                onChange() {
                    StudioRenderFrame.toggle();
                    this.value = !!StudioRenderFrame.node;
                }
            });

            resetFrameAction = new Action('studio_render_reset_frame', {
                name: 'studio_render.action.reset_frame',
                description: 'studio_render.action.reset_frame.desc',
                icon: 'center_focus_strong',
                category: 'view',
                condition: () => !!getPreview(),
                click() {
                    StudioRenderFrame.reset(getPreview(), currentSettings);
                    openStudioRenderFrame();
                }
            });

            cameraPresetsAction = new Action('studio_render_camera_presets', {
                name: 'studio_render.action.camera_presets',
                description: 'studio_render.action.camera_presets.desc',
                icon: 'videocam',
                category: 'view',
                condition: () => !!getPreview() && !!getActiveProject(),
                click: openCameraPresetMenu
            });

            sceneComposerAction = new Action('lightflow_scene_composer', {
                name: 'studio_render.action.scene_composer',
                description: 'studio_render.action.scene_composer.desc',
                icon: 'auto_fix_high',
                category: 'view',
                condition: () => !!getPreview(),
                click: openSceneComposerDialog
            });

            sceneComposerPanel = new Panel('lightflow_scene_composer_panel', {
                name: 'studio_render.panel.composer',
                icon: 'auto_fix_high',
                growable: true,
                resizable: true,
                expand_button: true,
                condition: { modes: ['render'], project: true },
                default_position: {
                    slot: 'left_bar',
                    float_position: [0, 0],
                    float_size: [314, 520],
                    height: 420,
                    folded: false,
                    fixed_height: false,
                    attached_to: window.Panels?.material_properties ? 'material_properties' : (window.Panels?.lightflow_scene ? 'lightflow_scene' : ''),
                    attached_index: 2,
                    sidebar_index: 2
                },
                mode_positions: {
                    render: {
                        slot: 'left_bar',
                        height: 420,
                        folded: false,
                        fixed_height: false,
                        attached_to: window.Panels?.material_properties ? 'material_properties' : (window.Panels?.lightflow_scene ? 'lightflow_scene' : ''),
                        attached_index: 2,
                        sidebar_index: 2
                    }
                },
                insert_after: 'material_properties',
                form: (window.LightManagerUI?.prepareForm || (form => form))(createSceneComposerPanelForm(currentSettings))
            });

            sceneComposerFormListener = sceneComposerPanel.form.on('change', ({ result, changed_keys }) => {
                if (syncingSceneComposerPanel) return;
                const changedKeys = Array.isArray(changed_keys) && changed_keys.length
                    ? changed_keys
                    : Object.keys(result || {});
                changedKeys.forEach(key => {
                    if (key === '_composer_mode' && (result?.[key] === 'essentials' || result?.[key] === 'advanced')) {
                        if (sceneComposerPanelMode !== result[key]) {
                            sceneComposerPanelMode = result[key];
                            setTimeout(syncSceneComposerPanel, 0);
                        }
                        return;
                    }
                    if (!key.startsWith(SCENE_COMPOSER_PANEL_GROUP_PREFIX)) return;
                    const groupId = key.slice(SCENE_COMPOSER_PANEL_GROUP_PREFIX.length);
                    if (Object.prototype.hasOwnProperty.call(sceneComposerPanelGroupsOpen, groupId)) {
                        sceneComposerPanelGroupsOpen[groupId] = result?.[key] !== false;
                    }
                });
                const settingKeys = changedKeys.filter(key => Object.prototype.hasOwnProperty.call(DEFAULT_SETTINGS, key));
                if (!settingKeys.length) {
                    refreshSceneComposerGroupMetadata();
                    return;
                }
                const panelResult = {};
                settingKeys.forEach(key => {
                    if (result && Object.prototype.hasOwnProperty.call(result, key)) panelResult[key] = result[key];
                });
                applySceneComposerForm(panelResult, true);
                sceneComposerPanel.form?.form_data?._composer_status?.setValue?.(
                    sceneComposerViewportStatus(currentSettings));
                refreshSceneComposerGroupMetadata();
            });
            refreshSceneComposerGroupMetadata();
            sceneComposerPanelStyles = window.LightManagerUI?.addDesignedPanelStyles?.('lightflow_scene_composer_panel', {
                scrollbar_width: 4,
                row_padding: '3px 4px'
            });
            establishSceneComposerPanelAttachment();
            sceneComposerAttachmentTimers = [0, 500, 1500].map(delay => setTimeout(establishSceneComposerPanelAttachment, delay));
            sceneComposerAttachmentListener = Blockbench.on('select_mode', establishSceneComposerPanelAttachment);

            MenuBar.addAction(exportAction, 'file.export');
            MenuBar.addAction(quickRenderAction, 'file.export');
            MenuBar.addAction(exportAction, 'view');
            MenuBar.addAction(quickRenderAction, 'view');
            MenuBar.addAction(reopenRenderAction, 'view');
            MenuBar.addAction(frameAction, 'view');
            MenuBar.addAction(cameraPresetsAction, 'view');
            window.LightManagerUI?.removeToolbarAction?.(frameAction, ['main_tools']);
            //MenuBar.addAction(resetFrameAction, 'view');
            MenuBar.addAction(sceneComposerAction, 'view');

            patchAllViewportComposers();
            framePipelineReadyListener = () => {
                detachViewportComposerWrappers();
                attachViewportComposerToFramePipeline();
            };
            framePipelineDisposedListener = () => {
                detachViewportComposerFromFramePipeline();
                patchAllViewportComposers();
            };
            window.addEventListener('lightflow_frame_pipeline_ready', framePipelineReadyListener);
            window.addEventListener('lightflow_frame_pipeline_disposed', framePipelineDisposedListener);
            sceneComposerLifecycleHydrator = window.LightflowLifecycle?.registerHydrator?.(
                'studio_render',
                ({ project, model, deferred }) => {
                    if (deferred) {
                        releaseOwnedStudioRenderPreview('project_change');
                        resetStudioCameraPresetsForProjectChange();
                        resetSceneComposerLifecycle();
                        return;
                    }
                    if (!project) return;
                    releaseOwnedStudioRenderPreview('project_hydrate');
                    hydrateCameraPresetProject(project, model);
                    cameraPresetPersistenceWarningShown = false;
                    StudioRenderFrame.remove(false);
                    currentSettings = loadSettings();
                    if (!getCameraPresetById(currentSettings.camera_preset_id)) currentSettings.camera_preset_id = '';
                    bindStudioCameraNavigationPreviews();
                    syncSceneComposerPanel();
                    refreshSceneComposerPreviews();
                }
            );
            if (!sceneComposerLifecycleHydrator) {
                sceneComposerProjectListener = Blockbench.on('select_project', event => {
                    releaseOwnedStudioRenderPreview('project_change');
                    resetStudioCameraPresetsForProjectChange();
                    resetSceneComposerLifecycle();
                    hydrateCameraPresetProject(event?.project || getActiveProject(), null);
                    cameraPresetPersistenceWarningShown = false;
                    StudioRenderFrame.remove(false);
                    currentSettings = loadSettings();
                    if (!getCameraPresetById(currentSettings.camera_preset_id)) currentSettings.camera_preset_id = '';
                    bindStudioCameraNavigationPreviews();
                    syncSceneComposerPanel();
                    refreshSceneComposerPreviews();
                });
                sceneComposerCloseListener = Blockbench.on('close_project', () => {
                    releaseOwnedStudioRenderPreview('project_close');
                    resetStudioCameraPresetsForProjectChange();
                    resetSceneComposerLifecycle();
                });
            }
            cameraPresetsParsedListener = window.Codecs?.project?.on?.('parsed', event => {
                hydrateCameraPresetProject(getActiveProject(), event?.model || event);
            });

            publishWindowBinding('StudioRender', {
                createCinematicTemporalSession,
                createCinematicRenderSession,
                open: openStudioRenderDialog,
                render: renderWithSettings,
                get textureAnimationsPaused() { return studioTexturePauseTime !== null; },
                textureAnimationTime(now) { return (studioTexturePauseTime ?? now) - studioTexturePausedDuration; },
                resolveOutputSize(settings, options = {}) {
                    return resolveOutputSizeForSettings(settings, options);
                },
                renderFrame(settings, consumeFrame, options = {}) {
                    if (typeof consumeFrame !== 'function') {
                        return Promise.resolve({
                            ok: false,
                            delivered: false,
                            consumed: false,
                            error: 'StudioRender.renderFrame requires a frame consumer callback.'
                        });
                    }
                    const frameOptions = Object.assign({}, options, {
                        save: false,
                        deliver: false,
                        silent: options.silent !== false,
                        consumeFrame
                    });
                    return renderWithSettings(settings, frameOptions).then(async result => {
                        if (options.cinematicTemporal && result && !result.ok && !result.cancelled && !result.consumed && !result.contextLost) {
                            options.cinematicTemporal.session.reset();
                            const fallback = await renderWithSettings({ ...settings, samples: '8' }, { ...frameOptions, cinematicTemporal: null });
                            if (window.LightflowStudioRenderDiagnostics) window.LightflowStudioRenderDiagnostics.temporal = {
                                active: false, fallback: 'render_failure', error: result.error
                            };
                            return fallback;
                        }
                        return result;
                    });
                },
                quickRender: quickStudioRender,
                reopenLastRender: openLastStudioRender,
                get hasLastRender(){return !!lastRenderedImage;},
                renderDraft,
                captureCurrentView,
                openComposer: openSceneComposerDialog,
                openCameraPresets: openCameraPresetManagerDialog,
                openCameraPresetMenu,
                refreshComposer: refreshSceneComposerPreviews,
                renderViewportComposer,
                getViewportComposerPrimeKey,
                primeViewportComposerResources,
                detachViewportComposers: detachViewportComposerWrappers,
                getResourceDiagnostics: getStudioResourceDiagnostics,
                get cameraPresets() { return getProjectCameraPresets().map(preset => JSON.parse(JSON.stringify(preset))); },
                applyCameraPreset,
                captureCameraPreset(name) {
                    return createProjectCameraPreset(name, currentSettings);
                },
                captureCurrentCameraPreset(name) {
                    return createProjectCameraPreset(name, normalizeForm({
                        ...currentSettings,
                        angle_preset: 'view',
                        zoom: null
                    }), { exact_projection: true });
                },
                captureShot(name = 'Studio Shot', options = {}) {
                    return captureCameraPreset(
                        name,
                        options.preview || getPreview(),
                        normalizeForm({
                            ...currentSettings,
                            angle_preset: 'view',
                            zoom: null
                        }),
                        null,
                        { exact_projection: options.exact_projection !== false }
                    );
                },
                applyShot(shot, options = {}) {
                    return applyCameraPreset(shot, Object.assign({}, options, {
                        notify: options.notify === true,
                        transient: options.transient !== false
                    }));
                },
                updateCameraPreset(id) {
                    return updateProjectCameraPreset(id, currentSettings);
                },
                deleteCameraPreset: deleteProjectCameraPreset,
                cancelRender(reason = 'external_cancel') {
                    const session = activeRenderSession || studioRecoveryPreflight;
                    if (!session) return false;
                    session.cancelled = true;
                    session.cancelReason = String(reason || 'external_cancel');
                    return true;
                },
                get isRendering() { return !!(activeRenderSession || studioRecoveryPreflight); },
                get settings() { return Object.assign({}, currentSettings); },
                get frameOwner() { return StudioRenderFrame.node ? StudioRenderFrame.stateOwner : ''; },
                registerFrameWorkflow(owner, workflow) {
                    if(!owner||!workflow)return null;
                    frameWorkflows.set(owner,workflow);
                    if(StudioRenderFrame.stateOwner===owner){StudioRenderFrame.applyWorkflow();StudioRenderFrame.updateNode();}
                    return {delete(){
                        if(frameWorkflows.get(owner)!==workflow)return;
                        frameWorkflows.delete(owner);
                        if(StudioRenderFrame.stateOwner===owner)StudioRenderFrame.remove(false);
                    }};
                },
                refreshFrameWorkflow(owner) {
                    if(StudioRenderFrame.stateOwner!==owner||!StudioRenderFrame.node)return false;
                    StudioRenderFrame.applyWorkflow();StudioRenderFrame.updateLabel();return true;
                },
                setComposerSettings(next) {
                    currentSettings = normalizeFrameForm(Object.assign({}, currentSettings, next || {}));
                    saveSettings(currentSettings);
                    syncSceneComposerPanel();
                    refreshSceneComposerPreviews();
                    return Object.assign({}, currentSettings);
                },
                // Same frame adaptation used by applyCameraPreset; passive camera guides use it too.
                getShotFrameRect(shot, options = {}) {
                    const preview=options.preview||getPreview();if(!preview)return null;
                    const preset=normalizeCameraPreset(shot),width=Math.max(1,preview.width||preview.node.clientWidth),height=Math.max(1,preview.height||preview.node.clientHeight);
                    const frame=preset.output.capture_area==='frame'?adaptCameraPresetFrame(preset,width/height).frame:{x:0,y:0,width:1,height:1};
                    return {x:frame.x*width,y:frame.y*height,width:frame.width*width,height:frame.height*height};
                },
                getFrameState(options = {}) {
                    const preview = options.preview || getPreview();
                    const settings = normalizeForm(Object.assign({}, currentSettings, options.settings || {}));
                    if (
                        StudioRenderFrame.node && StudioRenderFrame.state &&
                        (!options.owner || StudioRenderFrame.stateOwner === options.owner)
                    ) {
                        return Object.assign({}, StudioRenderFrame.state);
                    }
                    return Object.assign({}, StudioRenderFrame.getState(preview, settings));
                },
                setFrameState(frame, options = {}) {
                    const preview = options.preview || getPreview();
                    const settings = normalizeForm(Object.assign({}, currentSettings, options.settings || {}, {
                        capture_area: 'frame'
                    }));
                    return StudioRenderFrame.setState(frame, preview, settings, {
                        persistProjectState: options.persistProjectState !== false,
                        owner: options.owner || ''
                    });
                },
                showFrame(options = {}, frameState = null) {
                    const preview = options.preview || getPreview();
                    const settings = normalizeForm(Object.assign({}, currentSettings, options.settings || options, {
                        capture_area: 'frame'
                    }));
                    StudioRenderFrame.show(preview, settings, {
                        state: frameState,
                        persistProjectState: options.persistProjectState !== false,
                        owner: options.owner || ''
                    });
                    return Object.assign({}, StudioRenderFrame.state || StudioRenderFrame.getState(preview, settings));
                },
                hideFrame(options = {}) {if(options.owner&&StudioRenderFrame.stateOwner!==options.owner)return false;StudioRenderFrame.remove(true);return true;},
                resetFrame(options = {}) {
                    const preview = options.preview || getPreview();
                    const settings = normalizeForm(Object.assign({}, currentSettings, options.settings || {}));
                    StudioRenderFrame.reset(preview, settings);
                    return Object.assign({}, StudioRenderFrame.state || StudioRenderFrame.getState(preview, settings));
                },
                aspectRatioPresets: LIGHTFLOW_ASPECT_RATIO_PRESETS,
                aspectRatioIcons: LIGHTFLOW_ASPECT_RATIO_ICONS,
                createAspectRatioSVG: createLightflowAspectRatioSVG,
                getAspectRatioIcon: getLightflowAspectRatioIcon,
                setFrameAspect(ratio, options) {
                    return StudioRenderFrame.setAspect(ratio, options);
                },
                openAspectMenu(event) {
                    return StudioRenderFrame.openAspectMenu(event);
                }
            });

            publishWindowBinding('LIGHTFLOW_ASPECT_RATIO_PRESETS', LIGHTFLOW_ASPECT_RATIO_PRESETS);
            publishWindowBinding('LIGHTFLOW_ASPECT_RATIO_ICONS', LIGHTFLOW_ASPECT_RATIO_ICONS);
            publishWindowBinding('getLightflowAspectRatioIcon', getLightflowAspectRatioIcon);
            publishWindowBinding('createLightflowAspectRatioSVG', createLightflowAspectRatioSVG);
        },
        onunload: unloadPlugin
    });
})();

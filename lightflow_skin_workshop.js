(() => {
    'use strict';

    const PLUGIN_ICON = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABEAAAARCAYAAAA7bUf6AAAA2ElEQVR4AbSSsQ3CMBBFL7AFfSLEBmkRIzADFUVKRmAAKmagpKZAiPRUKJEQFUsgFPzPOetkZBIREuX5zmf7+RRlQH94WLI6vCqf/f1ZtQE9sATJbjEmTTabUBM4B5wEE01ZFqSRtdGykNTFoMTtUIkIJMpSUJLnuewhyR+bhGsSeWKGoCRNU7NsX537Auz4kMh3wKImVMcelpwvHDD/iW6n6yv7kcRxQqC+xAXUgCuY5HSzPdjRFLq8/UrQuuZbp64T/Mqa+fZKTYiYJccsinzW02HUBojeAAAA///vJUsuAAAABklEQVQDAF2djiN9qVMFAAAAAElFTkSuQmCC";
    const ID = 'lightflow_skin_workshop';
    if (globalThis.LightflowLifecycle?.reuseStartupFile?.(ID)) return;
    const VERSION = '3.4.0';
    const WIDTHS = Object.freeze({wide: 4, slim: 3});
    const ARMS = [[40, 16], [40, 32], [32, 48], [48, 48]];
    const MAX_BYTES = 512 * 1024;
    const network = new Set();
    let action, css, active, enabled = false;

    const validVariant = variant => Object.hasOwn(WIDTHS, variant);
    class SkinError extends Error {}
    const fail = message => { throw new SkinError(message); };
    const explain = (error, fallback) => error instanceof SkinError ? error.message : t(fallback);
    function surface(width, height) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.imageSmoothingEnabled = false;
        return {canvas, context};
    }

    // Face order matches the vanilla box atlas: right, front, left, back, top, bottom.
    function faces(x, y, width) {
        return [
            [x, y + 4, 4, 12], [x + 4, y + 4, width, 12],
            [x + 4 + width, y + 4, 4, 12], [x + 8 + width, y + 4, width, 12],
            [x + 4, y, width, 4], [x + 4 + width, y, width, 4]
        ];
    }

    function pngURL(bytes) {
        const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        if (view.byteLength < 33 || view.byteLength > MAX_BYTES ||
            ![137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => view[index] === byte) ||
            String.fromCharCode(...view.subarray(12, 16)) !== 'IHDR') fail(t('invalid_png'));
        const header = new DataView(view.buffer, view.byteOffset, view.byteLength);
        const width = header.getUint32(16);
        const height = header.getUint32(20);
        if (width !== 64 || (height !== 32 && height !== 64)) fail(t('invalid_size'));
        let binary = '';
        for (let index = 0; index < view.length; index += 8192) binary += String.fromCharCode(...view.subarray(index, index + 8192));
        return 'data:image/png;base64,' + btoa(binary);
    }

    async function decode(dataURL) {
        if (typeof dataURL !== 'string' || !dataURL.startsWith('data:image/png;base64,') ||
            dataURL.length > MAX_BYTES * 1.4) fail(t('invalid_png'));
        const bytes = Uint8Array.from(atob(dataURL.slice(22)), character => character.charCodeAt(0));
        pngURL(bytes);
        const image = new Image();
        image.src = dataURL;
        await image.decode();
        return image;
    }

    function upgradeLegacy(image) {
        const {canvas, context} = surface(64, 64);
        context.drawImage(image, 0, 0);
        for (const [sourceX, targetX] of [[0, 16], [40, 32]]) {
            const source = faces(sourceX, 16, 4);
            const target = faces(targetX, 48, 4);
            for (const [index, [x, y, width, height]] of target.entries()) {
                const rect = source[[2, 1, 0, 3, 4, 5][index]];
                context.save();
                context.translate(x + width, y);
                context.scale(-1, 1);
                context.drawImage(image, ...rect, 0, 0, width, height);
                context.restore();
            }
        }
        return canvas;
    }

    function remake(source, from, to) {
        const {canvas, context} = surface(64, 64);
        context.drawImage(source, 0, 0);
        if (from === to) return canvas;
        for (const [x, y] of ARMS) {
            const inputs = faces(x, y, WIDTHS[from]);
            const outputs = faces(x, y, WIDTHS[to]);
            context.clearRect(x, y, 16, 16);
            for (const [index, rect] of outputs.entries()) context.drawImage(source, ...inputs[index], ...rect);
        }
        return canvas;
    }

    async function convert(dataURL, sourceVariant, output = 'both') {
        if (!validVariant(sourceVariant) || (output !== 'both' && !validVariant(output))) fail(t('invalid_arms'));
        const image = await decode(dataURL);
        const legacy = image.height === 32;
        if (legacy && sourceVariant !== 'wide') fail(t('legacy_arms'));
        const source = legacy ? upgradeLegacy(image) : image;
        const variants = {};
        for (const key of output === 'both' ? ['wide', 'slim'] : [output]) {
            variants[key] = remake(source, sourceVariant, key).toDataURL('image/png');
        }
        return {source: sourceVariant, legacy, variants};
    }

    function get(https, url, limit, {signal} = {}) {
        return new Promise((resolve, reject) => {
            const request = https.get(url, {signal, headers: {Accept: 'application/json,image/png'}}, response => {
                if (response.statusCode !== 200) {
                    response.resume();
                    const error = new SkinError(t(response.statusCode === 429 ? 'rate_limit' : 'network_error'));
                    error.status = response.statusCode;
                    reject(error);
                    return;
                }
                const chunks = [];
                let size = 0;
                response.on('data', chunk => {
                    size += chunk.length;
                    if (size > limit) request.destroy(new Error('Minecraft response exceeded the size limit.'));
                    else chunks.push(chunk);
                });
                response.once('error', reject);
                response.once('aborted', () => reject(new Error('Minecraft closed the response.')));
                response.once('end', () => resolve(Buffer.concat(chunks)));
            });
            network.add(request);
            const timer = setTimeout(() => request.destroy(new Error('Minecraft request timed out.')), 8000);
            request.once('error', reject);
            request.once('close', () => {
                clearTimeout(timer);
                network.delete(request);
            });
        });
    }

    async function lookup(username, options = {}) {
        if (!enabled) fail('Skin Workshop is unloaded.');
        const name = typeof username === 'string' ? username.trim() : '';
        if (!/^[A-Za-z0-9_]{1,16}$/.test(name)) fail(t('invalid_username'));
        if (!isApp) fail(t('web'));
        const https = require('node:https', {message: t('network_reason')});
        if (!https) fail(t('network_denied'));
        let identity;
        try {
            identity = JSON.parse(await get(https, 'https://api.minecraftservices.com/minecraft/profile/lookup/name/' + name, 4096, options));
        } catch (error) {
            if (error.status === 404 || error.status === 204) fail(t('not_found'));
            throw error;
        }
        if (!/^[a-f0-9]{32}$/i.test(identity.id)) fail(t('network_error'));
        const profile = JSON.parse(await get(https, 'https://sessionserver.mojang.com/session/minecraft/profile/' + identity.id, 32768, options));
        const property = profile.properties?.find(item => item.name === 'textures');
        if (!property || profile.id !== identity.id) fail(t('no_skin'));
        const skin = JSON.parse(Buffer.from(property.value, 'base64').toString('utf8')).textures?.SKIN;
        if (!skin?.url) fail(t('no_skin'));
        const texture = new URL(skin.url);
        if (texture.hostname !== 'textures.minecraft.net' || !/^\/texture\/[a-f0-9]{32,128}$/i.test(texture.pathname)) {
            fail(t('network_error'));
        }
        const bytes = await get(https, 'https://textures.minecraft.net' + texture.pathname, MAX_BYTES, options);
        if (!enabled || options.signal?.aborted) fail('Skin lookup cancelled.');
        return {id: identity.id, name: identity.name, variant: skin.metadata?.model === 'slim' ? 'slim' : 'wide',
            dataURL: pngURL(bytes)};
    }

    function localPNG(content) {
        if (typeof content === 'string') return content;
        return pngURL(content);
    }

    async function addToProject(dataURL, name) {
        const project = window.Project;
        if (!project?.uuid) fail(t('no_project'));
        const image = await decode(dataURL);
        if (!enabled || window.Project !== project || Undo.current_save) fail(t('add_failed'));
        const textures = [];
        Undo.initEdit({textures});
        try {
            const texture = new Texture({name, width: image.width, height: image.height}).fromDataURL(dataURL).add(false);
            textures.push(texture);
            Undo.finishEdit('Skin Workshop · Add texture', {textures});
            return {id: texture.uuid, name: texture.name, size: [image.width, image.height]};
        } catch (error) {
            if (Undo.current_save) Undo.cancelEdit(true);
            throw error;
        }
    }

    // Render actual front faces from the result, with the optional overlay composited at nearest-neighbor scale.
    async function front(dataURL, variant) {
        const image = await decode(dataURL);
        const {canvas, context} = surface(16, 32);
        const width = WIDTHS[variant];
        const armFront = (x, y) => [x + 4, y + 4, width, 12];
        for (const [main, overlay, x, y] of [
            [[8, 8, 8, 8], [40, 8, 8, 8], 4, 0],
            [[20, 20, 8, 12], [20, 36, 8, 12], 4, 8],
            [armFront(40, 16), armFront(40, 32), 4 - width, 8],
            [armFront(32, 48), armFront(48, 48), 12, 8],
            [[4, 20, 4, 12], [4, 36, 4, 12], 4, 20],
            [[20, 52, 4, 12], [4, 52, 4, 12], 8, 20]
        ]) {
            context.drawImage(image, ...main, x, y, main[2], main[3]);
            context.drawImage(image, ...overlay, x, y, overlay[2], overlay[3]);
        }
        return canvas.toDataURL();
    }

    const title = 'Lightflow Skin Workshop';
    const t = key => tl(ID + '.' + key);
    function close(session) {
        if (active !== session) return;
        active = null;
        session.task?.abort();
        session.dialog.delete();
    }

    function open() {
        if (active) close(active);
        const design = window.LightManagerUI?.formDesign;
        if (!design) {
            Blockbench.showQuickMessage(t('requires_manager'));
            return;
        }
        const session = {task: null, local: null, output: null};
        const updateNotice = text => { if (active === session) session.notice.textContent = text; };
        const local = form => !isApp || form?.source === 'png';
        const fileName = variant => session.output.name + '-' + variant + '.png';
        const localNotice = () => session.local?.dimensions || t('pick_first');
        const updateFileControl = () => {
            const name = session.local?.filename;
            session.fileCaption.textContent = name || t('open');
            const actionName = name ? t('change') + ' · ' + name : t('open');
            session.fileButton.title = actionName;
            session.fileButton.setAttribute('aria-label', actionName);
        };

        const draw = () => {
            session.grid.replaceChildren();
            if (!session.output) return;
            for (const [variant, result] of Object.entries(session.output.variants)) {
                const tile = document.createElement('div');
                tile.className = 'lf-skin-workshop-result';
                const image = new Image();
                image.src = result.preview;
                image.alt = t(variant);
                const label = document.createElement('strong');
                label.textContent = t(variant);
                const buttons = document.createElement('div');
                for (const [key, click] of [
                    ['save', () => Blockbench.export({type: 'Minecraft Skin', extensions: ['png'],
                        name: fileName(variant).slice(0, -4), savetype: 'image', content: result.dataURL})],
                    ['add', () => addToProject(result.dataURL, fileName(variant)).then(() => updateNotice(t('added')))
                        .catch(error => updateNotice(explain(error, 'add_failed')))]
                ]) {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.disabled = key === 'add' && !window.Project?.uuid;
                    button.textContent = t(key);
                    button.setAttribute('aria-label', t(key) + ' · ' + t(variant));
                    button.addEventListener('click', click);
                    buttons.append(button);
                }
                tile.append(image, label, buttons);
                session.grid.append(tile);
            }
        };

        const selectPNG = () => Blockbench.import({extensions: ['png'], type: 'Minecraft Skin', readtype: 'binary'}, async files => {
            if (active !== session || !files?.length) return;
            session.task?.abort();
            const selection = session.selection = Symbol();
            updateNotice(t('working'));
            try {
                const file = files[0];
                const dataURL = localPNG(file.content);
                const image = await decode(dataURL);
                if (active !== session || session.selection !== selection) return;
                session.task?.abort();
                session.output = null;
                draw();
                session.local = {
                    name: file.name.replace(/\.png$/i, ''), filename: file.name, dataURL,
                    dimensions: image.width + ' × ' + image.height
                };
                updateFileControl();
                if (image.height === 32) session.dialog.form.form_data.arms.setValue('wide');
                updateNotice(localNotice());
            } catch (error) {
                if (session.selection === selection) {
                    updateNotice(explain(error, 'invalid_png') + (session.local ? ' ' + t('previous') : ''));
                }
            } finally {
                if (session.selection === selection) session.selection = null;
            }
        });

        const run = async () => {
            if (session.selection) return;
            const form = session.dialog.getFormResult();
            session.task?.abort();
            const task = session.task = new AbortController();
            session.output = null;
            draw();
            updateNotice(t('working'));
            try {
                const source = local(form) ? session.local : await lookup(form.username, {signal: task.signal});
                if (!source) fail(t('pick_first'));
                const converted = await convert(source.dataURL, source.variant || form.arms, form.output);
                const variants = Object.fromEntries(await Promise.all(Object.entries(converted.variants).map(async ([variant, dataURL]) =>
                    [variant, {dataURL, preview: await front(dataURL, variant)}])));
                if (active !== session || task.signal.aborted) return;
                session.output = {name: source.name, variants};
                updateNotice(source.name + ' · ' + t(converted.source) + (converted.legacy ? ' · ' + t('legacy') : ''));
                draw();
            } catch (error) {
                if (!task.signal.aborted) updateNotice(explain(error, local(form) ? 'invalid_png' : 'network_error'));
            }
        };

        const arms = {wide: {name: t('wide')}, slim: {name: t('slim')}};
        const variantField = (label, value, options, condition) => ({
            type: 'compact_select', label: t(label), value, options, condition,
            show_value_text: true, hide_icon: true, expand: true
        });
        const fields = {
            ...(isApp ? {source: design.tabs({value: 'player', description: t('source'), options: {
                player: {name: t('player')}, png: {name: t('png')}
            }})} : {}),
            username: {type: 'text', label: t('username'), placeholder: 'Notch', condition: form => !local(form)},
            file: {
                type: 'action_button', semantic_button: true, icon: 'folder_open',
                label: t('file'), text: t('open'), background: 'var(--color-button)',
                click: selectPNG, condition: local
            },
            arms: variantField('input_arms', 'wide', arms, local),
            output: variantField('output', 'both', {...arms, both: {name: t('both')}})
        };
        const dialog = new Dialog(ID, {
            title, width: 500, form: window.LightManagerUI.prepareForm(fields),
            buttons: [t('generate'), t('close')],
            onFormChange(form) {
                if (active !== session || !session.notice) return;
                const key = JSON.stringify([form.source, form.username, form.arms, form.output]);
                if (session.formKey === undefined) {
                    session.formKey = key;
                    return;
                }
                if (session.formKey === key) return;
                session.formKey = key;
                session.selection = null;
                session.task?.abort();
                if (session.output) {
                    session.output = null;
                    draw();
                }
                updateNotice(local(form) ? localNotice() : t('ready'));
            },
            onConfirm() { run(); return false; },
            onCancel() { queueMicrotask(() => close(session)); }
        });
        active = session;
        session.dialog = dialog;
        session.notice = document.createElement('div');
        session.notice.className = 'lf-skin-workshop-status';
        session.notice.setAttribute('role', 'status');
        session.grid = document.createElement('div');
        session.grid.className = 'lf-skin-workshop-results';
        dialog.show();
        const initial = dialog.getFormResult();
        session.formKey = JSON.stringify([initial.source, initial.username, initial.arms, initial.output]);
        const fileField = dialog.form.form_data.file;
        fileField.bar.classList.add('lf-skin-workshop-file');
        fileField.bar.style.paddingBlock = '3px';
        session.fileButton = fileField.node;
        session.fileButton.style.removeProperty('justify-content');
        session.fileCaption = session.fileButton.querySelector('span');
        session.fileCaption.style.removeProperty('white-space');
        updateFileControl();
        (dialog.object.querySelector('.dialog_content') || dialog.object).append(session.notice, session.grid);
        updateNotice(isApp ? t('ready') : t('web'));
    }

    const strings = {
        en: {
            player: 'Player', png: 'Local PNG', username: 'Java username', source: 'Skin source',
            file: 'PNG file', open: 'Choose PNG…', change: 'Replace PNG', input_arms: 'Source arms', output: 'Output', both: 'Both',
            wide: 'Wide · 4 px', slim: 'Slim · 3 px', save: 'Save PNG', add: 'Add to Project',
            generate: 'Generate', close: 'Close', working: 'Preparing skin…', added: 'Texture added to the project.',
            legacy: 'Converted from 64 × 32', web: 'Open a Minecraft Java skin. Player lookup is available on Desktop.',
            ready: 'Look up the active Java skin or open a local PNG.', pick_first: 'Choose a Java skin PNG (64 × 64 or 64 × 32 px).',
            invalid_png: 'Choose a valid PNG up to 512 KB.',
            invalid_size: 'Choose a Java skin: 64 × 64 or 64 × 32 px.',
            invalid_arms: 'Choose Wide or Slim.',
            legacy_arms: 'For a 64 × 32 skin, set Source arms to Wide.',
            invalid_username: 'Enter a Java username (1–16 letters, numbers or underscores).',
            network_reason: 'Look up the Java username and download the active skin from Minecraft.',
            network_denied: 'Network access denied. Choose Local PNG instead.',
            network_error: 'Could not load the skin. Retry or choose Local PNG.',
            rate_limit: 'Minecraft is busy. Retry later or choose Local PNG.',
            not_found: 'Player not found. Check the Java username.',
            no_skin: 'No custom skin for this player. Choose Local PNG.',
            no_project: 'Open a project before adding the texture.',
            add_failed: 'Could not add the texture. Check the active project and retry.',
            previous: 'Previous PNG retained.',
            requires_manager: 'Skin Workshop requires Light Manager.'
        },
        es: {
            player: 'Jugador', png: 'PNG local', username: 'Usuario de Java', source: 'Origen de la skin',
            file: 'Archivo PNG', open: 'Elegir PNG…', change: 'Cambiar PNG', input_arms: 'Brazos de origen', output: 'Salida', both: 'Ambas',
            wide: 'Wide · 4 px', slim: 'Slim · 3 px', save: 'Guardar PNG', add: 'Añadir al proyecto',
            generate: 'Generar', close: 'Cerrar', working: 'Preparando skin…', added: 'Textura añadida al proyecto.',
            legacy: 'Convertida desde 64 × 32', web: 'Abre una skin de Minecraft Java. La búsqueda por usuario está disponible en Desktop.',
            ready: 'Busca la skin activa de Java o abre un PNG local.', pick_first: 'Elige una skin PNG de Java (64 × 64 o 64 × 32 px).',
            invalid_png: 'Elige un PNG válido de hasta 512 KB.',
            invalid_size: 'Elige una skin de Java de 64 × 64 o 64 × 32 px.',
            invalid_arms: 'Elige Wide o Slim.',
            legacy_arms: 'Para una skin de 64 × 32, elige Wide en Brazos de origen.',
            invalid_username: 'Escribe un usuario de Java (1 a 16 letras, números o guiones bajos).',
            network_reason: 'Buscar el usuario de Java y descargar su skin activa de Minecraft.',
            network_denied: 'Sin permiso de red. Elige PNG local.',
            network_error: 'No se pudo cargar la skin. Reintenta o elige PNG local.',
            rate_limit: 'Minecraft limita las solicitudes. Reintenta más tarde o elige PNG local.',
            not_found: 'No se encontró al jugador. Revisa el usuario de Java.',
            no_skin: 'Este jugador no tiene una skin personalizada. Elige PNG local.',
            no_project: 'Abre un proyecto antes de añadir la textura.',
            add_failed: 'No se pudo añadir la textura. Revisa el proyecto activo y reintenta.',
            previous: 'Se conserva el PNG anterior.',
            requires_manager: 'Skin Workshop requiere Light Manager.'
        }
    };

    Plugin.register(ID, {
        title, author: 'MidFord', description: 'Find Minecraft Java skins and create Wide and Slim variants.',
        variant: 'both', icon: PLUGIN_ICON, version: VERSION, min_version: '5.2.0',
        onload() {
            // Local suite modules have no separate plugin-store about.md.
            if (this.source === 'file') this.new_repository_format = false;
            enabled = true;
            for (const [locale, entries] of Object.entries(strings)) {
                Language.addTranslations(locale, Object.fromEntries(Object.entries(entries).map(([key, value]) => [ID + '.' + key, value])));
            }
            action = new Action(ID + '_open', {name: 'Skin Workshop', icon: 'face', click: open});
            MenuBar.addAction(action, 'view');
            const textureToolbar = globalThis.Toolbars?.texturelist;
            if (textureToolbar) {
                const createIndex = textureToolbar.children.findIndex(item => item?.id === 'create_texture');
                textureToolbar.add(action, createIndex < 0 ? undefined : createIndex + 1);
            }
            css = Blockbench.addCSS(`
                .lf-skin-workshop-file .light_manager_action_button { flex-basis: 57%; justify-content: flex-start; text-align: start; }
                .lf-skin-workshop-file .light_manager_action_button > .icon { flex: none; }
                .lf-skin-workshop-file .light_manager_action_button > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
                .lf-skin-workshop-status { color: var(--color-subtle_text); margin: 6px 4px; overflow-wrap: anywhere; }
                .lf-skin-workshop-results { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr)); gap: 8px; }
                .lf-skin-workshop-result { display: grid; justify-items: center; gap: 8px; padding: 12px 8px; border: 1px solid var(--color-border); border-radius: 8px; }
                .lf-skin-workshop-result img { width: 64px; height: 128px; image-rendering: pixelated; object-fit: contain; }
                .lf-skin-workshop-result > div { display: flex; gap: 6px; flex-wrap: wrap; justify-content: center; }
            .dialog .lf-skin-workshop-result button { box-shadow: none; min-width: 0; }
            .dialog .lf-skin-workshop-result button:focus-visible { outline: 1px solid var(--color-accent); }
            `);
            window.LightflowSkinWorkshop = Object.freeze({lookup, convert, addToProject, pngURL});
        },
        onunload() {
            enabled = false;
            if (active) close(active);
            for (const request of network) request.destroy(new Error('Skin Workshop unloaded.'));
            network.clear();
            action?.delete();
            css?.delete();
            delete window.LightflowSkinWorkshop;
        }
    });
})();

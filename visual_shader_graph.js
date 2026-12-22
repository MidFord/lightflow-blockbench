(function () {
    'use strict';

    const PLUGIN_ICON = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABwAAAAcCAYAAAByDd+UAAABU0lEQVR4AeyUO0gDQRCG/71CEERQMSBIfGBpFwQrO7VJr4WdpExrZyES0NrSUovYp7OzEsTORrDQIAoKFiLYiBsm3ITdZJLbR0h1Cx+zN7cz37LFJBjxyoVDf3DrSb8Pte7HWflcMzG3sIQxjVxrRWHz7h8MN5q93wNTn/vVnPeNotC3ic95Z+Fn6RKPMxc+vcWzorC4loC52WmCWDrZQqm+jYnrjzaNhxfNVI9OtYloSpOiMP3XCesr8+gH0rVcmAKBjGUJJ4+V6iaj3vu3JfSuDijIhQGPNrgk6knHagk2roqo/R1g/63ShvY0j3nuUjSv4CS8fXqFhNnIdZ8pLK8uKJOfzQIIyrGE5y5FzlH8eu4duZlCKpQIHeDBQukSLjlv4e77uGJYwHOXIucoTi8qChbeQqs64CNK2D13ze9qo6IY815RQrOR6z4Xur6U87kWAAAA//9Ef09NAAAABklEQVQDAF01mjl5DnHyAAAAAElFTkSuQmCC';
    const PLUGIN_ID = 'visual_shader_graph';
    if (globalThis.LightflowLifecycle?.reuseStartupFile?.(PLUGIN_ID)) return;
    const GRAPH_FORMAT = 'lightflow_visual_shader_graph';
    const GRAPH_FORMAT_VERSION = 3;
    const GRAPH_NODE_METRICS = Object.freeze({ border:1, header:36, meta:26, body:6, port:24, row:32, vector:28 });
    const GRAPH_PROJECT_PROPERTY = 'lf_visual_shader_graphs_json';
    const GRAPH_UNDO_ASPECT = 'lf_visual_shader_graphs';
    const GENERATED_MATERIAL_PREFIX = 'vsg_material_';
    const MAX_GRAPH_BYTES = 8 * 1024 * 1024;
    const MAX_PROJECT_GRAPH_BYTES = 32 * 1024 * 1024;
    const MAX_GRAPH_NODES = 2048;
    const MAX_GRAPH_EDGES = 8192;
    const MAX_EXPRESSION_CHARS = 256 * 1024;
    const MAX_GENERATED_SHADER_CHARS = 2 * 1024 * 1024;

    const TYPE_META = Object.freeze({
        any: { label: 'Any', color: '#9aa0aa', rank: 0 },
        bool: { label: 'Boolean', color: '#c78fea', rank: 1 },
        float: { label: 'Float', color: '#83c99b', rank: 1 },
        vec2: { label: 'Vector 2', color: '#e2bd6c', rank: 2 },
        vec3: { label: 'Vector 3', color: '#68b6cf', rank: 3 },
        color: { label: 'Color', color: '#d98f9b', rank: 3 },
        vec4: { label: 'Vector 4', color: '#bd9ae0', rank: 4 },
        texture: { label: 'Texture 2D', color: '#ca9d68', rank: 0 },
        int: { label: 'Integer', color: '#9ac47f', rank: 1 }
    });

    const CATEGORY_META = Object.freeze({
        output: { label: 'Output', icon: 'output', color: '#d8796f' },
        input: { label: 'Input', icon: 'input', color: '#6aa7c8' },
        stage: { label: 'Stage I/O', icon: 'swap_vert', color: '#5f9ed1' },
        parameter: { label: 'Parameters', icon: 'tune', color: '#b890cf' },
        texture: { label: 'Texture', icon: 'texture', color: '#c99664' },
        math: { label: 'Math', icon: 'calculate', color: '#7db991' },
        vector: { label: 'Vector', icon: 'open_with', color: '#68aebd' },
        color: { label: 'Color', icon: 'palette', color: '#ce8491' },
        lighting: { label: 'Lighting', icon: 'light_mode', color: '#d0ae63' },
        scene: { label: 'Scene & Screen', icon: 'layers', color: '#6fa6cf' },
        utility: { label: 'Utility', icon: 'construction', color: '#8c97a7' },
        advanced: { label: 'Advanced', icon: 'code', color: '#9a83be' }
    });

    const EN = {
        title: 'Visual Shader Graph',
        mode: 'Shader Graph',
        library: 'Node Library',
        inspector: 'Graph Inspector',
        empty_title: 'No shader graph yet',
        empty_inspector: 'Graph settings appear here.',
        empty_library: 'Create or import a graph to browse nodes.',
        empty_body: 'Start from a preset or import an existing graph.',
        start_surface: 'Start with Lightflow Surface',
        glsl_failed: 'The shader code did not compile. The last working material is still available if one was compiled.',
        glsl_unavailable: 'Open a 3D viewport with WebGL to check custom shader code.',
        create_graph: 'Create Graph',
        new_graph: 'New Graph',
        import_graph: 'Import Graph',
        export_graph: 'Export Graph',
        export_material: 'Export Material',
        compile: 'Compile',
        apply_global: 'Apply Globally',
        apply_selection: 'Apply to Selection',
        validate: 'Validate',
        delete_graph: 'Delete Graph',
        duplicate_graph: 'Duplicate Graph',
        fit_graph: 'Frame All',
        zoom_in: 'Zoom In',
        zoom_out: 'Zoom Out',
        live_preview: 'Live Preview',
        graph_name: 'Graph Name',
        material_id: 'Material ID',
        graph_settings: 'Graph Settings',
        node_settings: 'Node Settings',
        input_defaults: 'Unconnected Inputs',
        diagnostics: 'Diagnostics',
        no_diagnostics: 'Graph is structurally valid.',
        no_selection: 'Select a node to edit its properties.',
        preset: 'Preset',
        presets: 'Graph Presets',
        exact_preset: 'Exact Shader Architect Preset',
        graph_native: 'Graph Native',
        ready: 'Ready',
        dirty: 'Changes not compiled',
        compiling: 'Compiling',
        compiled: 'Compiled',
        error: 'Error',
        warning: 'Warning',
        non_persistent: 'Visual Shader Graph data is session-only in this format. Save as .bbmodel to preserve it.',
        dependencies_missing: 'Visual Shader Graph requires Light Manager and Shader Architect.',
        select_elements: 'Select at least one renderable element first.',
        graph_imported: 'Shader graph imported.',
        material_exported: 'Compiled material ready for export.',
        confirm_delete_graph: 'Delete this shader graph? This can be undone.',
        add_uniform_port: 'Expose Uniform',
        remove_port: 'Remove Port',
        keyboard_help: 'Delete removes selected nodes. Ctrl/Cmd+C, V and D copy, paste and duplicate. F frames the graph. Enter on an output starts an accessible connection; Escape cancels it.',
        box_select_help: 'Ctrl/Cmd+drag on the canvas selects a rectangle. Shift+drag adds to the selection. Escape cancels.',
        fold_node: 'Fold node',
        expand_node: 'Expand node',
        connect_from: 'Start connection from',
        connect_to: 'Connect to',
        connection_failed: 'These ports are not type-compatible.',
        connection_cycle: 'This connection would create a loop.',
        graph_files: 'Graph Files',
        graph_edit: 'Edit Graph',
        graph_view: 'Graph View',
        graph_kind: 'Graph Type',
        material_graph: 'Material Graph',
        grid_size: 'Grid Size',
        alpha_opaque: 'Opaque',
        alpha_cutout: 'Cutout',
        alpha_blend: 'Blend',
        alpha_additive: 'Additive',
        live_preview_help: 'Use Apply to choose where the material appears. Live preview updates those assignments as you edit.',
        focus_connection: 'Show Connection',
        subgraph_validated: 'Subgraph validated.',
        import_partial: 'Some graph files could not be imported.',
        missing_subgraph_export: 'A required subgraph is missing.',
        search_nodes: 'Search nodes',
        no_node_matches: 'No matching nodes.',
        quick_add: 'Quick Add',
        subgraph: 'Subgraph',
        subgraphs: 'Subgraphs',
        edit_subgraph: 'Open Subgraph',
        reset_view: 'Reset Zoom',
        resource_matches: 'Matching Resources',
        surface_output_missing: 'Add one Surface Output or Preset Output node.',
        graph_too_large: 'The graph exceeds the safe import limit.',
        graph_expression_too_complex: 'The generated shader expression is too complex. Split or simplify the repeated branches.',
        invalid_graph_format: 'This file is not a Lightflow Visual Shader Graph.',
        unsupported_graph_version: 'This shader graph was created by a newer, unsupported plugin version.',
        compile_failed: 'The graph could not be compiled.',
        compile_success: 'Shader graph compiled.',
        apply_success: 'Compiled shader applied.',
        material_id_conflict: 'The Material ID is already owned by another Shader Architect material.',
        stage_mismatch: 'This node cannot be evaluated in the connected shader stage.',
        preset_base_missing: 'The referenced Shader Architect preset is unavailable.',
        preset_constant_only: 'Exact preset inputs only accept parameter values or reroutes; use a Graph Native surface for dynamic expressions.',
        preset_connections_repaired: 'Invalid preset connections were repaired.',
        exact_preset_note: 'This output clones the exact Shader Architect shader. Connected parameter nodes override exposed uniforms without rewriting its GLSL.',
        recent: 'Recent',
        search_nodes_commands: 'Search nodes or commands',
        graph: 'Graph',
        node: 'Node',
        selected_node: 'Selected Node',
        node_properties_heading: 'Properties',
        graph_summary: 'Graph Summary',
        node_count: 'Nodes',
        connection_count: 'Connections',
        last_compiled: 'Last Compiled',
        not_compiled: 'Not compiled',
        just_now: 'Just now',
        copy_material_id: 'Copy Material ID',
        material_id_copied: 'Material ID copied.',
        graph_actions: 'Graph Actions',
        apply: 'Apply',
        more: 'More',
        center_node: 'Center Node',
        view_all_diagnostics: 'View All Diagnostics',
        keyboard_shortcuts: 'Keyboard Shortcuts',
        zoom: 'Zoom',
        connections: 'connections',
        nodes: 'nodes',
        compiled_in: 'Compiled in',
        all_presets: 'All Presets',
        alpha_mode: 'Alpha Mode',
        control_slider: 'slider',
        control_value: 'value',
        control_on: 'On',
        control_off: 'Off',
        resize_node: 'Resize node',
        title_override: 'Title Override',
        connected: 'Connected',
        preview_size: 'Preview Size',
        preview_last_compiled: 'Showing last compiled graph',
        preview_compile_material: 'Compile a material graph to preview it here',
        preview_small: 'Small Preview',
        preview_medium: 'Medium Preview',
        preview_large: 'Large Preview',
        disconnect: 'Disconnect',
        disconnect_input: 'Disconnect Input',
        disconnect_output: 'Disconnect Output',
        disconnect_node: 'Disconnect All',
        delete_node: 'Delete Node',
        duplicate_node: 'Duplicate Node',
        copy_node: 'Copy Node',
        node_actions: 'Node Actions',
        connection_actions: 'Connection Actions',
        move_node_help: 'Use arrow keys to move between nodes. Hold Shift and use the arrow keys to move the selected node.',
        resources: 'Resources / Blackboard',
        auto_layout: 'Auto Layout',
        snap_grid: 'Snap to Grid',
        space_nodes: 'Separate Overlapping Nodes',
        create_group: 'Group Selection',
        ungroup: 'Ungroup',
        create_subgraph: 'Create Sub Graph'
    };

    const ES = {
        disconnect: 'Desconectar',
        disconnect_input: 'Desconectar Entrada',
        disconnect_output: 'Desconectar Salida',
        disconnect_node: 'Desconectar Todo',
        delete_node: 'Eliminar Nodo',
        duplicate_node: 'Duplicar Nodo',
        copy_node: 'Copiar Nodo',
        node_actions: 'Acciones del Nodo',
        connection_actions: 'Acciones de la Conexion',
        title: 'Grafo Visual de Shaders',
        mode: 'Grafo de Shaders',
        library: 'Biblioteca de Nodos',
        inspector: 'Inspector del Grafo',
        empty_title: 'Aún no hay ningún grafo',
        empty_inspector: 'Aquí aparecen los ajustes del grafo.',
        empty_library: 'Crea o importa un grafo para ver los nodos.',
        empty_body: 'Empieza con un preset o importa un grafo existente.',
        start_surface: 'Empezar con Lightflow Surface',
        glsl_failed: 'El código del shader no compiló. Si ya había un material compilado, sigue disponible.',
        glsl_unavailable: 'Abre una vista 3D con WebGL para comprobar el código personalizado.',
        create_graph: 'Crear Grafo',
        new_graph: 'Nuevo Grafo',
        import_graph: 'Importar Grafo',
        export_graph: 'Exportar Grafo',
        export_material: 'Exportar Material',
        compile: 'Compilar',
        apply_global: 'Aplicar Globalmente',
        apply_selection: 'Aplicar a la Selección',
        validate: 'Validar',
        delete_graph: 'Eliminar Grafo',
        duplicate_graph: 'Duplicar Grafo',
        fit_graph: 'Encuadrar Todo',
        zoom_in: 'Acercar',
        zoom_out: 'Alejar',
        live_preview: 'Preview en Vivo',
        graph_name: 'Nombre del Grafo',
        material_id: 'ID del Material',
        graph_settings: 'Configuración del Grafo',
        node_settings: 'Configuración del Nodo',
        input_defaults: 'Entradas sin Conectar',
        diagnostics: 'Diagnóstico',
        no_diagnostics: 'El grafo es estructuralmente válido.',
        no_selection: 'Selecciona un nodo para editar sus propiedades.',
        preset: 'Preset',
        presets: 'Presets de Grafo',
        exact_preset: 'Preset Exacto de Shader Architect',
        graph_native: 'Nativo del Grafo',
        ready: 'Listo',
        dirty: 'Cambios sin compilar',
        compiling: 'Compilando',
        compiled: 'Compilado',
        error: 'Error',
        warning: 'Advertencia',
        non_persistent: 'Los datos del Grafo Visual son temporales en este formato. Guarda como .bbmodel para conservarlos.',
        dependencies_missing: 'Visual Shader Graph requiere Light Manager y Shader Architect.',
        select_elements: 'Primero selecciona al menos un elemento renderizable.',
        graph_imported: 'Grafo de shaders importado.',
        material_exported: 'El material compilado está listo para exportarse.',
        confirm_delete_graph: '¿Eliminar este grafo de shaders? Puedes deshacerlo.',
        add_uniform_port: 'Exponer Uniform',
        remove_port: 'Eliminar Puerto',
        keyboard_help: 'Supr elimina nodos. Ctrl/Cmd+C, V y D copia, pega y duplica. F encuadra el grafo. Enter en una salida inicia una conexión accesible; Escape la cancela.',
        box_select_help: 'Arrastra el fondo con Ctrl/Cmd para seleccionar un rectángulo. Con Mayús añades a la selección. Escape cancela.',
        fold_node: 'Plegar nodo',
        expand_node: 'Expandir nodo',
        connect_from: 'Iniciar conexión desde',
        connect_to: 'Conectar a',
        connection_failed: 'Estos puertos no son compatibles por tipo.',
        connection_cycle: 'Esta conexión formaría un ciclo.',
        graph_files: 'Archivos del grafo',
        graph_edit: 'Editar grafo',
        graph_view: 'Vista del grafo',
        graph_kind: 'Tipo de grafo',
        material_graph: 'Grafo de material',
        grid_size: 'Tamaño de cuadrícula',
        alpha_opaque: 'Opaco',
        alpha_cutout: 'Recorte',
        alpha_blend: 'Transparencia',
        alpha_additive: 'Aditivo',
        live_preview_help: 'Usa Aplicar para elegir dónde se muestra el material. La vista en vivo actualiza esas asignaciones mientras editas.',
        focus_connection: 'Mostrar conexión',
        subgraph_validated: 'Subgrafo validado.',
        import_partial: 'No se pudieron importar algunos archivos de grafo.',
        missing_subgraph_export: 'Falta un subgrafo requerido.',
        search_nodes: 'Buscar nodos',
        no_node_matches: 'No hay nodos que coincidan.',
        quick_add: 'Añadir rápido',
        subgraph: 'Subgrafo',
        subgraphs: 'Subgrafos',
        edit_subgraph: 'Abrir subgrafo',
        reset_view: 'Restablecer zoom',
        resource_matches: 'Recursos coincidentes',
        surface_output_missing: 'Agrega un nodo Surface Output o Preset Output.',
        graph_too_large: 'El grafo supera el límite seguro de importación.',
        graph_expression_too_complex: 'La expresión generada es demasiado compleja. Divide o simplifica las ramas repetidas.',
        invalid_graph_format: 'Este archivo no es un Grafo Visual de Shaders de Lightflow.',
        unsupported_graph_version: 'Este grafo fue creado con una versión más nueva y no compatible del plugin.',
        compile_failed: 'No fue posible compilar el grafo.',
        compile_success: 'Grafo de shaders compilado.',
        apply_success: 'Shader compilado y aplicado.',
        material_id_conflict: 'El ID de Material ya pertenece a otro material de Shader Architect.',
        stage_mismatch: 'Este nodo no puede evaluarse en la etapa del shader donde está conectado.',
        preset_base_missing: 'El preset de Shader Architect referenciado no está disponible.',
        preset_constant_only: 'Las entradas de presets exactos solo aceptan parámetros o reroutes; usa una superficie Nativa del Grafo para expresiones dinámicas.',
        exact_preset_note: 'Esta salida clona el shader exacto de Shader Architect. Los parámetros conectados reemplazan uniforms expuestos sin reescribir su GLSL.',
        recent: 'Recientes',
        search_nodes_commands: 'Buscar nodos o comandos',
        graph: 'Grafo',
        node: 'Nodo',
        selected_node: 'Nodo Seleccionado',
        node_properties_heading: 'Propiedades',
        graph_summary: 'Resumen del Grafo',
        node_count: 'Nodos',
        connection_count: 'Conexiones',
        last_compiled: 'Última Compilación',
        not_compiled: 'Sin compilar',
        just_now: 'Ahora',
        copy_material_id: 'Copiar ID del Material',
        material_id_copied: 'ID del Material copiado.',
        graph_actions: 'Acciones del Grafo',
        apply: 'Aplicar',
        more: 'Más',
        center_node: 'Centrar Nodo',
        view_all_diagnostics: 'Ver Todo el Diagnóstico',
        keyboard_shortcuts: 'Atajos de Teclado',
        zoom: 'Zoom',
        connections: 'conexiones',
        nodes: 'nodos',
        compiled_in: 'Compilado en',
        all_presets: 'Todos los Presets',
        alpha_mode: 'Modo Alfa',
        control_slider: 'deslizador',
        control_value: 'valor',
        control_on: 'Activado',
        control_off: 'Desactivado',
        resize_node: 'Redimensionar nodo',
        title_override: 'Título Personalizado',
        connected: 'Conectado',
        preview_size: 'Tamaño del Preview',
        preview_last_compiled: 'Mostrando el último grafo compilado',
        preview_compile_material: 'Compila un grafo de material para verlo aquí',
        preview_small: 'Preview Pequeño',
        preview_medium: 'Preview Mediano',
        preview_large: 'Preview Grande',
        move_node_help: 'Usa las flechas para moverte entre nodos. Mantén Shift y usa las flechas para mover el nodo seleccionado.',
        resources: 'Recursos / Blackboard',
        auto_layout: 'Organizar Automáticamente',
        snap_grid: 'Ajustar a Cuadrícula',
        space_nodes: 'Separar nodos superpuestos',
        create_group: 'Agrupar Selección',
        ungroup: 'Desagrupar',
        create_subgraph: 'Crear Subgrafo'
    };

    function isSpanish() {
        const language = String(
            (typeof settings !== 'undefined' && settings.language && settings.language.value) ||
            (typeof Blockbench !== 'undefined' && Blockbench.language) ||
            (typeof navigator !== 'undefined' && navigator.language) ||
            'en'
        ).toLowerCase();
        return language.startsWith('es');
    }

    function tr(key) {
        const table = isSpanish() ? ES : EN;
        return table[key] || EN[key] || key;
    }

    function makeId(prefix = 'vsg') {
        if (typeof guid === 'function') return guid();
        const random = Math.random().toString(36).slice(2, 10);
        return `${prefix}_${Date.now().toString(36)}_${random}`;
    }

    function deepClone(value) {
        if (value === undefined) return undefined;
        return JSON.parse(JSON.stringify(value));
    }

    function clampNumber(value, min, max, fallback = 0) {
        const number = Number(value);
        if (!Number.isFinite(number)) return fallback;
        return Math.min(max, Math.max(min, number));
    }

    function safeIdentifier(value, fallback = 'Value') {
        let clean = String(value || '')
            .replace(/[^a-zA-Z0-9_]+/g, '_')
            .replace(/_+/g, '_')
            .replace(/^_+|_+$/g, '');
        if (clean && !/^[a-zA-Z_]/.test(clean)) clean = `_${clean}`;
        return String(clean || fallback).slice(0, 96);
    }

    function generatedMaterialId(graphId) {
        return safeIdentifier(`${GENERATED_MATERIAL_PREFIX}${graphId}`, `${GENERATED_MATERIAL_PREFIX}graph`);
    }

    function materialIdForGraph(graph) {
        return safeIdentifier(graph?.settings?.materialId, '') || generatedMaterialId(graph?.id || makeId('graph'));
    }

    function graphOwnerToken(graphId) {
        let hash = 2166136261;
        for (const character of String(graphId || '')) {
            hash ^= character.charCodeAt(0);
            hash = Math.imul(hash, 16777619);
        }
        return hash >>> 0;
    }

    function compileGraphRenderState(graph, outputNode) {
        if (!graph) return null;
        const node = outputNode || graph.nodes.find(entry => entry.type === 'surface_output' || entry.type === 'preset_output');
        if (!node) return null;
        return {
            doubleSided: !!node.data.doubleSided,
            depthWrite: node.data.depthWrite !== false,
            transparent: graph.settings.alphaMode === 'blend' ||
                (node.type === 'preset_output' && graph.settings.alphaMode === 'additive')
        };
    }

    const port = (id, name, type, defaultValue, extra = {}) => Object.freeze(Object.assign({
        id, name, type, default: defaultValue
    }, extra));

    const nodeDef = (title, category, inputs, outputs, options = {}) => Object.freeze(Object.assign({
        title,
        category,
        icon: CATEGORY_META[category]?.icon || 'circle',
        color: CATEGORY_META[category]?.color || '#8c97a7',
        width: 210,
        inputs: inputs || [],
        outputs: outputs || [],
        defaults: {},
        properties: []
    }, options));

    const NODE_DEFINITIONS = Object.freeze({
        vertex_output: nodeDef('Vertex Output', 'stage', [
            port('position', 'Object Position', 'vec3', [0, 0, 0], { stage: 'vertex', binding: 'position' }),
            port('normal', 'Object Normal', 'vec3', [0, 1, 0], { stage: 'vertex', binding: 'normal' })
        ], [], {
            icon: 'vertical_align_top',
            width: 238,
            stages: ['vertex'],
            defaults: { positionMode: 'absolute' },
            properties: [
                { key: 'positionMode', label: 'Position Mode', type: 'select', options: {
                    absolute: 'Absolute Object Position',
                    offset: 'Offset From Geometry'
                } }
            ]
        }),
        surface_output: nodeDef('Fragment / Surface Output', 'output', [
            port('baseColor', 'Base Color', 'color', [1, 1, 1]),
            port('alpha', 'Alpha', 'float', 1),
            port('normal', 'World Normal', 'vec3', [0, 0, 0]),
            port('emission', 'Emission', 'color', [0, 0, 0]),
            port('metallic', 'Metallic', 'float', 0),
            port('roughness', 'Roughness', 'float', 0.65),
            port('occlusion', 'Occlusion', 'float', 1),
            port('alphaClip', 'Alpha Clip', 'float', 0.01),
            port('vertexOffset', 'Vertex Offset', 'vec3', [0, 0, 0], { stage: 'vertex' })
        ], [], {
            icon: 'output',
            width: 238,
            defaults: { lightingModel: 'pbr', doubleSided: false, depthWrite: true },
            properties: [
                { key: 'lightingModel', label: 'Lighting Model', type: 'select', options: {
                    pbr: 'PBR', lightflow: 'Lightflow', toon: 'Toon', unlit: 'Unlit'
                } },
                { key: 'doubleSided', label: 'Double Sided', type: 'checkbox' },
                { key: 'depthWrite', label: 'Write Depth', type: 'checkbox' }
            ]
        }),
        preset_output: nodeDef('Preset Output', 'output', [], [], {
            icon: 'architecture',
            width: 248,
            defaults: { baseMaterialId: 'lightflow', uniformPorts: [], doubleSided: false, depthWrite: true },
            properties: [
                { key: 'baseMaterialId', label: 'Base Material', type: 'material' },
                { key: 'doubleSided', label: 'Double Sided', type: 'checkbox' },
                { key: 'depthWrite', label: 'Write Depth', type: 'checkbox' }
            ]
        }),
        project_texture: nodeDef('Project Texture', 'texture', [], [
            port('texture', 'Texture', 'texture', null)
        ], { icon: 'texture', width: 188 }),
        texture_parameter: nodeDef('Texture Parameter', 'parameter', [], [
            port('texture', 'Texture', 'texture', null)
        ], {
            icon: 'image',
            defaults: { name: 'Texture', textureUuid: '', expose: true },
            properties: [
                { key: 'name', label: 'Parameter Name', type: 'text' },
                { key: 'textureUuid', label: 'Texture', type: 'texture' },
                { key: 'expose', label: 'Expose in Material', type: 'checkbox' }
            ]
        }),
        float_parameter: nodeDef('Float Parameter', 'parameter', [], [
            port('value', 'Value', 'float', 0)
        ], {
            defaults: { name: 'Float', value: 0, min: 0, max: 1, step: 0.01, expose: true },
            properties: [
                { key: 'name', label: 'Parameter Name', type: 'text' },
                { key: 'value', label: 'Default Value', type: 'number' },
                { key: 'min', label: 'Minimum', type: 'number' },
                { key: 'max', label: 'Maximum', type: 'number' },
                { key: 'step', label: 'Step', type: 'number' },
                { key: 'expose', label: 'Expose in Material', type: 'checkbox' }
            ]
        }),
        bool_parameter: nodeDef('Boolean Parameter', 'parameter', [], [
            port('value', 'Value', 'bool', false)
        ], {
            defaults: { name: 'Toggle', value: false, expose: true },
            properties: [
                { key: 'name', label: 'Parameter Name', type: 'text' },
                { key: 'value', label: 'Default Value', type: 'checkbox' },
                { key: 'expose', label: 'Expose in Material', type: 'checkbox' }
            ]
        }),
        color_parameter: nodeDef('Color Parameter', 'parameter', [], [
            port('value', 'Color', 'color', [1, 1, 1])
        ], {
            defaults: { name: 'Color', value: [1, 1, 1], hex: '#ffffff', expose: true },
            properties: [
                { key: 'name', label: 'Parameter Name', type: 'text' },
                { key: 'hex', label: 'Default Color', type: 'color' },
                { key: 'expose', label: 'Expose in Material', type: 'checkbox' }
            ]
        }),
        vector2_parameter: nodeDef('Vector 2 Parameter', 'parameter', [], [
            port('value', 'Vector', 'vec2', [0, 0])
        ], {
            defaults: { name: 'Vector2', value: [0, 0], expose: true },
            properties: [
                { key: 'name', label: 'Parameter Name', type: 'text' },
                { key: 'value', label: 'Default Vector', type: 'vec2' },
                { key: 'expose', label: 'Expose in Material', type: 'checkbox' }
            ]
        }),
        vector3_parameter: nodeDef('Vector 3 Parameter', 'parameter', [], [
            port('value', 'Vector', 'vec3', [0, 0, 0])
        ], {
            defaults: { name: 'Vector3', value: [0, 0, 0], expose: true },
            properties: [
                { key: 'name', label: 'Parameter Name', type: 'text' },
                { key: 'value', label: 'Default Vector', type: 'vec3' },
                { key: 'expose', label: 'Expose in Material', type: 'checkbox' }
            ]
        }),
        vector4_parameter: nodeDef('Vector 4 Parameter', 'parameter', [], [
            port('value', 'Vector', 'vec4', [0, 0, 0, 1])
        ], {
            defaults: { name: 'Vector4', value: [0, 0, 0, 1], expose: true },
            properties: [
                { key: 'name', label: 'Parameter Name', type: 'text' },
                { key: 'value', label: 'Default Vector', type: 'vec4' },
                { key: 'expose', label: 'Expose in Material', type: 'checkbox' }
            ]
        }),
        uv: nodeDef('UV', 'input', [], [port('uv', 'UV', 'vec2', [0, 0])], { icon: 'grid_4x4' }),
        time: nodeDef('Time', 'input', [], [port('time', 'Time', 'float', 0)], { icon: 'schedule' }),
        world_position: nodeDef('World Position', 'input', [], [port('position', 'Position', 'vec3', [0, 0, 0])], { icon: 'language' }),
        world_normal: nodeDef('World Normal', 'input', [], [port('normal', 'Normal', 'vec3', [0, 1, 0])], { icon: 'north_east' }),
        view_direction: nodeDef('View Direction', 'input', [], [port('direction', 'Direction', 'vec3', [0, 0, 1])], { icon: 'visibility' }),
        camera_position: nodeDef('Camera Position', 'input', [], [port('position', 'Position', 'vec3', [0, 0, 0])], { icon: 'photo_camera' }),
        vertex_position: nodeDef('Vertex Position', 'input', [], [port('position', 'Position', 'vec3', [0, 0, 0])], { icon: 'scatter_plot', stages: ['vertex'] }),
        vertex_normal: nodeDef('Vertex Normal', 'input', [], [port('normal', 'Normal', 'vec3', [0, 1, 0])], { icon: 'navigation', stages: ['vertex'] }),
        vertex_tangent: nodeDef('Vertex Tangent', 'input', [], [port('tangent', 'Tangent', 'vec3', [1, 0, 0])], { icon: 'trending_flat', stages: ['vertex'] }),
        vertex_color: nodeDef('Vertex Color', 'input', [], [port('color', 'Color', 'vec4', [1, 1, 1, 1])], { icon: 'palette', stages: ['vertex'] }),
        uv_channel: nodeDef('UV Channel', 'input', [], [port('uv', 'UV', 'vec2', [0, 0])], {
            icon: 'grid_4x4',
            stages: ['vertex'],
            defaults: { channel: '0' },
            properties: [
                { key: 'channel', label: 'Channel', type: 'select', options: { '0': 'UV0', '1': 'UV1', '2': 'UV2', '3': 'UV3' } }
            ]
        }),
        geometry_attribute: nodeDef('Geometry Attribute', 'stage', [], [port('value', 'Value', 'float', 0)], {
            icon: 'data_object',
            width: 230,
            stages: ['vertex'],
            defaults: { attributeName: 'customAttribute', attributeType: 'float' },
            properties: [
                { key: 'attributeName', label: 'Attribute Name', type: 'text' },
                { key: 'attributeType', label: 'Attribute Type', type: 'select', options: {
                    float: 'Float', vec2: 'Vector 2', vec3: 'Vector 3', vec4: 'Vector 4'
                } }
            ]
        }),
        varying: nodeDef('Vertex → Fragment', 'stage', [port('in', 'Vertex Value', 'float', 0, { stage: 'vertex' })], [port('out', 'Fragment Value', 'float', 0, { stage: 'fragment' })], {
            icon: 'swap_vert',
            width: 230,
            stages: ['vertex', 'fragment'],
            defaults: { name: 'Varying', valueType: 'float' },
            properties: [
                { key: 'name', label: 'Varying Name', type: 'text' },
                { key: 'valueType', label: 'Value Type', type: 'select', options: {
                    float: 'Float', vec2: 'Vector 2', vec3: 'Vector 3', vec4: 'Vector 4', color: 'Color'
                } }
            ]
        }),
        uniform_reference: nodeDef('Uniform Reference', 'parameter', [], [port('value', 'Value', 'float', 0)], {
            icon: 'tune',
            width: 230,
            defaults: { name: 'uCustom', uniformType: 'float', value: 0, expose: false },
            properties: [
                { key: 'name', label: 'Uniform Name', type: 'text' },
                { key: 'uniformType', label: 'Uniform Type', type: 'select', options: {
                    bool: 'Boolean', int: 'Integer', float: 'Float', vec2: 'Vector 2', vec3: 'Vector 3', vec4: 'Vector 4', color: 'Color'
                } },
                { key: 'value', label: 'Default Value', type: 'text' },
                { key: 'expose', label: 'Expose in Material', type: 'checkbox' }
            ]
        }),
        fragment_coordinate: nodeDef('Fragment Coordinate', 'input', [], [port('coord', 'Frag Coord', 'vec4', [0, 0, 0, 1])], { icon: 'my_location', stages: ['fragment'] }),
        front_facing: nodeDef('Front Facing', 'input', [], [port('front', 'Front', 'bool', true)], { icon: 'flip', stages: ['fragment'] }),
        normalized_face_uv: nodeDef('Normalized Face UV', 'input', [], [port('uv', 'Face UV', 'vec2', [0, 0])], { icon: 'crop_free', width: 220 }),
        face_size: nodeDef('Face Size', 'input', [], [port('size', 'Face Size', 'vec2', [1, 1])], { icon: 'aspect_ratio', width: 190 }),
        global_face_size: nodeDef('Global Face Size', 'input', [], [port('size', 'Global Face Size', 'vec2', [1, 1])], { icon: 'straighten', width: 220 }),
        uv_size: nodeDef('UV Size', 'input', [], [port('size', 'UV Size', 'vec2', [1, 1])], { icon: 'texture', width: 190 }),
        normalized_uv_size: nodeDef('Normalized UV Size', 'input', [], [port('size', 'Normalized UV Region', 'vec2', [1, 1])], { icon: 'aspect_ratio', width: 225 }),
        auto_tile_state: nodeDef('Auto Tile State', 'input', [], [port('enabled', 'Auto Tile', 'float', 0)], { icon: 'grid_on', width: 200 }),
        texture_size: nodeDef('Texture Size', 'input', [], [port('size', 'Texture Size', 'vec2', [16, 16])], { icon: 'photo_size_select_large', width: 205 }),
        screen_uv: nodeDef('Screen UV', 'scene', [], [port('uv', 'Screen UV', 'vec2', [0, 0])], { icon: 'crop_16_9', stages: ['fragment'], width: 190 }),
        screen_size: nodeDef('Screen Size', 'scene', [], [port('size', 'Pixels', 'vec2', [1, 1])], { icon: 'desktop_windows', stages: ['fragment'], width: 190 }),
        screen_texel_size: nodeDef('Screen Texel Size', 'scene', [], [port('size', '1 / Pixels', 'vec2', [1, 1])], { icon: 'grid_3x3', stages: ['fragment'], width: 215 }),
        screen_info: nodeDef('Screen / Camera Info', 'scene', [], [
            port('near', 'Near', 'float', 0.1), port('far', 'Far', 'float', 1000), port('dpr', 'DPR', 'float', 1),
            port('frame', 'Frame ID', 'float', 0), port('colorAvailable', 'Color Available', 'float', 0), port('depthAvailable', 'Depth Available', 'float', 0)
        ], { icon: 'monitor', stages: ['fragment'], width: 235 }),
        scene_color: nodeDef('Scene Color', 'scene', [port('uv', 'Screen UV', 'vec2', [0, 0])], [
            port('rgba', 'RGBA', 'vec4', [0, 0, 0, 1]), port('rgb', 'RGB', 'color', [0, 0, 0]), port('a', 'A', 'float', 1)
        ], { icon: 'wallpaper', stages: ['fragment'], width: 220 }),
        scene_depth: nodeDef('Scene Depth', 'scene', [port('uv', 'Screen UV', 'vec2', [0, 0])], [port('depth', 'Depth', 'float', 1)], {
            icon: 'layers', stages: ['fragment'], width: 220,
            defaults: { mode: 'raw' },
            properties: [{ key: 'mode', label: 'Depth Mode', type: 'select', options: { raw: 'Raw 0–1', linear01: 'Linear 0–1', eye: 'Eye Distance' } }]
        }),
        scene_view_position: nodeDef('Scene View Position', 'scene', [port('uv', 'Screen UV', 'vec2', [0, 0]), port('depth', 'Raw Depth', 'float', 1)], [
            port('position', 'View Position', 'vec3', [0, 0, 0])
        ], { icon: 'center_focus_strong', stages: ['fragment'], width: 235 }),
        scene_world_position: nodeDef('Scene World Position', 'scene', [port('uv', 'Screen UV', 'vec2', [0, 0]), port('depth', 'Raw Depth', 'float', 1)], [
            port('position', 'World Position', 'vec3', [0, 0, 0])
        ], { icon: 'public', stages: ['fragment'], width: 235 }),
        ddx: nodeDef('DDX', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Derivative X', 'any', 0)], { icon: 'show_chart', unary: 'dFdx', stages: ['fragment'] }),
        ddy: nodeDef('DDY', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Derivative Y', 'any', 0)], { icon: 'show_chart', unary: 'dFdy', stages: ['fragment'] }),
        fwidth: nodeDef('Fwidth', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Width', 'any', 0)], { icon: 'show_chart', unary: 'fwidth', stages: ['fragment'] }),
        negate: nodeDef('Negate', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { icon: 'exposure_neg_1' }),
        tangent_math: nodeDef('Tangent', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'tan' }),
        arcsine: nodeDef('Arcsine', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'asin' }),
        arccosine: nodeDef('Arccosine', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'acos' }),
        exponential: nodeDef('Exponential', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'exp' }),
        exponential2: nodeDef('Exponential 2', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'exp2' }),
        logarithm: nodeDef('Natural Log', 'math', [port('value', 'Value', 'any', 1)], [port('out', 'Result', 'any', 0)], { unary: 'log' }),
        logarithm2: nodeDef('Log 2', 'math', [port('value', 'Value', 'any', 1)], [port('out', 'Result', 'any', 0)], { unary: 'log2' }),
        sign: nodeDef('Sign', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'sign' }),
        round: nodeDef('Round', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'floor', unarySuffix: ' + 0.5' }),
        modulo: nodeDef('Modulo', 'math', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 1)], [port('out', 'Result', 'any', 0)], { functionName: 'mod' }),
        step: nodeDef('Step', 'math', [port('a', 'Edge', 'any', 0.5), port('b', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { functionName: 'step' }),
        add: nodeDef('Add', 'math', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 0)], [port('out', 'Result', 'any', 0)], { operation: '+' }),
        subtract: nodeDef('Subtract', 'math', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 0)], [port('out', 'Result', 'any', 0)], { operation: '-' }),
        multiply: nodeDef('Multiply', 'math', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 1)], [port('out', 'Result', 'any', 0)], { operation: '*' }),
        divide: nodeDef('Divide', 'math', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 1)], [port('out', 'Result', 'any', 0)], { operation: '/' }),
        power: nodeDef('Power', 'math', [port('a', 'Base', 'any', 0), port('b', 'Exponent', 'any', 1)], [port('out', 'Result', 'any', 0)], { functionName: 'pow' }),
        minimum: nodeDef('Minimum', 'math', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 0)], [port('out', 'Result', 'any', 0)], { functionName: 'min' }),
        maximum: nodeDef('Maximum', 'math', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 0)], [port('out', 'Result', 'any', 0)], { functionName: 'max' }),
        clamp: nodeDef('Clamp', 'math', [port('value', 'Value', 'any', 0), port('min', 'Min', 'any', 0), port('max', 'Max', 'any', 1)], [port('out', 'Result', 'any', 0)], { functionName: 'clamp' }),
        saturate: nodeDef('Saturate', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'clamp', unarySuffix: ', 0.0, 1.0' }),
        one_minus: nodeDef('One Minus', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unaryPrefix: '1.0 - ' }),
        absolute: nodeDef('Absolute', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'abs' }),
        floor: nodeDef('Floor', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'floor' }),
        ceil: nodeDef('Ceil', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'ceil' }),
        fraction: nodeDef('Fraction', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'fract' }),
        sine: nodeDef('Sine', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'sin' }),
        cosine: nodeDef('Cosine', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'cos' }),
        square_root: nodeDef('Square Root', 'math', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'sqrt' }),
        dot: nodeDef('Dot Product', 'vector', [port('a', 'A', 'vec3', [0, 0, 0]), port('b', 'B', 'vec3', [0, 0, 0])], [port('out', 'Result', 'float', 0)], { functionName: 'dot', forceOutputType: 'float' }),
        cross: nodeDef('Cross Product', 'vector', [port('a', 'A', 'vec3', [0, 0, 0]), port('b', 'B', 'vec3', [0, 0, 0])], [port('out', 'Result', 'vec3', [0, 0, 0])], { functionName: 'cross' }),
        normalize: nodeDef('Normalize', 'vector', [port('value', 'Value', 'any', 0)], [port('out', 'Result', 'any', 0)], { unary: 'normalize' }),
        length: nodeDef('Length', 'vector', [port('value', 'Value', 'any', 0)], [port('out', 'Length', 'float', 0)], { unary: 'length', forceOutputType: 'float' }),
        distance: nodeDef('Distance', 'vector', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 0)], [port('out', 'Distance', 'float', 0)], { functionName: 'distance', forceOutputType: 'float' }),
        reflect: nodeDef('Reflect', 'vector', [port('a', 'Incident', 'vec3', [0, 0, -1]), port('b', 'Normal', 'vec3', [0, 1, 0])], [port('out', 'Direction', 'vec3', [0, 0, 1])], { functionName: 'reflect' }),
        refract: nodeDef('Refract', 'vector', [port('incident', 'Incident', 'vec3', [0, 0, -1]), port('normal', 'Normal', 'vec3', [0, 1, 0]), port('eta', 'Eta', 'float', 0.66)], [port('out', 'Direction', 'vec3', [0, 0, 1])]),
        faceforward: nodeDef('Face Forward', 'vector', [port('normal', 'Normal', 'vec3', [0, 1, 0]), port('incident', 'Incident', 'vec3', [0, 0, -1]), port('reference', 'Reference Normal', 'vec3', [0, 1, 0])], [port('out', 'Normal', 'vec3', [0, 1, 0])]),
        lerp: nodeDef('Lerp', 'math', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 1), port('t', 'T', 'float', 0.5)], [port('out', 'Result', 'any', 0)], { functionName: 'mix' }),
        smoothstep: nodeDef('Smoothstep', 'math', [port('edge1', 'Edge 1', 'any', 0), port('edge2', 'Edge 2', 'any', 1), port('value', 'Value', 'any', 0.5)], [port('out', 'Result', 'any', 0)], { functionName: 'smoothstep' }),
        remap: nodeDef('Remap', 'math', [
            port('value', 'Value', 'any', 0), port('inMin', 'Input Min', 'any', 0), port('inMax', 'Input Max', 'any', 1),
            port('outMin', 'Output Min', 'any', 0), port('outMax', 'Output Max', 'any', 1)
        ], [port('out', 'Result', 'any', 0)], { customOperation: 'remap' }),
        combine: nodeDef('Combine', 'vector', [port('x', 'X', 'float', 0), port('y', 'Y', 'float', 0), port('z', 'Z', 'float', 0), port('w', 'W', 'float', 1)], [
            port('xy', 'XY', 'vec2', [0, 0]), port('xyz', 'XYZ', 'vec3', [0, 0, 0]), port('xyzw', 'XYZW', 'vec4', [0, 0, 0, 1])
        ]),
        split: nodeDef('Split', 'vector', [port('value', 'Vector', 'vec4', [0, 0, 0, 1])], [
            port('x', 'X / R', 'float', 0), port('y', 'Y / G', 'float', 0), port('z', 'Z / B', 'float', 0), port('w', 'W / A', 'float', 1)
        ]),
        sample_texture: nodeDef('Sample Texture 2D', 'texture', [port('texture', 'Texture', 'texture', null), port('uv', 'UV', 'vec2', [0, 0])], [
            port('rgba', 'RGBA', 'vec4', [1, 1, 1, 1]), port('rgb', 'RGB', 'color', [1, 1, 1]), port('r', 'R', 'float', 1),
            port('g', 'G', 'float', 1), port('b', 'B', 'float', 1), port('a', 'A', 'float', 1)
        ], { icon: 'texture' }),
        tiling_offset: nodeDef('Tiling and Offset', 'texture', [port('uv', 'UV', 'vec2', [0, 0]), port('tiling', 'Tiling', 'vec2', [1, 1]), port('offset', 'Offset', 'vec2', [0, 0])], [port('out', 'UV', 'vec2', [0, 0])]),
        checkerboard: nodeDef('Checkerboard', 'texture', [port('uv', 'UV', 'vec2', [0, 0]), port('scale', 'Scale', 'float', 8)], [port('out', 'Mask', 'float', 0)], { icon: 'grid_view' }),
        simple_noise: nodeDef('Simple Noise', 'texture', [port('uv', 'UV', 'vec2', [0, 0]), port('scale', 'Scale', 'float', 8)], [port('out', 'Noise', 'float', 0)], { icon: 'grain' }),
        triplanar_sample: nodeDef('Triplanar Sample', 'texture', [
            port('texture', 'Texture', 'texture', null), port('position', 'World Position', 'vec3', [0, 0, 0]),
            port('normal', 'World Normal', 'vec3', [0, 1, 0]), port('tiling', 'Tiling', 'float', 1), port('blend', 'Blend Sharpness', 'float', 4)
        ], [port('rgba', 'RGBA', 'vec4', [1, 1, 1, 1]), port('rgb', 'RGB', 'color', [1, 1, 1]), port('a', 'A', 'float', 1)], { icon: 'view_in_ar', stages: ['fragment'], width: 250 }),
        autotile_uv: nodeDef('AutoTile UV', 'texture', [port('uv', 'Atlas UV', 'vec2', [0, 0]), port('tiling', 'Fallback Tiling', 'vec2', [1, 1])], [port('uv', 'AutoTiled UV', 'vec2', [0, 0])], {
            icon: 'grid_view', stages: ['fragment'], width: 235,
            defaults: { mode: 'force' },
            properties: [{ key: 'mode', label: 'AutoTile Mode', type: 'select', options: { force: 'Force AutoTile', geometry: 'Use Geometry State', manual: 'Manual Tiling Only' } }]
        }),
        texture_relief: nodeDef('Texture Relief / Parallax', 'texture', [
            port('heightTexture', 'Height Texture', 'texture', null), port('uv', 'UV', 'vec2', [0, 0]),
            port('view', 'View Direction', 'vec3', [0, 0, 1]), port('height', 'Height', 'float', 0.04), port('steps', 'Steps', 'float', 16)
        ], [port('uv', 'Relief UV', 'vec2', [0, 0]), port('height', 'Sampled Height', 'float', 0)], { icon: 'terrain', stages: ['fragment'], width: 255 }),
        fresnel: nodeDef('Fresnel Effect', 'lighting', [port('normal', 'Normal', 'vec3', [0, 1, 0]), port('view', 'View Direction', 'vec3', [0, 0, 1]), port('power', 'Power', 'float', 3)], [port('out', 'Fresnel', 'float', 0)], { icon: 'flare' }),
        rim_lighting: nodeDef('Rim Lighting', 'lighting', [
            port('normal', 'Normal', 'vec3', [0, 1, 0]), port('view', 'View Direction', 'vec3', [0, 0, 1]),
            port('color', 'Rim Color', 'color', [1, 1, 1]), port('power', 'Power', 'float', 3), port('intensity', 'Intensity', 'float', 1)
        ], [port('mask', 'Rim Mask', 'float', 0), port('color', 'Rim Color', 'color', [0, 0, 0])], { icon: 'flare', width: 235 }),
        bump_from_height: nodeDef('Bump from Height', 'lighting', [
            port('height', 'Height', 'float', 0), port('normal', 'Normal', 'vec3', [0, 1, 0]),
            port('strength', 'Strength', 'float', 1), port('distance', 'Distance', 'float', 0.1)
        ], [port('normal', 'Normal', 'vec3', [0, 1, 0])], { icon: 'waves', stages: ['fragment'], width: 230 }),
        normal_from_texture: nodeDef('Normal from Texture', 'lighting', [port('sample', 'Normal Sample', 'color', [0.5, 0.5, 1]), port('strength', 'Strength', 'float', 1)], [port('normal', 'World Normal', 'vec3', [0, 1, 0])], { icon: 'filter_tilt_shift', stages: ['fragment'] }),
        less_than: nodeDef('Less Than', 'utility', [port('a', 'A', 'float', 0), port('b', 'B', 'float', 0)], [port('out', 'Result', 'bool', false)], { icon: 'compare_arrows' }),
        greater_than: nodeDef('Greater Than', 'utility', [port('a', 'A', 'float', 0), port('b', 'B', 'float', 0)], [port('out', 'Result', 'bool', false)], { icon: 'compare_arrows' }),
        equal: nodeDef('Equal', 'utility', [port('a', 'A', 'float', 0), port('b', 'B', 'float', 0)], [port('out', 'Result', 'bool', false)], { icon: 'drag_handle' }),
        boolean_not: nodeDef('Not', 'utility', [port('value', 'Value', 'bool', false)], [port('out', 'Result', 'bool', true)], { icon: 'priority_high' }),
        boolean_and: nodeDef('And', 'utility', [port('a', 'A', 'bool', false), port('b', 'B', 'bool', false)], [port('out', 'Result', 'bool', false)], { icon: 'join_inner' }),
        boolean_or: nodeDef('Or', 'utility', [port('a', 'A', 'bool', false), port('b', 'B', 'bool', false)], [port('out', 'Result', 'bool', false)], { icon: 'call_split' }),
        branch: nodeDef('Branch', 'utility', [port('condition', 'Condition', 'bool', false), port('true', 'True', 'any', 1), port('false', 'False', 'any', 0)], [port('out', 'Result', 'any', 0)], { icon: 'alt_route' }),
        reroute: nodeDef('Reroute', 'utility', [port('in', 'Input', 'any', 0)], [port('out', 'Output', 'any', 0)], { icon: 'timeline', width: 150 }),
        subgraph_input: nodeDef('Sub Graph Input', 'advanced', [], [], {
            icon: 'input', width: 205, defaults: { portId: '', name: 'Input', valueType: 'float', defaultValue: 0 },
            properties: [{ key: 'name', label: 'Port Name', type: 'text' }, { key: 'valueType', label: 'Type', type: 'select', options: { float: 'Float', vec2: 'Vector 2', vec3: 'Vector 3', vec4: 'Vector 4', color: 'Color', bool: 'Boolean', texture: 'Texture 2D' } }]
        }),
        subgraph_output: nodeDef('Sub Graph Output', 'advanced', [], [], {
            icon: 'output', width: 205, defaults: { portId: '', name: 'Output', valueType: 'float', defaultValue: 0 },
            properties: [{ key: 'name', label: 'Port Name', type: 'text' }, { key: 'valueType', label: 'Type', type: 'select', options: { float: 'Float', vec2: 'Vector 2', vec3: 'Vector 3', vec4: 'Vector 4', color: 'Color', bool: 'Boolean', texture: 'Texture 2D' } }]
        }),
        subgraph_instance: nodeDef('Sub Graph', 'advanced', [], [], { icon: 'account_tree', width: 240, defaults: { targetGraphId: '', targetGraphName: 'Sub Graph', inputs: [], outputs: [] } }),
        global_expression: nodeDef('Global GLSL', 'advanced', [], [], {
            icon: 'code_blocks',
            width: 260,
            defaults: { scope: 'both', code: '' },
            properties: [
                { key: 'scope', label: 'Shader Scope', type: 'select', options: { both: 'Vertex + Fragment', vertex: 'Vertex Only', fragment: 'Fragment Only' } },
                { key: 'code', label: 'Global GLSL', type: 'textarea' }
            ]
        }),
        custom_expression: nodeDef('Custom Expression', 'advanced', [port('a', 'A', 'any', 0), port('b', 'B', 'any', 0), port('c', 'C', 'any', 0)], [port('out', 'Result', 'any', 0)], {
            icon: 'code',
            width: 240,
            defaults: { expression: 'A', outputType: 'float' },
            properties: [
                { key: 'outputType', label: 'Output Type', type: 'select', options: { float: 'Float', vec2: 'Vector 2', vec3: 'Vector 3', vec4: 'Vector 4', color: 'Color' } },
                { key: 'expression', label: 'GLSL Expression', type: 'textarea' }
            ]
        })
    });

    function getNodeDefinition(type) {
        return Object.prototype.hasOwnProperty.call(NODE_DEFINITIONS, type) ? NODE_DEFINITIONS[type] : null;
    }

    function getNodeDisplayTitle(node) {
        if (!node) return '';
        const parameterName = node.type?.endsWith('_parameter') && String(node.data?.name || '').trim();
        const namedStageResource = ['geometry_attribute', 'varying', 'uniform_reference'].includes(node.type)
            ? String(node.data?.attributeName || node.data?.name || '').trim()
            : '';
        if (node.type === 'preset_output') {
            const baseName = (typeof window !== 'undefined' && window.MaterialManager?.materials?.[node.data?.baseMaterialId]?.name) || node.data?.baseMaterialId;
            return node.title || `${getNodeDefinition(node.type)?.title || 'Preset Output'}${baseName ? `: ${baseName}` : ''}`;
        }
        if (node.type === 'subgraph_instance') return node.title || node.data?.targetGraphName || 'Sub Graph';
        if (node.type === 'subgraph_input' || node.type === 'subgraph_output') return node.title || node.data?.name || getNodeDefinition(node.type)?.title || node.type;
        return node.title || parameterName || namedStageResource || getNodeDefinition(node.type)?.title || node.type;
    }

    function getNodeTypeLabel(node) {
        if (!node) return '';
        if (node.type?.endsWith('_parameter')) {
            const output = getNodeOutputPorts(node)[0];
            return TYPE_META[output?.type]?.label || getNodeDefinition(node.type)?.title || node.type;
        }
        return getNodeDefinition(node.type)?.title || node.type;
    }

    function normalizeSubgraphPortType(value) {
        return ['bool', 'float', 'vec2', 'vec3', 'vec4', 'color', 'texture'].includes(value) ? value : 'float';
    }

    function defaultSubgraphValue(type) {
        if (type === 'bool') return false;
        if (type === 'texture') return null;
        if (type === 'vec2') return [0, 0];
        if (type === 'vec3' || type === 'color') return [0, 0, 0];
        if (type === 'vec4') return [0, 0, 0, 0];
        return 0;
    }

    function normalizeSubgraphInterfaceList(list, fallbackName) {
        const used = new Set();
        return (Array.isArray(list) ? list : []).slice(0, 64).map((entry, index) => {
            let id = safeIdentifier(entry?.id || `port_${index + 1}`, `port_${index + 1}`);
            while (used.has(id)) id = `${id}_${index + 1}`;
            used.add(id);
            const type = normalizeSubgraphPortType(entry?.type);
            return { id, name: String(entry?.name || `${fallbackName} ${index + 1}`).slice(0, 96), type, defaultValue: deepClone(entry?.defaultValue !== undefined ? entry.defaultValue : defaultSubgraphValue(type)) };
        });
    }

    function getNodeInputPorts(node, materialRegistry) {
        const definition = getNodeDefinition(node?.type);
        if (!definition) return [];
        if (node.type === 'varying') {
            const type = ['float', 'vec2', 'vec3', 'vec4', 'color'].includes(node.data?.valueType) ? node.data.valueType : 'float';
            return [port('in', 'Vertex Value', type, type === 'float' ? 0 : Array(type === 'vec2' ? 2 : type === 'vec4' ? 4 : 3).fill(0), { stage: 'vertex' })];
        }
        if (node.type === 'subgraph_output') {
            const type = normalizeSubgraphPortType(node.data?.valueType);
            return [port('in', node.data?.name || 'Output', type, deepClone(node.data?.defaultValue ?? defaultSubgraphValue(type)))];
        }
        if (node.type === 'subgraph_instance') return normalizeSubgraphInterfaceList(node.data?.inputs, 'Input').map(entry => port(`in:${entry.id}`, entry.name, entry.type, deepClone(entry.defaultValue)));
        if (node.type !== 'preset_output') return definition.inputs;
        const base = materialRegistry?.[node.data?.baseMaterialId];
        return (node.data?.uniformPorts || []).map(entry => {
            const uniform = base?.uniforms?.[entry.name];
            return port(
                `uniform:${entry.name}`,
                entry.label || entry.name,
                entry.type || uniform?.type || 'float',
                entry.default !== undefined ? entry.default : serializeUniformValue(uniform?.value)
            );
        });
    }

    function getNodeOutputPorts(node) {
        const definition = getNodeDefinition(node?.type);
        if (!definition) return [];
        if (node.type === 'geometry_attribute') {
            const type = ['float', 'vec2', 'vec3', 'vec4'].includes(node.data?.attributeType) ? node.data.attributeType : 'float';
            return [port('value', 'Value', type, type === 'float' ? 0 : Array(type === 'vec2' ? 2 : type === 'vec4' ? 4 : 3).fill(0), { stage: 'vertex' })];
        }
        if (node.type === 'varying') {
            const type = ['float', 'vec2', 'vec3', 'vec4', 'color'].includes(node.data?.valueType) ? node.data.valueType : 'float';
            return [port('out', 'Fragment Value', type, type === 'float' ? 0 : Array(type === 'vec2' ? 2 : type === 'vec4' ? 4 : 3).fill(0), { stage: 'fragment' })];
        }
        if (node.type === 'uniform_reference') {
            const type = ['bool', 'int', 'float', 'vec2', 'vec3', 'vec4', 'color'].includes(node.data?.uniformType) ? node.data.uniformType : 'float';
            return [port('value', 'Value', type, type === 'bool' ? false : (type === 'int' || type === 'float') ? 0 : Array(type === 'vec2' ? 2 : type === 'vec4' ? 4 : 3).fill(0))];
        }
        if (node.type === 'subgraph_input') {
            const type = normalizeSubgraphPortType(node.data?.valueType);
            return [port('out', node.data?.name || 'Input', type, deepClone(node.data?.defaultValue ?? defaultSubgraphValue(type)))];
        }
        if (node.type === 'subgraph_instance') return normalizeSubgraphInterfaceList(node.data?.outputs, 'Output').map(entry => port(`out:${entry.id}`, entry.name, entry.type, deepClone(entry.defaultValue)));
        return definition.outputs || [];
    }

    function normalizeNodeData(type, data = {}) {
        const defaults = getNodeDefinition(type)?.defaults || {};
        const normalized = { ...deepClone(defaults), ...deepClone(data || {}) };
        delete normalized.__proto__;
        if (typeof normalized.name === 'string') normalized.name = normalized.name.slice(0, 96);
        if (type === 'color_parameter') {
            const rgb = typeof data?.hex === 'string'
                ? colorHexToArray(data.hex)
                : (Array.isArray(data?.value)
                    ? [0, 1, 2].map(index => clampNumber(data.value[index], 0, 1, 1))
                    : colorHexToArray(normalized.hex || '#ffffff'));
            normalized.value = rgb;
            normalized.hex = colorArrayToHex(rgb);
        }
        if (type === 'vector2_parameter' || type === 'vector3_parameter' || type === 'vector4_parameter') {
            const length = type === 'vector2_parameter' ? 2 : type === 'vector4_parameter' ? 4 : 3;
            const source = serializeUniformValue(normalized.value);
            normalized.value = Array.from({ length }, (_, index) => clampNumber(source?.[index], -1000000, 1000000, index === 3 ? 1 : 0));
        }
        if (type === 'float_parameter') normalized.value = clampNumber(normalized.value, -1000000, 1000000, 0);
        if (type === 'bool_parameter') normalized.value = !!normalized.value;
        if (type === 'texture_parameter') normalized.textureUuid = typeof normalized.textureUuid === 'string' ? normalized.textureUuid.trim() : '';
        if (type === 'custom_expression') {
            normalized.expression = String(normalized.expression || 'A').slice(0, 16384);
            if (!['float', 'vec2', 'vec3', 'vec4', 'color'].includes(normalized.outputType)) normalized.outputType = 'float';
        }
        if (type === 'global_expression') {
            normalized.scope = ['both', 'vertex', 'fragment'].includes(normalized.scope) ? normalized.scope : 'both';
            normalized.code = String(normalized.code || '').slice(0, 65536);
        }
        if (type === 'geometry_attribute') {
            normalized.attributeName = safeIdentifier(normalized.attributeName || 'customAttribute', 'customAttribute');
            if (!['float', 'vec2', 'vec3', 'vec4'].includes(normalized.attributeType)) normalized.attributeType = 'float';
        }
        if (type === 'varying') {
            normalized.name = safeIdentifier(normalized.name || 'Varying', 'Varying');
            if (!['float', 'vec2', 'vec3', 'vec4', 'color'].includes(normalized.valueType)) normalized.valueType = 'float';
        }
        if (type === 'uniform_reference') {
            normalized.name = safeIdentifier(normalized.name || 'uCustom', 'uCustom');
            if (!['bool', 'int', 'float', 'vec2', 'vec3', 'vec4', 'color'].includes(normalized.uniformType)) normalized.uniformType = 'float';
            normalized.expose = !!normalized.expose;
            if (normalized.uniformType === 'bool') normalized.value = normalized.value === true || normalized.value === 'true' || normalized.value === 1 || normalized.value === '1';
            else if (['vec2', 'vec3', 'vec4', 'color'].includes(normalized.uniformType)) {
                const length = normalized.uniformType === 'vec2' ? 2 : normalized.uniformType === 'vec4' ? 4 : 3;
                const source = Array.isArray(normalized.value)
                    ? normalized.value
                    : String(normalized.value ?? '').split(/[\s,]+/).filter(Boolean).map(Number);
                normalized.value = Array.from({ length }, (_, index) => clampNumber(source?.[index], -1000000, 1000000, index === 3 ? 1 : 0));
            } else if (normalized.uniformType === 'int') normalized.value = Math.trunc(clampNumber(normalized.value, -1000000, 1000000, 0));
            else normalized.value = clampNumber(normalized.value, -1000000, 1000000, 0);
        }
        if (type === 'uv_channel') {
            normalized.channel = ['0', '1', '2', '3'].includes(String(normalized.channel)) ? String(normalized.channel) : '0';
        }
        if (type === 'scene_depth') normalized.mode = ['raw', 'linear01', 'eye'].includes(normalized.mode) ? normalized.mode : 'raw';
        if (type === 'autotile_uv') normalized.mode = ['force', 'geometry', 'manual'].includes(normalized.mode) ? normalized.mode : 'force';
        if (type === 'subgraph_input' || type === 'subgraph_output') {
            normalized.portId = safeIdentifier(normalized.portId || makeId('port'), 'port');
            normalized.name = String(normalized.name || (type === 'subgraph_input' ? 'Input' : 'Output')).slice(0, 96);
            normalized.valueType = normalizeSubgraphPortType(normalized.valueType);
            normalized.defaultValue = deepClone(normalized.defaultValue !== undefined ? normalized.defaultValue : defaultSubgraphValue(normalized.valueType));
        }
        if (type === 'subgraph_instance') {
            normalized.targetGraphId = String(normalized.targetGraphId || '').slice(0, 160);
            normalized.targetGraphName = String(normalized.targetGraphName || 'Sub Graph').slice(0, 96);
            normalized.inputs = normalizeSubgraphInterfaceList(normalized.inputs, 'Input');
            normalized.outputs = normalizeSubgraphInterfaceList(normalized.outputs, 'Output');
        }
        if (type === 'vertex_output') {
            normalized.positionMode = normalized.positionMode === 'offset' ? 'offset' : 'absolute';
        }
        if (type === 'surface_output') {
            if (!['pbr', 'lightflow', 'toon', 'unlit'].includes(normalized.lightingModel)) normalized.lightingModel = 'pbr';
            normalized.doubleSided = !!normalized.doubleSided;
            normalized.depthWrite = normalized.depthWrite !== false;
        }
        if (type === 'preset_output') {
            normalized.baseMaterialId = safeIdentifier(normalized.baseMaterialId || 'lightflow', 'lightflow');
            normalized.doubleSided = !!normalized.doubleSided;
            normalized.depthWrite = normalized.depthWrite !== false;
            const usedUniformNames = new Set();
            normalized.uniformPorts = (Array.isArray(normalized.uniformPorts) ? normalized.uniformPorts : []).slice(0, 256).map(entry => {
                const uniformType = ['bool', 'float', 'vec2', 'vec3', 'vec4', 'color'].includes(entry?.type) ? entry.type : 'float';
                return {
                    name: safeIdentifier(entry?.name || 'uniform', 'uniform'),
                    label: String(entry?.label || entry?.name || 'Uniform').slice(0, 96),
                    type: uniformType,
                    default: deepClone(entry?.default)
                };
            }).filter(entry => {
                if (usedUniformNames.has(entry.name)) return false;
                usedUniformNames.add(entry.name);
                return true;
            });
        }
        return normalized;
    }

    function createNode(type, x = 0, y = 0, data = {}) {
        const definition = getNodeDefinition(type);
        if (!definition) throw new Error(`Unknown node type: ${type}`);
        return {
            id: makeId('node'),
            type,
            title: '',
            x: Math.round(Number(x) || 0),
            y: Math.round(Number(y) || 0),
            data: normalizeNodeData(type, data),
            inputValues: {},
            width: getNodeDefinition(type)?.width || 210
        };
    }

    function createEdge(fromNode, fromPort, toNode, toPort) {
        return {
            id: makeId('edge'),
            from: { node: fromNode, port: fromPort },
            to: { node: toNode, port: toPort }
        };
    }

    function createGraph(name = 'Shader Graph', options = {}) {
        const id = makeId('graph');
        const graph = {
            format: GRAPH_FORMAT,
            formatVersion: GRAPH_FORMAT_VERSION,
            id,
            name: String(name || 'Shader Graph').slice(0, 96),
            nodes: [],
            edges: [],
            settings: {
                materialId: generatedMaterialId(id),
                livePreview: options.livePreview !== false,
                alphaMode: options.alphaMode || 'cutout',
                graphKind: options.graphKind === 'subgraph' ? 'subgraph' : 'material',
                snapToGrid: options.snapToGrid !== false,
                spaceNodes: options.spaceNodes === true,
                gridSize: clampNumber(options.gridSize, 8, 64, 20)
            },
            groups: [],
            viewport: { x: 80, y: 80, zoom: 1 },
            createdAt: Date.now(),
            updatedAt: Date.now(),
            revision: 0
        };
        if (options.withOutput !== false) {
            graph.nodes.push(createNode('vertex_output', 560, 80, options.vertexOutput || {}));
            graph.nodes.push(createNode('surface_output', 560, 360, options.output || {}));
        }
        return graph;
    }

    const GRAPH_ICONS = Object.freeze([
        ['deployed_code','Graph','Grafo'], ['account_tree','Subgraph','Subgrafo'],
        ['texture','Texture','Textura'], ['palette','Color','Color'], ['light_mode','Light','Luz'],
        ['auto_awesome','Effect','Efecto'], ['water_drop','Water','Agua'], ['layers','Layers','Capas'],
        ['grid_on','Grid','Cuadrícula'], ['science','Experiment','Experimento']
    ]);

    function isGraphIcon(value) {
        // Accept symbolic names only, never inline markup, classes, URLs or image data.
        return typeof value === 'string' && /^(?:[a-z][a-z0-9_]{0,63}|lightflow:[a-z][a-z0-9_-]{0,63})$/.test(value);
    }

    function graphIconChoices(activeIcon, label) {
        const choices = window.MaterialManager?.getMaterialOverrideIconPresets?.()
            || GRAPH_ICONS.map(([icon,en,es])=>({id:icon,icon,label:label(en,es)}));
        if (choices.some(item => item.icon === activeIcon) || !isGraphIcon(activeIcon)) return choices;
        const existing = GRAPH_ICONS.find(([icon]) => icon === activeIcon);
        return [...choices, {id:'current',icon:activeIcon,label:existing ? label(existing[1],existing[2]) : activeIcon}];
    }
    function graphIcon(graph) {
        return isGraphIcon(graph?.icon) ? graph.icon : graph?.settings?.graphKind === 'subgraph' ? 'account_tree' : 'deployed_code';
    }

    function sanitizeGraph(raw) {
        if (!raw || typeof raw !== 'object') throw new Error('Shader graph data must be an object.');
        if (Number(raw.formatVersion || 0) > GRAPH_FORMAT_VERSION) throw new Error(tr('unsupported_graph_version'));
        const nodes = Array.isArray(raw.nodes) ? raw.nodes : [];
        const edges = Array.isArray(raw.edges) ? raw.edges : [];
        if (nodes.length > MAX_GRAPH_NODES || edges.length > MAX_GRAPH_EDGES) {
            throw new Error(tr('graph_too_large'));
        }
        const graph = createGraph(raw.name || 'Imported Shader Graph', { withOutput: false });
        graph.id = typeof raw.id === 'string' && raw.id ? raw.id : makeId('graph');
        if (isGraphIcon(raw.icon)) graph.icon = raw.icon;
        const rawSettings = raw.settings || {};
        graph.settings = {
            materialId: safeIdentifier(rawSettings.materialId, generatedMaterialId(graph.id)),
            livePreview: rawSettings.livePreview !== false,
            alphaMode: ['opaque', 'cutout', 'blend', 'additive'].includes(rawSettings.alphaMode) ? rawSettings.alphaMode : 'cutout',
            graphKind: rawSettings.graphKind === 'subgraph' ? 'subgraph' : 'material',
            snapToGrid: rawSettings.snapToGrid !== false,
            spaceNodes: rawSettings.spaceNodes === true,
            gridSize: clampNumber(rawSettings.gridSize, 8, 64, 20)
        };
        graph.viewport = {
            x: clampNumber(raw.viewport?.x, -100000, 100000, 80),
            y: clampNumber(raw.viewport?.y, -100000, 100000, 80),
            zoom: clampNumber(raw.viewport?.zoom, 0.2, 2.5, 1)
        };
        const usedNodeIds = new Set();
        graph.nodes = nodes.map(rawNode => {
            const type = String(rawNode?.type || '');
            if (!getNodeDefinition(type)) throw new Error(`Unknown node type: ${type}`);
            let id = typeof rawNode.id === 'string' && rawNode.id ? rawNode.id : makeId('node');
            if (usedNodeIds.has(id)) id = makeId('node');
            usedNodeIds.add(id);
            return {
                id,
                type,
                title: String(rawNode.title || '').slice(0, 96),
                x: clampNumber(rawNode.x, -100000, 100000, 0),
                y: clampNumber(rawNode.y, -100000, 100000, 0),
                data: normalizeNodeData(type, rawNode.data),
                inputValues: deepClone(rawNode.inputValues || {}),
                width: clampNumber(rawNode.width, 100, 520, getNodeDefinition(type)?.width || 210),
                ...(rawNode.collapsed === true ? {collapsed:true} : {})
            };
        });
        const usedGroupIds = new Set();
        graph.groups = (Array.isArray(raw.groups) ? raw.groups : []).slice(0, 256).map(rawGroup => {
            let id = typeof rawGroup?.id === 'string' && rawGroup.id ? rawGroup.id : makeId('group');
            if (usedGroupIds.has(id)) id = makeId('group');
            usedGroupIds.add(id);
            return { id, title: String(rawGroup?.title || 'Group').slice(0, 96), nodeIds: [...new Set((Array.isArray(rawGroup?.nodeIds) ? rawGroup.nodeIds : []).filter(nodeId => usedNodeIds.has(nodeId)))] };
        }).filter(group => group.nodeIds.length);
        const usedEdgeIds = new Set();
        graph.edges = edges.filter(rawEdge => {
            return usedNodeIds.has(rawEdge?.from?.node) && usedNodeIds.has(rawEdge?.to?.node);
        }).map(rawEdge => {
            let id = typeof rawEdge.id === 'string' && rawEdge.id ? rawEdge.id : makeId('edge');
            if (usedEdgeIds.has(id)) id = makeId('edge');
            usedEdgeIds.add(id);
            return {
                id,
                from: { node: rawEdge.from.node, port: String(rawEdge.from.port || '') },
                to: { node: rawEdge.to.node, port: String(rawEdge.to.port || '') }
            };
        });
        graph.createdAt = Number(raw.createdAt) || Date.now();
        graph.updatedAt = Number(raw.updatedAt) || Date.now();
        graph.revision = Math.max(0, Math.round(Number(raw.revision) || 0));
        graph.format = GRAPH_FORMAT;
        graph.formatVersion = GRAPH_FORMAT_VERSION;
        return graph;
    }

    function serializeGraph(graph, graphs = null) {
        const registry = graphRegistryMap(graphs);
        const visited = new Set([graph.id]);
        const dependencies = [];
        const pending = [graph];
        while (pending.length && graphs) {
            const entry = pending.pop();
            for (const node of entry.nodes) {
                if (node.type !== 'subgraph_instance') continue;
                const id = node.data.targetGraphId;
                if (visited.has(id)) continue;
                const dependency = registry.get(id);
                if (dependency?.settings.graphKind !== 'subgraph') {
                    throw new Error(`${tr('missing_subgraph_export')} ${node.data.targetGraphName || id}`);
                }
                visited.add(id);
                dependencies.push(sanitizeGraph(dependency));
                pending.push(dependency);
            }
        }
        const serialized = JSON.stringify({
            format: GRAPH_FORMAT,
            formatVersion: GRAPH_FORMAT_VERSION,
            graph: sanitizeGraph(graph),
            ...(dependencies.length ? { dependencies } : {})
        }, null, 2);
        if (serialized.length > MAX_GRAPH_BYTES) throw new Error(tr('graph_too_large'));
        return serialized;
    }

    function parseGraphFile(content) {
        return parseGraphDocument(content).graph;
    }

    function parseGraphDocument(content) {
        if (typeof content !== 'string' || !content.trim()) throw new Error('Shader graph file is empty.');
        if (content.length > MAX_GRAPH_BYTES) throw new Error(tr('graph_too_large'));
        const parsed = JSON.parse(content);
        if (parsed?.format && parsed.format !== GRAPH_FORMAT) throw new Error(tr('invalid_graph_format'));
        if (Number(parsed?.formatVersion || 0) > GRAPH_FORMAT_VERSION) throw new Error(tr('unsupported_graph_version'));
        const graphData = parsed?.format === GRAPH_FORMAT ? (parsed.graph || parsed) : parsed?.graph || parsed;
        if (!Array.isArray(graphData?.nodes) || !Array.isArray(graphData?.edges)) throw new Error(tr('invalid_graph_format'));
        const graph = sanitizeGraph(graphData);
        const dependencies = Array.isArray(parsed?.dependencies) ? parsed.dependencies.map(sanitizeGraph) : [];
        const ids = new Set([graph.id]);
        for (const dependency of dependencies) {
            if (dependency.settings.graphKind !== 'subgraph' || ids.has(dependency.id)) throw new Error(tr('invalid_graph_format'));
            ids.add(dependency.id);
        }
        return { graph, dependencies };
    }

    function colorHexToArray(hex) {
        const value = String(hex || '#ffffff').trim().replace(/^#/, '');
        const expanded = value.length === 3 ? value.split('').map(char => char + char).join('') : value;
        if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return [1, 1, 1];
        return [0, 2, 4].map(index => parseInt(expanded.slice(index, index + 2), 16) / 255);
    }

    function colorArrayToHex(value) {
        const array = Array.isArray(value) ? value : [1, 1, 1];
        return '#' + [0, 1, 2].map(index => {
            return Math.round(clampNumber(array[index], 0, 1, 1) * 255).toString(16).padStart(2, '0');
        }).join('');
    }

    function serializeUniformValue(value) {
        if (value === null || value === undefined) return value;
        if (Array.isArray(value)) return value.map(serializeUniformValue);
        if (typeof value === 'object') {
            if (Number.isFinite(value.x)) {
                return ['x', 'y', 'z', 'w'].filter(key => Number.isFinite(value[key])).map(key => value[key]);
            }
            if (value.isColor && Number.isFinite(value.r)) return [value.r, value.g, value.b];
        }
        return value;
    }

    function glslFloat(value) {
        const number = Number(value);
        if (!Number.isFinite(number)) return '0.0';
        const literal = String(Number.isInteger(number) ? number : Number(number.toFixed(8)));
        return /[.eE]/.test(literal) ? literal : `${literal}.0`;
    }

    function literalForType(value, type) {
        if (type === 'bool') return value ? 'true' : 'false';
        if (type === 'int') {
            const number = Number(Array.isArray(value) ? value[0] : value);
            return String(Number.isFinite(number) ? Math.trunc(number) : 0);
        }
        if (type === 'float' || type === 'any') return glslFloat(Array.isArray(value) ? value[0] : value);
        if (type === 'texture') return 'map';
        const size = type === 'vec2' ? 2 : type === 'vec4' ? 4 : 3;
        const array = Array.isArray(value) ? value : [value];
        const parts = Array.from({ length: size }, (_, index) => glslFloat(array[index] ?? (index === 3 ? 1 : array[0] ?? 0)));
        return `vec${size}(${parts.join(', ')})`;
    }

    function rankToType(rank, preferColor = false) {
        if (rank >= 4) return 'vec4';
        if (rank === 3) return preferColor ? 'color' : 'vec3';
        if (rank === 2) return 'vec2';
        return 'float';
    }

    function unifyTypes(types) {
        const concrete = types.filter(type => type && type !== 'any' && type !== 'texture' && type !== 'bool');
        if (!concrete.length) return types.includes('bool') ? 'bool' : 'float';
        const rank = Math.max(...concrete.map(type => TYPE_META[type]?.rank || 1));
        return rankToType(rank, concrete.includes('color'));
    }

    function canConnectTypes(fromType, toType) {
        if (!fromType || !toType || fromType === 'any' || toType === 'any') return true;
        if (fromType === toType) return true;
        if ((fromType === 'int' && toType === 'float') || (fromType === 'float' && toType === 'int')) return true;
        if ((fromType === 'color' && toType === 'vec3') || (fromType === 'vec3' && toType === 'color')) return true;
        if (fromType === 'float' && ['vec2', 'vec3', 'vec4', 'color'].includes(toType)) return true;
        if (fromType === 'vec4' && ['vec3', 'color', 'vec2', 'float'].includes(toType)) return true;
        if ((fromType === 'vec3' || fromType === 'color') && ['vec4', 'vec2', 'float'].includes(toType)) return true;
        if (fromType === 'vec2' && ['vec4', 'vec3', 'color', 'float'].includes(toType)) return true;
        return false;
    }

    function castExpression(result, targetType) {
        if (!targetType || targetType === 'any' || result.type === targetType) return result;
        if (result.type === 'color' && targetType === 'vec3') return Object.assign({}, result, { type: 'vec3' });
        if (result.type === 'vec3' && targetType === 'color') return Object.assign({}, result, { type: 'color' });
        if (result.type === 'int' && targetType === 'float') return { expr: `float(${result.expr})`, type: 'float' };
        if (result.type === 'float' && targetType === 'int') return { expr: `int(${result.expr})`, type: 'int' };
        if (result.type === 'float' && ['vec2', 'vec3', 'vec4', 'color'].includes(targetType)) {
            const size = targetType === 'vec2' ? 2 : targetType === 'vec4' ? 4 : 3;
            return { expr: `vec${size}(${result.expr})`, type: targetType };
        }
        if (result.type === 'vec4') {
            if (targetType === 'vec3' || targetType === 'color') return { expr: `(${result.expr}).rgb`, type: targetType };
            if (targetType === 'vec2') return { expr: `(${result.expr}).xy`, type: 'vec2' };
            if (targetType === 'float') return { expr: `(${result.expr}).x`, type: 'float' };
        }
        if (result.type === 'vec3' || result.type === 'color') {
            if (targetType === 'vec2') return { expr: `(${result.expr}).xy`, type: 'vec2' };
            if (targetType === 'float') return { expr: `(${result.expr}).x`, type: 'float' };
            if (targetType === 'vec4') return { expr: `vec4(${result.expr}, 1.0)`, type: 'vec4' };
        }
        if (result.type === 'vec2') {
            if (targetType === 'float') return { expr: `(${result.expr}).x`, type: 'float' };
            if (targetType === 'vec3' || targetType === 'color') return { expr: `vec3(${result.expr}, 0.0)`, type: targetType };
            if (targetType === 'vec4') return { expr: `vec4(${result.expr}, 0.0, 1.0)`, type: 'vec4' };
        }
        if (result.type === 'bool' && ['float', 'vec2', 'vec3', 'vec4', 'color'].includes(targetType)) {
            const scalar = `((${result.expr}) ? 1.0 : 0.0)`;
            if (targetType === 'float') return { expr: scalar, type: 'float' };
            const size = targetType === 'vec2' ? 2 : targetType === 'vec4' ? 4 : 3;
            return { expr: `vec${size}(${scalar})`, type: targetType };
        }
        return result;
    }

    function graphRegistryMap(graphs) {
        if (graphs instanceof Map) return graphs;
        if (Array.isArray(graphs)) return new Map(graphs.filter(Boolean).map(graph => [graph.id, graph]));
        if (graphs && typeof graphs === 'object') return new Map(Object.values(graphs).filter(Boolean).map(graph => [graph.id, graph]));
        return new Map();
    }

    function getSubgraphInterface(graph) {
        if (!graph) return { inputs: [], outputs: [] };
        const mapEntry = (node, fallback) => {
            const type = normalizeSubgraphPortType(node.data?.valueType);
            return {
                id: safeIdentifier(node.data?.portId || node.id, fallback),
                name: String(node.data?.name || fallback).slice(0, 96),
                type,
                defaultValue: deepClone(node.data?.defaultValue !== undefined ? node.data.defaultValue : defaultSubgraphValue(type)),
                nodeId: node.id
            };
        };
        return {
            inputs: graph.nodes.filter(node => node.type === 'subgraph_input').map(node => mapEntry(node, 'Input')),
            outputs: graph.nodes.filter(node => node.type === 'subgraph_output').map(node => mapEntry(node, 'Output'))
        };
    }

    function createSubgraphConstantNode(type, value, id, x = 0, y = 0) {
        let nodeType = 'float_parameter';
        if (type === 'bool') nodeType = 'bool_parameter';
        else if (type === 'vec2') nodeType = 'vector2_parameter';
        else if (type === 'vec3') nodeType = 'vector3_parameter';
        else if (type === 'vec4') nodeType = 'vector4_parameter';
        else if (type === 'color') nodeType = 'color_parameter';
        else if (type === 'texture') nodeType = 'texture_parameter';
        const data = { name: 'SubGraph Default', expose: false, value: deepClone(value !== undefined ? value : defaultSubgraphValue(type)) };
        if (type === 'texture' && typeof value === 'string') data.textureUuid = value;
        if (nodeType === 'color_parameter') {
            data.value = Array.isArray(value) ? value.slice(0, 3) : [0, 0, 0];
            data.hex = colorArrayToHex(data.value);
        }
        const node = createNode(nodeType, x, y, data);
        node.id = id;
        return node;
    }

    function expandSubgraphs(graph, graphs, stack = [], budget = { instances: 4096, entries: 131072, characters: 64 * 1024 * 1024 }) {
        if (stack.length >= 64) throw new Error('Sub Graph expansion exceeded the safe nesting limit.');
        const charge = count => {
            budget.entries -= count;
            if (budget.entries < 0) throw new Error('Sub Graph expansion exceeded the safe work limit.');
        };
        const cloneForExpansion = value => {
            const serialized = JSON.stringify(value);
            budget.characters -= serialized.length;
            if (budget.characters < 0) throw new Error('Sub Graph expansion exceeded the safe data limit.');
            return JSON.parse(serialized);
        };
        if ((graph?.nodes?.length || 0) > MAX_GRAPH_NODES || (graph?.edges?.length || 0) > MAX_GRAPH_EDGES) throw new Error(tr('graph_too_large'));
        charge((graph?.nodes?.length || 0) + (graph?.edges?.length || 0));
        const registry = graphRegistryMap(graphs);
        const expanded = cloneForExpansion(graph);
        if (!expanded?.nodes?.some(node => node.type === 'subgraph_instance')) return expanded;
        const currentStack = stack.concat(graph.id || 'graph');
        let guard = 0;
        while (expanded.nodes.some(node => node.type === 'subgraph_instance')) {
            if (++guard > 256) throw new Error('Sub Graph expansion exceeded the safe nesting limit.');
            if (--budget.instances < 0) throw new Error('Sub Graph expansion exceeded the safe work limit.');
            const instance = expanded.nodes.find(node => node.type === 'subgraph_instance');
            const targetId = instance.data?.targetGraphId;
            const target = registry.get(targetId);
            if (!target || target.settings?.graphKind !== 'subgraph') throw new Error(`Sub Graph "${instance.data?.targetGraphName || targetId || 'Unknown'}" is unavailable.`);
            if (currentStack.includes(target.id)) throw new Error(`Recursive Sub Graph dependency detected: ${currentStack.concat(target.id).join(' → ')}`);
            const targetExpanded = expandSubgraphs(target, registry, currentStack, budget);
            const iface = getSubgraphInterface(targetExpanded);
            const inputByNode = new Map(iface.inputs.map(entry => [entry.nodeId, entry]));
            const outputByNode = new Map(iface.outputs.map(entry => [entry.nodeId, entry]));
            const internalNodes = targetExpanded.nodes.filter(node => !inputByNode.has(node.id) && !outputByNode.has(node.id));
            if (expanded.nodes.length - 1 + internalNodes.length > MAX_GRAPH_NODES) throw new Error(tr('graph_too_large'));
            const idMap = new Map(internalNodes.map(node => [node.id, `${instance.id}__${node.id}`]));
            const parentIncoming = new Map(expanded.edges.filter(edge => edge.to.node === instance.id).map(edge => [String(edge.to.port || '').replace(/^in:/, ''), edge]));
            const parentOutgoing = expanded.edges.filter(edge => edge.from.node === instance.id);
            const additions = [];
            internalNodes.forEach(source => {
                const clone = cloneForExpansion(source);
                clone.id = idMap.get(source.id);
                clone.x = instance.x + (Number(source.x) || 0) * 0.05;
                clone.y = instance.y + (Number(source.y) || 0) * 0.05;
                additions.push(clone);
            });
            const constantByInput = new Map();
            const endpointForInput = inputEntry => {
                const parentEdge = parentIncoming.get(inputEntry.id);
                if (parentEdge) return deepClone(parentEdge.from);
                if (!constantByInput.has(inputEntry.id)) {
                    const id = `${instance.id}__default_${safeIdentifier(inputEntry.id, 'input')}`;
                    const node = createSubgraphConstantNode(inputEntry.type, inputEntry.defaultValue, id, instance.x - 80, instance.y);
                    additions.push(node);
                    constantByInput.set(inputEntry.id, { node: id, port: getNodeOutputPorts(node)[0].id });
                }
                return deepClone(constantByInput.get(inputEntry.id));
            };
            const mapEndpoint = endpoint => {
                if (!endpoint) return null;
                const input = inputByNode.get(endpoint.node);
                if (input) return endpointForInput(input);
                if (idMap.has(endpoint.node)) return { node: idMap.get(endpoint.node), port: endpoint.port };
                return null;
            };
            const internalEdges = [];
            targetExpanded.edges.forEach(edge => {
                if (outputByNode.has(edge.to.node)) return;
                const from = mapEndpoint(edge.from);
                const toNode = idMap.get(edge.to.node);
                if (!from || !toNode) return;
                internalEdges.push({ id: `${instance.id}__${edge.id}`, from, to: { node: toNode, port: edge.to.port } });
            });
            const outputSource = new Map();
            iface.outputs.forEach(outputEntry => {
                const edge = targetExpanded.edges.find(candidate => candidate.to.node === outputEntry.nodeId && candidate.to.port === 'in');
                const mapped = edge ? mapEndpoint(edge.from) : null;
                if (mapped) outputSource.set(outputEntry.id, mapped);
                else {
                    const id = `${instance.id}__default_out_${safeIdentifier(outputEntry.id, 'output')}`;
                    const node = createSubgraphConstantNode(outputEntry.type, outputEntry.defaultValue, id, instance.x + 280, instance.y);
                    additions.push(node);
                    outputSource.set(outputEntry.id, { node: id, port: getNodeOutputPorts(node)[0].id });
                }
            });
            const replacementOutgoing = parentOutgoing.map(edge => {
                const outputId = String(edge.from.port || '').replace(/^out:/, '');
                const source = outputSource.get(outputId);
                return source ? { id: edge.id, from: deepClone(source), to: deepClone(edge.to) } : null;
            }).filter(Boolean);
            expanded.nodes = expanded.nodes.filter(node => node.id !== instance.id);
            expanded.edges = expanded.edges.filter(edge => edge.from.node !== instance.id && edge.to.node !== instance.id);
            if (expanded.nodes.length + additions.length > MAX_GRAPH_NODES || expanded.edges.length + internalEdges.length + replacementOutgoing.length > MAX_GRAPH_EDGES) throw new Error(tr('graph_too_large'));
            charge(additions.length + internalEdges.length + replacementOutgoing.length);
            expanded.nodes.push(...additions);
            expanded.edges.push(...internalEdges, ...replacementOutgoing);
            expanded.groups = (expanded.groups || []).map(group => ({ ...group, nodeIds: group.nodeIds.filter(nodeId => nodeId !== instance.id) })).filter(group => group.nodeIds.length);
        }
        if (expanded.nodes.length > MAX_GRAPH_NODES || expanded.edges.length > MAX_GRAPH_EDGES) throw new Error(tr('graph_too_large'));
        return expanded;
    }

    function nodePortMap(graph, materials) {
        const map = new Map();
        graph.nodes.forEach(node => {
            map.set(node.id, {
                node,
                inputs: new Map(getNodeInputPorts(node, materials).map(entry => [entry.id, entry])),
                outputs: new Map(getNodeOutputPorts(node).map(entry => [entry.id, entry]))
            });
        });
        return map;
    }

    function literalValueType(value) {
        if (typeof value === 'boolean') return 'bool';
        if (Array.isArray(value)) {
            if (value.length >= 4) return 'vec4';
            if (value.length === 3) return 'vec3';
            if (value.length === 2) return 'vec2';
        }
        return 'float';
    }

    function createGraphTypeResolver(graph, materials) {
        const nodes = new Map(graph.nodes.map(node => [node.id, node]));
        const incoming = new Map(graph.edges.map(edge => [`${edge.to.node}:${edge.to.port}`, edge]));
        const cache = new Map();
        const resolving = new Set();
        const resolve = (nodeId, outputPortId) => {
            const key = `${nodeId}:${outputPortId}`;
            if (cache.has(key)) return cache.get(key);
            if (resolving.has(key)) return 'any';
            resolving.add(key);
            const node = nodes.get(nodeId);
            const definition = getNodeDefinition(node?.type);
            const output = getNodeOutputPorts(node).find(entry => entry.id === outputPortId);
            let type = output?.type || 'any';
            const inputType = portId => {
                const input = getNodeInputPorts(node, materials).find(entry => entry.id === portId);
                const edge = incoming.get(`${node.id}:${portId}`);
                if (edge) return resolve(edge.from.node, edge.from.port);
                if (input?.type && input.type !== 'any') return input.type;
                const stored = node.inputValues?.[portId] !== undefined ? node.inputValues[portId] : input?.default;
                return literalValueType(stored);
            };
            if (type === 'any') {
                if (node.type === 'custom_expression') type = node.data.outputType || 'float';
                else if (node.type === 'reroute') type = inputType('in');
                else if (node.type === 'branch') type = unifyTypes([inputType('true'), inputType('false')]);
                else if (node.type === 'remap') type = unifyTypes(['value', 'inMin', 'inMax', 'outMin', 'outMax'].map(inputType));
                else if (definition?.unary || definition?.unaryPrefix) type = definition.forceOutputType || inputType('value');
                else if (definition?.operation || definition?.functionName) {
                    type = definition.forceOutputType || unifyTypes(definition.inputs.map(entry => inputType(entry.id)));
                } else type = 'float';
            }
            resolving.delete(key);
            cache.set(key, type);
            return type;
        };
        return resolve;
    }

    function canConnectResolvedTypes(fromType, targetNode, targetPort) {
        // Exact preset bridges write values directly into the cloned material's uniforms.
        // Keep those sockets strict so a visually accepted connection can never produce a
        // scalar where the preset expects a vector (or the reverse).
        if (targetNode.type === 'preset_output') {
            return fromType === targetPort.type ||
                (fromType === 'color' && targetPort.type === 'vec3') ||
                (fromType === 'vec3' && targetPort.type === 'color');
        }
        if (targetPort.type !== 'any') return canConnectTypes(fromType, targetPort.type);
        if (targetNode.type === 'reroute') return true;
        if (targetNode.type === 'branch' && (targetPort.id === 'true' || targetPort.id === 'false')) return fromType !== 'texture';
        return !['texture', 'bool'].includes(fromType);
    }

    function normalizedPortName(value) {
        return String(value || '').toLowerCase().replace(/^uniform:/, '').replace(/[^a-z0-9]+/g, '');
    }

    function repairPresetParameterConnections(graph) {
        if (!graph) return 0;
        const output = graph.nodes.find(node => node.type === 'preset_output');
        if (!output) return 0;
        const ports = getNodeInputPorts(output, {});
        let repaired = 0;
        ports.forEach(targetPort => {
            const edge = graph.edges.find(entry => entry.to.node === output.id && entry.to.port === targetPort.id);
            if (!edge) return;
            const sourceNode = graph.nodes.find(node => node.id === edge.from.node);
            const sourcePort = sourceNode && getNodeOutputPorts(sourceNode).find(port => port.id === edge.from.port);
            if (sourcePort && canConnectResolvedTypes(sourcePort.type, output, targetPort)) return;

            const targetNames = new Set([
                normalizedPortName(targetPort.id),
                normalizedPortName(targetPort.name)
            ]);
            const candidates = graph.nodes.filter(node => {
                if (!node.type.endsWith('_parameter')) return false;
                const candidatePort = getNodeOutputPorts(node)[0];
                if (!candidatePort || !canConnectResolvedTypes(candidatePort.type, output, targetPort)) return false;
                return targetNames.has(normalizedPortName(node.data?.name)) || targetNames.has(normalizedPortName(getNodeDisplayTitle(node)));
            });
            if (candidates.length !== 1) return;
            edge.from.node = candidates[0].id;
            edge.from.port = getNodeOutputPorts(candidates[0])[0].id;
            repaired += 1;
        });
        if (repaired) {
            graph.revision = Math.max(0, Number(graph.revision) || 0) + 1;
            graph.updatedAt = Date.now();
        }
        return repaired;
    }

    function validateGraph(graph, options = {}) {
        const messages = [];
        const materials = options.materials || {};
        if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
            return [{ severity: 'error', code: 'invalid_graph', message: 'Invalid shader graph structure.' }];
        }
        if (!options._subgraphsExpanded && graph.nodes.some(node => node.type === 'subgraph_instance')) {
            try { return validateGraph(expandSubgraphs(graph, options.graphs || []), Object.assign({}, options, { _subgraphsExpanded: true })); }
            catch (error) { return [{ severity: 'error', code: 'subgraph_expand', message: error.message || 'Sub Graph expansion failed.' }]; }
        }
        if (graph.nodes.length > MAX_GRAPH_NODES || graph.edges.length > MAX_GRAPH_EDGES) {
            messages.push({ severity: 'error', code: 'graph_too_large', message: tr('graph_too_large') });
            return messages;
        }
        const ports = nodePortMap(graph, materials);
        const resolvePortType = createGraphTypeResolver(graph, materials);
        const outputs = graph.nodes.filter(node => node.type === 'surface_output' || node.type === 'preset_output');
        const vertexOutputs = graph.nodes.filter(node => node.type === 'vertex_output');
        const isSubgraph = graph.settings?.graphKind === 'subgraph';
        const subgraphOutputs = graph.nodes.filter(node => node.type === 'subgraph_output');
        if (!isSubgraph && outputs.length === 0) messages.push({ severity: 'error', code: 'missing_output', message: tr('surface_output_missing') });
        if (!isSubgraph && outputs.length > 1) messages.push({ severity: 'error', code: 'multiple_outputs', message: 'Only one Fragment/Surface or Preset Output can be active in a graph.' });
        if (!isSubgraph && vertexOutputs.length > 1) messages.push({ severity: 'error', code: 'multiple_vertex_outputs', message: 'Only one Vertex Output can be active in a graph.' });
        if (isSubgraph && outputs.length) messages.push({ severity: 'error', code: 'subgraph_master_output', message: 'Sub Graphs use Sub Graph Output nodes instead of material outputs.' });
        if (isSubgraph && vertexOutputs.length) messages.push({ severity: 'error', code: 'subgraph_vertex_output', message: 'Sub Graphs cannot contain a Vertex Output master node.' });
        if (isSubgraph && !subgraphOutputs.length) messages.push({ severity: 'warning', code: 'subgraph_no_output', message: 'This Sub Graph has no output interface yet.' });
        const graphMaterialId = materialIdForGraph(graph);
        const registeredMaterial = materials[graphMaterialId];
        const graphOwnsRegisteredMaterial = registeredMaterial && (
            registeredMaterial.vsgGraphId
                ? registeredMaterial.vsgGraphId === graph.id
                : Number(registeredMaterial.uniforms?.uVSGGraphOwner?.value) === graphOwnerToken(graph.id)
        );
        if (!isSubgraph && registeredMaterial && !graphOwnsRegisteredMaterial) {
            messages.push({ severity: 'error', code: 'material_id_conflict', message: tr('material_id_conflict') });
        }
        const inputOwners = new Map();
        graph.edges.forEach(edge => {
            const source = ports.get(edge.from?.node);
            const target = ports.get(edge.to?.node);
            if (!source || !target) {
                messages.push({ severity: 'error', code: 'orphan_edge', edgeId: edge.id, message: 'A connection references a missing node.' });
                return;
            }
            const sourcePort = source.outputs.get(edge.from.port);
            const targetPort = target.inputs.get(edge.to.port);
            if (!sourcePort || !targetPort) {
                messages.push({ severity: 'error', code: 'missing_port', edgeId: edge.id, message: 'A connection references a missing port.' });
                return;
            }
            const inputKey = `${edge.to.node}:${edge.to.port}`;
            if (inputOwners.has(inputKey)) {
                messages.push({ severity: 'error', code: 'multiple_input', edgeId: edge.id, message: 'An input can only have one connection.' });
            } else {
                inputOwners.set(inputKey, edge.id);
            }
            const resolvedSourceType = sourcePort.type === 'any'
                ? resolvePortType(edge.from.node, edge.from.port)
                : sourcePort.type;
            if (!canConnectResolvedTypes(resolvedSourceType, target.node, targetPort)) {
                messages.push({ severity: 'error', code: 'type_mismatch', edgeId: edge.id, message: `${resolvedSourceType} cannot connect to ${targetPort.type}.` });
            }
        });
        if (isSubgraph) {
            const seenInterfaceIds = new Set();
            graph.nodes.filter(node => node.type === 'subgraph_input' || node.type === 'subgraph_output').forEach(node => {
                const id = safeIdentifier(node.data?.portId || node.id, 'port');
                if (seenInterfaceIds.has(id)) messages.push({ severity: 'error', code: 'duplicate_subgraph_port', nodeId: node.id, message: `Duplicate Sub Graph interface ID: ${id}` });
                seenInterfaceIds.add(id);
            });
        }
        const adjacency = new Map(graph.nodes.map(node => [node.id, []]));
        graph.edges.forEach(edge => {
            if (adjacency.has(edge.from?.node) && adjacency.has(edge.to?.node)) adjacency.get(edge.from.node).push(edge.to.node);
        });
        const visiting = new Set();
        const visited = new Set();
        const visit = nodeId => {
            if (visiting.has(nodeId)) return true;
            if (visited.has(nodeId)) return false;
            visiting.add(nodeId);
            const cyclic = (adjacency.get(nodeId) || []).some(visit);
            visiting.delete(nodeId);
            visited.add(nodeId);
            return cyclic;
        };
        if (graph.nodes.some(node => visit(node.id))) {
            messages.push({ severity: 'error', code: 'cycle', message: 'Shader graphs cannot contain cyclic data connections.' });
        }
        const reverseEdges = new Map(graph.nodes.map(node => [node.id, []]));
        graph.edges.forEach(edge => reverseEdges.get(edge.to?.node)?.push(edge));
        const surfaceOutput = outputs.find(node => node.type === 'surface_output');
        const vertexOutput = vertexOutputs[0] || null;
        if (surfaceOutput) {
            const vertexNodes = new Set();
            const fragmentNodes = new Set();
            const walkStage = (nodeId, stage) => {
                const targetSet = stage === 'vertex' ? vertexNodes : fragmentNodes;
                if (targetSet.has(nodeId)) return;
                targetSet.add(nodeId);
                const node = graph.nodes.find(entry => entry.id === nodeId);
                const incomingEdges = reverseEdges.get(nodeId) || [];
                incomingEdges.forEach(edge => {
                    // A Vertex → Fragment bridge deliberately changes stage at its input.
                    const upstreamStage = node?.type === 'varying' && stage === 'fragment' ? 'vertex' : stage;
                    walkStage(edge.from.node, upstreamStage);
                });
            };
            graph.edges
                .filter(edge => edge.to.node === surfaceOutput.id && ['baseColor', 'alpha', 'normal', 'emission', 'metallic', 'roughness', 'occlusion', 'alphaClip'].includes(edge.to.port))
                .forEach(edge => walkStage(edge.from.node, 'fragment'));
            graph.edges
                .filter(edge => edge.to.node === surfaceOutput.id && edge.to.port === 'vertexOffset')
                .forEach(edge => walkStage(edge.from.node, 'vertex'));
            if (vertexOutput) {
                graph.edges
                    .filter(edge => edge.to.node === vertexOutput.id)
                    .forEach(edge => walkStage(edge.from.node, 'vertex'));
            }
            graph.nodes.forEach(node => {
                const stages = getNodeDefinition(node.type)?.stages;
                if (!Array.isArray(stages) || !stages.length) return;
                const invalidInFragment = fragmentNodes.has(node.id) && !stages.includes('fragment');
                const invalidInVertex = vertexNodes.has(node.id) && !stages.includes('vertex');
                if (invalidInFragment || invalidInVertex) {
                    messages.push({ severity: 'error', code: 'stage_mismatch', nodeId: node.id, message: tr('stage_mismatch') });
                }
            });
        }
        outputs.filter(node => node.type === 'preset_output').forEach(node => {
            if (!materials[node.data?.baseMaterialId]) {
                messages.push({ severity: 'error', code: 'missing_preset', nodeId: node.id, message: tr('preset_base_missing') });
            }
            graph.edges.filter(edge => edge.to.node === node.id).forEach(edge => {
                if (evaluateConstantNode(graph, edge.from.node, edge.from.port, materials) == null) {
                    messages.push({ severity: 'error', code: 'preset_dynamic_input', edgeId: edge.id, message: tr('preset_constant_only') });
                }
            });
        });
        const reverse = new Map(graph.nodes.map(node => [node.id, []]));
        graph.edges.forEach(edge => reverse.get(edge.to?.node)?.push(edge.from.node));
        const reachable = new Set();
        const markReachable = nodeId => {
            if (reachable.has(nodeId)) return;
            reachable.add(nodeId);
            (reverse.get(nodeId) || []).forEach(markReachable);
        };
        outputs.forEach(node => markReachable(node.id));
        vertexOutputs.forEach(node => markReachable(node.id));
        if (isSubgraph) subgraphOutputs.forEach(node => markReachable(node.id));
        graph.nodes.filter(node => !reachable.has(node.id) && node.type !== 'global_expression').forEach(node => {
            messages.push({ severity: 'warning', code: 'unused_node', nodeId: node.id, message: `${getNodeDisplayTitle(node)} is not connected to the active output.` });
        });
        return messages;
    }

    function evaluateConstantNode(graph, nodeId, outputPort, materials, stack = new Set()) {
        if (stack.has(nodeId)) return null;
        stack.add(nodeId);
        const node = graph.nodes.find(entry => entry.id === nodeId);
        if (!node) return null;
        const result = (() => {
            if (node.type === 'float_parameter' || node.type === 'bool_parameter') return node.data.value;
            if (node.type === 'color_parameter' || node.type === 'vector2_parameter' || node.type === 'vector3_parameter' || node.type === 'vector4_parameter') return deepClone(node.data.value);
            if (node.type === 'reroute') {
                const edge = graph.edges.find(entry => entry.to.node === node.id && entry.to.port === 'in');
                return edge ? evaluateConstantNode(graph, edge.from.node, edge.from.port, materials, stack) : node.inputValues?.in;
            }
            return null;
        })();
        stack.delete(nodeId);
        return result;
    }

    const VSG_NOISE_GLSL = `
float vsgHash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}
float vsgNoise21(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(vsgHash21(i), vsgHash21(i + vec2(1.0, 0.0)), f.x), mix(vsgHash21(i + vec2(0.0, 1.0)), vsgHash21(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

    const VSG_NORMAL_GLSL = `
vec3 vsgNormalFromMap(vec3 baseNormal, vec3 worldPosition, vec2 uvValue, vec3 sampleValue, float strength) {
    vec3 q0 = dFdx(worldPosition);
    vec3 q1 = dFdy(worldPosition);
    vec2 st0 = dFdx(uvValue);
    vec2 st1 = dFdy(uvValue);
    vec3 N = normalize(baseNormal);
    vec3 T = normalize(q0 * st1.t - q1 * st0.t);
    vec3 B = normalize(-q0 * st1.s + q1 * st0.s);
    vec3 mapN = normalize(vec3((sampleValue.xy * 2.0 - 1.0) * strength, sampleValue.z * 2.0 - 1.0));
    return normalize(mat3(T, B, N) * mapN);
}`;

    const VSG_TRIPLANAR_GLSL = `
vec4 vsgTriplanarSample(sampler2D tex, vec3 worldPosition, vec3 worldNormal, float tiling, float blendSharpness) {
    vec3 n = abs(normalize(worldNormal));
    vec3 weights = pow(max(n, vec3(0.0001)), vec3(max(blendSharpness, 0.0001)));
    weights /= max(weights.x + weights.y + weights.z, 0.0001);
    float scale = max(abs(tiling), 0.000001);
    vec4 xSample = texture2D(tex, worldPosition.zy * scale);
    vec4 ySample = texture2D(tex, worldPosition.xz * scale);
    vec4 zSample = texture2D(tex, worldPosition.xy * scale);
    return xSample * weights.x + ySample * weights.y + zSample * weights.z;
}`;

    const VSG_AUTOTILE_GLSL = `
bool vsgAutotileBasis(vec2 localUv, vec2 atlasUv, out mat2 localToAtlas) {
    vec2 localDx = dFdx(localUv);
    vec2 localDy = dFdy(localUv);
    vec2 atlasDx = dFdx(atlasUv);
    vec2 atlasDy = dFdy(atlasUv);
    float scale = max(max(abs(localDx.x), abs(localDx.y)), max(abs(localDy.x), abs(localDy.y)));
    if (scale <= 1e-12) { localToAtlas = mat2(0.0); return false; }
    vec2 ldx = localDx / scale;
    vec2 ldy = localDy / scale;
    float determinant = ldx.x * ldy.y - ldx.y * ldy.x;
    float quality = abs(determinant) / max(length(ldx) * length(ldy), 1e-12);
    if (abs(determinant) <= 1e-12 || quality <= 1e-5) { localToAtlas = mat2(0.0); return false; }
    vec2 adx = atlasDx / scale;
    vec2 ady = atlasDy / scale;
    float invDet = 1.0 / determinant;
    vec2 atlasPerLocalX = (adx * ldy.y - ady * ldx.y) * invDet;
    vec2 atlasPerLocalY = (ady * ldx.x - adx * ldy.x) * invDet;
    localToAtlas = mat2(atlasPerLocalX, atlasPerLocalY);
    return true;
}
bool vsgExplicitAutotileBasis(vec4 packedBasis, out mat2 localToAtlas) {
    localToAtlas = mat2(packedBasis.xy, packedBasis.zw);
    float determinant = packedBasis.x * packedBasis.w - packedBasis.z * packedBasis.y;
    float basisScale = max(
        max(abs(packedBasis.x), abs(packedBasis.y)),
        max(abs(packedBasis.z), abs(packedBasis.w))
    );
    return basisScale > 1e-12 && abs(determinant) > 1e-12;
}
vec2 vsgResolveAutotileUv(vec2 atlasUv, vec2 localUv, vec2 faceSize, vec2 uvSize, float geometryAutoTile, vec4 explicitAutoTileBasis, vec2 manualTiling, float mode) {
    vec2 repeatCount = manualTiling;
    if (mode > 1.5 || (mode > 0.5 && geometryAutoTile > 0.5)) {
        vec2 safeFace = max(abs(faceSize), vec2(0.000001));
        vec2 tileSize = max(abs(uvSize * faceSize), vec2(0.000001));
        repeatCount = safeFace / tileSize;
    }
    vec2 tiled = localUv;
    if (abs(repeatCount.x - 1.0) > 0.000001) tiled.x = fract(localUv.x * repeatCount.x);
    if (abs(repeatCount.y - 1.0) > 0.000001) tiled.y = fract(localUv.y * repeatCount.y);
    mat2 localToAtlas;
    if (
        !vsgExplicitAutotileBasis(explicitAutoTileBasis, localToAtlas) &&
        !vsgAutotileBasis(localUv, atlasUv, localToAtlas)
    ) return atlasUv;
    return atlasUv + localToAtlas * (tiled - localUv);
}`;

    const VSG_RELIEF_GLSL = `
vec2 vsgReliefUv(sampler2D heightTexture, vec2 baseUv, vec3 worldPosition, vec3 worldNormal, vec3 viewDirection, float heightScale, float requestedSteps) {
    vec2 dx = dFdx(baseUv);
    vec2 dy = dFdy(baseUv);
    vec3 q0 = dFdx(worldPosition);
    vec3 q1 = dFdy(worldPosition);
    vec3 N = normalize(worldNormal);
    vec3 T = normalize(q0 * dy.y - q1 * dx.y);
    vec3 B = normalize(-q0 * dy.x + q1 * dx.x);
    vec3 V = normalize(vec3(dot(viewDirection, T), dot(viewDirection, B), dot(viewDirection, N)));
    float layers = clamp(requestedSteps, 4.0, 24.0);
    float layerDepth = 1.0 / layers;
    vec2 delta = (V.xy / max(abs(V.z), 0.08)) * max(heightScale, 0.0) / layers;
    vec2 uv = baseUv;
    float currentLayer = 0.0;
    float sampled = 1.0 - texture2D(heightTexture, uv).r;
    for (int i = 0; i < 24; i++) {
        if (float(i) >= layers || currentLayer >= sampled) break;
        uv -= delta;
        currentLayer += layerDepth;
        sampled = 1.0 - texture2D(heightTexture, uv).r;
    }
    return uv;
}`;

    const VSG_BUMP_GLSL = `
vec3 vsgBumpFromHeight(vec3 worldPosition, vec3 normalValue, float heightValue, float strength, float distanceValue) {
    vec3 sigmaX = dFdx(worldPosition);
    vec3 sigmaY = dFdy(worldPosition);
    vec3 N = normalize(normalValue);
    vec3 r1 = cross(sigmaY, N);
    vec3 r2 = cross(N, sigmaX);
    float determinant = dot(sigmaX, r1);
    vec3 gradient = sign(determinant) * (dFdx(heightValue) * r1 + dFdy(heightValue) * r2);
    return normalize(abs(determinant) * N - gradient * max(strength, 0.0) * distanceValue);
}`;

    function compileExpressionGraph(graph, outputNode, options = {}) {
        const materials = options.materials || {};
        const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
        const incoming = new Map();
        graph.edges.forEach(edge => incoming.set(`${edge.to.node}:${edge.to.port}`, edge));
        const uniforms = {};
        const functions = { vertex: new Set(), fragment: new Set() };
        const caches = { vertex: new Map(), fragment: new Map() };
        const compiling = new Set();
        const attributes = new Map();
        const varyings = new Map();
        const customCode = { vertex: new Set(), fragment: new Set() };

        const glslValueType = type => type === 'color' ? 'vec3' : type;
        const defaultValueForType = type => {
            if (type === 'bool') return false;
            if (type === 'int' || type === 'float') return 0;
            if (type === 'vec2') return [0, 0];
            if (type === 'vec4') return [0, 0, 0, 0];
            return [0, 0, 0];
        };
        const parseLooseValue = (value, type) => {
            if (type === 'bool') {
                if (typeof value === 'string') return !['false', '0', 'off', 'no', ''].includes(value.trim().toLowerCase());
                return !!value;
            }
            if (type === 'int') {
                const number = Number(Array.isArray(value) ? value[0] : value);
                return Number.isFinite(number) ? Math.trunc(number) : 0;
            }
            if (type === 'float') {
                const number = Number(Array.isArray(value) ? value[0] : value);
                return Number.isFinite(number) ? number : 0;
            }
            const size = type === 'vec2' ? 2 : type === 'vec4' ? 4 : 3;
            const source = Array.isArray(value)
                ? value
                : String(value ?? '').split(/[\s,;]+/).filter(Boolean).map(Number);
            return Array.from({ length: size }, (_, index) => {
                const number = Number(source[index] ?? (index === 3 ? 1 : 0));
                return Number.isFinite(number) ? number : (index === 3 ? 1 : 0);
            });
        };
        const registerAttribute = (name, type, options = {}) => {
            const attributeName = safeIdentifier(name, 'attribute');
            const attributeType = glslValueType(type);
            const builtIn = ['position', 'normal', 'uv'].includes(attributeName);
            const existing = attributes.get(attributeName);
            if (existing && existing.type !== attributeType) {
                throw new Error(`Geometry attribute "${attributeName}" is requested with both ${existing.type} and ${attributeType}.`);
            }
            if (!existing) {
                attributes.set(attributeName, {
                    name: attributeName,
                    type: attributeType,
                    builtIn,
                    guardedDefine: options.guardedDefine || ''
                });
            }
            return attributeName;
        };
        const registerAutoVarying = (key, type, expression) => {
            const bridgeKey = `auto:${key}`;
            let bridge = varyings.get(bridgeKey);
            if (!bridge) {
                bridge = { name: `vVSGAuto_${safeIdentifier(key, 'Value')}`, type, glslType: glslValueType(type), expression };
                varyings.set(bridgeKey, bridge);
            }
            return { expr: bridge.name, type };
        };
        const geometryAttributeValue = (name, type, stage) => {
            const attributeName = registerAttribute(name, type);
            if (stage === 'vertex') return { expr: attributeName, type };
            return registerAutoVarying(attributeName, type, attributeName);
        };
        const registerExactUniform = (name, definition, owner) => {
            const uniformName = safeIdentifier(name, 'uValue');
            const existing = uniforms[uniformName];
            const requestedType = definition.type === 'color' ? 'vec3' : definition.type;
            if (existing) {
                const existingType = existing.type === 'color' ? 'vec3' : existing.type;
                if (existingType !== requestedType) {
                    throw new Error(`Uniform "${uniformName}" is requested with both ${existingType} and ${requestedType}.`);
                }
                return uniformName;
            }
            uniforms[uniformName] = Object.assign({}, definition, { _owner: owner });
            delete uniforms[uniformName]._owner;
            return uniformName;
        };

        const addUniform = (name, definition) => {
            let candidate = safeIdentifier(name, 'uValue');
            if (!candidate.startsWith('u')) candidate = `uVSG_${candidate}`;
            let unique = candidate;
            let index = 2;
            while (uniforms[unique] && uniforms[unique]._owner !== definition._owner) unique = `${candidate}_${index++}`;
            uniforms[unique] = Object.assign({}, definition);
            delete uniforms[unique]._owner;
            return unique;
        };

        const inputPortDefinition = (node, portId) => getNodeInputPorts(node, materials).find(entry => entry.id === portId);

        const inputTextures = new Map();
        const readInput = (node, portId, stage, forcedType) => {
            const definition = inputPortDefinition(node, portId) || { id: portId, type: forcedType || 'float', default: 0 };
            const edge = incoming.get(`${node.id}:${portId}`);
            if (edge) return castExpression(compileOutput(edge.from.node, edge.from.port, stage), forcedType || definition.type);
            const stored = node.inputValues && node.inputValues[portId] !== undefined ? node.inputValues[portId] : definition.default;
            const requestedType = forcedType || definition.type;
            const resolvedType = requestedType === 'any' ? literalValueType(stored) : requestedType;
            if (resolvedType === 'texture') {
                if (typeof stored === 'string' && stored) {
                    const key = `${node.id}:${portId}`;
                    if (!inputTextures.has(key)) {
                        inputTextures.set(key, addUniform(`uVSG_${node.id}_${portId}`, {
                            _owner: key, type: 'sampler2D', value: null, texture_uuid: stored, expose: false
                        }));
                    }
                    return { expr: inputTextures.get(key), type: 'texture' };
                }
                uniforms.map = uniforms.map || { type: 'sampler2D', value: null, expose: true, repeat: true };
            }
            return { expr: literalForType(stored, resolvedType), type: resolvedType };
        };

        const compileOutput = (nodeId, outputPortId, stage) => {
            const cacheKey = `${nodeId}:${outputPortId}`;
            const cache = caches[stage];
            if (cache.has(cacheKey)) return cache.get(cacheKey);
            if (compiling.has(`${stage}:${cacheKey}`)) throw new Error('Cyclic shader expression detected.');
            compiling.add(`${stage}:${cacheKey}`);
            const node = nodeMap.get(nodeId);
            const definition = getNodeDefinition(node?.type);
            if (!node || !definition) throw new Error(`Unknown node in expression: ${nodeId}`);
            if (Array.isArray(definition.stages) && definition.stages.length && !definition.stages.includes(stage)) {
                throw new Error(`${getNodeDisplayTitle(node)} cannot be evaluated in the ${stage} stage.`);
            }
            let result;

            if (node.type === 'float_parameter' || node.type === 'bool_parameter' || node.type === 'color_parameter' || node.type === 'vector2_parameter' || node.type === 'vector3_parameter' || node.type === 'vector4_parameter') {
                const type = getNodeOutputPorts(node)[0].type;
                const suffix = String(node.id).replace(/[^a-zA-Z0-9]/g, '').slice(-6);
                const uniformName = addUniform(`uVSG_${safeIdentifier(node.data.name, 'Value')}_${suffix}`, {
                    _owner: node.id,
                    type: type === 'color' ? 'vec3' : type,
                    value: deepClone(node.data.value),
                    hexValue: type === 'color' ? colorArrayToHex(node.data.value) : undefined,
                    is_color: type === 'color',
                    expose: node.data.expose !== false,
                    min: node.data.min,
                    max: node.data.max,
                    step: node.data.step,
                    label: node.data.name
                });
                result = { expr: uniformName, type };
            } else if (node.type === 'project_texture') {
                uniforms.map = uniforms.map || { type: 'sampler2D', value: null, expose: true, repeat: true };
                result = { expr: 'map', type: 'texture' };
            } else if (node.type === 'texture_parameter') {
                const suffix = String(node.id).replace(/[^a-zA-Z0-9]/g, '').slice(-6);
                const uniformName = addUniform(`uVSG_${safeIdentifier(node.data.name, 'Texture')}_${suffix}`, {
                    _owner: node.id, type: 'sampler2D', value: null, expose: node.data.expose !== false, repeat: false, label: node.data.name,
                    ...(node.data.textureUuid ? { texture_uuid: node.data.textureUuid } : {})
                });
                result = { expr: uniformName, type: 'texture' };
            } else if (node.type === 'uv') {
                result = { expr: stage === 'vertex' ? 'uv' : 'vVSGUv', type: 'vec2' };
            } else if (node.type === 'time') {
                uniforms.uTime = uniforms.uTime || { type: 'float', value: 0, expose: false };
                result = { expr: 'uTime', type: 'float' };
            } else if (node.type === 'world_position') {
                result = { expr: stage === 'vertex' ? '(modelMatrix * vec4(position, 1.0)).xyz' : 'vVSGWorldPosition', type: 'vec3' };
            } else if (node.type === 'world_normal') {
                result = { expr: stage === 'vertex' ? 'normalize(mat3(modelMatrix) * normal)' : 'normalize(vVSGWorldNormal)', type: 'vec3' };
            } else if (node.type === 'view_direction') {
                result = { expr: stage === 'vertex' ? 'normalize(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz)' : 'normalize(cameraPosition - vVSGWorldPosition)', type: 'vec3' };
            } else if (node.type === 'camera_position') {
                result = { expr: 'cameraPosition', type: 'vec3' };
            } else if (node.type === 'vertex_position') {
                result = { expr: 'position', type: 'vec3' };
            } else if (node.type === 'vertex_normal') {
                result = { expr: 'normal', type: 'vec3' };
            } else if (node.type === 'vertex_tangent') {
                registerAttribute('tangent', 'vec4', { guardedDefine: 'USE_TANGENT' });
                result = { expr: 'tangent.xyz', type: 'vec3' };
            } else if (node.type === 'vertex_color') {
                registerAttribute('color', 'vec3', { guardedDefine: 'USE_COLOR' });
                result = { expr: 'vec4(color, 1.0)', type: 'vec4' };
            } else if (node.type === 'uv_channel') {
                const channel = Math.max(0, Math.min(3, Math.round(Number(node.data?.channel) || 0)));
                const attributeName = channel === 0 ? 'uv' : channel === 1 ? 'uv2' : channel === 2 ? 'uv3' : 'uv4';
                const guardedDefine = channel === 1 ? 'USE_UV2' : '';
                registerAttribute(attributeName, 'vec2', { guardedDefine });
                result = { expr: attributeName, type: 'vec2' };
            } else if (node.type === 'geometry_attribute') {
                const valueType = ['float', 'vec2', 'vec3', 'vec4'].includes(node.data?.attributeType) ? node.data.attributeType : 'float';
                const attributeName = registerAttribute(node.data?.attributeName || 'highlight', valueType);
                result = { expr: attributeName, type: valueType };
            } else if (node.type === 'varying') {
                const valueType = ['float', 'vec2', 'vec3', 'vec4', 'color'].includes(node.data?.valueType) ? node.data.valueType : 'float';
                if (stage === 'vertex') {
                    result = readInput(node, 'in', 'vertex', valueType);
                } else {
                    let bridge = varyings.get(node.id);
                    if (!bridge) {
                        const source = readInput(node, 'in', 'vertex', valueType);
                        const suffix = String(node.id).replace(/[^a-zA-Z0-9]/g, '').slice(-6);
                        const varyingName = `vVSG_${safeIdentifier(node.data?.name || 'Varying', 'Varying')}_${suffix}`;
                        bridge = {
                            name: varyingName,
                            type: valueType,
                            glslType: glslValueType(valueType),
                            expression: castExpression(source, valueType).expr
                        };
                        varyings.set(node.id, bridge);
                    }
                    result = { expr: bridge.name, type: bridge.type };
                }
            } else if (node.type === 'uniform_reference') {
                const valueType = ['bool', 'int', 'float', 'vec2', 'vec3', 'vec4', 'color'].includes(node.data?.uniformType) ? node.data.uniformType : 'float';
                const uniformName = safeIdentifier(node.data?.name || 'uValue', 'uValue');
                const builtInUniforms = new Set([
                    'modelMatrix', 'modelViewMatrix', 'projectionMatrix', 'viewMatrix',
                    'normalMatrix', 'cameraPosition'
                ]);
                if (!builtInUniforms.has(uniformName)) {
                    const value = parseLooseValue(node.data?.value ?? defaultValueForType(valueType), valueType);
                    registerExactUniform(uniformName, {
                        type: valueType === 'color' ? 'vec3' : valueType,
                        value,
                        hexValue: valueType === 'color' ? colorArrayToHex(value) : undefined,
                        is_color: valueType === 'color',
                        expose: node.data?.expose !== false,
                        label: node.data?.name || uniformName
                    }, node.id);
                }
                result = { expr: uniformName, type: valueType };
            } else if (node.type === 'fragment_coordinate') {
                result = { expr: 'gl_FragCoord', type: 'vec4' };
            } else if (node.type === 'front_facing') {
                result = { expr: 'gl_FrontFacing', type: 'bool' };
            } else if (node.type === 'normalized_face_uv') {
                result = geometryAttributeValue('normalizedFaceUv', 'vec2', stage);
            } else if (node.type === 'face_size') {
                result = geometryAttributeValue('faceSize', 'vec2', stage);
            } else if (node.type === 'global_face_size') {
                result = geometryAttributeValue('globalFaceSize', 'vec2', stage);
            } else if (node.type === 'uv_size') {
                result = geometryAttributeValue('uvSize', 'vec2', stage);
            } else if (node.type === 'normalized_uv_size') {
                const uvSizeValue = geometryAttributeValue('uvSize', 'vec2', stage);
                const faceSizeValue = geometryAttributeValue('faceSize', 'vec2', stage);
                registerExactUniform('TEXTURE_SIZE', { type: 'vec2', value: [16, 16], expose: false }, node.id);
                result = { expr: `(((${uvSizeValue.expr}) * (${faceSizeValue.expr})) / max(TEXTURE_SIZE, vec2(1.0)))`, type: 'vec2' };
            } else if (node.type === 'auto_tile_state') {
                result = geometryAttributeValue('autoTile', 'float', stage);
            } else if (node.type === 'texture_size') {
                registerExactUniform('TEXTURE_SIZE', { type: 'vec2', value: [16, 16], expose: false }, node.id);
                result = { expr: 'TEXTURE_SIZE', type: 'vec2' };
            } else if (node.type === 'screen_uv') {
                result = { expr: 'saScreenUVFromFragCoord(gl_FragCoord.xy)', type: 'vec2' };
            } else if (node.type === 'screen_size') {
                result = { expr: 'SA_SCREEN_SIZE', type: 'vec2' };
            } else if (node.type === 'screen_texel_size') {
                result = { expr: 'SA_SCREEN_TEXEL_SIZE', type: 'vec2' };
            } else if (node.type === 'screen_info') {
                const symbols = { near: 'SA_SCREEN_CAMERA_NEAR', far: 'SA_SCREEN_CAMERA_FAR', dpr: 'SA_SCREEN_DPR', frame: 'SA_SCREEN_FRAME_ID', colorAvailable: 'SA_SCREEN_AVAILABLE', depthAvailable: 'SA_SCREEN_DEPTH_AVAILABLE' };
                result = { expr: symbols[outputPortId] || 'SA_SCREEN_AVAILABLE', type: 'float' };
            } else if (node.type === 'scene_color') {
                const uvValue = readInput(node, 'uv', stage, 'vec2');
                const sample = `saSampleScreenColor(${uvValue.expr})`;
                if (outputPortId === 'rgb') result = { expr: `${sample}.rgb`, type: 'color' };
                else if (outputPortId === 'a') result = { expr: `${sample}.a`, type: 'float' };
                else result = { expr: sample, type: 'vec4' };
            } else if (node.type === 'scene_depth') {
                const uvValue = readInput(node, 'uv', stage, 'vec2');
                const raw = `saSampleScreenDepth(${uvValue.expr})`;
                if (node.data?.mode === 'eye') result = { expr: `max(-saScreenDepthToViewZ(${raw}), 0.0)`, type: 'float' };
                else if (node.data?.mode === 'linear01') result = { expr: `clamp(max(-saScreenDepthToViewZ(${raw}), 0.0) / max(SA_SCREEN_CAMERA_FAR, 0.0001), 0.0, 1.0)`, type: 'float' };
                else result = { expr: raw, type: 'float' };
            } else if (node.type === 'scene_view_position') {
                const uvValue = readInput(node, 'uv', stage, 'vec2');
                const depthValue = readInput(node, 'depth', stage, 'float');
                result = { expr: `saScreenReconstructViewPosition(${uvValue.expr}, ${depthValue.expr})`, type: 'vec3' };
            } else if (node.type === 'scene_world_position') {
                const uvValue = readInput(node, 'uv', stage, 'vec2');
                const depthValue = readInput(node, 'depth', stage, 'float');
                result = { expr: `saScreenReconstructWorldPosition(${uvValue.expr}, ${depthValue.expr})`, type: 'vec3' };
            } else if (node.type === 'negate') {
                const value = readInput(node, 'value', stage);
                result = { expr: `(-(${value.expr}))`, type: value.type };
            } else if (node.type === 'refract') {
                const incident = readInput(node, 'incident', stage, 'vec3');
                const normal = readInput(node, 'normal', stage, 'vec3');
                const eta = readInput(node, 'eta', stage, 'float');
                result = { expr: `refract(${incident.expr}, ${normal.expr}, ${eta.expr})`, type: 'vec3' };
            } else if (node.type === 'faceforward') {
                const normal = readInput(node, 'normal', stage, 'vec3');
                const incident = readInput(node, 'incident', stage, 'vec3');
                const reference = readInput(node, 'reference', stage, 'vec3');
                result = { expr: `faceforward(${normal.expr}, ${incident.expr}, ${reference.expr})`, type: 'vec3' };
            } else if (node.type === 'less_than' || node.type === 'greater_than' || node.type === 'equal') {
                const a = readInput(node, 'a', stage, 'float');
                const b = readInput(node, 'b', stage, 'float');
                const operator = node.type === 'less_than' ? '<' : node.type === 'greater_than' ? '>' : '==';
                result = { expr: `((${a.expr}) ${operator} (${b.expr}))`, type: 'bool' };
            } else if (node.type === 'boolean_not') {
                const value = readInput(node, 'value', stage, 'bool');
                result = { expr: `(!(${value.expr}))`, type: 'bool' };
            } else if (node.type === 'boolean_and' || node.type === 'boolean_or') {
                const a = readInput(node, 'a', stage, 'bool');
                const b = readInput(node, 'b', stage, 'bool');
                result = { expr: `((${a.expr}) ${node.type === 'boolean_and' ? '&&' : '||'} (${b.expr}))`, type: 'bool' };
            } else if (definition.operation) {
                const a = readInput(node, 'a', stage);
                const b = readInput(node, 'b', stage);
                const type = unifyTypes([a.type, b.type]);
                result = { expr: `((${castExpression(a, type).expr}) ${definition.operation} (${castExpression(b, type).expr}))`, type };
            } else if (definition.functionName) {
                const inputs = definition.inputs.map(entry => readInput(node, entry.id, stage));
                const argumentType = unifyTypes(inputs.map(entry => entry.type));
                const outputType = definition.forceOutputType || argumentType;
                const args = inputs.map(entry => castExpression(entry, argumentType).expr);
                result = { expr: `${definition.functionName}(${args.join(', ')})`, type: outputType };
            } else if (definition.unary || definition.unaryPrefix) {
                const value = readInput(node, 'value', stage);
                const expression = definition.unaryPrefix
                    ? `(${definition.unaryPrefix}(${value.expr}))`
                    : `${definition.unary}(${value.expr}${definition.unarySuffix || ''})`;
                result = { expr: expression, type: definition.forceOutputType || value.type };
            } else if (node.type === 'remap') {
                const value = readInput(node, 'value', stage);
                const inputMin = readInput(node, 'inMin', stage);
                const inputMax = readInput(node, 'inMax', stage);
                const outputMin = readInput(node, 'outMin', stage);
                const outputMax = readInput(node, 'outMax', stage);
                const type = unifyTypes([value.type, inputMin.type, inputMax.type, outputMin.type, outputMax.type]);
                const typedValue = castExpression(value, type).expr;
                const inMin = castExpression(inputMin, type).expr;
                const inMax = castExpression(inputMax, type).expr;
                const outMin = castExpression(outputMin, type).expr;
                const outMax = castExpression(outputMax, type).expr;
                result = { expr: `((${outMin}) + ((${typedValue}) - (${inMin})) * ((${outMax}) - (${outMin})) / max((${inMax}) - (${inMin}), ${literalForType(0.00001, type)}))`, type };
            } else if (node.type === 'combine') {
                const values = ['x', 'y', 'z', 'w'].map(key => readInput(node, key, stage, 'float').expr);
                const count = outputPortId === 'xy' ? 2 : outputPortId === 'xyz' ? 3 : 4;
                result = { expr: `vec${count}(${values.slice(0, count).join(', ')})`, type: `vec${count}` };
            } else if (node.type === 'split') {
                const value = readInput(node, 'value', stage);
                const component = { x: 'x', y: 'y', z: 'z', w: 'w' }[outputPortId] || 'x';
                result = { expr: `(${castExpression(value, 'vec4').expr}).${component}`, type: 'float' };
            } else if (node.type === 'sample_texture') {
                const texture = readInput(node, 'texture', stage, 'texture');
                const uvValue = readInput(node, 'uv', stage, 'vec2');
                const sample = `texture2D(${texture.expr}, ${uvValue.expr})`;
                if (outputPortId === 'rgb') result = { expr: `${sample}.rgb`, type: 'color' };
                else if (['r', 'g', 'b', 'a'].includes(outputPortId)) result = { expr: `${sample}.${outputPortId}`, type: 'float' };
                else result = { expr: sample, type: 'vec4' };
            } else if (node.type === 'tiling_offset') {
                const uvValue = readInput(node, 'uv', stage, 'vec2');
                const tiling = readInput(node, 'tiling', stage, 'vec2');
                const offset = readInput(node, 'offset', stage, 'vec2');
                result = { expr: `((${uvValue.expr}) * (${tiling.expr}) + (${offset.expr}))`, type: 'vec2' };
            } else if (node.type === 'checkerboard') {
                const uvValue = readInput(node, 'uv', stage, 'vec2');
                const scale = readInput(node, 'scale', stage, 'float');
                result = { expr: `mod(floor((${uvValue.expr}).x * (${scale.expr})) + floor((${uvValue.expr}).y * (${scale.expr})), 2.0)`, type: 'float' };
            } else if (node.type === 'simple_noise') {
                functions[stage].add(VSG_NOISE_GLSL);
                const uvValue = readInput(node, 'uv', stage, 'vec2');
                const scale = readInput(node, 'scale', stage, 'float');
                result = { expr: `vsgNoise21((${uvValue.expr}) * (${scale.expr}))`, type: 'float' };
            } else if (node.type === 'triplanar_sample') {
                functions.fragment.add(VSG_TRIPLANAR_GLSL);
                const texture = readInput(node, 'texture', stage, 'texture');
                const position = readInput(node, 'position', stage, 'vec3');
                const normal = readInput(node, 'normal', stage, 'vec3');
                const tiling = readInput(node, 'tiling', stage, 'float');
                const blend = readInput(node, 'blend', stage, 'float');
                const sample = `vsgTriplanarSample(${texture.expr}, ${position.expr}, ${normal.expr}, ${tiling.expr}, ${blend.expr})`;
                if (outputPortId === 'rgb') result = { expr: `${sample}.rgb`, type: 'color' };
                else if (outputPortId === 'a') result = { expr: `${sample}.a`, type: 'float' };
                else result = { expr: sample, type: 'vec4' };
            } else if (node.type === 'autotile_uv') {
                functions.fragment.add(VSG_AUTOTILE_GLSL);
                const atlasUv = readInput(node, 'uv', stage, 'vec2');
                const manualTiling = readInput(node, 'tiling', stage, 'vec2');
                const localUv = geometryAttributeValue('normalizedFaceUv', 'vec2', stage);
                const faceSize = geometryAttributeValue('globalFaceSize', 'vec2', stage);
                const uvSize = geometryAttributeValue('uvSize', 'vec2', stage);
                const autoTile = geometryAttributeValue('autoTile', 'float', stage);
                const autoTileBasis = geometryAttributeValue('autoTileBasis', 'vec4', stage);
                const mode = node.data?.mode === 'manual' ? 0.0 : node.data?.mode === 'geometry' ? 1.0 : 2.0;
                result = { expr: `vsgResolveAutotileUv(${atlasUv.expr}, ${localUv.expr}, ${faceSize.expr}, ${uvSize.expr}, ${autoTile.expr}, ${autoTileBasis.expr}, ${manualTiling.expr}, ${mode.toFixed(1)})`, type: 'vec2' };
            } else if (node.type === 'texture_relief') {
                functions.fragment.add(VSG_RELIEF_GLSL);
                const heightTexture = readInput(node, 'heightTexture', stage, 'texture');
                const uvValue = readInput(node, 'uv', stage, 'vec2');
                const view = readInput(node, 'view', stage, 'vec3');
                const height = readInput(node, 'height', stage, 'float');
                const steps = readInput(node, 'steps', stage, 'float');
                const reliefUv = `vsgReliefUv(${heightTexture.expr}, ${uvValue.expr}, vVSGWorldPosition, vVSGWorldNormal, ${view.expr}, ${height.expr}, ${steps.expr})`;
                if (outputPortId === 'height') result = { expr: `texture2D(${heightTexture.expr}, ${reliefUv}).r`, type: 'float' };
                else result = { expr: reliefUv, type: 'vec2' };
            } else if (node.type === 'fresnel') {
                const normal = readInput(node, 'normal', stage, 'vec3');
                const view = readInput(node, 'view', stage, 'vec3');
                const power = readInput(node, 'power', stage, 'float');
                result = { expr: `pow(1.0 - clamp(dot(normalize(${normal.expr}), normalize(${view.expr})), 0.0, 1.0), max(${power.expr}, 0.0001))`, type: 'float' };
            } else if (node.type === 'rim_lighting') {
                const normal = readInput(node, 'normal', stage, 'vec3');
                const view = readInput(node, 'view', stage, 'vec3');
                const color = readInput(node, 'color', stage, 'vec3');
                const power = readInput(node, 'power', stage, 'float');
                const intensity = readInput(node, 'intensity', stage, 'float');
                const mask = `(pow(1.0 - clamp(abs(dot(normalize(${normal.expr}), normalize(${view.expr}))), 0.0, 1.0), max(${power.expr}, 0.0001)) * max(${intensity.expr}, 0.0))`;
                result = outputPortId === 'color' ? { expr: `((${color.expr}) * ${mask})`, type: 'color' } : { expr: mask, type: 'float' };
            } else if (node.type === 'bump_from_height') {
                functions.fragment.add(VSG_BUMP_GLSL);
                const height = readInput(node, 'height', stage, 'float');
                const normal = readInput(node, 'normal', stage, 'vec3');
                const strength = readInput(node, 'strength', stage, 'float');
                const distanceValue = readInput(node, 'distance', stage, 'float');
                result = { expr: `vsgBumpFromHeight(vVSGWorldPosition, ${normal.expr}, ${height.expr}, ${strength.expr}, ${distanceValue.expr})`, type: 'vec3' };
            } else if (node.type === 'normal_from_texture') {
                if (stage !== 'fragment') throw new Error('Normal from Texture can only be evaluated in the fragment stage.');
                functions.fragment.add(VSG_NORMAL_GLSL);
                const sample = readInput(node, 'sample', stage, 'vec3');
                const strength = readInput(node, 'strength', stage, 'float');
                result = { expr: `vsgNormalFromMap(vVSGWorldNormal, vVSGWorldPosition, vVSGUv, ${sample.expr}, ${strength.expr})`, type: 'vec3' };
            } else if (node.type === 'branch') {
                const condition = readInput(node, 'condition', stage, 'bool');
                const whenTrue = readInput(node, 'true', stage);
                const whenFalse = readInput(node, 'false', stage);
                const type = unifyTypes([whenTrue.type, whenFalse.type]);
                result = { expr: `((${condition.expr}) ? (${castExpression(whenTrue, type).expr}) : (${castExpression(whenFalse, type).expr}))`, type };
            } else if (node.type === 'reroute') {
                result = readInput(node, 'in', stage);
            } else if (node.type === 'custom_expression') {
                customCode[stage].add(node.id);
                const a = readInput(node, 'a', stage);
                const b = readInput(node, 'b', stage);
                const c = readInput(node, 'c', stage);
                const expression = String(node.data.expression || 'A')
                    .replace(/\bA\b/g, `(${a.expr})`)
                    .replace(/\bB\b/g, `(${b.expr})`)
                    .replace(/\bC\b/g, `(${c.expr})`);
                result = { expr: `(${expression})`, type: node.data.outputType || 'float' };
            } else {
                throw new Error(`Node compiler not implemented: ${node.type}`);
            }
            if (String(result?.expr || '').length > MAX_EXPRESSION_CHARS) throw new Error(tr('graph_expression_too_complex'));
            compiling.delete(`${stage}:${cacheKey}`);
            cache.set(cacheKey, result);
            return result;
        };

        const outputInput = (portId, stage, type) => readInput(outputNode, portId, stage, type);
        const legacyVertexOffset = outputInput('vertexOffset', 'vertex', 'vec3');
        const vertexOutputNode = graph.nodes.find(node => node.type === 'vertex_output') || null;
        let vertexPosition = { expr: 'position', type: 'vec3' };
        let vertexNormal = { expr: 'normal', type: 'vec3' };
        if (vertexOutputNode) {
            const positionEdge = incoming.get(`${vertexOutputNode.id}:position`);
            if (positionEdge) {
                const sourcePosition = readInput(vertexOutputNode, 'position', 'vertex', 'vec3');
                vertexPosition = vertexOutputNode.data?.positionMode === 'offset'
                    ? { expr: `(position + (${sourcePosition.expr}))`, type: 'vec3' }
                    : sourcePosition;
            }
            const normalEdge = incoming.get(`${vertexOutputNode.id}:normal`);
            if (normalEdge) vertexNormal = readInput(vertexOutputNode, 'normal', 'vertex', 'vec3');
        }
        const finalVertexPosition = {
            expr: `((${vertexPosition.expr}) + (${legacyVertexOffset.expr}))`,
            type: 'vec3'
        };
        const baseColor = outputInput('baseColor', 'fragment', 'vec3');
        const alpha = outputInput('alpha', 'fragment', 'float');
        const normalInput = outputInput('normal', 'fragment', 'vec3');
        const emission = outputInput('emission', 'fragment', 'vec3');
        const metallic = outputInput('metallic', 'fragment', 'float');
        const roughness = outputInput('roughness', 'fragment', 'float');
        const occlusion = outputInput('occlusion', 'fragment', 'float');
        const alphaClip = outputInput('alphaClip', 'fragment', 'float');

        const lightingUniforms = {
            AFFECTED_BY_LIGHT: { type: 'bool', value: true, expose: true },
            max_light_number: { type: 'int', value: 0, expose: false },
            uAmbient: { type: 'float', value: 0.22, expose: true, min: 0, max: 1, step: 0.05 },
            uAmbientColor: { type: 'vec3', value: [1, 1, 1], hexValue: '#ffffff', is_color: true, expose: true },
            uShadowStrength: { type: 'float', value: 1, expose: true, min: 0, max: 1, step: 0.05 },
            uShadowFloor: { type: 'float', value: 0, expose: true, min: 0, max: 1, step: 0.05 },
            LIGHTCOLOR: { type: 'vec3', value: [1, 1, 1], hexValue: '#ffffff', is_color: true, expose: true },
            uLightPos: { type: 'vec3v', value: Array.from({ length: 16 }, () => [0, 0, 0]), expose: false },
            uLightDir: { type: 'vec3v', value: Array.from({ length: 16 }, () => [0, -1, 0]), expose: false },
            uLightIntensity: { type: 'floatv', value: Array(16).fill(0), expose: false },
            uLightDistance: { type: 'floatv', value: Array(16).fill(0), expose: false },
            uLightConeAngle: { type: 'floatv', value: Array(16).fill(0), expose: false },
            uLightPenumbra: { type: 'floatv', value: Array(16).fill(0), expose: false },
            uLightType: { type: 'intv', value: Array(16).fill(0), expose: false },
            uLightColor: { type: 'vec3v', value: Array.from({ length: 16 }, () => [0, 0, 0]), expose: false },
            uLightCastShadow: { type: 'intv', value: Array(16).fill(0), expose: false },
            uLightShadowIndex: { type: 'intv', value: Array(16).fill(-1), expose: false },
            uWorldNormalMatrix: { type: 'mat3', value: null, expose: false },
            TEXTURE_SIZE: { type: 'vec2', value: [16, 16], expose: false },
            // Shader Architect's environment integration drives these on every
            // light-bound material; bindSharedLightUniforms() keeps them current.
            uSAEnvironmentEnabled: { type: 'int', value: 0, expose: false },
            uSAEnvironmentAmbient: { type: 'vec3', value: [1, 1, 1], expose: false },
            uSAEnvironmentStrength: { type: 'float', value: 0, expose: false }
        };
        Object.keys(lightingUniforms).forEach(name => { if (!uniforms[name]) uniforms[name] = lightingUniforms[name]; });

        const uniformDeclaration = (name, definition) => {
            const type = definition.type === 'color' ? 'vec3' : definition.type;
            if (type === 'vec3v') return `uniform vec3 ${name}[16];`;
            if (type === 'floatv') return `uniform float ${name}[16];`;
            if (type === 'intv') return `uniform int ${name}[16];`;
            if (type === 'texture' || type === 'sampler2D') return `uniform sampler2D ${name};`;
            return `uniform ${type || 'float'} ${name};`;
        };
        const escapeRegExp = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const vertexSourceProbe = [
            finalVertexPosition.expr,
            vertexNormal.expr,
            ...Array.from(caches.vertex.values()).map(result => result.expr),
            ...Array.from(varyings.values()).map(entry => entry.expression)
        ].join('\n');
        const vertexUniformNames = new Set(
            Object.keys(uniforms).filter(name => new RegExp(`\\b${escapeRegExp(name)}\\b`).test(vertexSourceProbe))
        );
        const vertexUniformDeclarations = Object.entries(uniforms)
            .filter(([name]) => vertexUniformNames.has(name))
            .map(([name, definition]) => uniformDeclaration(name, definition)).join('\n');
        const fragmentUniformDeclarations = Object.entries(uniforms)
            .map(([name, definition]) => uniformDeclaration(name, definition)).join('\n');
        const attributeDeclarations = Array.from(attributes.values())
            .filter(entry => !entry.builtIn)
            .map(entry => entry.guardedDefine
                ? `#ifndef ${entry.guardedDefine}\nattribute ${entry.type} ${entry.name};\n#endif`
                : `attribute ${entry.type} ${entry.name};`)
            .join('\n');
        const customVaryingDeclarations = Array.from(varyings.values())
            .map(entry => `varying ${entry.glslType} ${entry.name};`).join('\n');
        const customVaryingAssignments = Array.from(varyings.values())
            .map(entry => `    ${entry.name} = ${entry.expression};`).join('\n');
        const vertexFunctions = Array.from(functions.vertex).join('\n');
        const fragmentFunctions = Array.from(functions.fragment).join('\n');
        const globalCodeForStage = stage => {
            const blocks = [];
            for (const node of graph.nodes) {
                if (node.type !== 'global_expression' || !['both', stage].includes(node.data?.scope || 'both')) continue;
                const code = String(node.data.code || '').trim();
                if (!code) continue;
                customCode[stage].add(node.id);
                blocks.push(code);
            }
            return blocks.join('\n\n');
        };
        const vertexGlobalCode = globalCodeForStage('vertex');
        const fragmentGlobalCode = globalCodeForStage('fragment');

        const vertex = `#include <common>
#include <shadowmap_pars_vertex>
${attributeDeclarations}
${vertexUniformDeclarations}
varying vec2 vVSGUv;
varying vec3 vVSGWorldPosition;
varying vec3 vVSGWorldNormal;
${customVaryingDeclarations}
${vertexGlobalCode}
${vertexFunctions}
void main() {
    vec3 vsgObjectPosition = ${finalVertexPosition.expr};
    vec3 vsgObjectNormal = normalize(${vertexNormal.expr});
    vec3 transformedNormal = normalize(normalMatrix * vsgObjectNormal);
    vec4 worldPosition = modelMatrix * vec4(vsgObjectPosition, 1.0);
    vVSGUv = uv;
    vVSGWorldPosition = worldPosition.xyz;
    vVSGWorldNormal = normalize(mat3(modelMatrix) * vsgObjectNormal);
${customVaryingAssignments}
    gl_Position = projectionMatrix * modelViewMatrix * vec4(vsgObjectPosition, 1.0);
    #include <shadowmap_vertex>
}`;

        const fragment = `#include <common>
#include <packing>
#ifndef VSG_PUNCTUAL_LIGHT_COMPAT
#define VSG_PUNCTUAL_LIGHT_COMPAT
float punctualLightIntensityToIrradianceFactor(const in float lightDistance, const in float cutoffDistance, const in float decayExponent) {
#if defined(PHYSICALLY_CORRECT_LIGHTS)
    float distanceFalloff = 1.0 / max(pow(lightDistance, decayExponent), 0.01);
    if (cutoffDistance > 0.0) distanceFalloff *= pow2(saturate(1.0 - pow4(lightDistance / cutoffDistance)));
    return distanceFalloff;
#else
    if (cutoffDistance > 0.0 && decayExponent > 0.0) return pow(saturate(-lightDistance / cutoffDistance + 1.0), decayExponent);
    return 1.0;
#endif
}
float punctualLightIntensityToIrradianceFactor(const in float lightDistance, const in float cutoffDistance) {
    return punctualLightIntensityToIrradianceFactor(lightDistance, cutoffDistance, 1.0);
}
#endif
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${fragmentUniformDeclarations}
varying vec2 vVSGUv;
varying vec3 vVSGWorldPosition;
varying vec3 vVSGWorldNormal;
${customVaryingDeclarations}
${fragmentGlobalCode}
${fragmentFunctions}
float vsgDistanceAttenuation(float distanceToLight, float rangeValue) {
    if (rangeValue > 0.0) {
        if (distanceToLight >= rangeValue) return 0.0;
        float ratio = clamp(distanceToLight / rangeValue, 0.0, 1.0);
        float falloff = clamp(1.0 - pow(ratio, 4.0), 0.0, 1.0);
        return (falloff * falloff) / (distanceToLight * distanceToLight + 1.0);
    }
    return 1.0 / (1.0 + 0.04 * distanceToLight + 0.002 * distanceToLight * distanceToLight);
}
vec3 vsgFresnelSchlick(float cosTheta, vec3 f0) {
    return f0 + (1.0 - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}
float vsgDistributionGGX(vec3 N, vec3 H, float roughnessValue) {
    float a = max(roughnessValue * roughnessValue, 0.0025);
    float a2 = a * a;
    float nDotH = max(dot(N, H), 0.0);
    float denominator = nDotH * nDotH * (a2 - 1.0) + 1.0;
    return a2 / max(3.14159265 * denominator * denominator, 0.00001);
}
float vsgGeometrySchlick(float nDotV, float roughnessValue) {
    float r = roughnessValue + 1.0;
    float k = (r * r) / 8.0;
    return nDotV / max(nDotV * (1.0 - k) + k, 0.00001);
}
vec3 vsgEvaluateSurface(vec3 baseColor, vec3 normalValue, vec3 emissionValue, float metallicValue, float roughnessValue, float occlusionValue, int model) {
    if (!AFFECTED_BY_LIGHT) return baseColor + emissionValue;
    vec3 N = normalize(normalValue);
    vec3 V = normalize(cameraPosition - vVSGWorldPosition);
    vec3 direct = vec3(0.0);
    vec3 f0 = mix(vec3(0.04), baseColor, clamp(metallicValue, 0.0, 1.0));
    for (int i = 0; i < 16; i++) {
        if (i >= max_light_number) break;
        if (uLightIntensity[i] <= 0.0) continue;
        vec3 L;
        float attenuation = 1.0;
        if (uLightType[i] == 1) {
            L = normalize(-uLightDir[i]);
        } else {
            vec3 lightVector = uLightPos[i] - vVSGWorldPosition;
            float lightDistance = max(length(lightVector), 0.0001);
            L = lightVector / lightDistance;
            attenuation = vsgDistanceAttenuation(lightDistance, uLightDistance[i]);
            if (uLightType[i] == 2) {
                float theta = dot(-L, normalize(uLightDir[i]));
                float outerCutoff = cos(uLightConeAngle[i]);
                float innerCutoff = cos(uLightConeAngle[i] * (1.0 - clamp(uLightPenumbra[i], 0.0, 1.0)));
                attenuation *= innerCutoff <= outerCutoff + 0.0001 ? step(outerCutoff, theta) : clamp((theta - outerCutoff) / (innerCutoff - outerCutoff), 0.0, 1.0);
            }
        }
        vec3 radiance = uLightColor[i] * uLightIntensity[i] * attenuation;
        float nDotL = max(dot(N, L), 0.0);
        if (model == 2) nDotL = floor(nDotL * 4.0 + 0.5) / 4.0;
        vec3 H = normalize(V + L);
        if (model == 0 || model == 2) {
            float specularPower = mix(96.0, 4.0, clamp(roughnessValue, 0.0, 1.0));
            vec3 specular = f0 * pow(max(dot(N, H), 0.0), specularPower);
            direct += (baseColor * nDotL + specular) * radiance;
        } else {
            float nDotV = max(dot(N, V), 0.0);
            float nDotH = max(dot(N, H), 0.0);
            float hDotV = max(dot(H, V), 0.0);
            float distribution = vsgDistributionGGX(N, H, roughnessValue);
            float geometry = vsgGeometrySchlick(nDotV, roughnessValue) * vsgGeometrySchlick(nDotL, roughnessValue);
            vec3 fresnel = vsgFresnelSchlick(hDotV, f0);
            vec3 specular = distribution * geometry * fresnel / max(4.0 * nDotV * nDotL, 0.0001);
            vec3 diffuse = (vec3(1.0) - fresnel) * (1.0 - metallicValue) * baseColor / 3.14159265;
            direct += (diffuse + specular) * radiance * nDotL;
        }
    }
    float shadow = mix(1.0, max(getShadowMask(), clamp(uShadowFloor, 0.0, 1.0)), clamp(uShadowStrength, 0.0, 1.0));
    vec3 ambientLight = max(uAmbientColor, vec3(0.0)) * max(uAmbient, 0.0);
    if (uSAEnvironmentEnabled == 1) {
        ambientLight += max(uSAEnvironmentAmbient, vec3(0.0)) * max(uSAEnvironmentStrength, 0.0);
    }
    vec3 ambient = ambientLight * baseColor * clamp(occlusionValue, 0.0, 1.0);
    return max((ambient + direct * shadow) * LIGHTCOLOR + emissionValue, vec3(0.0));
}
void main() {
    vec3 vsgBaseColor = max(${baseColor.expr}, vec3(0.0));
    float vsgAlpha = ${graph.settings.alphaMode === 'opaque' ? '1.0' : `clamp(${alpha.expr}, 0.0, 1.0)`};
    float vsgAlphaClip = clamp(${alphaClip.expr}, 0.0, 1.0);
    ${graph.settings.alphaMode === 'opaque' ? '' : 'if (vsgAlpha < vsgAlphaClip) discard;'}
    vec3 vsgInputNormal = ${normalInput.expr};
    vec3 vsgNormal = dot(vsgInputNormal, vsgInputNormal) > 0.000001 ? normalize(vsgInputNormal) : normalize(vVSGWorldNormal);
    vec3 vsgEmission = max(${emission.expr}, vec3(0.0));
    int vsgLightingModel = ${outputNode.data.lightingModel === 'unlit' ? 3 : outputNode.data.lightingModel === 'toon' ? 2 : outputNode.data.lightingModel === 'pbr' ? 1 : 0};
    vec3 vsgFinal = vsgLightingModel == 3 ? vsgBaseColor + vsgEmission : vsgEvaluateSurface(vsgBaseColor, vsgNormal, vsgEmission, clamp(${metallic.expr}, 0.0, 1.0), clamp(${roughness.expr}, 0.04, 1.0), clamp(${occlusion.expr}, 0.0, 1.0), vsgLightingModel);
    #ifdef SA_LIGHTFLOW_MRT_ENABLED
        saMRTSurface = vec4(normalize((viewMatrix * vec4(vsgNormal, 0.0)).xyz) * 0.5 + 0.5, saMRTSurface.a);
        vec3 vsgEncodedEmission = log2(
            vec3(1.0) + clamp(vsgEmission, vec3(0.0), vec3(16.0))
        ) * 0.2446505421;
        saMRTEmission = vec4(vsgEncodedEmission, saMRTEmission.a);
    #endif
    gl_FragColor = vec4(vsgFinal, vsgAlpha);
}`;

        if (vertex.length > MAX_GENERATED_SHADER_CHARS || fragment.length > MAX_GENERATED_SHADER_CHARS) {
            throw new Error(tr('graph_expression_too_complex'));
        }

        return {
            kind: 'generated',
            materialId: materialIdForGraph(graph),
            name: graph.name,
            vertex,
            fragment,
            uniforms,
            customCode: { vertex: [...customCode.vertex], fragment: [...customCode.fragment] },
            enableShadows: outputNode.data.lightingModel !== 'unlit',
            doubleSided: !!outputNode.data.doubleSided,
            depthWrite: outputNode.data.depthWrite !== false,
            transparent: graph.settings.alphaMode === 'blend'
        };
    }

    function compilePresetGraph(graph, outputNode, options = {}) {
        const materials = options.materials || {};
        const base = materials[outputNode.data?.baseMaterialId];
        if (!base) throw new Error(tr('preset_base_missing'));
        const overrides = {};
        getNodeInputPorts(outputNode, materials).forEach(input => {
            const edge = graph.edges.find(entry => entry.to.node === outputNode.id && entry.to.port === input.id);
            const uniformName = input.id.replace(/^uniform:/, '');
            const value = edge
                ? evaluateConstantNode(graph, edge.from.node, edge.from.port, materials)
                : outputNode.inputValues?.[input.id];
            if (value !== null && value !== undefined) overrides[uniformName] = deepClone(value);
        });
        return {
            kind: 'preset',
            materialId: materialIdForGraph(graph),
            name: graph.name,
            baseMaterialId: base.id,
            vertex: base.vertex,
            fragment: base.fragment,
            uniforms: base.uniforms,
            overrides,
            enableShadows: !!base.enableShadows,
            supportsScreenSpaceReflections: !!base.supportsScreenSpaceReflections,
            doubleSided: !!outputNode.data.doubleSided,
            depthWrite: outputNode.data.depthWrite !== false,
            transparent: graph.settings.alphaMode === 'blend' || graph.settings.alphaMode === 'additive'
        };
    }

    function compileGraph(graph, options = {}) {
        if (graph?.settings?.graphKind === 'subgraph') throw new Error('Sub Graphs compile through a parent material graph and cannot be applied standalone.');
        const expandedGraph = graph.nodes?.some(node => node.type === 'subgraph_instance') ? expandSubgraphs(graph, options.graphs || []) : graph;
        const messages = validateGraph(expandedGraph, Object.assign({}, options, { _subgraphsExpanded: true }));
        const errors = messages.filter(message => message.severity === 'error');
        if (errors.length) {
            const error = new Error(errors.map(entry => entry.message).join('\n'));
            error.messages = messages;
            throw error;
        }
        const outputNode = expandedGraph.nodes.find(node => node.type === 'surface_output' || node.type === 'preset_output');
        const result = outputNode.type === 'preset_output'
            ? compilePresetGraph(expandedGraph, outputNode, options)
            : compileExpressionGraph(expandedGraph, outputNode, options);
        result.messages = messages;
        result.graphId = graph.id;
        result.graphRevision = graph.revision;
        result.alphaMode = graph.settings.alphaMode;
        result.expandedNodeCount = expandedGraph.nodes.length;
        return result;
    }

    const CORE_API = Object.freeze({
        GRAPH_FORMAT,
        GRAPH_FORMAT_VERSION,
        GRAPH_PROJECT_PROPERTY,
        TYPE_META,
        CATEGORY_META,
        NODE_DEFINITIONS,
        createGraph,
        createNode,
        placeLibraryNode,
        createEdge,
        sanitizeGraph,
        serializeGraph,
        parseGraphFile,
        validateGraph,
        compileGraph,
        expandSubgraphs,
        getSubgraphInterface,
        canConnectTypes,
        repairPresetParameterConnections,
        materialIdForGraph
    });

    if (typeof Plugin === 'undefined') {
        if (typeof module !== 'undefined' && module.exports) module.exports = CORE_API;
        return;
    }

    function presetParameterType(uniformType) {
        if (uniformType === 'bool') return 'bool_parameter';
        if (uniformType === 'vec2') return 'vector2_parameter';
        if (uniformType === 'vec4') return 'vector4_parameter';
        if (uniformType === 'vec3' || uniformType === 'color') return uniformType === 'color' ? 'color_parameter' : 'vector3_parameter';
        return 'float_parameter';
    }

    function createExactPresetGraph(name, baseMaterialId, controls) {
        const graph = createGraph(name, { withOutput: false });
        const columns = Math.max(1, Math.ceil(controls.length / 3));
        const rows = Math.max(1, Math.ceil(controls.length / columns));
        const outputY = 60 + Math.max(0, (rows * 124 - (82 + controls.length * 32)) / 2);
        const output = createNode('preset_output', 110 + columns * 300 + 90, outputY, {
            baseMaterialId,
            uniformPorts: controls.map(control => ({
                name: control.name,
                label: control.label || control.name,
                type: control.type || 'float',
                default: deepClone(control.value)
            }))
        });
        graph.nodes.push(output);
        controls.forEach((control, index) => {
            const type = control.nodeType || presetParameterType(control.type);
            const data = {
                name: control.label || control.name,
                value: deepClone(control.value),
                expose: control.expose !== false,
                min: control.min,
                max: control.max,
                step: control.step
            };
            if (type === 'color_parameter') data.hex = colorArrayToHex(control.value);
            const column = Math.floor(index / rows);
            const node = createNode(type, 110 + column * 300, 60 + index % rows * 124 + column % 2 * 48, data);
            graph.nodes.push(node);
            graph.edges.push(createEdge(node.id, 'value', output.id, `uniform:${control.name}`));
        });
        graph.viewport = { x: 80, y: 64, zoom: 0.9 };
        return graph;
    }

    function connect(graph, from, fromPort, to, toPort) {
        graph.edges.push(createEdge(from.id, fromPort, to.id, toPort));
    }

    function createUnlitTexturePreset() {
        const graph = createGraph('Unlit Texture', { withOutput: false });
        const texture = createNode('project_texture', 90, 120);
        const uvNode = createNode('uv', 90, 300);
        const sample = createNode('sample_texture', 360, 160);
        const output = createNode('surface_output', 700, 140, { lightingModel: 'unlit' });
        graph.nodes.push(texture, uvNode, sample, output);
        connect(graph, texture, 'texture', sample, 'texture');
        connect(graph, uvNode, 'uv', sample, 'uv');
        connect(graph, sample, 'rgb', output, 'baseColor');
        connect(graph, sample, 'a', output, 'alpha');
        return graph;
    }

    function createLitTexturePreset(model = 'lightflow', name = 'Lightflow Surface') {
        const graph = createGraph(name, { withOutput: false });
        const texture = createNode('project_texture', 70, 110);
        const uvNode = createNode('uv', 70, 280);
        const sample = createNode('sample_texture', 320, 130);
        const tint = createNode('color_parameter', 320, 420, { name: 'Tint', value: [1, 1, 1], hex: '#ffffff' });
        const multiply = createNode('multiply', 570, 170);
        const roughness = createNode('float_parameter', 570, 410, { name: 'Roughness', value: model === 'pbr' ? 0.62 : 0.78, min: 0.04, max: 1, step: 0.01 });
        const output = createNode('surface_output', 850, 150, { lightingModel: model });
        graph.nodes.push(texture, uvNode, sample, tint, multiply, roughness, output);
        connect(graph, texture, 'texture', sample, 'texture');
        connect(graph, uvNode, 'uv', sample, 'uv');
        connect(graph, sample, 'rgb', multiply, 'a');
        connect(graph, tint, 'value', multiply, 'b');
        connect(graph, multiply, 'out', output, 'baseColor');
        connect(graph, sample, 'a', output, 'alpha');
        connect(graph, roughness, 'value', output, 'roughness');
        graph.viewport = { x: 80, y: 60, zoom: 0.82 };
        return graph;
    }

    function createToonPreset() {
        const graph = createLitTexturePreset('toon', 'Toon Surface');
        const output = graph.nodes.find(node => node.type === 'surface_output');
        const rimColor = createNode('color_parameter', 390, 590, { name: 'Rim Color', value: [0.35, 0.65, 1], hex: '#59a6ff' });
        const normal = createNode('world_normal', 80, 520);
        const view = createNode('view_direction', 80, 680);
        const fresnel = createNode('fresnel', 370, 700);
        const rimStrength = createNode('float_parameter', 370, 870, { name: 'Rim Strength', value: 0.28, min: 0, max: 2, step: 0.01 });
        const rimMultiply = createNode('multiply', 650, 700);
        const strengthMultiply = createNode('multiply', 650, 870);
        graph.nodes.push(rimColor, normal, view, fresnel, rimStrength, rimMultiply, strengthMultiply);
        connect(graph, normal, 'normal', fresnel, 'normal');
        connect(graph, view, 'direction', fresnel, 'view');
        connect(graph, fresnel, 'out', rimMultiply, 'a');
        connect(graph, rimColor, 'value', rimMultiply, 'b');
        connect(graph, rimMultiply, 'out', strengthMultiply, 'a');
        connect(graph, rimStrength, 'value', strengthMultiply, 'b');
        connect(graph, strengthMultiply, 'out', output, 'emission');
        graph.viewport = { x: 70, y: 35, zoom: 0.62 };
        return graph;
    }

    function createHologramPreset() {
        const graph = createGraph('Hologram', { withOutput: false, alphaMode: 'blend' });
        graph.settings.alphaMode = 'blend';
        const color = createNode('color_parameter', 80, 100, { name: 'Hologram Color', value: [0.1, 0.8, 0.9], hex: '#1accE6' });
        const normal = createNode('world_normal', 80, 300);
        const view = createNode('view_direction', 80, 450);
        const fresnel = createNode('fresnel', 350, 340);
        fresnel.inputValues.power = 2.2;
        const emission = createNode('multiply', 610, 160);
        const alpha = createNode('multiply', 610, 390);
        const alphaStrength = createNode('float_parameter', 340, 570, { name: 'Opacity', value: 0.62, min: 0, max: 1, step: 0.01 });
        const output = createNode('surface_output', 900, 220, { lightingModel: 'unlit', depthWrite: false });
        graph.nodes.push(color, normal, view, fresnel, emission, alpha, alphaStrength, output);
        connect(graph, normal, 'normal', fresnel, 'normal');
        connect(graph, view, 'direction', fresnel, 'view');
        connect(graph, color, 'value', emission, 'a');
        connect(graph, fresnel, 'out', emission, 'b');
        connect(graph, fresnel, 'out', alpha, 'a');
        connect(graph, alphaStrength, 'value', alpha, 'b');
        connect(graph, color, 'value', output, 'baseColor');
        connect(graph, emission, 'out', output, 'emission');
        connect(graph, alpha, 'out', output, 'alpha');
        graph.viewport = { x: 90, y: 80, zoom: 0.76 };
        return graph;
    }

    function createVertexWavePreset() {
        const graph = createLitTexturePreset('lightflow', 'Vertex Wave');
        const output = graph.nodes.find(node => node.type === 'surface_output');
        const position = createNode('vertex_position', 60, 620);
        const split = createNode('split', 280, 620);
        const timeNode = createNode('time', 60, 820);
        const speed = createNode('float_parameter', 280, 840, { name: 'Wave Speed', value: 1.8, min: 0, max: 8, step: 0.05 });
        const positionScale = createNode('float_parameter', 280, 1010, { name: 'Wave Frequency', value: 0.3, min: 0.01, max: 4, step: 0.01 });
        const multiplyPosition = createNode('multiply', 520, 640);
        const multiplyTime = createNode('multiply', 520, 840);
        const add = createNode('add', 740, 710);
        const sine = createNode('sine', 950, 710);
        const amplitude = createNode('float_parameter', 720, 1010, { name: 'Amplitude', value: 0.35, min: 0, max: 4, step: 0.01 });
        const waveStrength = createNode('multiply', 1160, 760);
        const combineNode = createNode('combine', 1370, 720);
        graph.nodes.push(position, split, timeNode, speed, positionScale, multiplyPosition, multiplyTime, add, sine, amplitude, waveStrength, combineNode);
        connect(graph, position, 'position', split, 'value');
        connect(graph, split, 'x', multiplyPosition, 'a');
        connect(graph, positionScale, 'value', multiplyPosition, 'b');
        connect(graph, timeNode, 'time', multiplyTime, 'a');
        connect(graph, speed, 'value', multiplyTime, 'b');
        connect(graph, multiplyPosition, 'out', add, 'a');
        connect(graph, multiplyTime, 'out', add, 'b');
        connect(graph, add, 'out', sine, 'value');
        connect(graph, sine, 'out', waveStrength, 'a');
        connect(graph, amplitude, 'value', waveStrength, 'b');
        connect(graph, waveStrength, 'out', combineNode, 'y');
        connect(graph, combineNode, 'xyz', output, 'vertexOffset');
        graph.viewport = { x: 30, y: 30, zoom: 0.48 };
        return graph;
    }

    function createStageIODemoPreset() {
        const graph = createGraph('Stage I/O Demo');
        const vertexOutput = graph.nodes.find(node => node.type === 'vertex_output');
        const fragmentOutput = graph.nodes.find(node => node.type === 'surface_output');
        vertexOutput.data.positionMode = 'offset';
        fragmentOutput.data.lightingModel = 'unlit';

        const highlight = createNode('geometry_attribute', 60, 90, {
            attributeName: 'highlight',
            attributeType: 'float'
        });
        const bridge = createNode('varying', 330, 90, {
            name: 'Highlight',
            valueType: 'float'
        });
        const tint = createNode('color_parameter', 330, 280, {
            name: 'Tint',
            value: [0.2, 0.7, 1.0],
            hex: '#33b3ff'
        });
        const multiply = createNode('multiply', 590, 170);
        const liftUniform = createNode('uniform_reference', 60, 520, {
            name: 'uVertexLift',
            uniformType: 'float',
            value: 0.0,
            expose: true
        });
        const offset = createNode('combine', 330, 520);

        graph.nodes.push(highlight, bridge, tint, multiply, liftUniform, offset);
        connect(graph, highlight, 'value', bridge, 'in');
        connect(graph, bridge, 'out', multiply, 'a');
        connect(graph, tint, 'value', multiply, 'b');
        connect(graph, multiply, 'out', fragmentOutput, 'baseColor');
        connect(graph, liftUniform, 'value', offset, 'y');
        connect(graph, offset, 'xyz', vertexOutput, 'position');
        graph.viewport = { x: 70, y: 55, zoom: 0.72 };
        return graph;
    }

    const PRESET_DEFINITIONS = Object.freeze({
        exact_lightflow: {
            name: 'Lightflow', family: 'exact', icon: 'wb_sunny',
            create: () => createExactPresetGraph('Lightflow', 'lightflow', [
                { name: 'LIGHTCOLOR', label: 'Light Color', type: 'color', value: [1, 1, 1] },
                { name: 'uAmbient', label: 'Ambient', type: 'float', value: 0.3, min: 0, max: 1, step: 0.05 },
                { name: 'uLightWrap', label: 'Light Wrap', type: 'float', value: 0, min: 0, max: 1, step: 0.05 },
                { name: 'uExposure', label: 'Exposure', type: 'float', value: 1, min: 0, max: 5, step: 0.05 },
                { name: 'SHADOWS', label: 'Shadows', type: 'bool', value: true }
            ])
        },
        exact_rendercraft: {
            /*
                cinematic_craft is now Rendercraft v4: the legacy BRDF uniforms
                (uRoughness, uMetallic, uExposure, RENDERCRAFT_COLOR_SATURATION,
                RENDERCRAFT_FACE_GRADIENT_STRENGTH, uEmissiveStrength) no longer
                exist on it. Expose the live bevel, glow, outline and rim
                controls with the trailer_hero defaults the preset ships with.
            */
            name: 'Rendercraft', family: 'exact', icon: 'movie_filter',
            create: () => createExactPresetGraph('Rendercraft', 'cinematic_craft', [
                { name: 'EMISSIVE', label: 'Emissive', type: 'bool', value: false },
                { name: 'BEVEL_ENABLED', label: 'Bevel', type: 'bool', value: true },
                { name: 'BEVEL_WIDTH', label: 'Bevel Width', type: 'float', value: 0.024, min: 0, max: 1, step: 0.01 },
                { name: 'BEVEL_LIGHT_STRENGTH', label: 'Bevel Light', type: 'float', value: 3.0, min: 0, max: 3, step: 0.05 },
                { name: 'BEVEL_GLOW_ENABLED', label: 'Edge Glow', type: 'bool', value: true },
                { name: 'BEVEL_GLOW_INTENSITY', label: 'Glow Intensity', type: 'float', value: 0.46, min: 0, max: 2, step: 0.01 },
                { name: 'OUTLINE_ELEMENT_ENABLED', label: 'Outline', type: 'bool', value: false },
                { name: 'PROMO_RIM_ENABLED', label: 'Promo Rim', type: 'bool', value: true },
                { name: 'PROMO_RIM_INTENSITY', label: 'Rim Intensity', type: 'float', value: 0.25, min: 0, max: 1, step: 0.01 }
            ])
        },
        exact_pbr: {
            name: 'PBR Metallic/Roughness', family: 'exact', icon: 'hexagon',
            create: () => createExactPresetGraph('PBR Metallic Roughness', 'pbr_metallic_roughness', [
                { name: 'uBaseColor', label: 'Base Color', type: 'color', value: [1, 1, 1] },
                { name: 'uMetallic', label: 'Metallic', type: 'float', value: 0, min: 0, max: 1, step: 0.01 },
                { name: 'uRoughness', label: 'Roughness', type: 'float', value: 0.62, min: 0.04, max: 1, step: 0.01 },
                { name: 'uEmissiveColor', label: 'Emission Color', type: 'color', value: [0, 0, 0] },
                { name: 'uEmissiveStrength', label: 'Emission Strength', type: 'float', value: 1, min: 0, max: 16, step: 0.05 }
            ])
        },
        exact_classic: {
            name: 'Classic Shader', family: 'exact', icon: 'grid_view',
            create: () => createExactPresetGraph('Classic Shader', 'classic', [
                { name: 'LIGHTCOLOR', label: 'Light Color', type: 'color', value: [1, 1, 1] },
                { name: 'SHADE', label: 'Face Shading', type: 'bool', value: true },
                { name: 'EMISSIVE', label: 'Emissive', type: 'bool', value: false }
            ])
        },
        empty_surface: { name: 'Empty Surface', family: 'native', icon: 'lightflow:shader_graph', create: () => createGraph('Custom Surface') },
        unlit_texture: { name: 'Unlit Texture', family: 'native', icon: 'texture', create: createUnlitTexturePreset },
        lightflow_surface: { name: 'Lightflow Surface', family: 'native', icon: 'flare', create: () => createLitTexturePreset('lightflow', 'Lightflow Surface') },
        pbr_surface: { name: 'PBR Surface', family: 'native', icon: 'view_in_ar', create: () => createLitTexturePreset('pbr', 'PBR Surface') },
        toon_surface: { name: 'Toon Surface', family: 'native', icon: 'format_paint', create: createToonPreset },
        hologram: { name: 'Hologram', family: 'native', icon: 'blur_on', create: createHologramPreset },
        vertex_wave: { name: 'Vertex Wave', family: 'native', icon: 'waves', create: createVertexWavePreset },
        stage_io_demo: { name: 'Stage I/O Demo', family: 'native', icon: 'swap_vert', create: createStageIODemoPreset }
    });

    const Runtime = {
        graphs: [],
        activeGraphId: '',
        statusGraphId: '',
        selectedNodeIds: [],
        selectedEdgeId: '',
        clipboard: null,
        diagnostics: [],
        compileState: 'ready',
        compileMessage: '',
        lastCompileDuration: 0,
        lastCompiledAt: 0,
        lastRepairCount: 0,
        previewSize: 'medium',
        compiledByGraph: new Map(),
        views: new Set(),
        projectProperty: null,
        undoHooks: null,
        hydrationHandle: null,
        compileTimer: null,
        dependencyCompileTimer: null,
        pendingDependentGraphIds: new Set(),
        pendingFrameGraphId: '',
        warnedTemporary: false,
        activeProject: null,
        disposed: false,

        get activeGraph() {
            return this.graphs.find(graph => graph.id === this.activeGraphId) || null;
        },

        get selectedNodes() {
            const graph = this.activeGraph;
            if (!graph) return [];
            const selected = new Set(this.selectedNodeIds);
            return graph.nodes.filter(node => selected.has(node.id));
        },

        refresh() {
            this.views.forEach(view => {
                try {
                    view.$forceUpdate();
                } catch (error) {
                    this.views.delete(view);
                    console.warn('[Visual Shader Graph] A detached panel view could not be refreshed.', error);
                }
            });
        },

        registerView(view) {
            this.views.add(view);
            return view;
        },

        unregisterView(view) {
            this.views.delete(view);
        },

        focusNode(nodeId, options = {}) {
            const graph = this.activeGraph;
            if (!graph?.nodes.some(node => node.id === nodeId)) return false;
            this.selectedNodeIds = [nodeId];
            this.selectedEdgeId = '';
            this.refresh();
            this.views.forEach(view => {
                try {
                    view.centerNode?.(nodeId, options);
                } catch (error) {
                    console.warn('[Visual Shader Graph] A panel could not center the requested node.', error);
                }
            });
            return true;
        },

        focusEdge(edgeId, options = {}) {
            const edge = this.activeGraph?.edges.find(entry => entry.id === edgeId);
            if (!edge) return false;
            for (const view of this.views) view.centerNode?.(edge.to.node, { focus: false, preserveZoom: true });
            if (!options.preserveNodes) this.selectedNodeIds = [];
            this.selectedEdgeId = edge.id;
            this.refresh();
            return true;
        },

        releaseCompiledGraph(graphId) {
            // Preview lifetime is a project concern; a saved output is a
            // separate library asset. Graph edits, Undo and unload never remove it.
            this.compiledByGraph.delete(graphId);
        },

        registerProjectProperty() {
            if (this.projectProperty || typeof Property === 'undefined') return this.projectProperty;
            const projectClass = typeof ModelProject !== 'undefined'
                ? ModelProject
                : (window.Project?.constructor && window.Project.constructor !== Object ? window.Project.constructor : null);
            if (!projectClass) return null;
            this.projectProperty = new Property(projectClass, 'string', GRAPH_PROJECT_PROPERTY, { default: '', exposed: true });
            return this.projectProperty;
        },

        isBBModelProject(project = window.Project) {
            if (!project) return false;
            const path = String(project.save_path || project.path || '').toLowerCase();
            return path.endsWith('.bbmodel') || window.Format?.id === 'free' || project.format?.id === 'free';
        },

        serializeState() {
            return JSON.stringify({
                format: GRAPH_FORMAT,
                formatVersion: GRAPH_FORMAT_VERSION,
                activeGraphId: this.activeGraphId,
                graphs: this.graphs.map(sanitizeGraph)
            });
        },

        deserializeState(content, options = {}) {
            let parsed = content;
            if (typeof parsed === 'string') {
                if (parsed.length > MAX_PROJECT_GRAPH_BYTES) throw new Error(tr('graph_too_large'));
                parsed = parsed.trim() ? JSON.parse(parsed) : null;
            }
            if (parsed?.format && parsed.format !== GRAPH_FORMAT) throw new Error(tr('invalid_graph_format'));
            if (Number(parsed?.formatVersion || 0) > GRAPH_FORMAT_VERSION) throw new Error(tr('unsupported_graph_version'));
            const graphs = Array.isArray(parsed?.graphs) ? parsed.graphs.map(sanitizeGraph) : [];
            const repairedConnections = graphs.reduce((total, graph) => total + repairPresetParameterConnections(graph), 0);
            const nextGraphIds = new Set(graphs.map(graph => graph.id));
            Array.from(this.compiledByGraph.keys()).forEach(graphId => {
                if (!nextGraphIds.has(graphId)) this.releaseCompiledGraph(graphId);
            });
            const previousGraphId = this.activeGraphId;
            this.graphs.splice(0, this.graphs.length, ...graphs);
            graphs.filter(graph => graph.settings?.graphKind === 'subgraph').forEach(graph => this.synchronizeSubgraphInstances(graph.id));
            this.activeGraphId = graphs.some(graph => graph.id === parsed?.activeGraphId)
                ? parsed.activeGraphId
                : graphs[0]?.id || '';
            const sameGraph = options.preserveSelection && previousGraphId === this.activeGraphId && this.activeGraph;
            const selectedNodes = sameGraph ? new Set(this.activeGraph.nodes.map(node => node.id)) : null;
            if (!selectedNodes || this.selectedNodeIds.some(id => !selectedNodes.has(id))) {
                this.selectedNodeIds = selectedNodes ? this.selectedNodeIds.filter(id => selectedNodes.has(id)) : [];
            }
            if (!sameGraph || !this.activeGraph.edges.some(edge => edge.id === this.selectedEdgeId)) this.selectedEdgeId = '';
            this.diagnostics = this.activeGraph ? validateGraph(this.activeGraph, { materials: window.MaterialManager?.materials, graphs: this.graphs }) : [];
            this.compileState = 'ready';
            this.compileMessage = '';
            this.lastCompileDuration = 0;
            this.lastCompiledAt = 0;
            this.lastRepairCount = repairedConnections;
            this.showCompileStatus();
            if (options.refresh !== false) this.refresh();
            return graphs;
        },

        save(options = {}) {
            const project = options.project || window.Project;
            if (!project) return false;
            this.registerProjectProperty();
            const serialized = this.serializeState();
            if (serialized.length > MAX_PROJECT_GRAPH_BYTES) {
                Blockbench.showToastNotification({ text: tr('graph_too_large'), icon: 'error', expire: 6000 });
                return false;
            }
            project[GRAPH_PROJECT_PROPERTY] = serialized;
            if (options.markDirty !== false && project.saved !== undefined) project.saved = false;
            if (!this.isBBModelProject(project) && !this.warnedTemporary) {
                this.warnedTemporary = true;
                Blockbench.showToastNotification({ text: tr('non_persistent'), icon: 'info', expire: 6000 });
            }
            if(options.notify!==false)Blockbench.dispatchEvent('visual_shader_graph_changed', { cause: options.cause || 'save', graph: this.activeGraph });
            return this.isBBModelProject(project);
        },

        hydrate({ project, model, deferred } = {}) {
            if (this.activeProject && this.activeProject !== project) this.compiledByGraph.clear();
            this.activeProject = project || null;
            this.cancelCompile();
            this.cancelDependentCompiles();
            this.pendingFrameGraphId = '';
            if (deferred || !project) {
                this.graphs.splice(0);
                this.activeGraphId = '';
                this.selectedNodeIds = [];
                this.selectedEdgeId = '';
                this.diagnostics = [];
                this.showCompileStatus();
                this.refresh();
                return;
            }
            const source = project[GRAPH_PROJECT_PROPERTY] || model?.[GRAPH_PROJECT_PROPERTY] || '';
            try {
                this.deserializeState(source || '', { refresh: true });
                if (source && !project[GRAPH_PROJECT_PROPERTY]) project[GRAPH_PROJECT_PROPERTY] = source;
                this.rebindRegisteredGraphMaterials();
                this.showCompileStatus();
                if (project.mode === 'shader_graph' && !this.getCompiledMaterial()) this.scheduleCompile('project_restore');
                if (this.lastRepairCount > 0) {
                    this.save({ project, markDirty: true, cause: 'repair_preset_connections' });
                    Blockbench.showQuickMessage(`${this.lastRepairCount} ${tr('preset_connections_repaired')}`, 2600);
                }
            } catch (error) {
                console.warn('[Visual Shader Graph] Project graph data could not be loaded.', error);
                this.graphs.splice(0);
                this.activeGraphId = '';
                this.diagnostics = [{ severity: 'error', code: 'load_failed', message: error.message }];
                this.refresh();
            }
        },

        registerUndoHooks() {
            if (this.undoHooks) return this.undoHooks;
            const create = Blockbench.on('create_undo_save', event => {
                if (!event?.aspects?.[GRAPH_UNDO_ASPECT] || !event.save) return;
                event.save[GRAPH_PROJECT_PROPERTY] = this.serializeState();
            });
            const load = Blockbench.on('load_undo_save', event => {
                if (event?.save?.[GRAPH_PROJECT_PROPERTY] === undefined) return;
                for (const view of this.views) { view.finishNodeFoldMotion?.(); view.clearSpacingMotion?.(); }
                try {
                    this.cancelCompile();
                    this.cancelDependentCompiles();
                    const previousRevisions = new Map(this.graphs.map(graph => [graph.id, graph.revision]));
                    this.deserializeState(event.save[GRAPH_PROJECT_PROPERTY], { preserveSelection: true });
                    this.save({ markDirty: false, cause: 'undo' });
                    for (const graph of this.graphs) {
                        if (graph.revision === previousRevisions.get(graph.id)) continue;
                        if (graph.settings.graphKind === 'subgraph') this.scheduleDependentCompiles(graph.id, 'undo', 0);
                        else if (graph === this.activeGraph) this.scheduleCompile('undo', 0);
                    }
                } catch (error) {
                    console.warn('[Visual Shader Graph] Undo state could not be restored.', error);
                }
            });
            this.undoHooks = {
                delete: () => {
                    create?.delete?.();
                    load?.delete?.();
                    this.undoHooks = null;
                }
            };
            return this.undoHooks;
        },

        runUndo(label, callback, options = {}) {
            const aspects = { [GRAPH_UNDO_ASPECT]: true };
            Undo.initEdit(aspects);
            try {
                const result = callback();
                const graph = this.activeGraph;
                if (graph && options.touchActive !== false) {
                    graph.updatedAt = Date.now();
                    if (options.compile !== false) {
                        this.advanceGraphRevision(graph);
                        if (graph.settings.graphKind === 'subgraph') this.propagateSubgraphChange(graph.id);
                    }
                }
                this.save({ cause: options.cause || 'edit' });
                Undo.finishEdit(label, aspects);
                this.markDirty(options.cause || 'edit', { compile: options.compile !== false });
                return result;
            } catch (error) {
                Undo.cancelEdit(true);
                throw error;
            }
        },

        advanceGraphRevision(graph) {
            const cached = this.compiledByGraph.get(graph.id);
            const registered = window.MaterialManager?.materials?.[materialIdForGraph(graph)];
            const currentMaterialRevision = registered?.vsgGraphId === graph.id ? registered.vsgGraphRevision : 0;
            graph.revision = Math.max(graph.revision, cached?.revision || 0, currentMaterialRevision || 0) + 1;
        },

        markDirty(cause = 'edit', options = {}) {
            const graph = this.activeGraph;
            if (options.compile !== false) {
                this.cancelCompile();
                this.showCompileStatus('dirty');
                if (graph?.settings.graphKind === 'subgraph') this.scheduleDependentCompiles(graph.id, cause);
            } else if (this.statusGraphId !== this.activeGraphId) {
                this.showCompileStatus();
            }
            this.diagnostics = graph ? validateGraph(graph, { materials: window.MaterialManager?.materials, graphs: this.graphs }) : [];
            this.refresh();
            if (options.compile !== false && graph?.settings?.livePreview && graph.settings?.graphKind !== 'subgraph') this.scheduleCompile(cause);
        },

        showCompileStatus(fallback = 'ready') {
            const cached = this.compiledByGraph.get(this.activeGraphId);
            const material = this.getCompiledMaterial();
            this.statusGraphId = this.activeGraphId;
            this.compileState = material ? 'compiled' : this.activeGraph ? fallback : 'ready';
            this.compileMessage = '';
            this.lastCompileDuration = material && cached?.material === material ? cached.duration || 0 : 0;
            this.lastCompiledAt = material && cached?.material === material ? cached.timestamp || 0 : 0;
        },

        createFromPreset(presetId) {
            const preset = PRESET_DEFINITIONS[presetId] || PRESET_DEFINITIONS.lightflow_surface;
            return this.runUndo('Create visual shader graph', () => {
                const graph = preset.create();
                graph.name = this.uniqueGraphName(graph.name);
                this.graphs.push(graph);
                this.activeGraphId = graph.id;
                this.pendingFrameGraphId = graph.id;
                this.selectedNodeIds = [];
                this.selectedEdgeId = '';
                return graph;
            }, { cause: 'create_graph' });
        },

        uniqueGraphName(baseName) {
            const base = String(baseName || 'Shader Graph').slice(0, 90);
            if (!this.graphs.some(graph => graph.name === base)) return base;
            for (let index = 2; index < 10000; index++) {
                const candidate = `${base} ${index}`;
                if (!this.graphs.some(graph => graph.name === candidate)) return candidate;
            }
            return `${base} Copy`;
        },

        setActiveGraph(graphId) {
            if (!this.graphs.some(graph => graph.id === graphId)) return false;
            this.cancelCompile();
            this.activeGraphId = graphId;
            this.selectedNodeIds = [];
            this.selectedEdgeId = '';
            this.diagnostics = validateGraph(this.activeGraph, { materials: window.MaterialManager?.materials, graphs: this.graphs });
            this.showCompileStatus();
            this.save({ markDirty: false, cause: 'select_graph' });
            this.refresh();
            if (this.activeGraph.settings.livePreview && !this.getCompiledMaterial()) this.scheduleCompile('select_graph', 80);
            return true;
        },

        duplicateActiveGraph() { return this.duplicateGraph(this.activeGraph); },

        duplicateGraph(source, owner = window.Project) {
            if (!owner || window.Project !== owner || this.activeProject !== owner || !this.graphs.includes(source) ||
                this.graphs.filter(graph => graph.id === source.id).length !== 1) return null;
            return this.runUndo('Duplicate visual shader graph', () => {
                const graph = reidentifyGraph(source);
                graph.name = this.uniqueGraphName(`${source.name} Copy`);
                this.graphs.push(graph);
                this.activeGraphId = graph.id;
                this.selectedNodeIds = [];
                this.selectedEdgeId = '';
                return graph;
            }, { cause: 'duplicate_graph' });
        },

        updateGraphIdentity(graph, change, project = window.Project) {
            if (!project || window.Project !== project || this.activeProject !== project ||
                !this.graphs.includes(graph) || this.graphs.filter(item => item.id === graph.id).length !== 1) return false;
            const name = change.name === undefined ? graph.name : String(change.name).trim().slice(0, 96);
            const icon = change.icon;
            if (!name || (icon !== undefined && !isGraphIcon(icon))) return false;
            const rename = name !== graph.name, changeIcon = icon !== undefined && icon !== graphIcon(graph);
            if (!rename && !changeIcon) return false;
            return this.runUndo(rename ? 'Rename visual shader graph' : 'Change shader graph icon', () => {
                graph.name = name;
                graph.updatedAt = Date.now();
                if (changeIcon) this.graphs.splice(this.graphs.indexOf(graph), 1, { ...graph, icon });
                if (rename && graph.settings.graphKind === 'subgraph') this.synchronizeSubgraphInstances(graph.id);
                return true;
            }, { cause: rename ? 'rename_graph' : 'graph_icon', compile: false, touchActive: false });
        },

        deleteActiveGraph() { return this.deleteGraph(this.activeGraph); },

        deleteGraph(graph) {
            const blockers = graphRemovalBlockers(graph);
            if (blockers.length) {
                Blockbench.showToastNotification({ text: graphRemovalMessage(blockers[0]), icon: 'link', expire: 5000 });
                return false;
            }
            return this.runUndo('Delete visual shader graph', () => {
                const index = this.graphs.indexOf(graph);
                const active = this.activeGraph === graph;
                this.graphs.splice(index, 1);
                if (active) {
                    this.cancelCompile();
                    this.activeGraphId = this.graphs[Math.min(index, this.graphs.length - 1)]?.id || '';
                    this.selectedNodeIds = [];
                    this.selectedEdgeId = '';
                }
                this.releaseCompiledGraph(graph.id);
                return true;
            }, { cause: 'delete_graph', compile: false, touchActive: false });
        },

        addNode(type, x, y, data = {}, fromLibrary = false) {
            const graph = this.activeGraph;
            if (!graph || !getNodeDefinition(type)) return null;
            if (graph.settings?.graphKind === 'subgraph' && ['vertex_output', 'surface_output', 'preset_output'].includes(type)) return null;
            if (graph.settings?.graphKind !== 'subgraph' && ['subgraph_input', 'subgraph_output'].includes(type)) return null;
            if (graph.nodes.length >= MAX_GRAPH_NODES) {
                Blockbench.showToastNotification({ text: tr('graph_too_large'), icon: 'error', expire: 5000 });
                return null;
            }
            return this.runUndo('Add shader node', () => {
                const node = createNode(type, snapGraphValue(graph, x), snapGraphValue(graph, y), data);
                if (fromLibrary) placeLibraryNode(graph, node, window.MaterialManager?.materials);
                graph.nodes.push(node);
                this.selectedNodeIds = [node.id];
                this.selectedEdgeId = '';
                return node;
            }, { cause: 'add_node' });
        },

        removeSelection() {
            const graph = this.activeGraph;
            if (!graph) return false;
            const selected = new Set(this.selectedNodeIds);
            if (!selected.size && !this.selectedEdgeId) return false;
            return this.runUndo('Delete shader graph selection', () => {
                if (selected.size) {
                    for (let index = graph.nodes.length - 1; index >= 0; index--) {
                        if (selected.has(graph.nodes[index].id)) graph.nodes.splice(index, 1);
                    }
                    for (let index = graph.edges.length - 1; index >= 0; index--) {
                        if (selected.has(graph.edges[index].from.node) || selected.has(graph.edges[index].to.node)) graph.edges.splice(index, 1);
                    }
                    graph.groups = (graph.groups || []).map(group => ({ ...group, nodeIds: group.nodeIds.filter(nodeId => !selected.has(nodeId)) })).filter(group => group.nodeIds.length);
                }
                if (this.selectedEdgeId) {
                    const edgeIndex = graph.edges.findIndex(edge => edge.id === this.selectedEdgeId);
                    if (edgeIndex >= 0) graph.edges.splice(edgeIndex, 1);
                }
                this.selectedNodeIds = [];
                this.selectedEdgeId = '';
                return true;
            }, { cause: 'delete_selection' });
        },

        disconnectEdges(predicate, label = 'Disconnect shader nodes') {
            const graph = this.activeGraph;
            if (!graph) return 0;
            const matches = graph.edges.filter(predicate);
            if (!matches.length) return 0;
            const ids = new Set(matches.map(edge => edge.id));
            this.runUndo(label, () => {
                for (let index = graph.edges.length - 1; index >= 0; index--) {
                    if (ids.has(graph.edges[index].id)) graph.edges.splice(index, 1);
                }
                if (ids.has(this.selectedEdgeId)) this.selectedEdgeId = '';
            }, { cause: 'disconnect_nodes' });
            return matches.length;
        },

        disconnectPort(nodeId, portId, direction) {
            const kind = direction === 'input' ? 'input' : direction === 'output' ? 'output' : 'both';
            return this.disconnectEdges(edge => (
                (kind !== 'output' && edge.to.node === nodeId && edge.to.port === portId) ||
                (kind !== 'input' && edge.from.node === nodeId && edge.from.port === portId)
            ), 'Disconnect shader port');
        },

        disconnectNode(nodeId) {
            return this.disconnectEdges(edge => edge.from.node === nodeId || edge.to.node === nodeId, 'Disconnect shader node');
        },

        disconnectEdge(edgeId) {
            return this.disconnectEdges(edge => edge.id === edgeId, 'Disconnect shader connection');
        },

        canConnect(fromNode, fromPort, toNode, toPort) {
            const graph = this.activeGraph;
            if (!graph || fromNode === toNode) return false;
            const ports = nodePortMap(graph, window.MaterialManager?.materials);
            const sourceEntry = ports.get(fromNode);
            const targetEntry = ports.get(toNode);
            const source = sourceEntry?.outputs.get(fromPort);
            const target = targetEntry?.inputs.get(toPort);
            const resolvedSourceType = source?.type === 'any'
                ? createGraphTypeResolver(graph, window.MaterialManager?.materials)(fromNode, fromPort)
                : source?.type;
            return !!(source && target && canConnectResolvedTypes(resolvedSourceType, targetEntry.node, target));
        },

        wouldCreateCycle(fromNode, toNode) {
            const outgoing = new Map();
            for (const edge of this.activeGraph.edges) {
                if (!outgoing.has(edge.from.node)) outgoing.set(edge.from.node, []);
                outgoing.get(edge.from.node).push(edge.to.node);
            }
            const pending = [toNode];
            const seen = new Set();
            while (pending.length) {
                const nodeId = pending.pop();
                if (nodeId === fromNode) return true;
                if (seen.has(nodeId)) continue;
                seen.add(nodeId);
                pending.push(...(outgoing.get(nodeId) || []));
            }
            return false;
        },

        connect(fromNode, fromPort, toNode, toPort) {
            const graph = this.activeGraph;
            if (!graph || !this.canConnect(fromNode, fromPort, toNode, toPort)) return false;
            if (this.wouldCreateCycle(fromNode, toNode)) return false;
            if (graph.edges.some(edge => edge.to.node === toNode && edge.to.port === toPort && edge.from.node === fromNode && edge.from.port === fromPort)) return true;
            const replacesExistingInput = graph.edges.some(edge => edge.to.node === toNode && edge.to.port === toPort);
            if (graph.edges.length >= MAX_GRAPH_EDGES && !replacesExistingInput) {
                Blockbench.showToastNotification({ text: tr('graph_too_large'), icon: 'error', expire: 5000 });
                return false;
            }
            return this.runUndo('Connect shader nodes', () => {
                for (let index = graph.edges.length - 1; index >= 0; index--) {
                    const edge = graph.edges[index];
                    if (edge.to.node === toNode && edge.to.port === toPort) graph.edges.splice(index, 1);
                }
                graph.edges.push(createEdge(fromNode, fromPort, toNode, toPort));
                return true;
            }, { cause: 'connect_nodes' });
        },

        copySelection() {
            const graph = this.activeGraph;
            if (!graph || !this.selectedNodeIds.length) return false;
            const selected = new Set(this.selectedNodeIds);
            this.clipboard = {
                nodes: deepClone(graph.nodes.filter(node => selected.has(node.id))),
                edges: deepClone(graph.edges.filter(edge => selected.has(edge.from.node) && selected.has(edge.to.node))),
                groups: deepClone((graph.groups || []).filter(group => group.nodeIds.length && group.nodeIds.every(nodeId => selected.has(nodeId))))
            };
            return true;
        },

        pasteSelection(offset = 40) {
            const graph = this.activeGraph;
            if (!graph || !this.clipboard?.nodes?.length) return false;
            if (
                graph.nodes.length + this.clipboard.nodes.length > MAX_GRAPH_NODES ||
                graph.edges.length + (this.clipboard.edges?.length || 0) > MAX_GRAPH_EDGES
            ) {
                Blockbench.showToastNotification({ text: tr('graph_too_large'), icon: 'error', expire: 5000 });
                return false;
            }
            return this.runUndo('Paste shader nodes', () => {
                const nodeMap = new Map();
                const nodes = this.clipboard.nodes.map(source => {
                    const node = deepClone(source);
                    const oldId = node.id;
                    node.id = makeId('node');
                    node.x = snapGraphValue(graph, node.x + offset);
                    node.y = snapGraphValue(graph, node.y + offset);
                    nodeMap.set(oldId, node.id);
                    return node;
                });
                const edges = this.clipboard.edges.map(source => ({
                    id: makeId('edge'),
                    from: { node: nodeMap.get(source.from.node), port: source.from.port },
                    to: { node: nodeMap.get(source.to.node), port: source.to.port }
                })).filter(edge => edge.from.node && edge.to.node);
                const groups = (this.clipboard.groups || []).map(source => ({
                    id: makeId('group'),
                    title: source.title || 'Group',
                    nodeIds: (source.nodeIds || []).map(nodeId => nodeMap.get(nodeId)).filter(Boolean)
                })).filter(group => group.nodeIds.length);
                graph.nodes.push(...nodes);
                graph.edges.push(...edges);
                graph.groups.push(...groups);
                this.selectedNodeIds = nodes.map(node => node.id);
                return true;
            }, { cause: 'paste_nodes' });
        },

        duplicateSelection() {
            if (!this.copySelection()) return false;
            return this.pasteSelection(34);
        },

        getDependentGraphs(targetGraphId) {
            const result = [];
            const seen = new Set([targetGraphId]);
            const queue = [targetGraphId];
            while (queue.length) {
                const targetId = queue.shift();
                this.graphs.forEach(graph => {
                    if (seen.has(graph.id)) return;
                    if (!graph.nodes.some(node => node.type === 'subgraph_instance' && node.data?.targetGraphId === targetId)) return;
                    seen.add(graph.id);
                    result.push(graph);
                    queue.push(graph.id);
                });
            }
            return result;
        },

        getAvailableSubgraphs() {
            const excluded = new Set([this.activeGraphId, ...this.getDependentGraphs(this.activeGraphId).map(graph => graph.id)]);
            return this.graphs.filter(graph => graph.settings.graphKind === 'subgraph' && !excluded.has(graph.id));
        },

        synchronizeSubgraphInstances(targetGraphId) {
            const target = this.graphs.find(graph => graph.id === targetGraphId && graph.settings?.graphKind === 'subgraph');
            if (!target) return [];
            const iface = getSubgraphInterface(target);
            const touched = [];
            this.graphs.forEach(graph => {
                let changed = false;
                graph.nodes.forEach(node => {
                    if (node.type !== 'subgraph_instance' || node.data?.targetGraphId !== targetGraphId) return;
                    node.data.targetGraphName = target.name;
                    node.data.inputs = deepClone(iface.inputs.map(({ nodeId, ...entry }) => entry));
                    node.data.outputs = deepClone(iface.outputs.map(({ nodeId, ...entry }) => entry));
                    const allowedInputs = new Set(node.data.inputs.map(entry => `in:${entry.id}`));
                    const allowedOutputs = new Set(node.data.outputs.map(entry => `out:${entry.id}`));
                    for (let index = graph.edges.length - 1; index >= 0; index--) {
                        const edge = graph.edges[index];
                        if (edge.to.node === node.id && !allowedInputs.has(edge.to.port)) graph.edges.splice(index, 1);
                        else if (edge.from.node === node.id && !allowedOutputs.has(edge.from.port)) graph.edges.splice(index, 1);
                    }
                    changed = true;
                });
                if (changed) touched.push(graph);
            });
            return touched;
        },

        propagateSubgraphChange(targetGraphId) {
            this.synchronizeSubgraphInstances(targetGraphId);
            const dependents = this.getDependentGraphs(targetGraphId);
            dependents.forEach(graph => {
                this.advanceGraphRevision(graph);
                graph.updatedAt = Date.now();
            });
            return dependents;
        },

        createSubgraph(name = 'Sub Graph') {
            return this.runUndo('Create Sub Graph', () => {
                const graph = createGraph(this.uniqueGraphName(name), { withOutput: false, graphKind: 'subgraph', livePreview: false });
                graph.nodes.push(createNode('subgraph_input', 80, 160, { name: 'Input', valueType: 'float', portId: 'input' }));
                graph.nodes.push(createNode('subgraph_output', 520, 160, { name: 'Output', valueType: 'float', portId: 'output' }));
                this.graphs.push(graph);
                this.activeGraphId = graph.id;
                this.pendingFrameGraphId = graph.id;
                this.selectedNodeIds = [];
                this.selectedEdgeId = '';
                return graph;
            }, { cause: 'create_subgraph', compile: false });
        },

        createSubgraphInstance(targetGraphId, x, y, fromLibrary = false) {
            const graph = this.activeGraph;
            const target = this.getAvailableSubgraphs().find(entry => entry.id === targetGraphId);
            if (!graph || !target) return null;
            const iface = getSubgraphInterface(target);
            return this.addNode('subgraph_instance', x, y, {
                targetGraphId: target.id,
                targetGraphName: target.name,
                inputs: iface.inputs.map(({ nodeId, ...entry }) => entry),
                outputs: iface.outputs.map(({ nodeId, ...entry }) => entry)
            }, fromLibrary);
        },

        createSubgraphFromSelection() {
            const graph = this.activeGraph;
            if (!graph || graph.settings?.graphKind === 'subgraph' || !this.selectedNodeIds.length) return null;
            const selected = new Set(this.selectedNodeIds);
            const selectedNodes = graph.nodes.filter(node => selected.has(node.id) && !['vertex_output', 'surface_output', 'preset_output'].includes(node.type));
            if (!selectedNodes.length || selectedNodes.length !== selected.size) {
                Blockbench.showQuickMessage('Select only regular shader nodes to create a Sub Graph.', 2600);
                return null;
            }
            const materials = window.MaterialManager?.materials;
            const resolveType = createGraphTypeResolver(graph, materials);
            const nodeById = new Map(graph.nodes.map(node => [node.id, node]));
            const minX = Math.min(...selectedNodes.map(node => node.x));
            const minY = Math.min(...selectedNodes.map(node => node.y));
            const incoming = graph.edges.filter(edge => !selected.has(edge.from.node) && selected.has(edge.to.node));
            const outgoing = graph.edges.filter(edge => selected.has(edge.from.node) && !selected.has(edge.to.node));
            const internal = graph.edges.filter(edge => selected.has(edge.from.node) && selected.has(edge.to.node));
            return this.runUndo('Create Sub Graph from selection', () => {
                const subgraph = createGraph(this.uniqueGraphName('Sub Graph'), { withOutput: false, graphKind: 'subgraph', livePreview: false });
                const nodeMap = new Map();
                selectedNodes.forEach(source => {
                    const clone = deepClone(source);
                    clone.id = makeId('node');
                    clone.x = source.x - minX + 240;
                    clone.y = source.y - minY + 80;
                    nodeMap.set(source.id, clone.id);
                    subgraph.nodes.push(clone);
                });
                internal.forEach(edge => subgraph.edges.push({
                    id: makeId('edge'),
                    from: { node: nodeMap.get(edge.from.node), port: edge.from.port },
                    to: { node: nodeMap.get(edge.to.node), port: edge.to.port }
                }));

                const inputInterface = [];
                incoming.forEach((edge, index) => {
                    const targetNode = nodeById.get(edge.to.node);
                    const targetPort = getNodeInputPorts(targetNode, materials).find(port => port.id === edge.to.port);
                    const sourceNode = nodeById.get(edge.from.node);
                    const sourcePort = getNodeOutputPorts(sourceNode).find(port => port.id === edge.from.port);
                    const type = normalizeSubgraphPortType(targetPort?.type === 'any' ? resolveType(edge.from.node, edge.from.port) : (targetPort?.type || sourcePort?.type));
                    const portId = `input_${index + 1}`;
                    const name = String(targetPort?.name || sourcePort?.name || `Input ${index + 1}`).slice(0, 96);
                    const defaultValue = deepClone(targetNode?.inputValues?.[edge.to.port] ?? targetPort?.default ?? defaultSubgraphValue(type));
                    const ifaceNode = createNode('subgraph_input', 20, 80 + index * 110, { portId, name, valueType: type, defaultValue });
                    subgraph.nodes.push(ifaceNode);
                    subgraph.edges.push(createEdge(ifaceNode.id, 'out', nodeMap.get(edge.to.node), edge.to.port));
                    inputInterface.push({ edge, portId, name, type, defaultValue });
                });

                const outputKeys = new Map();
                outgoing.forEach(edge => {
                    const key = `${edge.from.node}:${edge.from.port}`;
                    if (!outputKeys.has(key)) outputKeys.set(key, []);
                    outputKeys.get(key).push(edge);
                });
                const outputInterface = [];
                Array.from(outputKeys.entries()).forEach(([key, edges], index) => {
                    const edge = edges[0];
                    const sourceNode = nodeById.get(edge.from.node);
                    const sourcePort = getNodeOutputPorts(sourceNode).find(port => port.id === edge.from.port);
                    const type = normalizeSubgraphPortType(sourcePort?.type === 'any' ? resolveType(edge.from.node, edge.from.port) : sourcePort?.type);
                    const portId = `output_${index + 1}`;
                    const name = String(sourcePort?.name || `Output ${index + 1}`).slice(0, 96);
                    const defaultValue = defaultSubgraphValue(type);
                    const ifaceNode = createNode('subgraph_output', 720, 80 + index * 110, { portId, name, valueType: type, defaultValue });
                    subgraph.nodes.push(ifaceNode);
                    subgraph.edges.push(createEdge(nodeMap.get(edge.from.node), edge.from.port, ifaceNode.id, 'in'));
                    outputInterface.push({ key, edges, portId, name, type, defaultValue });
                });
                this.graphs.push(subgraph);
                const iface = getSubgraphInterface(subgraph);
                const instance = createNode('subgraph_instance', snapGraphValue(graph, minX), snapGraphValue(graph, minY), {
                    targetGraphId: subgraph.id,
                    targetGraphName: subgraph.name,
                    inputs: iface.inputs.map(({ nodeId, ...entry }) => entry),
                    outputs: iface.outputs.map(({ nodeId, ...entry }) => entry)
                });
                graph.nodes = graph.nodes.filter(node => !selected.has(node.id));
                graph.edges = graph.edges.filter(edge => !selected.has(edge.from.node) && !selected.has(edge.to.node));
                graph.groups = (graph.groups || []).map(group => ({ ...group, nodeIds: group.nodeIds.filter(nodeId => !selected.has(nodeId)) })).filter(group => group.nodeIds.length);
                graph.nodes.push(instance);
                inputInterface.forEach(entry => graph.edges.push(createEdge(entry.edge.from.node, entry.edge.from.port, instance.id, `in:${entry.portId}`)));
                outputInterface.forEach(entry => entry.edges.forEach(edge => graph.edges.push(createEdge(instance.id, `out:${entry.portId}`, edge.to.node, edge.to.port))));
                this.selectedNodeIds = [instance.id];
                this.selectedEdgeId = '';
                return subgraph;
            }, { cause: 'create_subgraph_from_selection' });
        },

        groupSelection(title = 'Group') {
            const graph = this.activeGraph;
            if (!graph || !this.selectedNodeIds.length) return null;
            const selected = new Set(this.selectedNodeIds);
            return this.runUndo('Group shader nodes', () => {
                graph.groups = (graph.groups || []).map(group => ({ ...group, nodeIds: group.nodeIds.filter(nodeId => !selected.has(nodeId)) })).filter(group => group.nodeIds.length);
                const group = { id: makeId('group'), title: String(title || 'Group').slice(0, 96), nodeIds: [...selected] };
                graph.groups.push(group);
                return group;
            }, { cause: 'group_nodes', compile: false });
        },

        ungroupSelection() {
            const graph = this.activeGraph;
            if (!graph || !this.selectedNodeIds.length) return false;
            const selected = new Set(this.selectedNodeIds);
            return this.runUndo('Ungroup shader nodes', () => {
                graph.groups = (graph.groups || []).map(group => ({ ...group, nodeIds: group.nodeIds.filter(nodeId => !selected.has(nodeId)) })).filter(group => group.nodeIds.length);
                return true;
            }, { cause: 'ungroup_nodes', compile: false });
        },

        autoLayoutSelection() {
            const graph = this.activeGraph;
            if (!graph?.nodes?.length) return false;
            const selection = new Set(this.selectedNodeIds);
            const nodes = selection.size ? graph.nodes.filter(node => selection.has(node.id)) : graph.nodes.slice();
            const ids = new Set(nodes.map(node => node.id));
            const edges = graph.edges.filter(edge => ids.has(edge.from.node) && ids.has(edge.to.node));
            const incoming = new Map(nodes.map(node => [node.id, 0]));
            const outgoing = new Map(nodes.map(node => [node.id, []]));
            edges.forEach(edge => {
                incoming.set(edge.to.node, (incoming.get(edge.to.node) || 0) + 1);
                outgoing.get(edge.from.node)?.push(edge.to.node);
            });
            const ranks = new Map(nodes.map(node => [node.id, 0]));
            const queue = nodes.filter(node => (incoming.get(node.id) || 0) === 0).sort((a, b) => a.y - b.y);
            const processed = new Set();
            while (queue.length) {
                const node = queue.shift();
                processed.add(node.id);
                (outgoing.get(node.id) || []).forEach(targetId => {
                    ranks.set(targetId, Math.max(ranks.get(targetId) || 0, (ranks.get(node.id) || 0) + 1));
                    incoming.set(targetId, incoming.get(targetId) - 1);
                    if (incoming.get(targetId) === 0) queue.push(nodes.find(entry => entry.id === targetId));
                });
            }
            nodes.filter(node => !processed.has(node.id)).forEach((node, index) => ranks.set(node.id, Math.max(0, Math.round((node.x - Math.min(...nodes.map(n => n.x))) / 320)) + index % 2));
            const columns = new Map();
            nodes.forEach(node => {
                const rank = ranks.get(node.id) || 0;
                if (!columns.has(rank)) columns.set(rank, []);
                columns.get(rank).push(node);
            });
            const originX = Math.min(...nodes.map(node => node.x));
            const originY = Math.min(...nodes.map(node => node.y));
            return this.runUndo('Auto layout shader graph', () => {
                let x = originX;
                Array.from(columns.entries()).sort((a, b) => a[0] - b[0]).forEach(([rank, column]) => {
                    column.sort((a, b) => a.y - b.y);
                    let y = originY;
                    column.forEach(node => {
                        node.x = snapGraphValue(graph, x);
                        node.y = snapGraphValue(graph, y);
                        y += nodeVisualHeight(node, window.MaterialManager?.materials) + 54;
                    });
                    x += Math.max(...column.map(nodeVisualWidth)) + 80;
                });
            }, { cause: 'auto_layout', compile: false });
        },

        toggleSnapToGrid() {
            const graph = this.activeGraph;
            if (!graph) return false;
            return this.runUndo('Toggle shader graph grid snapping', () => {
                graph.settings.snapToGrid = !graph.settings.snapToGrid;
                if (graph.settings.snapToGrid) graph.nodes.forEach(node => snapNodePosition(graph, node));
                return graph.settings.snapToGrid;
            }, { cause: 'snap_grid', compile: false });
        },

        cancelCompile() {
            if (this.compileTimer) clearTimeout(this.compileTimer);
            this.compileTimer = null;
        },

        cancelDependentCompiles() {
            clearTimeout(this.dependencyCompileTimer);
            this.dependencyCompileTimer = null;
            this.pendingDependentGraphIds.clear();
        },

        scheduleDependentCompiles(targetGraphId, cause = 'subgraph_edit', delay = 240) {
            this.getDependentGraphs(targetGraphId).forEach(graph => {
                if (graph.settings.graphKind !== 'subgraph' && graph.settings.livePreview) this.pendingDependentGraphIds.add(graph.id);
            });
            clearTimeout(this.dependencyCompileTimer);
            if (!this.pendingDependentGraphIds.size) return;
            this.dependencyCompileTimer = setTimeout(() => {
                const ids = [...this.pendingDependentGraphIds];
                this.pendingDependentGraphIds.clear();
                this.dependencyCompileTimer = null;
                ids.forEach(id => {
                    const graph = this.graphs.find(entry => entry.id === id);
                    if (!graph?.settings.livePreview || this.getCompiledMaterial(graph)) return;
                    try {
                        if (graph === this.activeGraph) this.compileActive({ cause, silent: true });
                        else this.compileMaterialGraph(graph, cause);
                    } catch (error) {
                        console.warn(`[Visual Shader Graph] Dependent graph ${graph.name} could not be recompiled.`, error);
                    }
                });
            }, Math.max(0, delay));
        },

        compileMaterialGraph(graph, cause = 'compile') {
            if (!graph || graph.settings?.graphKind === 'subgraph') return null;
            const startedAt = performance.now();
            const compiled = compileGraph(graph, { materials: window.MaterialManager?.materials || {}, graphs: this.graphs });
            const material = createRuntimeMaterial(compiled);
            const previous = this.compiledByGraph.get(graph.id);
            const validatedRenderer = checkCustomShaderCode(graph, compiled, material, previous);
            const registered = window.MaterialManager.materials[material.id];
            // Preview and Export don't add a library entry. A live edit of an
            // already-applied material still updates the shared renderer entry.
            const saved = isGraphOutputOf(registered, graph);
            if (saved) window.MaterialManager.register(material);
            this.compiledByGraph.set(graph.id, {
                compiled, material, validatedRenderer, revision: graph.revision, duration: Math.round(performance.now() - startedAt), timestamp: Date.now()
            });
            const engine = window.ShaderEngine;
            if (saved && (!engine?.getActiveViewMode || engine.getActiveViewMode() === 'lightflow')) {
                if (engine?.globalRenderMode === material.id) {
                    engine.updateAllCubes?.(`visual_shader_graph_${cause}`);
                } else {
                    const users = this.getRenderableElements().filter(element => {
                        const resolved = window.MaterialManager.resolveCubeMaterial?.(element, engine?.globalRenderMode);
                        return resolved === material || resolved?.baseMaterialId === material.id;
                    });
                    if (users.length) engine?.updateCubes?.(users, `visual_shader_graph_${cause}`);
                }
            }
            return material;
        },

        scheduleCompile(cause = 'edit', delay = 220) {
            this.cancelCompile();
            if (!this.activeGraph?.settings.livePreview || this.activeGraph.settings.graphKind === 'subgraph') return;
            const graphId = this.activeGraphId;
            const revision = this.activeGraph?.revision;
            this.compileTimer = setTimeout(() => {
                this.compileTimer = null;
                if (this.disposed || graphId !== this.activeGraphId || revision !== this.activeGraph?.revision) return;
                this.compileActive({ cause, silent: true });
            }, Math.max(0, delay));
        },

        compileActive(options = {}) {
            const graph = this.activeGraph;
            if (!graph) return null;
            this.cancelCompile();
            this.statusGraphId = graph.id;
            const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
            this.compileState = 'compiling';
            this.compileMessage = '';
            this.refresh();
            try {
                if (graph.settings?.graphKind === 'subgraph') {
                    this.diagnostics = validateGraph(graph, { materials: window.MaterialManager?.materials || {}, graphs: this.graphs });
                    const errors = this.diagnostics.filter(message => message.severity === 'error');
                    if (errors.length) {
                        const failure = new Error(errors[0].message || 'Sub Graph validation failed.');
                        failure.messages = this.diagnostics;
                        throw failure;
                    }
                    this.compileState = 'compiled';
                    this.compileMessage = tr('subgraph_validated');
                    this.lastCompileDuration = Math.max(0, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt));
                    this.lastCompiledAt = Date.now();
                    this.refresh();
                    if (!options.silent) Blockbench.showQuickMessage(this.compileMessage, 1600);
                    return null;
                }
                const material = this.compileMaterialGraph(graph, options.cause);
                const compiled = this.compiledByGraph.get(graph.id)?.compiled;
                this.diagnostics = compiled?.messages || [];
                this.compileState = 'compiled';
                this.compileMessage = tr('compile_success');
                this.lastCompileDuration = Math.max(0, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt));
                this.lastCompiledAt = Date.now();
                if (options.apply === 'selection') this.applyMaterialToSelection(material, { silent: !!options.silent });
                else if (options.apply === 'global') this.applyMaterialGlobally(material, { silent: !!options.silent });
                this.refresh();
                if (!options.silent && options.cause !== 'manual_compile') Blockbench.showQuickMessage(tr('compile_success'), 1800);
                return material;
            } catch (error) {
                this.diagnostics = error.messages || [{ severity: 'error', code: 'compile_error', message: error.message || tr('compile_failed') }];
                this.compileState = 'error';
                this.compileMessage = error.message || tr('compile_failed');
                this.lastCompileDuration = Math.max(0, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt));
                this.refresh();
                if (!options.silent) Blockbench.showToastNotification({ text: this.compileMessage, icon: 'error', expire: 6000 });
                console.warn('[Visual Shader Graph] Compilation failed.', error);
                return null;
            }
        },

        getCompiledMaterial(graph = this.activeGraph) {
            if (!graph) return null;
            const cached = this.compiledByGraph.get(graph.id);
            const registered = window.MaterialManager?.materials?.[materialIdForGraph(graph)];
            if (cached?.revision === graph.revision) return cached.material;
            return isGraphOutputOf(registered, graph) && registered.vsgGraphRevision === graph.revision
                ? registered
                : null;
        },

        rebindRegisteredGraphMaterials() {
            /*
                Shader Architect persists custom materials through
                FancyShaderMaterial.toJSON(), which drops VSG's own fields.
                After a project reload, re-stamp ownership, the preset base
                identity and the render state so structural program compilers
                keep claiming preset clones and getCompiledMaterial() accepts
                the restored material without a forced recompile.
            */
            this.graphs.forEach(graph => {
                const material = window.MaterialManager?.materials?.[materialIdForGraph(graph)];
                if (!material || Number(material.uniforms?.uVSGGraphOwner?.value) !== graphOwnerToken(graph.id)) return;
                const presetOutput = graph.nodes.find(node => node.type === 'preset_output');
                const baseMaterialId = presetOutput?.data?.baseMaterialId;
                if (!material.baseMaterialId && baseMaterialId && window.MaterialManager?.materials?.[baseMaterialId]) material.baseMaterialId = baseMaterialId;
                material.vsgGraphId = graph.id;
                material.vsgGraphRevision = material.uniforms?.uVSGGraphRevision?.value;
                const settings = compileGraphRenderState(graph, presetOutput);
                if (settings) material.vsgRenderState = settings;
            });
        },

        saveGraphMaterial(material, options = {}) {
            const graph = this.activeGraph;
            const manager = window.MaterialManager;
            if (!graph || !manager || !isGraphOutputOf(material, graph)) return false;
            const registered = manager.materials[material.id];
            if (registered && !isGraphOutputOf(registered, graph)) {
                if (!options.silent) Blockbench.showToastNotification({ icon:'warning', expire:5000,
                    text:isSpanish() ? 'Ese ID de material ya pertenece a otra fuente. El material no se cambió.' :
                        'This material ID belongs to another source. The material was not changed.' });
                return false;
            }
            if (registered !== material) manager.register(material);
            return true;
        },

        applyMaterialGlobally(material = this.getCompiledMaterial(), options = {}) {
            if (!material || !window.ShaderEngine || !this.saveGraphMaterial(material, options)) return false;
            const engine = window.ShaderEngine;
            const alreadyActive = engine.globalRenderMode === material.id;
            if (alreadyActive) {
                if (!engine.activateLightflowViewMode?.('visual_shader_graph_global')) engine.updateAllCubes('visual_shader_graph_apply');
            } else {
                const queued = engine.requestGlobalRenderModeChange(material.id);
                if (!queued) {
                    engine.globalRenderMode = material.id;
                    if (!engine.activateLightflowViewMode?.('visual_shader_graph_global')) engine.updateAllCubes('visual_shader_graph_apply');
                }
            }
            if (!options.silent) Blockbench.showQuickMessage(tr('apply_success'), 1800);
            return true;
        },

        getRenderableElements(list = 'all') {
            const result = [];
            // window.BedrockBlockElement is published by Bedrock Structure
            // Studio; when absent the entry is simply skipped.
            [window.Cube, window.Mesh, window.TextureMesh, window.BedrockBlockElement].forEach(ElementType => {
                if (Array.isArray(ElementType?.[list])) result.push(...ElementType[list]);
            });
            return [...new Set(result)];
        },

        getSelectedRenderableElements() {
            return this.getRenderableElements('selected');
        },

        applyMaterialToSelection(material = this.getCompiledMaterial(), options = {}) {
            if (!material || !window.ShaderEngine) return false;
            const elements = this.getSelectedRenderableElements();
            if (!elements.length) {
                if (!options.silent) Blockbench.showQuickMessage(tr('select_elements'), 2400);
                return false;
            }
            if (!this.saveGraphMaterial(material, options)) return false;
            Undo.initEdit({ elements });
            elements.forEach(element => {
                element.sa_material_id = material.id;
                element.sa_material_instance_id = '';
            });
            Undo.finishEdit('Apply visual shader graph', { elements });
            const engine = window.ShaderEngine;
            if (!engine.activateLightflowViewMode?.('visual_shader_graph_selection')) engine.updateCubes(elements, 'visual_shader_graph_selection');
            if (!options.silent) Blockbench.showQuickMessage(tr('apply_success'), 1800);
            return true;
        },

        dispose() {
            this.disposed = true;
            this.cancelCompile();
            this.cancelDependentCompiles();
            this.pendingFrameGraphId = '';
            this.views.clear();
            try { this.undoHooks?.delete?.(); } catch (error) { console.warn('[Visual Shader Graph] Undo hooks could not be released.', error); }
            try { this.hydrationHandle?.delete?.(); } catch (error) { console.warn('[Visual Shader Graph] Hydration could not be released.', error); }
            this.undoHooks = null;
            this.hydrationHandle = null;
            Array.from(this.compiledByGraph.keys()).forEach(graphId => this.releaseCompiledGraph(graphId));
            this.compiledByGraph.clear();
            this.graphs.splice(0);
            this.activeGraphId = '';
            this.selectedNodeIds = [];
            this.selectedEdgeId = '';
            this.clipboard = null;
            this.diagnostics = [];
            this.compileState = 'ready';
            this.compileMessage = '';
            this.lastCompileDuration = 0;
            this.lastCompiledAt = 0;
            this.lastRepairCount = 0;
            this.projectProperty = null;
            this.activeProject = null;
            this.warnedTemporary = false;
        }
    };

    function materializeUniformValue(definition, value) {
        const type = definition?.type;
        if (value === null || value === undefined) return value;
        if (type === 'bool') return !!value;
        if (type === 'int') return Math.round(Number(value) || 0);
        if (type === 'float') return Number(value) || 0;
        if (type === 'vec2') return value instanceof THREE.Vector2 ? value.clone() : new THREE.Vector2(value[0] ?? value.x ?? 0, value[1] ?? value.y ?? 0);
        if (type === 'vec3' || type === 'color') return value instanceof THREE.Vector3 ? value.clone() : new THREE.Vector3(value[0] ?? value.x ?? value.r ?? 0, value[1] ?? value.y ?? value.g ?? 0, value[2] ?? value.z ?? value.b ?? 0);
        if (type === 'vec4') return value instanceof THREE.Vector4 ? value.clone() : new THREE.Vector4(value[0] ?? value.x ?? 0, value[1] ?? value.y ?? 0, value[2] ?? value.z ?? 0, value[3] ?? value.w ?? 1);
        if (type === 'mat3') return value instanceof THREE.Matrix3 ? value.clone() : new THREE.Matrix3();
        if (type === 'vec3v') return (value || []).map(entry => materializeUniformValue({ type: 'vec3' }, entry));
        if (type === 'floatv') return (value || []).map(entry => Number(entry) || 0);
        if (type === 'intv') return (value || []).map(entry => Math.round(Number(entry) || 0));
        if (Array.isArray(value)) return value.slice();
        return value;
    }

    function materializeUniformMap(source) {
        const uniforms = {};
        Object.entries(source || {}).forEach(([name, sourceDefinition]) => {
            const definition = window.MaterialManager?.cloneUniformDefinition
                ? window.MaterialManager.cloneUniformDefinition(sourceDefinition)
                : Object.assign({}, sourceDefinition);
            definition.value = materializeUniformValue(definition, sourceDefinition?.value);
            if (definition.is_color || definition.type === 'color') {
                definition.type = 'vec3';
                definition.is_color = true;
                definition.hexValue = definition.hexValue || colorArrayToHex(serializeUniformValue(definition.value));
            }
            uniforms[name] = definition;
        });
        return uniforms;
    }

    function applyPresetOverrides(uniforms, overrides) {
        Object.entries(overrides || {}).forEach(([name, value]) => {
            const definition = uniforms[name];
            if (!definition) return;
            definition.value = materializeUniformValue(definition, value);
            if (definition.is_color || definition.type === 'color') {
                const hex = colorArrayToHex(serializeUniformValue(definition.value));
                window.MaterialManager?.syncColorUniformValue?.(definition, hex);
            }
        });
        return uniforms;
    }

    function createRuntimeMaterial(compiled) {
        let uniforms = materializeUniformMap(compiled.uniforms);
        if (compiled.kind === 'preset') uniforms = applyPresetOverrides(uniforms, compiled.overrides);
        uniforms.uVSGGraphOwner = { type: 'float', value: graphOwnerToken(compiled.graphId), expose: false };
        uniforms.uVSGGraphRevision = { type: 'float', value: compiled.graphRevision, expose: false };
        const additive = compiled.alphaMode === 'additive';
        const transparent = additive || compiled.alphaMode === 'blend' || !!compiled.transparent;
        const flags = Number(!!compiled.doubleSided) + (compiled.depthWrite !== false && !additive ? 2 : 0) +
            (transparent ? 4 : 0) + (additive ? 8 : 0);
        uniforms.uVSGGraphRenderFlags = { type: 'float', value: flags, expose: false };
        const material = new window.FancyShaderMaterial({
            id: compiled.materialId,
            name: `[Graph] ${compiled.name}`,
            icon: compiled.kind === 'preset' ? 'account_tree' : 'lightflow:shader_graph',
            isCustom: true,
            vertex: compiled.vertex,
            fragment: compiled.fragment,
            uniforms,
            enableShadows: !!compiled.enableShadows,
            supportsScreenSpaceReflections: !!compiled.supportsScreenSpaceReflections
        });
        if (compiled.kind === 'preset' && compiled.baseMaterialId && window.MaterialManager?.materials?.[compiled.baseMaterialId]) {
            /*
                Shader Architect's structural program compilers (Rendercraft v4,
                PBR v3, Lightflow Surface v1) key off `shader.baseMaterialId ||
                shader.id`. Preset materials keep the base identity so the raw
                cloned sources — which store markers like
                SA_LIGHTFLOW_COLOR_OUTPUT instead of a resolved gl_FragColor
                write — get assembled by the same pipeline as the base preset.
            */
            material.baseMaterialId = compiled.baseMaterialId;
        }
        material.vsgGraphId = compiled.graphId;
        material.vsgGraphRevision = compiled.graphRevision;
        material.vsgRenderState = {
            doubleSided: !!compiled.doubleSided,
            depthWrite: compiled.depthWrite !== false,
            transparent: !!compiled.transparent
        };
        return material;
    }

    function checkCustomShaderCode(graph, compiled, material, previous) {
        const code = compiled.customCode;
        if (!code?.vertex.length && !code?.fragment.length) return null;
        const engine = window.ShaderEngine;
        const renderer = engine.getShaderWarmupPreview?.()?.renderer;
        if (!renderer || renderer.getContext().isContextLost()) throw new Error(tr('glsl_unavailable'));
        if (previous?.validatedRenderer === renderer && previous.compiled.vertex === compiled.vertex &&
            previous.compiled.fragment === compiled.fragment) return renderer;

        const problems = engine.inspectDraftMaterialProgram?.(material);
        if (!problems) throw new Error(tr('glsl_unavailable'));
        if (!problems.length) return renderer;
        const error = new Error(tr('glsl_failed'));
        error.messages = problems.map(problem => {
            const candidates = code[problem.type];
            const id = candidates?.length === 1 ? candidates[0] : '';
            const node = graph.nodes.find(node => node.id === id) ||
                graph.nodes.find(node => node.type === 'subgraph_instance' && id.startsWith(`${node.id}__`));
            return { severity: 'error', code: problem.type === 'linker' ? 'glsl_link' : 'glsl_compile', nodeId: node?.id, message: problem.message };
        });
        throw error;
    }

    function applyGraphRenderStateToMaterial(material) {
        if (!material) return;
        const flags = material.uniforms?.uVSGGraphRenderFlags?.value;
        if (Number.isInteger(flags) && flags >= 0 && flags <= 15) {
            setGraphMaterialState(material, {
                doubleSided: !!(flags & 1),
                depthWrite: !!(flags & 2),
                transparent: !!(flags & 4),
                additive: !!(flags & 8)
            });
            return;
        }
        const shaderId = material.sa_shader_id || material.name?.replace(/^SA_/, '').split('_')[0];
        let definition = window.MaterialManager?.materials?.[shaderId];
        let graphId = definition?.vsgGraphId;
        if (!graphId) {
            /*
                Preset clones carry the base material's id as sa_shader_id, so
                resolve ownership through the uVSGGraphOwner token the compiled
                material stamped into its uniforms instead.
            */
            const ownerToken = Number(material.uniforms?.uVSGGraphOwner?.value);
            if (Number.isFinite(ownerToken)) {
                const graph = Runtime.graphs.find(entry => graphOwnerToken(entry.id) === ownerToken);
                if (graph) {
                    graphId = graph.id;
                    definition = window.MaterialManager?.materials?.[materialIdForGraph(graph)];
                }
            }
        }
        const graph = graphId && Runtime.graphs.find(entry => entry.id === graphId);
        const state = definition?.vsgRenderState;
        if (!state || !graph) return;
        const additive = graph.settings.alphaMode === 'additive';
        setGraphMaterialState(material, {
            doubleSided: state.doubleSided,
            depthWrite: !additive && state.depthWrite,
            transparent: additive || graph.settings.alphaMode === 'blend' || state.transparent,
            additive
        });
    }

    function setGraphMaterialState(material, state) {
        const side = state.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
        const blending = state.additive ? THREE.AdditiveBlending : THREE.NormalBlending;
        if (material.side === side && material.blending === blending && material.depthWrite === state.depthWrite && material.transparent === state.transparent) return;
        Object.assign(material, { side, blending, depthWrite: state.depthWrite, transparent: state.transparent });
        material.needsUpdate = true;
    }

    function applyGraphRenderStateToScene(mesh) {
        const visitMaterial = material => {
            if (Array.isArray(material)) material.forEach(visitMaterial);
            else applyGraphRenderStateToMaterial(material);
        };
        if (mesh) visitMaterial(mesh.material);
        else window.Canvas?.scene?.traverse?.(object => visitMaterial(object.material));
    }

    function getPortTypeColor(type) {
        return TYPE_META[type]?.color || TYPE_META.any.color;
    }



    function graphNodeVector(port) {
        return !!port && /^vec[234]$/.test(port.type);
    }

    function graphIncomingPorts(graph) {
        const map = new Map();
        for (const edge of graph?.edges || []) {
            if (!map.has(edge.to.node)) map.set(edge.to.node,new Set());
            map.get(edge.to.node).add(edge.to.port);
        }
        return map;
    }

    function graphParameterControl(node) {
        if (node.type === 'color_parameter') return 'color';
        if (node.type === 'float_parameter') return 'float';
        if (node.type === 'bool_parameter') return 'bool';
        return '';
    }

    function graphNodeMetaLabel(node) {
        const label = getNodeTypeLabel(node);
        return label.trim().toLowerCase() === getNodeDisplayTitle(node).trim().toLowerCase() ? '' : label;
    }

    function graphNodeMetaSummary(node) {
        if (node.type.endsWith('_parameter')) {
            if (node.type === 'color_parameter') return node.data.hex || colorArrayToHex(node.data.value);
            return fieldValueAsText(node.data.value);
        }
        if (node.type === 'preset_output') {
            const name = globalThis.MaterialManager?.materials?.[node.data.baseMaterialId]?.name || node.data.baseMaterialId;
            return name && !getNodeDisplayTitle(node).endsWith(': '+name) ? name : '';
        }
        if (node.type === 'surface_output') return String(node.data.lightingModel || 'pbr').toUpperCase();
        if (node.type === 'custom_expression') return node.data.outputType || 'float';
        return '';
    }

    function graphNodeShowsMeta(node) {
        return !node.collapsed && !!(graphParameterControl(node) || graphNodeMetaLabel(node) || graphNodeMetaSummary(node));
    }

    function graphNodeLayout(node, materials, incoming) {
        const inputs=getNodeInputPorts(node,materials), outputs=getNodeOutputPorts(node);
        const metrics=GRAPH_NODE_METRICS, width=nodeVisualWidth(node,materials);
        const ports=new Map(), rows=[];
        const foldedHeight=metrics.header;
        const foldedCenter=foldedHeight/2;
        let top=metrics.border+metrics.header+(graphNodeShowsMeta(node)?metrics.meta:0)+metrics.body;
        for (let index=0;index<Math.max(1,inputs.length,outputs.length);index++) {
            const input=inputs[index]||null,output=outputs[index]||null;
            const vector=!node.collapsed && graphNodeVector(input) && !incoming?.has(input.id);
            const center=top+metrics.row/2;
            if(input)ports.set('input:'+input.id,node.collapsed?foldedCenter:center);
            if(output)ports.set('output:'+output.id,node.collapsed?foldedCenter:center);
            rows.push({ input,output,vector });
            top+=metrics.row+(vector?metrics.vector:0);
        }
        return node.collapsed ? {width,height:foldedHeight,inset:5,ports,rows,folded:true}
            : {width,height:top+metrics.body+metrics.border,ports,rows,folded:false};
    }

    function nodeVisualWidth(node, materials=globalThis.MaterialManager?.materials) {
        const inputs=getNodeInputPorts(node,materials);
        const titleWidth=getNodeDisplayTitle(node).length*6.4;
        if(node?.collapsed) return Math.ceil(clampNumber(titleWidth*1.15+66,118,264,150));
        const outputs=getNodeOutputPorts(node);
        const compact=!inputs.length&&outputs.length===1&&!graphParameterControl(node)&&!graphNodeMetaSummary(node);
        const stock=getNodeDefinition(node?.type)?.width||210;
        const maximum=Math.max(0,...inputs.filter(graphNodeVector).map(port=>Number(port.type[3])));
        const minimum=compact ? Math.ceil(clampNumber(Math.max(titleWidth+34,(outputs[0].name?.length||0)*6+36),100,210,140))
            : maximum===4?212:maximum===3?184:156;
        if(compact&&(!node.width||node.width===stock))return minimum;
        return clampNumber(node?.width, minimum, 520, Math.max(minimum,stock));
    }

    function nodeVisualHeight(node,materials,incoming) { return graphNodeLayout(node,materials,incoming).height; }


    // Only the library chooses a position for the artist. Leave pointer drops,
    // pasted coordinates and existing nodes untouched, including on Undo.
    function placeLibraryNode(graph, node, materials) {
        const gap = 24;
        const grid = graph.settings?.snapToGrid ? clampNumber(graph.settings.gridSize, 8, 64, 20) : 1;
        const cardClearance = card => {
            const layout=graphNodeLayout(card.collapsed ? {...card,collapsed:false} : card,materials);
            // A compact/folded card still reserves the old spacing; expanding
            // it should not cover the next card's header or connection points.
            return Math.max(layout.height,82+GRAPH_NODE_METRICS.row*layout.rows.length);
        };
        const width = nodeVisualWidth(node,materials);
        const height = cardClearance(node);
        const x = snapGraphValue(graph, node.x - width / 2);
        const y = snapGraphValue(graph, node.y - height / 2);
        const horizontal = [], vertical = [];
        for (const other of graph.nodes) {
            const left = other.x - width - gap, right = other.x + nodeVisualWidth(other,materials) + gap;
            const top = other.y - height - gap, bottom = other.y + cardClearance(other) + gap;
            if (top < y && y < bottom) horizontal.push([left, right]);
            if (left < x && x < right) vertical.push([top, bottom]);
        }
        // Find the nearest free point in the same row or column. Even a dense
        // graph only needs two ordered scans, never a pixel-by-pixel search.
        const free = (origin, ranges) => {
            let lo = origin, hi = origin;
            for (const [left, right] of ranges.sort((a, b) => a[0] - b[0])) {
                if (left < hi && hi < right) hi = Math.ceil(right / grid) * grid;
            }
            for (const [left, right] of ranges.sort((a, b) => b[1] - a[1])) {
                if (left < lo && lo < right) lo = Math.floor(left / grid) * grid;
            }
            return hi - origin <= origin - lo ? hi : lo;
        };
        const col = free(x, horizontal), row = free(y, vertical);
        const slideX = Math.abs(col - x) < Math.abs(row - y);
        node.x = slideX ? col : x;
        node.y = slideX ? y : row;
        return node;
    }

    const GRAPH_SPACING_GAP = 14;

    function boxesConflict(a,b,gap=GRAPH_SPACING_GAP) {
        return a.x < b.x+b.w+gap && a.x+a.w+gap > b.x &&
            a.y < b.y+b.h+gap && a.y+a.h+gap > b.y;
    }

    function nearestGraphSlot(box, obstacles, grid, view, previous=null) {
        if (!obstacles.some(other=>boxesConflict(box,other))) return box;
        const intervals=(key,size,cross,crossSize)=>{
            const result=[];
            for(const other of obstacles){
                if (other[cross]-box[crossSize]-GRAPH_SPACING_GAP<box[cross] &&
                    box[cross]<other[cross]+other[crossSize]+GRAPH_SPACING_GAP) {
                    result.push([other[key]-box[size]-GRAPH_SPACING_GAP,other[key]+other[size]+GRAPH_SPACING_GAP]);
                }
            }
            return result;
        };
        const limits=(origin,ranges)=>{
            let hi=origin,lo=origin;
            for(const [left,right] of ranges.sort((a,b)=>a[0]-b[0])) {
                if(left<hi&&hi<right)hi=Math.ceil(right/grid)*grid;
            }
            for(const [left,right] of ranges.sort((a,b)=>b[1]-a[1])) {
                if(left<lo&&lo<right)lo=Math.floor(left/grid)*grid;
            }
            return [hi,lo];
        };
        const ys=limits(box.y,intervals('y','h','x','w'));
        const xs=limits(box.x,intervals('x','w','y','h'));
        const spill=(x,y)=>view ? Math.max(0,view.left-x,x+box.w-view.right)+
            Math.max(0,view.top-y,y+box.h-view.bottom) : 0;
        const baseline=spill(box.x,box.y);
        let best=null, cost=Infinity;
        // Prefer staying in view, and preserve left-to-right flow on ties.
        for(const [x,y] of [...ys.map(y=>[box.x,y]),...xs.map(x=>[x,box.y])]){
            const newDirection=x!==box.x ? Math.sign(x-box.x) : 2*Math.sign(y-box.y);
            const lastDirection=previous ? (previous.x!==box.x ? Math.sign(previous.x-box.x) : 2*Math.sign(previous.y-box.y)) : 0;
            const score=Math.abs(x-box.x)+Math.abs(y-box.y)+2*Math.max(0,spill(x,y)-baseline)+
                (lastDirection&&newDirection!==lastDirection?18:0);
            if(score<cost){best={...box,x,y};cost=score;}
        }
        return best;
    }

    function graphSpacingBoxes(graph, layouts, materials=globalThis.MaterialManager?.materials) {
        const inputs=layouts ? null : graphIncomingPorts(graph);
        return graph.nodes.map(node=>{
            const bounds=layouts?.get(node.id) || graphNodeLayout(node,materials,inputs?.get(node.id));
            return {id:node.id,x:node.x,y:node.y,w:bounds.width,h:bounds.folded?bounds.height:Math.max(76,bounds.height)};
        });
    }

    function* graphSpacingMoves(boxes, anchors, grid, all, view, previous) {
        const active=new Set(anchors.map(box=>box.id));
        let rest=boxes.filter(box=>!active.has(box.id));
        const fixed=[...anchors];
        if (!all) {
            const hits=[], safe=[];
            for(const box of rest) (anchors.some(anchor=>boxesConflict(box,anchor))?hits:safe).push(box);
            fixed.push(...safe);
            rest=hits;
        } else {
            // First retain the authored columns and top-to-bottom reading order.
            rest.sort((a,b)=>a.x-b.x||a.y-b.y);
        }
        for(const box of rest){
            const actual=nearestGraphSlot(box,fixed,grid,view,previous?.get(box.id));
            fixed.push(actual);
            yield actual===box ? null : [box.id,{x:actual.x,y:actual.y}];
        }
    }

    function planGraphSpacing(boxes, anchors, grid=1, all=false, view=null, previous=null) {
        const result=new Map();
        for(const move of graphSpacingMoves(boxes,anchors,grid,all,view,previous))if(move)result.set(...move);
        return result;
    }

    function snapGraphValue(graph, value) {
        const number = Number(value) || 0;
        if (!graph?.settings?.snapToGrid) return Math.round(number);
        const grid = clampNumber(graph.settings.gridSize, 8, 64, 20);
        return Math.round(number / grid) * grid;
    }

    function snapNodePosition(graph, node) {
        if (!node) return node;
        node.x = snapGraphValue(graph, node.x);
        node.y = snapGraphValue(graph, node.y);
        return node;
    }

    function graphGroupBounds(graph, group, materials = window.MaterialManager?.materials, nodeIndex = null, layouts = null) {
        const ids = new Set(group?.nodeIds || []);
        const nodes = nodeIndex ? Array.from(ids, id => nodeIndex.get(id)).filter(Boolean) : (graph?.nodes || []).filter(node => ids.has(node.id));
        if (!nodes.length) return null;
        const left = Math.min(...nodes.map(node => node.x));
        const top = Math.min(...nodes.map(node => node.y));
        const right = Math.max(...nodes.map(node => node.x + nodeVisualWidth(node)));
        const incoming = layouts ? null : graphIncomingPorts(graph);
        const bottom = Math.max(...nodes.map(node => node.y + (layouts?.get(node.id)?.height || nodeVisualHeight(node,materials,incoming?.get(node.id)))));
        return { x: left - 28, y: top - 48, width: right - left + 56, height: bottom - top + 76 };
    }

    function nodePortX(node, kind, layout) {
        const inset=layout?.inset ?? (GRAPH_NODE_METRICS.border+GRAPH_NODE_METRICS.port/2);
        return node.x + (kind === 'output' ? (layout?.width||nodeVisualWidth(node))-inset : inset);
    }

    function nodePortY(node, portId, kind, materials, layout) {
        return node.y+((layout||graphNodeLayout(node,materials)).ports.get(kind+':'+portId) || 0);
    }

    function graphPointFromClient(graph, element, clientX, clientY) {
        const rect = element.getBoundingClientRect();
        return {
            x: (clientX - rect.left - graph.viewport.x) / graph.viewport.zoom,
            y: (clientY - rect.top - graph.viewport.y) / graph.viewport.zoom
        };
    }

    function graphBoundsFromPoints(a, b) {
        return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x),
            top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) };
    }

    function graphBoundsOverlap(a, b) {
        return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    }

    function graphViewportPoint(view, x, y) {
        return {x: (x - view.x) / view.zoom, y: (y - view.y) / view.zoom};
    }

    function fieldValueAsText(value) {
        if (Array.isArray(value)) return value.map(entry => Number(entry).toFixed(3).replace(/\.0+$/, '')).join(', ');
        if (typeof value === 'boolean') return value ? 'true' : 'false';
        if (value === null || value === undefined) return '';
        return String(value);
    }

    function parseFieldValue(text, type, fallback) {
        if (type === 'bool') return text === true || text === 'true' || text === '1';
        if (['vec2', 'vec3', 'vec4', 'color'].includes(type)) {
            const length = type === 'vec2' ? 2 : type === 'vec4' ? 4 : 3;
            const parts = String(text).split(/[\s,]+/).filter(Boolean).map(Number);
            if (!parts.length || parts.some(value => !Number.isFinite(value))) return deepClone(fallback);
            return Array.from({ length }, (_, index) => parts[index] ?? parts[0] ?? (index === 3 ? 1 : 0));
        }
        const number = Number(text);
        return Number.isFinite(number) ? number : fallback;
    }

    function createGraphMenu(id, items, options) {
        return window.LightManagerUI?.menus?.create(id, items, options) || new Menu(id, items, options);
    }

    function showGraphMessage(options, callback) {
        const dialog = Blockbench.showMessageBox(options, callback);
        dialog?.object?.classList.add('vsg-dialog');
    }

    const graphProjectIndexCache = new WeakMap();

    function readGraphProjectIndex(project) {
        if (!project) return { graphs: [], unavailable: false };
        const source = project[GRAPH_PROJECT_PROPERTY];
        if (!source) return { graphs: [], unavailable: false };
        const cached = graphProjectIndexCache.get(project);
        if (cached?.source === source) return cached.value;
        let value;
        try {
            if (typeof source !== 'string' || source.length > MAX_PROJECT_GRAPH_BYTES) throw Error('Invalid graph index');
            const raw = JSON.parse(source);
            if (!Array.isArray(raw?.graphs) || Number(raw.formatVersion || 0) > GRAPH_FORMAT_VERSION) throw Error('Unsupported graph index');
            value = { graphs: raw.graphs.filter(graph => graph && typeof graph.id === 'string'), unavailable: false, version: Number(raw.formatVersion || 1) };
        } catch {
            value = { graphs: [], unavailable: true };
        }
        graphProjectIndexCache.set(project, { source, value });
        return value;
    }

    function graphOpenProjects() {
        const open = typeof ModelProject !== 'undefined' && Array.isArray(ModelProject.all) ? ModelProject.all : [];
        return [...new Set([window.Project, ...open].filter(Boolean))];
    }

    function graphRemovalBlockers(graph, owner = window.Project) {
        if (!graph || owner !== window.Project || !Runtime.graphs.includes(graph)) return ['missing'];
        const result = [];
        const dependents = Runtime.graphs.filter(candidate => candidate !== graph && candidate.nodes.some(node =>
            node.type === 'subgraph_instance' && node.data?.targetGraphId === graph.id));
        if (dependents.length) result.push('subgraph');
        if (Runtime.graphs.some(candidate => candidate !== graph && candidate.id === graph.id)) result.push('duplicate');
        const materialId = materialIdForGraph(graph);
        const manager = window.MaterialManager;
        const registered = manager?.materials?.[materialId];
        const owned = registered && (registered.vsgGraphId === graph.id ||
            registered.isCustom && Number(registered.uniforms?.uVSGGraphOwner?.value) === graphOwnerToken(graph.id));
        if (registered && !owned) return result;
        if (window.ShaderEngine?.globalRenderMode === materialId) result.push('global');
        if (Runtime.graphs.some(candidate => candidate !== graph &&
            candidate.nodes.some(node => node.type === 'preset_output' && node.data?.baseMaterialId === materialId))) result.push('materialGraph');
        const all = graphOpenProjects();
        const assignment = all.some(project => {
            const entries = project === owner ? Runtime.getRenderableElements() : project.elements;
            return Array.isArray(entries) && entries.some(element => element.sa_material_id === materialId);
        });
        if (assignment) result.push('assignment');
        const hasInstance = all.some(project => {
            if (project === owner && Object.values(manager?.instances || {}).some(instance => instance?.baseMaterialId === materialId)) return true;
            // The normalized instance persistence format stores baseMaterialId
            // on the instance. Matching its quoted ID is conservative for old
            // schemas, and avoids deserializing a second project's overrides.
            const json = manager?.getProjectMaterialInstancesJSON?.(project);
            return typeof json === 'string' && json.includes(JSON.stringify(materialId));
        });
        if (hasInstance) result.push('override');
        const otherOwners = all.filter(project => project !== owner).map(readGraphProjectIndex);
        if (otherOwners.some(index => index.graphs.some(candidate => candidate.id === graph.id
            || candidate.nodes?.some?.(node => node.type === 'preset_output' && node.data?.baseMaterialId === materialId)))) result.push('otherProject');
        if (owned && otherOwners.some(index => index.unavailable)) result.push('unknownProject');
        return result;
    }

    function graphRemovalMessage(reason) {
        const pairs = {
            missing: ['This graph is no longer in the current project.', 'Este grafo ya no está en el proyecto actual.'],
            duplicate: ['Another graph has the same identifier. Export both before repairing the duplicate.', 'Otro grafo tiene el mismo identificador. Exporta ambos antes de reparar el duplicado.'],
            subgraph: ['A graph uses this subgraph. Remove those references first.', 'Otro grafo usa este subgrafo. Quita esas referencias primero.'],
            global: ['This is the active render material. Switch render mode first.', 'Este es el material de render activo. Cambia de modo primero.'],
            assignment: ['Objects still use its material. Remove those assignments first.', 'Aún hay objetos que usan su material. Quita esas asignaciones primero.'],
            override: ['A material override uses this graph. Change the override first.', 'Una variante de material usa este grafo. Cambia esa variante primero.'],
            materialGraph: ['A graph uses this as its base material.', 'Otro grafo usa este material como base.'],
            otherProject: ['Another open project uses this graph or its material.', 'Otro proyecto abierto usa este grafo o su material.'],
            unknownProject: ['An open project’s graph data could not be checked. Close that project before deleting.', 'No se pudo revisar un proyecto abierto. Ciérralo antes de eliminar.'],
        };
        const pair = pairs[reason] || pairs.missing;
        return isSpanish() ? pair[1] : pair[0];
    }

    function requestGraphRemoval(graph, onDone) {
        const owner = window.Project;
        const blocker = graphRemovalBlockers(graph, owner)[0];
        if (blocker) {
            Blockbench.showToastNotification({ text: graphRemovalMessage(blocker), icon: 'link', expire: 5000 });
            onDone?.(false);
            return false;
        }
        const name = String(graph.name || tr('untitled_graph')).replace(/[&<>"']/g, character =>
            ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[character]);
        showGraphMessage({ title: tr('delete_graph'),
            message: (isSpanish() ? '¿Eliminar «' + name + '» de este proyecto? Puedes deshacerlo.' :
                'Delete “' + name + '” from this project? You can undo this.'),
            buttons: [tr('delete_graph'), 'dialog.cancel'], confirm: 0, cancel: 1 }, result => {
            let deleted = false;
            if (window.Project === owner && (result === 0 || result === tr('delete_graph'))) deleted = Runtime.deleteGraph(graph);
            onDone?.(deleted);
        });
        return true;
    }

    function openStoredGraph(project, id) {
        if (!project || !graphOpenProjects().includes(project)) return;
        if (window.Project !== project) project.select?.();
        let tries = 0;
        const finish = () => {
            if (window.Project !== project || Runtime.disposed) return;
            if (Runtime.activeProject === project) {
                selectShaderGraphMode();
                Runtime.setActiveGraph(id);
            } else if (++tries < 120) requestAnimationFrame(finish);
        };
        requestAnimationFrame(finish);
    }

    function savedGraphMaterial(material) {
        if (!material?.id || !material.isCustom || material.overrideOnly) return false;
        const owner = material.uniforms?.uVSGGraphOwner;
        return !!(material.vsgGraphId || (owner?.type === 'float' &&
            Number.isInteger(owner.value) && owner.value >= 0 && owner.value <= 0xffffffff) ||
            (material.id.startsWith('vsg_material_') && /^\[Graph\]/i.test(material.name || '')));
    }

    function isGraphOutputOf(material, graph) {
        return savedGraphMaterial(material) && material.id === materialIdForGraph(graph) &&
            (material.vsgGraphId ? material.vsgGraphId === graph.id :
                material.uniforms?.uVSGGraphOwner?.value === graphOwnerToken(graph.id));
    }

    function savedGraphMaterialEntries() {
        const projects = graphOpenProjects();
        const sources = projects.flatMap(project => (project === window.Project ? Runtime.graphs :
            readGraphProjectIndex(project).graphs).filter(graph => graph.settings?.graphKind !== 'subgraph')
            .map(graph => ({ graph, project })));
        const map = new Map();
        for (const source of sources) {
            const id = materialIdForGraph(source.graph);
            if (!map.has(id)) map.set(id, []);
            map.get(id).push(source);
        }
        const entries=Object.values(window.MaterialManager?.materials || {}).filter(savedGraphMaterial).map(material => {
            const matching = (map.get(material.id) || []).filter(source => isGraphOutputOf(material, source.graph));
            return {
                id: material.id, material,
                name: String(material.name || material.id).replace(/^\[Graph\]\s*/i, '').trim() || material.id,
                source: matching.length === 1 ? matching[0] : null,
                ambiguous: matching.length > 1
            };
        });
        const names=new Map();
        for(const row of entries)names.set(row.name,(names.get(row.name)||0)+1);
        for(const row of entries)row.sameName=names.get(row.name)>1;
        return entries.sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
    }

    function graphMaterialRemovalBlocker(material) {
        if (!savedGraphMaterial(material) || window.MaterialManager?.materials?.[material.id] !== material) return 'missingMaterial';
        const id = material.id;
        const engine = window.ShaderEngine;
        if (engine?.globalRenderMode === id || engine?.pendingGlobalRenderMode === id) return 'global';
        const manager = window.MaterialManager;
        if (Object.values(manager.materials).some(candidate => candidate !== material &&
            (candidate.baseMaterialId === id || candidate.baseMaterial?.id === id))) return 'materialGraph';
        for (const project of graphOpenProjects()) {
            const current = project === window.Project;
            const index = current ? { graphs: Runtime.graphs } : readGraphProjectIndex(project);
            if (index.unavailable) return 'unknownProject';
            if (index.graphs.some(graph => graph.nodes?.some?.(node =>
                node.type === 'preset_output' && node.data?.baseMaterialId === id))) return 'materialGraph';
            const elements = current ? Runtime.getRenderableElements() : project.elements;
            if (Array.isArray(elements) && elements.some(element => element.sa_material_id === id)) return 'assignment';
            const instances = manager.getProjectMaterialInstancesJSON?.(project);
            if ((current && Object.values(manager.instances || {}).some(instance => instance?.baseMaterialId === id)) ||
                (typeof instances === 'string' && instances.includes(JSON.stringify(id)))) return 'override';
        }
        return '';
    }

    function graphMaterialRemovalMessage(reason) {
        if (reason !== 'missingMaterial') return graphRemovalMessage(reason);
        return isSpanish() ? 'Este material guardado ya no está en la biblioteca.' : 'This saved material is no longer in the library.';
    }

    function requestSavedGraphMaterialRemoval(material, onDone) {
        const blocker = graphMaterialRemovalBlocker(material);
        if (blocker) {
            Blockbench.showToastNotification({ text: graphMaterialRemovalMessage(blocker), icon:'link', expire:5000 });
            onDone?.(false);
            return false;
        }
        const manager = window.MaterialManager, project = window.Project;
        const message = isSpanish()
            ? '¿Eliminar este material de la biblioteca local? Su grafo editable no se borrará. Exporta un .samat antes si quieres conservar esta salida. Comprueba si lo usan proyectos cerrados.'
            : 'Delete this material from the local library? Its editable graph will not be deleted. Export a .samat first to keep this output. Check whether any closed projects use it.';
        const remove = isSpanish() ? 'Eliminar material' : 'Delete material';
        showGraphMessage({ title: remove, message, buttons: [remove, 'dialog.cancel'], confirm: 0, cancel: 1 }, result => {
            let accepted = false;
            if ((result === 0 || result === remove) && manager === window.MaterialManager && project === window.Project) {
                const now = graphMaterialRemovalBlocker(material);
                if (now) Blockbench.showToastNotification({ text: graphMaterialRemovalMessage(now), icon:'link', expire:5000 });
                else {
                    manager.deleteMaterial(material.id);
                    accepted = !manager.materials[material.id];
                }
            }
            onDone?.(accepted);
        });
        return true;
    }



    function openSavedGraphMaterials(initialId = '') {
        const text = (en, es) => isSpanish() ? es : en;
        const project = window.Project;
        const dialog = new Dialog({
            id:'vsg_saved_graph_materials', title:text('Saved Graph Materials','Materiales de grafos guardados'), width:620,
            buttons:['dialog.close'], singleButton:true,
            component:{
                name:'visual-shader-graph-saved-materials',
                data:()=>({ query:'', selectedId:initialId, generation:0 }),
                computed:{
                    rows() {
                        this.generation;
                        const q=this.query.trim().toLowerCase();
                        return savedGraphMaterialEntries().filter(row=>!q || (row.name+' '+row.id).toLowerCase().includes(q));
                    },
                    selected(){return this.rows.find(row=>row.id===this.selectedId)||this.rows[0]||null;},
                    blocked(){return this.selected ? graphMaterialRemovalBlocker(this.selected.material) : '';},
                },
                mounted(){
                    this._materialUpdate=Blockbench.on('update_global_material_list',()=>{this.generation++;});
                    this.$nextTick(()=>this.$refs.search?.focus({preventScroll:true}));
                },
                beforeDestroy(){this._materialUpdate?.delete?.();},
                methods:{
                    text, blockerMessage:graphMaterialRemovalMessage,
                    location(row) {
                        if (row.ambiguous) return text('Multiple source graphs · ID conflict','Varias fuentes · ID duplicado');
                        if (row.source) return text('Graph in ','Grafo en ') + (row.source.project.name||text('Untitled project','Proyecto sin título'));
                        return text('Shader only · Editable graph not open','Solo shader · Sin grafo editable abierto');
                    },
                    openSource(){
                        if (!this.selected?.source || window.Project !== project) return;
                        const { graph, project:source } = this.selected.source;
                        dialog.hide();
                        openStoredGraph(source, graph.id);
                    },
                    exportSelected(){
                        const material=this.selected?.material;
                        if (!material || window.MaterialManager?.materials?.[material.id]!==material) return;
                        Blockbench.export({type:'Shader Architect Material',extensions:['samat'],
                            name:this.selected.name,content:JSON.stringify(material.toJSON(),null,4)});
                    },
                    removeSelected(){
                        if (!this.selected || this.blocked || window.Project !== project) return;
                        const {id,material}=this.selected;
                        dialog.hide();
                        requestSavedGraphMaterialRemoval(material, deleted => {
                            if (window.Project===project) requestAnimationFrame(()=>openSavedGraphMaterials(deleted?'':id));
                        });
                    }
                },
                template: `
                    <div class="vsg-graph-manager">
                        <label class="vsg-manager-search"><i class="material-icons" aria-hidden="true">search</i>
                            <input ref="search" v-model="query" type="search" :placeholder="text('Find saved materials','Buscar materiales guardados')" :aria-label="text('Find saved materials','Buscar materiales guardados')">
                        </label>
                        <p class="vsg-manager-scope">{{text('Local library · Compiled outputs, not project graphs.','Biblioteca local · Salidas compiladas, no grafos de proyecto.')}}</p>
                        <div v-if="rows.length" class="vsg-manager-results" role="group" :aria-label="text('Saved Graph Materials','Materiales de grafos guardados')">
                            <button v-for="row in rows" :key="row.id" type="button" :aria-pressed="String(selected===row)" @click="selectedId=row.id" :title="row.id">
                                <i class="material-icons" aria-hidden="true">deployed_code</i>
                                <span class="vsg-manager-name"><strong>{{row.name}}</strong><small>{{location(row)}}</small></span>
                                <small>{{text('Local','Local')}}<span v-if="row.sameName"> · {{row.id.slice(-8)}}</span></small>
                            </button>
                        </div>
                        <p v-else role="status" class="vsg-manager-empty">{{query?text('No matching materials.','No hay coincidencias.'):text('No saved outputs. Apply a graph to save its material here.','Aún no hay salidas guardadas. Aplica un grafo para guardar su material aquí.')}}</p>
                        <div v-if="selected" class="vsg-manager-actions">
                            <button v-if="selected.source" type="button" @click="openSource">{{text('View source','Ver fuente')}}</button>
                            <button type="button" @click="exportSelected"><i class="material-icons" aria-hidden="true">download</i>{{text('Export .samat','Exportar .samat')}}</button>
                            <button type="button" :disabled="!!blocked" @click="removeSelected"><i class="material-icons" aria-hidden="true">delete_outline</i>{{text('Delete material','Eliminar material')}}</button>
                        </div>
                        <p v-if="blocked" class="vsg-manager-hint" role="status">{{blockerMessage(blocked)}}</p>
                    </div>
                `
            }
        });
        dialog.show();
        dialog.object?.classList.add('vsg-dialog','vsg-manager-dialog');
        return dialog;
    }

    function graphPresetMenuItems() {
        const exact = Object.entries(PRESET_DEFINITIONS).filter(([, preset]) => preset.family === 'exact');
        const native = Object.entries(PRESET_DEFINITIONS).filter(([, preset]) => preset.family === 'native');
        const items = [
            { id:'vsg_start_surface', name:'Lightflow Surface', icon:'deployed_code', click:()=>Runtime.createFromPreset('lightflow_surface') },
            '_',
            { name: tr('exact_preset'), icon: 'architecture', children: exact.map(([id, preset]) => ({
                name: preset.name, icon: preset.icon, click: () => Runtime.createFromPreset(id)
            })) },
            { name: tr('graph_native'), icon: 'lightflow:shader_graph', children: native.map(([id, preset]) => ({
                name: preset.name, icon: preset.icon, click: () => Runtime.createFromPreset(id)
            })) }
        ];
        return items;
    }

    function showPresetMenu(target) {
        createGraphMenu('visual_shader_graph_presets', graphPresetMenuItems()).open(target);
    }

    function graphSelect(label, options, searchable = false) {
        return { type: 'compact_select', label, options, searchable, menu_class: window.LightManagerUI?.menus?.className,
            hide_label: true, hide_icon: true, show_value_text: true, expand: true };
    }

    function graphCheckbox(label, inline = false, descriptionId) {
        return { type: 'custom_checkbox', label: inline ? '' : label, accessible_label: label, descriptionId };
    }

    function graphNumber(label, min = 0, max = 1, step = 0.01, unbounded = false, inline = false) {
        return { type: 'combo_slider', accessible_label: label, min, max, step,
            allow_lower: unbounded, allow_higher: unbounded, full_track: !inline, density: 'compact' };
    }

    function graphTexture(label) {
        return { type: 'texture_source', label, project_reference: true,
            allow_import: false, search_menu: true, menu_class: window.LightManagerUI?.menus?.className };
    }

    function graphPortControl(port, value) {
        const type = port.type === 'any' ? literalValueType(value) : port.type;
        if (type === 'bool') return graphCheckbox(port.name, true);
        if (type === 'texture') return graphTexture(port.name);
        if (type === 'color') return { type: 'custom_vector', dimensions: 3, accessible_label: port.name, default: port.default };
        if (/^vec[234]$/.test(type)) return { type: 'custom_vector', dimensions: Number(type[3]), accessible_label: port.name, default: port.default };
        return graphNumber(port.name, 0, 1, 0.01, true);
    }

    function createGraphFieldComponent() {
        return {
            props: ['value', 'control'],
            computed: { signature() { return JSON.stringify(this.control); } },
            watch: {
                signature() { this.mountField(); },
                value(value) {
                    if (!this._editing && this._field && JSON.stringify(this._field.getValue()) !== JSON.stringify(value)) {
                        this._field.setValue(deepClone(value), false);
                    }
                }
            },
            methods: {
                mountField() {
                    this.disposeField();
                    const Field = FormElement.types[this.control.type];
                    if (!Field) return;
                    const id = makeId('vsg_field');
                    const host = document.createElement('div');
                    this.$el.append(host);
                    const form = {
                        form_data: {},
                        updateValues: () => {
                            if (!this._editing && this.control.type !== 'code_editor') this.commit();
                        }
                    };
                    const field = new Field(id, {
                        ...this.control,
                        value: deepClone(this.value),
                        onBefore: () => { this._editing = true; },
                        onAfter: () => { this._editing = false; this.commit(); }
                    }, form);
                    this._form = form;
                    form.form_data[id] = this._field = field;
                    field.build(host);
                    field.setup();
                    if (this.control.type==='combo_slider' && this.$el.closest('.vsg-node-meta')) {
                        for (const part of [host,...host.querySelectorAll('.lf-slider-compact, .slider_input_combo, .lf-slider-track, .numeric_input, .lf-number-input, .numeric_input_slider')]) {
                            part.style.setProperty('height','22px','important');
                            part.style.setProperty('min-height','0','important');
                        }
                    }
                    const label = this.control.accessible_label || this.control.label;
                    if (label) {
                        const primary = field.node?.matches('input,button,[tabindex]') ? field.node : field.node?.querySelector('input,button,[tabindex]');
                        if (primary && (this.control.accessible_label || !primary.hasAttribute('aria-label'))) primary.setAttribute('aria-label', label);
                        if (this.control.descriptionId) primary?.setAttribute('aria-describedby', this.control.descriptionId);
                    }
                },
                disposeField() {
                    const field = this._field;
                    if (this._form) {
                        this._form._lightflowDeletingControls = true;
                        this._form.form_data = {};
                        this._form = null;
                    }
                    this._field = null;
                    this._editing = false;
                    field?.delete?.();
                    this.$el.replaceChildren();
                },
                commit() {
                    if (!this._field) return;
                    const next = this._field.getValue();
                    if (JSON.stringify(next) !== JSON.stringify(this.value)) this.$emit('commit', deepClone(next));
                },
                onFocusOut(event) {
                    if (this.control.type === 'code_editor' && !this.$el.contains(event.relatedTarget)) this.commit();
                },
                focus() { this._field?.node?.focus(); }
            },
            mounted() { this.mountField(); },
            beforeDestroy() { this.disposeField(); },
            template: '<div class="vsg-shared-field" @focusout="onFocusOut"></div>'
        };
    }

    function createAdvancedColorControlComponent() {
        return {
            name: 'vsg-advanced-color',
            props: {
                value: { type: String, default: '#ffffff' },
                label: { type: String, default: 'Color' }
            },
            data() {
                return { formElement: null, currentHex: this.value || '#ffffff', editing: false, destroying: false };
            },
            watch: {
                value(nextValue) {
                    const hex = String(nextValue || '#ffffff');
                    this.currentHex = hex;
                    if (!this.editing) this.formElement?.setValue?.(hex);
                }
            },
            methods: {
                normalizeColor(value) {
                    if (value?.toHexString) return value.toHexString();
                    const text = String(value || '#ffffff');
                    return colorArrayToHex(colorHexToArray(text));
                },
                buildControl() {
                    const host = this.$refs.host;
                    const FormType = (typeof FormElement !== 'undefined' && FormElement.types?.advanced_color) || globalThis.FormElement?.types?.advanced_color;
                    if (!host || !FormType) return;
                    const formBridge = {
                        updateValues: () => {
                            if (this.destroying || !this.formElement) return;
                            this.currentHex = this.normalizeColor(this.formElement.getValue());
                            this.$emit('input', this.currentHex);
                        }
                    };
                    this.formElement = new FormType(`vsg_color_${makeId('control')}`, {
                        type: 'advanced_color',
                        label: '',
                        value: this.currentHex,
                        default: '#ffffff',
                        alpha: false,
                        palette: true,
                        expand_control: true,
                        onBefore: () => {
                            if (this.destroying) return;
                            this.editing = true;
                            this.$emit('begin', this.currentHex);
                        },
                        onAfter: () => {
                            if (this.destroying) return;
                            this.currentHex = this.normalizeColor(this.formElement?.getValue?.() || this.currentHex);
                            this.editing = false;
                            this.$emit('commit', this.currentHex);
                        }
                    }, formBridge);
                    this.formElement.build(host);
                    this.formElement.setup();
                    this.formElement.colorpicker?.jq?.spectrum('container')?.addClass('vsg-color-popup');
                    // The shared 28 px Spectrum trigger is taller than the
                    // node's fixed 26 px metadata row. Only shrink its inline variant.
                    const arrow=host.querySelector('.sp-dd');
                    const caret=window.LightManagerUI?.menus?.caret?.();
                    if(arrow&&caret){
                        arrow.replaceChildren(caret);
                        arrow.classList.add('vsg-color-caret');
                    }
                    if (host.closest('.vsg-node-meta')) {
                        const trigger=host.querySelector('.sp-replacer');
                        trigger?.style.setProperty('height','22px','important');
                        trigger?.style.setProperty('padding','2px 6px','important');
                        for (const part of host.querySelectorAll('.sp-preview, .sp-dd')) {
                            part.style.setProperty('height','16px','important');
                            if (part.classList.contains('sp-dd')) part.style.setProperty('line-height','16px','important');
                        }
                    }
                    host.setAttribute('aria-label', this.label);
                }
            },
            mounted() { this.buildControl(); },
            beforeDestroy() {
                this.destroying = true;
                try { this.formElement?.colorpicker?.delete?.(); } catch (error) { console.warn('[Visual Shader Graph] Color control cleanup failed.', error); }
                this.formElement = null;
            },
            template: '<div ref="host" class="vsg-advanced-color-control"></div>'
        };
    }

    function createGraphCompactTextComponent() {
        return {
            props: {
                value: { type: String, default: '' },
                label: { type: String, required: true },
                tooltip: { type: String, default: '' }
            },
            computed: { shared() { return !!FormElement.types.compact_text; } },
            mounted() {
                const CompactText = FormElement.types.compact_text;
                if (!CompactText) return;
                const field = new CompactText(makeId('vsg_text'), {
                    type: 'compact_text',
                    value: this.value,
                    height: 'var(--lf-input-h, 28px)'
                }, { updateValues: () => this.commit(field.getValue()) });
                field.build(this.$el);
                field.setup();
                this._field = field;
                this.syncMetadata();
            },
            watch: {
                value(value) { this._field?.setValue(value); },
                label() { this.syncMetadata(); },
                tooltip() { this.syncMetadata(); }
            },
            beforeDestroy() { this._field?.delete?.(); },
            methods: {
                syncMetadata() {
                    const input = this._field?.node;
                    if (!input) return;
                    input.setAttribute('aria-label', this.label);
                    input.title = this.tooltip || this.label;
                },
                commit(value) {
                    if (value !== this.value) this.$emit('commit', value);
                    this.$nextTick(() => {
                        this._field?.setValue(this.value);
                        if (this.$refs.fallback) this.$refs.fallback.value = this.value;
                    });
                }
            },
            template: `<div class="vsg-compact-text">
                <input v-if="!shared" ref="fallback" class="dark_bordered" :value="value" :aria-label="label" :title="tooltip || label" @change="commit($event.target.value)">
            </div>`
        };
    }

    const GRAPH_LIBRARY_DRAG = 'application/x-lightflow-graph-library';
    let graphLibraryDrag = null;

    function beginGraphLibraryDrag(event, entry) {
        const graph = Runtime.activeGraph;
        if (!graph || !event.dataTransfer || !entry) {
            event.preventDefault();
            return false;
        }
        graphLibraryDrag = { graph, project: window.Project, token: makeId('graph_drag'), entry };
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData(GRAPH_LIBRARY_DRAG, graphLibraryDrag.token);
        return true;
    }

    function clearGraphLibraryDrag() {
        graphLibraryDrag = null;
        for (const view of Runtime.views) { view.$refs?.viewport?.classList.remove('is-library-drop'); view.setInsertionPreview?.(); }
    }

    function readGraphLibraryDrag(event, commit = false) {
        const transfer = event.dataTransfer;
        const drag = graphLibraryDrag;
        if (!drag || !transfer || drag.project !== window.Project || drag.graph !== Runtime.activeGraph ||
            !Array.from(transfer.types || []).includes(GRAPH_LIBRARY_DRAG)) return null;
        if (commit && transfer.getData(GRAPH_LIBRARY_DRAG) !== drag.token) return null;
        return drag;
    }

    function assistedNodeSpec(entry) {
        if (entry.subgraphId) {
            const target = Runtime.getAvailableSubgraphs().find(item => item.id === entry.subgraphId);
            if (!target) return null;
            const iface = getSubgraphInterface(target);
            return { type: 'subgraph_instance', name: target.name, icon: 'account_tree',
                data: {targetGraphId: target.id, targetGraphName: target.name,
                    inputs: iface.inputs.map(({nodeId,...port})=>port), outputs: iface.outputs.map(({nodeId,...port})=>port)} };
        }
        const type = entry.type, definition = getNodeDefinition(type);
        const special = ['vertex_output','surface_output','preset_output','subgraph_input','subgraph_output','subgraph_instance'];
        if (!definition || special.includes(type)) return null;
        return { type, name: entry.name || definition.title, icon: definition.icon, data: entry.data || {} };
    }

    function assistedInputStages(graph,node,inputPort) {
        const direct=(target,port)=>target.type==='vertex_output'||target.type==='varying'?'vertex':
            target.type==='surface_output'?(port==='vertexOffset'?'vertex':'fragment'):'';
        const current=direct(node,inputPort);
        if(current)return [current];
        const targets=new Map(graph.nodes.map(entry=>[entry.id,entry])),outgoing=new Map();
        for(const edge of graph.edges){
            if(!outgoing.has(edge.from.node))outgoing.set(edge.from.node,[]);
            outgoing.get(edge.from.node).push(edge.to);
        }
        const stages=new Set(), seen=new Set(), work=[node.id];
        while(work.length){
            const id=work.pop();if(seen.has(id))continue;seen.add(id);
            for(const connection of outgoing.get(id)||[]){
                const next=targets.get(connection.node);if(!next)continue;
                const stage=direct(next,connection.port);
                if(stage)stages.add(stage);
                else if(next.type!=='preset_output')work.push(next.id);
            }
        }
        if(!stages.size)for(const stage of getNodeDefinition(node.type)?.stages||[])stages.add(stage);
        return [...stages];
    }

    function assistedWireEndpoint(graph, draft, materials) {
        const node = graph.nodes.find(item => item.id === draft.node);
        if (!node || (draft.rewire && !graph.edges.includes(draft.rewire.edge))) return null;
        if (draft.direction === 'input') {
            const input = getNodeInputPorts(node, materials).find(port => port.id === draft.port);
            if (!input) return null;
            const incoming = graph.edges.find(edge => edge.to.node === node.id && edge.to.port === input.id) || null;
            if (incoming !== (draft.expectedInputEdge || null)) return null;
            return { node, input, incoming, stages:assistedInputStages(graph,node,input.id) };
        }
        const port = getNodeOutputPorts(node).find(output => output.id === draft.port);
        if (!port) return null;
        const type = port.type === 'any' ? createGraphTypeResolver(graph,materials)(node.id, port.id) : port.type;
        return { node, port, type };
    }

    function assistedCompatiblePorts(spec, endpoint, materials) {
        if (!spec || !endpoint) return [];
        const candidate = createNode(spec.type,0,0,spec.data);
        if (!endpoint.input) return getNodeInputPorts(candidate,materials)
            .filter(port => canConnectResolvedTypes(endpoint.type,candidate,port));
        const candidateStages=getNodeDefinition(spec.type)?.stages;
        if(candidateStages?.length && endpoint.stages.some(stage=>!candidateStages.includes(stage)))return [];
        const trial={nodes:[candidate],edges:[]};
        const resolve = createGraphTypeResolver(trial,materials);
        return getNodeOutputPorts(candidate).filter(port =>
            canConnectResolvedTypes(port.type==='any'?resolve(candidate.id,port.id):port.type,endpoint.node,endpoint.input) &&
            (endpoint.node.type!=='preset_output' || evaluateConstantNode(trial,candidate.id,port.id,materials)!=null));
    }

    function commitAssistedGraphLink(graph, draft, entry, portId, point) {
        if (graph !== Runtime.activeGraph || graph.nodes.length >= MAX_GRAPH_NODES) return null;
        const materials = window.MaterialManager?.materials;
        const spec = assistedNodeSpec(entry);
        const endpoint = assistedWireEndpoint(graph,draft,materials);
        const compatible = assistedCompatiblePorts(spec,endpoint,materials);
        if (!compatible.some(port => port.id === portId)) return null;
        const replaced = draft.rewire?.edge || endpoint.incoming;
        if (graph.edges.length >= MAX_GRAPH_EDGES && !replaced) return null;
        const node = createNode(spec.type,snapGraphValue(graph,point.x),snapGraphValue(graph,point.y),spec.data);
        const edge = endpoint.input ? createEdge(node.id,portId,endpoint.node.id,endpoint.input.id)
            : createEdge(endpoint.node.id,endpoint.port.id,node.id,portId);
        // A new node with no existing edges cannot create a cycle. Validate the
        // fixed endpoint and old edge before opening the one Undo transaction.
        return Runtime.runUndo('Add and connect shader node',()=>{
            if (replaced) graph.edges.splice(graph.edges.indexOf(replaced),1);
            graph.nodes.push(node);
            graph.edges.push(edge);
            Runtime.selectedNodeIds = [node.id];
            Runtime.selectedEdgeId = '';
            return node;
        },{cause:'add_and_connect'});
    }

    // Resolve both links against the prospective graph: generic outputs can
    // change type after receiving the original signal.
    function planGraphEdgeInsertion(graph, edge, node, materials = window.MaterialManager?.materials) {
        if (!graph?.edges.includes(edge) || !node || graph.edges.length >= MAX_GRAPH_EDGES ||
            node.id === edge.from.node || node.id === edge.to.node) return null;
        const source = graph.nodes.find(n => n.id === edge.from.node);
        const target = graph.nodes.find(n => n.id === edge.to.node);
        const output = source && getNodeOutputPorts(source).find(p => p.id === edge.from.port);
        const input = target && getNodeInputPorts(target, materials).find(p => p.id === edge.to.port);
        const existing = graph.nodes.includes(node);
        if (!output || !input || (!existing && graph.nodes.length >= MAX_GRAPH_NODES)) return null;
        if (existing && (Runtime.wouldCreateCycle(source.id, node.id) || Runtime.wouldCreateCycle(node.id,target.id))) return null;
        const stages = getNodeDefinition(node.type)?.stages;
        if (stages?.length && assistedInputStages(graph,target,input.id).some(stage=>!stages.includes(stage))) return null;
        const sourceType = output.type === 'any' ? createGraphTypeResolver(graph,materials)(source.id,output.id) : output.type;
        const openInputs = getNodeInputPorts(node,materials).filter(p =>
            !graph.edges.some(e=>e.to.node===node.id && e.to.port===p.id) && canConnectResolvedTypes(sourceType,node,p));
        for (const port of openInputs) {
            const first = {from:edge.from,to:{node:node.id,port:port.id}};
            const trial = { ...graph, nodes:existing ? graph.nodes : [...graph.nodes,node],
                edges:[...graph.edges.filter(e=>e!==edge),first] };
            const resolve = createGraphTypeResolver(trial,materials);
            for (const out of getNodeOutputPorts(node)) {
                if (!canConnectResolvedTypes(out.type==='any'?resolve(node.id,out.id):out.type,target,input)) continue;
                if (target.type==='preset_output' && evaluateConstantNode(trial,node.id,out.id,materials)==null) continue;
                return { input:port.id, output:out.id };
            }
        }
        return null;
    }

    function applyGraphEdgeInsertion(graph, edge, node, plan) {
        if (!graph.nodes.includes(node)) graph.nodes.push(node);
        graph.edges.splice(graph.edges.indexOf(edge),1,
            createEdge(edge.from.node,edge.from.port,node.id,plan.input),
            createEdge(node.id,plan.output,edge.to.node,edge.to.port));
        Runtime.selectedEdgeId = '';
        Runtime.selectedNodeIds = [node.id];
    }

    const VsgGraphMark = {
        template: '<span class="vsg-graph-mark" aria-hidden="true"></span>',
        mounted() { this.$el.replaceChildren(Blockbench.getIconNode('lightflow:shader_graph')); }
    };

    const VsgGraphPickerIcon = {
        props: {icon: String},
        template: '<span class="vsg-graph-picker-icon" aria-hidden="true"></span>',
        mounted() { this.paint(); },
        watch: {icon() { this.paint(); }},
        methods: {
            paint() { this.$el.replaceChildren(Blockbench.getIconNode(this.icon)); }
        }
    };

    // Zoom/pan change only the viewport. The authored nodes and connection
    // paths are rendered by the parent and passed as stable slot content.
    // Keep camera dependencies in these small views, not the graph canvas.
    function graphGridStyle(viewport, gridSize) {
        const minor = clampNumber(gridSize, 8, 64, 20) * viewport.zoom;
        // The coarsest grid remains a true multiple of snapped cells.
        const major = minor * (minor < 4 ? 25 : 5);
        const wrap = value => ((value % major) + major) % major;
        return {
            '--vsg-grid-minor': minor + 'px',
            '--vsg-grid-major': major + 'px',
            '--vsg-grid-x': wrap(viewport.x) + 'px',
            '--vsg-grid-y': wrap(viewport.y) + 'px',
            '--vsg-grid-fine-opacity': minor < 8 ? '0%' : '28%'
        };
    }

    function paintGraphGrid(context, width, height, density, viewport, gridSize, color) {
        const grid=graphGridStyle(viewport,gridSize), minor=parseFloat(grid['--vsg-grid-minor']),
            major=parseFloat(grid['--vsg-grid-major']), x=parseFloat(grid['--vsg-grid-x']),y=parseFloat(grid['--vsg-grid-y']);
        context.setTransform(density,0,0,density,0,0);
        context.clearRect(0,0,width,height);
        context.lineWidth=1/density;
        context.strokeStyle=color;
        const crisp=n=>(Math.floor(n*density)+.5)/density;
        const lines=(step,alpha)=>{
            context.globalAlpha=alpha;
            context.beginPath();
            for(let left=x%step;left<=width;left+=step){context.moveTo(crisp(left),0);context.lineTo(crisp(left),height);}
            for(let top=y%step;top<=height;top+=step){context.moveTo(0,crisp(top));context.lineTo(width,crisp(top));}
            context.stroke();
        };
        if(minor>=8)lines(minor,.28);
        lines(major,.48);
        context.globalAlpha=1;
    }

    const VsgGraphGrid = {
        props:['viewport','gridSize'],
        computed:{
            cameraKey(){const {x,y,zoom}=this.viewport;return x+':'+y+':'+zoom+':'+this.gridSize;}
        },
        watch:{cameraKey(){this.drawGrid();}},
        render(h){return h('canvas',{class:'vsg-graph-grid',attrs:{'aria-hidden':'true'}});},
        mounted(){
            this.readGridTheme();
            this.drawGrid();
            this._gridResize=new ResizeObserver(()=>this.drawGrid());
            this._gridResize.observe(this.$el);
            this._gridThemeObserver=new MutationObserver(()=>{this.readGridTheme();this.drawGrid();});
            this._gridThemeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['class','style']});
            this._gridThemeObserver.observe(document.body,{attributes:true,attributeFilter:['class','style']});
            this._gridThemeObserver.observe(document.head,{subtree:true,characterData:true,childList:true});
        },
        beforeDestroy(){this._gridResize?.disconnect();this._gridThemeObserver?.disconnect();},
        methods:{
            readGridTheme(){this._gridColor=getComputedStyle(this.$el).getPropertyValue('--color-border').trim()||'#50545b';},
            drawGrid(){
                const canvas=this.$el, width=canvas?.clientWidth||0,height=canvas?.clientHeight||0;
                if(!width||!height)return;
                const density=Math.min(1.5,window.devicePixelRatio||1);
                const w=Math.ceil(width*density),h=Math.ceil(height*density);
                if(canvas.width!==w)canvas.width=w;
                if(canvas.height!==h)canvas.height=h;
                const context=this._gridContext||=canvas.getContext('2d');
                if(context)paintGraphGrid(context,width,height,density,this.viewport,this.gridSize,this._gridColor||'#50545b');
            }
        }
    };

    const VsgGraphWorld = {
        props: ['viewport'],
        render(h) {
            const {x, y, zoom} = this.viewport;
            return h('div', { class: 'vsg-graph-world',
                style: { transform: 'translate(' + x + 'px, ' + y + 'px) scale(' + zoom + ')' } },
                this.$slots.default);
        }
    };

    const VsgZoomReadout = {
        props: ['viewport'],
        render(h) {
            const zoom = Math.round((this.viewport?.zoom || 1) * 100) + '%';
            return h('button', {
                class: 'tool vsg-tool-button vsg-zoom-label',
                attrs: { 'aria-haspopup': 'menu', title: tr('graph_view'), 'aria-label': tr('zoom') + ' ' + zoom },
                on: { click: event => this.$emit('open', event) }
            }, zoom);
        }
    };

    function createGraphCanvasComponent() {
        return {
            name: 'visual-shader-graph-canvas',
            components: { VsgGraphMark, VsgGraphPickerIcon, VsgGraphWorld, VsgGraphGrid, VsgZoomReadout, VsgAdvancedColor: createAdvancedColorControlComponent(), VsgField: createGraphFieldComponent(), VsgCompactText: createGraphCompactTextComponent() },
            data() {
                return {
                    runtime: Runtime,
                    connectionDraft: null,
                    spacingBusy: false,
                    dragState: null,
                    panState: null,
                    spacePressed: false,
                    pointerGraphPosition: { x: 320, y: 220 },
                    colorEditState: null,
                    graphPickerOpen: false,
                    graphRename: null,
                    graphRenameText: '',
                    suppressContextMenuUntil: 0
                };
            },
            computed: {
                graph() { return this.runtime.activeGraph; },
                nodeById() { return new Map((this.graph?.nodes || []).map(node => [node.id, node])); },
                incomingPorts() { return graphIncomingPorts(this.graph); },
                nodeLayouts() {
                    const materials=window.MaterialManager?.materials;
                    return new Map((this.graph?.nodes || []).map(node=>[node.id,graphNodeLayout(node,materials,this.incomingPorts.get(node.id))]));
                },
                visibleEdges() {
                    const hiddenEdge = this.connectionDraft?.rewire?.edge.id;
                    const edges = this.graph?.edges || [];
                    return edges.filter(edge => edge.id!==hiddenEdge &&
                        this.nodeLayouts.get(edge.from.node)?.ports.has('output:'+edge.from.port) &&
                        this.nodeLayouts.get(edge.to.node)?.ports.has('input:'+edge.to.port));
                },
            },
            watch: {
                'runtime.activeGraphId'() {
                    this.graphRename = null;
                    this._graphPicker?.hide();
                    this.cancelGraphWheel();
                    this.finishNodeFoldMotion();
                    this.clearSpacingMotion();
                    this.cancelPointerGesture();
                    this.connectionDraft = null;
                    this.spacePressed = false;
                    this.$nextTick(() => this.frameNewGraph());
                }
            },
            methods: {
                tr,
                nodeDefinition(node) { return getNodeDefinition(node.type); },
                nodeWidth(node) { return this.nodeLayouts?.get(node.id)?.width || nodeVisualWidth(node); },
                groupEntries() {
                    const materials = window.MaterialManager?.materials;
                    return (this.graph?.groups || []).map(group => ({group, bounds: graphGroupBounds(this.graph, group, materials, this.nodeById, this.nodeLayouts)})).filter(entry => entry.bounds);
                },
                inputPorts(node) { return getNodeInputPorts(node, window.MaterialManager?.materials); },
                outputPorts(node) { return getNodeOutputPorts(node); },
                nodeRows(node) { return this.nodeLayouts?.get(node.id)?.rows || []; },
                showInlineScalar(node,port) {
                    return !node.collapsed && this.supportsInlineInput(port) && !graphNodeVector(port) && !this.isInputConnected(node.id,port.id);
                },
                vectorValue(node,port) {
                    const value=node.inputValues?.[port.id];
                    return Array.isArray(value)?value:port.default;
                },
                vectorControl(node,port) {
                    return {...graphPortControl(port,this.vectorValue(node,port)),axis_labels:true};
                },
                commitInputVector(node,port,value) {
                    if (!Array.isArray(value) || value.length!==Number(port.type[3]) || !value.every(Number.isFinite) ||
                        JSON.stringify(value)===JSON.stringify(this.vectorValue(node,port))) return;
                    Runtime.runUndo('Edit shader node input',()=>{
                        if(!node.inputValues)this.$set(node,'inputValues',{});
                        this.$set(node.inputValues,port.id,[...value]);
                    },{cause:'edit_input'});
                },
                canFoldNode(node) {
                    const rows=this.nodeRows(node);
                    return !!(node.collapsed || this.parameterControlKind(node) || this.nodeSummary(node) ||
                        rows.length>1 || rows.some(row=>row.input));
                },
                toggleNodeFold(node) {
                    if (!this.canFoldNode(node)) return;
                    const before=this._foldLayouts?.get(node.id)||this.nodeLayouts.get(node.id);
                    this.finishNodeFoldMotion();
                    const toggle=()=>{
                        if(node.collapsed)this.$delete(node,'collapsed');
                        else this.$set(node,'collapsed',true);
                    };
                    if(node.collapsed && this.graph.settings.spaceNodes) {
                        Runtime.runUndo(tr('expand_node'),()=>{
                            toggle();
                            this.settleSpacing([node.id]);
                        },{cause:'node_fold',compile:false});
                    } else {
                        toggle();
                        Runtime.save({cause:'node_fold',markDirty:false});
                    }
                    const after=this.nodeLayouts.get(node.id);
                    if(before&&after)this.animateNodeFold(node,before,after);
                },
                foldPinStyle(node,port,direction) {
                    if(!node.collapsed)return {};
                    const layout=this.nodeLayouts.get(node.id);
                    return {'--vsg-pin-x':(direction==='input'?layout.inset:layout.width-layout.inset)+'px',
                        '--vsg-pin-y':layout.ports.get(direction+':'+port.id)+'px'};
                },
                finishNodeFoldMotion() {
                    if(this._foldFrame)cancelAnimationFrame(this._foldFrame);
                    this._foldFrame=0;
                    const motion=this._foldMotion;
                    this._foldMotion=null;
                    this._foldLayouts=null;
                    if(!motion)return;
                    motion.card.classList.remove('vsg-fold-motion');
                    for(const property of ['--vsg-motion-w','--vsg-motion-h','--vsg-motion-header','--vsg-motion-radius'])motion.card.style.removeProperty(property);
                    for(const pin of motion.pins){
                        pin.style.removeProperty('--vsg-frame-x');
                        pin.style.removeProperty('--vsg-frame-y');
                    }
                    this.paintGraphMotion();
                },
                animateNodeFold(node,before,after) {
                    if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
                    const owner=this.graph;
                    this.$nextTick(()=>{
                        if(this.graph!==owner||this.nodeLayouts.get(node.id)!==after)return;
                        const card=this.$refs.viewport?.querySelector('.vsg-node[data-node-id="'+CSS.escape(node.id)+'"]');
                        if(!card)return;
                        const pins=[...card.querySelectorAll('.vsg-port')];
                        const motion=this._foldMotion={card,pins};
                        card.classList.add('vsg-fold-motion');
                        const started=performance.now(), mix=(a,b,t)=>a+(b-a)*t;
                        const paint=now=>{
                            if(this._foldMotion!==motion||this.graph!==owner)return;
                            const u=Math.min(1,Math.max(0,(now-started)/175));
                            if(u>=1)return this.finishNodeFoldMotion();
                            const t=1-(1-u)**3;
                            const w=mix(before.width,after.width,t);
                            const h=mix(before.height,after.height,t);
                            const inset=mix(before.inset??13,after.inset??13,t);
                            const ports=new Map();
                            card.style.setProperty('--vsg-motion-w',w+'px');
                            card.style.setProperty('--vsg-motion-h',h+'px');
                            card.style.setProperty('--vsg-motion-header',mix(before.folded?before.height:36,after.folded?after.height:36,t)+'px');
                            card.style.setProperty('--vsg-motion-radius',mix(before.folded?Math.min(18,before.height/2):12,after.folded?Math.min(18,after.height/2):12,t)+'px');
                            for(const pin of pins){
                                const input=pin.classList.contains('vsg-port-input');
                                const key=(input?'input:':'output:')+pin.dataset.portId;
                                const y=mix(before.ports.get(key),after.ports.get(key),t);
                                ports.set(key,y);
                                pin.style.setProperty('--vsg-frame-x',(input?inset:w-inset)+'px');
                                pin.style.setProperty('--vsg-frame-y',y+'px');
                            }
                            this._foldLayouts=new Map([[node.id,{width:w,height:h,inset,ports}]]);
                            this.paintGraphMotion();
                            this._foldFrame=requestAnimationFrame(paint);
                        };
                        paint(started);
                    });
                },
                nodeTitle(node) { return getNodeDisplayTitle(node); },
                nodeTypeLabel(node) { return getNodeTypeLabel(node); },
                nodeMetaLabel(node) { return graphNodeMetaLabel(node); },
                nodeShowsMeta(node) { return graphNodeShowsMeta(node); },
                nodeSummary(node) { return graphNodeMetaSummary(node); },
                parameterControlKind(node) { return graphParameterControl(node); },
                parameterRange(node, key, fallback) {
                    const value = Number(node?.data?.[key]);
                    return Number.isFinite(value) ? value : fallback;
                },
                parameterSlider(node) {
                    const min = this.parameterRange(node, 'min', 0);
                    const max = this.parameterRange(node, 'max', 1);
                    return graphNumber(this.nodeTitle(node), Math.min(min, max), Math.max(min, max),
                        Math.max(0.0001, this.parameterRange(node, 'step', 0.01)), false, true);
                },
                graphIcon(graph) { return graphIcon(graph); },
                graphLabel(en, es) { return isSpanish() ? es : en; },
                beginGraphRename(owner, graph) {
                    if (window.Project !== owner || !Runtime.graphs.includes(graph)) return;
                    this.graphRename = {owner, graph};
                    this.graphRenameText = graph.name;
                    this.$nextTick(() => this.$refs.graphRenameInput?.select());
                },
                endGraphRename(save, restoreFocus = true) {
                    const target = this.graphRename;
                    if (!target) return;
                    this.graphRename = null;
                    if (save && this.graphRenameText.trim()) Runtime.updateGraphIdentity(target.graph, {name: this.graphRenameText}, target.owner);
                    if (restoreFocus) this.$nextTick(() => this.$refs.graphPickerButton?.focus());
                },
                openGraphPicker(event) {
                    const anchor = event.currentTarget;
                    if (this._graphPicker && Menu.open === this._graphPicker) {
                        this._graphPicker.hide();
                        return;
                    }
                    const owner = window.Project;
                    if (!owner || Runtime.activeProject !== owner) return;
                    const used = new Map();
                    const sectioned = window.LightManagerUI?.SectionedMenu;
                    const grid = window.LightManagerUI?.GridMenu, iconEditors = new Map();
                    const label = this.graphLabel;
                    const records = Runtime.graphs.slice();
                    for (const graph of records) used.set(graph.id, (used.get(graph.id) || 0) + 1);
                    const rows = records.map((graph, index) => {
                        const id = 'vsg_graph_pick_' + index;
                        const usable = used.get(graph.id) === 1;
                        const live = () => window.Project === owner && Runtime.activeProject === owner && Runtime.graphs.includes(graph);
                        const safe = action => () => { if (live()) action(); };
                        const iconId = 'vsg_picker_icon_' + index;
                        const apply = icon => Runtime.updateGraphIdentity(graph, {icon}, owner);
                        const activeIcon = graphIcon(graph);
                        const iconChoices = graphIconChoices(activeIcon, label);
                        const iconItems = grid?.iconItems ? grid.iconItems(iconEditors, {
                            id:iconId, options:iconChoices, value:activeIcon, label:label('Custom icon','Icono personalizado'),
                            apply, validate:isGraphIcon
                        }) : iconChoices.map(item=>({name:item.label,icon:item.icon,marked:item.icon===activeIcon,click:()=>apply(item.icon)}));
                        const children = usable ? [
                            {id:id+'_rename', name:label('Rename','Renombrar'), icon:'drive_file_rename_outline', click:safe(()=>this.beginGraphRename(owner, graph))},
                            {id:id+'_icon', name:label('Change Icon','Cambiar icono'), icon:'interests', children:iconItems},
                            '_',
                            {id:id+'_duplicate', name:tr('duplicate_graph'), icon:'content_copy', click:safe(()=>Runtime.duplicateGraph(graph, owner))}
                        ] : [];
                        children.push({id:id+'_export', name:label('Export Graph (.lfsg)','Exportar grafo (.lfsg)'), icon:'file_save',
                            click:safe(()=>exportGraphRecord(graph, Runtime.graphs))});
                        if (usable && Runtime.activeGraph === graph && graph.settings?.graphKind === 'material') {
                            children.push({id:id+'_export_material', name:tr('export_material'), icon:'deployed_code',
                                click:safe(()=>{ if (Runtime.activeGraph === graph) exportCompiledMaterial(); })});
                        }
                        if (usable) children.push({id:id+'_delete', name:tr('delete_graph'), icon:'delete', click:safe(()=>requestGraphRemoval(graph))});
                        return {id, name:graph.name || tr('untitled_graph'), icon:graphIcon(graph), marked:Runtime.activeGraph===graph,
                            click: safe(()=>{ if (usable) Runtime.setActiveGraph(graph.id); else Blockbench.showToastNotification({
                                text:graphRemovalMessage('duplicate'), icon:'warning', expire:5000
                            }); }), children};
                    });
                    const menu = createGraphMenu('vsg_graph_picker', [
                        ...rows, ...(rows.length ? ['_'] : []),
                        {id:'vsg_picker_new', name:tr('new_graph'), icon:'add', children:graphPresetMenuItems()},
                        {id:'vsg_picker_import', name:tr('import_graph'), icon:'file_open', click:()=>{if (window.Project===owner) importGraphFile();}}
                    ], {class:'shader_architect_material_overrides_menu', searchable:!sectioned&&rows.length>0,
                        onClose:()=>{if (this._graphPicker===menu) {this._graphPicker=null;this.graphPickerOpen=false;}}});
                    menu.node?.classList.add('vsg-graph-picker-menu');
                    this._graphPicker=menu;
                    menu.open(anchor);
                    this.graphPickerOpen=true;
                    grid?.decorate?.(menu,{itemSelector:'li[menu_item^="vsg_picker_icon_"]',columns:5,maxColumns:5,cellSize:32,padding:5,refined:true,iconEditors,anchor});
                    if (rows.length) sectioned?.decorate?.(menu,{scrollItems:rows.map(row=>row.id),height:300,search:true,anchor});
                    rows.forEach(({id,name}) => {
                        const row = menu.node?.querySelector('li[menu_item="' + id + '"]');
                        const button = row?.querySelector(':scope > .menu_more_button');
                        if (!button) return;
                        button.setAttribute('role','button');
                        button.setAttribute('tabindex','0');
                        button.setAttribute('aria-haspopup','menu');
                        button.setAttribute('aria-label',label('Actions for ','Acciones para ') + name);
                        const openActions = event => {
                            event.preventDefault();
                            event.stopPropagation();
                            if (Menu.open === menu) menu.hover(row, event, true);
                        };
                        button.addEventListener('click',openActions);
                        button.addEventListener('keydown',event=>{
                            if (event.key==='Enter' || event.key===' ' || event.key==='ArrowRight') openActions(event);
                        });
                    });
                },
                graphCheckbox,
                setParameterNumber(node, number) {
                    const min = this.parameterRange(node, 'min', -1000000);
                    const max = this.parameterRange(node, 'max', 1000000);
                    const value = clampNumber(number, Math.min(min, max), Math.max(min, max), node.data.value);
                    Runtime.runUndo('Edit shader parameter', () => {
                        this.$set(node.data, 'value', value);
                    }, { cause: 'parameter_value' });
                },
                setParameterBoolean(node, value) {
                    Runtime.runUndo('Edit shader parameter', () => {
                        this.$set(node.data, 'value', value);
                    }, { cause: 'parameter_value' });
                },
                beginParameterColorEdit(node) {
                    if (this.colorEditState?.node === node) return;
                    if (this.colorEditState) this.finishParameterColorEdit(this.colorEditState.node, this.colorEditState.node.data.hex);
                    const aspects = { [GRAPH_UNDO_ASPECT]: true };
                    Undo.initEdit(aspects);
                    this.colorEditState = { node, initial: node.data.hex || '#ffffff', changed: false, aspects };
                },
                previewParameterColor(node, value) {
                    if (!this.colorEditState || this.colorEditState.node !== node) this.beginParameterColorEdit(node);
                    const hex = colorArrayToHex(colorHexToArray(value));
                    if (node.data.hex === hex) return;
                    this.$set(node.data, 'hex', hex);
                    this.$set(node.data, 'value', colorHexToArray(hex));
                    this.colorEditState.changed = true;
                    Runtime.refresh();
                    if (this.graph?.settings?.livePreview) Runtime.scheduleCompile('parameter_color_preview', 80);
                },
                finishParameterColorEdit(node, value) {
                    const state = this.colorEditState;
                    if (!state || state.node !== node) return;
                    this.previewParameterColor(node, value);
                    this.colorEditState = null;
                    if (!state.changed || node.data.hex === state.initial) {
                        Undo.cancelEdit(false);
                        return;
                    }
                    const graph = this.graph;
                    Runtime.advanceGraphRevision(graph);
                    graph.updatedAt = Date.now();
                    if (graph.settings.graphKind === 'subgraph') Runtime.propagateSubgraphChange(graph.id);
                    Runtime.save({ cause: 'parameter_color' });
                    Undo.finishEdit('Edit shader parameter color', state.aspects);
                    Runtime.markDirty('parameter_color');
                },
                portColor(port) { return getPortTypeColor(port?.type); },
                portTypeLabel(port) { return TYPE_META[port?.type]?.label || TYPE_META.any.label; },
                nodeTabIndex(node) {
                    if (Runtime.selectedNodeIds.includes(node.id)) return 0;
                    return this.graph?.nodes?.[0] === node ? 0 : -1;
                },
                isInputConnected(nodeId, portId) {
                    return !!this.incomingPorts.get(nodeId)?.has(portId);
                },
                getInputText(node, port) {
                    const value = node.inputValues?.[port.id] !== undefined ? node.inputValues[port.id] : port.default;
                    return fieldValueAsText(value);
                },
                setInputText(node, port, text) {
                    const value = parseFieldValue(text, port.type, port.default);
                    Runtime.runUndo('Edit shader node input', () => {
                        if (!node.inputValues) this.$set(node, 'inputValues', {});
                        this.$set(node.inputValues, port.id, value);
                    }, { cause: 'edit_input' });
                },
                supportsInlineInput(port) {
                    return port && ['float', 'vec2', 'vec3', 'vec4', 'color', 'bool'].includes(port.type);
                },
                selectNode(node, event) {
                    if (event?.shiftKey || event?.ctrlOrCmd || event?.ctrlKey || event?.metaKey) {
                        const index = Runtime.selectedNodeIds.indexOf(node.id);
                        if (index >= 0) Runtime.selectedNodeIds.splice(index, 1);
                        else Runtime.selectedNodeIds.push(node.id);
                    } else if (!Runtime.selectedNodeIds.includes(node.id)) {
                        Runtime.selectedNodeIds = [node.id];
                    }
                    Runtime.selectedEdgeId = '';
                    Runtime.refresh();
                },
                focusNodeElement(nodeId) {
                    this.$nextTick(() => {
                        const element = this.$refs.viewport?.querySelector?.(`.vsg-node[data-node-id="${CSS.escape(nodeId)}"]`);
                        element?.focus?.({ preventScroll: true });
                    });
                },
                handleNodeKey(node, event) {
                    if (event.target !== event.currentTarget) return;
                    const directions = {
                        ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
                    };
                    const direction = directions[event.key];
                    if (!direction) return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (event.shiftKey) {
                        const distance = event.ctrlKey || event.metaKey ? 1 : (this.graph.settings?.snapToGrid ? clampNumber(this.graph.settings.gridSize, 8, 64, 20) : 12);
                        Runtime.runUndo('Move shader node', () => {
                            node.x += direction[0] * distance;
                            node.y += direction[1] * distance;
                        }, { cause: 'keyboard_move_node', compile: false });
                        this.focusNodeElement(node.id);
                        return;
                    }
                    const candidates = this.graph.nodes.filter(candidate => candidate !== node).map(candidate => {
                        const dx = candidate.x - node.x;
                        const dy = candidate.y - node.y;
                        const primary = dx * direction[0] + dy * direction[1];
                        const secondary = Math.abs(dx * direction[1] - dy * direction[0]);
                        return { candidate, primary, score: primary + secondary * 0.42 };
                    }).filter(entry => entry.primary > 0).sort((a, b) => a.score - b.score);
                    const next = candidates[0]?.candidate;
                    if (!next) return;
                    Runtime.focusNode(next.id, { preserveZoom: true });
                },
                cancelPointerGesture() {
                    this._pointerCleanup?.();
                    this._pointerCleanup = null;
                    const rollback = this._pointerRollback;
                    this._pointerRollback = null;
                    rollback?.();
                    if (this.dragState && !rollback) {
                        this.dragState.initial.forEach(({ node, x, y }) => { node.x = x; node.y = y; });
                        Undo.cancelEdit(false);
                    }
                    this.dragState = null;
                    this.panState = null;
                    if (!this.connectionDraft?.keyboard) this.connectionDraft = null;
                },
                beginNodeDrag(node, event) {
                    if (event.button !== 0 || event.target.closest('.vsg-port, .vsg-shared-field, .vsg-advanced-color-control, input, button, select, textarea')) return;
                    event.preventDefault();
                    this.cancelPointerGesture();
                    const deferredToggle = (event.ctrlKey || event.metaKey) && Runtime.selectedNodeIds.includes(node.id);
                    if (!deferredToggle) this.selectNode(node, event);
                    if (!Runtime.selectedNodeIds.includes(node.id)) return;
                    this.focusNodeElement(node.id);
                    const graph = this.graph;
                    const selected = new Set(Runtime.selectedNodeIds);
                    const initial = graph.nodes.filter(entry => selected.has(entry.id)).map(entry => {
                        const drawn=this.displayGraphNode(entry);
                        return {node:entry,x:entry.x,y:entry.y,grabX:drawn.x,grabY:drawn.y};
                    });
                    this.clearSpacingMotion();
                    const held=initial.filter(({x,y,grabX,grabY})=>x!==grabX||y!==grabY);
                    if(held.length){
                        this._dragDraw=Object.fromEntries(held.map(({node,grabX:x,grabY:y})=>[node.id,{x,y}]));
                        this.paintGraphMotion();
                    }
                    const boxes = graph.settings.spaceNodes ? graphSpacingBoxes(graph,this.nodeLayouts) : null;
                    const selectedBoxes = boxes?.filter(box=>selected.has(box.id));
                    const view = this.spacingViewport();
                    const anchors = positions => selectedBoxes.map(box=>({...box,...positions[box.id]}));
                    const start = { x: event.clientX, y: event.clientY };
                    const aspects = { [GRAPH_UNDO_ASPECT]: true };
                    Undo.initEdit(aspects);
                    this.dragState = { initial, start, moved: false, aspects };
                    const positionsAt = (pointer,snap) => {
                        const dx=(pointer.clientX-start.x)/graph.viewport.zoom;
                        const dy=(pointer.clientY-start.y)/graph.viewport.zoom;
                        return Object.fromEntries(initial.map(({node,grabX:x,grabY:y})=>[node.id,{
                            x:snap?snapGraphValue(graph,x+dx):x+dx, y:snap?snapGraphValue(graph,y+dy):y+dy
                        }]));
                    };
                    let pointer=null, lastPlan=new Map();
                    const move = event => {
                        pointer=event;
                        if(this._spacingSolve)return;
                        this._spacingSolve=requestAnimationFrame(()=>{
                            this._spacingSolve=0;
                            if(this.graph!==graph||!this.dragState)return;
                            if(Math.hypot(pointer.clientX-start.x,pointer.clientY-start.y)>2)this.dragState.moved=true;
                            if(!this.dragState.moved)return;
                            this._dragDraw=positionsAt(pointer,false);
                            if(boxes){
                                lastPlan=planGraphSpacing(boxes,anchors(this._dragDraw),this.spacingGrid(),false,view,lastPlan);
                                this.animateSpacing(lastPlan);
                            }
                            this.paintGraphMotion();
                            if(initial.length===1&&(pointer.ctrlKey||pointer.metaKey))this.previewInsertion(node,pointer,graph);
                            else this.setInsertionPreview();
                        });
                    };
                    const cleanup = () => {
                        document.removeEventListener('mousemove', move);
                        document.removeEventListener('mouseup', stop);
                        this.setInsertionPreview();
                    };
                    const stop = stopEvent => {
                        const insertEdge = stopEvent.ctrlKey || stopEvent.metaKey
                            ? this.edgeAtDrop(stopEvent,graph,node.id) : null;
                        cleanup();
                        if (this._pointerCleanup === cleanup) this._pointerCleanup = null;
                        this._pointerRollback = null;
                        const state = this.dragState;
                        this.dragState = null;
                        if(this._spacingSolve)cancelAnimationFrame(this._spacingSolve);
                        this._spacingSolve=0;
                        if (!state?.moved && Math.hypot(stopEvent.clientX-start.x,stopEvent.clientY-start.y)<=2) {
                            this.clearSpacingMotion();
                            Undo.cancelEdit(false);
                            if (deferredToggle) this.selectNode(node,event);
                            return;
                        }
                        const plan = graph === Runtime.activeGraph && initial.length === 1 && insertEdge
                            ? planGraphEdgeInsertion(graph,insertEdge,node) : null;
                        const drop=positionsAt(stopEvent,true);
                        const moves=boxes ? planGraphSpacing(boxes,anchors(drop),this.spacingGrid(),false,view,lastPlan) : new Map();
                        for(const [id,pos] of Object.entries(drop))moves.set(id,pos);
                        if(!boxes && plan){
                            const obstacles=graphSpacingBoxes(graph,this.nodeLayouts);
                            const card={...obstacles.find(box=>box.id===node.id),...drop[node.id]};
                            moves.set(node.id,nearestGraphSlot(card,obstacles.filter(box=>box.id!==node.id),this.spacingGrid(),view));
                        }
                        this.commitSpacing(moves,()=>{
                            this._dragDraw=null;
                            if(plan)this._motionDom=null;
                        });
                        if (plan) applyGraphEdgeInsertion(graph,insertEdge,node,plan);
                        const cause = plan ? 'insert_node_on_edge' : 'move_nodes';
                        graph.updatedAt = Date.now();
                        Runtime.save({ cause });
                        Undo.finishEdit(plan ? 'Insert shader node on connection' : 'Move shader nodes', aspects);
                        Runtime.markDirty(cause, { compile: !!plan });
                    };
                    this._pointerCleanup = cleanup;
                    this._pointerRollback = () => {
                        initial.forEach(({node,x,y})=>{node.x=x;node.y=y;});
                        this.clearSpacingMotion();
                        Undo.cancelEdit(false);
                        Runtime.refresh();
                    };
                    document.addEventListener('mousemove', move);
                    document.addEventListener('mouseup', stop);
                },
                beginNodeResize(node, event) {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    this.cancelPointerGesture();
                    const startX = event.clientX;
                    const startWidth = nodeVisualWidth(node), minimumWidth=nodeVisualWidth({...node,width:1});
                    const originalWidth = node.width;
                    const graph = this.graph;
                    const aspects = { [GRAPH_UNDO_ASPECT]: true };
                    Undo.initEdit(aspects);
                    let moved = false;
                    const move = moveEvent => {
                        const delta = (moveEvent.clientX - startX) / graph.viewport.zoom;
                        if (Math.abs(delta) > 1) moved = true;
                        node.width = clampNumber(startWidth + delta, minimumWidth, 520, startWidth);
                    };
                    const cleanup = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', stop); };
                    const stop = () => {
                        cleanup();
                        if (this._pointerCleanup === cleanup) this._pointerCleanup = null;
                        this._pointerRollback = null;
                        if (!moved) { node.width = originalWidth; return Undo.cancelEdit(false); }
                        node.width = Math.max(minimumWidth,Math.round(node.width / 4) * 4);
                        if (graph.settings?.spaceNodes) this.settleSpacing([node.id]);
                        graph.updatedAt = Date.now();
                        Runtime.save({ cause: 'resize_node' });
                        Undo.finishEdit('Resize shader node', aspects);
                        Runtime.markDirty('resize_node', { compile: false });
                    };
                    this._pointerCleanup = cleanup;
                    this._pointerRollback = () => { node.width = originalWidth; Undo.cancelEdit(false); Runtime.refresh(); };
                    document.addEventListener('mousemove', move);
                    document.addEventListener('mouseup', stop);
                },
                beginGroupDrag(group, event) {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    this.cancelPointerGesture();
                    const graph = this.graph;
                    const ids = new Set(group.nodeIds || []);
                    const initial = graph.nodes.filter(node => ids.has(node.id)).map(node => ({ node, x: node.x, y: node.y }));
                    if (!initial.length) return;
                    Runtime.selectedNodeIds = initial.map(entry => entry.node.id);
                    Runtime.selectedEdgeId = '';
                    const start = { x: event.clientX, y: event.clientY };
                    const aspects = { [GRAPH_UNDO_ASPECT]: true };
                    Undo.initEdit(aspects);
                    let moved = false;
                    const move = moveEvent => {
                        const dx = (moveEvent.clientX - start.x) / graph.viewport.zoom;
                        const dy = (moveEvent.clientY - start.y) / graph.viewport.zoom;
                        if (Math.abs(dx) + Math.abs(dy) > 1) moved = true;
                        initial.forEach(entry => { entry.node.x = snapGraphValue(graph, entry.x + dx); entry.node.y = snapGraphValue(graph, entry.y + dy); });
                        Runtime.refresh();
                    };
                    const cleanup = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', stop); };
                    const stop = () => {
                        cleanup();
                        if (this._pointerCleanup === cleanup) this._pointerCleanup = null;
                        this._pointerRollback = null;
                        if (!moved) { initial.forEach(({ node, x, y }) => { node.x = x; node.y = y; }); return Undo.cancelEdit(false); }
                        graph.updatedAt = Date.now();
                        if (graph.settings?.spaceNodes) this.settleSpacing(ids);
                        Runtime.save({ cause: 'move_group' });
                        Undo.finishEdit('Move shader node group', aspects);
                        Runtime.markDirty('move_group', { compile: false });
                    };
                    this._pointerCleanup = cleanup;
                    this._pointerRollback = () => { initial.forEach(({ node, x, y }) => { node.x = x; node.y = y; }); Undo.cancelEdit(false); Runtime.refresh(); };
                    document.addEventListener('mousemove', move);
                    document.addEventListener('mouseup', stop);
                },
                autoLayout() { Runtime.autoLayoutSelection(); this.$nextTick(() => this.frameAll()); },
                toggleSnap() { Runtime.toggleSnapToGrid(); },
                spacingGrid() {
                    return this.graph?.settings.snapToGrid ? clampNumber(this.graph.settings.gridSize,8,64,20) : 1;
                },
                spacingViewport() {
                    const viewport=this.$refs.viewport;
                    if(!viewport)return null;
                    const {x,y,zoom}=this.graph.viewport, inset=12;
                    return {left:(inset-x)/zoom,top:(inset-y)/zoom,
                        right:(viewport.clientWidth-inset-x)/zoom,bottom:(viewport.clientHeight-inset-y)/zoom};
                },
                displayGraphNode(node) {
                    const position=this._dragDraw?.[node.id] || this._spacingDraw?.[node.id];
                    return position ? {...node,...position}:node;
                },
                paintGraphMotion() {
                    const viewport=this.$refs.viewport, graph=this.graph;
                    if(!viewport||!graph)return;
                    let dom=this._motionDom;
                    const $nodes=Object.keys(this._dragDraw||{}), $neighbors=Object.keys(this._spacingDraw||{});
                    const $fold=[...(this._foldLayouts?.keys()||[])];
                    if(!dom||dom.graph!==graph){
                        if(!$nodes.length&&!$neighbors.length&&!$fold.length)return;
                        dom=this._motionDom={graph,nodes:new Map(),links:new Map(),groups:new Map(),touched:new Set()};
                        viewport.querySelectorAll('.vsg-node[data-node-id]').forEach(el=>dom.nodes.set(el.dataset.nodeId,el));
                        const lines=new Map();
                        viewport.querySelectorAll('path[data-edge-id]').forEach(el=>{
                            if(!lines.has(el.dataset.edgeId))lines.set(el.dataset.edgeId,[]);
                            lines.get(el.dataset.edgeId).push(el);
                        });
                        const index=(table,id,value)=>{
                            if(!table.has(id))table.set(id,[]);
                            table.get(id).push(value);
                        };
                        for(const edge of graph.edges){
                            const paths=lines.get(edge.id);
                            if(paths){const item={edge,paths};index(dom.links,edge.from.node,item);index(dom.links,edge.to.node,item);}
                        }
                        const groupNodes=new Map();
                        viewport.querySelectorAll('.vsg-node-group[data-group-id]').forEach(el=>groupNodes.set(el.dataset.groupId,el));
                        for(const group of graph.groups||[]){
                            const el=groupNodes.get(group.id);
                            if(el){const item={group,el};for(const id of group.nodeIds)index(dom.groups,id,item);}
                        }
                    }
                    const ids=new Set([...$nodes,...$neighbors,...$fold]), edges=new Set(), groups=new Set();
                    for(const id of new Set([...dom.touched,...ids])){
                        const node=this.nodeById.get(id), el=dom.nodes.get(id);
                        if(!node||!el)continue;
                        const pos=this.displayGraphNode(node);
                        el.style.translate=ids.has(id)?(pos.x-node.x)+'px '+(pos.y-node.y)+'px':'';
                        for(const link of dom.links.get(id)||[])edges.add(link);
                        for(const group of dom.groups.get(id)||[])groups.add(group);
                    }
                    for(const {edge,paths} of edges){
                        const d=this.connectionPath(edge,true);
                        for(const path of paths)path.setAttribute('d',d);
                    }
                    if(groups.size){
                        const lookup={get:id=>{
                            const node=this.nodeById.get(id);return node&&this.displayGraphNode(node);
                        }};
                        for(const {group,el} of groups){
                            const b=graphGroupBounds(graph,group,window.MaterialManager?.materials,lookup,this.nodeLayouts);
                            if(b)Object.assign(el.style,{left:b.x+'px',top:b.y+'px',width:b.width+'px',height:b.height+'px'});
                        }
                    }
                    dom.touched=ids;
                    if(!ids.size)this._motionDom=null;
                },
                clearSpacingMotion() {
                    if(this._spacingRaf)cancelAnimationFrame(this._spacingRaf);
                    if(this._spacingSolve)cancelAnimationFrame(this._spacingSolve);
                    if(this._spacingBatch)cancelAnimationFrame(this._spacingBatch);
                    this._spacingRaf=this._spacingSolve=this._spacingBatch=0;
                    this._spacingGoal=this._spacingDraw=this._dragDraw=null;
                    this.spacingBusy=false;
                    if(this._motionDom)this.paintGraphMotion();
                    this._motionDom=null;
                },
                animateSpacing(plan, start=null, commit=false) {
                    if(!this.graph)return;
                    const current=start||this._spacingDraw||Object.create(null), goal=new Map(plan);
                    for(const id of Object.keys(current)){
                        const node=this.nodeById.get(id);
                        if(node&&!goal.has(id))goal.set(id,{x:node.x,y:node.y});
                    }
                    if(!goal.size)return;
                    const graph=this.graph, pending=this._spacingGoal;
                    if(pending?.graph===graph&&pending.commit===commit&&pending.goal.size===goal.size&&
                        [...goal].every(([id,p])=>pending.goal.get(id)?.x===p.x&&pending.goal.get(id)?.y===p.y))return;
                    if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){
                        this._spacingDraw=commit?null:Object.fromEntries(goal);
                        this.paintGraphMotion();
                        return;
                    }
                    this._spacingDraw=Object.create(null);
                    for(const [id,p] of goal){
                        const node=this.nodeById.get(id);
                        if(node)this._spacingDraw[id]=current[id]||{x:node.x,y:node.y};
                    }
                    this._spacingGoal={graph,goal,commit,started:performance.now()};
                    if(commit)this.$nextTick(()=>this.paintGraphMotion());
                    if(this._spacingRaf)return;
                    let previous=performance.now();
                    const tick=now=>{
                        this._spacingRaf=0;
                        const motion=this._spacingGoal;
                        if(!motion||this.graph!==motion.graph)return this.clearSpacingMotion();
                        const factor=1-Math.exp(-Math.min(250,Math.max(1,now-previous))/38);
                        previous=now;
                        let moved=false;
                        for(const [id,target] of motion.goal){
                            const from=this._spacingDraw?.[id];
                            if(!from)continue;
                            const dx=target.x-from.x,dy=target.y-from.y;
                            if(now-motion.started>=260||Math.hypot(dx,dy)<.2)this._spacingDraw[id]=target;
                            else{this._spacingDraw[id]={x:from.x+dx*factor,y:from.y+dy*factor};moved=true;}
                        }
                        if(!moved&&motion.commit)this._spacingDraw=null;
                        this.paintGraphMotion();
                        if(moved)this._spacingRaf=requestAnimationFrame(tick);
                        else this._spacingGoal=null;
                    };
                    this._spacingRaf=requestAnimationFrame(tick);
                },
                commitSpacing(plan, edit) {
                    const starts=Object.create(null);
                    for(const id of new Set([...plan.keys(),...Object.keys(this._spacingDraw||{}),...Object.keys(this._dragDraw||{})])){
                        const node=this.nodeById.get(id);
                        if(node){const pos=this.displayGraphNode(node);starts[id]={x:pos.x,y:pos.y};}
                    }
                    for(const [id,pos] of plan){
                        const node=this.nodeById.get(id);
                        if(node){node.x=pos.x;node.y=pos.y;}
                    }
                    edit?.();
                    this.animateSpacing(plan,starts,true);
                },
                settleSpacing(anchorIds) {
                    const ids=new Set(anchorIds), boxes=graphSpacingBoxes(this.graph,this.nodeLayouts);
                    this.commitSpacing(planGraphSpacing(boxes,boxes.filter(box=>ids.has(box.id)),this.spacingGrid()));
                },
                toggleNodeSpacing() {
                    const graph=this.graph;
                    if(!graph)return;
                    const wasBusy=this.spacingBusy;
                    this.cancelPointerGesture();
                    this.clearSpacingMotion();
                    if(wasBusy)return;
                    const enabled=!graph.settings.spaceNodes;
                    const boxes=enabled?graphSpacingBoxes(graph,this.nodeLayouts):[];
                    const anchors=boxes.filter(box=>box.id===Runtime.selectedNodeIds[0]);
                    const grid=this.spacingGrid(), view=this.spacingViewport();
                    const apply=plan=>Runtime.runUndo(tr('space_nodes'),()=>{
                        this.$set(graph.settings,'spaceNodes',enabled);
                        if(enabled)this.commitSpacing(plan);
                    },{cause:'space_nodes',compile:false});
                    if(boxes.length<=192)return apply(enabled?planGraphSpacing(boxes,anchors,grid,true,view):new Map());
                    // Older dense projects are solved in short slices so the
                    // canvas remains interactive without holding Undo open.
                    const moves=graphSpacingMoves(boxes,anchors,grid,true,view);
                    const plan=new Map();
                    this.spacingBusy=true;
                    const step=()=>{
                        this._spacingBatch=0;
                        if(this.graph!==graph || !this.spacingBusy)return this.clearSpacingMotion();
                        const deadline=performance.now()+6;
                        do {
                            const next=moves.next();
                            if(next.done){
                                this.spacingBusy=false;
                                const fresh=graphSpacingBoxes(graph,this.nodeLayouts);
                                if(fresh.length===boxes.length && fresh.every((b,i)=>{
                                    const a=boxes[i];return a.id===b.id&&a.x===b.x&&a.y===b.y&&a.w===b.w&&a.h===b.h;
                                }))apply(plan);
                                return;
                            }
                            if(next.value)plan.set(...next.value);
                        } while(performance.now()<deadline);
                        this._spacingBatch=requestAnimationFrame(step);
                    };
                    this._spacingBatch=requestAnimationFrame(step);
                },
                groupSelection() { Runtime.groupSelection(); },
                ungroupSelection() { Runtime.ungroupSelection(); },
                createSubgraphFromSelection() { Runtime.createSubgraphFromSelection(); },
                beginBoxSelect(event) {
                    const graph = this.graph;
                    const viewport = this.$refs.viewport;
                    if (!graph || !viewport) return;
                    event.preventDefault();
                    this.cancelPointerGesture();
                    this.connectionDraft = null;
                    viewport.focus?.({preventScroll:true});
                    const additive = event.shiftKey;
                    const selectionBefore = Runtime.selectedNodeIds.slice();
                    const start = {x: event.clientX, y: event.clientY};
                    let end = start, moved = false, bounds, frame = 0;
                    const overlay = document.createElement('div');
                    overlay.className = 'vsg-marquee';
                    overlay.setAttribute('aria-hidden', 'true');
                    viewport.append(overlay);
                    const readBounds = point => {
                        const rect = viewport.getBoundingClientRect();
                        const local = p => ({ x: Math.max(0, Math.min(rect.width,p.x-rect.left)), y: Math.max(0, Math.min(rect.height,p.y-rect.top)) });
                        return graphBoundsFromPoints(local(start),local(point));
                    };
                    const paint = () => {
                        frame = 0;
                        bounds = readBounds(end);
                        overlay.style.transform = 'translate(' + bounds.left + 'px, ' + bounds.top + 'px)';
                        overlay.style.width = (bounds.right-bounds.left) + 'px';
                        overlay.style.height = (bounds.bottom-bounds.top) + 'px';
                    };
                    const move = e => {
                        end = {x:e.clientX, y:e.clientY};
                        moved ||= Math.max(Math.abs(end.x-start.x),Math.abs(end.y-start.y)) >= 4;
                        if (moved && !frame) frame = requestAnimationFrame(paint);
                    };
                    const cleanup = () => {
                        document.removeEventListener('mousemove', move);
                        document.removeEventListener('mouseup', stop);
                        if (frame) cancelAnimationFrame(frame);
                        overlay.remove();
                        this._boxSelecting = false;
                    };
                    const stop = e => {
                        move(e); cleanup();
                        if (this._pointerCleanup === cleanup) this._pointerCleanup = null;
                        if (!moved || this.graph !== graph) return;
                        const rect = viewport.getBoundingClientRect(), box = readBounds(end);
                        const world = graphBoundsFromPoints(graphViewportPoint(graph.viewport,box.left,box.top),
                            graphViewportPoint(graph.viewport,box.right,box.bottom));
                        const picked = additive ? new Set(selectionBefore) : new Set();
                        for (const element of viewport.querySelectorAll('.vsg-node[data-node-id]')) {
                            const b = element.getBoundingClientRect();
                            if (!(b.width>0 && b.height>0)) continue;
                            const nodeBounds = graphBoundsFromPoints(graphViewportPoint(graph.viewport,b.left-rect.left,b.top-rect.top),
                                graphViewportPoint(graph.viewport,b.right-rect.left,b.bottom-rect.top));
                            if (graphBoundsOverlap(world,nodeBounds)) picked.add(element.dataset.nodeId);
                        }
                        Runtime.selectedNodeIds = [...picked];
                        Runtime.selectedEdgeId = '';
                        Runtime.refresh();
                    };
                    this._boxSelecting = true;
                    this._pointerCleanup = cleanup;
                    document.addEventListener('mousemove', move);
                    document.addEventListener('mouseup', stop);
                },

                beginPan(event) {
                    if (!this.graph) return;
                    const interactiveTarget = event.target.closest?.('.vsg-node, .vsg-connection-hit, input, button, select, textarea');
                    const rightButtonPan = event.button === 2 && !interactiveTarget;
                    if (event.button === 0 && !interactiveTarget && !event.altKey && !this.spacePressed && (event.ctrlKey || event.metaKey || event.shiftKey)) {
                        this.beginBoxSelect(event);
                        return;
                    }
                    const shouldPan = rightButtonPan || event.button === 1 || (event.button === 0 && (event.altKey || this.spacePressed)) || (event.type.startsWith('touch'));
                    if (!shouldPan) {
                        if (event.button === 0 && !interactiveTarget) {
                            Runtime.selectedNodeIds = [];
                            Runtime.selectedEdgeId = '';
                            Runtime.refresh();
                        }
                        return;
                    }
                    if (!rightButtonPan) event.preventDefault();
                    this.cancelGraphWheel?.();
                    this.cancelPointerGesture();
                    const point = event.touches?.[0] || event;
                    const start = { x: point.clientX, y: point.clientY };
                    const origin = { x: this.graph.viewport.x, y: this.graph.viewport.y };
                    this.panState = { start, origin, moved: false, rightButtonPan };
                    const move = moveEvent => {
                        const current = moveEvent.touches?.[0] || moveEvent;
                        if (Math.abs(current.clientX - start.x) + Math.abs(current.clientY - start.y) > 4) this.panState.moved = true;
                        this.graph.viewport.x = origin.x + current.clientX - start.x;
                        this.graph.viewport.y = origin.y + current.clientY - start.y;
                    };
                    const cleanup = () => {
                        document.removeEventListener('mousemove', move);
                        document.removeEventListener('mouseup', stop);
                        document.removeEventListener('touchmove', move);
                        document.removeEventListener('touchend', stop);
                        document.removeEventListener('touchcancel', stop);
                    };
                    const stop = () => {
                        cleanup();
                        if (this._pointerCleanup === cleanup) this._pointerCleanup = null;
                        const state = this.panState;
                        if (state?.rightButtonPan && state.moved) this.suppressContextMenuUntil = Date.now() + 350;
                        this.panState = null;
                        Runtime.save({ markDirty: false, cause: 'pan_graph' });
                    };
                    this._pointerCleanup = cleanup;
                    document.addEventListener('mousemove', move);
                    document.addEventListener('mouseup', stop);
                    document.addEventListener('touchmove', move, { passive: false });
                    document.addEventListener('touchend', stop);
                    document.addEventListener('touchcancel', stop);
                },
                cancelGraphWheel() {
                    if(this._zoomFrame)cancelAnimationFrame(this._zoomFrame);
                    this._zoomFrame=0;
                    this._stagedZoom=null;
                    if(this._zoomSave)clearTimeout(this._zoomSave);
                    this._zoomSave=null;
                },
                zoomGraph(event) {
                    const graph=this.graph;
                    if(!graph)return;
                    event.preventDefault();
                    if(this._boxSelecting||this.dragState||this.panState)return;
                    if(event.target?.closest?.('.vsg-shared-field,.vsg-advanced-color-control,input,textarea,select'))return;
                    const viewport=this.$refs.viewport;
                    const rect=viewport.getBoundingClientRect();
                    const current=this._stagedZoom?.graph===graph ? this._stagedZoom.camera : graph.viewport;
                    const mouseX=event.clientX-rect.left, mouseY=event.clientY-rect.top;
                    const dy=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?rect.height:1);
                    const nextZoom=clampNumber(current.zoom*Math.exp(-dy*.0015),.2,2.5,current.zoom);
                    if(nextZoom===current.zoom)return;
                    const k=nextZoom/current.zoom;
                    this._stagedZoom={graph,camera:{x:mouseX-(mouseX-current.x)*k,y:mouseY-(mouseY-current.y)*k,zoom:nextZoom}};
                    if(this._zoomFrame)return;
                    const apply=()=>{
                        this._zoomFrame=0;
                        const next=this._stagedZoom;
                        this._stagedZoom=null;
                        if(!next||this.graph!==next.graph)return;
                        Object.assign(next.graph.viewport,next.camera);
                        if(this._zoomSave)clearTimeout(this._zoomSave);
                        this._zoomSave=setTimeout(()=>{
                            this._zoomSave=null;
                            if(this.graph===graph)Runtime.save({markDirty:false,cause:'zoom_graph',notify:false});
                        },180);
                    };
                    if(typeof requestAnimationFrame==='function')this._zoomFrame=requestAnimationFrame(apply);
                    else apply();
                },
                zoomBy(factor) {
                    if (!this.graph) return;
                    const viewport = this.$refs.viewport;
                    const rect = viewport.getBoundingClientRect();
                    const event = { preventDefault() {}, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, deltaY: factor > 1 ? -220 : 220 };
                    this.zoomGraph(event);
                },
                resetView() {
                    if (!this.graph) return;
                    this.cancelGraphWheel();
                    this.graph.viewport = { x: 80, y: 80, zoom: 1 };
                    Runtime.save({ markDirty: false, cause: 'reset_view' });
                    Runtime.refresh();
                },
                frameAll() {
                    const graph = this.graph;
                    const viewport = this.$refs.viewport;
                    if (!graph || !viewport?.clientWidth || !viewport.clientHeight || !graph.nodes.length) return;
                    this.cancelGraphWheel();
                    const minX = Math.min(...graph.nodes.map(node => node.x));
                    const minY = Math.min(...graph.nodes.map(node => node.y));
                    const maxX = Math.max(...graph.nodes.map(node => node.x + nodeVisualWidth(node)));
                    const maxY = Math.max(...graph.nodes.map(node => node.y + nodeVisualHeight(node, window.MaterialManager?.materials)));
                    const width = Math.max(1, maxX - minX);
                    const height = Math.max(1, maxY - minY);
                    const zoom = clampNumber(Math.min((viewport.clientWidth - 56) / width, (viewport.clientHeight - 56) / height), 0.2, 1.35, 1);
                    graph.viewport.zoom = zoom;
                    graph.viewport.x = (viewport.clientWidth - width * zoom) / 2 - minX * zoom;
                    graph.viewport.y = (viewport.clientHeight - height * zoom) / 2 - minY * zoom;
                    Runtime.save({ markDirty: false, cause: 'frame_graph' });
                    Runtime.refresh();
                    return true;
                },
                frameNewGraph() {
                    if (this.graph?.id === Runtime.pendingFrameGraphId && this.frameAll()) Runtime.pendingFrameGraphId = '';
                },
                insertionPoint() {
                    const viewport = this.$refs.viewport;
                    const rect = viewport?.getBoundingClientRect();
                    if (!rect?.width || !rect.height) return null;
                    return graphPointFromClient(this.graph, viewport, rect.left + rect.width / 2, rect.top + rect.height / 2);
                },
                centerNode(nodeId, options = {}) {
                    const graph = this.graph;
                    const viewport = this.$refs.viewport;
                    const node = graph?.nodes.find(entry => entry.id === nodeId);
                    if (!graph || !viewport || !node) return false;
                    const height = 70 + Math.max(this.inputPorts(node).length, this.outputPorts(node).length, 1) * 32;
                    if (options.preserveZoom !== true) graph.viewport.zoom = clampNumber(graph.viewport.zoom, 0.72, 1.2, 1);
                    graph.viewport.x = viewport.clientWidth / 2 - (node.x + nodeVisualWidth(node) / 2) * graph.viewport.zoom;
                    graph.viewport.y = viewport.clientHeight / 2 - (node.y + height / 2) * graph.viewport.zoom;
                    Runtime.save({ markDirty: false, cause: 'center_node' });
                    Runtime.refresh();
                    if (options.focus !== false) this.focusNodeElement(node.id);
                    return true;
                },
                connectionPath(edge, animated=false) {
                    const from = this.nodeById.get(edge.from.node);
                    const to = this.nodeById.get(edge.to.node);
                    const source = animated && from ? this.displayGraphNode(from) : from;
                    const target = animated && to ? this.displayGraphNode(to) : to;
                    if (!source || !target) return '';
                    const fromLayout=(animated&&this._foldLayouts?.get(edge.from.node))||this.nodeLayouts?.get(edge.from.node);
                    const toLayout=(animated&&this._foldLayouts?.get(edge.to.node))||this.nodeLayouts?.get(edge.to.node);
                    const x1 = nodePortX(source,'output',fromLayout);
                    const y1 = nodePortY(source,edge.from.port,'output',window.MaterialManager?.materials,fromLayout);
                    const x2 = nodePortX(target,'input',toLayout);
                    const y2 = nodePortY(target,edge.to.port,'input',window.MaterialManager?.materials,toLayout);
                    const span = Math.max(60, Math.abs(x2 - x1) * 0.45);
                    return `M ${x1} ${y1} C ${x1 + span} ${y1}, ${x2 - span} ${y2}, ${x2} ${y2}`;
                },
                edgeColor(edge) {
                    const source = this.nodeById.get(edge.from.node);
                    const output = source && this.outputPorts(source).find(port => port.id === edge.from.port);
                    return getPortTypeColor(output?.type);
                },
                edgeTypeLabel(edge) {
                    const source = this.nodeById.get(edge.from.node);
                    const output = source && this.outputPorts(source).find(port => port.id === edge.from.port);
                    return TYPE_META[output?.type]?.label || '';
                },
                edgeLabelPoint(edge) {
                    const from = this.nodeById.get(edge.from.node);
                    const to = this.nodeById.get(edge.to.node);
                    const source = from;
                    const target = to;
                    if (!source || !target) return { x: 0, y: 0 };
                    const x1 = nodePortX(source,'output',this.nodeLayouts?.get(edge.from.node));
                    const y1 = nodePortY(source,edge.from.port,'output',window.MaterialManager?.materials,this.nodeLayouts?.get(edge.from.node));
                    const x2 = nodePortX(target,'input',this.nodeLayouts?.get(edge.to.node));
                    const y2 = nodePortY(target,edge.to.port,'input',window.MaterialManager?.materials,this.nodeLayouts?.get(edge.to.node));
                    return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 - 7 };
                },
                selectEdge(edge, event) {
                    event.stopPropagation();
                    Runtime.selectedNodeIds = [];
                    Runtime.selectedEdgeId = edge.id;
                    Runtime.refresh();
                },
                disconnectPort(node, port, direction) {
                    return Runtime.disconnectPort(node.id, port.id, direction);
                },
                openPortMenu(node, port, direction, event) {
                    event.preventDefault();
                    event.stopPropagation();
                    const connected = this.graph.edges.filter(edge => direction === 'input'
                        ? edge.to.node === node.id && edge.to.port === port.id
                        : edge.from.node === node.id && edge.from.port === port.id);
                    createGraphMenu(`visual_shader_graph_${direction}_port`, [
                        {
                            name: direction === 'input' ? tr('disconnect_input') : tr('disconnect_output'),
                            icon: 'link_off',
                            condition: connected.length > 0,
                            click: () => this.disconnectPort(node, port, direction)
                        }
                    ]).open(event);
                },
                openEdgeMenu(edge, event) {
                    event.preventDefault();
                    event.stopPropagation();
                    Runtime.selectedNodeIds = [];
                    Runtime.selectedEdgeId = edge.id;
                    Runtime.refresh();
                    createGraphMenu('visual_shader_graph_connection', [
                        { name: tr('disconnect'), icon: 'link_off', click: () => Runtime.disconnectEdge(edge.id) }
                    ]).open(event);
                },
                wireDropOnBackground(event) {
                    const viewport=this.$refs.viewport;
                    const target=document.elementFromPoint(event.clientX,event.clientY);
                    return viewport?.contains(target) && !target.closest?.('.vsg-node, .vsg-node-group-title, .vsg-connection-hit, button, input, textarea, select');
                },
                showAssistedWireMenu(draft,event,dropEntry=null,portDrop=false) {
                    const graph=this.graph,project=window.Project;
                    if (!graph || !draft || !this.$refs.viewport) return false;
                    const point=graphPointFromClient(graph,this.$refs.viewport,event.clientX,event.clientY);
                    const materials=window.MaterialManager?.materials,endpoint=assistedWireEndpoint(graph,draft,materials);
                    const options=[];
                    const entries=dropEntry ? [dropEntry] : [
                        ...Object.keys(NODE_DEFINITIONS).map(type=>({type})),
                        ...Runtime.getAvailableSubgraphs().map(graph=>({subgraphId:graph.id}))
                    ];
                    const pick=(entry,port)=>{
                        if (window.Project!==project || this.graph!==graph || this._canvasDisposed) return;
                        const offset = portDrop ? (draft.direction==='input' ? -nodeVisualWidth(assistedNodeSpec(entry))-34 : 34) : 0;
                        const node=commitAssistedGraphLink(graph,draft,entry,port.id,{x:point.x+offset,y:point.y});
                        if (node) this.focusNodeElement(node.id);
                        else Blockbench.showQuickMessage(tr('connection_failed'),2400);
                    };
                    for (const entry of entries) {
                        const spec=assistedNodeSpec(entry);
                        for(const port of assistedCompatiblePorts(spec,endpoint,materials)){
                            const label=spec.name+' · '+port.name;
                            options.push({name:label,icon:spec.icon,click:()=>pick(entry,port),entry,port});
                        }
                    }
                    if (!options.length) {
                        Blockbench.showQuickMessage(isSpanish()?'No hay puertos compatibles':'No compatible ports',2400);
                        return false;
                    }
                    if(dropEntry&&options.length===1){const {entry,port}=options[0];pick(entry,port);return true;}
                    createGraphMenu('vsg_contextual_nodes',options.map(({name,icon,click})=>({name,icon,click})),
                        {searchable:true}).open(event);
                    return true;
                },
                beginEmptyInputWire(node,inputPort,event) {
                    event.preventDefault();event.stopPropagation();this.cancelPointerGesture();
                    const graph=this.graph,viewport=this.$refs.viewport;
                    const start={x:nodePortX(node,'input',this.nodeLayouts?.get(node.id)),y:nodePortY(node,inputPort.id,'input',window.MaterialManager?.materials,this.nodeLayouts?.get(node.id))};
                    const beginX=event.clientX,beginY=event.clientY;
                    this.connectionDraft={node:node.id,port:inputPort.id,type:inputPort.type,start,end:start,direction:'input',keyboard:false};
                    const move=e=>{
                        if(this.connectionDraft?.direction==='input')this.connectionDraft.end=graphPointFromClient(graph,viewport,e.clientX,e.clientY);
                    };
                    const cleanup=()=>{document.removeEventListener('mousemove',move);document.removeEventListener('mouseup',stop);};
                    const stop=e=>{
                        cleanup();this._pointerCleanup=null;
                        const draft=this.connectionDraft;this.connectionDraft=null;
                        if(!draft||this.graph!==graph||Math.abs(e.clientX-beginX)+Math.abs(e.clientY-beginY)<4)return;
                        const pin=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('.vsg-port-output');
                        if(pin&&viewport.contains(pin)){
                            if(!Runtime.connect(pin.dataset.nodeId,pin.dataset.portId,node.id,inputPort.id))this.showConnectionFailure(pin.dataset.nodeId,node.id);
                        }else if(this.wireDropOnBackground(e))this.showAssistedWireMenu(draft,e);
                    };
                    this._pointerCleanup=cleanup;
                    document.addEventListener('mousemove',move);document.addEventListener('mouseup',stop);
                },

                beginConnection(node, outputPort, event) {
                    if (event.button !== 0) return;
                    event.preventDefault();
                    event.stopPropagation();
                    this.cancelPointerGesture();
                    const viewport = this.$refs.viewport;
                    const start = {
                        x: nodePortX(node,'output',this.nodeLayouts?.get(node.id)),
                        y: nodePortY(node,outputPort.id,'output',window.MaterialManager?.materials,this.nodeLayouts?.get(node.id))
                    };
                    this.connectionDraft = { node: node.id, port: outputPort.id, type: outputPort.type, start, end: start, keyboard: false };
                    const move = moveEvent => {
                        this.connectionDraft.end = graphPointFromClient(this.graph, viewport, moveEvent.clientX, moveEvent.clientY);
                        this.$forceUpdate();
                    };
                    const cleanup = () => {
                        document.removeEventListener('mousemove', move);
                        document.removeEventListener('mouseup', stop);
                    };
                    const stop = stopEvent => {
                        cleanup();
                        if (this._pointerCleanup === cleanup) this._pointerCleanup = null;
                        const target = document.elementFromPoint(stopEvent.clientX, stopEvent.clientY)?.closest?.('.vsg-port-input');
                        const draft = this.connectionDraft;
                        this.connectionDraft = null;
                        if (!draft) return;
                        if (!target || !viewport.contains(target)) {
                            if (Math.abs(stopEvent.clientX-event.clientX)+Math.abs(stopEvent.clientY-event.clientY)>3 && this.wireDropOnBackground(stopEvent)) {
                                this.showAssistedWireMenu(draft,stopEvent);
                            }
                            return;
                        }
                        if (!Runtime.connect(draft.node, draft.port, target.dataset.nodeId, target.dataset.portId)) {
                            this.showConnectionFailure(draft.node, target.dataset.nodeId);
                        }
                    };
                    this._pointerCleanup = cleanup;
                    document.addEventListener('mousemove', move);
                    document.addEventListener('mouseup', stop);
                },
                nearbyRewireInput(event, viewport, draft) {
                    const {clientX:x,clientY:y} = event;
                    const hit = document.elementFromPoint(x,y);
                    if (!viewport.contains(hit)) return null;
                    const direct = hit?.closest?.('.vsg-port-input');
                    if (direct) return direct;
                    const found = new Set();
                    for (const [dx,dy] of [[-10,0],[10,0],[0,-10],[0,10],[-7,-7],[7,-7],[-7,7],[7,7]]) {
                        const port = document.elementFromPoint(x+dx,y+dy)?.closest?.('.vsg-port-input');
                        if (port && viewport.contains(port)) found.add(port);
                    }
                    return [...found]
                        .map(port=>{
                            const r=port.getBoundingClientRect();
                            return { port,distance:Math.hypot(x-r.left-r.width/2,y-r.top-r.height/2) };
                        })
                        .sort((a,b)=>a.distance-b.distance)
                        .find(({port})=>this.canRewireTo(draft, port))?.port || null;
                },
                canRewireTo(draft, target) {
                    if (!target) return false;
                    const {nodeId,portId}=target.dataset;
                    const original=draft.rewire.edge.to;
                    return (nodeId===original.node && portId===original.port) ||
                        (Runtime.canConnect(draft.node,draft.port,nodeId,portId) && !Runtime.wouldCreateCycle(draft.node,nodeId));
                },
                beginInputRewire(node, inputPort, event) {
                    if (event.button !== 0) return;
                    const graph = this.graph;
                    const edgeIndex = graph.edges.findIndex(edge => edge.to.node === node.id && edge.to.port === inputPort.id);
                    if (edgeIndex < 0) return this.beginEmptyInputWire(node,inputPort,event);
                    const edge = graph.edges[edgeIndex];
                    const sourceNode = graph.nodes.find(candidate => candidate.id === edge.from.node);
                    const sourcePort = sourceNode && this.outputPorts(sourceNode).find(port => port.id === edge.from.port);
                    if (!sourceNode || !sourcePort) return;

                    event.preventDefault();
                    event.stopPropagation();
                    this.cancelPointerGesture();
                    const viewport = this.$refs.viewport;
                    const startClient = { x: event.clientX, y: event.clientY };
                    const start = {
                        x: nodePortX(sourceNode,'output',this.nodeLayouts?.get(sourceNode.id)),
                        y: nodePortY(sourceNode,sourcePort.id,'output',window.MaterialManager?.materials,this.nodeLayouts?.get(sourceNode.id))
                    };
                    this.connectionDraft = {
                        node: sourceNode.id,
                        port: sourcePort.id,
                        type: sourcePort.type,
                        start,
                        end: graphPointFromClient(graph, viewport, event.clientX, event.clientY),
                        keyboard: false,
                        rewire: {
                            edge,
                            moved: false
                        }
                    };
                    Runtime.refresh();

                    const move = moveEvent => {
                        const draft = this.connectionDraft;
                        if (!draft?.rewire) return;
                        if (Math.abs(moveEvent.clientX - startClient.x) + Math.abs(moveEvent.clientY - startClient.y) > 3) {
                            draft.rewire.moved = true;
                        }
                        const candidate = draft.rewire.moved && this.nearbyRewireInput(moveEvent,viewport,draft);
                        const rect = this.canRewireTo(draft,candidate) ? candidate.getBoundingClientRect() : null;
                        draft.end = graphPointFromClient(graph,viewport,
                            rect ? rect.left + rect.width/2 : moveEvent.clientX,
                            rect ? rect.top + rect.height/2 : moveEvent.clientY);
                        this.$forceUpdate();
                    };
                    const cleanup = () => {
                        document.removeEventListener('mousemove', move);
                        document.removeEventListener('mouseup', stop);
                    };
                    const stop = stopEvent => {
                        cleanup();
                        if (this._pointerCleanup === cleanup) this._pointerCleanup = null;
                        const draft = this.connectionDraft;
                        this.connectionDraft = null;
                        if (!draft?.rewire?.moved || graph !== Runtime.activeGraph || !graph.edges.includes(edge)) return this.$forceUpdate();

                        const hit = document.elementFromPoint(stopEvent.clientX,stopEvent.clientY);
                        if (!viewport.contains(hit)) return this.$forceUpdate();
                        const target=this.nearbyRewireInput(stopEvent,viewport,draft);
                        if (!target) return Runtime.disconnectEdge(edge.id);
                        const {nodeId,portId}=target.dataset;
                        if (nodeId===edge.to.node && portId===edge.to.port) return this.$forceUpdate();
                        if (!this.canRewireTo(draft,target)) {
                            this.showConnectionFailure(draft.node,nodeId);
                            return this.$forceUpdate();
                        }
                        Runtime.runUndo('Reconnect shader nodes',()=>{
                            for(let i=graph.edges.length-1;i>=0;i--){
                                const conflicting=graph.edges[i];
                                if(conflicting!==edge && conflicting.to.node===nodeId && conflicting.to.port===portId) graph.edges.splice(i,1);
                            }
                            edge.to={node:nodeId,port:portId};
                        },{cause:'rewire_connection'});
                    };
                    this._pointerCleanup = cleanup;
                    document.addEventListener('mousemove', move);
                    document.addEventListener('mouseup', stop);
                },
                beginKeyboardConnection(node, outputPort, event) {
                    event.preventDefault();
                    event.stopPropagation();
                    const start = {
                        x: nodePortX(node,'output',this.nodeLayouts?.get(node.id)),
                        y: nodePortY(node,outputPort.id,'output',window.MaterialManager?.materials,this.nodeLayouts?.get(node.id))
                    };
                    this.connectionDraft = { node: node.id, port: outputPort.id, type: outputPort.type, start, end: start, keyboard: true };
                    Runtime.selectedNodeIds = [node.id];
                    Runtime.selectedEdgeId = '';
                    Runtime.refresh();
                },
                finishKeyboardConnection(node, inputPort, event) {
                    const draft = this.connectionDraft;
                    if (!draft?.keyboard) return;
                    event.preventDefault();
                    event.stopPropagation();
                    this.connectionDraft = null;
                    if (!Runtime.connect(draft.node, draft.port, node.id, inputPort.id)) {
                        this.showConnectionFailure(draft.node, node.id);
                    }
                    this.$forceUpdate();
                },
                showConnectionFailure(fromNode, toNode) {
                    Blockbench.showQuickMessage(tr(Runtime.wouldCreateCycle(fromNode, toNode) ? 'connection_cycle' : 'connection_failed'), 2400);
                },
                draftPath() {
                    const draft = this.connectionDraft;
                    if (!draft) return '';
                    const [start,end] = draft.direction === 'input' ? [draft.end,draft.start] : [draft.start,draft.end];
                    const span = Math.max(60, Math.abs(end.x - start.x) * 0.45);
                    return `M ${start.x} ${start.y} C ${start.x + span} ${start.y}, ${end.x - span} ${end.y}, ${end.x} ${end.y}`;
                },
                edgeAtDrop(event, graph, movingNode = '') {
                    const viewport = this.$refs.viewport;
                    for (const element of document.elementsFromPoint(event.clientX,event.clientY)) {
                        if (!viewport?.contains(element)) continue;
                        const card = element.closest?.('.vsg-node');
                        if (card) {
                            if (card.dataset.nodeId === movingNode) continue;
                            return null;
                        }
                        if (element.matches?.('.vsg-connection-hit')) return graph.edges.find(e=>e.id===element.dataset.edgeId)||null;
                    }
                    return null;
                },
                setInsertionPreview(edge) {
                    const next = edge?.id || '';
                    if ((this._insertionEdgeId || '') === next) return;
                    const viewport = this.$refs.viewport;
                    viewport?.querySelectorAll('.vsg-insert-target').forEach(line=>line.classList.remove('vsg-insert-target'));
                    if (next) viewport?.querySelector(".vsg-connection[data-edge-id='"+CSS.escape(next)+"']")?.classList.add('vsg-insert-target');
                    this._insertionEdgeId = next;
                },
                previewInsertion(node,event,graph) {
                    const edge = this.edgeAtDrop(event,graph,node.id);
                    const valid = edge && planGraphEdgeInsertion(graph,edge,node);
                    this.setInsertionPreview(valid ? edge : null);
                },
                dragLibraryOver(event) {
                    const target = event.target;
                    const drag = readGraphLibraryDrag(event);
                    const hit = target.closest?.('.vsg-connection-hit');
                    const edge = drag && hit && drag.graph.edges.find(e=>e.id===hit.dataset.edgeId);
                    let validEdge = false;
                    if (edge) {
                        const spec = assistedNodeSpec(drag.entry);
                        const candidate = spec && (drag.probeNode ||= createNode(spec.type,0,0,spec.data));
                        validEdge = !!candidate && !!planGraphEdgeInsertion(drag.graph,edge,candidate);
                    }
                    this.setInsertionPreview(validEdge ? edge : null);
                    const accept = drag && (hit ? validEdge : target.closest?.('.vsg-port') ||
                        !target.closest?.('.vsg-node, .vsg-node-group-title, input, button, textarea, select'));
                    this.$refs.viewport?.classList.toggle('is-library-drop', !!accept);
                    if (!accept) return;
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'copy';
                },
                leaveLibraryDrag(event) {
                    if (!this.$refs.viewport?.contains(event.relatedTarget)) {
                        this.$refs.viewport?.classList.remove('is-library-drop');
                        this.setInsertionPreview();
                    }
                },
                dropLibraryNode(event) {
                    const viewport = this.$refs.viewport;
                    const drag = readGraphLibraryDrag(event, true);
                    if (!drag) return;
                    event.preventDefault();
                    event.stopPropagation();
                    clearGraphLibraryDrag();
                    this.setInsertionPreview();
                    const target = event.target;
                    if (!viewport?.contains(target)) return;
                    const port = target.closest?.('.vsg-port');
                    const entry = drag.entry;
                    if (port) {
                        const direction=port.classList.contains('vsg-port-input')?'input':'output';
                        const draft = {node:port.dataset.nodeId,port:port.dataset.portId,direction};
                        if (direction==='input') draft.expectedInputEdge=drag.graph.edges.find(edge=>edge.to.node===draft.node&&edge.to.port===draft.port)||null;
                        this.connectionDraft=null;
                        this.showAssistedWireMenu(draft,event,entry,true);
                        return;
                    }
                    const hit = target.closest?.('.vsg-connection-hit');
                    if (hit) {
                        const graph = drag.graph;
                        const edge = graph.edges.find(e=>e.id===hit.dataset.edgeId);
                        const spec = assistedNodeSpec(entry);
                        if (!edge || !spec) return;
                        const point = graphPointFromClient(graph,viewport,event.clientX,event.clientY);
                        const node = createNode(spec.type,0,0,spec.data);
                        node.x = snapGraphValue(graph,point.x - nodeVisualWidth(node)/2);
                        node.y = snapGraphValue(graph,point.y - 17);
                        const plan = planGraphEdgeInsertion(graph,edge,node);
                        if (!plan) return;
                        this.connectionDraft = null;
                        const obstacles=graphSpacingBoxes(graph,this.nodeLayouts);
                        const layout=graphNodeLayout(node,window.MaterialManager?.materials,new Set([plan.input]));
                        const card={id:node.id,x:node.x,y:node.y,w:layout.width,h:Math.max(76,layout.height)};
                        const otherMoves=graph.settings.spaceNodes ? planGraphSpacing(obstacles,[card],this.spacingGrid(),false,this.spacingViewport()) : null;
                        const free=otherMoves ? card : nearestGraphSlot(card,obstacles,this.spacingGrid(),this.spacingViewport());
                        node.x=free.x;node.y=free.y;
                        Runtime.runUndo('Insert shader node on connection',()=>{
                            if(otherMoves)this.commitSpacing(otherMoves);
                            applyGraphEdgeInsertion(graph,edge,node,plan);
                        },{cause:'insert_node_on_edge'});
                        this.focusNodeElement(node.id);
                        return;
                    }
                    if (target.closest?.('.vsg-node, .vsg-node-group-title, input, button, textarea, select')) return;
                    if (this.connectionDraft?.keyboard) {
                        const draft=this.connectionDraft;this.connectionDraft=null;this.showAssistedWireMenu(draft,event,entry);
                        return;
                    }
                    const point = graphPointFromClient(drag.graph, viewport, event.clientX, event.clientY);
                    const node = entry.subgraphId ? Runtime.createSubgraphInstance(entry.subgraphId, point.x, point.y, false)
                        : Runtime.addNode(entry.type, point.x, point.y, entry.data || {}, false);
                    if (node) this.focusNodeElement(node.id);
                },

                addNodeAt(type, point) {
                    if (!this.graph) return;
                    const graphPoint = point || graphPointFromClient(this.graph, this.$refs.viewport, this.$refs.viewport.getBoundingClientRect().left + this.$refs.viewport.clientWidth / 2, this.$refs.viewport.getBoundingClientRect().top + this.$refs.viewport.clientHeight / 2);
                    Runtime.addNode(type, graphPoint.x, graphPoint.y);
                },
                openCanvasMenu(event) {
                    if (!this.graph) return;
                    event.preventDefault();
                    if (Date.now() < this.suppressContextMenuUntil) return;
                    const point = graphPointFromClient(this.graph, this.$refs.viewport, event.clientX, event.clientY);
                    const items = Object.entries(CATEGORY_META).map(([categoryId, category]) => ({
                        name: category.label,
                        icon: category.icon,
                        children: Object.entries(NODE_DEFINITIONS)
                            .filter(([type, definition]) => definition.category === categoryId)
                            .filter(([type]) => this.graph.settings?.graphKind === 'subgraph' ? !['vertex_output', 'surface_output', 'preset_output', 'subgraph_instance'].includes(type) : !['subgraph_input', 'subgraph_output', 'subgraph_instance'].includes(type))
                            .map(([type, definition]) => ({ name: definition.title, icon: definition.icon, click: () => this.addNodeAt(type, point) }))
                    })).filter(item => item.children.length);
                    const subgraphs = Runtime.getAvailableSubgraphs();
                    if (subgraphs.length) items.push({ name: tr('subgraphs'), icon: 'account_tree', children: subgraphs.map(graph => ({ name: graph.name, icon: 'account_tree', click: () => Runtime.createSubgraphInstance(graph.id, point.x, point.y) })) });
                    createGraphMenu('visual_shader_graph_add_node', items, { searchable: true }).open(event);
                },
                openNodeMenu(node, event) {
                    event.preventDefault();
                    event.stopPropagation();
                    this.selectNode(node, event);
                    const connected = this.graph.edges.some(edge => edge.from.node === node.id || edge.to.node === node.id);
                    createGraphMenu('visual_shader_graph_node', [
                        { name: tr('copy_node'), icon: 'content_copy', click: () => Runtime.copySelection() },
                        { name: tr('duplicate_node'), icon: 'control_point_duplicate', click: () => Runtime.duplicateSelection() },
                        { name: tr('disconnect_node'), icon: 'link_off', condition: connected, click: () => Runtime.disconnectNode(node.id) },
                        '_',
                        { name: tr('center_node'), icon: 'filter_center_focus', click: () => this.centerNode(node.id) },
                        { name: tr('delete_node'), icon: 'delete', click: () => Runtime.removeSelection() }
                    ]).open(event);
                },
                importGraph() { importGraphFile(); },
                openPresetMenu(event) { showPresetMenu(event.currentTarget); },
                openEditMenu(event) {
                    const selected = () => Runtime.selectedNodeIds.length > 0;
                    createGraphMenu('visual_shader_graph_edit', [
                        { name: tr('auto_layout'), icon: 'auto_fix_high', click: () => this.autoLayout() },
                        { name: tr('snap_grid'), icon: this.graph.settings.snapToGrid ? 'check_box' : 'check_box_outline_blank', click: () => this.toggleSnap() },
                    { name: tr('space_nodes'), icon: this.graph.settings.spaceNodes ? 'check_box' : 'check_box_outline_blank', click: () => this.toggleNodeSpacing() },
                        '_',
                        { name: tr('create_group'), icon: 'folder', condition: selected, click: () => this.groupSelection() },
                        { name: tr('ungroup'), icon: 'folder_off', condition: selected, click: () => this.ungroupSelection() },
                        { name: tr('create_subgraph'), icon: 'account_tree', condition: () => this.graph.settings.graphKind === 'material' && selected(), click: () => this.createSubgraphFromSelection() }
                    ]).open(event.currentTarget);
                },
                openViewMenu(event) {
                    createGraphMenu('visual_shader_graph_view', [
                        { name: tr('zoom_in'), icon: 'zoom_in', click: () => this.zoomBy(1.2) },
                        { name: tr('zoom_out'), icon: 'zoom_out', click: () => this.zoomBy(0.8) },
                        { name: tr('reset_view'), icon: 'center_focus_weak', click: () => this.resetView() },
                        { name: tr('preview_size'), icon: 'view_in_ar', children: ['small', 'medium', 'large'].map(size => ({
                            name: tr('preview_' + size), icon: Runtime.previewSize === size ? 'radio_button_checked' : 'radio_button_unchecked', click: () => this.setPreviewSize(size)
                        })) },
                        '_',
                        { name: tr('keyboard_shortcuts'), icon: 'keyboard', click: () => this.showKeyboardHelp() }
                    ]).open(event.currentTarget);
                },
                openDiagnostics() {
                    Runtime.views.forEach(view => view.openAllDiagnostics?.({ focus: true }));
                },
                // The live status bar reports compilation; a redundant centered
                // toast would cover the Apply menu on narrow canvases.
                compile() { Runtime.compileActive({ cause: 'manual_compile' }); },
                openApplyMenu(event) {
                    createGraphMenu('visual_shader_graph_apply', [
                        { name: tr('apply_global'), icon: 'public', click: () => this.applyGlobal() },
                        { name: `${tr('apply_selection')} (${Runtime.getSelectedRenderableElements().length})`, icon: 'select_all', condition: () => Runtime.getSelectedRenderableElements().length > 0, click: () => this.applySelection() }
                    ]).open(event.currentTarget);
                },
                showKeyboardHelp() {
                    showGraphMessage({
                        title: tr('keyboard_shortcuts'),
                        icon: 'keyboard',
                        message: `${tr('keyboard_help')}\n\n${tr('move_node_help')}\n\n${tr('box_select_help')}`
                    });
                },
                setPreviewSize(size) { setGraphPreviewSize(size); },
                applyGlobal() {
                    const material = Runtime.getCompiledMaterial() || Runtime.compileActive({ cause: 'apply_global' });
                    if (material) Runtime.applyMaterialGlobally(material);
                },
                applySelection() {
                    const material = Runtime.getCompiledMaterial() || Runtime.compileActive({ cause: 'apply_selection' });
                    if (material) Runtime.applyMaterialToSelection(material);
                },
                handleKey(event) {
                    if (event.code === 'Space' && event.type === 'keyup') this.spacePressed = false;
                    if (window.Project?.mode !== 'shader_graph') return;
                    const interactive = event.target?.closest?.('input, textarea, select, button, .vsg-shared-field, [contenteditable="true"], [role="tab"], [role="menuitem"]');
                    const insideCanvas = !!event.target?.closest?.('.vsg-graph-viewport');
                    if (event.type === 'keyup' || !insideCanvas) return;
                    if (event.key === 'Escape' && this._boxSelecting) {
                        event.preventDefault();
                        event.stopPropagation();
                        this.cancelPointerGesture();
                        return;
                    }
                    if (event.key === 'Escape' && this.connectionDraft) {
                        event.preventDefault();
                        this.cancelPointerGesture();
                        this.connectionDraft = null;
                        this.$forceUpdate();
                        return;
                    }
                    if (interactive) return;
                    if (event.code === 'Space') {
                        this.spacePressed = true;
                        event.preventDefault();
                    }
                    const command = event.ctrlKey || event.metaKey;
                    if (event.key === 'Delete' || event.key === 'Backspace') {
                        event.preventDefault();
                        Runtime.removeSelection();
                    } else if (command && event.key.toLowerCase() === 'c') {
                        event.preventDefault(); Runtime.copySelection();
                    } else if (command && event.key.toLowerCase() === 'v') {
                        event.preventDefault(); Runtime.pasteSelection();
                    } else if (command && event.key.toLowerCase() === 'd') {
                        event.preventDefault(); Runtime.duplicateSelection();
                    } else if (event.key.toLowerCase() === 'f') {
                        event.preventDefault(); this.frameAll();
                    } else if (event.key === '?' || (event.shiftKey && event.key === '/')) {
                        event.preventDefault(); this.showKeyboardHelp();
                    }
                }
            },
            mounted() {
                this._canvasDisposed = false;
                Runtime.registerView(this);
                this._keyDown = event => this.handleKey(event);
                this._keyUp = event => this.handleKey(event);
                window.addEventListener('keydown', this._keyDown);
                window.addEventListener('keyup', this._keyUp);
                this._windowBlur = () => {
                    this.spacePressed = false;
                    this.cancelPointerGesture();
                };
                window.addEventListener('blur', this._windowBlur);
                this.$nextTick(() => {
                    if (this._canvasDisposed) return;
                    this.frameNewGraph();
                    if (typeof ResizeObserver !== 'undefined') {
                        this._resizeObserver = new ResizeObserver(() => this.frameNewGraph());
                        this._resizeObserver.observe(this.$el);
                    }
                });
            },
            beforeDestroy() {
                this._canvasDisposed = true;
                this.cancelPointerGesture();
                if (this.colorEditState) {
                    Undo.cancelEdit(false);
                    this.colorEditState = null;
                }
                this.connectionDraft = null;
                this.finishNodeFoldMotion();
                this.clearSpacingMotion();
                Runtime.unregisterView(this);
                window.removeEventListener('keydown', this._keyDown);
                window.removeEventListener('keyup', this._keyUp);
                window.removeEventListener('blur', this._windowBlur);
                this._resizeObserver?.disconnect?.();
                this._resizeObserver = null;
                this._graphPicker?.hide();
                this.cancelGraphWheel();
            },
            template: `
                <div class="vsg-canvas-panel lf-controls" :class="{'is-empty': !graph}">
                    <div v-if="graph" class="vsg-toolbar">
                        <div class="vsg-toolbar-group vsg-toolbar-graph">
                            <input v-if="graphRename" ref="graphRenameInput" v-model="graphRenameText" class="vsg-graph-select vsg-graph-rename" maxlength="96"
                                :aria-label="graphLabel('Graph name','Nombre del grafo')" @keydown.enter.stop.prevent="endGraphRename(true)" @keydown.esc.stop.prevent="endGraphRename(false)" @blur="endGraphRename(false, false)">
                            <button v-else ref="graphPickerButton" type="button" class="vsg-graph-select vsg-graph-picker" aria-haspopup="menu" :aria-expanded="String(graphPickerOpen)"
                                :aria-label="graphLabel('Shader graphs','Grafos de shader')" @click="openGraphPicker">
                                <vsg-graph-picker-icon v-if="graph" :icon="graphIcon(graph)"></vsg-graph-picker-icon>
                                <span>{{ graph ? graph.name : graphLabel('Shader Graphs','Grafos de shader') }}</span>
                                <i class="fas fa-caret-down lf-menu-caret vsg-chevron" aria-hidden="true"></i>
                            </button>
                        </div>
                        <div v-if="graph" class="vsg-toolbar-group vsg-toolbar-files">
                            <button class="tool vsg-tool-button" @click="openPresetMenu" aria-haspopup="menu" :title="tr('new_graph')" :aria-label="tr('new_graph')"><i class="material-icons">add</i></button>
                        </div>
                        <div v-if="graph" class="vsg-toolbar-group vsg-toolbar-compile">
                            <button class="button confirm vsg-primary-action" :disabled="runtime.compileState === 'compiling'" @click="compile"><i class="material-icons" aria-hidden="true">memory</i><span>{{ tr('compile') }}</span></button>
                            <button v-if="graph.settings.graphKind === 'material'" class="button vsg-apply-action" @click="openApplyMenu" aria-haspopup="menu" :title="tr('apply')" :aria-label="tr('apply')"><i class="material-icons">publish</i><span>{{ tr('apply') }}</span><i class="fas fa-caret-down lf-menu-caret vsg-chevron" aria-hidden="true"></i></button>
                        </div>
                        <span class="vsg-toolbar-spacer"></span>
                        <div v-if="graph" class="vsg-toolbar-group vsg-toolbar-view">
                            <button class="tool vsg-tool-button" @click="openEditMenu" aria-haspopup="menu" :title="tr('graph_edit')" :aria-label="tr('graph_edit')"><i class="material-icons">tune</i></button>
                            <button class="tool vsg-tool-button" :class="{active: graph.settings.spaceNodes}" @click="toggleNodeSpacing"
                            :aria-pressed="String(!!graph.settings.spaceNodes)" :aria-busy="String(spacingBusy)" :title="tr('space_nodes')" :aria-label="tr('space_nodes')"><i class="material-icons">space_dashboard</i></button>
                        <button class="tool vsg-tool-button" @click="frameAll" :title="tr('fit_graph')" :aria-label="tr('fit_graph')"><i class="material-icons">fit_screen</i></button>
                            <button class="tool vsg-tool-button" @click="openViewMenu" aria-haspopup="menu" :title="tr('graph_view')" :aria-label="tr('graph_view')"><i class="material-icons">more_horiz</i></button>
                        </div>
                    </div>
                    <div v-if="!graph" class="vsg-empty-state">
                        <vsg-graph-mark></vsg-graph-mark>
                        <h2>{{ tr('empty_title') }}</h2>
                        <p>{{ tr('empty_body') }}</p>
                        <div class="vsg-start-actions">
                            <button class="button confirm" @click="openPresetMenu" aria-haspopup="menu"><i class="material-icons" aria-hidden="true">add</i>{{ tr('new_graph') }}</button>
                            <button class="button vsg-empty-import" @click="importGraph"><i class="material-icons" aria-hidden="true">file_open</i>{{ tr('import_graph') }}</button>
                        </div>
                    </div>
                    <div v-else ref="viewport" class="vsg-graph-viewport" :class="{'is-panning': !!panState}" tabindex="0" role="region" :aria-label="tr('title')" aria-describedby="vsg_keyboard_instructions"
                        @mousedown="beginPan" @touchstart="beginPan" @wheel="zoomGraph" @contextmenu="openCanvasMenu"
                        @dragover="dragLibraryOver" @dragleave="leaveLibraryDrag" @drop="dropLibraryNode">
                        <p id="vsg_keyboard_instructions" class="vsg-sr-only">{{ tr('keyboard_help') }} {{ tr('move_node_help') }} {{ tr('box_select_help') }}</p>
                        <vsg-graph-grid :viewport="graph.viewport" :grid-size="graph.settings.gridSize"></vsg-graph-grid>
                        <vsg-graph-world :viewport="graph.viewport">
                            <div v-for="entry in groupEntries()" :key="entry.group.id" class="vsg-node-group" :data-group-id="entry.group.id" :style="{left: entry.bounds.x + 'px', top: entry.bounds.y + 'px', width: entry.bounds.width + 'px', height: entry.bounds.height + 'px'}">
                                <div class="vsg-node-group-title" @mousedown="beginGroupDrag(entry.group, $event)"><i class="material-icons">folder_open</i><span>{{ entry.group.title }}</span></div>
                            </div>
                            <svg class="vsg-connections" aria-hidden="true">
                                <path v-for="edge in visibleEdges" :key="edge.id" class="vsg-connection-hit" :data-edge-id="edge.id" :d="connectionPath(edge)" @click="selectEdge(edge, $event)" @contextmenu="openEdgeMenu(edge, $event)"></path>
                                <path v-for="edge in visibleEdges" :key="edge.id + '-line'" class="vsg-connection" :data-edge-id="edge.id" :class="{selected: runtime.selectedEdgeId === edge.id}" :d="connectionPath(edge)" :stroke="edgeColor(edge)"></path>
                                <text v-for="edge in visibleEdges" v-if="runtime.selectedEdgeId === edge.id" :key="edge.id + '-label'" class="vsg-connection-label" :x="edgeLabelPoint(edge).x" :y="edgeLabelPoint(edge).y">{{ edgeTypeLabel(edge) }}</text>
                                <path v-if="connectionDraft" class="vsg-connection vsg-connection-draft" :d="draftPath()" :stroke="portColor(connectionDraft)"></path>
                            </svg>
                            <article v-for="node in graph.nodes" :key="node.id" class="vsg-node" :class="{selected: runtime.selectedNodeIds.includes(node.id), output: node.type.endsWith('_output'), 'is-folded': node.collapsed}"
                                :style="{left: node.x + 'px', top: node.y + 'px', width: nodeWidth(node) + 'px', '--vsg-fold-h': (node.collapsed ? nodeLayouts.get(node.id).height : 0) + 'px', '--node-color': nodeDefinition(node).color}"
                                :data-node-id="node.id" :tabindex="nodeTabIndex(node)" role="group" :aria-label="nodeMetaLabel(node) ? nodeTitle(node) + ', ' + nodeMetaLabel(node) : nodeTitle(node)"
                                @focus="selectNode(node, $event)" @keydown="handleNodeKey(node, $event)" @keydown.enter.self.stop="selectNode(node, $event)" @mousedown="beginNodeDrag(node, $event)" @click.stop @contextmenu="openNodeMenu(node, $event)">
                                <div class="vsg-node-header" :class="{'has-fold': canFoldNode(node)}">
                                    <span class="vsg-node-icon" aria-hidden="true"><i class="material-icons">{{ nodeDefinition(node).icon }}</i></span>
                                    <span class="vsg-node-title" :title="nodeTitle(node)">{{ nodeTitle(node) }}</span>
                                    <button v-if="canFoldNode(node)" type="button" class="vsg-node-fold" :aria-expanded="String(!node.collapsed)"
                                        :aria-controls="'vsg-node-ports-'+node.id" :title="tr(node.collapsed?'expand_node':'fold_node')"
                                        :aria-label="tr(node.collapsed?'expand_node':'fold_node')+' '+nodeTitle(node)"
                                        @mousedown.stop @click.stop="toggleNodeFold(node)" @keydown.stop>
                                        <svg class="vsg-fold-caret" viewBox="0 0 12 12" width="12" height="12"
                                            focusable="false" aria-hidden="true"><path d="M4 2.5 7.5 6 4 9.5"></path></svg>
                                    </button>
                                </div>
                                <div v-if="nodeShowsMeta(node)" class="vsg-node-meta">
                                    <span v-if="nodeMetaLabel(node)">{{ nodeMetaLabel(node) }}</span>
                                    <vsg-advanced-color v-if="parameterControlKind(node) === 'color'" :value="node.data.hex || '#ffffff'" :label="nodeTitle(node)"
                                        @begin="beginParameterColorEdit(node)" @input="previewParameterColor(node, $event)" @commit="finishParameterColorEdit(node, $event)"></vsg-advanced-color>
                                    <vsg-field v-else-if="parameterControlKind(node) === 'float'" class="vsg-node-number-control" :control="parameterSlider(node)" :value="node.data.value" @commit="setParameterNumber(node, $event)" @mousedown.native.stop></vsg-field>
                                    <vsg-field v-else-if="parameterControlKind(node) === 'bool'" class="vsg-node-bool-control" :control="graphCheckbox(nodeTitle(node), true)" :value="node.data.value" @commit="setParameterBoolean(node, $event)" @mousedown.native.stop></vsg-field>
                                    <code v-else-if="nodeSummary(node)">{{ nodeSummary(node) }}</code>
                                </div>
                                <button v-if="node.collapsed && inputPorts(node).length" type="button" class="vsg-fold-port-summary input"
                                    :aria-label="tr('expand_node')+' • '+inputPorts(node).length+' · '+nodeTitle(node)"
                                    :title="tr('expand_node')+' · '+nodeTitle(node)" @mousedown.stop @keydown.stop @click.stop="toggleNodeFold(node)"></button>
                                <button v-if="node.collapsed && outputPorts(node).length" type="button" class="vsg-fold-port-summary output"
                                    :aria-label="tr('expand_node')+' • '+outputPorts(node).length+' · '+nodeTitle(node)"
                                    :title="tr('expand_node')+' · '+nodeTitle(node)" @mousedown.stop @keydown.stop @click.stop="toggleNodeFold(node)"></button>
                                <div class="vsg-node-body" :id="'vsg-node-ports-'+node.id">
                                    <div v-for="(row, index) in nodeRows(node)" :key="index" class="vsg-port-row" :class="{'has-vector': row.vector, 'has-scalar': showInlineScalar(node,row.input)}">
                                        <div class="vsg-port-side vsg-port-side-input">
                                            <button v-if="row.input" class="vsg-port vsg-port-input" :class="{connected: isInputConnected(node.id, row.input.id)}"
                                                :style="{'--port-color': portColor(row.input), ...foldPinStyle(node,row.input,'input')}" :data-node-id="node.id" :data-port-id="row.input.id" :title="row.input.name + ' (' + row.input.type + ')'"
                                                :aria-label="tr('connect_to') + ' ' + row.input.name" @click.stop="finishKeyboardConnection(node, row.input, $event)"
                                                @mousedown="beginInputRewire(node, row.input, $event)"
                                                @dblclick.stop.prevent="disconnectPort(node, row.input, 'input')" @contextmenu="openPortMenu(node, row.input, 'input', $event)"></button>
                                            <span v-if="row.input" class="vsg-port-label" :title="row.input.name">{{ row.input.name }}</span>
                                        </div>
                                        <vsg-field v-if="showInlineScalar(node,row.input) && row.input.type === 'bool'" class="vsg-inline-input vsg-node-bool-control"
                                            :control="graphCheckbox(row.input.name, true)" :value="getInputText(node, row.input) === 'true'" @commit="setInputText(node, row.input, $event)" @mousedown.native.stop></vsg-field>
                                        <vsg-compact-text v-else-if="showInlineScalar(node,row.input)" class="vsg-inline-input"
                                            :value="getInputText(node, row.input)" @commit="setInputText(node, row.input, $event)" @mousedown.native.stop :label="row.input.name"></vsg-compact-text>
                                        <vsg-field v-if="row.vector" class="vsg-inline-vector" :control="vectorControl(node,row.input)"
                                            :value="vectorValue(node,row.input)" @commit="commitInputVector(node,row.input,$event)" @mousedown.native.stop></vsg-field>
                                        <div class="vsg-port-side vsg-port-side-output">
                                            <span v-if="row.output" class="vsg-port-label" :title="row.output.name">{{ row.output.name }}</span>
                                            <button v-if="row.output" class="vsg-port vsg-port-output" :style="{'--port-color': portColor(row.output), ...foldPinStyle(node,row.output,'output')}" :data-node-id="node.id" :data-port-id="row.output.id"
                                                :title="row.output.name + ' (' + row.output.type + ')'" :aria-label="tr('connect_from') + ' ' + row.output.name"
                                                @keydown.enter="beginKeyboardConnection(node, row.output, $event)" @keydown.space="beginKeyboardConnection(node, row.output, $event)" @mousedown="beginConnection(node, row.output, $event)"
                                                @dblclick.stop.prevent="disconnectPort(node, row.output, 'output')" @contextmenu="openPortMenu(node, row.output, 'output', $event)"></button>
                                        </div>
                                    </div>
                                </div>
                                <span class="vsg-node-resize" :title="tr('resize_node')" @mousedown.stop="beginNodeResize(node, $event)"></span>
                            </article>
                        </vsg-graph-world>
                    </div>
                    <footer v-if="graph" class="vsg-statusbar">
                        <div class="vsg-statusbar-group">
                            <span class="vsg-build-state" :class="'is-' + runtime.compileState" role="status" aria-live="polite" :title="runtime.compileMessage || tr(runtime.compileState)">
                                <i class="material-icons" aria-hidden="true">{{ runtime.compileState === 'compiled' ? 'check_circle' : runtime.compileState === 'error' ? 'error' : 'memory' }}</i>{{ tr(runtime.compileState) }}
                            </span>
                            <span v-if="runtime.lastCompileDuration" class="vsg-build-time">{{ runtime.lastCompileDuration }} ms</span>
                        </div>
                        <div class="vsg-statusbar-group vsg-statusbar-tools">
                            <button v-if="runtime.diagnostics.length" class="tool vsg-tool-button vsg-diagnostics-link" @click="openDiagnostics" :title="tr('diagnostics')" :aria-label="tr('diagnostics') + ' (' + runtime.diagnostics.length + ')'"><i class="material-icons">{{ runtime.diagnostics.some(message => message.severity === 'error') ? 'error_outline' : 'warning_amber' }}</i><span>{{ runtime.diagnostics.length }}</span></button>
                            <vsg-zoom-readout :viewport="graph.viewport" @open="openViewMenu"></vsg-zoom-readout>
                        </div>
                    </footer>
                </div>`
        };
    }

    function createNodeLibraryComponent() {
        return {
            name: 'visual-shader-graph-library',
            components: { VsgField: createGraphFieldComponent() },
            data() {
                return { runtime: Runtime, query: '', openCategories: {}, resourcesOpen: false, subgraphsOpen: true };
            },
            computed: {
                searching() { return !!this.query.trim(); },
                isSubgraph() { return this.runtime.activeGraph?.settings?.graphKind === 'subgraph'; },
                subgraphs() {
                    const query = this.query.trim().toLowerCase();
                    return Runtime.getAvailableSubgraphs().filter(graph => graph.name.toLowerCase().includes(query));
                },
                resources() {
                    const staticEntries = [
                        ['UV', 'uv', 'vec2', 'texture'], ['Normalized Face UV', 'normalized_face_uv', 'vec2', 'crop_free'],
                        ['Face Size', 'face_size', 'vec2', 'straighten'], ['Global Face Size', 'global_face_size', 'vec2', 'aspect_ratio'],
                        ['UV Size', 'uv_size', 'vec2', 'photo_size_select_small'], ['Normalized UV Size', 'normalized_uv_size', 'vec2', 'percent'],
                        ['AutoTile State', 'auto_tile_state', 'float', 'grid_view'], ['Texture Size', 'texture_size', 'vec2', 'texture'],
                        ['World Position', 'world_position', 'vec3', 'language'], ['World Normal', 'world_normal', 'vec3', 'explore'],
                        ['View Direction', 'view_direction', 'vec3', 'visibility'], ['Camera Position', 'camera_position', 'vec3', 'videocam'],
                        ['Time', 'time', 'float', 'schedule'], ['Screen UV', 'screen_uv', 'vec2', 'crop_free'],
                        ['Screen Size', 'screen_size', 'vec2', 'monitor'], ['Screen Texel Size', 'screen_texel_size', 'vec2', 'grid_4x4'],
                        ['Scene Color', 'scene_color', 'vec4', 'image'], ['Scene Depth', 'scene_depth', 'float', 'layers'],
                        ['Scene View Position', 'scene_view_position', 'vec3', 'view_in_ar'], ['Scene World Position', 'scene_world_position', 'vec3', 'public']
                    ].map(([title, nodeType, type, icon]) => ({ key: `builtin:${nodeType}`, title, nodeType, type, icon, data: {} }));
                    const uniforms = new Map();
                    Object.values(window.MaterialManager?.materials || {}).forEach(material => Object.entries(material?.uniforms || {}).forEach(([name, definition]) => {
                        if (uniforms.has(name) || name.startsWith('uVSGGraph')) return;
                        const type = uniformPortType(definition);
                        if (!type) return;
                        uniforms.set(name, { key: `uniform:${name}`, title: definition.label || name, subtitle: name, nodeType: 'uniform_reference', type, icon: 'tune', data: { name, uniformType: type, value: serializeUniformValue(definition.value), expose: false } });
                    }));
                    return staticEntries.concat(Array.from(uniforms.values()).sort((a, b) => a.title.localeCompare(b.title)));
                },
                filteredResources() {
                    const query = this.query.trim().toLowerCase();
                    return this.resources.filter(entry => !query || `${entry.title} ${entry.subtitle || ''} ${entry.type}`.toLowerCase().includes(query));
                },
                categories() {
                    const query = this.query.trim().toLowerCase();
                    return Object.entries(CATEGORY_META).map(([id, meta]) => {
                        const nodes = Object.entries(NODE_DEFINITIONS)
                            .filter(([type, definition]) => definition.category === id)
                            .filter(([type]) => this.isSubgraph ? !['vertex_output', 'surface_output', 'preset_output', 'subgraph_instance'].includes(type) : !['subgraph_input', 'subgraph_output', 'subgraph_instance'].includes(type))
                            .filter(([, definition]) => !query || `${definition.title} ${id}`.toLowerCase().includes(query))
                            .map(([type, definition]) => ({ type, definition }));
                        return { id, meta, nodes };
                    }).filter(category => category.nodes.length);
                },
                exactPresets() { return Object.entries(PRESET_DEFINITIONS).filter(([, preset]) => preset.family === 'exact'); },
                nativePresets() { return Object.entries(PRESET_DEFINITIONS).filter(([, preset]) => preset.family === 'native'); },
                featuredPresets() {
                    return ['exact_lightflow', 'exact_pbr', 'unlit_texture', 'stage_io_demo', 'toon_surface', 'hologram']
                        .map(id => [id, PRESET_DEFINITIONS[id]])
                        .filter(entry => !!entry[1]);
                },
                recentNodes() {
                    const graph = this.runtime.activeGraph;
                    const seen = new Set();
                    const nodes = (graph?.nodes || []).slice().reverse().filter(node => {
                        if (['surface_output', 'preset_output', 'vertex_output', 'subgraph_input', 'subgraph_output', 'subgraph_instance'].includes(node.type) || seen.has(node.type)) return false;
                        seen.add(node.type);
                        return true;
                    }).slice(0, 5).map(node => ({
                        type: node.type,
                        title: getNodeDisplayTitle(node),
                        definition: getNodeDefinition(node.type),
                        portType: getNodeOutputPorts(node)[0]?.type || 'any'
                    }));
                    if (nodes.length) return nodes;
                    return ['float_parameter', 'color_parameter', 'multiply', 'project_texture', 'reroute'].map(type => ({
                        type,
                        title: getNodeDefinition(type)?.title || type,
                        definition: getNodeDefinition(type),
                        portType: getNodeOutputPorts(createNode(type, 0, 0))[0]?.type || 'any'
                    }));
                }
            },
            methods: {
                tr,
                getPortTypeColor,
                typeLabel(type) { return TYPE_META[type]?.label || type; },
                categoryOpen(id) { return this.searching || this.openCategories[id] === true; },
                updateFolder(event, key) {
                    if (this.searching) return;
                    const open = event.currentTarget.open;
                    if (key === 'resources') this.resourcesOpen = open;
                    else if (key === 'subgraphs') this.subgraphsOpen = open;
                    else this.$set(this.openCategories, key, open);
                },
                insertionPoint() {
                    const graph = Runtime.activeGraph;
                    for (const view of Runtime.views) {
                        if (view === this) continue;
                        const center = view.insertionPoint?.();
                        if (!center) continue;
                        return center;
                    }
                    return { x: 180 + (graph?.nodes.length || 0) * 24, y: 180 };
                },
                placeNode(create) {
                    if (!Runtime.activeGraph) return;
                    const { x, y } = this.insertionPoint();
                    const node = create(x, y);
                    if (node) Runtime.focusNode(node.id, { preserveZoom: true, focus: false });
                },
                beginLibraryDrag: beginGraphLibraryDrag,
                endLibraryDrag: clearGraphLibraryDrag,
                addNode(type) {
                    this.placeNode((x, y) => Runtime.addNode(type, x, y, {}, true));
                },
                addResource(entry) {
                    this.placeNode((x, y) => Runtime.addNode(entry.nodeType, x, y, entry.data || {}, true));
                },
                addSubgraph(entry) {
                    this.placeNode((x, y) => Runtime.createSubgraphInstance(entry.id, x, y, true));
                },
                addFirstMatch(event) {
                    if (!this.searching || event.isComposing) return;
                    this.$el.querySelector('.vsg-library-item, .vsg-resource-item, .vsg-subgraph-entry')?.click();
                },
                searchControl() {
                    return { type: 'panel_search', query_only: true, placeholder: tr('search_nodes'), onSubmit: this.addFirstMatch };
                },
                newSubgraph() { Runtime.createSubgraph(); },
                createPreset(id) { Runtime.createFromPreset(id); },
                openAllPresets(event) { showPresetMenu(event.currentTarget); }
            },
            mounted() { Runtime.registerView(this); },
            beforeDestroy() { Runtime.unregisterView(this); },
            template: `
                <div class="vsg-library lf-controls" :class="{'vsg-library-searching': searching}">
                    <vsg-field v-if="runtime.activeGraph" class="vsg-library-search" :control="searchControl()" :value="query" @commit="query = $event"></vsg-field>
                    <section v-if="runtime.activeGraph && !searching" class="vsg-library-section vsg-recent-section">
                        <h3>{{ tr('quick_add') }}</h3>
                        <button v-for="entry in recentNodes" :key="entry.type" class="vsg-recent-item" draggable="true" @dragstart="beginLibraryDrag($event,{type:entry.type})" @dragend="endLibraryDrag" @click="addNode(entry.type)" :title="entry.definition.title">
                            <span class="vsg-type-dot" :style="{borderColor: getPortTypeColor(entry.portType)}"></span>
                            <span>{{ entry.title }}</span>
                            <small>{{ typeLabel(entry.portType) }}</small>
                        </button>
                    </section>
                    <section v-if="runtime.activeGraph" class="vsg-library-section vsg-library-folders">
                        <details v-for="category in categories" :key="category.id" class="lf-native-disclosure vsg-library-folder"
                            :data-folder="category.id" :open="categoryOpen(category.id)" @toggle="updateFolder($event, category.id)">
                            <summary v-show="!searching">
                                <i class="material-icons vsg-folder-caret" aria-hidden="true">chevron_right</i>
                                <i class="material-icons vsg-folder-icon" aria-hidden="true">{{ category.meta.icon }}</i>
                                <span class="lf-subsection-title">{{ category.meta.label }}</span>
                                <small>{{ category.nodes.length }}</small>
                            </summary>
                            <div class="vsg-library-folder-items">
                                <button v-for="entry in category.nodes" :key="entry.type" class="vsg-library-item" draggable="true" @dragstart="beginLibraryDrag($event,{type:entry.type})" @dragend="endLibraryDrag" @click="addNode(entry.type)" :title="entry.definition.title">
                                    <i class="material-icons" :style="{color: entry.definition.color}">{{ entry.definition.icon }}</i>
                                    <span>{{ entry.definition.title }}</span>
                                    <i class="material-icons vsg-add-indicator">add</i>
                                </button>
                            </div>
                        </details>
                        <details v-if="filteredResources.length" class="lf-native-disclosure vsg-library-folder vsg-resource-section"
                            data-folder="resources" :open="searching || resourcesOpen" @toggle="updateFolder($event, 'resources')">
                            <summary v-show="!searching">
                                <i class="material-icons vsg-folder-caret" aria-hidden="true">chevron_right</i>
                                <i class="material-icons vsg-folder-icon" aria-hidden="true">inventory_2</i>
                                <span class="lf-subsection-title">{{ tr('resources') }}</span>
                            </summary>
                            <div class="vsg-library-folder-items">
                                <h3 v-if="searching">{{ tr('resource_matches') }}</h3>
                                <button v-for="entry in filteredResources.slice(0, searching ? 80 : 24)" :key="entry.key" class="vsg-resource-item" draggable="true" @dragstart="beginLibraryDrag($event,{type:entry.nodeType,data:entry.data})" @dragend="endLibraryDrag" @click="addResource(entry)" :title="entry.subtitle || entry.title">
                                    <i class="material-icons">{{ entry.icon }}</i><span><strong>{{ entry.title }}</strong><small v-if="entry.subtitle">{{ entry.subtitle }}</small></span><span class="vsg-type-chip" :style="{borderColor: getPortTypeColor(entry.type)}">{{ typeLabel(entry.type) }}</span>
                                </button>
                            </div>
                        </details>
                        <details v-if="!searching || subgraphs.length" class="lf-native-disclosure vsg-library-folder vsg-subgraph-section"
                            data-folder="subgraphs" :open="searching || subgraphsOpen" @toggle="updateFolder($event, 'subgraphs')">
                            <summary v-show="!searching">
                                <i class="material-icons vsg-folder-caret" aria-hidden="true">chevron_right</i>
                                <i class="material-icons vsg-folder-icon" aria-hidden="true">account_tree</i>
                                <span class="lf-subsection-title">{{ tr('subgraphs') }}</span>
                                <small v-if="subgraphs.length">{{ subgraphs.length }}</small>
                            </summary>
                            <div class="vsg-library-folder-items">
                                <h3 v-if="searching">{{ tr('subgraphs') }}</h3>
                                <button v-for="entry in subgraphs" :key="entry.id" class="vsg-preset-button vsg-subgraph-entry" draggable="true" @dragstart="beginLibraryDrag($event,{subgraphId:entry.id})" @dragend="endLibraryDrag" @click="addSubgraph(entry)"><i class="material-icons">account_tree</i><span>{{ entry.name }}</span><i class="material-icons vsg-add-indicator">add</i></button>
                                <button v-if="!searching" class="vsg-library-more" @click="newSubgraph"><span>{{ tr('create_subgraph') }}</span><i class="material-icons">add</i></button>
                            </div>
                        </details>
                    </section>
                    <p v-if="runtime.activeGraph && searching && !categories.length && !filteredResources.length && !subgraphs.length" class="vsg-inspector-empty" role="status">{{ tr('no_node_matches') }}</p>
                    <p v-if="!runtime.activeGraph" role="status" class="vsg-panel-empty-note">{{ tr('empty_library') }}</p>
                </div>`
        };
    }

    function uniformPortType(definition) {
        if (!definition) return 'float';
        if (definition.is_color || definition.type === 'color') return 'color';
        if (['bool', 'float', 'vec2', 'vec3', 'vec4'].includes(definition.type)) return definition.type;
        if (definition.type === 'int') return 'float';
        return null;
    }

    // Keep port and GLSL identifiers stable: translate presentation only.
    const INSPECTOR_ES = {
        'Position Mode': 'Posición', 'Lighting Model': 'Iluminación', 'Double Sided': 'Doble cara',
        'Write Depth': 'Escribir profundidad', 'Base Material': 'Material base', 'Parameter Name': 'Nombre del parámetro',
        'Texture': 'Textura', 'Expose in Material': 'Mostrar en el material', 'Default Value': 'Valor inicial',
        'Minimum': 'Mínimo', 'Maximum': 'Máximo', 'Step': 'Paso', 'Default Color': 'Color inicial',
        'Default Vector': 'Vector inicial', 'Channel': 'Canal', 'Attribute Name': 'Nombre del atributo',
        'Attribute Type': 'Tipo de atributo', 'Varying Name': 'Nombre del varying', 'Value Type': 'Tipo de valor',
        'Uniform Name': 'Nombre del uniform', 'Uniform Type': 'Tipo de uniform', 'Depth Mode': 'Profundidad',
        'AutoTile Mode': 'Modo AutoTile', 'Port Name': 'Nombre del puerto', 'Type': 'Tipo',
        'Shader Scope': 'Etapa del shader', 'Global GLSL': 'GLSL global', 'Output Type': 'Tipo de salida',
        'GLSL Expression': 'Expresión GLSL', 'Absolute Object Position': 'Posición absoluta del objeto',
        'Offset From Geometry': 'Desplazar desde la geometría', 'Unlit': 'Sin iluminación',
        'Boolean': 'Booleano', 'Integer': 'Entero', 'Raw 0–1': 'Sin procesar 0–1',
        'Linear 0–1': 'Lineal 0–1', 'Eye Distance': 'Distancia a la cámara',
        'Force AutoTile': 'Forzar AutoTile', 'Use Geometry State': 'Usar estado de la geometría',
        'Manual Tiling Only': 'Solo mosaico manual', 'Texture 2D': 'Textura 2D',
        'Vertex + Fragment': 'Vértice y fragmento', 'Vertex Only': 'Solo vértice', 'Fragment Only': 'Solo fragmento'
    };
    function inspectorField(field) {
        const options = field.options && Object.fromEntries(Object.entries(field.options)
            .map(([value, label]) => [value, INSPECTOR_ES[label] || label]));
        return { ...field, label: INSPECTOR_ES[field.label] || field.label, options };
    }

    const VsgDiagnosticFolder = {
        props: ['messages','titleFor','showAll'],
        methods: {
            tr,
            severityIcon(message) {
                if (message.severity === 'error') return 'error_outline';
                if (message.severity === 'warning') return 'warning_amber';
                return 'info_outline';
            },
        },
        template: `
            <details class="lf-native-disclosure lf-panel-disclosure vsg-diagnostic-folder" open>
                <summary>
                    <i class="material-icons" aria-hidden="true">fact_check</i>
                    <span class="lf-subsection-title">{{ tr('diagnostics') }}</span>
                    <small>{{ messages.length }}</small>
                    <i class="material-icons vsg-folder-caret" aria-hidden="true">chevron_right</i>
                </summary>
                <div v-if="!messages.length" class="vsg-diagnostic-good">
                    <i class="material-icons" aria-hidden="true">check_circle</i><span>{{ tr('no_diagnostics') }}</span>
                </div>
                <ul v-else class="vsg-diagnostic-rows">
                    <li v-for="(message,index) in messages" :key="index" class="vsg-diagnostic-row" :class="'is-' + message.severity">
                        <i class="material-icons vsg-diagnostic-severity" aria-hidden="true">{{ severityIcon(message) }}</i>
                        <div class="vsg-diagnostic-copy">
                            <strong>{{ titleFor(message) }}</strong><span>{{ message.message }}</span>
                            <button v-if="message.nodeId || message.edgeId" type="button" class="vsg-diagnostic-action"
                                @click="$emit('locate',message)">
                                <i class="material-icons" aria-hidden="true">filter_center_focus</i>
                                <span>{{ tr(message.nodeId ? 'center_node' : 'focus_connection') }}</span>
                            </button>
                        </div>
                    </li>
                </ul>
                <button v-if="showAll" type="button" class="vsg-diagnostic-action vsg-diagnostic-view-all" @click="$emit('all')">
                    <span>{{ tr('view_all_diagnostics') }}</span><i class="material-icons" aria-hidden="true">chevron_right</i>
                </button>
            </details>
        `
    };

    function createGraphInspectorComponent() {
        return {
            name: 'visual-shader-graph-inspector',
            components: { VsgDiagnosticFolder,
                VsgGraphMark,
                VsgAdvancedColor: createAdvancedColorControlComponent(),
                VsgCompactText: createGraphCompactTextComponent(),
                VsgField: createGraphFieldComponent()
            },
            data() {
                return { runtime: Runtime, uniformToAdd: '', activeTab: 'graph', panelId: makeId('vsg_inspector'), tabIds: {} };
            },
            computed: {
                sharedTabs() { return !!(window.LightManagerUI?.formDesign?.tabs && FormElement.types.tab_select); },
                graph() { return this.runtime.activeGraph; },
                node() { return this.runtime.selectedNodes[0] || null; },
                definition() { return this.node ? getNodeDefinition(this.node.type) : null; },
                inspectorFields() {
                    const fields = this.definition?.properties || [];
                    return isSpanish() ? fields.map(inspectorField) : fields;
                },
                editableInputs() {
                    if (!this.node) return [];
                    const connected = new Set(this.graph.edges.filter(edge => edge.to.node === this.node.id).map(edge => edge.to.port));
                    return getNodeInputPorts(this.node, window.MaterialManager?.materials).filter(port => !connected.has(port.id));
                },
                nodeTitle() { return getNodeDisplayTitle(this.node); },
                nodeTypeLabel() { return getNodeTypeLabel(this.node); },
                selectedDiagnostics() {
                    if (!this.node) return [];
                    return this.runtime.diagnostics.filter(message => message.nodeId === this.node.id);
                },
                nodeConnections() {
                    if (!this.node) return [];
                    const nodes = new Map(this.graph.nodes.map(node => [node.id, node]));
                    return this.graph.edges.filter(edge => edge.from.node === this.node.id || edge.to.node === this.node.id).map(edge => {
                        const source = nodes.get(edge.from.node);
                        const target = nodes.get(edge.to.node);
                        const output = getNodeOutputPorts(source).find(port => port.id === edge.from.port)?.name || edge.from.port;
                        const input = getNodeInputPorts(target, window.MaterialManager?.materials).find(port => port.id === edge.to.port)?.name || edge.to.port;
                        return { id: edge.id, from: `${getNodeDisplayTitle(source)} · ${output}`, to: `${getNodeDisplayTitle(target)} · ${input}`,
                            removablePort: this.node.type === 'preset_output' && edge.to.node === this.node.id && edge.to.port.startsWith('uniform:')
                                ? { id: edge.to.port, name: input } : null };
                    });
                },
                materialOptions() {
                    return Object.values(window.MaterialManager?.materials || {}).map(material => ({ id: material.id, name: material.name || material.id })).sort((a, b) => a.name.localeCompare(b.name));
                },
                availableUniforms() {
                    if (this.node?.type !== 'preset_output') return [];
                    const base = window.MaterialManager?.materials?.[this.node.data.baseMaterialId];
                    const used = new Set((this.node.data.uniformPorts || []).map(entry => entry.name));
                    return Object.entries(base?.uniforms || {}).map(([name, definition]) => ({
                        name,
                        type: uniformPortType(definition),
                        definition,
                        label: definition.label || name
                    })).filter(entry => entry.type && !used.has(entry.name) && entry.definition.expose !== false);
                }
            },
            watch: {
                activeTab(tab) { this._tabs?.setValue(tab); },
                availableUniforms(options) {
                    if (this.uniformToAdd && !options.some(entry => entry.name === this.uniformToAdd)) this.uniformToAdd = '';
                },
                node(next, previous) {
                    if (next?.id !== previous?.id) this.uniformToAdd = '';
                },
                'runtime.selectedNodeIds': {
                    deep: true,
                    handler(ids) {
                        if (ids?.length && this.activeTab !== 'diagnostics') this.activeTab = 'node';
                    }
                }
            },
            methods: {
                tr,
                getPortTypeColor,
                setTab(tab) { this.activeTab = tab; },
                mountTabs() {
                    if (!this.sharedTabs || !this.$refs.tabs) return;
                    const TabSelect = FormElement.types.tab_select;
                    const control = new TabSelect(this.panelId, window.LightManagerUI.formDesign.tabs({
                        presentation: 'connected', dock: false, label: tr('inspector'), value: this.activeTab,
                        options: {
                            graph: { name: tr('graph'), icon: 'account_tree' },
                            node: { name: tr('node'), icon: 'tune' },
                            diagnostics: { name: tr('diagnostics'), icon: 'fact_check' }
                        }
                    }), { updateValues: () => this.setTab(control.getValue()) });
                    control.build(this.$refs.tabs);
                    control.setup();
                    this._tabs = control;
                    const ids = {};
                    for (const [key, button] of Object.entries(control.button_nodes)) {
                        button.setAttribute('aria-controls', `${this.panelId}_${key}`);
                        ids[key] = button.id;
                    }
                    this.tabIds = ids;
                },
                syncTabLabels() {
                    if (!this._tabs) return;
                    this._tabs.node.setAttribute('aria-label', tr('inspector'));
                    for (const [key, button] of Object.entries(this._tabs.button_nodes)) {
                        const label = tr(key);
                        if (button.title === label) continue;
                        button.title = label;
                        button.setAttribute('aria-label', label);
                        button.querySelector('.horizontal_select_label').textContent = label;
                    }
                },
                diagnosticTitle(message) {
                    const node = message.nodeId && this.graph?.nodes.find(entry => entry.id === message.nodeId);
                    return node ? getNodeDisplayTitle(node) : tr(message.severity || 'warning');
                },
                graphSelect,
                graphCheckbox,
                graphNumber,
                graphPortControl,
                alphaControl() {
                    return graphSelect(tr('alpha_mode'), Object.fromEntries(['opaque', 'cutout', 'blend', 'additive'].map(mode => [mode, tr('alpha_' + mode)])));
                },
                tabControl() {
                    return graphSelect(tr('inspector'), Object.fromEntries(['graph', 'node', 'diagnostics'].map(tab => [tab, tr(tab)])));
                },
                uniformControl() {
                    const label = tr('add_uniform_port');
                    return graphSelect(label, Object.fromEntries([['vsg:none', label], ...this.availableUniforms.map(entry => [
                        entry.name, `${entry.label} (${entry.type})`
                    ])]), true);
                },
                fieldValue(field) { return this.node?.data?.[field.key]; },
                nodeControl(field) {
                    const { label, type } = field;
                    if (type === 'checkbox') return graphCheckbox(label);
                    if (type === 'texture') return graphTexture(label);
                    if (type === 'select') return graphSelect(label, field.options, Object.keys(field.options).length > 6);
                    if (type === 'material') {
                        const options = Object.fromEntries(this.materialOptions.map(entry => [entry.id, entry.name]));
                        const current = this.fieldValue(field);
                        if (current && !Object.hasOwn(options, current)) options[current] = current;
                        return graphSelect(label, options, true);
                    }
                    if (type === 'textarea') return { type: 'code_editor', label, language: 'glsl', height: 180 };
                    if (/^vec[234]$/.test(type)) {
                        return { type: 'custom_vector', dimensions: Number(type[3]), label, accessible_label: label, default: this.definition.defaults[field.key] };
                    }
                    if (this.node.type === 'float_parameter' && field.key === 'value') {
                        const { min, max, step } = this.node.data;
                        return this.inspectorNumber(graphNumber(label, Math.min(min, max), Math.max(min, max), Math.max(0.0001, step), true), label, this.definition.defaults[field.key]);
                    }
                    return this.inspectorNumber(graphNumber(label, 0, 1, 0.01, true), label, this.definition.defaults[field.key]);
                },
                inspectorNumber(control, label, initialValue) {
                    return { ...control, label, collapse_empty_reset: true,
                        ...(Number.isFinite(initialValue) ? { reset_value: initialValue } : {}) };
                },
                inputType(port) { return port.type === 'any' ? literalValueType(this.inputValue(port)) : port.type; },
                inputControl(port) {
                    const control = graphPortControl(port, this.inputValue(port));
                    if (control.type === 'combo_slider') return this.inspectorNumber(control, port.name, port.default);
                    if (control.type === 'custom_vector') return { ...control, label: port.name };
                    return control;
                },
                updateMaterialId(value) { this.updateGraphSetting('materialId', value); },
                updateGraphSetting(key, value) {
                    if (!this.graph) return;
                    if (key === 'materialId') value = safeIdentifier(value, materialIdForGraph(this.graph));
                    if (key === 'gridSize') value = clampNumber(value, 8, 64, 20);
                    if (this.graph.settings[key] === value) return;
                    const presentationOnly = ['snapToGrid', 'gridSize', 'livePreview'].includes(key);
                    Runtime.runUndo('Edit shader graph settings', () => { this.$set(this.graph.settings, key, value); }, { cause: 'graph_settings', compile: !presentationOnly });
                    if (key === 'livePreview') {
                        Runtime.cancelCompile();
                        if (value && !Runtime.getCompiledMaterial()) Runtime.scheduleCompile('live_preview');
                    }
                },
                updateNodeField(field, value) {
                    if (!this.node) return;
                    if (field.type === 'textarea') value = String(value || '').slice(0, 16384);
                    else if (field.type === 'text') value = String(value || '').slice(0, 96);
                    Runtime.runUndo('Edit shader node', () => {
                        if (field.type === 'nodeTitle') {
                            this.$set(this.node, 'title', String(value || '').slice(0, 96));
                            return;
                        }
                        this.$set(this.node.data, field.key, value);
                        if (field.type === 'color') this.$set(this.node.data, 'value', colorHexToArray(value));
                        if (this.node.type === 'preset_output' && field.key === 'baseMaterialId') {
                            const base = window.MaterialManager?.materials?.[value];
                            this.node.data.uniformPorts = (this.node.data.uniformPorts || []).filter(entry => !!base?.uniforms?.[entry.name]);
                            const allowed = new Set(this.node.data.uniformPorts.map(entry => `uniform:${entry.name}`));
                            for (let index = this.graph.edges.length - 1; index >= 0; index--) {
                                const edge = this.graph.edges[index];
                                if (edge.to.node === this.node.id && !allowed.has(edge.to.port)) this.graph.edges.splice(index, 1);
                            }
                        }
                    }, { cause: 'node_settings' });
                },
                updateNodeColor(field, value) {
                    if (String(this.node?.data?.[field.key] || '').toLowerCase() === String(value || '').toLowerCase()) return;
                    this.updateNodeField(field, value);
                },
                inputValue(port) {
                    const value = this.node.inputValues?.[port.id] !== undefined ? this.node.inputValues[port.id] : port.default;
                    if (port.type === 'texture') return typeof value === 'string' ? value : '';
                    return value;
                },
                updateInput(port, value) {
                    Runtime.runUndo('Edit shader node input', () => {
                        if (!this.node.inputValues) this.$set(this.node, 'inputValues', {});
                        this.$set(this.node.inputValues, port.id, value);
                    }, { cause: 'edit_input' });
                },
                addUniformPort() {
                    if (!this.node || !this.uniformToAdd) return;
                    const entry = this.availableUniforms.find(option => option.name === this.uniformToAdd);
                    if (!entry) return;
                    Runtime.runUndo('Expose preset uniform', () => {
                        if (!Array.isArray(this.node.data.uniformPorts)) this.$set(this.node.data, 'uniformPorts', []);
                        this.node.data.uniformPorts.push({
                            name: entry.name,
                            label: entry.label,
                            type: entry.type,
                            default: serializeUniformValue(entry.definition.value)
                        });
                        if (!this.node.inputValues) this.$set(this.node, 'inputValues', {});
                        this.$set(this.node.inputValues, `uniform:${entry.name}`, serializeUniformValue(entry.definition.value));
                        this.uniformToAdd = '';
                    }, { cause: 'expose_uniform' });
                },
                removeUniformPort(port) {
                    if (!this.node || this.node.type !== 'preset_output') return;
                    Runtime.runUndo('Remove preset uniform', () => {
                        const name = port.id.replace(/^uniform:/, '');
                        const index = this.node.data.uniformPorts.findIndex(entry => entry.name === name);
                        if (index >= 0) this.node.data.uniformPorts.splice(index, 1);
                        for (let edgeIndex = this.graph.edges.length - 1; edgeIndex >= 0; edgeIndex--) {
                            const edge = this.graph.edges[edgeIndex];
                            if (edge.to.node === this.node.id && edge.to.port === port.id) this.graph.edges.splice(edgeIndex, 1);
                        }
                        if (this.node.inputValues) this.$delete(this.node.inputValues, port.id);
                    }, { cause: 'remove_uniform' });
                },
                copyMaterialId() {
                    if (!this.graph) return;
                    const value = this.graph.settings.materialId || materialIdForGraph(this.graph);
                    if (typeof Clipbench !== 'undefined') Clipbench.setText(value);
                    else navigator.clipboard?.writeText?.(value);
                    Blockbench.showQuickMessage(tr('material_id_copied'), 1400);
                },
                selectDiagnostic(message) {
                    if (message.nodeId) {
                        Runtime.focusNode(message.nodeId);
                        this.activeTab = 'node';
                    } else if (message.edgeId) {
                        Runtime.focusEdge(message.edgeId);
                    }
                },
                centerSelectedNode() {
                    if (this.node) Runtime.focusNode(this.node.id);
                },
                openAllDiagnostics(options = {}) {
                    this.activeTab = 'diagnostics';
                    if (options.focus) this.$nextTick(() => (this._tabs?.button_nodes.diagnostics || this.$refs.tabPicker)?.focus());
                },
                editSubgraph() {
                    const target = this.node?.data.targetGraphId;
                    if (target && Runtime.setActiveGraph(target)) this.setTab('graph');
                },
                focusConnection(id) { Runtime.focusEdge(id, { preserveNodes: true }); },
                disconnectConnection(id) { Runtime.disconnectEdge(id); }
            },
            mounted() {
                Runtime.registerView(this);
                this.mountTabs();
            },
            updated() { this.syncTabLabels(); },
            beforeDestroy() {
                this._tabs?.delete?.();
                Runtime.unregisterView(this);
            },
            template: `
                <div class="vsg-inspector lf-tab-stack lf-controls">
                    <div v-if="sharedTabs" v-show="graph" ref="tabs" class="vsg-inspector-tabstrip"></div>
                    <vsg-field v-else-if="graph" ref="tabPicker" :control="tabControl()" :value="activeTab" @commit="setTab"></vsg-field>
                    <template v-if="graph">
                        <div v-show="activeTab === 'graph'" :id="panelId + '_graph'" class="vsg-inspector-tabpanel lf-tab-panel" role="tabpanel" :aria-labelledby="tabIds.graph">
                            <section class="vsg-inspector-section">
                                <div class="vsg-section-heading"><div><i class="material-icons">analytics</i><h3>{{ tr('graph_summary') }}</h3></div></div>
                                <dl class="vsg-summary-grid">
                                    <div><dt>{{ tr('node_count') }}</dt><dd>{{ graph.nodes.length }}</dd></div>
                                    <div><dt>{{ tr('connection_count') }}</dt><dd>{{ graph.edges.length }}</dd></div>
                                </dl>
                            </section>
                            <section class="vsg-inspector-section">
                                <div class="vsg-section-heading"><div><i class="material-icons">settings</i><h3>{{ tr('graph_settings') }}</h3></div></div>
                                <div class="vsg-field"><span>{{ tr('graph_kind') }}</span><code>{{ tr(graph.settings.graphKind === 'subgraph' ? 'subgraph' : 'material_graph') }}</code></div>
                                <div v-if="graph.settings.graphKind !== 'subgraph'" class="vsg-field vsg-field-stack"><span>{{ tr('material_id') }}</span><div class="vsg-copy-field"><vsg-compact-text class="vsg-mono-field" :value="graph.settings.materialId" :label="tr('material_id')" :tooltip="graph.settings.materialId" @commit="updateMaterialId"></vsg-compact-text><button class="tool vsg-tool-button" @click.prevent="copyMaterialId" :title="tr('copy_material_id')" :aria-label="tr('copy_material_id')"><i class="material-icons">content_copy</i></button></div></div>
                                <div v-if="graph.settings.graphKind !== 'subgraph'" class="vsg-field"><span>{{ tr('alpha_mode') }}</span><vsg-field :control="alphaControl()" :value="graph.settings.alphaMode" @commit="updateGraphSetting('alphaMode', $event)"></vsg-field></div>
                                <vsg-field :control="graphCheckbox(tr('snap_grid'))" :value="graph.settings.snapToGrid" @commit="updateGraphSetting('snapToGrid', $event)"></vsg-field>
                                <div class="vsg-field vsg-field-stack"><span>{{ tr('grid_size') }}</span><vsg-field :control="graphNumber(tr('grid_size'), 8, 64, 1)" :value="graph.settings.gridSize" @commit="updateGraphSetting('gridSize', $event)"></vsg-field></div>
                                <template v-if="graph.settings.graphKind !== 'subgraph'">
                                    <vsg-field :control="graphCheckbox(tr('live_preview'), false, 'vsg_live_preview_help')" :value="graph.settings.livePreview" @commit="updateGraphSetting('livePreview', $event)"></vsg-field>
                                    <p id="vsg_live_preview_help" class="vsg-field-help">{{ tr('live_preview_help') }}</p>
                                </template>
                            </section>
                        </div>

                        <div v-show="activeTab === 'node'" :id="panelId + '_node'" class="vsg-inspector-tabpanel lf-tab-panel vsg-node-inspector" role="tabpanel" :aria-labelledby="tabIds.node">
                            <div v-if="!node" class="vsg-inspector-empty">{{ tr('no_selection') }}</div>
                            <template v-else-if="activeTab === 'node'">
                                <div class="vsg-node-inspector-heading">
                                    <i class="material-icons" aria-hidden="true">{{ definition.icon || 'tune' }}</i>
                                    <div><h3>{{ nodeTitle }}</h3><small v-if="nodeTypeLabel !== nodeTitle">{{ nodeTypeLabel }}</small></div>
                                    <button v-if="node.type === 'subgraph_instance' && runtime.graphs.some(entry => entry.id === node.data.targetGraphId)" class="tool vsg-tool-button" @click="editSubgraph" :title="tr('edit_subgraph')" :aria-label="tr('edit_subgraph')"><i class="material-icons">account_tree</i></button>
                                    <button class="tool vsg-tool-button" @click="centerSelectedNode" :title="tr('center_node')" :aria-label="tr('center_node')"><i class="material-icons">filter_center_focus</i></button>
                                </div>
                                <section v-if="!node.type.endsWith('_parameter') || definition.properties.length" class="vsg-node-inspector-group">
                                    <h4 class="lf-subsection-title">{{ tr('node_properties_heading') }}</h4>
                                    <div class="lf-subsection-guide lf-component-subsection">
                                        <div v-if="!node.type.endsWith('_parameter')" :key="node.id + ':title'" class="vsg-field vsg-field-stack"><span>{{ tr('title_override') }}</span><vsg-compact-text :value="node.title" :label="tr('title_override')" @commit="updateNodeField({key: 'title', type: 'nodeTitle'}, $event)"></vsg-compact-text></div>
                                        <div v-for="field in inspectorFields" :key="node.id + ':' + field.key" class="vsg-field vsg-field-stack">
                                            <template v-if="field.type === 'color' || field.type === 'text' || field.type === 'select' || field.type === 'material'">
                                                <span>{{ field.label }}</span>
                                            </template>
                                            <vsg-advanced-color v-if="field.type === 'color'" class="vsg-inspector-color-control" :value="fieldValue(field)" :label="field.label" @commit="updateNodeColor(field, $event)"></vsg-advanced-color>
                                            <vsg-compact-text v-else-if="field.type === 'text'" :value="fieldValue(field)" :label="field.label" @commit="updateNodeField(field, $event)"></vsg-compact-text>
                                            <vsg-field v-else :control="nodeControl(field)" :value="fieldValue(field)" @commit="updateNodeField(field, $event)"></vsg-field>
                                        </div>
                                        <div v-if="node.type === 'preset_output'" class="vsg-preset-note"><i class="material-icons">info</i><span>{{ tr('exact_preset_note') }}</span></div>
                                        <div v-if="node.type === 'preset_output' && availableUniforms.length" class="vsg-add-uniform-row">
                                            <vsg-field :key="node.id" :control="uniformControl()" :value="uniformToAdd || 'vsg:none'" @commit="uniformToAdd = $event === 'vsg:none' ? '' : $event"></vsg-field>
                                            <button class="tool" :disabled="!uniformToAdd" @click="addUniformPort" :aria-label="tr('add_uniform_port')"><i class="material-icons">add</i></button>
                                        </div>
                                    </div>
                                </section>
                                <section v-if="editableInputs.length" class="vsg-node-inspector-group vsg-editable-inputs">
                                    <h4 class="lf-subsection-title">{{ tr('input_defaults') }}</h4>
                                    <div class="lf-subsection-guide lf-component-subsection">
                                        <div v-for="port in editableInputs" :key="node.id + ':' + port.id" class="vsg-node-input" :class="{'is-bool': inputType(port) === 'bool'}" :style="{'--vsg-port-color': getPortTypeColor(port.type)}">
                                            <span v-if="inputType(port) === 'bool'" class="vsg-node-input-label">{{ port.name }}</span>
                                            <vsg-field :control="inputControl(port)" :value="inputValue(port)" @commit="updateInput(port, $event)"></vsg-field>
                                            <button v-if="node.type === 'preset_output'" class="tool vsg-tool-button vsg-remove-port" @click="removeUniformPort(port)" :title="tr('remove_port')" :aria-label="tr('remove_port') + ' ' + port.name"><i class="material-icons">close</i></button>
                                        </div>
                                    </div>
                                </section>
                                <details v-if="nodeConnections.length" :key="node.id" class="lf-native-disclosure vsg-node-connections">
                                    <summary><i class="material-icons" aria-hidden="true">chevron_right</i><span class="lf-subsection-title">{{ tr('connection_count') }}</span><small>{{ nodeConnections.length }}</small></summary>
                                    <ul class="vsg-connection-list">
                                        <li v-for="edge in nodeConnections" :key="edge.id">
                                            <div class="vsg-connection-description"><span>{{ edge.from }}</span><span>→ {{ edge.to }}</span></div>
                                            <button class="tool vsg-tool-button" @click="focusConnection(edge.id)" :title="tr('focus_connection')" :aria-label="tr('focus_connection') + ' · ' + edge.from + ' → ' + edge.to"><i class="material-icons">filter_center_focus</i></button>
                                            <button class="tool vsg-tool-button" @click="disconnectConnection(edge.id)" :title="tr('disconnect')" :aria-label="tr('disconnect') + ' · ' + edge.from + ' → ' + edge.to"><i class="material-icons">link_off</i></button>
                                            <button v-if="edge.removablePort" class="tool vsg-tool-button" @click="removeUniformPort(edge.removablePort)" :title="tr('remove_port')" :aria-label="tr('remove_port') + ' ' + edge.removablePort.name"><i class="material-icons">close</i></button>
                                        </li>
                                    </ul>
                                </details>
                            </template>
                            <vsg-diagnostic-folder v-if="node && selectedDiagnostics.length" :key="'node-diagnostics-' + node.id"
                                :messages="selectedDiagnostics" :title-for="diagnosticTitle" :show-all="true"
                                @locate="selectDiagnostic" @all="openAllDiagnostics({focus:true})"></vsg-diagnostic-folder>
                        </div>

                        <div v-show="activeTab === 'diagnostics'" :id="panelId + '_diagnostics'" class="vsg-inspector-tabpanel lf-tab-panel" role="tabpanel" :aria-labelledby="tabIds.diagnostics">
                            <div v-if="activeTab === 'diagnostics'" class="vsg-inspector-diagnostics">
                                <vsg-diagnostic-folder :messages="runtime.diagnostics" :title-for="diagnosticTitle"
                                    @locate="selectDiagnostic"></vsg-diagnostic-folder>
                            </div>
                        </div>
                    </template>
                    <p v-else class="vsg-panel-empty-note" role="status">{{ tr('empty_inspector') }}</p>
                </div>`
        };
    }

    function reidentifyGraph(graph) {
        const clone = sanitizeGraph(graph);
        clone.id = makeId('graph');
        clone.settings.materialId = generatedMaterialId(clone.id);
        const nodeIds = new Map();
        clone.nodes.forEach(node => {
            const oldId = node.id;
            node.id = makeId('node');
            nodeIds.set(oldId, node.id);
        });
        clone.edges.forEach(edge => {
            edge.id = makeId('edge');
            edge.from.node = nodeIds.get(edge.from.node) || edge.from.node;
            edge.to.node = nodeIds.get(edge.to.node) || edge.to.node;
        });
        clone.groups.forEach(group => {
            group.id = makeId('group');
            group.nodeIds = group.nodeIds.map(id => nodeIds.get(id));
        });
        clone.createdAt = clone.updatedAt = Date.now();
        clone.revision = 0;
        return clone;
    }

    function importGraphDocuments(documents) {
        const looseGraphs = new Map();
        const imported = [];
        const roots = documents.map(({ graph, dependencies }) => {
            const root = reidentifyGraph(graph);
            if (!dependencies.length && !looseGraphs.has(graph.id)) looseGraphs.set(graph.id, root.id);
            const remapped = new Map([[graph.id, root.id]]);
            const bundled = dependencies.map(dependency => {
                const clone = reidentifyGraph(dependency);
                remapped.set(dependency.id, clone.id);
                return clone;
            });
            for (const entry of [...bundled, root]) imported.push({ entry, remapped });
            return root;
        });
        for (const { entry, remapped } of imported) {
            for (const node of entry.nodes) {
                if (node.type !== 'subgraph_instance') continue;
                const id = node.data.targetGraphId;
                node.data.targetGraphId = remapped.get(id) || looseGraphs.get(id) || id;
            }
        }
        const active = roots[roots.length - 1];
        if (!active) return null;
        const addedSize = JSON.stringify(imported.map(({ entry }) => entry)).length;
        if (Runtime.serializeState().length + addedSize + active.id.length > MAX_PROJECT_GRAPH_BYTES) throw new Error(tr('graph_too_large'));
        return Runtime.runUndo('Import visual shader graph', () => {
            for (const { entry } of imported) {
                entry.name = Runtime.uniqueGraphName(entry.name);
                Runtime.graphs.push(entry);
            }
            imported.forEach(({ entry }) => {
                if (entry.settings.graphKind === 'subgraph') Runtime.synchronizeSubgraphInstances(entry.id);
            });
            Runtime.activeGraphId = active.id;
            Runtime.pendingFrameGraphId = active.id;
            Runtime.selectedNodeIds = [];
            Runtime.selectedEdgeId = '';
            return active;
        }, { cause: 'import_graph' });
    }

    function exportActiveGraph() { return exportGraphRecord(Runtime.activeGraph, Runtime.graphs); }

    function exportGraphRecord(graph, graphs) {
        if (!graph) return false;
        let content;
        try {
            content = serializeGraph(graph, graphs);
        } catch (error) {
            Blockbench.showToastNotification({ text: error.message || tr('graph_too_large'), icon: 'error', expire: 6000 });
            return false;
        }
        Blockbench.export({
            type: 'Lightflow Visual Shader Graph',
            extensions: ['lfsg'],
            name: graph.name,
            content
        });
        return true;
    }

    function importGraphFile() {
        const project = window.Project;
        if (!project) return;
        Blockbench.import({
            type: 'Lightflow Visual Shader Graph',
            extensions: ['lfsg', 'json'],
            multiple: true
        }, files => {
            if (window.Project !== project || Runtime.disposed || !files?.length) return;
            const imported = [];
            const failures = [];
            (files || []).forEach(file => {
                try {
                    imported.push(parseGraphDocument(file.content));
                } catch (error) {
                    failures.push(error);
                }
            });
            if (!imported.length) {
                const message = failures[0]?.message || tr('compile_failed');
                Blockbench.showToastNotification({ text: message, icon: 'error', expire: 6000 });
                return;
            }
            try {
                importGraphDocuments(imported);
            } catch (error) {
                Blockbench.showToastNotification({ text: error.message, icon: 'error', expire: 6000 });
                return;
            }
            Blockbench.showQuickMessage(tr('graph_imported'), 2200);
            if (failures.length) {
                Blockbench.showToastNotification({ text: tr('import_partial'), icon: 'warning', expire: 6000 });
                console.warn('[Visual Shader Graph] Some graph files could not be imported.', failures);
            }
        });
    }

    function exportCompiledMaterial() {
        const graph = Runtime.activeGraph;
        if (!graph) return false;
        const material = Runtime.getCompiledMaterial(graph) || Runtime.compileActive({ cause: 'export_material' });
        if (!material) return false;
        Blockbench.export({
            type: 'Shader Architect Material',
            extensions: ['samat'],
            name: material.name || graph.name,
            content: JSON.stringify(material.toJSON(), null, 4)
        });
        Blockbench.showQuickMessage(tr('material_exported'), 1800);
        return true;
    }

    function injectStyles() {
        const style = document.createElement('style');
        style.id = 'visual_shader_graph_styles';
        style.textContent = `
            .panel[panel_id="visual_shader_graph_canvas"] .panel_content,
            .panel[panel_id="visual_shader_graph_library"] .panel_content,
            .panel[panel_id="visual_shader_graph_inspector"] .panel_content {
                padding: 0 !important;
                overflow: hidden;
            }
            .vsg-graph-picker {
                display:flex;align-items:center;gap:7px;min-width:0;margin:0;padding:0 8px;
                border:0;border-radius:6px;background:var(--color-button);box-shadow:none!important;color:var(--color-text);
            }
            .vsg-graph-picker:hover,.vsg-graph-picker[aria-expanded=true] {background:var(--color-selected);}
            .vsg-graph-picker:focus-visible {outline:2px solid var(--color-accent);outline-offset:-2px;}
            .vsg-graph-picker > span:not(.vsg-graph-picker-icon) {flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left;}
            .vsg-graph-picker > .vsg-graph-picker-icon {flex:none;font-size:16px;color:var(--color-subtle_text);}
            .vsg-graph-picker > .lf-menu-caret {display:inline-grid;place-items:center;align-self:center;flex:0 0 16px;inline-size:16px;block-size:16px;line-height:1;margin:0;}
            .vsg-graph-rename {min-width:0;padding:0 8px;}
            .vsg-graph-picker-icon {display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center;}
            .vsg-graph-picker-icon > .icon {font-size:16px;}
            .vsg-graph-picker-menu {min-width:min(205px,calc(100vw - 24px));}
            .vsg-graph-picker-menu li[menu_item^="vsg_graph_pick_"].hybrid_parent {max-width:min(320px,calc(100vw - 24px));}
            .vsg-graph-picker-menu li[menu_item^="vsg_graph_pick_"].hybrid_parent > span {min-width:0;flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

            .vsg-canvas-panel,
            .vsg-library,
            .vsg-inspector {
                width: 100%;
                height: 100%;
                color: var(--color-text);
                background: var(--color-ui);
                font-family: var(--font-custom, inherit);
            }
            :is(.vsg-canvas-panel, .vsg-library, .vsg-inspector, .vsg-color-popup, .vsg-dialog),
            :is(.vsg-canvas-panel, .vsg-library, .vsg-inspector, .vsg-color-popup, .vsg-dialog) *,
            :is(.vsg-canvas-panel, .vsg-library, .vsg-inspector, .vsg-color-popup, .vsg-dialog) *::before,
            :is(.vsg-canvas-panel, .vsg-library, .vsg-inspector, .vsg-color-popup, .vsg-dialog) *::after {
                box-shadow: none !important;
            }
            .vsg-color-popup.sp-container {
                border: 1px solid var(--color-border);
            }
            .vsg-canvas-panel {
                display: grid;
                grid-template-rows: 36px minmax(0, 1fr);
                min-height: 180px;
            }
            .vsg-toolbar {
                display: flex;
                align-items: center;
                min-width: 0;
                gap: 3px;
                padding: 3px 6px;
                border-bottom: 1px solid var(--color-border);
                background: var(--color-ui);
            }
            .vsg-graph-select {
                width: min(260px, 28vw);
                height: 28px;
                padding: 0 8px;
                font-weight: 600;
            }
            .vsg-tool-button {
                display: inline-grid !important;
                place-items: center;
                width: 28px !important;
                height: 28px !important;
                min-width: 28px;
                margin: 0 !important;
                border: 1px solid transparent;
                border-radius: 3px;
            }
            .vsg-tool-button:hover:not(:disabled),
            .vsg-tool-button:focus-visible {
                border-color: var(--color-border);
                background: var(--color-button);
            }
            .vsg-tool-button:active:not(:disabled),
            .vsg-library-item:active,
            .vsg-preset-button:active {
                transform: translateY(1px);
            }
            .vsg-tool-button:disabled {
                opacity: 0.38;
                pointer-events: none;
            }
            .vsg-toolbar-separator {
                width: 1px;
                height: 20px;
                margin: 0 3px;
                background: var(--color-border);
            }
            .vsg-toolbar-spacer { flex: 1 1 auto; }
            .vsg-graph-viewport {
                position: relative;
                min-width: 0;
                min-height: 0;
                overflow: hidden;
                outline: none;
                cursor: default;
                background-color: color-mix(in srgb, var(--color-back) 88%, var(--color-ui));
            }
            .vsg-graph-grid {
                position:absolute;
                inset:0;
                width:100%;
                height:100%;
                pointer-events:none;
                contain:strict;
            }
            .vsg-graph-viewport:focus-visible {
                outline: 2px solid var(--lf-focus-color, var(--color-text));
                outline-offset: -2px;
            }
            .vsg-library [draggable=true] {cursor:grab;}
            .vsg-graph-viewport.is-library-drop {outline:2px dashed var(--color-accent);outline-offset:-2px;}
            .vsg-marquee {
                position:absolute;top:0;left:0;z-index:4;pointer-events:none;
                border:1px solid var(--color-accent);border-radius:2px;
                background:color-mix(in srgb,var(--color-accent) 13%,transparent);
            }
            .vsg-graph-world {
                position: absolute;
                inset: 0 auto auto 0;
                width: 1px;
                height: 1px;
                transform-origin: 0 0;
            }
            .vsg-connections {
                position: absolute;
                inset: 0 auto auto 0;
                width: 1px;
                height: 1px;
                overflow: visible;
                pointer-events: none;
            }
            .vsg-connection,
            .vsg-connection-hit {
                fill: none;
                vector-effect: non-scaling-stroke;
                stroke-linecap: round;
            }
            .vsg-connection {
                stroke-width: 2px;
                opacity: 0.82;
                pointer-events: none;
            }
            .vsg-connection.selected {
                stroke-width: 4px;
                opacity: 1;
            }
            .vsg-connection-hit {
                stroke: transparent;
                stroke-width: 12px;
                pointer-events: stroke;
                cursor: pointer;
            }
            .vsg-connection-draft {
                stroke-dasharray: 5 4;
                opacity: 1;
            }
            .vsg-node {
                position: absolute;
                z-index: 2;
                min-height: 58px;
                overflow: visible;
                border: 1px solid color-mix(in srgb, var(--node-color) 45%, var(--color-border));
                border-radius: 3px;
                background: color-mix(in srgb, var(--color-ui) 94%, var(--node-color));
                user-select: none;
            }
            .vsg-node.output {
                border-width: 2px;
            }
            .vsg-node.selected {
                z-index: 3;
                outline: 2px solid var(--lf-focus-color, var(--color-text));
                outline-offset: 1px;
            }
            .vsg-node-header {
                display: grid;
                grid-template-columns: 20px minmax(0, 1fr) auto;
                align-items: center;
                min-height: 34px;
                gap: 5px;
                padding: 3px 7px;
                border-bottom: 1px solid color-mix(in srgb, var(--node-color) 28%, var(--color-border));
                border-radius: 2px 2px 0 0;
                background: color-mix(in srgb, var(--node-color) 22%, var(--color-ui));
                cursor: grab;
            }
            .vsg-node-header:active { cursor: grabbing; }
            .vsg-node-header > .vsg-node-title {
                overflow: hidden;
                font-size: 12px;
                font-weight: 650;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .vsg-node-header > small {
                max-width: 72px;
                overflow: hidden;
                color: var(--color-subtle_text);
                font: 10px var(--font-code, monospace);
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .vsg-node-body { padding: 6px 0; }
            .vsg-port-row {
                display: grid;
                grid-template-columns: minmax(58px, 1fr) minmax(0, 74px) minmax(58px, 1fr);
                align-items: center;
                min-height: 32px;
                gap: 3px;
            }
            .vsg-port-side {
                display: flex;
                align-items: center;
                min-width: 0;
                gap: 5px;
                font-size: 10.5px;
            }
            .vsg-port-side-input { grid-column: 1; justify-content: flex-start; }
            .vsg-inline-input { grid-column: 2; }
            .vsg-port-side-output { grid-column: 3; justify-content: flex-end; text-align: right; }
            .vsg-port-label {
                overflow: hidden;
                color: var(--color-text);
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .vsg-port {
                position: relative;
                width: 13px;
                height: 13px;
                flex: 0 0 13px;
                padding: 0;
                border: 2px solid var(--port-color);
                border-radius: 50%;
                background: var(--color-ui);
                cursor: crosshair;
            }
            .vsg-port:hover,
            .vsg-port:focus-visible,
            .vsg-port.connected {
                background: var(--port-color);
                outline: none;
            }
            .vsg-port-input { margin-left: 0; }
            .vsg-port-output { margin-right: 0; }
            .vsg-inline-input {
                width: 100%;
                height: 23px;
                min-width: 0;
                padding: 1px 4px;
                font: 10px var(--font-code, monospace);
                text-align: right;
            }
            .vsg-canvas-panel.is-empty {grid-template-rows:minmax(0,1fr);background:var(--color-back);}
            .vsg-empty-state {
                display:flex;flex-direction:column;align-items:center;justify-content:safe center;
                min-width:0;min-height:0;overflow:auto;padding:16px;text-align:center;
            }
            .vsg-graph-mark {display:inline-flex;flex:0 0 auto;line-height:1;}
            .vsg-graph-mark > .light_manager_custom_icon {font-size:inherit;}
            .vsg-empty-state > .vsg-graph-mark {color:var(--color-subtle_text);font-size:28px;}
            .vsg-empty-state h2 {margin:8px 0 3px;font-size:15px;font-weight:650;}
            .vsg-empty-state p {max-width:34ch;margin:0 0 12px;color:var(--color-subtle_text);font-size:12px;}
            .vsg-start-actions {display:flex;flex-wrap:wrap;justify-content:center;gap:5px;}
            .vsg-start-actions > button {display:inline-flex;align-items:center;justify-content:center;gap:5px;
                width:auto;min-width:0;max-width:100%;min-height:30px;padding:0 9px;line-height:1.2;
                border:0;border-radius:5px;white-space:normal;box-shadow:none!important;}
            .vsg-start-actions i {font-size:16px;}
            .vsg-start-actions .vsg-empty-import {background:transparent;color:var(--color-text);}
            .vsg-start-actions .vsg-empty-import:hover {background:var(--color-button);}
            .vsg-panel-empty-note {margin:0;padding:12px 10px;color:var(--color-subtle_text);font-size:12px;overflow-wrap:anywhere;}
            .vsg-toolbar button:disabled { opacity: .45; cursor: default; }
            .vsg-library {
                overflow-y: auto;
                scrollbar-width: thin;
            }
            .vsg-library-search {
                position: sticky;
                z-index: 2;
                top: 0;
                padding: 6px;
                border-bottom: 1px solid var(--color-border);
                background: var(--color-ui);
            }
            .vsg-library-section { padding: 5px 0; }
            .vsg-library-item,
            .vsg-preset-button,
            .vsg-diagnostic {
                width: 100%;
                border: 0;
                border-radius: 0;
                color: var(--color-text);
                background: transparent;
                text-align: left;
            }
            .vsg-library-folders { padding: 3px 8px 8px; }
            .vsg-library details.vsg-library-folder {
                margin-block: 4px;
                background: color-mix(in srgb, var(--color-back) 52%, var(--color-ui));
            }
            .vsg-library details.vsg-library-folder[open] { background: var(--color-back); }
            .vsg-library details.vsg-library-folder > summary {
                display: grid;
                grid-template-columns: 16px 18px minmax(0, 1fr) auto;
                gap: 5px;
                align-items: center;
                min-height: 29px;
                list-style: none;
                cursor: pointer;
            }
            .vsg-library details.vsg-library-folder > summary::-webkit-details-marker { display: none; }
            .vsg-library details.vsg-library-folder > summary:hover { background: transparent; }
            .vsg-library details.vsg-library-folder > summary:focus-visible {
                outline: 2px solid var(--lf-focus-color, var(--color-text));
                outline-offset: -2px;
            }
            .vsg-library-folder > summary .material-icons { color: var(--color-subtle_text); text-align: center; font-size: 16px; }
            .vsg-library-folder[open] > summary .vsg-folder-caret { transform: rotate(90deg); }
            .vsg-library-folder > summary .lf-subsection-title {
                overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
            }
            .vsg-library-folder > summary small { color: var(--color-subtle_text); font: 10px var(--font-code, monospace); }
            .vsg-library-folder > .vsg-library-folder-items { margin: 2px 3px 0; min-width: 0; }
            .vsg-library-folder-items > .vsg-library-item { padding-inline-start: 8px; }
            .vsg-library-searching .vsg-library-folders { padding-inline: 0; }
            .vsg-library-searching details.vsg-library-folder[open] { border: 0; margin: 0; padding: 0; border-radius: 0; background: transparent; }
            .vsg-library-searching .vsg-library-folder > .vsg-library-folder-items { margin: 0; }
            .vsg-library-item,
            .vsg-preset-button {
                display: grid;
                grid-template-columns: 23px minmax(0, 1fr) 18px;
                align-items: center;
                min-height: 30px;
                box-sizing: border-box;
                border-radius: var(--lf-radius-control, 8px);
                gap: 5px;
                padding: 2px 8px 2px 21px;
                font-size: 11px;
            }
            .vsg-library-item:hover,
            .vsg-library-item:focus-visible,
            .vsg-preset-button:hover,
            .vsg-preset-button:focus-visible {
                color: var(--color-text);
                background: var(--color-button);
                outline: 2px solid var(--lf-focus-color, var(--color-text));
                outline-offset: -2px;
            }
            .vsg-library-item > .material-icons,
            .vsg-preset-button > .material-icons { font-size: 16px; }
            .vsg-add-indicator { opacity: 0; color: var(--color-subtle_text); }
            .vsg-library-item:hover .vsg-add-indicator,
            .vsg-library-item:focus-visible .vsg-add-indicator { opacity: 1; }
            .vsg-preset-section { border-top: 1px solid var(--color-border); }
            .vsg-preset-section h3 {
                margin: 9px 8px 4px;
                color: var(--color-subtle_text);
                font-size: 10px;
                font-weight: 650;
                letter-spacing: .04em;
                text-transform: uppercase;
            }
            .vsg-preset-button { grid-template-columns: 23px minmax(0, 1fr); padding-left: 12px; }
            .vsg-inspector {
                overflow-y: auto;
                scrollbar-width: thin;
            }
            .vsg-inspector-section {
                padding: 8px;
                border-bottom: 1px solid var(--color-border);
            }
            .vsg-inspector-section > h3 {
                display: grid;
                grid-template-columns: 20px minmax(0, 1fr) auto;
                align-items: center;
                gap: 4px;
                margin: 0 0 8px;
                font-size: 11px;
                font-weight: 700;
            }
            .vsg-inspector-section > h3 .material-icons { color: var(--color-subtle_text); font-size: 17px; }
            .vsg-inspector-section > h3 small { color: var(--color-subtle_text); font: 10px var(--font-code, monospace); }
            .vsg-field {
                display: grid;
                grid-template-columns: minmax(92px, .8fr) minmax(110px, 1.2fr);
                align-items: center;
                min-height: 31px;
                gap: 7px;
                font-size: 10.5px;
            }
            .vsg-field > span { color: var(--color-subtle_text); }
            .vsg-inspector-empty {
                padding: 12px 6px;
                color: var(--color-subtle_text);
                font-size: 11px;
                line-height: 1.4;
                text-align: center;
            }
            .vsg-inspector-empty-large {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                min-height: 180px;
                gap: 8px;
            }
            .vsg-inspector-empty-large .vsg-graph-mark { font-size: 34px; }
            .vsg-remove-port { width: 20px !important; height: 20px !important; min-width: 20px; }
            .vsg-remove-port .material-icons { font-size: 14px; }
            .vsg-add-uniform-row {
                display: grid;
                grid-template-columns: minmax(0, 1fr) 26px;
                gap: 4px;
                margin-top: 8px;
            }
            .vsg-add-uniform-row > .tool { width: 26px !important; height: 30px !important; }
            .vsg-preset-note {
                display: grid;
                grid-template-columns: 18px minmax(0, 1fr);
                gap: 5px;
                margin-top: 7px;
                padding: 6px;
                border-left: 2px solid var(--color-accent);
                color: var(--color-subtle_text);
                background: color-mix(in srgb, var(--color-accent) 8%, transparent);
                font-size: 9.5px;
                line-height: 1.4;
            }
            .vsg-preset-note .material-icons { font-size: 15px; }
            .vsg-diagnostic {
                display: grid;
                grid-template-columns: 19px minmax(0, 1fr);
                align-items: start;
                gap: 5px;
                padding: 5px 4px;
                font-size: 10px;
                line-height: 1.35;
            }
            button.vsg-diagnostic:hover { background: var(--color-button); }
            .vsg-diagnostic .material-icons { font-size: 15px; }
            .vsg-diagnostic.is-error .material-icons { color: var(--color-close); }
            .vsg-diagnostic.is-warning .material-icons { color: var(--color-warning); }
            .vsg-diagnostic.is-success { color: var(--color-subtle_text); }
            .vsg-diagnostic.is-success .material-icons { color: var(--color-axis-y); }
            .vsg-diagnostic + .vsg-diagnostic { border-top: 1px solid color-mix(in srgb, var(--color-border) 50%, transparent); }
            @media (max-width: 900px) {
                .vsg-graph-select { width: min(180px, 34vw); }
                .vsg-field { grid-template-columns: 1fr; gap: 2px; padding-block: 3px; }
            }

            /* Keep both native docks usable at high interface zoom without
               changing their saved widths or affecting other Blockbench modes. */
            @media (max-width: 840px) {
                body[mode="shader_graph"] #work_screen:has(> #left_bar:not([style*="display: none"]) > [panel_id="visual_shader_graph_library"]:not(.hidden)):has(> #right_bar:not([style*="display: none"]) > [panel_id="visual_shader_graph_inspector"]:not(.hidden)) {
                    grid-template-columns: min(31.5%, 246px) minmax(0, 1fr) min(31.5%, 246px) !important;
                }
                body[mode="shader_graph"] #work_screen:has(> #left_bar:not([style*="display: none"]) > [panel_id="visual_shader_graph_library"]:not(.hidden)):has(> #right_bar:not([style*="display: none"]) > [panel_id="visual_shader_graph_inspector"]:not(.hidden)) > :is(#resizer_left, #resizer_right) {
                    display: none;
                }
            }

            /* Production workbench redesign */
            .vsg-canvas-panel,
            .vsg-library,
            .vsg-inspector,
            .vsg-canvas-panel *,
            .vsg-library *,
            .vsg-inspector * { box-sizing: border-box; }
            .vsg-canvas-panel {
                grid-template-rows: auto minmax(0, 1fr) 30px;
                container: vsg-canvas / inline-size;
                min-height: 110px;
                overflow: hidden;
            }
            .vsg-toolbar {
                min-height: 44px;
                flex-wrap: wrap;
                gap: var(--lf-space-1, 4px);
                padding: var(--lf-space-1, 4px) var(--lf-space-2, 8px);
                overflow: visible;
            }
            .vsg-toolbar-group {
                display: inline-flex;
                flex-wrap: wrap;
                max-width: 100%;
                align-items: center;
                min-width: 0;
                gap: 3px;
            }
            .vsg-toolbar-group + .vsg-toolbar-group {
                padding-left: 5px;
                border-left: 1px solid color-mix(in srgb, var(--color-border) 70%, transparent);
            }
            .vsg-toolbar-graph { flex: 0 1 230px; min-width: 132px; }
            .vsg-toolbar-files { flex: 0 0 auto; }
            .vsg-toolbar-compile { flex: 0 0 auto; }
            .vsg-toolbar-view { flex: 0 0 auto; }
            .vsg-graph-select {
                width: 100%;
                max-width: none;
                height: var(--lf-control-h, 30px);
                font-size: 12px;
                font-weight: 650;
            }
            button.vsg-primary-action,
            button.vsg-apply-action,
            button.vsg-center-node {
                display: inline-flex !important;
                align-items: center;
                justify-content: center;
                width: auto !important;
                min-width: 0 !important;
                height: var(--lf-control-h, 30px) !important;
                margin: 0 !important;
                gap: var(--lf-space-1, 4px);
                padding: 0 var(--lf-space-2, 8px) !important;
                overflow: hidden;
                border-radius: var(--lf-radius-control, 8px);
                line-height: 1;
                white-space: nowrap;
            }
            button.vsg-primary-action > span,
            button.vsg-apply-action > span,
            button.vsg-center-node > span {
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            button.vsg-primary-action .material-icons,
            button.vsg-apply-action .material-icons { flex: 0 0 auto; font-size: 16px; }
            button.vsg-primary-action { min-width: 86px !important; font-weight: 650; }
            button.vsg-apply-action { min-width: 72px !important; }
            .vsg-toolbar-spacer { min-width: 0; }
            .vsg-tool-button {
                width: var(--lf-control-h, 30px) !important;
                min-width: var(--lf-control-h, 30px) !important;
                max-width: var(--lf-control-h, 30px) !important;
                height: var(--lf-control-h, 30px) !important;
                border-radius: var(--lf-radius-control, 8px);
                padding: 0 !important;
            }
            .vsg-graph-viewport { isolation: isolate; }
            .vsg-graph-viewport.is-panning { cursor: grabbing; }
            .vsg-connections { overflow: visible; }
            .vsg-connection { stroke-width: 2px; opacity: .9; }
            .vsg-connection.selected { stroke-width: 3px; opacity: 1; }
            .vsg-connection.vsg-insert-target { stroke: var(--color-accent); stroke-width: 4px; opacity: 1; }
            .vsg-connection-label {
                fill: var(--color-subtle_text);
                paint-order: stroke;
                stroke: color-mix(in srgb, var(--color-back) 92%, transparent);
                stroke-width: 4px;
                stroke-linejoin: round;
                font: 10px var(--font-code, monospace);
                text-anchor: middle;
                pointer-events: none;
            }
            .vsg-node {
                --lf-input-h: 22px;
                --lf-radius-control: var(--lf-radius-detail, 4px);
                min-height: 76px;
                border-color: color-mix(in srgb, var(--node-color) 58%, var(--color-border));
                --vsg-header-icon-size: 17px;
                --vsg-header-icon-radius: var(--lf-radius-detail, 4px);
                --vsg-header-icon-inset: var(--lf-space-2, 8px);
                border-radius: calc(1px + var(--vsg-header-icon-radius) + var(--vsg-header-icon-inset));
                background: color-mix(in srgb, var(--color-ui) 97%, var(--node-color));
            }
            .vsg-node.output { border-width: 1px; }
            .vsg-node.selected {
                outline: 2px solid var(--lf-focus-color, var(--color-text));
                outline-offset: 2px;
            }
            .vsg-node:focus-visible { outline: 2px solid var(--lf-focus-color, var(--color-text)); outline-offset: 3px; }
            .vsg-node-header {
                min-height: 34px;
                grid-template-columns: var(--vsg-header-icon-size) minmax(0, 1fr);
                gap: 6px;
                padding: 0 var(--vsg-header-icon-inset);
                border-start-start-radius: calc(var(--vsg-header-icon-radius) + var(--vsg-header-icon-inset));
                border-start-end-radius: calc(var(--vsg-header-icon-radius) + var(--vsg-header-icon-inset));
                background: color-mix(in srgb, var(--node-color) 16%, var(--color-ui));
            }
            .vsg-node-icon {
                display: grid; place-items: center; width: var(--vsg-header-icon-size); height: var(--vsg-header-icon-size);
                border-radius: var(--vsg-header-icon-radius); background: color-mix(in srgb, var(--color-back) 60%, transparent);
                color: var(--node-color);
            }
            .vsg-node-icon > .material-icons { margin: 0; font-size: 12px; line-height: 1; }
            .vsg-node-header > .vsg-node-title { font-size: 12px; font-weight: 700; }
            .vsg-node-meta {
                display: flex;
                align-items: center;
                justify-content: space-between;
                min-height: 24px;
                gap: 8px;
                padding: 3px 9px;
                color: var(--color-text);
                background: color-mix(in srgb, var(--color-back) 24%, transparent);
                font-size: 10.5px;
            }
            .vsg-node-meta > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .vsg-node-meta > :only-child { margin-inline-start: auto; }
            .vsg-node-meta > code { color: var(--color-text); font-size: 10px; font-variant-numeric: tabular-nums; }
            .vsg-advanced-color-control,
            .vsg-node-number-control,
            .vsg-node-bool-control {
                position: relative;
                display: inline-flex;
                align-items: center;
                justify-content: flex-end;
                min-width: 0;
                gap: 5px;
                color: var(--color-text);
            }
            .vsg-advanced-color-control {
                flex: 0 1 108px;
                width: 108px;
                height: 22px;
                overflow: visible;
            }
            .vsg-advanced-color-control.full_width_dialog_bar {
                width: 100% !important;
                height: 22px !important;
                min-height: 22px !important;
                margin: 0 !important;
            }
            .vsg-advanced-color-control .light_manager_advanced_color_control,
            .vsg-advanced-color-control .light_manager_advanced_color_control.is_expanded {
                width: 100% !important;
                min-width: 72px !important;
                max-width: 108px !important;
                height: 22px !important;
            }
            .vsg-advanced-color-control .sp-replacer {
                width: 100% !important;
                min-width: 0 !important;
                height: 22px !important;
                min-height: 0 !important;
                box-sizing: border-box !important;
                display: flex !important;
                align-items: center;
                padding-block: 2px !important;
                margin: 0 !important;
            }
            .vsg-advanced-color-control .sp-dd.vsg-color-caret {
                display: grid !important;
                place-items: center;
                padding: 0 !important;
            }
            .vsg-advanced-color-control .vsg-color-caret .lf-menu-caret {
                margin: 0 !important;
                font-size: 13px;
                line-height: 1;
            }
            .vsg-advanced-color-control .sp-preview {
                height: 100% !important;
                min-height: 0 !important;
                box-sizing: border-box !important;
                margin-block: 0 !important;
            }
            .vsg-node-meta > .vsg-advanced-color-control {
                flex: 0 1 108px;
                width: 108px !important;
                max-width: 62%;
                min-width: 0 !important;
            }
            .vsg-node-meta .vsg-advanced-color-control .light_manager_advanced_color_control {
                min-width: 0 !important;
            }
            .vsg-node-number-control { flex: 1 1 118px; }
            .vsg-node-number-control > div { flex: 1; }
            .vsg-node-meta .vsg-shared-field { --lf-input-h: 22px; --lf-control-h: 22px; }
            .vsg-node-bool-control .custom_checkbox { height: 22px !important; }
            .vsg-node-body { padding: 6px 0 7px; }
            .vsg-port-row {
                grid-template-columns: minmax(68px, 1fr) minmax(44px, 68px) minmax(68px, 1fr);
                min-height: 32px;
                gap: 2px;
            }
            .vsg-port-side { gap: 3px; font-size: 11px; }
            .vsg-port-label { min-width: 0; line-height: 1.2; }
            button.vsg-port {
                position: relative !important;
                display: block !important;
                flex: 0 0 24px !important;
                inline-size: 24px !important;
                min-inline-size: 24px !important;
                max-inline-size: 24px !important;
                block-size: 24px !important;
                min-block-size: 24px !important;
                max-block-size: 24px !important;
                width: 24px !important;
                min-width: 24px !important;
                max-width: 24px !important;
                height: 24px !important;
                min-height: 24px !important;
                max-height: 24px !important;
                margin: 0 !important;
                padding: 0 !important;
                border: 0 !important;
                border-radius: 0 !important;
                background: transparent !important;
                appearance: none;
                -webkit-appearance: none;
                cursor: crosshair;
            }
            button.vsg-port::before {
                content: '';
                position: absolute;
                inset: 5px;
                border: 2px solid var(--port-color);
                border-radius: 50%;
                background: var(--color-ui);
                transition: background-color 90ms ease, transform 90ms ease;
            }
            button.vsg-port:hover::before,
            button.vsg-port:focus-visible::before,
            button.vsg-port.connected::before {
                background: var(--port-color);
            }
            button.vsg-port:focus-visible { outline: 2px solid var(--lf-focus-color, var(--color-text)) !important; outline-offset: -2px; }
            button.vsg-port:active::before { transform: scale(.86); }
            .vsg-port-input { margin-left: 0 !important; }
            .vsg-port-output { margin-right: 0 !important; }
            .vsg-inline-input { height: 24px; font-size: 10.5px; }
            .vsg-statusbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                min-width: 0;
                gap: 12px;
                padding: 0 8px;
                border-top: 1px solid var(--color-border);
                color: var(--color-subtle_text);
                background: var(--color-ui);
                font-size: 10.5px;
            }
            .vsg-statusbar-group { display: inline-flex; align-items: center; min-width: 0; gap: 13px; }
            .vsg-statusbar-group > span { display: inline-flex; align-items: center; min-width: 0; gap: 4px; white-space: nowrap; }
            .vsg-statusbar .material-icons { font-size: 13px; }
            .vsg-statusbar .is-compiled { color: var(--color-text); }
            .vsg-statusbar-tools { justify-content: flex-end; gap: 7px; }

            /* Geometry is mirrored by GRAPH_NODE_METRICS. The port hit area,
               its circle and SVG cable endpoint share the same center. */
            .vsg-node { box-sizing: border-box; border-width: 1px; min-height: 0; }
            .vsg-node-header {
                box-sizing: border-box; height: 36px; min-height: 36px;
                grid-template-columns: var(--vsg-header-icon-size) minmax(0,1fr);
            }
            .vsg-node-header.has-fold { grid-template-columns: var(--vsg-header-icon-size) minmax(0,1fr) 24px; }
            .vsg-node .vsg-node-fold {
                display: grid; place-items: center; box-sizing: border-box; inline-size: 24px; min-inline-size: 0; max-inline-size: 24px; block-size: 24px;
                margin: 0; padding: 0; border: 0; border-radius: var(--lf-radius-detail,4px);
                background: transparent; color: var(--color-text); cursor: pointer;
            }
            .vsg-node-fold:hover { background: color-mix(in srgb,var(--color-back) 50%,transparent); }
            .vsg-node-fold:focus-visible { outline: 2px solid var(--lf-focus-color,var(--color-text)); outline-offset: -2px; }
            .vsg-fold-caret {
                display: block; flex: none; inline-size: 12px; block-size: 12px; overflow: visible;
                fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round;
                pointer-events: none;
            }
            .vsg-node-fold[aria-expanded="true"] .vsg-fold-caret { transform: rotate(90deg); }
            .vsg-node-meta { box-sizing: border-box; height: 26px; min-height: 26px; padding-block: 2px; overflow: clip; }
            .vsg-node-body { padding: 6px 0; }
            .vsg-port-row {
                box-sizing: border-box; grid-template-rows: 32px;
                grid-template-columns: minmax(0,1fr) minmax(0,1fr);
                gap: 0; min-height: 32px; height: 32px;
            }
            .vsg-port-row.has-scalar { grid-template-columns: minmax(24px,1fr) minmax(36px,67px) minmax(24px,1fr); }
            .vsg-port-row.has-vector { grid-template-rows: 32px 28px; height: 60px; }
            .vsg-port-side-input { grid-column: 1; grid-row: 1; }
            .vsg-port-side-output { grid-column: -2/-1; grid-row: 1; }
            .vsg-port-side { gap: 2px; }
            .vsg-inline-input { grid-column: 2; grid-row: 1; min-width: 0; }
            .vsg-node .vsg-inline-vector {
                grid-column: 1/-1; grid-row: 2; min-width: 0; height: 24px;
                padding: 0 9px; --lf-input-h: 24px; --lf-control-h: 24px;
            }
            .vsg-inline-vector .light_manager_vector_header { display: none !important; }
            .vsg-inline-vector .full_width_dialog_bar { margin: 0 !important; min-height: 0 !important; }
            .vsg-node.is-folded,
            .vsg-node.vsg-fold-motion {
                min-height: 0;
                height: var(--vsg-motion-h,var(--vsg-fold-h)) !important;
                width: var(--vsg-motion-w,var(--vsg-fold-w,auto));
                border-radius: var(--vsg-motion-radius,18px);
                overflow: visible;
            }
            .vsg-node.vsg-fold-motion {width:var(--vsg-motion-w) !important;}
            .vsg-node.is-folded {background: color-mix(in srgb,var(--node-color) 22%,var(--color-ui));}
            .vsg-node:is(.is-folded,.vsg-fold-motion) .vsg-node-header {
                position:absolute; inset:0 0 auto;
                min-height:0;
                height:var(--vsg-motion-header,var(--vsg-fold-h));
                align-items:center;
                border:0;
                border-radius:inherit;
                padding-inline:12px 9px;
            }
            .vsg-node.is-folded .vsg-node-header {background:transparent;}
            .vsg-node:is(.is-folded,.vsg-fold-motion) :is(.vsg-node-body,.vsg-port-row,.vsg-port-side) {display:contents;}
            .vsg-node:is(.is-folded,.vsg-fold-motion) :is(.vsg-port-label,.vsg-node-meta,.vsg-inline-input,.vsg-inline-vector,.vsg-node-resize) {display:none !important;}
            .vsg-node:is(.is-folded,.vsg-fold-motion) button.vsg-port {
                position:absolute !important;
                z-index:2;
                left:calc(var(--vsg-frame-x,var(--vsg-pin-x)) - 13px) !important;
                top:calc(var(--vsg-frame-y,var(--vsg-pin-y)) - 6.5px) !important;
                block-size:11px !important; min-block-size:11px !important; max-block-size:11px !important;
                height:11px !important; min-height:11px !important; max-height:11px !important;
            }
            .vsg-node:is(.is-folded,.vsg-fold-motion) button.vsg-port::before {inset:1px 7.5px;}
            .vsg-node.is-folded:not(.vsg-fold-motion) .vsg-port {display:none !important;}
            .vsg-node.vsg-fold-motion .vsg-fold-port-summary {display:none !important;}
            .vsg-node button.vsg-fold-port-summary {
                position:absolute;
                z-index:3;
                top:50%;
                transform:translateY(-50%);
                width:22px !important; min-width:22px !important; max-width:22px !important;
                height:22px !important; min-height:22px !important; max-height:22px !important;
                border:0 !important; padding:0 !important; margin:0 !important;
                border-radius:50%; background:transparent !important;
                color:var(--color-text); cursor:pointer;
            }
            .vsg-node button.vsg-fold-port-summary.input {left:-7px;}
            .vsg-node button.vsg-fold-port-summary.output {right:-7px;}
            .vsg-fold-port-summary::before {
                content:''; position:absolute; inset:7px;
                border:2px solid currentColor; border-radius:50%;
                background:var(--color-ui);
            }
            button.vsg-fold-port-summary:hover::before {background:currentColor;}
            button.vsg-fold-port-summary:focus-visible {outline:2px solid var(--color-accent) !important;outline-offset:0;}

            .vsg-node.is-folded .vsg-port-side-input .vsg-port-label { padding-inline-end: 3px; }
            .vsg-node.is-folded .vsg-port-side-output .vsg-port-label { padding-inline-start: 3px; }

            .vsg-sr-only {
                position: absolute !important;
                width: 1px !important;
                height: 1px !important;
                margin: -1px !important;
                padding: 0 !important;
                overflow: hidden !important;
                clip: rect(0, 0, 0, 0) !important;
                white-space: nowrap !important;
                border: 0 !important;
            }

            .vsg-library { overflow-y: auto; overflow-x: hidden; scrollbar-width: thin; }
            .vsg-library-search {
                position: sticky;
                top: 0;
                z-index: 4;
                min-height: 43px;
                padding: 7px;
            }
            .vsg-library-section { padding: 7px 0; }
            .vsg-library-section > h3 {
                margin: 2px 10px 6px;
                color: var(--color-subtle_text);
                font-size: 10px;
                font-weight: 700;
                letter-spacing: .055em;
                text-transform: uppercase;
            }
            .vsg-recent-section,
            .vsg-preset-section { border-bottom: 1px solid var(--color-border); }
            .vsg-recent-item,
            .vsg-library-more {
                display: grid;
                grid-template-columns: 22px minmax(0, 1fr) auto;
                align-items: center;
                width: 100%;
                min-height: 30px;
                gap: 4px;
                padding: 3px 9px;
                border: 0;
                color: var(--color-text);
                background: transparent;
                text-align: left;
            }
            .vsg-recent-item:hover,
            .vsg-recent-item:focus-visible,
            .vsg-library-more:hover,
            .vsg-library-more:focus-visible { background: var(--color-button); border-radius: var(--lf-radius-control, 8px); outline: 2px solid var(--lf-focus-color, var(--color-text)); outline-offset: -2px; }
            .vsg-recent-item small { color: var(--color-subtle_text); font: 9px var(--font-code, monospace); }
            .vsg-type-dot {
                width: 11px;
                height: 11px;
                justify-self: center;
                border: 2px solid;
                border-radius: 50%;
                background: var(--color-ui);
            }
            .vsg-preset-section h3 { margin: 2px 10px 6px; }
            .vsg-preset-button {
                grid-template-columns: 24px minmax(0, 1fr) 20px;
                min-height: 31px;
                padding: 4px 9px;
                font-size: 11.5px;
            }
            .vsg-library-more { grid-template-columns: minmax(0, 1fr) 20px; color: var(--color-text); font-size: 12px; }
            .vsg-library-more > .material-icons { font-size: 15px; }
            .vsg-library-item { min-height: 31px; padding-block: 4px; font-size: 11px; }

            .vsg-graph-manager {display:flex;flex-direction:column;gap:8px;min-width:0;}
            .vsg-manager-search {box-sizing:border-box;height:33px;display:flex;gap:6px;align-items:center;min-width:0;padding:0 7px;border:2px solid transparent;border-radius:7px;background:var(--color-back);}
            .vsg-manager-search:focus-within {border-color:var(--color-accent);}
            .vsg-manager-search i {color:var(--color-subtle_text);font-size:18px;}
            .vsg-manager-search input {flex:1;min-width:0;height:28px;padding:0;border:0!important;background:transparent!important;outline:none!important;box-shadow:none!important;}
            .vsg-manager-scope,.vsg-manager-hint {margin:0;font-size:12px;color:var(--color-subtle_text);}
            .vsg-manager-scope {display:flex;align-items:baseline;gap:4px 8px;flex-wrap:wrap;}
            .vsg-manager-results {display:flex;flex-direction:column;min-height:66px;max-height:min(50vh,330px);overflow-y:auto;gap:3px;padding:4px;border-radius:7px;background:var(--color-back);}
            .vsg-manager-results button {display:grid;grid-template-columns:20px minmax(0,1fr) auto;align-items:center;gap:8px;min-width:0;text-align:left;min-height:40px;height:auto;padding:3px 7px;border-radius:5px;border:0;background:transparent;color:var(--color-text);box-shadow:none!important;}
            .vsg-manager-results button:is(:hover,[aria-pressed=true]) {background:var(--color-selected);color:var(--color-text)!important;}
            .vsg-manager-name {display:flex;flex-direction:column;min-width:0;gap:1px;}
            .vsg-manager-name :is(strong,small) {display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
            .vsg-manager-results small {font-size:11px;color:var(--color-subtle_text);}
            .vsg-manager-results button > i,.vsg-manager-actions i {font-size:16px;color:var(--color-subtle_text);}
            .vsg-manager-empty {min-height:76px;display:grid;place-items:center;text-align:center;margin:0;padding:10px;color:var(--color-subtle_text);}
            .vsg-manager-actions {display:flex;gap:5px;justify-content:flex-start;flex-wrap:wrap;}
            .vsg-manager-actions button {display:inline-flex;align-items:center;gap:5px;min-height:29px;padding:0 8px;border:0;border-radius:6px;background:var(--color-button);box-shadow:none!important;}
            .vsg-graph-manager .vsg-manager-actions button:is(:enabled,:enabled:hover,:enabled:active) {color:var(--color-text)!important;}
            .vsg-graph-manager button:focus-visible {outline:2px solid var(--color-accent);outline-offset:-2px;}
            .vsg-manager-actions button:disabled {opacity:.48;cursor:default;}
            .vsg-manager-rename {display:flex;gap:5px;align-items:center;flex-wrap:wrap;}
            .vsg-manager-rename input {flex:1 1 144px;min-width:96px;height:29px;padding:0 7px;}
            .vsg-manager-rename button {height:29px;padding:0 8px;box-shadow:none!important;}
            .vsg-manager-dialog {max-width:calc(100vw - 24px);}

            .vsg-inspector {
                container: vsg-inspector / inline-size;
                overflow-y: auto;
                overflow-x: hidden;
            }
            .vsg-inspector-tabstrip { position:sticky;top:0;z-index:5;background:var(--color-frame,var(--color-back)); }
            .vsg-inspector-tabpanel { min-width:0; }
            .vsg-inspector-diagnostics { padding:8px var(--lf-space-3,12px) 12px; }
            .vsg-diagnostic-folder > summary { display:flex;align-items:center;gap:7px;list-style:none; }
            .vsg-diagnostic-folder > summary::-webkit-details-marker {display:none;}
            .vsg-diagnostic-folder > summary:focus-visible {outline:2px solid var(--lf-focus-color,var(--color-accent));outline-offset:-2px;}
            .vsg-diagnostic-folder > summary .material-icons {color:var(--color-subtle_text);font-size:17px;}
            .vsg-diagnostic-folder > summary .lf-subsection-title {flex:1;min-width:0;}
            .vsg-diagnostic-folder > summary > small {font-size:11px;color:var(--color-subtle_text);font-variant-numeric:tabular-nums;}
            .vsg-diagnostic-folder[open] .vsg-folder-caret {transform:rotate(90deg);}
            .vsg-diagnostic-rows {list-style:none;margin-block:3px 0;padding:2px 3px 3px;}
            .vsg-diagnostic-row {display:grid;grid-template-columns:18px minmax(0,1fr);gap:7px;padding:7px 2px;}
            .vsg-diagnostic-row + .vsg-diagnostic-row {border-top:1px solid var(--color-border);}
            .vsg-diagnostic-severity {font-size:17px;color:var(--color-subtle_text);}
            .vsg-diagnostic-row.is-warning .vsg-diagnostic-severity {color:var(--color-warning);}
            .vsg-diagnostic-row.is-error .vsg-diagnostic-severity {color:var(--color-close,var(--color-error));}
            .vsg-diagnostic-copy {display:grid;min-width:0;gap:3px;font-size:11px;line-height:1.4;color:var(--color-text);}
            .vsg-diagnostic-copy > span {white-space:pre-wrap;overflow-wrap:anywhere;}
            .vsg-diagnostic-action {display:inline-flex;align-items:center;justify-self:start;gap:5px;min-width:0;min-height:27px;height:auto;margin-top:1px;padding:2px 7px;border:0;border-radius:5px;background:var(--color-button);color:var(--color-text);font-size:11px;white-space:normal;text-align:left;box-shadow:none!important;}
            .vsg-diagnostic-action > i {flex:none;font-size:15px;color:var(--color-subtle_text);}
            .vsg-diagnostic-action:hover {background:var(--color-selected);}
            .vsg-diagnostic-action:focus-visible {outline:2px solid var(--lf-focus-color,var(--color-accent));outline-offset:-2px;}
            .vsg-diagnostic-action.vsg-diagnostic-view-all {margin-block:2px 5px;background:transparent;color:var(--color-subtle_text);}
            .vsg-diagnostic-action.vsg-diagnostic-view-all:hover {background:var(--color-button);color:var(--color-text);}
            .vsg-diagnostic-good {display:flex;align-items:center;gap:7px;padding:9px 5px;font-size:11px;color:var(--color-text);}
            .vsg-diagnostic-good > i {font-size:17px;color:var(--color-confirm);}

            .vsg-inspector-section { padding: var(--lf-space-3, 12px); }
            .vsg-section-heading {
                display: flex;
                align-items: center;
                justify-content: space-between;
                min-height: 25px;
                gap: 8px;
                margin-bottom: 8px;
            }
            .vsg-section-heading > div { display: flex; align-items: center; min-width: 0; gap: 6px; }
            .vsg-section-heading h3 { margin: 0; overflow: hidden; font-size: 11.5px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
            .vsg-section-heading .material-icons { color: var(--color-subtle_text); font-size: 17px; }
            .vsg-section-heading > small { color: var(--color-subtle_text); font: 10px var(--font-code, monospace); }
            .vsg-more-button { width: 26px !important; min-width: 26px !important; height: 26px !important; }
            .vsg-summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1px; margin: 0; background: var(--color-border); }
            .vsg-summary-grid > div { display: flex; align-items: center; justify-content: space-between; min-width: 0; min-height: 31px; gap: 8px; padding: 5px 7px; background: var(--color-ui); }
            .vsg-summary-grid dt { min-width: 0; overflow: hidden; color: var(--color-subtle_text); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
            .vsg-summary-grid dd { margin: 0; color: var(--color-text); font: 10px var(--font-code, monospace); }
            .vsg-field {
                width: 100%;
                min-width: 0;
                grid-template-columns: minmax(94px, .72fr) minmax(0, 1.28fr);
                min-height: 34px;
                gap: var(--lf-space-2, 8px);
                font-size: 11px;
            }
            .vsg-field > span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .vsg-shared-field, .vsg-shared-field > div { min-width: 0; }
            .vsg-shared-field .lf-dropdown-row { padding-inline: 0 !important; }
            .vsg-compact-text input { width: 100%; min-width: 0; max-width: 100%; font-size: 11px; }
            .vsg-inline-input input { height: 23px !important; padding-inline: 3px !important; }
            .vsg-compact-text { min-width: 0; }
            .vsg-mono-field input { font-family: var(--font-code, monospace); font-variant-numeric: tabular-nums; }
            .vsg-field-stack { grid-template-columns: minmax(0, 1fr); gap: var(--lf-space-1, 4px); padding-block: 3px; }
            .vsg-copy-field { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; min-width: 0; gap: var(--lf-space-1, 4px); }
            .vsg-copy-field .material-icons { font-size: 15px; }
            .vsg-node-inspector { padding: 8px var(--lf-space-3, 12px) 12px; }
            .vsg-node-inspector-heading {
                display: flex; align-items: flex-start; gap: 6px; padding: 5px 0 10px; color: var(--color-text); background: transparent;
            }
            .vsg-node-inspector-heading > i { flex: none; margin-top: 2px; font-size: 16px; color: var(--color-subtle_text); }
            .vsg-node-inspector-heading > div { flex: 1 1 auto; min-width: 0; height: auto; white-space: normal; }
            .vsg-node-inspector-heading h3 { margin: 0; font-size: 13px; font-weight: 650; line-height: 1.3; white-space: normal; overflow-wrap: anywhere; }
            .vsg-node-inspector-heading small { display: block; margin-top: 2px; color: var(--color-subtle_text); font-size: 10px; overflow-wrap: anywhere; }
            .vsg-node-inspector-heading .vsg-tool-button { flex: none; }
            .vsg-node-inspector-group { margin: 0 0 6px; padding: 6px 0 4px; }
            .vsg-node-inspector-group > h4 { margin: 0 0 4px; line-height: 1.25; }
            .vsg-node-inspector-group .lf-subsection-guide { display: grid; gap: 2px; padding-inline-start: 10px; }
            .vsg-node-inspector .vsg-field > span:first-child { color: var(--color-text); white-space: normal; overflow-wrap: anywhere; }
            .vsg-node-inspector :is(.light_manager_full_track_slider, .light_manager_vector_header) { padding-inline: 0 !important; }
            .vsg-node-inspector .light_manager_vector_header .light_manager_control_separator { visibility: hidden; }
            .vsg-node-inspector .light_manager_full_track_slider .combo_slider_label { font-size: 11px !important; }
            .vsg-node-input { display: flex; position: relative; align-items: flex-start; gap: 4px; padding: 3px 0 3px 12px; min-width: 0; }
            .vsg-node-input::before { content: ""; position: absolute; inset-inline-start: 0; top: 12px; width: 6px; height: 6px; border-radius: 50%; background: var(--vsg-port-color); }
            .vsg-node-input > .vsg-shared-field { flex: 1 1 auto; min-width: 0; }
            .vsg-node-input.is-bool { align-items: center; min-height: 30px; }
            .vsg-node-input.is-bool > .vsg-shared-field { flex: 0 0 auto; margin-inline-start: auto; }
            .vsg-node-input-label { font-size: 11px; overflow-wrap: anywhere; }
            .vsg-node-connections > summary { list-style: none; display: flex; align-items: center; gap: 5px; cursor: pointer; }
            .vsg-node-connections > summary::-webkit-details-marker { display: none; }
            .vsg-node-connections > summary > i { color: var(--color-subtle_text); font-size: 16px; }
            .vsg-node-connections[open] > summary > i { transform: rotate(90deg); }
            .vsg-node-connections > summary > small { color: var(--color-subtle_text); margin-inline-start: auto; font: 10px var(--font-code, monospace); }
            .vsg-node-connections .vsg-connection-list { padding: 0; }
            .vsg-node-connections li { grid-template-columns: minmax(0, 1fr) repeat(2, auto); }
            .vsg-node-connections li:has(> button:nth-of-type(3)) { grid-template-columns: minmax(0, 1fr) repeat(3, auto); }
            .vsg-preset-note { font-size: 10px; }

            @container vsg-canvas (max-width: 540px) {
                .vsg-toolbar-graph { flex: 1 1 128px; min-width: 104px; }
                .vsg-toolbar-spacer { display: none; }
                .vsg-apply-action .vsg-chevron { display: none; }
            }
            @container vsg-canvas (max-width: 330px) {
                .vsg-statusbar-group .vsg-build-time { display: none; }
                .vsg-empty-state { min-width: 0; padding: 10px; overflow-x: hidden; overflow-wrap: anywhere; }
                .vsg-empty-state > :is(h2, p, .vsg-start-actions) { width: 100%; min-width: 0; }
                .vsg-empty-state > .vsg-graph-mark { font-size: 26px; }
                .vsg-empty-state h2 { margin: 4px 0; font-size: 14px; }
                .vsg-empty-state p { margin: 0 0 8px; font-size: 11.5px; }
                .vsg-start-actions { gap: 4px; }
                .vsg-start-actions > button {min-height:28px;padding:4px 8px;}
            }
            @container vsg-inspector (max-width: 320px) {
                .vsg-inspector-tabstrip .horizontal_select_icon { display: none; }
                .vsg-field { grid-template-columns: 1fr; gap: 3px; padding-block: 4px; }
                .vsg-summary-grid { grid-template-columns: 1fr; }
            }
            @media (prefers-reduced-motion: reduce) {
                .vsg-tool-button,
                .vsg-library-item,
                .vsg-preset-button,
                button.vsg-port::before { transition: none !important; }
            }

            /* Shader Graph v3 composition/editor hardening */
            .vsg-node {
                min-width: 0;
                max-width: 520px;
                overflow: hidden !important;
                contain: layout paint;
            }
            .vsg-node-header,
            .vsg-node-meta,
            .vsg-node-body,
            .vsg-port-row,
            .vsg-port-side { min-width: 0; max-width: 100%; }
            .vsg-node-header > .vsg-node-title,
            .vsg-node-meta > span,
            .vsg-node-meta > code,
            .vsg-port-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .vsg-node-resize {
                position: absolute;
                right: 0;
                bottom: 0;
                z-index: 6;
                width: 14px;
                height: 14px;
                cursor: ew-resize;
                background: linear-gradient(135deg, transparent 0 45%, color-mix(in srgb, var(--color-subtle_text) 65%, transparent) 46% 55%, transparent 56% 66%, color-mix(in srgb, var(--color-subtle_text) 65%, transparent) 67% 76%, transparent 77%);
            }
            .vsg-node-group {
                position: absolute;
                z-index: 0;
                min-width: 160px;
                min-height: 90px;
                border: 1px solid color-mix(in srgb, var(--color-accent) 48%, var(--color-border));
                border-radius: 7px;
                background: color-mix(in srgb, var(--color-accent) 5%, transparent);
                pointer-events: none;
            }
            .vsg-node-group-title {
                position: absolute;
                top: 0;
                left: 0;
                right: 0;
                display: flex;
                align-items: center;
                gap: 6px;
                height: 30px;
                padding: 0 9px;
                overflow: hidden;
                color: var(--color-text);
                background: color-mix(in srgb, var(--color-accent) 13%, var(--color-ui));
                font-size: 11px;
                font-weight: 700;
                cursor: grab;
                pointer-events: auto;
                user-select: none;
            }
            .vsg-node-group-title .material-icons { font-size: 15px; }
            .vsg-node-group-title span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .vsg-connections { z-index: 1; }
            .vsg-node { z-index: 2; }
            .vsg-tool-button.active { color: var(--color-accent_text) !important; background: var(--color-accent) !important; }
            .vsg-resource-section,
            .vsg-subgraph-section { border-top: 1px solid var(--color-border); }
            .vsg-resource-section h3,
            .vsg-subgraph-section h3 { margin: 8px 8px 4px; color: var(--color-subtle_text); font-size: 10px; letter-spacing: .04em; text-transform: uppercase; }
            .vsg-resource-item {
                display: grid;
                grid-template-columns: 22px minmax(0, 1fr) auto;
                align-items: center;
                width: 100%;
                min-height: 32px;
                gap: 5px;
                padding: 3px 8px 3px 12px;
                border: 0;
                color: var(--color-text);
                background: transparent;
                text-align: left;
            }
            .vsg-resource-item:hover,
            .vsg-resource-item:focus-visible { background: var(--color-button); border-radius: var(--lf-radius-control, 8px); outline: 2px solid var(--lf-focus-color, var(--color-text)); outline-offset: -2px; }
            .vsg-resource-item > .material-icons { color: var(--color-subtle_text); font-size: 16px; }
            .vsg-resource-item > span:nth-child(2) { min-width: 0; }
            .vsg-resource-item strong,
            .vsg-resource-item small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .vsg-resource-item strong { font-size: 10.5px; font-weight: 650; }
            .vsg-resource-item small { color: var(--color-subtle_text); font: 9px var(--font-code, monospace); }
            .vsg-type-chip { padding: 1px 4px; border: 1px solid; border-radius: 8px; color: var(--color-subtle_text); font: 8.5px var(--font-code, monospace); }

            .vsg-statusbar { font-size: 11px; color: var(--color-text); }
            .vsg-statusbar-group { gap: 7px; }
            .vsg-statusbar .vsg-build-state { white-space: normal; line-height: 1.1; }
            .vsg-build-state.is-compiled .material-icons { color: var(--color-axis-y); }
            .vsg-build-state.is-error .material-icons { color: var(--color-close); }
            .vsg-statusbar .vsg-zoom-label,
            .vsg-statusbar .vsg-diagnostics-link {
                width: auto !important;
                min-width: 34px !important;
                height: 24px !important;
                padding-inline: 4px !important;
                gap: 4px;
                font: inherit;
                font-variant-numeric: tabular-nums;
            }
            .vsg-field-help { margin: 3px 0 5px; color: var(--color-text); font-size: 11px; line-height: 1.45; }
            .vsg-connection-list { margin: 0; padding: 0; list-style: none; }
            .vsg-connection-list li {
                display: grid;
                grid-template-columns: minmax(0, 1fr) auto auto;
                align-items: center;
                gap: 4px;
                padding: 6px 0;
                border-bottom: 1px solid var(--color-border);
            }
            .vsg-connection-description { display: grid; gap: 2px; font-size: 11px; line-height: 1.3; overflow-wrap: anywhere; }
            .vsg-connection-list .vsg-tool-button:focus-visible,
            .vsg-statusbar .vsg-tool-button:focus-visible {
                outline: 2px solid var(--lf-focus-color, var(--color-text));
                outline-offset: -2px;
            }
        `;
        document.head.appendChild(style);
        return style;
    }

    const deletables = [];
    const publishedBindings = new Map();
    let graphMode = null;
    let graphCanvasPanel = null;
    let graphLibraryPanel = null;
    let graphInspectorPanel = null;

    let graphViewport = null;

    function disposeGraphViewport() {
        graphViewport?.dispose();
        graphViewport = null;
    }

    function openGraphViewport() {
        const engine = window.ShaderEngine;
        const owner = window.Project;
        const active = () => !!owner && graphMode?.selected === true && window.Project === owner;
        if (!active() || graphViewport || !engine?.mountWorkspacePreview) return;
        const state = Vue.observable({ shape: 'cube', scene: false, live: true, sourceAvailable: false,
            testLights: true, testArtKey: false, testShadows: false, status: '', issues: [] });
        const choices = new Set(['cube', 'sphere', 'plane']);
        let handle, frame = 0, materialGraphId, lastMaterial, painted = null, disposed = false;
        const sync = () => {
            if (disposed || !active() || !handle) return;
            const graph = Runtime.activeGraph;
            const materialGraph = graph?.settings.graphKind === 'material' ? graph : null;
            state.sourceAvailable = !!materialGraph;
            state.live = !!materialGraph?.settings.livePreview;
            if (state.scene) return;
            const id = materialGraph?.id;
            if (materialGraphId !== id) {
                materialGraphId = id;
                lastMaterial = null;
            }
            const current = materialGraph && Runtime.getCompiledMaterial(materialGraph);
            if (current) lastMaterial = current;
            const material = lastMaterial || window.MaterialManager?.materials?.classic;
            if (!material) return;
            const shape = choices.has(state.shape) ? state.shape : 'cube';
            const signature = [id, material, shape, state.testLights && state.testShadows];
            if (!painted?.signature.every((value, i) => value === signature[i])) {
                const ok = handle.compile(material, shape, material.uniforms, material.vsgRenderState);
                painted = {signature, ok, status:state.status};
            }
            if (!current && painted.ok) {
                state.status = lastMaterial ? tr('preview_last_compiled') : tr('preview_compile_material');
            } else {
                state.status = painted.status;
            }
        };
        const queue = () => {
            if (frame || disposed) return;
            frame = requestAnimationFrame(() => { frame = 0; sync(); });
        };
        const view = { $forceUpdate: queue };
        handle = engine.mountWorkspacePreview({id:'vsg_workspace_preview', state, active, actions:{
            shape: queue,
            compileTitle: tr("compile"),
            scene: queue,
            rig: queue,
            live(value) {
                const graph = Runtime.activeGraph;
                if (!graph || graph.settings.graphKind !== 'material') {state.live = false; return;}
                if (graph.settings.livePreview === value) return;
                Runtime.runUndo('Toggle shader graph live preview', () => { graph.settings.livePreview = value; },
                    {cause:'graph_settings', compile:false});
                if (value) Runtime.scheduleCompile('workspace_preview_live', 0);
                else Runtime.cancelCompile();
                queue();
            },
            compile() { if(Runtime.activeGraph?.settings.graphKind === 'material') Runtime.compileActive({cause:'workspace_preview'}); }
        }});
        if (!handle) return;
        graphViewport = { owner, dispose() {
            disposed = true;
            if (frame) cancelAnimationFrame(frame);
            Runtime.unregisterView(view);
            handle.dispose();
        }};
        Runtime.registerView(view);
        queue();
    }

    function setGraphPreviewSize(size) {
        const normalized = ['small', 'medium', 'large'].includes(size) ? size : 'medium';
        Runtime.previewSize = normalized;
        if (graphCanvasPanel?.slot === 'bottom' && graphCanvasPanel.position_data) {
            const availableHeight = Math.max(520, window.Interface?.work_screen?.clientHeight || window.innerHeight - 110);
            const graphRatio = normalized === 'small' ? 0.73 : normalized === 'large' ? 0.43 : 0.58;
            graphCanvasPanel.position_data.height = Math.round(availableHeight * graphRatio);
            graphCanvasPanel.position_data.fixed_height = true;
            graphCanvasPanel.update?.();
            window.dispatchEvent(new Event('resize'));
        }
        Runtime.refresh();
    }

    function publishBinding(name, value) {
        publishedBindings.set(name, { previous: window[name], value });
        window[name] = value;
    }

    function restoreBindings() {
        Array.from(publishedBindings.entries()).reverse().forEach(([name, entry]) => {
            if (window[name] !== entry.value) return;
            if (entry.previous === undefined) delete window[name];
            else window[name] = entry.previous;
        });
        publishedBindings.clear();
    }

    const DEFAULT_GRAPH_LIBRARY_WIDTH = 275;
    function seedGraphLibraryWidth(layoutData) {
        if (!layoutData?.modes) return false;
        const modeLayout = layoutData.modes.shader_graph ??= {};
        if (modeLayout.left_bar_width != null) return false;
        modeLayout.left_bar_width = DEFAULT_GRAPH_LIBRARY_WIDTH;
        return true;
    }

    function createPanels() {
        graphLibraryPanel = new Panel('visual_shader_graph_library', {
            name: tr('library'),
            icon: 'category',
            condition: { modes: ['shader_graph'] },
            default_position: { slot: 'left_bar', height: 560, width: DEFAULT_GRAPH_LIBRARY_WIDTH },
            growable: true,
            resizable: true,
            onResize() { Runtime.refresh(); },
            component: createNodeLibraryComponent()
        });
        graphCanvasPanel = new Panel('visual_shader_graph_canvas', {
            name: tr('title'),
            icon: 'lightflow:shader_graph',
            condition: { modes: ['shader_graph'] },
            default_position: { slot: 'bottom', height: 440, float_position: [220, 100], float_size: [1080, 720] },
            growable: true,
            resizable: true,
            expand_button: true,
            onResize() { Runtime.refresh(); },
            component: createGraphCanvasComponent()
        });
        graphInspectorPanel = new Panel('visual_shader_graph_inspector', {
            name: tr('inspector'),
            icon: 'tune',
            condition: { modes: ['shader_graph'] },
            default_position: { slot: 'right_bar', height: 560, width: 360 },
            growable: true,
            resizable: true,
            onResize() { Runtime.refresh(); },
            component: createGraphInspectorComponent()
        });
        deletables.push(graphLibraryPanel, graphCanvasPanel, graphInspectorPanel);
    }

    function selectShaderGraphMode() {
        if (!window.Project || !graphMode) return false;
        if (!graphMode.selected) graphMode.select();
        return true;
    }

    function leaveShaderGraphMode() {
        if (window.Project?.mode !== 'shader_graph') return;
        const fallback = window.Modes?.options?.edit || window.Modes?.options?.paint || Object.values(window.Modes?.options || {}).find(mode => mode && mode !== graphMode && (!mode.condition || Condition(mode.condition)));
        fallback?.select?.();
    }

    const PUBLIC_API = Object.freeze(Object.assign({}, CORE_API, {
        apiVersion: 1,
        presets: PRESET_DEFINITIONS,
        runtime: Runtime,
        open: selectShaderGraphMode,
        createFromPreset: id => Runtime.createFromPreset(id),
        getActiveGraph: () => Runtime.activeGraph,
        getGraphs: () => Runtime.graphs.slice(),
        openSavedGraphMaterials,
        compileActive: options => Runtime.compileActive(options),
        applyGlobally: () => Runtime.applyMaterialGlobally(),
        applyToSelection: () => Runtime.applyMaterialToSelection(),
        importGraph: content => importGraphDocuments([parseGraphDocument(content)]),
        exportActiveGraph: () => Runtime.activeGraph ? serializeGraph(Runtime.activeGraph, Runtime.graphs) : null
    }));

    Plugin.register(PLUGIN_ID, {
        title: 'Visual Shader Graph',
        icon: PLUGIN_ICON,
        author: 'MidFord327',
        description: 'Build vertex and surface materials visually, apply them through Shader Architect, and share reusable subgraphs in portable graph files. Beta.',
        tags: ['Lightflow', 'Shaders', 'Materials'],
        version: '3.4.0',
        min_version: '4.9.0',
        variant: 'both',
        dependencies: ['light_manager', 'shader_architect'],

        onload() {
            if(this.source==='file')this.new_repository_format=false;
            Runtime.disposed = false;
            if (
                !window.LIGHT_MANAGER_LOADED ||
                !window.LightManagerUI ||
                !window.MaterialManager ||
                !window.FancyShaderMaterial ||
                !window.ShaderEngine
            ) {
                Blockbench.showToastNotification({ text: tr('dependencies_missing'), icon: 'error', expire: 10000 });
                return;
            }

            const style = injectStyles();
            deletables.push({ delete: () => style.remove() });

            const projectProperty = Runtime.registerProjectProperty();
            if (projectProperty) deletables.push(projectProperty);
            Runtime.registerUndoHooks();

            seedGraphLibraryWidth(window.Interface?.data);
            graphMode = new Mode('shader_graph', {
                name: tr('mode'),
                icon: 'lightflow:shader_graph',
                category: 'edit',
                condition: () => !!window.Project && graphMode?.selected === true,
                onSelect() {
                    Runtime.refresh();
                    const graph = Runtime.activeGraph;
                    if (graph && graph.settings.livePreview && !Runtime.getCompiledMaterial(graph)) Runtime.scheduleCompile('mode_select', 80);
                    window.requestAnimationFrame?.(openGraphViewport);
                },
                onUnselect() {
                    disposeGraphViewport();
                    Runtime.cancelCompile();
                    window.Vue?.nextTick(() => window.Modes?.vue?.$forceUpdate());
                }
            });
            deletables.push(graphMode);
            createPanels();
            const viewportProjectSelected = Blockbench.on('select_project', () => {
                if (graphViewport && graphViewport.owner !== window.Project) disposeGraphViewport();
                if (graphMode?.selected) window.requestAnimationFrame?.(openGraphViewport);
            });
            if (viewportProjectSelected) deletables.push(viewportProjectSelected);

            const compileAction = new Action('compile_visual_shader_graph', {
                name: tr('compile'),
                icon: 'memory',
                category: 'view',
                condition: () => !!Runtime.activeGraph,
                click: () => Runtime.compileActive({ cause: 'action_compile' })
            });
            deletables.push(compileAction);

            const importAction = new Action('import_visual_shader_graph', {
                name: tr('import_graph'),
                icon: 'file_open',
                category: 'file',
                condition: () => !!window.Project,
                click: importGraphFile
            });
            deletables.push(importAction);

            const materialApplied = Blockbench.on('shader_material_applied', event => {
                applyGraphRenderStateToScene(event?.mesh || null);
            });
            const materialListChanged = Blockbench.on('update_global_material_list', () => {
                if (Runtime.activeGraph) Runtime.diagnostics = validateGraph(Runtime.activeGraph, { materials: window.MaterialManager?.materials, graphs: Runtime.graphs });
                Runtime.refresh();
            });
            const parseListener = window.Codecs?.project?.on?.('parse', () => {
                const property = Runtime.registerProjectProperty();
                if (property && !deletables.includes(property)) deletables.push(property);
            });
            deletables.push(materialApplied, materialListChanged);
            if (parseListener) deletables.push(parseListener);

            Runtime.hydrationHandle = window.LightflowLifecycle?.registerHydrator?.(PLUGIN_ID, context => Runtime.hydrate(context));
            if (!Runtime.hydrationHandle) {
                Runtime.hydrate({ project: window.Project, reason: 'plugin_ready' });
                const parsed = window.Codecs?.project?.on?.('parsed', () => Runtime.hydrate({ project: window.Project, reason: 'parsed' }));
                const selected = Blockbench.on('select_project', event => Runtime.hydrate({ project: event?.project || window.Project, reason: 'select_project' }));
                const closed = Blockbench.on('close_project', () => Runtime.hydrate({ project: null, deferred: true, reason: 'close_project' }));
                if (parsed) deletables.push(parsed);
                deletables.push(selected, closed);
            }

            publishBinding('VisualShaderGraph', PUBLIC_API);
            publishBinding('LightflowVisualShaderGraph', PUBLIC_API);
        },

        onunload() {
            leaveShaderGraphMode();
            disposeGraphViewport();
            Runtime.dispose();
            Array.from(deletables).reverse().forEach(item => {
                try { item?.delete?.(); } catch (error) { console.warn('[Visual Shader Graph] Cleanup failed.', error); }
            });
            deletables.length = 0;
            restoreBindings();
            graphMode = null;
            graphCanvasPanel = null;
            graphLibraryPanel = null;
            graphInspectorPanel = null;
        }
    });

})();

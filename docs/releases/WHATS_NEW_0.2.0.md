# <img src="../../assets/readme/0.2.0/brand/icons/main.png" width="26" alt=""> What's new in Lightflow 0.2.0: Reframed

[Read the visual release story](../../README.0.2.0.md) · [Install or upgrade](../INSTALLATION.md) · [Manual](../README.md)

Find the new tools by what you're making, then open the linked guide for the steps.

[Characters](#compose-and-share-a-scene) · [Terrain](#build-the-terrain) · [Light and materials](#light-the-shot) · [Sky](#give-the-world-an-atmosphere) · [Frame and export](#frame-label-and-export) · [Motion](#turn-the-shot-into-a-sequence) · [Requirements](#install-the-pieces-you-need)

<a id="compose-and-share-a-scene"></a>

## Characters and props

### Scene Links · Optional · Stable · Desktop only

- [Link one saved project multiple times](../SCENE_LINKS.md). Each instance can have its own poses, source animation offset, material, texture, text and layer visibility. Use **This copy** to set exposed controls, save presets or reset just one value.
- [Key a control on one linked copy](../SCENE_LINKS.md#animate-one-copy) in a local animation. A different copy can hold another pose.
- Review source changes, pin a revision or reconnect a moved source. [Export and verify a Scene Bundle](../SCENE_LINKS.md#move-the-scene) when moving the set. Supply any fonts or packs the bundle lists as external.

### Designer

Build [Controls, Bindings and Preview](../DESIGNER.md) in the source project. Make a switch for a shield, a menu for a wardrobe or a slider for a lantern, then group controls with their own labels and icons. A plain project can be linked without making controls first.

### Skin Pose Library and Skin Workshop

[Skin Workshop](../SKINS.md) makes Wide and Slim textures from a local PNG or, on Desktop, a Java username. It requires Blockbench 5.2+ and Light Manager. Skin projects can store named, grouped poses and exchange them as JSON.

<a id="build-the-terrain"></a>

## Terrain

### Terrain Render · Beta

- [Import and edit structures as blocks](../TERRAIN.md#import-and-edit) with editable terrain layers, selections and block states. Export Bedrock `.mcstructure`; supported Java structure formats are import-only. Bring your own packs for game textures or custom blocks.
- [Paint with World Brush](../TERRAIN.md#paint-with-world-brush) using palettes, patterns and placement rules. Hold **Space** and drag to orbit without painting.
- [Place a live Feature](../TERRAIN.md#grow-an-oak), adjust it while it stays editable and [bake it to blocks](../TERRAIN.md#bake-to-blocks) when you need to edit individual blocks. Jigsaw assembles connected pieces from template pools. Neither tool reproduces every rule of Minecraft world generation.

<a id="light-the-shot"></a>

## Light and materials

### Light Manager

[Viewport tools](../MODULES.md#viewport-shortcuts) keep brightness, field of view and preview toggles by the canvas. [Art Keys](../WORKFLOWS.md#a-light-just-for-the-edge) gain separate rim widths and continuous edge lighting. Darklights take light away locally. [Animation JSON](../ANIMATION_JSON.md) moves animation tracks to a matching rig.

### Shader Architect

- **Rendercraft** reworks bevels, texture relief, edges, rim and glow. **CineFlow** builds on Lightflow PBR. [Compare world looks using the same scene](../WORKFLOWS.md#materials).
- [Render → Material](../MATERIALS.md) overrides one element or cube face. Keep the holes in an alpha texture, turn off bevel for one piece, make a painted detail glow or give a floor a Shadow Catcher. Share override settings as `.sami`.
- [More modes → Material](../MATERIAL_STUDIO.md) opens Material Studio. Try a finish under test lights, expose useful controls and save the material as `.samat`. [Visual Shader Graph](../GRAPH.md) (Beta) builds a material with nodes and exchanges editable `.lfsg` graphs.

<a id="give-the-world-an-atmosphere"></a>

## Sky and atmosphere

### Environment

Set [the time of day, sky and clouds](../WORKFLOWS.md#sky-and-fog), compare settings without changing the camera, and adjust Studio shadows separately. [Vanilla textures](../VANILLA_RESOURCES.md) come from supported sources, not this ZIP.

### Atmosphere

[Put fog where it belongs and catch dust in a beam](../WORKFLOWS.md#rays-and-particles). Supported Bedrock particle emitters can be imported and animated; bring their definitions and textures. Not every emitter or expression will run.

<a id="frame-label-and-export"></a>

## Frame and export

### Studio Render

[Render Frame](../WORKFLOWS.md#frame-and-export) puts framing, camera presets and output together. Use **Check output** before a big job and export mask or depth PNG passes when you need them. [Scene Text](../WORKFLOWS.md#scene-text) adds lettering to the world, a camera-facing billboard or a frame overlay without painting it into a texture.

<a id="turn-the-shot-into-a-sequence"></a>

## Motion

### Cinematic · Experimental

[Key a camera](../MOTION.md), [trim shots into a montage](../CINEMA_WORKSPACE.md) without cutting the source animation, or [record just the viewport](../MOTION.md#just-record-the-viewport). PNG frame folders support recovery for eligible takes. FFmpeg isn't a separate install; video formats and alpha depend on your encoder. Test linked poses on both sides of a cut.

## Install the pieces you need

[Hub](../INSTALLATION.md#install-or-update-through-hub) installs the five essentials as a matched set. Add only the optional tools your project needs. **Terrain Render** and **Visual Shader Graph** are Beta; **Cinematic** is Experimental. [Platform and version requirements](../MODULE_CATALOG.md) · [Upgrade and rollback](../INSTALLATION.md#upgrade-from-the-first-preview)

## Performance and limits

The first Rendercraft frame of a large set can take longer than the next one. [Check viewport performance](../TROUBLESHOOTING.md#speed) separately from render time. For video, [test the intended crop, encoder and transparency](../MOTION.md#save-and-recover-a-take) before recording the whole montage.

[Full changelog](../../CHANGELOG.md) · [Visual release story](../../README.0.2.0.md)

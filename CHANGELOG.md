# <img src="assets/readme/0.2.0/brand/icons/main.png" width="26" alt=""> Lightflow changelog

## 0.2.3 — Reframed Hotfix

**Plugin versions:** Blockbench shows **3.4.3** for the Hub and its ten modules.

### Shader Architect

- Corrected stale rendered poses on meshes driven by Blockbench's Armature system. Weighted meshes now use their live native geometry during playback and timeline scrubbing, while ordinary rigid meshes retain batching. ([Issue #25](https://github.com/MidFord/lightflow-blockbench/issues/25))

## 0.2.2 · Reframed Hotfix

**Plugin versions:** Blockbench shows **3.4.2** for the Hub and its ten modules.

### Shader Architect

- Fixed cases where the rendered cube could lag behind its selection outline when moving, resizing or rotating geometry in Edit mode.
- Fixed stale rendered geometry when posing bones and creating keyframes in an already-open animation. The viewport now updates during timeline scrubbing and playback ([#24](https://github.com/MidFord/lightflow-blockbench/issues/24)).

## 0.2.1 · Reframed Hotfix

**Plugin versions:** Blockbench shows **3.4.1** for the Hub and its ten modules. [Update through Hub](docs/INSTALLATION.md#install-or-update-through-hub).

### Scene Links and viewport

- Linked scenes open with less repeated setup. In my 512-link test, loading went from **22.21 s to 3.60 s**. That’s load time for this scene, not viewport FPS.
- **Tools → Update All Scene Links** (also in the Outliner context menu) reviews changed sources together. Pinned or locked links stay put. One Undo reverses the batch.
- Select a linked group without losing its Designer controls. Duplicating an actor selects just the new root. Skin and Terrain links have distinct icons, renaming stays legible, and linked terrain layers are managed from the Outliner.
- Scrolling over FOV, brightness or focus adjusts that control instead of scrolling the toolbar away. Gizmos no longer upload the same colors repeatedly, and invalid GPU timing samples are discarded.

### Terrain Render (Beta)

- Lanterns and candle cakes have the right shapes and cutouts again ([#22](https://github.com/MidFord/lightflow-blockbench/issues/22)); soul lanterns use the same fix. End rods use the right UVs in all six directions, glass panes have the right edges and connections, and iron bars have gaps again.
- Java imports keep shelf direction, powered fronts, chains and the books in each slot of a chiseled bookshelf. Furnaces, smokers and blast furnaces show the right front, lit or unlit. Vanilla structure files from Java 26.3 now open, too.
- With the right pack textures, 32 common potted variants and 42 flat item sprites work without a Java JAR. Java item frames keep their facing and rotation. Map frames keep their wider backing, but map imagery and 3D items aren’t drawn yet.
- Static banners combine supported patterns in order, including Flow and Guster. Unknown patterns stay in the saved data without being drawn. Legacy Java dye indices map to the correct colors.

## 0.2.0 · Reframed

**Plugin versions:** Reframed is the **0.2.0** suite release. In Blockbench, the Hub and all ten plugins use **3.4.0** so you can tell at a glance whether they belong to the same set.

Changes since [v0.1.0](https://github.com/MidFord/lightflow-blockbench/releases/tag/v0.1.0). For the visual tour, see the [Reframed release story](README.0.2.0.md).

[Back up the whole project before upgrading](docs/INSTALLATION.md#upgrade-from-the-first-preview). Rolling back plugins doesn't convert a project saved with newer versions. [Compare module versions](docs/MODULE_CATALOG.md).

### Added

- [Scene Links](docs/SCENE_LINKS.md) (optional, stable, Desktop only) brings Desktop projects into a host scene. Place repeated instances, pose linked groups, offset source animations, key local poses and override textures, materials, text and layer visibility independently. Review changes, pin a revision or reconnect a moved source. Scene Bundle collects dependencies, rewrites supported paths and verifies an inventory with checksums.
- [Designer](docs/DESIGNER.md) adds reusable control sections, labels and icons, slider stops, conditional fields, textures, wardrobe choices, multiline text and poses. Outliner picking, supported expressions, texture suggestions, folder reassignment and unassigned bindings make a source easier to maintain.
- [Per-instance controls](docs/SCENE_LINKS.md#this-copy) add presets, individual resets and a floating panel. [Property keyframes](docs/SCENE_LINKS.md#animate-one-copy) work on a local animation. Import older control keys from the property menu.
- [Skin Workshop and pose library](docs/SKINS.md) cover Wide and Slim variants, local PNGs, Desktop Java lookup, preview and texture export. Light Manager keeps named poses and groups in Skin projects with JSON exchange.
- [Terrain Render](docs/TERRAIN.md) (Beta) adds structure import, resource stacks, logical block selection, state and entity editing, transformations, clipboard tools, terrain layers and Bedrock structure export. World Brush adds masks, palettes, placement rules, preview and saved presets. Live Features expose supported parameters and seeds before baking. Jigsaw assembles pieces from template pools.
- [Cinematic](docs/MOTION.md) (Experimental) adds scene cameras, keyed motion, shots, timeline editing, montage, recording and frame-by-frame output. A folder of PNGs can support recovery. GIF and video availability depend on the destination and encoder.
- [Visual Shader Graph](docs/GRAPH.md) (Beta) adds an editable material graph, texture sampling, surface and vertex connections, diagnostics, live assignments, reusable subgraphs and `.lfsg` exchange.

### Finding the tools

- **More modes** groups Material, Shader Graph and Designer beside Render. **Edit → Create in scene** adds objects. [Menu guide](docs/MODULES.md#menus-worth-knowing)
- **Tools → Resources** holds packs, Vanilla resources and fonts. **Tools → Diagnostics** holds render and scene checks. **Animation → Cinematic** groups camera and recording tools.
- **Settings → Lightflow** stores preview preferences. In Edit, **View → Lightflow viewport → Lightflow workspace layout** offers a recommended arrangement and a way back to the previous layout.

### Changed in the five essentials

- **Light Manager**: [Viewport tools](docs/MODULES.md#viewport-shortcuts) bring preview switches, brightness, lens and framing to the canvas. Related settings share inspectors, search and grouped controls. Creation and aiming, bone parenting, shadow fitting, preview budgets and final shadow quality have separate controls. Art Keys have individual rim widths and a continuous edge option. Darklights subtract light locally. [Lightflow Animation JSON](docs/ANIMATION_JSON.md) uses named paths for exchanging clips.
- **Shader Architect**: The [Material panel](docs/MATERIALS.md) assigns and edits element and face overrides. [Material Studio](docs/MATERIAL_STUDIO.md) adds an isolated preview, Appearance, shader code, Uniforms, diagnostics and a saved-material trial in the project. CineFlow follows Lightflow PBR. Rendercraft changes the bevel, microrelief, connected edges, rim, glow and translucent response. Compare Classic, Lightflow and Vibrant Visuals on the same shot. Toon Outline, Shadow Catcher, unlit surfaces, alpha, emission, MER, flipbooks and individual overrides give each part its own treatment.
- **Environment**: [Sky and fog](docs/WORKFLOWS.md#sky-and-fog) now include time-dependent gradients, sculpted cloud faces, cloud lighting, A/B comparison and separate Studio shadows. Vanilla textures resolve from cache, configured resources or Mojang. Custom texture references remain available.
- **Atmosphere**: Local fog and clouds gain more control over light, occlusion and quality. God Rays, spotlight dust and animated particle emitters can be composed with the scene. Supply compatible particle definitions and textures.
- **Studio Render**: [Render Frame](docs/WORKFLOWS.md#frame-and-export) integrates composition, camera presets and capture settings. Compare viewport and final Bloom, check a job with Render Doctor, review output and export separate mask and depth passes. [Scene Text](docs/WORKFLOWS.md#scene-text) adds world planes, billboards and overlays with font selection and relinking. Output names follow the project or camera preset.

### Upgrading and limits

- [Hub](docs/INSTALLATION.md) arrived separately after the first preview. Reframed adds source selection, matched module migration, dependency checks and local installation from the extracted release. Desktop recommends Scene Links separately. Confirm the plugin folder and the selected catalog before installing. A development branch can change under the same version number.
- Linked text can be edited from an owning group. Update and pin apply to the chosen instance. Verify the whole scene after moving assets. Keep an original project for [rollback](docs/INSTALLATION.md#roll-back).
- Preview reuse, shader preparation, shadow caching, terrain batching and particle batching reduce repeated work in eligible scenes. Large sets still need a first-frame check. [Diagnose speed and export limits](docs/TROUBLESHOOTING.md#speed).
- Terrain and Graph are beta. Java structures are import-only. Feature generation covers a subset of Bedrock behavior. Cinematic is experimental. A format in a menu doesn't guarantee an encoder on your machine.

[What's new](docs/releases/WHATS_NEW_0.2.0.md) · [Module reference](docs/MODULES.md)

## Hub 1.0.1

The [separate installer](https://github.com/MidFord/lightflow-blockbench/releases/tag/lightflow-hub-v1.0.1) provides a catalog for the original five modules. The v0.1.0 tag itself has no manifest.

## 0.1.0 · First Stable Development Preview

Light Manager 1.7.0 introduced scene lights, shadows, gizmos and animation. Shader Architect 2.9.1 supplied materials, overrides, GLSL and screen effects. Environment 1.5.1 supplied the Minecraft sky and celestial lighting. Atmosphere 1.2.0 provided local volumes. Studio Render 1.9.0 provided composition and tiled supersampled stills. [Original release notes](https://github.com/MidFord/lightflow-blockbench/blob/v0.1.0/RELEASE_NOTES_v0.1.0.md)

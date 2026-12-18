# What's new in Lightflow 0.2.0: Reframed

Dummy asked for a torch. He got a hill to climb, a camera to face, and a cloud that made me rethink the entire lighting setup. Somewhere in there, I stopped treating Blockbench as the place where a shot starts and started using it as the place where the shot gets made.

Reframed is the result. You can keep the character, the set, the light and the camera editable, then take the scene all the way to an image or a clip. Here's what changed, where to find it, and what I'd try first.

[See the scene walkthrough and gallery](../../README.0.2.0.md) · [Install or update](../INSTALLATION.md) · [Manual](../README.md)

- [Compose and share a scene](#compose-and-share-a-scene)
- [Give a prop its own controls](#designer)
- [Build the terrain](#build-the-terrain)
- [Light the shot](#light-the-shot)
- [Change one surface or build a material](#shader-architect)
- [Give the world an atmosphere](#give-the-world-an-atmosphere)
- [Frame, label and export](#frame-label-and-export)
- [Turn the shot into a sequence](#turn-the-shot-into-a-sequence)
- [Install the pieces you need](#install-the-pieces-you-need)
- [Performance and limits](#performance-and-limits)

## Compose and share a scene

### Scene Links · Desktop

**One character file, independent performances.** Save the receiving project, then choose **Edit → Create in scene → Link a scene…**. Pose the instance from the Outliner, or play a supported source animation and decide when it starts. You can key pose snapshots in the receiving project or give an instance a different material without changing the original. Edit a linked label on one instance. Review changes in **Update** or use **Pin current revision** to keep the old copy. **Open** takes you to that source and **Find** helps reconnect a moved file. Linked flipbooks can animate in the receiving scene; linked billboards and scene text have their own controls.

**This copy** in the Scene Links panel shows the controls built into the source. Change an outfit, edit a two-line label or switch the shield on for just one character. Save a **Preset** for a take. Right-click a control → **Reset to default** to bring back the maker's choice. Use the floating panel for long lists.

In **Animate**, select the unlocked root and a local animation. Pick **Animated Properties → Scene Link property** to key a checkbox, a numerical value or another exposed control. Earlier property keys can be imported into a local animation. [Animate a single copy](../SCENE_LINKS.md#animate-one-copy).

**Taking the scene to another machine?** In a project with links, choose **File → Export → Export project with Scene Links**. It packages the project and collected linked sources and textures, rewrites supported paths for the bundle and writes a file inventory with checksums. **File → Import → Verify Scene Bundle ZIP** checks the archive; verification does not open the scene. Extract the ZIP and open the bundled project to check its links. Review permissions before sharing, and install any fonts or resource packs that the export lists as external on the destination machine.

[Link a prop twice and relocate the bundle](../SCENE_LINKS.md#move-the-scene)

### Designer

Open the **source** project and choose **More modes → Designer**. Put the controls other artists should see in **Controls**, connect them to objects in **Bindings** and try them in **Preview**. Save the source and review updates from the set. You can link a plain model without making a single control.

- **Controls:** group them into named sections with icons. Drag sections and controls into place. Use a checkbox, number, slider with snap points, dropdown, color, texture, pose or multiline text. Give the reader a hint. Use **Show when** and **Enable when** for dependent choices.
- **Bindings:** drop an Outliner object or pick it from the tree. Connect a control directly or use an expression. The editor can suggest control names and show texture thumbnails. A unique texture ID resolves two files with the same name.
- **Repairs:** move or unassign a folder, copy bindings, or reconnect a missing object without retyping the expressions. Moving to an occupied object parks its old bindings. Pasting parks conflicting properties. Check both hands before you save.
- **Poses:** try a stance on the whole rig. If the feet stay put, check the leg branches. A cape can keep its pose and still take a separate angle.

[Build a working gate](../DESIGNER.md) · [Make an armor selector](../DESIGNER.md#give-a-helmet-a-wardrobe) · [Set up a windmill, a station sign or a crowd](../LINK_RECIPES.md)

### Skin Pose Library and Skin Workshop

- **Skin Pose Library** organizes poses inside a Skin project's `.bbmodel`. Find **Manage poses and groups** in the pose controls, name and group poses, import or export selected poses as JSON, and step through the library to audition them. The library stays with that project. My personal pose collection isn't part of the download.
- Open [Skin Workshop](../SKINS.md) from the **Textures** toolbar beside **Create Texture**. It opens a local Java skin PNG, or looks up the active skin for a Java username on Desktop. Generate Wide (4 px arms), Slim (3 px arms), or both; preview the result, then save a PNG or add it to your project as a texture. Web can work with a local PNG, without username lookup. Workshop requires Blockbench 5.2 or newer and Light Manager.

## Build the terrain

### Terrain Render · Beta

**Edit the set as blocks.** Import a supported Bedrock or Java structure, work with block selections and editable terrain layers, and replace blocks without rebuilding the level out of model cubes. Supply your own resource packs for textures and custom blocks. Bedrock `.mcstructure` is an export format; the supported Java structure formats are import-only. Importing a structure is not the same thing as opening or editing an unlimited Minecraft world.

- [World Brush](../TERRAIN.md#paint-with-world-brush) uses shapes, palettes, patterns and placement conditions. Use it to vary a patch of stone or put sculk on valid supporting faces rather than painting each face by hand. For navigation around a dense build, hold **Space** while dragging to orbit, or **Space + Shift** while dragging to pan, without painting.
- **Features** stay editable until you ask for blocks. In Terrain, use **Add Features** or the feature option among the brushes. Pick or import a feature, place it, and select its layer to edit its origin, seed and supported parameters while you look at the generated blocks. The placement can move as a whole; it isn't a stack of individual selections. Choose **Bake to blocks** from the layer's context menu when you want to edit the result like ordinary terrain. The brush resolver supports compatible tree, single-block, scatter, aggregate and sequence definitions. The library can preserve definitions that the renderer doesn't execute. Import/export of a Bedrock feature is not a promise that every feature type, MoLang expression or distribution will generate in Blockbench.
- **Jigsaw** uses template pools and a repeatable seed to assemble connected structures. This is for building a set from pieces, not reproducing every rule in Minecraft's world generation.

On a duplicate scene, put a classic oak on the ridge, change its canopy radius, then bake it and clear the one block interrupting your silhouette. Dummy gets his tree. The camera gets its shot. To test different seeds, use a supported Scatter with a random integer range; a fixed placement or a parameter that doesn't use randomness won't change.

[Build the island and grow an oak](../TERRAIN.md#grow-an-oak) · [What changes after baking](../TERRAIN.md#bake-to-blocks)

## Light the shot

### Light Manager

[The **Render** workspace](../MODULES.md#viewport-shortcuts) puts everyday switches around the viewport: shading, contact shadows, ground plane, clean preview and environment on one side; brightness, field of view and render framing within reach on the other. In **Light Manager**, use the Outliner and the light inspector to place and animate point, spot and directional lights, then tune their shape and shadows.

Use **Add Art Key** to shape a local contribution such as a highlight, rim or glow without lighting the entire scene with another conventional light. Adjust **Rim width (%)** on each Art Key without changing its strength or radius. **Edge lighting → Continuous** uses one angle across a shared edge. Check **Settings → Lightflow → Preview Key Lights and Glow Rim** for placement, then review the final material. Darklights let you darken a specific area. Start with one conventional key light and only add an Art Key when you can point to exactly what you want it to change.

### Shader Architect

Use **World Render Mode** to pick the starting look. In [Render → Material](../MATERIALS.md), assign overrides to whole objects or individual cube faces, check their texture maps and exchange overrides as `.sami` files. Classic is a practical starting point. **CineFlow** builds on Lightflow PBR with calibrated tone and light response for a softer look. **Rendercraft** is the stylized option for bevel, texture relief, edge treatment and directed rim and glow. **Vibrant Visuals** is a look you can work with here; this is not a claim of exact Bedrock renderer parity.

**More modes → Material** opens [Material Studio](../MATERIAL_STUDIO.md). Use **Create copy** to make an editable version of a built-in material. Try a cube, sphere or plane under test lights, change **Appearance** or open the shader tabs. **Uniforms** lets you expose useful controls and set ranges, descriptions, textures or named choices. Find and replace searches the code. **Problems** can take you to a compiler error. If compilation fails, check whether the preview is still showing the last successful version.

Save a material before testing it in the project. Restore the previous world material from the selector. Export an editable material as `.samat`. A material and an override are different files.

- **Toon Outline** can separate a silhouette from a busy background without forcing the same outline onto the entire scene.
- **Shadow Catcher** leaves the floor surface out of a transparent render while keeping the subject's shadow. Useful when a character needs to stand on something that isn't in the final image.
- [Visual Shader Graph](../GRAPH.md) (**beta**) is available from **More modes → Shader Graph**. Start with **Sample Texture 2D** feeding a Lightflow Surface, connect the controls you want, apply the result, and export editable `.lfsg` graphs with reusable subgraphs. Save as `.bbmodel` to retain project graphs. Larger and specialized shaders can hit compilation or host limits.

## Give the world an atmosphere

### Environment

Open **Environment** from the viewport. Set the sky and time of day, then adjust the light, reflections, haze and clouds to fit that time. Under **Atmosphere → Clouds**, compare **Vanilla Flat Faces**, **Rendercraft Beveled Faces**, **Vibrant Visuals Sculpted Faces**, **World Slabs**, **Silver Lining**, and **Luminous Crown**. Try the latter if you want the sunlight to sit on top of each cloud and soften into shadow toward the base. The **Compare environment A/B** action keeps the view comparable while you decide between two environment settings. Use [Vanilla resources](../VANILLA_RESOURCES.md) to set up original textures from supported sources; the ZIP doesn't redistribute those textures.

### Atmosphere

Use **Volume Domains** to put fog, dust or cloud volume where it belongs rather than fogging the whole model. **God Rays** and occlusion help make a beam read as light coming through an opening. **Mine Dust from Selected Spotlight** is useful when the dust belongs in one cone of light rather than in the entire room. Use a **particle emitter** for snow, sparks or dust: import supported Bedrock particle JSON and its texture, preview the simulation, then keyframe emission, scale, Bloom or declared numeric variables in **Animate**. Use the viewport's playback controls for the preview and the Outliner eye for visibility. The renderer batches eligible opaque and alpha-cutout particles where possible; translucent and additive effects retain their own ordering. Bedrock particle imports aren't a guarantee that every emitter or expression is supported.

## Frame, label and export

### Studio Render

- **Render Frame** lets you compose before you export. Choose a camera preset, output size and background, and check Bloom in the viewport. Studio supports tiled supersampling; use **Preview** when the job needs a framing check rather than a large final image.
- [Scene Text](../WORKFLOWS.md#scene-text) begins with **Edit → Create in scene → Add text**. Select the element for its **Scene Text** inspector. Use a plane for lettering in the world, a billboard when it should face the camera, or an overlay for a title that belongs to the frame. Adjust alignment, spacing and effects without baking the title into a texture. Fonts installed separately must also be available on the machine rendering a shared scene.
- **Render Doctor** is under **Studio Render → Output → Check output**. It can point out a missing viewport, excessive output size, unavailable clipboard, software rendering, or a Hub version/source mismatch before you start. It can copy a diagnostic report. “No blockers found” doesn't mean it rendered a frame or checked free disk space.
- **File → Export → Export PNG Passes** is the entry point for separate image passes, such as mask and depth. Keep the same camera and frame when comparing them to the beauty image. Mask and depth use a center sample; antialiased edges can differ from the beauty image.
- The Studio image viewer and its output/history tools help you review a result without repeating the render. Capture history is local; keep the exported image if you need to share or archive it.

- Give the project or camera preset its own output name. The older shared name is an option, not a name every new shot must inherit. Compare revisions in the viewer and save a **Clean master** without the overlay when one was captured.
- The font selector helps distinguish similar names. Use **Tools → Resources → Font Library** to import a missing face. Check any fallback before sharing a title.

## Turn the shot into a sequence

### Cinematic · Experimental

[Open Cinematic](../MOTION.md) in the **Animation** menu to create physical cameras and sequences. Use multiple shots and timeline keys to decide when the camera changes instead of managing every shot as a separate project. **Record Viewport** is the quick route when you only need to capture the current viewport or Render Frame. For a longer planned take, choose **Render PNG Sequence** or **Render or resume in folder** when the destination supports it. Saving individual frames makes recovery possible without trusting a partially written video.

Select the camera in the Outliner to check **Vertical FOV (°)** and the **Focus guide**. Trim a clip in the montage without cutting its original animation. Review **Shot cast**, **Shot lights and text** and **Delivery filename** across the cut. For a short loop, **Animation → Cinematic → Recording frame** lets you check the crop.

The built-in recorder doesn't require a separate FFmpeg installation. Cinematic is the sequence and video tool; **CineFlow** is a material and lighting look. You don't need one to use the other. Supported containers, encoders and alpha depend on the host and settings. In particular, H.264 MP4 doesn't preserve transparency; use PNG or a supported alpha-video setup instead. Start with a few frames to check your shot and output on your machine.

## Install the pieces you need

**Tools → Lightflow Hub** is the starting point. Install the five essentials together, then add optional modules with their dependencies. Hub can follow a published GitHub release or install from an extracted ZIP on Desktop. Before changing versions, keep an untouched copy of your projects, presets and linked resources: returning to older plugin files does not downgrade saved data.

On Desktop, Hub offers Scene Links separately. Folder access is for installing the selected modules. Check the requested path before accepting and retry from Hub after a denial. A failed group update can roll back. Check the installed versions afterward.

The extra modes share **More modes** on the mode bar. Creating objects starts in **Edit → Create in scene**. Resources and diagnostics have their own groups in **Tools**. Keep your custom layout or try the recommended one in **View → Lightflow viewport → Lightflow workspace layout**. [Find a control](../MODULES.md).

- **Essentials:** Light Manager, Shader Architect, Environment, Atmosphere and Studio Render.
- **Optional:** Scene Links (**Desktop only**); Cinematic (**experimental**); Terrain Render and Visual Shader Graph (**beta**); Skin Workshop.
- **Requirements and rollback:** [Installation](../INSTALLATION.md) and [Compatibility](../COMPATIBILITY.md).

## Performance and limits

A simple opaque character can skip some shader preparation in Rendercraft. The first Rendercraft frame on a linked landscape can still take much longer than later frames. Measure that separately from orbiting or exporting again. I block out big sets in Classic. If moving the camera feels heavy, [check the viewport workload](../TROUBLESHOOTING.md#speed).

[Detailed changes from the original five modules](../../CHANGELOG.md) · [Find a control](../MODULES.md)

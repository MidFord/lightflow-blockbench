# Where is that button?

[Manual](README.md) · [Install](INSTALLATION.md) · [What's new](releases/WHATS_NEW_0.2.0.md)

These are the Reframed modules. The version column is the minimum **Blockbench** version. Desktop and Web are declared targets unless marked Desktop only. The first five after Hub are the essentials. Hub handles dependencies when you choose **Install**.

| Tool and entry point | Minimum | Needs | Status |
| --- | --- | --- | --- |
| [Hub](INSTALLATION.md) · Tools → Lightflow Hub | 4.9 | — | Stable installer |
| [Light Manager](WORKFLOWS.md#lights-and-shadows) · Edit → Create in scene | 4.9 | — | Stable |
| [Shader Architect](MATERIALS.md) · Render → Material or More modes → [Material](MATERIAL_STUDIO.md) | 4.9 | Light Manager | Stable |
| [Environment](WORKFLOWS.md#sky-and-fog) · viewport Environment | 4.9 | Light Manager | Stable |
| [Atmosphere](WORKFLOWS.md#sky-and-fog) · Volume Domains | 4.9 | Light Manager | Stable |
| [Studio Render](WORKFLOWS.md#frame-and-export) · File → Export | 4.9 | — | Stable |
| [Scene Links](SCENE_LINKS.md) · Edit → Create in scene → Link a scene… or More modes → [Designer](DESIGNER.md) | 4.9 Desktop only | Light Manager | Stable |
| [Skin Workshop](SKINS.md) · Textures toolbar → Skin Workshop | 5.2 | Light Manager | Stable |
| [Terrain Render](TERRAIN.md) · File → Import → Open terrain file… | 5.0 | Light Manager | Beta |
| [Cinematic](MOTION.md) · Animation → Cinematic | 4.9 | Studio Render | Experimental |
| [Visual Shader Graph](GRAPH.md) · More modes → Shader Graph | 4.9 | Light Manager and Shader Architect | Beta |

## On the mode bar

Open a project first. Use **Render** to light the shot and adjust a selected surface. The button beside it, **More modes**, changes its name when you choose an extra mode. Its arrow still opens the list. Return to **Edit** or **Render** using the same bar.

| If you want to… | Look here |
| --- | --- |
| Make a finish, rather than assign one | [Material](MATERIAL_STUDIO.md) for Appearance, shader code and Uniforms |
| Change an editable node graph | [Shader Graph](GRAPH.md) for the Node Library and Graph Inspector |
| Make controls for a model | [Designer](DESIGNER.md) in its source project |
| Use those controls in a shot | Select the linked root in the Outliner. In Edit the [Scene Links inspector](SCENE_LINKS.md#this-copy) takes the place of UV while the link is selected. |

## Viewport shortcuts

<img src="../assets/readme/0.2.0/interface/left-viewport-tools.png" width="38" align="left" alt="Render tools on the left edge">

In **Render**, the left edge has **Shading**, **Ambient Occlusion**, **Ground Plane**, **Clean Preview** and **Environment**. Right-click Ambient Occlusion for settings. Toggle Clean Preview to check a silhouette without the grid. A ground guide won't catch a shadow like the floor in the [first render](FIRST_RENDER.md).

<br clear="left">

<img src="../assets/readme/0.2.0/interface/right-viewport-tools.png" width="38" align="right" alt="Brightness, Field of View and Render Frame on the right edge">

On the right, drag or scroll on **Brightness** or **Field of View**. Hold **Shift** for finer steps. Right-click to reset. **Render Frame** shows what survives the crop. The tools change with workspace and selection.

<br clear="right">

## Menus worth knowing

- **Edit → Create in scene** adds lights, Art Keys, volumes, rays, particles, links or text as the matching modules become available. To edit an existing object, select it in the Outliner.
- **View → Lightflow viewport** holds the workspace layout, Textured material choice and relevant preview tools. In **Settings → Lightflow**, set your usual preview behavior instead of changing the scene.
- **Tools → Resources** is where you manage packs, the Vanilla sky images and fonts. **Tools → Diagnostics** checks rendering costs, the contribution of a light or the cost of a linked set. Some entries need an appropriate selection.
- **Animation → Cinematic** handles moving shots. In **Animate**, the timeline's **Animated Properties** menu adds keys to individual properties, including [link controls](SCENE_LINKS.md#animate-one-copy).
- **File → Import** opens structures and other supported files. **File → Export** is where you render a still, pack linked projects or [save animation tracks](ANIMATION_JSON.md). What appears depends on the open format.

## By task

- **Character** — [Pose library and arm widths](SKINS.md), [source animation and local poses](SCENE_LINKS.md#pose-a-player), [review or pin](SCENE_LINKS.md#update-or-pin), [recover paths](SCENE_LINKS.md#when-files-move).
- **Surface** — [Overrides, Art Keys, outlines and Shadow Catcher](WORKFLOWS.md#materials), [alpha, MER and flipbooks](WORKFLOWS.md#texture-modes-and-flipbooks), [graphs and subgraphs](GRAPH.md).
- **Set** — [Blocks, layers and packs](TERRAIN.md), [brushes](TERRAIN.md#paint-with-world-brush), [live Features](TERRAIN.md#grow-an-oak), [clouds, particles and shafts](WORKFLOWS.md#sky-and-fog).
- **Delivery** — [Text and fonts](WORKFLOWS.md#scene-text), [Bloom, passes and framing](WORKFLOWS.md#frame-and-export), [shots, recording and recovery](MOTION.md), [slow or blank output](TROUBLESHOOTING.md#speed).

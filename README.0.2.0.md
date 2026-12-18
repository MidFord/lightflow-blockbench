> [!NOTE]
> **Reframed documentation preview.** This page describes the 0.2.0 workflow, not a new download. Check [GitHub Releases](https://github.com/MidFord/lightflow-blockbench/releases) for the versions you can install today.

<div align="center">

<img src="assets/readme/0.2.0/release-media/brand/logo/lightflow-reframed.webp" width="560" alt="Lightflow: Reframed">

**Lightflow 0.2.0 · Reframed**
*Your worlds, reframed.*

<img src="assets/readme/0.2.0/hero/night-time-lightflow.webp" width="660" alt="Steve holds a sword high above a crowd of zombies. A small yellow lantern lights the ledge.">

<sub><b>Night Time: Fireworks</b> · Made with Lightflow</sub>
<br>
<sub>No external post-processing.</sub>

</div>

I started Lightflow because I wanted prettier renders without leaving Blockbench. Then I wanted a whole scene: characters I could pose, a world I could edit, and a camera I could actually move. At some point "just one more plugin" stopped being a convincing explanation.

**Lightflow 0.2.0 · Reframed** lets me keep a character in his own project and direct the shot in another. Here's what that looks like.

[Install or update](#install-or-update) · [Everything new since 0.1.0](docs/releases/WHATS_NEW_0.2.0.md) · [Gallery](#gallery)

## <img src="assets/readme/0.2.0/brand/icons/scene-links.png" width="32" alt=""> Meet Dummy

<p align="center"><img src="assets/readme/0.2.0/dummy/dummy-waving.gif" width="460" alt="Dummy waves hello."></p>

*Hi. I live in `dummy.bbmodel`. Apparently I'm needed in `demo.bbmodel`. Again.*

I saved the set, opened **Edit → Create in scene → Link a scene…** and brought him in. Ten pose snapshots later, I had a walk. I could change the timing, move him or dress a second copy differently without touching his original file.

<p align="center"><img src="assets/readme/0.2.0/dummy/captures/wanderer-export.gif" width="700" alt="Dummy walks in a loop made from ten Scene Links pose snapshots."></p>

*Wanderer · Ten poses in 2.75 seconds.*

If I need Dummy twice, I link him twice. I can put a shield in one hand, change the other player's armor and key just the first shield on the timeline. On Desktop, **Scene Links** keeps those choices on the copy. When I change the original, I can review the difference, update one instance and pin the revision I liked on the other.

**Designer** is where I decide what the person using the model gets to touch. A gate has two hinges. I want one slider. Wire the two sides to the same control, reverse one, and the next artist can open the gate without ever seeing my expressions.

[Make that gate](docs/DESIGNER.md) · [Pose two players](docs/SCENE_LINKS.md#pose-a-player) · [More things to build](docs/LINK_RECIPES.md) · [Pack the set for someone else](docs/SCENE_LINKS.md#move-the-scene)

## <img src="assets/readme/0.2.0/brand/icons/main.png" width="32" alt=""> Give him a torch

<p align="center"><img src="assets/readme/0.2.0/dummy/captures/torch-lighting.gif" width="700" alt="Dummy lights a torch and the scene lights up."></p>

The fun part is deciding where the light stops. In **Rendercraft** I can give the rim its own **Art Key**, take light away with a Darklight and check the glow against the sky. **CineFlow** grew out of Lightflow PBR. I'd try it on the same shot before changing a single light.

<p align="center"><img src="assets/readme/0.2.0/release-media/comparisons/cineflow-creeper-comparison.webp" width="100%" alt="A Creeper rendered in Lightflow PBR (0.1.0, left) and in CineFlow (0.2.0, right)."></p>

*Lightflow PBR on the left, CineFlow on the right.* [Compare all four pairs](docs/GALLERY.md#then-and-now) · [Choose a look](docs/WORKFLOWS.md#materials)

### Just the tip of the torch

A torch needs one bright end. In the **Material** panel I can give just that face a different finish. To make a finish I can use again, I open **More modes → Material**, copy a material and try it under a test light in **Material Studio**. **Shader Graph** gives me another way to build it, with nodes.

[Change one face](docs/MATERIALS.md) · [Make a reusable material](docs/MATERIAL_STUDIO.md) · [Tint a texture with nodes](docs/GRAPH.md)

## <img src="assets/readme/0.2.0/brand/icons/terrain.png" width="32" alt=""> Move the tree a little to the left

In **Terrain Render** I can paint a hillside with World Brush and place a live oak. I widened the canopy, checked the silhouette from the camera and baked it to blocks. Now I can take out the one block in front of Dummy's face.

[Grow an oak, change its seed and bake it](docs/TERRAIN.md#grow-an-oak). Bring your own packs. Some Bedrock Features can only be stored or edited.


![The Birch tree is a live Feature. Position, seed and height are editable in the left panel.](assets/readme/0.2.0/release-media/demos/terrain-feature-live.webp)

*Floating Island with Bare Bones, before baking. The tree is still a Feature, with live controls for seed, height and placement.*

![The same Birch tree at the same angle. The Outliner shows a block layer instead of a Feature, and the drawing tools are available.](assets/readme/0.2.0/release-media/demos/terrain-feature-baked.webp)

*After Bake: the same tree is an editable Terrain layer.*

## <img src="assets/readme/0.2.0/brand/icons/cinematic.png" width="32" alt=""> Keep the camera rolling

**Render Frame** lets me compose while I work. **Environment** sets the time of day, **Atmosphere** puts dust in the light and **Scene Text** puts a title in the scene. I can save a still in Studio Render or use **Record viewport** in Cinematic for a loop.

<p align="center"><img src="assets/readme/0.2.0/dummy/captures/dummy-dance.gif" width="700" alt="Dummy dances in the exported viewport recording."></p>

*I asked for a walk cycle.*

[Frame a still](docs/WORKFLOWS.md#frame-and-export) · [Record a clip](docs/MOTION.md) · [Make a shader graph](docs/GRAPH.md)

## Install or update

Use the **v0.2.0** entry in [Releases](https://github.com/MidFord/lightflow-blockbench/releases). If it isn't listed, the older five-module catalog won't install the tools on this page. [Check the available builds](docs/INSTALLATION.md#get-reframed).

**Online (Desktop or Web)**

1. Under **Assets**, get the standalone `lightflow_hub.js`. On Desktop, use **File → Plugins → Load Plugin from File**. On Web, copy the raw URL of the tagged `lightflow_hub.js` and use **Load Plugin from URL**.
2. Open **Tools → Lightflow Hub → Installation and updates**. Choose **GitHub → Releases** and select **v0.2.0**.

**Offline (Desktop)**

1. Under **Assets**, get `lightflow-0.2.0.zip` and extract the whole folder. Load the included `lightflow_hub.js`.
2. In Hub, choose **Local folder** and select the extracted folder containing `lightflow.manifest.json`. Keep it for later updates or reinstalls.

In Hub, choose **Home → Install essentials** if you're new. If you're upgrading, back up your projects, presets and linked files first, then use **Check for updates** or the migration action Hub offers. Rolling back the plugins doesn't roll back a project saved with the newer version. [Installation and rollback guide](docs/INSTALLATION.md)

<a name="first-render"></a>

[Make your first PNG](docs/FIRST_RENDER.md) · [Pick a project](docs/README.md) · [Quick tips](docs/TIPS.md)

## Before a long render

- The essentials start at Blockbench 4.9. Scene Links needs Desktop. Terrain needs 5.0 and Skin Workshop needs 5.2. Visual Shader Graph and Terrain are beta. Cinematic is experimental.
- The first Rendercraft frame can take longer than the next one, especially with linked terrain. Save first and lay out a heavy set in Classic. Switch back for the lighting check.
- Record a few seconds before a long export. The built-in recorder doesn't require FFmpeg, but available codecs depend on the device. H.264 MP4 drops transparency. Use PNG if you need alpha. [Limits and fixes](docs/TROUBLESHOOTING.md)

## Gallery

These are the first three pieces in the Reframed gallery, rendered in Blockbench with Lightflow and featuring skins from the community. I'll keep updating this gallery as more scenes are finished.

<p align="center">
  <img src="assets/readme/0.2.0/gallery/the-backrooms.webp" width="100%" alt="A group of players scatters through a maze of yellow hallways as a spider drops from above."><br>
  <sub><b>01 · THE BACKROOMS</b></sub>
</p>

<p align="center">
  <img src="assets/readme/0.2.0/gallery/treehouse.webp" width="100%" alt="Friends read and rest in a lantern-lit treehouse while a pig crosses the rug and moonlight falls through the window."><br>
  <sub><b>02 · TREEHOUSE</b></sub>
</p>

<p align="center">
  <img src="assets/readme/0.2.0/gallery/hold-the-line.webp" width="100%" alt="Players with shields and weapons face Minecraft mobs on a green backdrop. A phantom dives overhead; the title reads Hold the Line!"><br>
  <sub><b>03 · HOLD THE LINE!</b></sub>
</p>

[Visit the growing gallery](docs/GALLERY.md) · [Report a bug](https://github.com/MidFord/lightflow-blockbench/issues)

## A note from me

Lightflow has been an idea in my head since 2021. Even the name came from something pretty simple. *Light* + *Workflow*. I thought it sounded nice. Little did I know what I was getting myself into.

I've lost count of how many times a “quick little change” turned into an entire night of work. And now people I've never even met are using it to bring their own ideas to life. I think that's my favorite part of this whole journey.

Thank you for showing me your renders, reporting bugs, telling a friend and helping me keep working on this. Lightflow is free to use, and always will be. ♡

**Catch the Light.**

[Artwork](assets/PROVENANCE.md) · [License](LICENSE) · [Credits and notices](THIRD_PARTY_NOTICES.md)

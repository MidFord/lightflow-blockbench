<div align="center">

<img src="assets/readme/0.2.0/release-media/brand/logo/lightflow-reframed.webp" width="600" alt="Lightflow: Reframed">

### Lightflow 0.2.0 · Reframed

*Your worlds, reframed.*

<img src="assets/readme/0.2.0/hero/night-time-lightflow.webp" width="680" alt="Steve raises a sword over a crowd of zombies beside a small yellow lantern under a starry sky.">

<sub><b>Night Time: Fireworks</b> · Rendercraft in Blockbench · No external post-processing</sub>

**[Install or update](#install-or-update)** · **[Gallery](#gallery)** · **[Everything new since 0.1.0](docs/releases/WHATS_NEW_0.2.0.md)**

</div>

I started Lightflow because I wanted prettier renders without leaving Blockbench. Then I wanted characters I could pose. Then a world I could edit. Then a camera I could actually move. At some point, I wanted to make the whole shot there.

**Reframed** is about keeping the whole shot editable. A character can stay in his own file while I direct him in another. I can change one face without touching the rest of the model. And yes, I can finally move the tree a little to the left.

## What's new at a glance

<table>
<tr>
<td width="25%" align="center"><a href="#characters"><img src="assets/readme/0.2.0/brand/icons/scene-links.png" width="48" alt=""><br><b>Characters</b></a><br><sub>Direct each copy of one rig</sub></td>
<td width="25%" align="center"><a href="#light-and-materials"><img src="assets/readme/0.2.0/brand/icons/main.png" width="48" alt=""><br><b>Light &amp; Materials</b></a><br><sub>From one glowing face to an ink print</sub></td>
<td width="25%" align="center"><a href="#terrain"><img src="assets/readme/0.2.0/brand/icons/terrain.png" width="48" alt=""><br><b>Terrain</b></a><br><sub>Paint blocks and shape live trees · Beta</sub></td>
<td width="25%" align="center"><a href="#camera-and-output"><img src="assets/readme/0.2.0/brand/icons/cinematic.png" width="48" alt=""><br><b>Camera &amp; Output</b></a><br><sub>Frame a still or let the shot move</sub></td>
</tr>
</table>

<a name="characters"></a>

## Meet Dummy

<p align="center"><img src="assets/readme/0.2.0/dummy/dummy-waving.gif" width="380" alt="Dummy waves hello."></p>

*Hi. I live in `dummy.bbmodel`. Apparently I'm needed in `demo.bbmodel`. Again.*

With **Scene Links**, I can use the same rig twice and give each copy its own pose, outfit and timing. Give one a shield and send the other into the same fight empty-handed. I should probably fix that.

<p align="center"><img src="assets/readme/0.2.0/release-media/demos/scene-links-r06.webp" width="100%" alt="The EYES ON TARGET cast, with one linked actor selected in the Scene Links panel."><br>
<sub><b>EYES ON TARGET!</b> · One shared rig, individual characters.</sub></p>

**Designer** is where I decide what the next artist gets to touch: a shield switch, a wardrobe or a lantern angle, right on the rig. When I edit the original, I can review the change, update one copy and keep the revision I liked on the other. Scene Links and Designer are optional and require Desktop.

<p align="center"><img src="assets/readme/0.2.0/dummy/captures/wanderer-export.gif" width="620" alt="Dummy walks in a loop."><br>
<sub><b>Wanderer</b> · Ten snapshots, one little walk.</sub></p>

[Pose two players](docs/SCENE_LINKS.md#pose-a-player) · [Build a control in Designer](docs/DESIGNER.md) · [Follow the illustrated walkthrough](docs/SCENE_LINKS.md#prepare-a-player-link-step-by-step)

<a name="light-and-materials"></a>

## Give him a torch

<p align="center"><img src="assets/readme/0.2.0/dummy/captures/torch-lighting.gif" width="620" alt="Dummy raises a torch and warm light spreads across his face."></p>

The fun part is deciding where the light stops. In **Rendercraft**, I can put an **Art Key** on the rim and use a **Darklight** to take light away. **CineFlow** grew out of Lightflow PBR. Try it on the same shot before moving a single light.

<p align="center"><img src="assets/readme/0.2.0/release-media/comparisons/cineflow-creeper-comparison.webp" width="100%" alt="A Creeper in Lightflow PBR 0.1.0 on the left and CineFlow 0.2.0 on the right."><br>
<sub>Same Creeper, different light. <b>Lightflow PBR</b> on the left, <b>CineFlow</b> on the right. <a href="docs/GALLERY.md#then-and-now">See all four comparisons.</a></sub></p>

### Just the tip of the torch

One face can glow. Another can keep its original finish. In the **Material** panel, an **Override** says which part of the model gets the change. In **More modes → Material**, **Material Studio** is where I make that finish reusable and try it under test lights.

<p align="center"><img src="assets/readme/0.2.0/release-media/demos/studies/ink-print.webp" width="100%" alt="Ford Wells in the Sunday Press two-ink material, with its controls beside the model."><br>
<sub><b>Sunday Press</b> · Two inks, halftone and the original texture.</sub></p>

**Visual Shader Graph** (Beta) lets me build a look with nodes instead. For **Indigo Ghost**, the blue breaks into bands and fades out in square holes. The pale edge is the page underneath, not white paint.

<p align="center"><img src="assets/readme/0.2.0/release-media/demos/studies/indigo-graph.webp" width="100%" alt="Indigo Ghost fades across a book, with the graph visible beside the preview."><br>
<sub><b>Indigo Ghost</b> · Color, interference and cutout in Visual Shader Graph.</sub></p>

[Change one face](docs/MATERIALS.md) · [Make a reusable material](docs/MATERIAL_STUDIO.md) · [Download Sunday Press](docs/presets/sunday-press.samat) · [Open Indigo Ghost](docs/GRAPH.md)

<a name="terrain"></a>

## Move the tree a little to the left

In **Terrain Render** (Beta), I can paint a hillside with World Brush, place a live tree and change its height or seed while I check the silhouette. Once it looks right, I bake it to blocks and remove the one leaf in front of the camera. You know the one.

<table>
<tr>
<td width="50%"><img src="assets/readme/0.2.0/release-media/demos/terrain-feature-live.webp" alt="A live birch Feature on Floating Island with its seed, height and placement controls."><br><sub><b>Before Bake</b> · Seed, height and placement are still live.</sub></td>
<td width="50%"><img src="assets/readme/0.2.0/release-media/demos/terrain-feature-baked.webp" alt="The same birch at the same angle, now shown as a Terrain block layer."><br><sub><b>After Bake</b> · The same tree, now editable block by block.</sub></td>
</tr>
</table>

[Grow and bake a tree](docs/TERRAIN.md#grow-an-oak) · [Terrain guide and supported formats](docs/TERRAIN.md)

<a name="camera-and-output"></a>

## Keep the camera rolling

**Environment** gives me a sky, **Atmosphere** puts dust in the light, and **Scene Text** puts the title in the scene. **Studio Render** goes from the framing guide to the finished PNG. Leave a little room around the glow.

<p align="center"><img src="assets/readme/0.2.0/release-media/demos/studio-finished-png-lantern.webp" width="100%" alt="The lantern in Studio Render with its glow clear of the frame."><br>
<sub><b>Studio Render</b> · The little lantern that gave me the idea for Lightflow's logo.</sub></p>

For a moving shot, **Lightflow Cinematic** (Experimental) adds cameras, cuts and recording. I like to test a few seconds before recording a long clip, especially if a linked character changes pose at a cut.

<p align="center"><img src="assets/readme/0.2.0/dummy/captures/dummy-dance.gif" width="540" alt="Dummy dances in a viewport recording."><br>
<sub>I asked for a walk cycle.</sub></p>

[Frame and export a still](docs/WORKFLOWS.md#frame-and-export) · [Record a clip](docs/MOTION.md)

<details>
<summary><b>One more for the cast: Skin Workshop</b></summary>
<br>
<img src="assets/readme/0.2.0/release-media/demos/skin-workshop-player-midford327.webp" width="100%" alt="The MidFord327 skin in Wide and Slim previews in Skin Workshop.">
<p>That's my own skin, Wide and Slim. <a href="docs/SKINS.md">Preview and prepare yours</a> (Blockbench 5.2+).</p>
</details>

## Gallery

Three pieces from the Reframed gallery, made in Blockbench with Lightflow and featuring skins from the community.

<p align="center"><img src="assets/readme/0.2.0/gallery/the-backrooms.webp" width="100%" alt="Players scatter through yellow corridors as a spider drops from above."><br>
<sub><b>01 · THE BACKROOMS</b></sub></p>

<p align="center"><img src="assets/readme/0.2.0/gallery/treehouse.webp" width="100%" alt="Friends relax in a lantern-lit treehouse while a pig crosses the rug."><br>
<sub><b>02 · TREEHOUSE</b></sub></p>

<p align="center"><img src="assets/readme/0.2.0/gallery/hold-the-line.webp" width="100%" alt="Players with shields and weapons face Minecraft mobs; a phantom dives overhead."><br>
<sub><b>03 · HOLD THE LINE!</b></sub></p>

### Community skin credits

Thank you to everyone who shared a skin for these scenes. ♡

| Scene | Minecraft usernames |
| --- | --- |
| **The Backrooms** | `wFanta`, `TheCubitoIsHere`, `TheBMG4182`, `FunnyAnar`, `cy_noo`, `SirHunt_` |
| **Treehouse** | `Heybrine`, `RedKingMTX`, `tjlock`, `DeviousDRAE`, `p2pe`, `BukuuSaber` |
| **Hold the Line!** | `ArthurB_346`, `AxeSoulVA`, `ISammer`, `sergisvk`, `Armangamer357`, `TheErkaswyMC`, `FregberMaxRus`, `Zombi6019`, `ItIsRikot`, `Jochuah`, `JVSMx`, `oErrex` |

[Skin credits by scene](docs/GALLERY.md#gallery-skin-credits) · [See how the shots were made](docs/GALLERY.md) · [Artwork and asset credits](assets/PROVENANCE.md)

## Install or update

**New here?** You only need [the five essentials](docs/INSTALLATION.md#get-reframed) for a still. Get **`lightflow-0.2.0.zip`** from [Reframed's release assets](https://github.com/MidFord/lightflow-blockbench/releases), extract the folder and load its Hub in Blockbench Desktop. [Use the online route for Web or GitHub updates](docs/INSTALLATION.md#install-or-update-through-hub).

**Coming from 0.1.0?** Save every tab and [back up the entire scene folder](docs/INSTALLATION.md#upgrade-from-the-first-preview), including links and textures. Test the update on a copy. Reinstalling the old plugin won't undo a new project save.

The suite is **0.2.0**. Hub and the plugins in this set show **3.4.0** in Blockbench. **Terrain Render** and **Visual Shader Graph** are Beta. **Cinematic** is Experimental. [Check requirements for each tool](docs/MODULES.md).

<a name="first-render"></a>

[Make your first PNG](docs/FIRST_RENDER.md) · [Artist manual](docs/README.md) · [Full changelog](CHANGELOG.md)

## A note from me

Lightflow has been an idea in my head since 2021. Even the name was simple. *Light* + *Workflow*. I thought it sounded nice. Little did I know what I was getting myself into.

After I finally got the shadows to land right on angled faces, I picked a little lantern on a whim. That's where I got the idea for the logo. I made it in Lightflow, too. :)

I've lost count of how many “quick little changes” turned into a whole night of work. Now people I've never met are using it to make their own things. That's still my favorite part. If you make something with it, [I want to see it](https://x.com/ford_mid_wells). Lightflow is free to use, and always will be. ♡

<p align="center"><img src="assets/readme/0.2.0/brand/lantern-loading.gif" width="100" alt="The Lightflow lantern, glowing."><br>
<b>Catch the Light.</b></p>

[License](LICENSE) · [Artwork and credits](assets/PROVENANCE.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

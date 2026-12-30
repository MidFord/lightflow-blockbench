# Lightflow for Blockbench

<p align="center">
  <a href="README.0.2.0.md"><img src="assets/readme/0.2.0/release-media/brand/logo/lightflow-reframed.webp" width="500" alt="Lightflow: Reframed"></a>
</p>

<p align="center">
  <a href="https://github.com/MidFord/lightflow-blockbench/releases/latest"><img alt="Latest stable release" src="https://img.shields.io/github/v/release/MidFord/lightflow-blockbench?style=flat-square&amp;label=Stable&amp;color=2ea6a6"></a>
  <a href="#start-here"><img alt="Blockbench 4.9+" src="https://img.shields.io/badge/Blockbench-4.9%2B-3b82f6?style=flat-square"></a>
  <a href="docs/INSTALLATION.md"><img alt="Install with Lightflow Hub" src="https://img.shields.io/badge/Install-with%20Lightflow%20Hub-3b82f6?style=flat-square"></a>
  <a href="LICENSE"><img alt="Apache 2.0 license" src="https://img.shields.io/badge/License-Apache%202.0-6b7280?style=flat-square"></a>
  <a href="https://ko-fi.com/midford327"><img alt="Support Lightflow on Ko-fi" src="https://img.shields.io/badge/Support%20Lightflow-Ko--fi-FF5E5B?style=flat-square&amp;logo=kofi&amp;logoColor=white"></a>
</p>

<p align="center">
  <a href="docs/GALLERY.md"><img src="assets/readme/0.2.0/hero/night-time-lightflow.webp" width="680" alt="Steve raises a sword over a crowd of zombies beside a yellow lantern under a starry sky."></a><br>
  <sub><b>Night Time: Fireworks</b> · Rendercraft in Blockbench · No external post-processing</sub>
</p>

I made Lightflow for that moment when the model is finished and the picture in my head still looks better. Now I can move the light, paint the sky and save the shot as a PNG without leaving [Blockbench](https://www.blockbench.net/). It's free and open source.

**[Install or update](#start-here)** · **[Make your first PNG](docs/FIRST_RENDER.md)** · **[See Reframed 0.2.0](README.0.2.0.md)** · **[Artist manual](docs/README.md)**

## Start here

For a still, all you need is Blockbench **4.9 or newer**, WebGL and the five essentials. Desktop is the easiest place to start.

1. In [GitHub Releases](https://github.com/MidFord/lightflow-blockbench/releases), open **v0.2.3 → Assets**. Download and extract **`lightflow-0.2.3.zip`**. It's not the automatic **Source code** ZIP.
2. In Blockbench, go to **File → Plugins → Load Plugin from File** and choose the extracted **`lightflow_hub.js`**.
3. Open **Tools → Lightflow Hub → Installation and updates → Local folder → Choose folder**. Choose the folder containing **`lightflow.manifest.json`**, with **`dist`** still inside. Then go to **Home → Install essentials**.

**Already on Lightflow 0.1.0?** [Back up and upgrade a copy of your scene](docs/INSTALLATION.md#upgrade-from-the-first-preview). On **Web**, or if you'd rather update through GitHub, [use the online Hub instructions](docs/INSTALLATION.md#install-or-update-through-hub).

## A little more than a viewport

<p align="center">
  <img src="assets/readme/0.2.0/dummy/captures/torch-lighting.gif" width="600" alt="Dummy raises a torch; the light reaches his face."><br>
  <sub>Light the model, shape the shadow and decide what belongs in the frame.</sub>
</p>

You can keep a model simple or build the whole shot: linked characters, editable terrain, a sky that changes with the light, materials that make individual faces behave differently, cameras and a final image. [See what changed in Reframed](README.0.2.0.md).

## Your first render

[![A simple cream-colored block with a red stripe casts a shadow across its floor.](assets/readme/0.2.0/release-media/first/plinth.webp)](docs/FIRST_RENDER.md)

Two cubes, one light, one shadow that actually touches the floor. [Follow the guide from an empty project to an HD PNG](docs/FIRST_RENDER.md), then try it on a model you already like.

## What are you making?

| I want to… | Start here |
| --- | --- |
| Light my model or change the mood | [Lights and shadows](docs/WORKFLOWS.md#lights-and-shadows) · [Sky and fog](docs/WORKFLOWS.md#sky-and-fog) |
| Make one part glow, lose its bevel or ignore the lights | [Material Overrides](docs/MATERIALS.md) |
| Invent a finish I can use again | [Material Studio](docs/MATERIAL_STUDIO.md) · [Visual Shader Graph](docs/GRAPH.md) (Beta) |
| Put two characters in one shot | [Scene Links](docs/SCENE_LINKS.md#pose-a-player) · [Designer controls](docs/DESIGNER.md) · [Skin Workshop](docs/SKINS.md) |
| Edit the ground under my characters | [Terrain Render](docs/TERRAIN.md) (Beta) |
| Frame a thumbnail or make a short clip | [Studio Render](docs/WORKFLOWS.md#frame-and-export) · [Cinematic](docs/MOTION.md) (Experimental) |

Hub installs **Light Manager, Shader Architect, Environment, Atmosphere** and **Studio Render** as the essentials. Add the rest when a shot asks for them. [See where each tool lives and what it needs](docs/MODULES.md). Scene Links and Designer require Desktop. Lightflow renders *in* Blockbench; exporting a model to a game doesn't take the renderer with it.

## Made with Lightflow

[![Players scatter through the yellow corridors of The Backrooms as a spider drops from above.](assets/readme/0.2.0/gallery/the-backrooms.webp)](docs/GALLERY.md)

*The Backrooms*. If you'd rather stay somewhere warm, [there's a treehouse in the gallery](docs/GALLERY.md), too.

## Show me what you're making

If something looks wrong, try [Troubleshooting](docs/TROUBLESHOOTING.md) or [open an issue](https://github.com/MidFord/lightflow-blockbench/issues) with your versions, a screenshot and the smallest scene you can share. If something looks right, I want to see that too. I'm [@ford_mid_wells](https://x.com/ford_mid_wells). ♡

## Support Lightflow

If Lightflow improves your Blockbench workflow and you would like to help support continued development, testing, documentation, and future releases, you can support the project on Ko-fi:

[![Support Lightflow on Ko-fi](https://img.shields.io/badge/Support%20Lightflow-Ko--fi-FF5E5B?style=flat-square&logo=kofi&logoColor=white)](https://ko-fi.com/midford327)

Support is completely optional and does not affect access to Lightflow or its features.

**Created by MidFord.** [Artwork and credits](assets/PROVENANCE.md) · [Apache 2.0](LICENSE) · [Notice](NOTICE) · [Third-party licenses](THIRD_PARTY_NOTICES.md)

Lightflow is an independent project. Blockbench, Mojang Studios and Microsoft don't sponsor or endorse it. Their names and trademarks belong to their respective owners.

# Lightflow manual

[Install](INSTALLATION.md) · [What changed in 0.2.0](releases/WHATS_NEW_0.2.0.md) · [Find a control](MODULES.md) · [Fix a problem](TROUBLESHOOTING.md) · [Gallery](GALLERY.md)

**New to Lightflow?** [Make a PNG](FIRST_RENDER.md) with one light and two cubes. You can follow that exercise with the original five essentials. The rest of this manual uses the English interface in **0.2.0 Reframed**. [Check your build](INSTALLATION.md#get-reframed) before looking for a missing tool.

Try an existing model with [three Material Studio finishes](MATERIAL_STUDIO.md#three-material-studies-to-try), or put [Indigo Inlay on one cart panel](GRAPH.md#put-an-inlay-on-one-cart-panel). The editable examples are included.

Looking for screenshots, artwork, GIFs or editable examples? Open the [presentation files](PRESENTATION.md#presentation-files).

## What are you making?

| I want to… | Start here | Then try |
| --- | --- | --- |
| Light a model I finished in Blockbench | [Place the first light](FIRST_RENDER.md#add-the-first-light) | [Soften its shadow](WORKFLOWS.md#lights-and-shadows), [light an edge](WORKFLOWS.md#a-light-just-for-the-edge) |
| Change the finish of just one face | [Use the Material panel](MATERIALS.md) | [Paint emission](WORKFLOWS.md#texture-modes-and-flipbooks), [make a transparent sticker](MATERIALS.md#keep-the-shadow-lose-the-floor) |
| Put two characters in one shot | [Link a model twice](SCENE_LINKS.md) | [Give each copy its own pose](SCENE_LINKS.md#pose-a-player), [key one shield](SCENE_LINKS.md#animate-one-copy) |
| Make a model other artists can direct | [Build a gate with one slider](DESIGNER.md) | [Make a wardrobe](DESIGNER.md#give-a-helmet-a-wardrobe), [browse more setups](LINK_RECIPES.md) |
| Prepare a skin | [Check the sleeves](SKINS.md) | [Save poses with the rig](SKINS.md#keep-a-pose-with-the-player) |
| Build the ground under my characters | [Make a small island](TERRAIN.md) | [Paint a path](TERRAIN.md#paint-with-world-brush), [grow an oak](TERRAIN.md#grow-an-oak) |
| Separate a subject from the background | [Set the time and fog](WORKFLOWS.md#sky-and-fog) | [Add dust in a beam of light](WORKFLOWS.md#rays-and-particles) |
| Make a thumbnail | [Frame a square shot](WORKFLOWS.md#frame-and-export) | [Add a title](WORKFLOWS.md#scene-text), [save a clean version](WORKFLOWS.md#frame-and-export) |
| Make a clip | [Record the viewport](MOTION.md#just-record-the-viewport) | [Move a camera](MOTION.md), [cut two takes together](MOTION.md#more-than-one-take) |
| Build my own material | [Tint a texture with nodes](GRAPH.md) | [Make a copy in Material Studio](MATERIAL_STUDIO.md) |
| Hand off a project | [Pack the linked files](SCENE_LINKS.md#move-the-scene) | [Check it on the other machine](COMPATIBILITY.md) |

## Why are there two buttons called Material?

**Render → Material** changes what a selected object wears. **More modes → Material** opens Material Studio, where you make the finish itself. Likewise, **Designer** creates controls in a source model. The **Scene Links** panel in the receiving scene lets you use them. To find **More modes**, look for the small button next to **Render** on the mode bar. When a mode is active, its name replaces the small icon button. Its arrow still opens the list.

### Keep these distinctions handy

- **Edit** changes the model. **Render** gives you the lighting, material and output panels. **World Render Mode** picks the scene's default look. These are separate choices.
- **CineFlow** is a look. **Cinematic** is the optional tool for moving cameras, shots and recording.
- A **.bbmodel** is the editable project. A **PNG** is one finished frame. Exporting a model to a game doesn't carry Lightflow's renderer with it.

[Shortcuts and small fixes](TIPS.md) · [Vanilla resources](VANILLA_RESOURCES.md) · [Animation exchange](ANIMATION_JSON.md) · [Changelog](../CHANGELOG.md) · [Lightflow home](../README.md)

# One character, two parts

[Lightflow for Blockbench](../README.md) · [Install](INSTALLATION.md) · [See the full gallery](GALLERY.md)

## Presentation files

| Looking for | Open |
| --- | --- |
| Renders and feature captures | [Gallery](GALLERY.md) · [Scene Links in action](../assets/readme/0.2.0/release-media/demos/scene-links-r06.webp) |
| Cover, motion and brand | [Night Time: Fireworks cover](../assets/readme/0.2.0/hero/night-time-lightflow.webp) · [Torch lighting GIF](../assets/readme/0.2.0/dummy/captures/torch-lighting.gif) · [Lantern loading GIF](../assets/readme/0.2.0/brand/lantern-loading.gif) · [Artwork and credits](../assets/PROVENANCE.md) |
| Editable examples | [Amber Glass](presets/amber-glass.samat) · [Copper Glaze](presets/copper-glaze.samat) · [Ink on Paper](presets/ink-on-paper.samat) · [Indigo Inlay](presets/indigo-inlay.lfsg) |
| Version and download | [What's new in Reframed](releases/WHATS_NEW_0.2.0.md) · [Published releases](https://github.com/MidFord/lightflow-blockbench/releases) |

These are the selected presentation files, not the working screenshots or render-test folders.

## One scene to demonstrate

![Players hold their ground beneath a diving phantom](../assets/readme/0.2.0/gallery/hold-the-line.webp)

*Hold the Line!* Look at the hands. Whoever is holding a shield has a different job from whoever is swinging a sword.

Here's a small scene you can make with Lightflow **0.2.0 Reframed** on Blockbench Desktop. Bring one of your own players. You don't need to build an army.

1. **Give the model a choice.** In its source project, put the shield in a group. In **More modes → Designer**, make a **Shield** checkbox. In **Bindings**, choose that group, **Visibility** and the checkbox. Try it in **Preview**. Save the source. [How controls work](DESIGNER.md)
2. **Cast it twice.** Save a separate set, choose **Edit → Create in scene → Link a scene…** twice and pick that player both times. Name the copies **Lookout** and **Runner**. Turn the shield on for Lookout and leave it off for Runner. [Pose the two players](SCENE_LINKS.md#pose-a-player)
3. **Check the picture at phone size.** Turn one body toward the threat and the other away. Keep a gap between the shield and the second face. If the poses disappear against the background, [put a thin rim on one edge](WORKFLOWS.md#a-light-just-for-the-edge) before you add more lights.
4. **Pick a moment.** Save a still with [Studio Render](WORKFLOWS.md#frame-and-export). Or [key the shield](SCENE_LINKS.md#animate-one-copy) so it comes up one beat before the hit. If you want a loop, [record the viewport](MOTION.md#just-record-the-viewport).


![Eight linked characters share the PLAYER source. ARC_ns is selected and the Links panel shows settings for this copy.](../assets/readme/0.2.0/release-media/demos/scene-links-r06.webp)

*EYES ON TARGET uses eight linked players on one set. The viewport, Outliner and This copy inspector are open together.*

**No character yet?** Start with [one light and two cubes](FIRST_RENDER.md). To try Scene Links without a rig, [make two signs](SCENE_LINKS.md). More ideas: [a gate, a windmill, a departure board](LINK_RECIPES.md).

See [what changed in Reframed](releases/WHATS_NEW_0.2.0.md) and [which modules you need](MODULES.md). If you post a shot, I'd love to see it. [@ford_mid_wells](https://x.com/ford_mid_wells)

[Artwork and credits](../assets/PROVENANCE.md) · [Independent community project](../README.md)

# <img src="../assets/readme/0.2.0/brand/icons/main.png" width="26" alt=""> Small fixes I use while framing a shot

[Manual](README.md) · [Find a control](MODULES.md) · [Troubleshooting](TROUBLESHOOTING.md)

[Lighting](#before-changing-the-lighting) · [Outliner](#when-the-outliner-gets-long) · [Export](#before-exporting) · [Preview preferences](#preview-preferences)

## Before changing the lighting

- **Save the camera first.** On the Studio Render frame toolbar, choose **Camera Presets → Project presets → Save Current Camera...**. Change one light and return to that exact camera. A better angle can fool you into keeping a worse light.
- **Read it small.** Reduce the picture until it's about as wide as a phone. If you can no longer tell whose hand is holding the sword, move the arm or turn the camera. More Bloom won't open that gap.
- **Give the shadow somewhere to land.** Hide the viewport ground guide. If the ground disappears, you need a real receiving surface. [Make one](FIRST_RENDER.md#build-the-set) or [keep just its shadow](MATERIALS.md#keep-the-shadow-lose-the-floor).
- **Make the fill earn its place.** Turn off every light except the key. Add the others back one at a time. A fill that removes the difference between two sides of a block is working against the shape.
- **Match the rim to the shot.** For a thin strip at a shoulder, try changing the Art Key's **Rim width (%)** before its strength. For a corner that breaks in two, compare **Continuous** with **Classic**. [Check the edge](WORKFLOWS.md#a-light-just-for-the-edge).
- **Leave the monitor alone.** Viewport **Brightness** changes Blockbench's preview. Studio **Exposure** belongs to the image. Check the exported PNG before changing both.

## When the Outliner gets long

- **Name the part, then link it.** A group called **Left hinge** is easier to find in Designer than three groups called **Cube**. Rename the linked roots for the shot: **West gate**, **East gate**. Read those names in **Update from source** before applying a change.
- **Use the original as a test.** If the source player still has both feet planted in a walk, fix the pose there. If only the linked player is stuck, inspect [which branches have a Pose binding](DESIGNER.md#pose-a-whole-rig).
- **Keep the work when a hand is wrong.** Right-click the binding folder and choose **Unassign bindings** rather than deleting the rules. Reassign it to the right hand. [Swap two occupied targets](DESIGNER.md#find-and-repair-a-binding).
- **Reset one thing.** Right-click the changed control in **This copy**. To remove an override on a single face choose **Element Material**. To reset the whole object's material inheritance choose **Global Material**. None of those clears a keyframe.
- **Use a texture as a seam test.** Paint a stripe across an arm before changing the skin width. Keep the stripe on a spare texture, not the submitted skin.

## Before exporting

- **Inspect alpha twice.** Open the PNG on dark gray, then on white. Bright fringes and black squares rarely show equally well on both.
- **Make a clean version.** For a title in **2D Overlay**, check **Clean master** in the Studio viewer. A word painted into the model texture isn't an overlay.
- **Watch the cut at normal speed.** Scrub one frame before and after it as well. Check the camera, name tags, lighting and the first frame of any particle effect.
- **Try a small batch.** Render a few frames at the intended crop. Before a long take, check the output name and destination, then the first and last frame. Keep PNGs if you need transparency or a resumable take.
- **Move a copy, not the only copy.** Verify the [Scene Bundle ZIP](SCENE_LINKS.md#move-the-scene), extract it into a different folder and open it with the originals unavailable. Fonts and external packs may still be needed.

## Preview preferences

Open Blockbench **Settings… → Lightflow**. **Show light bounds**, **Preview Key Lights and Glow Rim** and **Viewport Gamma** change what you see while working, not the saved lighting or export. Gamma above 1 brightens preview midtones. If your build shows **Faster Rendercraft startup**, changing it takes effect after a restart. It does not change the scene settings; keep a copy and compare the look before a final export.

![The Lightflow category in Blockbench Settings shows light bounds, Rendercraft startup, key-light preview and viewport gamma.](../assets/readme/0.2.0/release-media/demos/lightflow-preferences.webp)

*The Lightflow category in Blockbench Settings. These controls belong to your profile, not the project.*

[More things to build with Scene Links](LINK_RECIPES.md) · [Something still looks wrong](TROUBLESHOOTING.md)

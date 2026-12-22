# Something looks wrong

[Manual](README.md) · [Start with two cubes](FIRST_RENDER.md)

| What you see | Start with |
| --- | --- |
| Hub won't install, or a tool is missing | [Hub](#hub) |
| No shadow, a flat face or odd edges | [Light](#light) |
| Slow orbit, a long first frame or stuttering | [Speed](#speed) · [Read a frame](#read-a-frame) |
| Wrong surface, sky or texture | [Materials and sky](#materials-and-sky) |
| Missing links or controls | [Scene Links and Designer](#scene-links-and-designer) |
| Failed render or export | [Output](#output) |
| None of the above | [Still stuck?](#still-stuck) |

## Hub

**404, GitHub limit, timeout or an empty catalog?** Check the version in [Releases](https://github.com/MidFord/lightflow-blockbench/releases). The original v0.1.0 tag lacks a manifest. Select the Hub 1.0.1 release for those five modules. A pinned version may show its cached catalog. Automatic Stable waits for a fresh list. Stop retrying until the limit clears. Check the source and version again before installing.

If Reframed is listed, use its [extracted ZIP on Desktop](INSTALLATION.md#get-reframed). For the original preview you can also download the [v0.1.0 source ZIP](https://github.com/MidFord/lightflow-blockbench/tree/v0.1.0) from **Code → Download ZIP**, extract it and [load the five scripts manually](INSTALLATION.md#manual-fallback). On macOS, make sure Blockbench can read the chosen folder. A GitHub 404 won't be fixed by granting wider disk access.

**A panel vanished or a plugin asks for Light Manager?** Check [dependencies and minimums](MODULES.md). Open a 3D project. Check **File → Plugins** for disabled or duplicate files. Switch all modules to one source, save every tab, restart and reopen a copy. If Image Properties won't open either, test with a new texture and the matched essentials before adding other plugins back.

**Hub couldn't install a group of modules.** On Desktop, confirm the requested folder is your Blockbench plugin folder. Cancel if it isn't. Retry from Hub after checking the source. If the update rolls back, check which modules are now installed and enabled before trying again.

**UV is gone.** In Edit select an ordinary textured cube, not a light or a Scene Link. Some Lightflow inspectors temporarily use that space. If UV is still gone, check the tabs and [workspace layout](INSTALLATION.md#where-did-the-new-tools-go) before resetting all of Blockbench.

## Light

**No cast shadow.** Toggle the key light's eye. If the bright side never changes, check the viewport look, **Shading**, material and light intensity first. If the bright side changes but there's no shadow, check **Cast Shadows**, the receiving material and the floor. Use **Fit shadows to scene**. A ground guide isn't a modeled floor.

**Bright edge on only one face.** Check the Art Key's influence, included objects and point radius. Compare **Edge lighting → Continuous** with **Classic**. Set the key's rim width back to 100% for the [material's width](WORKFLOWS.md#a-light-just-for-the-edge). Check cutout alpha separately.

## Speed

- **First picture takes forever.** A new look may need shader compilation, textures and shadow maps. Save first. Compare a single opaque cube against your set in Classic. Large Rendercraft scenes with linked Terrain can take minutes or stall. Avoid repeatedly switching looks while the first one is preparing.
- **First picture is fine, orbiting stutters.** [Inspect a frame](#read-a-frame) from the shot that stutters. For linked scenes or terrain, **Tools → Diagnostics → Scene Cost** can help you choose which link to isolate.
- **Everything is dark even after removing plugins.** Check Blockbench **Settings → Preview → Brightness**. Restore your usual value before changing all your lights.

### Read a frame

1. Preview the shot in Lightflow, then open **Tools → Diagnostics → Render Performance**. In **Overview**, click **Refresh**. **Frame CPU submission** is the time spent sending drawing work to the GPU; **Frame GPU** is the time the GPU spent doing that work. Neither number alone tells you the viewport FPS.
2. Use **Frame** to see which pass took time, or **Scene** to inspect the geometry and materials in the shot. If GPU timing is pending, preview another frame and refresh. If it's unavailable, that doesn't mean the GPU took zero time.
3. Test one change at the same camera angle. In this lantern shot, the snapshot points to screen-space effects, not the mesh: try lowering preview ambient occlusion before removing detail from the model. Refresh and compare.

![The lantern's Render Performance overview shows CPU and GPU times, draw calls and the Measurement evidence folder under the suggested bottleneck.](../assets/readme/0.2.0/release-media/performance/render-performance-overview.webp)

## Materials and sky

- **Sky shows through the model.** Test a solid opaque texture with Environment off, then on. Check alpha, texture render mode, material overrides and duplicates. Compare Vanilla with the affected sky from exactly the same angle.
- **Glass turned solid or a sprite has a fringe.** Check the source alpha and the [texture and material modes](WORKFLOWS.md#texture-modes-and-flipbooks). Cutout discards pixels. Blending keeps partial alpha but overlapping surfaces can sort differently. Test a single face first.
- **No sun or moon.** [Restore the four Vanilla images](VANILLA_RESOURCES.md) on this device. A preset doesn't carry the cache.
- **Floating shadow or stripes.** Tighten shadow bounds first. Reduce excessive normal bias for a gap, increase slightly for self-shadowing. Check near and far clipping before increasing resolution.
- **Missing texture after a move.** Reconnect the linked file with **Find**, then check its own texture paths, relative folder structure and pack order. [Inspect the extracted project](SCENE_LINKS.md#when-files-move). A verified archive can still require an external font or pack.

**All the props changed together.** Check **World Render Mode** and which objects share an [override](MATERIALS.md#give-two-objects-the-same-look-then-change-just-one). Duplicate the shared override and assign it to just one prop before editing.

**My new shader doesn't change anything.** Is the sample showing its [last valid preview](MATERIAL_STUDIO.md#when-the-preview-stops-changing)? Compile, save and check the assignment. A draft, a saved world trial and an override on the object can all show different things.

## Scene Links and Designer

| Symptom | Try this first |
| --- | --- |
| No Designer or Link a scene | Open a 3D project on Desktop. Check Scene Links and Light Manager in the [Reframed catalog](INSTALLATION.md#get-reframed). |
| No sliders on an imported model | Select its root. A plain model won't have controls until you [create them in the source](DESIGNER.md), save, then [update the link](SCENE_LINKS.md#update-or-pin). |
| The wrong hand moves | [Swap the binding folders](DESIGNER.md#find-and-repair-a-binding) rather than deleting and rebuilding them. |
| A slider is hiding, or the shield stays invisible | Clear the panel search. Check **Show when**, **Enable when**, the visibility binding, parent visibility and the Outliner eye. Check **Preview** versus the saved default. |
| The torso walks but the feet stay put | [Bind the leg branches](DESIGNER.md#pose-a-whole-rig) that live outside Waist. |
| Two armor choices use the same image | Check UVs and duplicate file names. Pick the thumbnail that inserts a [unique texture ID](DESIGNER.md#give-a-helmet-a-wardrobe). |
| Reset works until I scrub | Look for a key on the [local property track](SCENE_LINKS.md#animate-one-copy). A key can drive the value again. |
| A copy stayed on the old model | Check the instance name and pin before applying the revision. **Find** reconnects a path. **Update** accepts changes. |

## Output

![Studio Render's Output tab shows Resolution, Quality, Background, After Render and Check output over the Lantern project.](../assets/readme/0.2.0/release-media/demos/studio-output-lantern.webp)

*Check output is a preflight, not a render. If a large shot fails, lower Resolution and Quality here before trying again.*

**White frame, crash or oversized image** — Save a copy. Try HD, one sample, Auto tiles and solid background. Disable Bloom and volumes. If that works, raise one setting at a time. Tiling reduces individual render targets but the final image still needs memory. Check Studio's GPU information. On Windows, check **Settings → System → Display → Graphics** for the GPU assigned to Blockbench.

**Glow leaks or the crop shifted** — Compare Full Composition with Render Frame at the same aspect ratio. Check a small PNG at 100% with Bloom off, then with Bloom on. Include display scaling and both images in a report.

**Video export failed or the background is black** — Test several PNG frames over a colored background. H.264 MP4 discards transparency. Keep the image sequence if the codec is unavailable. [Resume a compatible take](MOTION.md#save-and-recover-a-take).

**Wrong name or lettering.** Check the camera preset, project and destination before exporting again. Try the frame toolbar's **Reopen Last Render** if the image already exists. If a title uses Sans Serif unexpectedly, [restore the exact font](WORKFLOWS.md#scene-text) in this Blockbench profile.

## Still stuck?

[Open an issue](https://github.com/MidFord/lightflow-blockbench/issues). Include the installation source, module versions, Blockbench version, OS, GPU, what you expected and the fewest steps that reproduce it. Attach a small shareable scene and a cropped screenshot. Remove personal paths and account details from error text.

# Tint a texture without repainting it

[Manual](README.md) · Visual Shader Graph (beta) · Light Manager + Shader Architect

Start with the [textured block](FIRST_RENDER.md). Save a copy and select just **Block**. The floor will tell us if we applied the material to the wrong thing.

1. Beside **Render** open **More modes → Shader Graph**. In an empty project, choose **Start with Lightflow Surface**. If you already have a graph, use **New Graph** and choose the **Lightflow Surface** preset. **Frame All** brings the output back into view.
2. Follow **Project Texture** and **UV** into **Sample Texture 2D**. Its RGB goes through **Multiply** with **Tint**, then into the surface base color. Alpha bypasses the multiply. Leave that wire alone.
3. Select **Tint**. In **Graph Inspector → Node Settings**, change white to pale blue, for example `#80C8FF`. Leave **Roughness** at its starting value. Choose **Validate** to check the connections. Choose **Compile** to check the shader. Read **Diagnostics** before **Apply → Apply to Selection**.
4. Return to the viewport. The block should turn blue while the floor stays put. With **Live Preview** on, change the tint back to white. The original painted details should still be there. Live Preview follows assignments already made.
5. Save the `.bbmodel` and use **Export Graph** for an editable `.lfsg`. In a copy, use **Import Graph** and compile again. **Export Material** gives you a compiled material for Shader Architect. Keep the graph for editing nodes. A game model export won't carry the graph.

**The entire set went blue?** Undo the global assignment, select Block again and apply to the selection. For black or missing surfaces, check the project's texture, restore the RGB and alpha connections and run **Validate**, then **Compile** with a 3D viewport open.

## Compare the paint with the material

Change the tint back to blue. In the sample preview, switch between **Plane** and **Cube**. Compare a sharp transparent edge on the plane with the way the texture wraps around the cube. Keep the preview lighting the same. If the cutout turns into a rectangle, trace **Alpha** directly from the texture sample to the output. If you only see the previous color, check for a compile error first.

Use **Apply Globally** only when you want the graph as the world's material. Existing local overrides can still cover it. For a single prop, leave the world alone and [assign its material](MATERIALS.md). Saved shaders made here and editable copies made in [Material Studio](MATERIAL_STUDIO.md) belong to different groups in the selector.

## Put an inlay on one cart panel

[Get Indigo Inlay](presets/indigo-inlay.lfsg). This eight-node graph paints a blue ceramic pattern without an image file. The original chest and the other cart pieces keep their own material assignments.

![Indigo Inlay in Shader Graph: face UVs, a checker mask, two color controls and a roughness input, with the cube preview above.](../assets/readme/0.2.0/release-media/demos/studies/indigo-graph.webp)

*This is the sample cube. It previews the pattern before you assign it to a prop.*

1. In **Shader Graph**, import the `.lfsg`. **Frame All** shows the whole graph. **Normalized Face UV** fits the grid to each face; **Checkerboard** supplies the mask, and **Lerp** uses it to mix **Indigo** and **Glaze**.
2. Change **Tile count** from 6 to 4 if the pattern gets too busy at a distance. Use **Roughness** to change the sheen; it doesn't resize the tile. Compile and look for **Preview up to date**.
3. Return to **Render**. Pick the one cart panel in the Outliner and check that nothing else is selected. Open **Material**, set **Override Scope** to **Object** and [create an override](MATERIALS.md#a-porcelain-box-on-a-plain-floor) using **Indigo Inlay** as the base. Do not choose **Apply Globally**.
4. Save the model and export a small still. If the scene preview shows the pattern but your export doesn't, check that a saved local override selects the graph as its base. In this example, the local override produced the inlay in both the scene and the exported frame.

| Original cart | Indigo Inlay on one panel |
| --- | --- |
| ![Chest Minecart at a fixed camera angle before the material override.](../assets/readme/0.2.0/release-media/demos/studies/indigo-base.webp) | ![The same cart with a blue grid on one panel and the remaining surfaces unpainted by the graph.](../assets/readme/0.2.0/release-media/demos/studies/indigo-panel.webp) |

The preset does not need a resource pack. The graph remains editable even after exporting the rendered frame. For other models, look for visible seams on UV edges before applying it to several panels.

## Reuse a branch

Duplicate the graph before experimenting. Select the tint and multiply nodes and choose **Create Sub Graph** to reuse that operation. Check the generated input and output, then compile the parent. Export the parent with its dependencies. Keep vertex changes separate while testing a surface. A valid connection can still exceed a GPU's shader limits. **Keyboard Shortcuts** lists navigation and editing commands.

[Make a dimmer](MATERIAL_STUDIO.md#put-a-dimmer-on-the-material) · [Fix an unexpected silhouette](MATERIALS.md#keep-holes-in-leaves-and-hair)

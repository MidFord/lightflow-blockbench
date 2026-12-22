# <img src="../assets/readme/0.2.0/brand/icons/visual-shader-graph.png" width="26" alt=""> Tint a texture without repainting it

[Manual](README.md) · [Material Studio](MATERIAL_STUDIO.md) · [Assign a finish](MATERIALS.md)

**Visual Shader Graph (Beta)** is an optional module. Install it alongside **Light Manager** and **Shader Architect**. This first graph tints the color without touching the texture's transparent pixels. Later, [Indigo Ghost](#fade-ink-off-a-page) does the opposite: its cutout is part of the effect.

Start with the [textured block](FIRST_RENDER.md). Save a copy and select just **Block**. The floor will tell us if we applied the material to the wrong thing.

1. Beside **Render** open **More modes → Shader Graph**. If you have no graph yet, choose **Start with Lightflow Surface**. If you already have a graph, use **New Graph** and choose the **Lightflow Surface** preset. **Frame All** brings the output back into view.
2. Follow **Project Texture** and **UV** into **Sample Texture 2D**. Its RGB goes through **Multiply** with **Tint**, then into the surface base color. Alpha bypasses the multiply. Leave that wire alone.
3. Select **Tint**. In **Graph Inspector → Node → Properties → Default Color**, change white to pale blue, for example `#80C8FF`. Leave **Roughness** at its starting value. Choose **Validate** to check the connections. Choose **Compile** to check the shader. Read **Diagnostics** before **Apply → Apply to Selection**.
4. Return to the viewport. The cream block takes on a cool tint. The floor should keep its original color. With **Live Preview** on, change the tint back to white. The original painted details should still be there. Live Preview follows assignments already made.
5. Save the `.bbmodel` and use **Export Graph** for an editable `.lfsg`. In a copy, use **Import Graph** and compile again. **Export Material** gives you a compiled material for Shader Architect. Keep the graph for editing nodes. A game model export won't carry the graph.

**The entire set went blue?** Undo the global assignment, select Block again and apply to the selection. For black or missing surfaces, check the project's texture, restore the RGB and alpha connections and run **Validate**, then **Compile** with a 3D viewport open.



## Compare the paint with the material

Change the tint back to blue. In the sample preview, switch between **Plane** and **Cube**. Compare a sharp transparent edge on the plane with the way the texture wraps around the cube. Keep the preview lighting the same. If the cutout turns into a rectangle, trace **Alpha** directly from the texture sample to the output. If you only see the previous color, check for a compile error first.

Use **Apply Globally** only when you want the graph as the world's material. Existing local overrides can still cover it. For a single prop, leave the world alone and [assign its material](MATERIALS.md). Saved shaders made here and editable copies made in [Material Studio](MATERIAL_STUDIO.md) belong to different groups in the selector.

<a id="put-an-inlay-on-one-cart-panel"></a>

## Fade ink off a page

[Get Indigo Ghost](presets/indigo-ghost.lfsg). On a book with two separate pages, blue ink breaks up into static and disappears in square holes. You can see the cream paper underneath. It's a **cutout** on one page, not a blue overlay on the whole shot.

1. In **Shader Graph**, import the .lfsg and choose **Frame All**. **Project Texture** and **UV** feed **Sample Texture 2D**. **Phosphor & static** uses that sample, **Normalized Face UV** and **Phosphor blue** to make the blue print and fixed horizontal streaks.
2. **Ordered fade** uses the face UV, **Fade start** and **Interference** to drive **Alpha**, separately from the color. Start at **Fade start 0.31** and **Interference 0.43**. Higher interference breaks up the edge in horizontal strips. The pattern is locked to the face; there is no time input.
3. Choose **Validate** and **Compile**. If you see a warning triangle, open **Diagnostics** and resolve the warning before judging the preview. Return to **Render**. Select only the turning sheet (named **flip_page2** here). In **Material**, set the scope to **Object** and [create an override](MATERIALS.md#a-porcelain-box-on-a-plain-floor) called **Ghost print**, using **Indigo Ghost** as the base. Set **Alpha Mode** to **Cutout**. Leave **Apply Globally** alone.
4. Put another sheet behind the one you're fading. Orbit a little: the cutout holes should reveal whatever is behind the page, not just change the page's color. Check that the facing page and the cover still use their original materials.

**Want the fade to follow the painted pixel grid?** [Get Indigo Ghost (Texel Grid)](presets/indigo-ghost-texel.lfsg). The **Source texel** node reads the actual UV and **Texture Size** so the color and cutout use the same source pixel. On a page covering 4 × 8 texels, the grid gives you just 32 cells. Use the regular version when you want a finer pattern.

![Indigo Ghost in Shader Graph: the book above, color and alpha on separate paths below, and Interference in the inspector.](../assets/readme/0.2.0/release-media/demos/studies/indigo-graph.webp)

![Blue ink breaks into horizontal static and dissolves into square holes on the turning page; the facing page keeps its original print.](../assets/readme/0.2.0/release-media/demos/studies/indigo-panel.webp)

## Identify a saved graph

Open the graph list and choose **⋯ → Change Icon** beside a graph. The picker uses the same presets and **Custom icon** field as Material Overrides. It changes the graph's label in the interface, not the material it renders.

## Fold a node

Use the caret on a node to hide its controls and labels. A folded node is just as tall as its title bar. Input wires meet at the center of its left edge, and output wires at the center of its right edge. The individual connections stay intact. Click either socket group or the caret to expand the node and edit its ports.

## Make room for nodes

Turn on **Separate Overlapping Nodes** in the graph toolbar (also under **View**) to clear overlaps across the graph. The selected node stays anchored when the graph is cleaned up. As you drag a node into another, only the neighbors in the way move. Use **Undo** to restore their positions and turn the option off if you want to place nodes freely.

Drop a compatible node from the Library directly onto a wire to insert it. Hold **Ctrl** (**Cmd** on Mac) when dropping a node already on the canvas. The wire highlights when both connections are possible.

## Reuse a branch

Duplicate the graph before experimenting. Select the tint and multiply nodes and choose **Create Sub Graph** to reuse that operation. Check the generated input and output, then compile the parent. Export the parent with its dependencies. Keep vertex changes separate while testing a surface. A valid connection can still exceed a GPU's shader limits. If the picture stops responding, read **Diagnostics**: the preview may be showing the last successful compile. **Keyboard Shortcuts** lists navigation and editing commands.

[Make a dimmer](MATERIAL_STUDIO.md#put-a-dimmer-on-the-material) · [Fix an unexpected silhouette](MATERIALS.md#keep-holes-in-leaves-and-hair)

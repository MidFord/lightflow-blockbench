# <img src="../assets/readme/0.2.0/brand/icons/terrain.png" width="26" alt=""> An island small enough to finish

[Manual](README.md) · [Vanilla textures](VANILLA_RESOURCES.md)

**Terrain Render (Beta)** needs Blockbench 5.0+ and Light Manager.

I only need an eleven-by-eleven patch of ground, one oak and enough room for Dummy to get lost. We'll make our own structure, import it, paint one corner, then grow a tree and move a little trail of gold with a seed.

Use the Terrain module installed by Hub. For manual installs use `dist/bedrock_structure_studio.js`. Desktop is the easiest way to use local packs. The geometry exercise needs no downloaded world or pack. If the blocks lack their usual textures, see [resources](#resources-and-limits).

[Build](#make-a-small-island) · [Paint](#paint-with-world-brush) · [Grow](#grow-an-oak) · [Bake](#bake-to-blocks) · [Shortcuts](#keyboard-shortcuts)

## Make a small island

1. Start **Minecraft Terrain** in Blockbench and choose **New terrain**. Name it **Island**. Leave the world origin at zero.
2. In **Terrain** mode press **E** for **Open Block Inventory**. Search for dirt. Double-click the block or use the arrow keys and **Enter** to put it on the hotbar.
3. Choose **Edit → Terrain → Fill Region…**. Check the block is dirt, use **Box** and **Solid**, and enter **From** `0, 0, 0` and **Size** `11, 1, 11` in X, Y, Z order. The second number is height. **Frame preview** shows the footprint. Confirm.
4. Use **View → Lightflow viewport → Terrain preview → Frame terrain**. You should see a thin square of dirt, 121 blocks. A wall means you put 11 in the height field. Undo and fill again.
5. Save your editable project as `Island.bbmodel`. Run **Tools → Terrain → Validate Export NBT**, then **File → Export → Export Bedrock Structure**. Save `Island.mcstructure` separately. Validation checks the serialized structure. Check it in your game before relying on it in a world.

## Import and edit

1. Choose **File → Import → Open terrain file…** and open `Island.mcstructure` as a fresh project. Save it as `Garden.bbmodel`. For an existing set, **Add structure to terrain…** lets you choose a new or active layer instead.
2. Press **M** and select a corner block. **Shift** adds to a selection. **Ctrl/Cmd** subtracts. Choose **Edit → Terrain → Replace Blocks…**. Use **Selection**, set **Find Block** to dirt and **Replace With** to stone. Confirm. One corner should be stone. If the island turned gray, undo and check the scope. If the faces have no textures, [set up the resource pack](#resources-and-limits) before continuing.
3. Right-click the terrain layer in the Outliner. **Select entire layer** is useful for moving the island. **Set box mask…** limits the layer. Save a copy before **Crop to box…** or **Merge down…**. Merge needs two visible, unmasked layers. **Raise layer** and **Lower layer** change the stack order. Use **Move blocks…** to change coordinates.

### Select a patch from above or from the side

Choose **Select** (**M**), switch to a top or side view, and **Ctrl/Cmd-drag** a box around the patch. You can start over empty space. The box replaces your selection; hold **Shift** too to add. A **Ctrl/Cmd-click** still removes a single block. An ordinary drag moves the camera without selecting.

In **Textured**, the near surface is selected. To grab every block down a column, switch to **Wireframe**, or turn on **Select through** in the Select tool's arrow menu. The box edits only the active Terrain layer; it never selects a hidden layer. **Esc** cancels an unfinished box. The existing **Rectangle** tool still lets you mark a cuboid between two blocks.

### Turn the square into a bank

Save a working copy. Keep the patch around `5, 1, 6` clear for the oak and the front row at Z = 1 clear if you're doing the optional seed exercise.

1. Cut two blocks from one back corner and a different shape from the other. Leave one bank long enough to lead the eye toward the trunk.
2. Extend patches of dirt and stone **below** the top layer. From a low angle the bank should have depth instead of looking like a floating sheet. Don't cover the planting spot.
3. Replace part of the top layer with grass blocks. Leave a narrow strip of dirt for a path. Paint a few exposed stones where the bank meets the path. Use blocks from an available pack, not a stretched brown cube.
4. Frame it from slightly above the bank. Leave clear sky behind the crown. Keep that exact angle when you compare the [live oak](#grow-an-oak) with the [baked tree](#bake-to-blocks).

### The controls I keep reaching for

| Task | Control |
| --- | --- |
| Place or pick | **B** for **Pencil**. Click to place, middle-click or **Alt + click** to pick. **P** toggles **Continuous stroke**. **Ctrl** erases. **Shift** replaces or fills an area, **Ctrl + Shift** erases an area. **Esc** cancels the gesture. |
| Get around | Scroll to travel through terrain, or hold **Alt** and scroll to move a fraction of a block. Right-drag to pan. With any editing tool, **Space + drag** orbits without editing and **Space + Shift + drag** pans. |
| Cross a large set | Hold the **right mouse button** and tap **W** to fly. Use **WASD**, **Space / Shift** for up / down, and **Ctrl** for faster travel. Release the right button to edit. **Navigation → Edit while flying** restores editing at the crosshair if you prefer it. |
| Select | In **Select → Block**, click one block or drag to orbit. **Shift + click** adds; **Ctrl/Cmd + click** removes. |
| Work by region | Choose **Rectangle** in the Select tool’s menu to drag out a volume. **U** for the shape tool, **X** for **Erase**. **Fill Region…** can make shells, outlines, hills and seeded scatter. Pin **Keep tool open** for repeated fills. |
| Find matching blocks | **Edit → Terrain → Selection** has **Select Same Block** and **Select Same Block + States**. Use the latter to spare stairs facing the other way. **Select tree / connected blocks** follows neighbors. Right-click a selection for more actions. |
| Move a copy | **Ctrl + D** duplicates one block toward +X. **G** moves by an exact offset. **Edit → Terrain → Transform → Rotate / Mirror Selection…** handles supported directional states. The clipboard menu includes **Paste at original position**. |
| Inspect the data | **Edit → Terrain → Edit Block Data** for identifier, states, version and block entity. **Edit Position NBT…** for one coordinate's typed data and ticks. Use **Entities** for entity records. Run validation again after changes. |

## Paint with World Brush

Use **E** on its own for the inventory and **M** for selection. The selection shortcuts **Alt+Shift+E** and **Alt+Shift+M** do different jobs.

1. Choose **World Brush** in the Terrain toolbar. Open **Brush presets** (the three dots) and choose **New empty brush**. In **Shape**, pick **Disc / circle**, **Radius** 2 and **Depth** 1. Set **Pattern** to **World Locked** and **Seed** to 7.
2. Under **Palette**, use **Add material**. Set **Block** to stone and **Weight** to 3. **Duplicate material**, then change the copy to cobblestone with weight 1. Under **Pattern**, try **White noise** and full **Density**.
3. Drag across the back edge to preview. Release to apply or press **Esc** to cancel. Expect a mottled patch with more stone than cobblestone across a long stroke. Weights don't promise exactly three of every four blocks. If nothing changes, check the active layer, enabled palette entries and any mask.
4. For a second take, undo and **Reroll seed**. **Brush presets → Save a copy…** keeps the brush. **Export active brush** and **Import preset…** move a recipe between projects. **Create from selection** starts a recipe from an existing patch.

Use **Shape → Advanced → Use selection as mask** to protect the path. In **Logic**, add rules or a relation to control what can grow beside another block. Passes run in order. **Pattern → Attach to** appears for surface attachments such as sculk veins. Limit them to walls or floors and use **Extras** for additional supported faces.

For a region you may need to redo, use **Layers → Create procedural layer**. Select that layer and use **Load layer recipe** or **Recalculate layer** to revisit it. A normal brush stroke paints blocks directly.

![Floating Island Artwork 3 in Blockbench, with the cherry tree selected beside a portal and the World Brush controls open on the left.](../assets/readme/0.2.0/terrain/terrain-editor-new.webp)

## Grow an oak

1. In Terrain mode choose **Edit → Edit classic oak…**. This gives you an oak even with an empty feature library.
2. Set **Position** to `5, 1, 6`, just above the dirt. Set **Trunk** to 5, expand **Canopy** and try **Min. radius** 1. Click **Place**.
3. Select the feature in the Outliner. Try **Min. radius** 3. The crown should spread while the tree stays one object. Move the whole thing with the gizmo or edit **Position**. Use **Feature options → Frame feature** if it gets lost. Leave the oak live.

**Live check:** select the oak. You should be able to move the trunk and canopy as one placement and adjust the canopy without selecting individual leaves. Save the project as `Garden live.bbmodel`. You can [bake now](#bake-to-blocks) or continue with the optional seed exercise.

### Change a seed and see what it does

Optional. This small example uses two text files so you can see precisely what the seed changes. For a picture of the oak alone, skip the gold markers.

The classic oak above has a fixed shape. For a visible seed change, give a feature a choice. Save these two tiny text files as plain JSON. They describe a gold block and a scatter that places it three times.

**marker.json**

```json
{
  "format_version": "1.21.0",
  "minecraft:single_block_feature": {
    "description": {"identifier": "sign:marker"},
    "places_block": "minecraft:gold_block"
  }
}
```

**trail.json**

```json
{
  "format_version": "1.21.0",
  "minecraft:scatter_feature": {
    "description": {"identifier": "sign:trail"},
    "places_feature": "sign:marker",
    "iterations": 3,
    "x": {"distribution": "uniform", "extent": [-3, 3]},
    "y": 0,
    "z": 0
  }
}
```

1. Choose **Edit → Add Features… → Import → JSON files**. Select both. Under **Placeable**, search for `sign:trail`. Pick **Place Feature** or double-click it. If only **Export original** appears, check **Execution order** for a missing dependency. Import the marker too.
2. In the feature brush set **Shape → Single**, **Seed → Fixed**, **Fixed seed** 1. Click the **top** of the dirt near the front. Select the trail's new layer, right-click **Edit feature** and set **Position** to `5, 1, 1`.
3. Look along X. On clear ground the gold blocks should be at 2, 5 and 6. Change the **Seed** on the *placed feature* to 2. They should move to 3, 4 and 7. Switch back to 1 to get the first layout back. Changing the brush setting only affects the next placement.
4. If you see no gold, make sure that row is empty above the dirt and that you selected the scatter instead of the single block. **Feature options → Placement trace** shows what ran. Use **Parameters → Properties** to edit it without reading JSON. Expand a section with its right-hand chevron. Use **Identifier and format** for file metadata or switch to **Code** to see the raw definition.

For a grove, try **Disc** or **Square** with a small **Count**, then **Clustered** or **Grid**. An invalid placement can be skipped. The library also accepts compatible behavior packs. **Vanilla → Load vanilla samples** uses a local sample pack. **Library** can keep definitions that **Placeable** can't generate. **Passes** shows rule order by pass. Manual placement can bypass biome filtering. Supply **Biome tags** when a supported expression asks for them.

In my finished island below I used a **birch**, not the oak from the exercise. The editable controls belong to the live Feature.

![The Birch tree is a live Feature. Position, seed and height are editable in the left panel.](../assets/readme/0.2.0/release-media/demos/terrain-feature-live.webp)

## Bake to blocks

Save the live project, then use **Save As** for a second copy. Right-click the visible oak layer and choose **Bake to blocks…** or use **Bake** in the feature editor. Select its layer, press **X** and remove one leaf that cuts across the silhouette. Repeat the bake on the trail if you want to keep the gold in your structure export.

**Baked check:** view the island from the same angle. The missing leaf should open a small gap. Try selecting a second leaf. It should now be a block you can edit, not a request to change the entire canopy.

The feature controls are gone from that layer. Undo the bake or reopen the live copy to change its parameters again. Validate and export a new `.mcstructure` for blocks. Keep the `.bbmodel` for the layers and recipes. **Tools → Terrain → Bake to Editable Meshes** is a separate conversion for modeling. It captures the visible frame of animated textures.

![The same Birch tree at the same angle. The Outliner shows a block layer instead of a Feature, and the drawing tools are available.](../assets/readme/0.2.0/release-media/demos/terrain-feature-baked.webp)

## A few details that can change a silhouette

Check wall torches from the side after rotating a build. The support face determines the torch position. Compare a classic oak with a fancy oak before you bake. Their canopy shapes differ, and supported decorations such as hanging vines can change the edge of a crown.

## Keyboard shortcuts

These Terrain defaults all start with **Alt+Shift**. They depend on the current tool and selection.

| Keys after Alt+Shift | Action |
| --- | --- |
| **F** / **R** | Find / replace blocks |
| **B** / **G** | Fill Region / jump to coordinates |
| **C** / **I** | Select connected blocks / invert selection |
| **P** / **N** | Precise coordinates / navigation settings |
| **X** | Select Extrude Surface |

In **Selection**, use the same prefix with **M** for Rectangle, **T** for Select Through, **A** for Select Region or **L** for connected blocks of the same type. **Y** matches block type, **U** matches exact states, and **E** / **Q** expands or shrinks the selection.

If Blockbench already uses a shortcut, Lightflow leaves the existing binding in place. Find the action by name in **File → Preferences → Keybindings** to set your own.

## Resources and limits

- **Textures.** On Desktop, open **Tools → Resources → Lightflow Resource Packs → Library**. Use **Install folder** or **Install .mcpack / .zip** for a pack you can use. Under **Project stack**, choose **Add pack**, check the order and **Apply stack**. **Minecraft Vanilla** offers **Browse releases** and **Install Vanilla** separately. Review the terms first. [Where resources come from](VANILLA_RESOURCES.md).
- **Missing a block or a variant?** The built-in inventory covers common blocks and does not include the full Bedrock block registry. Imported worlds and structures keep the exact block states they carry. To add variants to the picker, open **Lightflow Resource Packs → Vanilla → Load local block palette…** and choose a Bedrock `.mcstructure` that contains the blocks you need. A compatible local Bedrock block palette can supply more variants. Resource packs still supply textures and models, not the full state registry. **Use built-in presets** clears the extra choices without editing your placed blocks.
- **Moving the set.** Reconnect missing packs on the destination and reapply the stack. Check custom models, animated textures and material maps after moving. A structure alone doesn't carry your pack. For a compatible embedded palette use **File → Import → Import texture palette…**. For a linked project see [Scene Bundle](SCENE_LINKS.md#move-the-scene).
- **Structures.** Bedrock `.mcstructure` is the structure export format. Supported Java `.nbt`, `.schem`, `.schematic` and `.litematic` files are imports. Inspect converted states and custom blocks. Don't count on full `.mcworld` editing or a round trip to Java.
- **Connected buildings.** **Edit → Jigsaw** loads templates and pools. Choose **Start from**, a first piece or start pool, **Seed**, **Origin** and limits. Try **Step by step** with **Cancel on collision** before **Complete structure**. **Automatic** expands without choosing each connector.
- **Generation.** Supported trees, scatter, sequences, aggregates and weighted choices can preview in Terrain. Unsupported expressions, missing templates, growth rules and random choices can change the result or stop placement. A repeatable Lightflow seed doesn't guarantee the same tree in Bedrock.
- **Large scenes.** Work on a smaller region and use Classic while arranging a heavy set. Check texture and geometry load separately from shader warmup. [Troubleshoot a slow scene](TROUBLESHOOTING.md).

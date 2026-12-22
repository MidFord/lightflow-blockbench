# <img src="../assets/readme/0.2.0/brand/icons/scene-links.png" width="26" alt=""> One model, two roles in the same shot

[Manual](README.md) · [Make controls in Designer](DESIGNER.md) · [More setups](LINK_RECIPES.md)

**Scene Links · Optional, stable · Blockbench Desktop 4.9+ · Light Manager**. Add Studio Render for editable lettering.

The **source** is the model on disk. The **set** is the project you're setting up. Every time you link the source into the set, you get a separate **instance** you can pose or dress without changing the original.

I want two signs. One says **WAY IN**. The other says **WAY OUT**. I'm fairly sure Dummy can figure out the rest.

| If you want to… | Start here |
| --- | --- |
| Get the idea with one simple prop | [Link a prop twice](#link-a-prop-twice) |
| Dress two actors from the same rig | [Try two loadouts](#try-different-looks-with-the-full-player-kit) |
| Make your first control in Designer | [The full Lantern Keeper walkthrough](#prepare-a-player-link-step-by-step) |
| Hand the set to someone else | [Move the scene](#move-the-scene) |

You'll make both from one project, then move the whole set to another folder. Already have a character? [Start with a player](#pose-a-player). To make your own controls first, follow the [Designer-to-Scene-Links walkthrough](#prepare-a-player-link-step-by-step). If your model has sliders or switches, [use them here](#this-copy). If it doesn't, [make a control in its source](DESIGNER.md).

## Link a prop twice

1. Make a folder called `Crossroads` with a `Props` folder inside it. In a new **Free Model**, make a post 1 × 8 × 1 and a board 10 × 4 × 1 across the top. Put them in a group called **Sign**. Give them a plain brown texture you painted yourself.
2. Choose **Edit → Create in scene → Add text**. In **Scene Text**, set **Text** to **WAY IN** and **Placement** to **Plane**. Use **Position (XYZ)** to put it just in front of the board. Adjust **Size (scene units)** to fit. Orbit a little to check the letters sit on the face. If they flicker, move the plane a fraction farther out. Save as `Props/Sign.bbmodel`.
3. Start another **Free Model**. Add a flat cube for the ground and save as `Crossroads.bbmodel` inside **Crossroads**. Save this project first so the link can be relative to it.
4. Choose **Edit → Create in scene → Link a scene…**. Pick **Sign** from the open or recent projects, or use **Choose linked model**. In **Link a scene**, name this instance **Entrance**. Keep **Geometry** and **Scene text** checked. Confirm.
5. Link the same file again as **Exit**. Select **Exit** itself in the Outliner and move it 14 units to the right. If only part moves, select the top row of that link. Right-click it and choose **Instance settings** to bring up the inspector.

You should have two signs that both say **WAY IN**. This is the only time that's useful.

**Which file should I edit?**

| Change | Where | What else changes? |
| --- | --- | --- |
| Move the exit to a different path | Select the Exit root in the set | Nothing else |
| Replace WAY IN with WAY OUT on one board | Edit the linked text in the set | Only this sign |
| Thicken the post on all new signs | Edit and save the source | Existing links need their source changes reviewed |
| Give every future sign a message field | Open the source in Designer, bind a Text control, then save | The field appears on links using that revision |

The picker also accepts supported Minecraft Java model JSON. Keep its parent models and textures in their resource pack layout. **Geometry** includes supported cubes, meshes and texture meshes. **Billboards** brings in sprites. Read the exclusions before confirming. Locators and effects don't come along as ordinary geometry.

## Give each copy its own text

1. Select **Exit**. If the lettering is inside a group, expand **Exit** and select the group that directly contains it. In the **Scene Links** inspector, choose the lettering under **Scene text**. Text left ungrouped in the source is edited from the instance root.
2. Click the pencil (**Edit linked text**), enter **WAY OUT** and apply. Save **Crossroads**, then reopen it. Check that **Entrance** still says **WAY IN**. **Open** on the link takes you to the original, which should still say **WAY IN** too.
3. Use the eye to hide or show this label on **Exit**. **Restore source text settings** clears its local changes, including visibility. Undo that reset if you want to keep the new wording.

No pencil? Enable Studio Render, unlock the link and select the root. Check that the source includes a Scene Text element and that you included **Scene text** when linking. A word painted into a PNG is still a texture.

## This copy

Select the **root** of a model that already has Designer controls. In **Edit**, look where the UV panel normally sits. You can also use **Instance settings**. The panel lists the controls the maker exposed, so a plain model won't have a wardrobe or an automatic on/off switch for each part.

1. Change a value under **This copy**. Select a second instance to check it kept its own value. Use **Open controls in a floating panel** if the list is tall.
2. Choose **Presets → Save preset…** and name the combination after the shot, such as **Gate half open**. Change a value, then pick the preset to recall it on this instance. **Remove** deletes a saved combination.
3. Right-click a control → **Reset to default** to clear one value. **Reset control values for this copy** clears the copy's control overrides as a group. Neither is a way to delete animation keys or to undo edits to the source.
4. For a dropdown or pose picker with wheel cycling, hold **Ctrl** and scroll over the closed control. The last option wraps to the first. Scroll without Ctrl to move down the panel.

A field that disappears when you change a different choice may be conditional. For example, the maker may show **Cape angle** only when **Show cape** is on. Check the source in [Designer](DESIGNER.md#organize-a-longer-panel) before rebuilding it.

In [The Crossing](#prepare-a-player-link-step-by-step), **Lamplighter** and **Apprentice** point at the same Lantern Keeper file. I tilt one lantern down and the other up. Select each actor's root to see which copy you're editing. The walk-through below shows both settings and what survives a reopen.

The **Scene Links** inspector is for one selected instance in the receiving project. **Designer** is for changing the controls available on the source model. Editing the source and saving it does not automatically apply a new revision to every copy.

## Pose a player

The wardrobe and poses in my shots belong to my source rig. Linking a plain model doesn't create those controls. Build them in [Designer](DESIGNER.md).

In **Link a scene…**, choose **Create skin…**. Pick a 3D skin model and load your own skin texture. Save the player as a *separate* `.bbmodel` in **Props**. It comes back into the shot as a link. Or pick a rigged project you already have. Link the player a second time and move the second root away from the first.

- **Place the player** by moving, rotating or scaling the root. Expand it and rotate an arm group on just one player. Use **Additive** for a wave that follows changes to the original pose. **Absolute** keeps your values when the source pose changes. Right-click the group for **Reset local pose**. For the whole rig, use **Poses → Restore source pose**.
- **Try a different take.** Right-click the link and open **Poses**. Skin presets are available on skin rigs. With the pose library active, look under **Project poses** or **Source file poses…**. You can import poses from the source into the receiving project.
- **Change the costume.** Use **Instance texture** for the player or **Bone texture** for one group. Search textures in the linked project or current project. **Source default** restores the instance and **Inherit Scene Link texture** restores the group. **Secondary skin layer** hides or shows the outer layer on supported skins.
- **Change the finish.** With Shader Architect, right-click a link or pose group for **Material override**. A local override takes priority. Choose **Inherit material** to let the underlying assignment show through.
- **Keep one copy still.** If the source has a supported animated texture strip or Terrain flipbook, select the root and turn off **Animate textures**. It shows the first frame on that instance. The other copy can keep playing. Check the source format supports animation and the strip divides into whole frames if the control is missing.
- **Dress the set.** On a linked [Terrain](TERRAIN.md) project with multiple layers, choose one under **Terrain layers** and use the eye to hide it for this shot. Return to **All layers** before working on the whole link.

## Try different looks with the full Player kit

With a rig that exposes these choices, give one archer a bow and copper armor. Give the other a crossbow and chainmail. Select each root in turn: **This copy** shows the skin, armor, pose and item that belong to that actor.

If **Show Item** is on but the prop is still missing in an existing shot, expand that link in the Outliner. Check the eye for the specific prop group: a local visibility override can keep it hidden even after you choose a different loadout.

![The copper-armored archer drawing a bow. This copy shows Draw Bow Fully, Copper, Leather and the selected bow.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/field-kit-bow.webp)

![The chainmail-clad archer with a crossbow. This copy shows a different skin, Crossbow Level Aim, Chainmail and Iron boots.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/field-kit-crossbow.webp)

## Prepare a player link step by step

The **Lantern Keeper** is a separate player model. I'll give its lantern a tilt knob, then use the same source for two actors in **The Crossing**. The Lantern group already has a pivot at the grip; if you bring your own rig, check that the prop turns around its handle before you bind it. Use [Designer](DESIGNER.md) to make the control and **Scene Links** to set it per actor.

### 1. Open the source in Designer

Open the rig, not the shot. Beside **Render**, choose **More modes → Designer**, then open **Controls**. Check that the Outliner has a separate **Lantern** group.

![Lantern Keeper open in Designer with the Controls tab and the source rig's Outliner.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/01-designer-source.webp)

### 2. Make a section for the lantern

Choose **New section** and name it **Lantern rig**. A section keeps related controls together; it doesn't move anything in the model.

![New section dialog with Lantern rig entered as the section name.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/02-new-section.webp)

### 3. Add the tilt slider

In **Controls**, click **New control**. Name it **Lantern tilt**, choose **Slider** and place it in **Lantern rig**. Set **Min** to −45, **Max** to 45, **Step** to 1 and **Default** to 0. Add snap points `-30 = Left; 0 = Rest; 30 = Right`.

![New property dialog showing the Lantern tilt slider, its range, default and snap points.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/03-new-property.webp)

### 4. Bind the slider to the lantern group

In **Bindings**, drag **Lantern** from the Outliner to the binding area. Choose **What changes → Rotation Z** and **Driven by → Lantern tilt**, then click **Connect**. Bind the lantern, not the entire hand.

![The binding form targets Lantern, with Rotation Z driven by Lantern tilt.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/04-connect-lantern.webp)

### 5. Test the control without changing the default

Open **Preview** and set the slider to **Right** (30°). The lantern should turn around its grip, not swing the character's whole arm. Try **Left** too. If the lantern orbits instead of tilting in place, check the group pivot in the source.

![Designer Preview at 30 degrees, with the lantern visibly tilted on the source rig.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/05-preview-tilt.webp)

### 6. Save the source model

Choose **Restore defaults**, then save the source as `Lantern Keeper.bbmodel`. The next link will start at 0°, not at the value you tried in Preview.

![File menu open at the Save command for the Lantern Keeper source.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/06-save-source.webp)

### 7. Pick the source from the shot

Switch to a separate, saved receiving project. Choose **Edit → Create in scene → Link a scene** and select **Lantern Keeper**. Save the shot before linking so it can store a relative path to the source.

### 8. Name the first instance

Keep **Geometry** enabled, name the instance **Lamplighter** and confirm. Link the same source again as **Apprentice**. Move the instance roots apart in the set; you don't need to duplicate the source file.

### 9. Direct the lamplighter

Select **Lamplighter** at the root in the Outliner. In **Scene Links → This copy**, choose the blue skin, copper chestplate and leather boots. Pick the leading-step lantern pose and set **Lantern tilt** to −30°.

![Lamplighter selected with the blue skin, copper chestplate, leading-step pose and a negative lantern tilt.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/09-first-copy.webp)

### 10. Give the apprentice a different look

Select **Apprentice**. Use the red skin, no chestplate, gold boots and **Friendly Wave**; set the lantern tilt to +30°. Switch back to **Lamplighter** to confirm its settings didn't change. Save and reopen the shot to check that both looks survived.

![Apprentice selected with red skin, gold boots and a positive lantern tilt while Lamplighter keeps the other combination.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/10-second-copy.webp)

![After reopening The Crossing, both lantern keepers remain linked to the same source with different wardrobe and pose values.](../assets/readme/0.2.0/release-media/demos/player-walkthrough/11-saved-pair.webp)

## Animate one copy

Use an **animation-capable receiving project**. Link the [Lantern Keeper source](DESIGNER.md) twice. Animate **Lamplighter** and let **Apprentice** keep a fixed tilt. You can use any linked rig with an exposed numerical control.

1. In **Animate**, create or select a **local** animation at least one second long. Select the unlocked **Lamplighter** root. Move the playhead to **0 s**.
2. On the timeline toolbar choose **Animated Properties → Scene Link property → Lantern tilt**. The **Add property keyframe** (+) button in **This copy** opens the same property list. Set the selected key's value to **0** in the keyframe inspector.
3. Move to **1 s**. Add a second key to that property and set it to **30**. Use linear interpolation. Scrub to **0.5 s**: Lamplighter’s lantern should tilt 15°. Apprentice’s lantern should stay put.
4. For a PLAYER rig with a **Shield** checkbox, repeat on that property with **off** at 0 s and **on** at 1 s. A checkbox switches at a key. A numerical cape angle can travel gradually from 12° to 62°. Check both copies at the first and last frames after reopening the set.

**No property list?** Pick the link's own root, check it isn't locked, check that the source has Designer controls and select an animation you can edit in the current project. A linked animation playing from another file isn't a local animation. If the file already contains older control keys, save a backup and use **Import existing property keys** in the property menu. Scrub the new tracks before saving. The command moves those keys to the selected local animation.

## Time a second performance

Use an animation-capable receiving project. In **Animate**, create a local animation, select the linked rig and move the playhead to zero. Right-click the link, choose **Add pose keyframe…** and pick **Current pose**. Move to one second and add a different saved pose. Scrub between the keys. **Pose → bone keyframes…** gives you separate transforms when you need to adjust individual bones.

If the source has a supported animation, choose it in **Linked animation**. Use **Timeline** to follow the playhead. **Time offset** of `-0.5` delays the action half a second. Try **Loop animation** or stop on a pose with **Lock in**. Source group tracks are read-only. Use **Open source project** to change those keys. Effect tracks aren't copied over.

## Update or pin

Save a spare copy of the set before changing a shared rig. Use **Open** on **Entrance**, make the post thicker in the source and save it. Return to the set and select one unlocked link.

1. Click **Update** or right-click **Update from source**. Review the instances using that file and the smaller list under **Apply to selected**. Check for lost bones or slots and changed material or texture assignments.
2. **Apply revision** reads in the new post for the listed selection and clears its pins. If you need the old post, choose **Pin current revision** on the instance you want to keep *before* accepting the edit. Save the receiving project. A pin applies to that instance, even if you selected several.
3. To catch up later, use **Update → Apply revision**. Check both the pose and the lettering after a source change. A deleted bone can't carry its old pose.

A pin can store the loaded revision with its textures. If the previous model isn't loaded, a revision ID alone can't recreate it. Keep your source backups. If pinning reports a missing texture or size limit, fix the path or save a separate copy of the source and link that copy instead.

## Move the scene

1. Save the source files and the set. Choose **File → Export → Export project with Scene Links…**. Read the list of outside resources and check you can share the included projects and textures. Choose **Export ZIP**.
2. Use **File → Import → Verify Scene Bundle ZIP…** on the result. This checks the archive against its SHA-256 inventory. It doesn't open the project or tell you whether the right font is installed.
3. Extract the *whole* ZIP somewhere new. Leave the files in **scene-links** together. Supply any listed fonts and packs separately on the other machine. Open the top-level `.bbmodel`, then use **Open** on a sign to check it resolves to the extracted copy.
4. Check both messages and the textures, then render a small frame. If a sign points home, go back to the extracted project and use **Find** before saving. Test on a machine without the originals when you can.

**What are you delivering?** The ZIP is for someone who needs to edit the scene. For a still, [render a PNG](WORKFLOWS.md#frame-and-export). For motion, [export a short test clip](MOTION.md) before committing to the long one. The ZIP doesn't render the shot or grant permission to redistribute the assets.

## When files move

| What moved | What to do |
| --- | --- |
| The whole folder | Keep the same layout. Scene Links tries a relative path where possible, then the saved absolute fallback. A working link on your computer can still be reading the old folder. |
| Only the scene or the source | Select the root and use **Find** (folder icon) or **Find source…**. If **Source revision differs** appears, check the file before choosing **Replace source**. A different revision can clear a pin. Save the set again. |
| An external drive is unplugged | Choose **Later** to keep the link and reconnect the drive. **Leave empty** clears the source. |
| The textures or pack | Restore the layout or reconnect the files in the source project, save and update. Check local instance textures separately. A missing override can fall back to the source. Reconnect Terrain packs through **Tools → Resources → Lightflow Resource Packs**. |
| The font | Import the same licensed file in **Tools → Resources → Font Library** on the destination. |

If a big set stalls, open **Tools → Diagnostics → Scene Cost**, choose a source and try **Toggle isolation**. **Locate in Outliner** takes you straight to the instance. Check the first frame and orbit speed separately in [troubleshooting](TROUBLESHOOTING.md).

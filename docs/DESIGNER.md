# One slider for both halves of a gate

[Manual](README.md) · [Use a linked model](SCENE_LINKS.md) · [More things to build](LINK_RECIPES.md)

**Blockbench Desktop · Scene Links and Light Manager · Reframed**

Make a gate, save it once, and use it twice. The first gate will stand half open. The other will be wide open. You'll be able to change either one without hunting through its hinges in the Outliner.

Work in the **source** project first. A **control** is the slider an artist will see. A **binding** tells a particular part what to do with that slider. **Preview** lets you try the result without changing what a new copy starts with.

## Build a hinge you can test

1. In a **Free Model**, put two thin panels side by side standing upright. Give them a texture. Group each separately. Name the groups **Left leaf** and **Right leaf**. Both groups should start at zero rotation.
2. Put the pivot of Left leaf against its outside left edge and the pivot of Right leaf against its outside right edge. Leave both groups at the same depth. A post on either end makes the rotation easier to see.
3. Rotate Left leaf by 30° around Y. If it spins through the middle instead of opening against the post, fix the **group pivot**. Return it to zero. Check Right leaf the same way.
4. Save as `Gate.bbmodel`. Keep the two groups separate. Open **More modes → Designer** beside **Render**.

## Create the slider

In **Controls**, click **New control** (+). The dialog is called **New property**.

| Field | Enter |
| --- | --- |
| Label | Gate angle |
| v. | Leave blank if it suggests `gate_angle` |
| Control | Slider |
| Min / Max / Step | 0 / 90 / 1 |
| Default | 0 |
| Snap points | `0 = Closed; 45 = Half; 90 = Open` |
| Hint | Opens both leaves. |

Confirm. You have a slider, but nothing should move yet.

The label is what people read. The ID is what the bindings use. Leaving the ID blank accepts the suggestion. Two labels called **Gate angle** can become `gate_angle` and `gate_angle_2`. Check the actual ID before typing an expression. Don't put the `v.` prefix into the ID box. Renaming the label later keeps the original ID.

## Connect the two leaves

1. Switch to **Bindings**. Drag **Left leaf** from the Outliner to **Drag an object from the Outliner**. Or click **Add binding**, choose the group in **Object**, and check the name.
2. For **What changes**, choose **Rotation Y**. For **Driven by**, choose **Gate angle**. Click **Connect**.
3. Add a binding to **Right leaf**. Choose **Rotation Y** again. In **Driven by**, choose **Expression…** and enter `-v.gate_angle`. Click **Connect**.
4. Open **Preview**. Move the slider to **45** and look down from above. Both inside edges should swing to the same side of the fence. If one goes forward and one goes back, check the minus sign. If a post moves, check the selected group.
5. Try 0°, 45° and 90°. **Alt + drag** snaps to a marked point; **Alt + arrow** jumps between points when the slider has focus. Choose **Restore defaults**. Return to **Controls**, make sure the default is still zero, and save the source.

That minus sign is the only expression this gate needs. A second slider would let the leaves drift out of step.

## Put two gates in a shot

Save a separate project as `Courtyard.bbmodel`. Use **Edit → Create in scene → Link a scene…** twice and choose `Gate.bbmodel` both times. Name the links **West gate** and **East gate**. Move the second root clear of the first.

Select **West gate** in the Outliner. In **Links → This copy**, set **Gate angle** to 45°. Set East gate to 90°. Right-click the West slider and choose **Reset to default**. Only West should close. Set it to 45° again, save, reopen and check both. The separate source should still start closed.

If the gate has no slider, check that you saved **Controls** in the source, not just the receiving scene. An older link may need [Update from source](SCENE_LINKS.md#update-or-pin).

## Organize a longer panel

- **New section** creates a folder. Name it for the part of the model, such as **Left hand**, **Cape** or **Sign**. Use the section menu to **Change icon…**, **Rename** or **Add control here**.
- Drag the section handle to move the whole group. Drag a control into another section or out of the folder. The control menu also offers **Move to section**. **Remove section (keep controls)** removes the grouping only.
- Use a **Checkbox** named **Show cape** with ID `show_cape`. Bind the cape's **Visibility** to that checkbox. On a separate cape angle slider, put `v.show_cape` in **Show when** to hide the slider while the cape is off, or in **Enable when** to keep it visible but unavailable.
- A condition changes the **control**, not the object. The visibility binding is what actually hides the cape. Set useful defaults in **Controls**. Test combinations in **Preview**.
- A **Slider** can have up to 12 snap points. Use one per line or separate them with semicolons. Each value must be inside the range and land on a step. Try `45 = icon:star` for a favorite angle. Choose **Number** instead if there is no useful range.

## Give a helmet a wardrobe

Use a helmet group in a source rig and two textures that fit the **same UV layout**. Add both to the source project. For this example, name them `iron.png` and `diamond.png`. Keep copies of your originals.

1. Create a **Dropdown** called **Armor**. Check that its ID is `armor`. In **Options (comma)** enter `Iron, Diamond`. The first item is the starting choice unless you select another default in **Controls**.
2. Add a binding for the **helmet group**, not the player root. Set **What changes → Texture** and **Driven by → Expression…**.
3. With those exact, unique file names, use:

   `v.armor == 'Diamond' ? texture('diamond.png') : texture('iron.png')`

4. If two textures are named `iron.png`, don't guess. Use **Insert texture**, inspect the thumbnails and choose the intended image. The editor can insert its unique ID. Use the generated `texture(...)` call in place of the ambiguous one. The files must belong to the **source project**.
5. In Preview switch Iron → Diamond → Iron. Check the helmet from both sides. If the chestplate changes too, bind the helmet's own group instead of their common parent. Repeat on the other armor pieces only if you want them to follow.

**Want a bare head too?** Add `None` as a third option and bind helmet **Visibility** to `v.armor != 'None'`. Give every visible choice a valid texture. If the artist should choose any image rather than a fixed list, use a **Texture** control connected directly to **Texture** instead.

## Pose a whole rig

Create a **Pose** control called **Stance**. Connect it to **Pose** on the top group of each separate branch that should move. For a PLAYER-style hierarchy with **Waist**, **Right Leg** and **Left Leg** side by side, bind all three to the same `v.stance` control. Binding only Waist leaves both feet planted. If the legs are children of Waist in your own model, start with Waist alone.

Try a walk pose with a big stride. **No pose** clears the pose choice. For a cape that follows the pose plus a user adjustment, put a **Cape angle** slider at zero and bind its **Rotation X** to `pose.rotation_x + v.cape_angle`. At zero the pose should win. Use the right-hand **Poses** panel to compare poses without changing the bindings.

## Find and repair a binding

Each folder in **Bindings** belongs to one Outliner object. Select the object to find its folder. The selected border and arrows above or below the list help when it's outside the visible area. Click the property to edit it in place. Choose **Save** for an edit, **Connect** for a new one.

| I need to… | What to do |
| --- | --- |
| Move an entire setup | Right-click the folder → **Change object**, or drag the replacement from the Outliner onto that folder. A move to an occupied target parks the old destination bindings under **Unassigned**. |
| Free a hand without losing its setup | Choose **Unassign bindings**. Later choose **Assign object** on that folder. |
| Restore a deleted object | A folder marked **Object missing** keeps the old rules. Assign it to the replacement. A new object with the same name can still be a different target. |
| Copy a setup | **Copy bindings**, then **Paste bindings here** on the other folder, or **Paste to object…**. Only destination channels that collide are parked. Both copies still read the same controls until you edit them. |
| Remove one rule | Click the property and use **Remove binding**. **Remove all bindings** on a folder is a different operation. Use Undo if you chose the wrong one. |

**The hands got swapped.** Move the folder carrying the right-hand rules to the right hand. The old right-hand rules become unassigned. Assign that parked folder to the now-free left hand. Test one hand at a time before saving. You don't have to rewrite either expression.

## When a control does nothing

- **Channel already bound:** one object can't have two rules for the same property. Edit that row instead. A single control can still drive several different objects.
- **Unknown symbol:** type `v.` and choose a real control. The short expressions in Designer support a subset of MoLang. Use `texture()` only on **Texture** bindings. Use `pose.rotation_x` and similar axis values on transform bindings.
- **A checkbox changes but the object stays hidden:** check the object's parent and the Outliner eye. Inspect every condition separately in Preview.
- **The panel shows an error while typing:** expand the expression editor for more room. Fix the indicated name or texture before saving. Change one binding at a time and test both ends of the control.

[Animate the West gate](SCENE_LINKS.md#animate-one-copy) · [Build a windmill or a wardrobe](LINK_RECIPES.md) · [Back to the manual](README.md)

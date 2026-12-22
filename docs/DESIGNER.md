# <img src="../assets/readme/0.2.0/brand/icons/scene-links.png" width="26" alt=""> Designer: build controls for your model

[Manual](README.md) · [Scene Links](SCENE_LINKS.md) · [Prop recipes](LINK_RECIPES.md)

In Designer, I choose what someone can change without editing the model: the helmet texture, the item in a hand or the tilt of a lantern. Open the source model in Blockbench Desktop with **Scene Links** and **Light Manager** installed.

| In the source | What you do there |
| --- | --- |
| **Controls** | Name the choices and set their defaults. |
| **Bindings** | Choose what moves or changes for each control. |
| **Preview** | Try the controls on the source before linking it. |

Once it's in the shot, [**This copy**](SCENE_LINKS.md#this-copy) changes only the selected actor. If the costume needs two choices, give it a dropdown rather than a slider.

## Bind the lantern, not the hand

[Follow the Lantern Keeper walkthrough from the first control](SCENE_LINKS.md#prepare-a-player-link-step-by-step), or [jump straight to the binding](SCENE_LINKS.md#4-bind-the-slider-to-the-lantern-group). That walkthrough is where you'll see the source rig and both linked keepers. If you're setting up character equipment instead, start with the wardrobe below.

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

![The Player Field Kit in Designer Preview with hand-item and armor controls visible.](../assets/readme/0.2.0/release-media/demos/designer-field-kit-wardrobe.webp)

*The Player Field Kit in Preview. Try your equipment switches here before linking the rig into a shot.*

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

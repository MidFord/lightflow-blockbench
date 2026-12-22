# <img src="../assets/readme/0.2.0/brand/icons/scene-links.png" width="26" alt=""> What would you like to reuse?

[Manual](README.md) · [Link a project](SCENE_LINKS.md) · [Build the first control](DESIGNER.md)

**Scene Links · Desktop**. Start with your own models. The names below are examples, not a pack of included assets. Make each source in its own `.bbmodel`, save the receiving scene, then use **Edit → Create in scene → Link a scene…**. Link twice. Name the roots for their roles in the shot. Change one, and keep the other where you can see it.

You don't need a panel for every prop. If a sign needs new lettering once, edit the linked text on that copy. If you're making a station full of signs and another artist will change every destination, give the source a **Text** control in [Designer](DESIGNER.md).

[People](#people) · [Signs and shopfronts](#signs-and-shopfronts) · [Moving parts](#moving-parts) · [Sets that change between shots](#sets-that-change-between-shots)

## People

### Two players, one skin rig

Link a player twice and name the copies **Lookout** and **Runner**. Move Runner away, turn the shoulders and raise an arm on Lookout. Give Runner an **Instance texture** with a contrasting sleeve. Check that their wrist positions and cuffs differ after reopening. Match Wide and Slim images to the right arms. [Prepare the two costumes](SKINS.md).

### A shield in just one take

Make a **Shield** checkbox in the source. Bind it to the shield group's **Visibility**. If that hand also holds a tool, bind the tool's visibility to `!v.shield` so the two can't occupy the hand together. On Lookout, key Shield off at 0 s and on at 1 s. Leave Runner unarmed. [Key a single copy](SCENE_LINKS.md#animate-one-copy).

### A walk that reaches the feet

In Designer, bind one **Stance** pose control to every top-level rig branch that should follow it. On a PLAYER-style rig this can mean **Waist**, **Right Leg** and **Left Leg**. Pick a walk pose at the widest stride and check the gap between both boots. If they remain side by side, inspect the hierarchy before editing the pose.

### Iron and diamond armor

Put textures with matching UVs in the source. Bind helmet **Texture** to a dropdown rather than asking the artist to find a file each time. Use a second checkbox for the visor if it can move independently. [Make the wardrobe](DESIGNER.md#give-a-helmet-a-wardrobe) and try two copies, one with a bare head.

### A cape in the wind

Make **Show cape** and **Cape angle**. Bind the checkbox to **Visibility** and use `pose.rotation_x + v.cape_angle` on the cape's **Rotation X**. Set the angle to 0 first. The pose should still fit. Try 12° and 62° on one copy, then look from the side for clipping against the back. Reduce the range to suit the rig.

### A crowd that doesn't march in step

Link a rig with a supported walk animation. Pick the same **Linked animation** on two copies, follow the **Timeline** and use a **Time offset** of `-0.5` on the second. Look at their feet during playback. For a bystander, stop on a pose with **Lock in**. Adjust source animation keys in the source project.

## Signs and shopfronts

### Two directions at a crossing

Make one board with a **Scene Text** plane and link it twice. Edit only the second copy to read **WAY OUT**. Orbit to check for flicker between letters and wood. [Build the signs and pack the project](SCENE_LINKS.md).

### A departure board

Put a single Scene Text element in a group named **Destination**. Bind a **Text** control to **Scene text** on that group. Enter **PIER 4**, press Enter, then type **EAST**. Keep a fixed arrow in a different group or the same binding can replace its text too. Test the longest destination and a short one before duplicating the board.

### Open and closed shutters

Model hinged shutters as separate groups with pivots at the outside edges. Make one slider and bind opposite Y rotations, just like the [gate](DESIGNER.md). For a checkbox instead, try `v.open ? 80 : 0` on the left and `v.open ? -80 : 0` on the right. Check both leaves from the street.

### A row of windows at night

Make a supported animated texture strip with a lit frame first and a dark one second. Verify it plays in the source. Link a row of windows and disable **Animate textures** on two roots. Those windows should stay lit while the others change. If you want some permanently dark, use a still texture on those copies instead.

### Two paint colors on the same cart

Keep the wheels and the painted body in separate groups. Add a **Color** control bound to the body's **Tint**. Start with a light neutral body texture. Choose red on one copy and blue on another. Check that both wheels look the same. For a change in finish rather than color, give the linked group a **Material override** and compare it against **Inherit material**.

### A lamp with a replaceable shade

Give the shade its own group and matching light and dark texture options. Bind the shade's **Texture** to a control. For an emissive version, use an [emission map](MATERIALS.md#light-only-the-painted-detail) or an override on that group. Add a real point light in the receiving scene if the lamp needs to light a nearby wall. Turning off the mesh won't switch off that separate light.

## Moving parts

### A courtyard with two gates

Keep **West gate** at 45° and **East gate** at 90°. Right-click the West slider and reset it. East should remain open. Use **Presets → Save preset…** on the busier gate to recall the half-open position. [Build both hinges](DESIGNER.md).

### A windmill and a still mill

Put the blades under a group with its pivot on the axle. If the axle points at the camera along Z, bind **Rotation Z** to a **Blade angle** slider, 0–360°. Try 120° and check the hub hasn't drifted. For a spin, key 0°, 120°, 240° and 360° at equal intervals on just one mill. Check the direction while scrubbing.

### A crane with a hanging hook

Put the boom pivot at its base. Bind **Rotation Z** to `v.lift` and the hook group's local **Rotation Z** to `-v.lift`. Start with a zero-rotation boom and hook, the hook parented under the boom, both axes aligned. The hook should stay upright as the boom rises. If the cable swings twice as far, inspect the parent and the sign.

### A chest with a working lid

Place the lid pivot on the back seam. Connect a **Lid** slider to the hinge axis. Test 15° before setting a full range: if the lid sinks into the chest, reverse the sign. Add a snap point for a hand-width gap. Give a second chest a different angle and inspect both from the side.

## Sets that change between shots

### A bridge before and after the storm

In one source, put damaged and intact boards in separate groups. Bind their visibility to `v.broken` and `!v.broken`. Keep the supports outside both groups. Compare the two bridge copies from the same camera. If you see flicker, check that exactly one board set is visible.

### The same island in two seasons

In Terrain, keep the base island on one layer and the snow on another. Link the island twice. On one instance use **Terrain layers** to hide the snow and then return the selection to **All layers**. Keep underlying ground complete where the snow will disappear. [Build and bake terrain](TERRAIN.md).

### An approved shot and a new revision

Before changing a shared source, **Pin current revision** on the approved copy. Save the receiving scene. In the source, change one visible detail, such as the width of the signpost. Save, then **Update from source** only on the other link. Read the selected names before applying. Reopen the set and check the two widths. [Review the update](SCENE_LINKS.md#update-or-pin) before sharing.

---

Missing a control? Open the **source** in [Designer](DESIGNER.md). Missing a file? Use [Find source](SCENE_LINKS.md#when-files-move) in the **receiving** scene. If you're sending the project to someone, [verify the bundle](SCENE_LINKS.md#move-the-scene) away from the original folder.

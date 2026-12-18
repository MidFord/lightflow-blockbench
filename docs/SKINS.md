# Give the same player two costumes

[Manual](README.md) · Skin Workshop requires Blockbench 5.2 and Light Manager

1. Create a **Minecraft Skin** project with a Wide player. Paint a stripe down the outside of one sleeve and save the texture as a 64 × 64 PNG. Use a copy. That stripe makes a useful seam test.
2. Use **Skin Workshop** beside **Create Texture** on the **Textures** toolbar. Choose **Skin source → Local PNG → Choose PNG…**. Set **Source arms** to **Wide · 4 px** and **Output** to **Both**. Click **Generate**.
3. Compare the Wide and Slim previews at the sleeve edge. Slim uses three pixels per arm face. Choose **Save PNG** for each result under separate names. **Add to Project** adds a texture. Match the model's arm width to the chosen image.
4. Put the Slim result on a Slim model and check the stripe from both sides. If it wraps onto the wrong face, check the original **Source arms** before converting again. A legacy 64 × 32 skin starts Wide.

On Desktop, **Player → Java username** looks up the player's active Java skin online. Use a local PNG on Web or if lookup fails. Check permission before sharing another player's artwork.

## Keep a pose with the player

Light Manager adds the pose library in Skin projects. Lift one arm, save the pose from the pose controls and give it a name. Open **Manage poses and groups…**, group the poses and switch between them to check the wrist. Save as `.bbmodel` and reopen. Export selected poses as JSON to reuse them with **Import skin poses from JSON…**. The PNG contains pixels only.

## Direct two characters

Give the first player a wave and the second a walk. On the second, check both boots in profile. If the torso moves but the legs stay still, open the **source** and check the [branches driven by the pose](DESIGNER.md#pose-a-whole-rig). Keep the handheld item under the hand it follows. Swing the arm forward to make sure the elbow clears the shield. Check a crouch from the side for a cape cutting through the body.

In the source, **No pose** clears a Designer pose choice. In the receiving scene, **Reset local pose** on a group or **Poses → Restore source pose** on the link clears local posing. If a keyed pose comes back while you scrub, inspect the timeline before editing the rig again.

[Link the player twice](SCENE_LINKS.md#pose-a-player) and change one instance's texture to the matching second costume. For two different arm widths use matching source models.

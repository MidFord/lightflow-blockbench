# <img src="../assets/readme/0.2.0/brand/icons/cinematic.png" width="26" alt=""> Cut a film in Animate

[Manual](README.md) · **Lightflow Cinematic · Experimental · Requires Studio Render**

[Make a one-second shot](MOTION.md) first. The BOO! example below is a longer montage. Check linked poses immediately before and after a cut. A later clip can lose a pose.

Open a project with Lightflow Cinematic installed and switch to **Animate**. Use **Sequences** in the timeline toolbar or in the animation library. It opens the sequence view inside the same Animate workspace: the viewport, ruler, transport, zoom and docked panels stay where they were.

Use **Back to Animations** or the **Animations** tab to return to the native animation editor. The native playhead, key selection and graph state are restored; your sequence has its own playhead. Changing views does not write to the project.

## Assemble a sequence

1. In **Sequences**, choose a film. Nested shots are indented beneath it in cut order. Use the film row to go back to the complete montage.
2. Add a shot or an animation from the timeline. Drag clips to move them, drag either edge to trim, or use the clip context menu for exact properties, blends and the source shot. If clips would overlap on a track, the clip you are placing goes to the nearest available track without changing its timing. Clips that touch can share a track. A small transition marker follows the incoming clip when two shots blend. Hover the incoming clip to see the blend duration. The marker follows the clip timing and does not change it. A camera blend is not a dissolve between two rendered images.
3. Open **Sequence tools** (sliders icon) in the timeline toolbar and toggle **Shot thumbnails**. Snap and view settings stay open while you make changes. Click outside or press Esc to close. A shot without a saved view can use **Capture thumbnail** from its context menu. This renders one frame from the montage; turning thumbnails on or off does not render or change your edit.
4. Scrub the native time ruler or play with the native transport. A film can use a shared performance track beneath its camera shots.
5. Click a clip to edit its start and duration in **Sequence inspector**. Use the inspector’s three-dot menu for the source, blend, cast and shot layers. Use **Sequence tools → Frame sequence** to see the full cut. The sequence remembers its zoom separately from Animate. Use **Camera** to open the existing camera controls for framing, lens and focus. Open **Sequence tools → Camera curves** for a camera assigned to the active sequence. The plot uses the shared Lightflow curve component; choose a channel and drag the two handles. Use **3D path** to see the trajectory. **Round key** is optional and is for a continuous move, not a cut.

   In *BOO!*, the player's recoil starts at frame **432** and lasts **144 frames**. The golem has its own clip on the track below. To make the player react later without moving the golem, move the player clip, not the shot.

6. The sequence row menu has **Shot Cast**, **Shot Layers** and **Update Thumbnail**. Layer controls apply to the shot, not to the project's default lighting or text. Thumbnails are captured from the actual camera.

Save the **.bbmodel** to keep your cut.

![The BOO! montage in Animate: the player's recoil is selected above the golem and props tracks; the inspector shows its start and duration.](../assets/readme/0.2.0/release-media/cinematics/boo-clip-inspector.webp)

## Check a shot before recording

Right-click the row in **Sequences** and choose **Edit sequence**. Start with **Shot** so you know whether you're checking one take or the whole cut. Then verify **Camera**, **Scene** and **Output**. For a clip without a sequence, [record the viewport](MOTION.md#just-record-the-viewport) instead.

### Shot: how long is the cut?

Check **Active Sequence** first. In *BOO!* the film row is selected, so **1,416 frames** at **24 fps** means the whole 59-second cut, not the length of the player's recoil. Switch between **Frames** and **Seconds** to read the same duration either way.

![Shot tab showing the active BOO! film, 1,416 frames at 24 fps, and a 1280 by 720 MP4 preview.](../assets/readme/0.2.0/release-media/cinematics/shot-timing.webp)

### Camera: whose view gets recorded?

Open **Shot camera** and check **Camera**. Here the film uses **Cut track**. For a single take, choose its camera, then **View shot** to inspect the framing. Check **Framing** before changing the lens: this example captures the **Full Viewport**.

![Camera tab with Cut track selected and the Full Viewport capture area visible under Framing.](../assets/readme/0.2.0/release-media/cinematics/camera-framing.webp)

### Scene: does the action start on the right beat?

**Animation Start (s)** is the point to enter the source animation, not where a clip sits on the montage. Leave **Playback Speed** at **1** for the original pace. Turn on **Follow Camera When Scrubbing** and scrub across a cut to see the camera change with the action.

![Scene tab showing a source offset of zero, playback speed of one and Follow Camera When Scrubbing enabled.](../assets/readme/0.2.0/release-media/cinematics/scene-preview.webp)

### Output: what file will I get?

**Format & image** shares its settings with **Shot**. Pick the format and dimensions once; use **File & video** to set the delivery filename or change the video codec, quality and background. The example is a small **1280 × 720 MP4** for reviewing the edit. Choose **Apply** to keep settings without recording, or **Record** to make the clip.

![Output tab for BOO! with MP4 and 1280 by 720 selected; the filename, codec, video quality and background are below.](../assets/readme/0.2.0/release-media/cinematics/output-format.webp)

Before committing to the full cut, record a short sample at the final crop and frame rate. If it needs transparency or recovery, [choose the output and test it](MOTION.md#save-and-recover-a-take) before you start.

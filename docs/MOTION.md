# <img src="../assets/readme/0.2.0/brand/icons/cinematic.png" width="26" alt=""> A one-second camera move

[Manual](README.md) · Lightflow Cinematic (Experimental) + Studio Render · Use Desktop for a folder of frames

A **sequence** gives a shot a camera and a duration. A **montage** puts shots in order. **Cinematic** is the camera and recording tool; **CineFlow** is a material look. You don't need one to use the other.

| If you already have… | Start here |
| --- | --- |
| A set and a camera move in mind | [Key the camera](#animate-and-export) |
| An animation that already plays | [Record the viewport](#just-record-the-viewport), without a sequence |
| A linked character with its own controls | [Animate one copy](SCENE_LINKS.md#animate-one-copy) |

For linked characters, check the pose on both sides of each cut. Cinematic is experimental. A linked rig can lose its pose in a later clip. Render a short test before you queue the whole sequence.

Start with the [block and floor](FIRST_RENDER.md) in a project that supports **Animate**. Save a copy. Leave one corner of the floor in view so you can tell whether the camera moves. Use a perspective view, Classic and a small output such as 640 × 360.

## Animate and export

1. In **Animate**, switch to **Sequences** and choose **Create sequence** (+) in the animation library. Right-click the new row and choose **Edit sequence**. Under **Shot**, set **Timing** to **Frames**, **Frames** to **24** and **Frame Rate** to **24 fps**. Start the new shot at frame 0.
2. Under **Camera**, check the camera assigned to the sequence. Choose **View shot** to inspect it; use **New camera** only if you need another camera. At frame 0, use **Set view keyframe** or the menu action **Set Camera Keyframe**. Choose **Apply** to return to the timeline.
3. Move to frame 23. Orbit a little to the right, keeping the block centered, and key the new view. Scrub back to 0 and use **Play Preview**. The visible side of the cube should widen while the floor corner slides sideways. If both keys look identical, check the active camera, frame and view before replacing the second key.
4. Open **Edit sequence** again, choose **Output** and set **Output Format** to **PNG image sequence**. Choose **Record** and a fresh output folder on Desktop. Inspect the first and last images. You should have 24 frames, with the camera in a different position at each end.

## Check the camera before you key it

Select the actual camera in the Outliner. In its panel compare **Vertical FOV (°)** and **Focus guide** with the shot frame. The guide helps place focus. It doesn't by itself blur the background. Check which camera the sequence uses before changing its lens. Moving a second camera doesn't switch the shot to it.

For a two-camera test, keep the first wide enough to show both gates. Move the second close to the hinge and choose **Look Through Camera** to check it. Switch back to the first. If the wide shot also changed, inspect the camera assignment and keyframes before continuing.

## Just record the viewport

**Render Frame** composes a still. For a clip, open the **Recording frame** and its settings with no active sequence. In **Record viewport**, pick **Seconds** for a fixed duration or **Animation** to use the length of a selected animation. The example uses a five-second GIF at **480 × 270**; it doesn't add a camera or a sequence to the project. Use **Apply** to keep the settings, or **Record** to capture the viewport. Check the crop in the result before saving.

![Record viewport set to five seconds at 24 fps, GIF and a custom 480 by 270 frame; Record and Apply sit in the footer.](../assets/readme/0.2.0/release-media/cinematics/record-viewport.webp)

The square loop below is a separate 1.17-second recording. For a dancing character, select its animation before you open the dialog. A static model needs motion first.

![Dummy dancing in a viewport recording](../assets/readme/0.2.0/dummy/captures/dummy-dance.gif)

## More than one take

For the complete *BOO!* montage, see [cutting clips in Animate](CINEMA_WORKSPACE.md#assemble-a-sequence) and the [four shot settings tabs](CINEMA_WORKSPACE.md#check-a-shot-before-recording).

Use **Look Through Camera** to inspect the lens and **Match Camera to View** to adopt a new framing. Save the project before switching shots. Make a wide sequence and a close-up sequence. Give both the same frame rate. In **Shots**, use **Add shot** to put the wide shot first and the close-up second in a montage. Scrub across the cut. At 24 fps two one-second shots without overlap should take 48 frames. Hold **Alt** to bypass clip snapping for a fine adjustment. Check the cut, clip timing, fades and audio before export. In shot controls check **Shot cast**, **Shot lights and text** and **Delivery filename** so a title or a hidden light doesn't carry into the wrong take.

Double-click a clip or select it and press **Enter** to adjust its range without changing the source animation. Check the trimmed frame count and total duration before you choose **Apply**. **Cancel** leaves the previous cut intact. Use **Edit original animation** only if you want to change the keyframes shared by clips using that source.

## Save and recover a take

For a long shot, choose **Render or resume in folder…** from the shot menu. Keep the project, modules and render settings unchanged. The recovery route checks saved PNGs and their hashes. Use a new folder after changing the scene. Temporal rendering needs frame history and can't use this recovery path.

You don't need to install FFmpeg. Video formats depend on the encoders available on your machine.

| Output | Pick it for… |
| --- | --- |
| **PNG image sequence** | Reliable transparency or a take you need to resume in a folder with the recovery workflow above |
| **MP4 (H.264)** | A widely playable clip without transparency |
| **WebM** | Video when a compatible encoder is available; test alpha before relying on it |
| **GIF** | A short loop that still reads with a limited palette |

After recording, **Save As** writes the finished result without rendering it again. If you cancel the save dialog, retry from the preview before closing it. [Export troubleshooting](TROUBLESHOOTING.md#output)

Need to hand off motion instead of a rendered movie? [Export animation tracks](ANIMATION_JSON.md) to a matching rig, or [bundle a linked set](SCENE_LINKS.md#move-the-scene) if someone needs the editable models.

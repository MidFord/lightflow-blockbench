# <img src="../assets/readme/0.2.0/brand/icons/cinematic.png" width="26" alt=""> Move an animation to a matching rig

[Manual](README.md) · [Cameras and recording](MOTION.md) · [Linked characters](SCENE_LINKS.md#animate-one-copy)

**Requires Light Manager and a project with Animate.** This exports tracks for a matching rig, not a model or a Minecraft resource pack.

| If they need… | Send… |
| --- | --- |
| The finished picture | A [rendered clip](MOTION.md) |
| Motion for a rig they already have | A `.lightflow.animation.json` file |
| The editable set, rigs and textures | The project and [its linked files](SCENE_LINKS.md#move-the-scene) |

1. Save a spare `.bbmodel` of the destination rig. Make sure the corresponding bones, lights, cameras and links already exist. Give siblings distinct names before exporting. A head called **Head** on one rig won't find a bone called **Skull** on another.
2. In the original, choose **File → Export → Export animations (Lightflow JSON)**. Select the clips you want. The command needs at least one animation.
3. In the copy, choose **File → Import → Import animations (Lightflow JSON)** and pick the file and clips. These commands are also available under **Animation**. Import makes new clips. Use Undo if you selected the wrong ones.
4. Check the first pose, a point between two keys and the last frame. Compare timing and the active light color. Save the receiving project under a new name and reopen it.

**A target is missing or ambiguous.** Check the hierarchy as well as the spelling. Two bones named **Head** may be identified as **Left/Head** and **Right/Head**. The importer stops rather than guessing. Check that Scene Links or Cinematic is installed if those tracks are present.

## A two-second example

Optional. In an animation-capable project with one group called **Head** and one light called **Key**, this clip turns the head by 90° and changes the light from warm to cool. It doesn't create those objects. You can copy the example into a plain text file called `wave.lightflow.animation.json`.

```json
{
  "format": "lightflow_animation",
  "format_version": 2,
  "animations": {
    "animation.wave": {
      "animation_length": 2,
      "loop": true,
      "bones": {
        "Head": {
          "rotation": {
            "0": [0, 0, 0],
            "2": {"post": [0, 90, 0], "lerp_mode": "catmullrom"}
          }
        }
      },
      "lights": {
        "Key": {
          "intensity": {"0": 1, "2": 4},
          "color": {"0": [255, 180, 100], "2": [80, 140, 255]}
        }
      }
    }
  }
}
```

## If you open the file

- **Time** is in seconds. `animation_length` can be inferred from the last key. `loop` accepts `true`, `false` or `"hold_on_last_frame"`.
- **Tracks** identify objects by name under `bones`, `lights`, `cameras`, `scenes`, `linked_bones` and `particles`. In a name, `~1` represents a literal slash and `~0` a tilde. These are not extra folders.
- **Values** can be numbers, XYZ or RGB vectors, or expressions where the channel accepts them. Simple keys use the value directly. A key can also use `post`, optional `pre` or `points`. A pair of values preserves a jump at a single time.
- **Interpolation** accepts `linear`, `step`, `catmullrom` or `bezier`. `smooth` means Catmull-Rom. Bézier handles under `bezier` use `linked`, `left_time`, `right_time`, `left_value` and `right_value`. Extra native settings stay under `settings` where needed.
- **Scene Links** stores pose snapshots under a linked instance's `pose` track with a name and bone positions, rotations and scales. It resolves the bone names against the destination rig. A pose snapshot doesn't include a copy of the model.
- **Effects** keep their own channels under `effects`. Other elements can use `elements` with `node_type` and `animator_type`. Those names and `settings` are reserved.

Version 2 uses names. Lightflow still reads older version 1 files with IDs and can pass supported Bedrock animations to the native decoder. A new Lightflow export uses version 2. Keep the original file if another tool needs the older format.

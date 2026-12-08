# Character models

Put a rigged humanoid model here as `<fighterKey>.glb` and that fighter uses it instead of the sculpted body.
For example: `jensen.glb`, `elon.glb`, `tesla.glb`. The keys are the `key` fields in `src/js/03b_chars.js`.

You can also drop models in a `models` folder next to `ScienceShowdown.exe`, with no rebuild. Those override this folder.

## What works

- **Format:** binary glTF (`.glb`). Convert FBX in Blender: File > Import FBX, then File > Export glTF 2.0 (.glb).
- **Rigs:** Mixamo, Unreal (`pelvis`, `upperarm_l`…), Blender/Rigify (`upper_arm.L`…), Character Creator, VRoid.
  The game needs hips, spine, head, both upper arms, forearms, hands, thighs, shins and feet.
- **Pose and scale:** T-pose or A-pose, any scale (cm or m), facing either way.
  The game scales the model so its hips match the fighter's hip height.
- **Animation:** the game drives the model from its own skeleton, so every move, special and ultimate works.
  Animations inside the file are ignored.

## Keep it light

Two fighters are on screen at once, on laptop graphics. Aim for under **60k triangles** and textures of **2048 px or smaller** per model.
The game warns in the console above 80k triangles. In Blender, use the Decimate modifier to cut triangles down.

## Licensing

Only use models you have the right to use: your own, bought, or with a licence that allows use in this game. Credit the author in the main README.
A model you can only view on a website (no Download button) can't be used.

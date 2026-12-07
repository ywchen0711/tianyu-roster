# Brief: animate a batch of 天宇 characters with PixelLab

You are animating PixelLab characters that already exist. The character data is in `C:\TianyuRoster\roster.json`
(read it; do NOT edit it — several agents work at once). Each character has `id`, `name`, `look`, `attack`
(the name of its basic attack), `pixellab` (the PixelLab character id) and `moves` (`key` m1..m4 with an English
`action`). Only work on the character ids you were given.

## What every character needs

All animations face **west only**: `directions=["west"]`. `animation_name` must be exactly the key below
(the build script finds frames by that name). Characters are 48px; each job costs ~1 generation.

| animation_name | how |
|---|---|
| `idle` | `mode="template"`, `template_animation_id="fight-stance-idle-8-frames"` |
| `walk` | `mode="template"`, `template_animation_id="walking-8-frames"` |
| `attack` | `mode="v3"`, action_description you write from the character's weapon in `look`/`attack`: "steps forward and strikes once with <the weapon>, then returns to fighting stance" (e.g. trident thrust, fan flick, palm strike, claw swipe) |
| `m1`, `m2`, ... | `mode="v3"`, `action_description` = that move's `action` verbatim, one per entry in `moves` |
| `guard` | `mode="v3"`, "braces in a defensive guard, raising the arms and weapon to block, and holds the block" |
| `hurt` | `mode="v3"`, "gets hit, recoils backward with the head snapping back, then recovers to stance" |
| `death` | `mode="v3"`, "struck by a powerful blow, staggers backward and collapses to the ground, lying still" |
| `victory` | `mode="v3"`, "victory pose: straightens up proudly, makes a triumphant flourish with the sleeves or weapon, then holds the pose" |

v3 uses the default frame_count 8 (stored 9 frames with the reference frame). That is fine.

## How to run it

- First `get_character(<pixellab id>, include_preview=false)`: if it is still processing, wait with
  `wait_for_jobs` and check again. If it lists an animation with one of the names above already, skip that name.
- Keep **at most 6 of your own jobs in flight** (other agents share a 20-job account limit). Leave ≥2 s between
  submissions. Use `wait_for_jobs(min_finished=...)` to wait — never sleep-poll.
- If a submission is refused for the concurrency limit, wait for jobs and retry. If a job fails, retry it once.
- Quality check, once per character after its jobs finish: one call
  `pixelart_workbench(argv=["join", "character:<id>:west:m1", "character:<id>:west:m2", ..., "character:<id>:west:attack", "--as", "rows"])`
  and look at it. Redo an animation (delete_animation with its group id, then queue it again, at most once) only
  if it is clearly broken: the figure faces right/east or toward the camera for most frames, turns into a
  different character, or the frames are mostly empty. Small drift or extra effects are fine; do not chase
  perfection.
- Do not create, rename or delete characters. Do not touch any character outside your list.

## Report back

A short table: character id | animations done | anything redone or still missing (with reason). Plus total jobs
submitted. Nothing else.

# 天宇點將錄・像素譜 Tianyu Pixel Roster

HD-2D pixel sprites and named-move animations for 67 characters of the Taiwanese puppet show **天宇布袋戲**
(created and voiced by 黃文耀), with a viewer to browse them and sprite sheets ready for games.

This is an unofficial fan work. The characters belong to 天宇布袋戲. The sprites were drawn with
[PixelLab](https://pixellab.ai) from text descriptions; they are not official art. All text is in Traditional Chinese.

**View:** https://ywchen0711.github.io/tianyu-roster/ (`?c=<id>` opens a character, `?auto` plays everything in turn)

## The viewer

Pick a faction or search for a name or move. Every character stands on a cliff-top stage at dusk, lit from normal
maps (Phaser Light2D) with bloom, colour grading and a vignette. Buttons play each animation; a named move shows its
name on a calligraphy card and throws light and sparks in its colour.

| Key | |
|---|---|
| ↑ ↓ | previous / next character |
| 1–9 | play the n-th button |
| F | turn around |
| A | auto-play |

## What each character has

48 px figures (cells of 80×80, room for the motion), facing west, mirrored for east:

`idle` (fight stance, 8 frames) · `walk` (8) · `attack` · `m1`…`m4` named moves (2–4 per character, 9 frames each) ·
`guard` · `hurt` · `death` · `victory`

## How complete the source material is

The appearance of most 天宇 puppets is not written down anywhere online. Each character carries a `tier`:

| Tier | Shown as | Meaning |
|---|---|---|
| A | 資料完整 | the look is described in a source (the archived official site 天宇指揮中心【風雲戰將】, PTT SKYU, 布袋戲百科, 巴哈姆特) |
| B | 資料部分 | a few features are described; the rest is designed around them |
| C | 依名號推想 | nothing about the look was found; designed from the name, role and weapon |

Move names come from the sources where they exist. Characters with few known moves were given extra moves named
after their titles or weapons; those are the designer's, not the show's.

## Using the sprites in a game

```
assets/roster.json            cell size, factions, and per character: name, title, tier, look, moves,
                              sheet.columns, sheet.anims.<name> = { row, frames }
assets/chars/<id>.png         sheet facing west, one row per animation
assets/chars/<id>_n.png       its normal map (OpenGL convention, green up)
assets/chars/<id>_e.png       the same sheet facing east, with <id>_e_n.png
assets/thumbs.png             the first idle frame of everyone, 10 per row
```

In Phaser:

```js
this.load.spritesheet({ key: 'zhenfo', url: 'assets/chars/zhenfo.png', normalMap: 'assets/chars/zhenfo_n.png',
  frameConfig: { frameWidth: 80, frameHeight: 80 } });
// frame index = row * columns + column; sprite.setPipeline('Light2D') to light it
```

## Rebuilding

`roster.json` (repo root) is the source: every character's PixelLab id, look, and each move's name, effect colour
and the English motion prompt it was animated from. `tools/ANIMATE_BRIEF.md` lists the animation set.

```
python tools/fetch.py [id ...]   # download PixelLab ZIPs into raw/ (not committed)
python tools/build.py [id ...]   # pack sheets, compute normal maps, write assets/roster.json and thumbs.png
node tools/shot.mjs "c=zhenfo" shots/view.png 3   # headless screenshot, pressing the 4th button
```

Normal maps are computed in `build.py` from each frame: a dome from the silhouette plus the art's own light and dark.

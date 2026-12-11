# Exercise video library

## Source and licence
All clips are real people filmed by professional videographers and published on Pexels under the
[Pexels License](https://www.pexels.com/license/): free for commercial use, modification is allowed, attribution is
not required, and you may stream them inside an app and cast them. You may not sell the clips unaltered or re-host
them as a stock library. FitMe trims each clip to up to 30 seconds of continuous movement, muted, with the end cross-faded into the start so it loops without a jump, and shows it inside workouts, which fits that
licence. Each record in `data/videos.json` stores the Pexels ID and source page (`license.source_url`).

Every clip was checked frame by frame. 10 clips that did not clearly show the move were removed.

**Limitation:** Pexels clips come from many different trainers, settings and camera angles. They are not one
consistent FitMe trainer, and there is usually only one camera view (`side_view_url` is empty). For a uniform,
branded library, commission a trainer and replace the files; the pipeline and data format stay the same.

## Coverage
49 of the 68 exercises in `js/data.js` have a trainer clip, plus warm-up and cool-down moves matched by name
(march, arm circles, squats, hamstring stretch). Exercises without a clip yet fall back to the animated figure:
back extension, dips, Y-T raise, face pull, reverse fly, pull-up, chin-up, lat pulldown, band pull-apart, triceps
pushdown, overhead extension, bench dip, calf raise, skaters, shadow boxing, treadmill intervals, rower, bike,
brisk walk, and most yoga poses.

## Adding or replacing a clip
1. Add a line to `data/video_sources.txt`: `key pexels_video_id start_seconds`.
2. Push. The **Build exercise videos** workflow downloads it, cuts up to 30 s with a seamless loop, encodes 720p and 480p H.264 (no audio),
   makes a poster, and updates `video/_meta.tsv` and `video/_sheet.jpg` (a contact sheet to check by eye).
3. Add the clip's details to `scripts/video-catalog.mjs` and run `node scripts/video-catalog.mjs`.
4. Optional: add a `PEXELS_API_KEY` repository secret so the workflow records creator names.

## Supabase content manager
`exercise_videos` (migration 0002) mirrors `data/videos.json`. Admins (rows in `admins`) can edit it in the Supabase
table editor. Seed it with `node scripts/video-catalog.mjs --sql`.

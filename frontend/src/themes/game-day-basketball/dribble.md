# dribble.m4a

The kangaroo's pass (`index.tsx`, `recording`): "thump, thump, thump", a basketball dribbled three times on a gym floor, as the kangaroo dribbles across the bottom of the page.

- Source: "Bouncing basketball" by DigPro120 on Freesound (https://freesound.org/people/DigPro120/sounds/811910/, 12 June 2025): a basketball bounced on a floor, recorded with a Zoom H2n. Made from Freesound's high-quality preview, `811910_7414526-hq.mp3`, SHA-1 `bfa29a59dd2ca16c9aaa4ce47103a9cf659f41d4`.
- Licence: CC0 1.0, a public domain dedication (the Freesound page: "Creative Commons 0"). No credit is required; this note keeps the source.
- Made with: `ffmpeg -i 811910_7414526-hq.mp3 -af "aformat=channel_layouts=mono,atrim=start=1.38:end=3.1,asetpts=PTS-STARTPTS,afade=t=in:d=0.01,afade=t=out:st=1.5:d=0.22,volume=1.5dB" -ac 1 -ar 44100 -c:a aac -b:a 64k dribble.m4a` (ffmpeg 9.0.2): three bounces, mono, with a short fade, and as loud as its peak lets it be (-26.6 LUFS, its peak at -1.9 dBFS: a bounce is short and sharp, so its loudness over the whole clip stays low); 1.72 s and 15,285 bytes, SHA-1 `8e2ab718cbac83b4878fccd018ce066a807596f2`. Two runs of the command gave the same bytes.

# yankee-doodle.m4a

The eagle's sound (`index.tsx`, `recording`): a drum tap, then a fife corps plays the first line of "Yankee Doodle".

- Source: "Reveille Variation/Drum Call/Slow Scotch/Quick Scotch/Yankee Doodle/Mont...." by The United States Army Old Guard Fife and Drum Corps, from the album "Celebrating 50 Years", on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:The_United_States_Army_Old_Guard_Fife_and_Drum_Corps_-_09_-_Reveille_VariationDrum_CallSlow_ScotchQuick_ScotchYankee_DoodleMont.ogg), from the Free Music Archive (https://freemusicarchive.org/music/The_United_States_Army_Old_Guard_Fife_and_Drum_Corps/Celebrating_50_Years/09_1434).
- Licence: the two sources state it differently, and this is not settled.
  - Commons labels the file CC0 1.0. Its licence review template is empty, so no reviewer has signed that label.
  - The Free Music Archive page, the source that Commons names, says "Public Domain Mark 1.0 License". A mark is a statement about status, not a dedication by the author.
  - The developer accepted this recording on 2026-11-01, with these facts in view. This note keeps the source.
- Made with: `ffmpeg -ss 105.5 -t 2.85 -i "<the file above>" -af "afade=t=in:d=0.03,afade=t=out:st=2.55:d=0.3,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 40k -movflags +faststart yankee-doodle.m4a`

# chick-peeps.m4a

The spring look's sound (`index.tsx`, `recording`): a baby chick, peeping.

- Source: "Fowl - Chicken; Baby Chick, Peep" by TheKingOfGeeks360 on Freesound: https://freesound.org/people/TheKingOfGeeks360/sounds/826677/
- Licence: CC0 1.0 (public domain dedication), stated on that page. No credit is required; this note keeps the source.
- Made from Freesound's high-quality preview, with: `ffmpeg -ss 5.45 -t 1.9 -i 826677_15895934-hq.mp3 -af "afade=t=in:d=0.02,afade=t=out:st=1.6:d=0.3,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k chick-peeps.m4a`

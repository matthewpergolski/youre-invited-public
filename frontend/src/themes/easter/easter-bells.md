# easter-bells.m4a

The sunrise look's sound (`index.tsx`, `recording`): church bells.

- Source: "Church bells - Leverkusen, 2007.oga" on Wikimedia Commons, by natalie, from pdsounds.org: https://commons.wikimedia.org/wiki/File:Church_bells_-_Leverkusen,_2007.oga
- Licence: public domain. The page says: "This work has been released into the public domain by its author, natalie. This applies worldwide." Where that is not possible, she "grants anyone the right to use this work for any purpose, without any conditions, unless such conditions are required by law." It is not labelled CC0, but it asks for no credit and sets no condition; this note keeps the source.
- Made with: `ffmpeg -ss 7.6 -t 2.2 -i "Church bells - Leverkusen, 2007.oga" -af "afade=t=in:d=0.05,afade=t=out:st=1.6:d=0.6,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k easter-bells.m4a`

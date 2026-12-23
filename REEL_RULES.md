# SACHHH reel rules

Every reel goes through these checks automatically. A reel that fails any **hard rule** is
not posted, and its story is not retried for 48 hours. Each rule exists because a real
reel broke it.

Shape (22 Dec 2026): about 25 seconds, 5 to 7 scenes. Viewers left after 4.6 seconds of a
45 second reel, so the first line must say what changed for people, in 9 words or fewer.

## Which stories get a reel
- 3 or more outlets have reported it, and SACH's editorial score is 7+.
- Not sport, not prices/weather/listings, not flagged by the editorial checks.
- Not a follow-up of a story that already had a reel in the last 36 hours
  (shares 2+ key headline words with it, e.g. a fourth Reko Diq angle).
- Posting: checked every 15 minutes from 7am to 1am Pakistan time; one reel per newly
  big story, at least 30 minutes apart, up to the daily cap.

- Stories that change daily life (prices, safety, courts, jobs) get a small lead over
  ceremonial ones (visits, meetings, condolences): median 13 views against 8 (98 posts).

## Two writers
The AI script is tried first. If it fails the rules, the no-AI script (outlets' own
sentences) is tried. The story is only rejected when both fail.

## Hard rules: the script (checked before rendering)
1. At least 3 fact lines.
2. No two lines say the same thing (no more than half their key words shared).
3. Every line is a complete sentence: starts with a capital, ends with . ! or ?
4. No line over 28 words.
5. No website junk: "appeared first on", "[…]", links, "subscribe", "read more", ©.
6. Every number spoken or shown appears in an outlet's report, written the same way
   (so "Rs1.19" can never become "19"). "Rs313" and "nine" in a report both count.
7. No amount cut off ("an increase of Rs1.").
8. A quote card must be word-for-word in a source.
9. A stamp must be a name that appears in its own sentence, never a date.
   Never one empty word ("SUBSEQUENT"). A date never becomes a number card.
9b. A side's position ("internationally recognized", "illegal actions") must name who holds it.
    A line the fact check refused once stays refused unless it names who said it.
9c. "Just" (just signed) only when a report uses it.

Chart graphics follow the story: up, down, or flat when unclear. A price cut never shows
a rising line.

## AI editor (free model)
Blocks the reel if a line:
- states an accusation or opinion as fact without crediting who said it,
- makes no sense on its own ("The division said…" which division?),
- repeats another line,
- has a card that is unrelated or misleading,
- could be defamatory, inflammatory or graphic.
Also scores clarity 1–10; below 6 is blocked. Lines it names are dropped and the
script is checked again once. If the AI can't run, the hard rules alone decide.

## Hard rules: the finished video (checked before posting)
10. Length 14–50 seconds.
11. At least 4 different photos (only when the montage is on).
12. No more than 1.5 s of black or empty screen.
13. No picture frozen for more than 6 s.
14. Audio not silent.

## Photos
Default: no auto-picked photos. Only the story's own news photo (from the outlet's article)
is shown, on photo scenes and as the cover. Reason: a script cannot see what is in a photo,
so searched photos sometimes showed unrelated people.

Montage (OFF; REEL_PHOTOS=1 turns it on) used these rules:
- Outlets' own article photos first; inline photos only from inside the story body and
  only if their caption or file name shares a headline word.
- Free-licensed photos (Openverse / Wikimedia Commons) only for multi-word names, and only
  when the photo's title or tags name them. Credited in the caption.
- No generic photos of people (soldiers, crowds): they could show the wrong country or event.

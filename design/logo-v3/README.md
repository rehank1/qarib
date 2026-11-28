# Qarīb logo v3: "Kawkab" (the star-lamp in the niche)

## Concept
A pointed Persian mihrab arch, drawn in gold line work, with a jewel-cut eight-point (khatam) star hanging in it on a fine chain.
The arch is the prayer niche found in every masjid, so the icon reads as "prayer" straight away. The hanging star is the lamp from the Light verse.

- **Quran 24:35**: «مَثَلُ نُورِهِ كَمِشْكَاةٍ فِيهَا مِصْبَاحٌ ۖ الْمِصْبَاحُ فِي زُجَاجَةٍ ۖ الزُّجَاجَةُ كَأَنَّهَا كَوْكَبٌ دُرِّيٌّ»
  "The example of His light is like a niche (mishkāt) in which is a lamp; the lamp is within glass; the glass as if it were a brilliant star."
  The arch is the *mishkāt*, and the faceted star is the *kawkab durriyy*, the glass that shines like a star.
- **Name**: قَرِيب (Qarīb, "Near"), from **Quran 2:186**: «وَإِذَا سَأَلَكَ عِبَادِي عَنِّي فَإِنِّي قَرِيبٌ». The light hangs close, inside the niche, within reach.

## Craft
- Engraving-style contrast: a bold 12-unit outer arch and plinth, with a 2.2-unit hairline inner arch and chain.
- The arch is a true pointed (two-centred, Persian-profile) arch. Its apex is a sharp mitred point, and small impost capitals mark the springline.
- The star has 16 facets in alternating light and dark gold, so it looks like cut metal without drop shadows or filters.
- Palette: gold gradient #f6dc96 → #e8c16a → #b98d34 on a teal-black radial background (#1c363c → #0f1c20 → #091215). The only glow is one soft radial behind the star.
- Android adaptive icon: the mark is scaled to 0.92 so it sits inside the central 66 dp safe circle (radius about 156 px at 512).
- Small sizes: `qarib-logo-48.png` uses a simplified cut. It has a heavier 22-unit arch, no hairlines, a thicker chain and a larger star, so at 48 px the arch and star silhouette still reads.

## Files
- `qarib-logo.svg`: 512 viewBox, full-bleed background (detailed cut)
- `qarib-logo-512.png`: rendered from the detailed cut
- `qarib-logo-48.png`: rendered from the small-size cut
- `mark.svg`: the symbol only, in gold, with a tight viewBox and no background. On light backgrounds the gold has low contrast. For light UI, use it on the dark tile or in a darker gold.

## Typography
Arabic is set in **Amiri** Bold (Khaled Hosny, SIL Open Font License 1.1), taken from `@fontsource/amiri` and shaped with HarfBuzz (harfbuzzjs). Amiri is used for the wordmark قَرِيب. The icon itself contains no text, which avoids any Quranic text on a surface that could be stepped on or reduced to mush.

## Why it won
Five concepts were made: an engraved arch with a Mamluk lamp, a qaf letter as the lamp, the star-lamp, a gold seal medallion, and the arch framing the word.
- The Mamluk lamp looked like a vase.
- The qaf read as a letter, not as a light.
- The medallion read as a coin or crypto token.
- The arch with the word turned to mush at 48 px.

The star-lamp gives both the instant "masjid" cue and a precise Quranic image. It holds up at 48 px, and the faceted star looks like a jeweller's piece rather than clip art.

Trademark clearance has not been checked.

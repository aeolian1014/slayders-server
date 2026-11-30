# Premium design rulebook (learned from the owner's 8 premium decks + 35 web examples)

Slide 13.333 x 7.5 in. The owner has MANY premium styles, not one. Each deck uses ONE style below, chosen for the topic,
and the decks must not all look alike. Reference sheets: `../../assets/premium-examples/user/<deck>/sheet.png`.

# PART 1 - CRAFT RULES (every style)
- Alignment: every text box in a column starts at the same x. Content margin >= 0.5 in (photos/colour may bleed).
- Size every text box with `K.textH(text, pt, w, { font })` and `margin: 0`. Never two text boxes overlapping; never text
  covered by a shape; text on a photo only with a scrim (35-60%) or on a calm dark/light area.
- Sizes: one hero element per slide (a title 60-100 pt, a number 120-250 pt, a big photo/cut-out, a diagram or chart).
  Body 13-16 pt, max 35 words; labels/sources 9-11 pt. Nothing in between without a reason.
- Vertical rhythm: label -> title 0.25 in; title -> subtitle 0.15-0.3; subtitle -> body 0.4-0.6; body -> source 0.3+.
  The whole stack must end by y 6.9. Equal gaps inside rows of cards/columns; all tops equal.
- Header via `K.frame(s, {left, n, total, color, muted, font})` on slides 2..last (same place every slide), unless the
  style says its own top bar (Carousel, Icon-nav) replaces it.
- Pictures: real subject, sharp, from the list; one picture file per slide (never the same file twice in a deck).
- Fonts: 2-3 from the style's list only. Uzbek Latin with ‘ ’ marks. No emojis, no placeholder text.

## Toolkit (K = tools/kit.js; all sizes in inches)
`K.photo(s,file,{x,y,w,h,name,transparency})` crop-fill · `K.cutout(s,file,{x,y,h|w,name})` true aspect ·
`K.scrim(s,{x,y,w,h,color,transparency})` · `K.frame(...)` · `K.textH(...)` ·
`K.pills(s,file,{x,y,w,h,n:6,gap:0.12,wave:0.25,name:'!!p'})` photo sliced into rounded vertical pills (returns rects) ·
`K.card(s,file,{x,y,w,h,skew:18,name})` slanted parallelogram photo card · `K.round(s,file,{x,y,size,name})` round
thumbnail with white ring · `K.glow(s,{x,y,size,color})` soft colour glow · `K.icon(s,'LuBrain',{x,y,size,color,name})`
one-colour icon (react-icons names: Lu*, Tb*, Fa*, Md*, Pi*).
Native shapes: `s.addShape(pres.ShapeType.rect|roundRect|ellipse|parallelogram|triangle|line|chevron|donut|arc, {...})`,
charts `s.addChart(pres.ChartType.bar|line|pie|doughnut|area, data, {...})` (bar + `barDir:'col'` for columns).
Background outline word: `s.addText('WORD', {fontSize: 250-380, color: <bg hex>, outline: {size: 1.25, color: 'F2F2F2'},
objectName: 'bg-word'})` added FIRST; the bot makes it faint grey automatically.

# PART 2 - STYLES (pick ONE per deck; every slide of the deck follows it)

## STYLE: dossier
From "Sun'iy intellekt xavflari". For: technology, AI, IT, cyber, law, crime, danger, war, ecology risks, statistics-heavy.
- Base #0A0A0B, text #F2F2F2, muted #8A8F98, ONE signal colour (red #E5262B, or cyan #22D3EE, or acid green #A3E635).
- Fonts: titles/numbers Bahnschrift SemiBold Condensed; key sentence Sitka Banner italic; body Segoe UI; labels Cascadia
  Mono 9-10 pt like file codes ("FAYL 03 // DEEPFAKE // 2024").
- Devices: giant numbers 150-250 in white with the unit or key part in the signal colour; giant outline word behind a
  subject; dark photos tinted toward the signal colour (scrim of the signal colour 70-80%); HUD header (left code,
  right "● REC  FAYL 03 / 10") and a footer line of coordinates/labels; thin hairline rows with [01] mono numbers.
- Slides: COVER giant outline word + title 76 pt caps + serif line; NUMBER slide; LIST rows [01]..[06] with small
  bar meters; PHOTO right half dark-tinted; QUOTE serif 28-36; CLOSING serif line + "RAHMAT" 150.

## STYLE: editorial
From "Rang psixologiyasi". For: psychology, art, design, marketing, society, education, literature, economics-light.
- Mixes 3 slide bases for rhythm: dark #121214, warm paper #F2EFE9, and 1-2 full-bleed colour slides in the accent.
- Fonts: display Bahnschrift SemiBold Condensed (titles 72-230); serif Sitka Banner italic (subtitle 28-60); body
  Segoe UI / Segoe UI Light; labels Segoe UI 9-11 caps charSpacing 4.
- Devices: soft colour glows (`K.glow`, 2-3 per dark slide, large, behind text); full-height colour columns (6 tiles
  across the slide, each a colour/idea, text inside 0.25 from the edge); dot-matrix infographic (10x10 ellipses =
  100%); numbered lists with coloured dots; huge numbers 1 2 3 4 in different colours with a hairline under each.
- Slides alternate dark / paper / colour. Closing: serif sentence + giant RAHMAT on a glow background.

## STYLE: speed
From "Lamborghini". For: cars, motorsport, aviation, sport, brands, fashion, technology products.
- Base dark grey #1E1E20 to #2A2A2D (not pure black), white text, ONE hot accent (red #E10600 or yellow #FFC400).
- Fonts: titles Segoe UI Light 40-60 (elegant, with the model name in italic), labels Bahnschrift; numbers Tw Cen MT
  Condensed Extra Bold 80-120. Body Segoe UI 13-14, short.
- Devices: full-bleed dark photos; the subject as a big cut-out (h 4-6 in) overlapping colour shapes; 2-3 diagonal
  accent stripes/parallelograms (rotate 30-60 deg, accent colour, solid) crossing the slide; huge ghost brand word in
  the background (outline, faint); small text panels (dark rect 70% opaque) next to the subject; a big number top right.
- Slides: COVER cut-out + stripes + name; PHOTO full-bleed + text panel; SPLIT diagonal (parallelogram photo + text);
  STATS row of 3-4 big numbers; GALLERY 2-3 photos in slanted frames (`K.card`). Morph: `!!hero` cut-out moves.

## STYLE: carousel
From "Car Cards". For: comparing 4-7 items of one kind (brands, countries, planets, animals, cities, models, eras).
- Every slide = one item. Full-bleed photo of the item, darkened (scrim 50-60% black from the left).
- TOP NAV on every slide: a 1 pt white line across at y 0.55, on it 4-7 round thumbnails (`K.round`, 0.45 in) or icons,
  the CURRENT one bigger (0.75 in) - named `!!n1..!!n7` so morph grows/shrinks them.
- Item name huge at left middle (x 0.6, y 3.2): display font 54-72 (Segoe UI Black italic or Bahnschrift).
- A cascade of 4-5 slanted photo cards (`K.card`, skew 18, h 2.6-3.2) from x 4.2 to 13.3, overlapping, the current
  item's card in front and biggest, names written vertically on cards are optional. Cards `!!c1..!!c5` shift each slide.
- Short facts (2-3 lines, 13 pt) under the name. Last slide: summary/compare table or closing over a photo.

## STYLE: blueprint
From "Fighter Jet". For: engineering, machines, weapons, space, architecture, inventions, physics.
- Base #0D0F12 with a faint grid (thin lines every 0.5 in, #FFFFFF at 94% transparency) and 2-3 faint technical
  line drawings or outline icons (8-12% opacity) in corners.
- Fonts: titles Bahnschrift SemiBold 40-60 white; specs/labels Cascadia Mono 10-12; body Segoe UI 14.
- Devices: the subject as a big cut-out (h 4-6 in) breaking out of the grid; spec callouts with thin lines pointing to
  parts of the subject (line + small dot + mono label); spec tables as mono rows with hairlines; cloud/smoke photo
  overlays allowed.
- Slides: COVER subject + bold title; SPEC slide (callouts); SECTION text left / subject right; TIMELINE; CLOSING.

## STYLE: pills
From "Nature Cards". For: nature, geography, travel, seasons, climate, oceans, countries' landscapes, biology habitats.
- Every slide: one full-bleed landscape photo slightly darkened, plus the SAME photo of the next slide shown through
  `K.pills` (6-7 pills, x 6.0-12.8, y 0.8-6.7) - the pill group named `!!p` so morph animates them between slides.
- Left edge: a vertical column of 5-7 `K.round` thumbnails (x 0.35, 0.55 in, current one 0.9 in), named `!!t1..`.
- Title at x 1.4: Segoe UI Black italic or Bahnschrift 44-60 white, 1-3 lines; 2-3 short lines of body under it.
- Text always on the dark side of the photo (add a left scrim 0 -> 6 in, black 45%).

## STYLE: icon-nav
From "Mehnatga bo'lgan rag'bat". For: management, economics, HR, processes, systems, strategy, methods, any
"how it works" topic.
- Base #2B2B2E (charcoal), white/light text, diagrams in NEON outline colours (cyan #22D3EE, green #4ADE80,
  yellow #FACC15, orange #FB923C, red #F87171, blue #60A5FA) - outlines 1.5-2 pt on dark fills are fine HERE.
- TOP BAR on every content slide: a dark strip (y 0-0.95) with 7-9 icons (`K.icon`, 0.42 in) in rounded squares, one
  per section; the CURRENT section's square lit (light fill + glow) - named `!!nav1..`, the light box `!!active`.
- Every slide has ONE native diagram drawn with shapes: concentric rings (donut/ellipse, labels with leader lines),
  2x2 quadrant with axes, funnel/prism with coloured rays, chain of rounded links, layered pyramid/stack, flow of
  rounded boxes with arrows, target circles. Labels 11-12 pt Segoe UI; titles 24-32 pt Segoe UI Semibold.
- Cover: dark photo + bold title 40 + pill photo slices on the right.

## STYLE: brand-light
From "Nescafe". For: companies, brands, products, food, business history, tourism, health products.
- Base white #FFFFFF / cream #FBF7F2; palette from the subject (coffee: #4A1E0E #8B3A1E #D9752B #F2B33D; or the
  brand's own colours). Fonts: titles Segoe UI Black / Franklin Gothic Heavy caps 28-40 in the dark brand colour;
  body Segoe UI 12-14; big numbers Franklin Gothic Heavy.
- Devices: "FAKT 1..5" slides: full photo split by an angled colour panel (parallelogram, brand orange) with
  "FAKT" + huge number + 2 lines; object infographics (cups, bottles, products stacked as a timeline with year tags);
  coloured tab-cards in a row (solid colour heads, white body, numbers 01-04); people cards with photo + colour bar;
  world map with callouts; real logo/brand photos.
- Mostly light slides, 1 of 3 slides a full-photo FAKT slide.

## STYLE: consulting
From the web examples (McKinsey/BCG/Bain/Deloitte). For: finance, economics, statistics, market research, policy.
- White base, navy #0B2545 + one accent (teal #13A89E or orange #F28C28). Fonts Segoe UI Semibold titles 26-32 written
  as a full-sentence "action title" (the conclusion), Segoe UI body 12-14, numbers Bahnschrift SemiBold.
- Devices: native charts with a highlighted bar and a callout box; KPI tiles (big number + label) in a row; 2x2
  matrices; numbered key-findings on the left + evidence chart on the right; source line bottom-left on every slide.
- Cover: half photo / half navy block with title. Clean grid, lots of white space, thin grey rules.

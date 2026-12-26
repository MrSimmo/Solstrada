# Design spec — Solstrada

Updated: 2026-12-26
Sources: no brand guide exists. Drawn from the glossy holiday postcard of the 1970s and 80s: white border, over-saturated photograph, hand-painted lettering, perforated stamps, ballpoint on the back.

## Idea
The game is a postcard you climb into. The title screen is the front of a card: a live 3D scene inside a white border, with painted lettering across it. Starting a drive pushes the border off the edges of the screen until you are in the picture. Menus that need reading are the back of the card: white, ruled, with a stamp in the corner. Finishing a tour prints the best view of the run as a postcard, which the player keeps. This is the one bold idea; everything else stays quiet.

## 1. Tokens

### Colour
| Token | Value | Use |
|---|---|---|
| `--card` | `#ffffff` | Card border, card back, text on the scene |
| `--card-shade` | `#e8eef6` | Rules, stamp paper, select boxes |
| `--card-press` | `#d4dfee` | Stamp paper under the pointer |
| `--ink-veil` | ink at 50% | Touch controls, and the scene behind a postcard |
| `--ink` | `#23186b` | Ballpoint violet-blue: all text on card, outline of scene lettering |
| `--ink-soft` | `#5b5399` | Secondary text on card |
| `--coral` | `#ff4a3d` | Primary action, danger, the hero car |
| `--coral-deep` | `#c9271f` | Coral text on card, pressed coral |
| `--sun` | `#ffc21f` | Clock, focus ring, rewards |
| `--lagoon` | `#00a9b4` | Turbo, second accent |
| `--lagoon-deep` | `#007680` | Lagoon text on card |

### Typography
| Token | Family | Size / line height | Weight | Use |
|---|---|---|---|---|
| `--type-mark` | Sansita Swashed | clamp(64px, 15vw, 230px) / 0.85 | 800 | Wordmark, title only |
| `--type-place` | Sansita Swashed | clamp(34px, 6vw, 84px) / 0.95 | 800 | Stage names, screen titles, results |
| `--type-clock` | Sansita Swashed | clamp(44px, 7vw, 84px) / 0.9 | 800 | The checkpoint clock only |
| `--type-number` | Barlow Condensed italic | 20–96px / 0.9 | 800 | Speed, position, score |
| `--type-label` | Barlow Condensed | 16–22px / 1.1 | 600 | HUD labels, buttons |
| `--type-body` | Barlow Semi Condensed | 16–18px / 1.45 | 500, 700 | Reading text |

Sentence case everywhere. Scene lettering sits on a slope of −5°, as painted signs do.

### Spacing and layout
Scale: 4, 8, 12, 16, 24, 32, 48, 72. Card border: `--border` = clamp(10px, 1.8vw, 26px), lower edge `--foot` (84 px on short screens, 92–132 px, 262 px on phones held upright) to carry the menu. Breakpoints: compact ≤ 600px wide; short ≤ 480px high. All edges respect safe-area insets. Card backs are left aligned with a vertical rule at the middle on wide screens, as on a postcard: reading on the left, choosing on the right.

### Shape and depth
Square corners. Actions are perforated stamps (scalloped edge cut by a mask). No shadows on flat elements; the card itself casts one hard ink-tinted edge when it is over the scene.

### Motion
One orchestrated move: the border opening into the drive (700 ms, ease-in-out) and closing again at the end. Card flips are 420 ms. HUD numbers never tween except the clock gaining time. Reduced motion: fades instead of flips and border travel, no camera shake, no speed streaks.

## 2. Components and patterns
- **Stamp button:** coral, perforated edge, label in `--type-label` at 22px. One per screen.
- **Line button:** label written on a rule in ink; the rule turns coral on hover and focus.
- **Scene lettering:** white fill, ink outline (8% of size), hard offset in coral. Wordmark, stage names, "Checkpoint", results.
- **HUD:** figures straight on the scene in white with an ink outline; no plates. Clock in `--sun`. Turbo is a slanted bar in `--lagoon`.
- **Airmail bar:** coral, white and lagoon diagonal stripes. Used only for progress (loading, distance through the stage).
- **Postcard:** 3:2 photograph, white border, place name in scene lettering, date stamp with the time achieved.
- **Empty states:** an outlined slot and what to do ("Finish a tour at Neon Harbour to get this card").

## 3. Avoid
Synthwave clichés (purple grid, chrome text, scan lines), cream paper, all-caps labels, eyebrow text above headings, rounded cards, soft shadows, glass blur, arrows after labels, emoji, dashboards with fake gauges.

## 4. Accessibility
Text contrast ≥ 4.5:1; HUD figures keep their ink outline over any scene. Focus: 3px `--sun` outline with a 2px ink ring inside it. Touch targets ≥ 48px. Fork choice, warnings and turbo readiness are shown by shape and words as well as colour. Menus work by keyboard and gamepad.

## 5. Themes
One theme. The card stays white at night.

## 6. World art direction
Stylised realism: clean, crisp shapes and saturated colour under physically based light. Each stage has one dominant hue, one accent and one landmark. Haze separates near, middle and far. Detail lives near the road; the horizon is silhouettes.

| Stage | Light | Hue | Landmark |
|---|---|---|---|
| Cala Sole | Late morning, cumulus | Turquoise and white | White village above the bay |
| Vigna d'Oro | Late afternoon | Gold and olive | Stone viaduct |
| Red Gate Canyon | Hard midday | Rust and sky blue | Rock arch over the road |
| Elder Wood | Shafts through canopy | Deep green | Trunks as wide as the car |
| Mirror Marsh | Dawn fog | Rose and grey-green | Causeway across still water |
| Thunder Head | Storm | Slate and foam | Lighthouse |
| Whitecrown Pass | Alpine evening | Blue-white and rose | Cable bridge |
| Tramonto Bay | Sunset | Orange and violet | Sun on the sea |
| Neon Harbour | Night, wet | Ink and neon | Skyline |
| Aurora Flats | Night | Teal on black | Aurora mirrored in salt water |

## 7. Gaps
None open.

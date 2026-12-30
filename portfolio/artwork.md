# Stockdiff artwork

The product thumbnails use one [WebP sheet](../assets/parts.webp) at `stockdiff/assets/parts.webp`. The built-in imagegen tool generated the original square PNG. FFmpeg encoded a 768 × 768 WebP for the report. CSS selects one cell per product family. The pictures illustrate the fictional shop's range and do not specify technical compatibility or exact variants.

The report also uses an original [Stockdiff mark](../assets/stockdiff.svg), line icons and contour graphics. The repository's DM Sans and IBM Plex Mono font files are bundled with their [DM Sans](../assets/dm-sans-OFL.txt) and [IBM Plex Mono](../assets/plex-mono-OFL.txt) licenses.

## Generation prompt

```text
Use case: product photography. Generate ONE perfectly SQUARE image, a seamless SPRITE SHEET of sixteen isolated catalog products for an upscale bicycle parts store. A strict invisible 4 by 4 evenly spaced grid on pure flat white (#ffffff) seamless background. Precisely four equal rows and four equal columns, each tile square, every one of the 16 images centered inside its own cell and comfortably inset with generous blank white space, the item fills about 70% of the cell. The tile centers are at exactly 12.5%, 37.5%, 62.5% and 87.5% of image width and height. No borders, no lines, no text, lettering, watermarks, labels, logos or packaging. Photoreal studio product shots seen at detailed three-quarter angles, visually striking even at thumbnail size. Excellent material definition, neutral lighting, crisp shadows just under each, rich dark and silver tones with colorful accents. Each listed item must be shown in its own tile, uncut and completely separate.
ROW ONE, from left: (1) a pair of black bicycle disc brake pads with warm copper rectangular friction surfaces and short tab with hole, slightly overlapping each other (2) single knobby black bicycle tire with tan sidewalls, upright at a slight angle (3) silver metallic multi-gear bicycle cassette sprocket stack (4) a bright burnt orange mountain bike platform pedal with axle.
ROW TWO, from left: (1) a compact black ergonomic racing bicycle saddle on its rails (2) coiled silvery bicycle roller chain (3) a matte dark green road cycling helmet with vents (4) steel brake disc rotor with cutouts, round.
ROW THREE, from left: (1) pair of cinnamon brown ribbed handlebar grips (2) a black and chrome bicycle rear derailleur (3) cylindrical silver mini bicycle pump on a diagonal (4) an olive green canvas bike saddle bag with black straps.
ROW FOUR, from left: (1) black road bike drop handlebars (2) a white sports water bottle with a black cap (3) compact bright red rear bike safety light with black housing (4) black bicycle crankset with toothed chainring and crank arm.
Keep the invisible 4x4 layout exact. The result will be viewed one square tile at a time. White seamless background all the way to the edges.
```

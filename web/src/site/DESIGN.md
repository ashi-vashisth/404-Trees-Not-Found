# RootMap site view: design decisions

- **For:** hackathon judges and district planners. **One thing:** see where trees fit on a real Bangkok street, and why.
- **References:** printed OS/BMA planning sheets (paper ground, hairline rules, plain sans labels); FT data graphics (one accent colour, numbers in a mono face, no boxes); Google Earth (the photographic city does the visual work, not the UI).
- **Type:** IBM Plex Sans + IBM Plex Sans Thai for text, IBM Plex Mono for numbers. Scale 12/13/14/16/20. Line length ≤ 60ch.
- **Colour:** paper `#f3f0e8`, ink `#1d1f1c`, accent leaf `#2f6b3a` (primary button, selected row, focus only), neutrals `#6b6a63` and rule `#d6d0c3`. Tree-size colours come from the brief's legend (green/yellow/orange/grey) and appear only as data marks.
- **Space & shape:** 4/8/12/16/24/40. Radius 4px. Borders 1px rule; section heads close with a 1px ink rule. One shadow: `0 1px 2px` on floating map panels.
- **Motion:** the drones and the camera following them. Pins drop in 250 ms as each point is scanned. Nothing else moves.
- **Memorable thing:** four drones mapping a real Sukhumvit stretch, then the planted trees growing and casting real 15 April shadows as you drag the sliders.

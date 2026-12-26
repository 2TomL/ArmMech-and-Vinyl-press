# ArmMech — Vinyl Pers & Industriële Robotica

Interactieve demonstratiesite voor ArmMech: hydraulische platenpersen en zware 6-assige industriële robotarmen. Volledig in WebGL (Three.js) met interactieve 3D-modellen, geluideffecten en een modern terminal-design.

## 🎯 Projectstructuur

```
├── index.html              # Hoofd-landingspagina (4 secties + contact)
├── press.html              # Standalone 3D-viewer voor de vinyl-pers
├── style.css               # Hoofd-stylesheet (amber terminal-design + 3D relief)
├── script.js               # DOM, navigatie, sectie-schakeling
├── scene3d.js              # Three.js scene management (arm & pers)
├── press.js                # Vinyl-pers 3D-model (hydraulica & procedureel)
├── press-tex.js            # Textuurrenderer voor het labelontwerp
└── README.md               # Dit bestand
```

## 📋 Secties

### S01 — Home: Robotarm
- **Interactief 3D-canvas** van een 6-assige industriële robotarm
- Bestuur met muis: beweeg de arm, klik om te grijpen
- Realtimegeometrie: gears, kabelgoten, hydraulische cilinders, pads
- **Canvas-refresh automatisch** bij hernavigatie (geen witte schermen meer)

### S02 — Drie Persen, Eén Standaard
Drie hydraulische platenpersmodellen voor LP-productie:
- **AM-HP 02 Single**: 80 ton, 45s/cyclus, handbediend
- **AM-HP 04 Standaard**: 120 ton, 30s/cyclus, transferarm (gemarkeerd)
- **AM-HP 06 Dubbel**: 2×120 ton, 180 platen/uur, grote oplages

Interactieve kaarten met 3D reliëf-effect (perspective, hover-lift, schaduwen).

### S03 — Technologie
- **3D-model van de AM-HP 04 vinylpers** (ingebed iframe)
- Hydraulische persram, stoomverwarmde platen, transferarm, besturing
- Genummerde technologie-blokken met uitleg

### S04 — Contact
Contactformulier met modelkeuze (AM-HP 02/04/06) en direct contact.

### S05 — Pers (press.html)
Standalone 3D-viewer van de vinyl-pers. Berekent procedureel:
- Hydraulische circuits (kleuren op basis van druk)
- Textuur van het vinyl-label (randdom)
- Renderloop met camera-controle (sleep = draaien, scroll = zoom)

## 🎨 Design & Stijl

**Terminal-ästhetiek**: amber tekst (#ffb454) op donker (#040506)
- Monospace lettertype (Cascadia Mono / Consolas)
- Subtiele scanlines-overlay
- Dunne, afgeschuinde randen
- **3D-reliëf-effect**: 
  - Panelen hebben schaduw en kantelen bij hover
  - Knoppen zijn verhoogd, indrukbaar
  - Invoervelden zijn verzonken
  - Gauge-balken hebben diepteindruk

## ⚙️ Technologie

| Component | Technologie |
|-----------|------------|
| **3D Graphics** | Three.js (webpack CDN) |
| **Geometry** | RoundedBoxGeometry, Gears (procedureel), Bezier-curves |
| **Lighting** | PMREMGenerator (studio-omgeving), schaduwen |
| **Interactie** | Raycasting, mouse/touch tracking |
| **Canvas Resizing** | ResizeObserver + frame-sync |
| **UI** | CSS Grid, perspective transforms, glasmorphism |

## 🚀 Setup & Development

### Lokaal draaien
```bash
# npm niet nodig — statische site
npm install -g http-server    # of npx
http-server -p 8000
# → http://localhost:8000/index.html
```

### Canvas-refresh bij navigatie
Automatisch: bij bezoek aan Home wordt canvas afmetingen opnieuw berekend.

### WebGL-fallback
Wenn Three.js niet laadt (timeout), schakelt naar een 2D-tekencanvas.

## 📦 Externe afhankelijkheden

```html
<!-- Three.js @ v0.170.0 -->
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
  }
}
</script>
```

Geen build-stap, geen npm (alleen de site zelf).

## 🎵 Geluideffecten

Optionele Web Audio API:
- **Thump**: wanneer je de arm grijpt (klik op canvas)
- **Toggle** via geluidknop (topbar)

## 🔄 Navigatie & State

- **Hashing**: `#home`, `#systemen`, `#technologie`, `#contact`
- **Smooth door-animatie**: deur-effect bij sectie-wisseling
- **Scroll-lock**: springt automatisch naar bovenkant van sectie
- **Tabindex-management**: focus naar sectie-heading

## 📱 Responsief

- **Desktop**: 2-koloms layout (tekst + 3D)
- **Tablet** (< 980px): 1-koloms stack
- **Mobile** (< 720px): **hamburgermenu** (knop rechtsboven; sluit bij linkkeuze, Escape of tik buiten de balk), geen brand-tekst, kleiner 3D-beeld
- **Touch**: het 3D-canvas gebruikt `touch-action: pan-y` zodat de pagina scrollbaar blijft; de hint past zich aan (`hover: none`)
- Hover-kanteling van kaarten staat uit op mobiel

## ✅ Validatie & Testing

Alle JavaScript-bestanden zijn syntactisch gecontroleerd:
```bash
node --check script.js scene3d.js press.js press-tex.js
```

**Browsers**: Chrome 90+, Firefox 88+, Safari 14+ (WebGL2-support vereist).

## 🛠️ Troubleshooting

| Probleem | Oplossing |
|----------|-----------|
| Arm/Pers zien niets | Canvas refresh via automatische ResizeObserver + frame-sync |
| Geen geluid | Geluidknop (topbar) checken; browser-autoplay-beleid |
| Vertraagde scene | GPU-fallback op lagere DPI; `powerPreference: 'high-performance'` |
| CORS-fout | CDN is openbaar; check je browser console |

## 📄 Licentie

Voorbeeldsite. © ArmMech · Industrial Robotics.

---

**Laatst bijgewerkt**: december 2026

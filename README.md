<div align="center">

# Film LUT Lab

**Fujifilm film simulations, Leica looks, ARRI looks and cinema print films, applied to your raw photos the way the LUTs were designed to be used.**

Runs in your browser, on your own computer. Nothing is uploaded.

<img src="docs/screenshots/overview.jpg" alt="Film LUT Lab with a Sony A7 IV raw photo and Fujifilm Classic Chrome selected" width="100%">

</div>

---

## One raw file, twelve looks

<img src="docs/looks-grid.jpg" alt="The same Sony A7 IV raw photo exported in twelve looks: Fujifilm Provia, Classic Chrome, Classic Neg., Eterna Bleach Bypass, Acros, Nostalgic Neg., Leica Cine and Classic, Kodak 2383, Fujifilm 3510, ARRI 3220 Analog and ARRI 8170 70s" width="100%">

<sub>Each tile is a JPEG that the app exported from the same Sony A7 IV raw file (`DSC01848.ARW`) with its default settings.</sub>

## Why this exists

Camera makers publish their looks as 3D LUTs (`.cube` files). Those LUTs expect **log video** as input: Fujifilm's expect F-Log2, Leica's expect L-Log and ARRI's expect LogC3. Applied to an ordinary JPEG, or to a raw file in Lightroom, they give the wrong contrast and colours.

Film LUT Lab gives each LUT the input it was built for:

1. It decodes the raw file to **linear light**, with no tone curve.
2. It converts that light to the **log curve and colour gamut** of the LUT you pick.
3. It applies the LUT, so the result matches what the camera maker designed.

## What you get

- **117 looks:** 22 Fujifilm film simulations, 5 Leica looks, 87 ARRI looks and 3 cinema print films.
- **Works with any raw file** that LibRaw can read: Sony `.ARW`, Canon `.CR3`, Nikon `.NEF`, `.DNG` and more. Built and tested with a Sony A7 IV.
- **Nothing to select by hand.** Raws in `photos/` and LUTs in `luts/` load when the page opens.
- **A film strip of live previews**, with filter tabs by brand.
- **Light and colour controls:** exposure, auto exposure, highlight stretch, temperature and tint, and a neutral picker.
- **Batch export:** every photo in its own look, or every photo in every look. Output is JPEG or 16-bit TIFF, with EXIF data.
- **Private:** the raw decoding and colour work run in your browser.

## Quick start

**You need:** a Mac (or any computer with Python 3) and Google Chrome.

1. **Double-click `Start Film LUT Lab.command`.**
   A Terminal window starts a small local server, and the app opens in Chrome at <http://localhost:5879>.
   If macOS blocks the file the first time, right-click it, choose **Open**, and confirm.
2. **Put your raw files in `photos/`** and reload the page (Cmd+R). You can also drag files onto the page.
3. **Click a look in the film strip.** Use the tabs to show one brand at a time.
4. **Export.** **Export N photos** (top right) saves each photo in its chosen look into `exports/<date_time>/`.

Keep the Terminal window open while you work. Close it to stop the app.

> Run the server by hand with `python3 serve.py`, or on another port with `PORT=6000 python3 serve.py`. If port 5879 is busy, the server takes the next free one.

## The looks

### Fujifilm: 22 film simulations

| Set | Looks |
|---|---|
| **Official Fujifilm LUTs** (12) | Provia, Velvia, Astia, Classic Chrome, Reala Ace, Pro Neg. Std, Classic Neg., Eterna, Eterna Bleach Bypass, Acros, WDR, Flat log |
| **Approximations ≈** (10) | Acros + Ye / R / G, Monochrome (+ Ye / R / G), Sepia, Pro Neg. Hi, Nostalgic Neg. |

The official LUTs come from Fujifilm's GFX ETERNA 55 pack (v1.10, 33-point, F-Log2 input). Fujifilm publishes no LUT for the ten approximations, so they are built from the official LUTs. For example, Acros + R adds a red-filter mix before the official Acros, and Pro Neg. Hi adds contrast to the official Pro Neg. Std. They are marked **≈** in the app and have `-approx` in their export names. Each `.cube` file explains how it was made in its header.

The F-Log2 C and F-Log tabs hold Fujifilm's other official versions of the same looks, for comparison.

### Leica: 5 looks

<img src="docs/screenshots/leica.jpg" alt="The Leica tab with Leica Cine selected" width="100%">

The official **Pure**, **Cine** and **Spectra** LUTs (Leica SL3, 65-point), plus the older **Classic** and **Natural**. They take L-Log with BT.2020 colour. Leica doesn't publish its in-camera *Leica Looks* (Contemporary, Eternal, Chrome and so on) as files, so they aren't included.

### Film stocks: 3 cinema print films

<img src="docs/screenshots/film-stocks.jpg" alt="The Film stocks tab with Kodak 2383 print film selected" width="100%">

**Kodak 2383**, **Kodak 2393** and **Fujifilm 3510**: free print film emulations by colourist Juan Melara. They show an image as it would look printed onto that motion-picture film. The app feeds them Cineon log with Rec.709 colour, like a film scan.

Kodak and Fujifilm don't publish LUTs of their negative stocks (Portra, Vision3 and so on), so none are included.

### ARRI: 87 looks

<img src="docs/screenshots/arri-film-period.jpg" alt="The ARRI film and period tab with ARRI 3220 Analog selected" width="100%">

ARRI's free **Look Library** (LogC3 to Rec.709, 33-point). The looks keep ARRI's numbers, which group them by theme:

| Range | Theme |
|---|---|
| 1xxx | Black and white |
| 2xxx | Commercial, fashion and beauty |
| **3xxx** | **Film:** Film A–E, bleach bypass, vintage, analog, retro, faded, cross-process, teal and orange |
| 4xxx | Tinted |
| 5xxx | Nature and city |
| 6xxx | Seasons and weather |
| 7xxx | Contrast |
| **8xxx** | **Decades:** 1920s to 1990s |
| 9xxx | Dream, flashback and day-for-night |

The **ARRI film & period** tab shows the 3xxx and 8xxx looks together.

## Exporting

| Button | What it exports |
|---|---|
| **Export N photos** (top right) | Each photo once, in the look shown under its name in the photo list |
| **Run all: N photos × M looks** (Export panel, *Looks: Every look*) | Every photo in every look of the current tab. With *All looks*, that's 117 images per photo |
| **Export this photo** (Export panel, *Looks: This look*) | The current photo in the current look |

- **Use this look for all photos** gives every photo the current look before you export.
- Files go to `exports/<date_time>/`, named like `DSC01848_Fujifilm-Classic-Chrome.jpg`.
- Choose **JPEG** (8-bit) or **TIFF** (16-bit), and full resolution or about 3840 or 2048 px on the long edge. Files carry EXIF data.

## How it works

```
raw file ─► LibRaw (WebAssembly) ─► linear Rec.2020, camera white balance
         ─► exposure, white-balance trim, highlight stretch
         ─► gamut matrix  (F-Gamut C, ARRI Wide Gamut 3 or Rec.709, when the LUT needs one)
         ─► log curve     (the LUT's own)
         ─► 3D LUT        (tetrahedral interpolation)
         ─► sRGB / Rec.709 JPEG or 16-bit TIFF
```

| LUT family | Log curve | Colour gamut |
|---|---|---|
| Fujifilm | F-Log2 (also F-Log2 C and F-Log) | F-Gamut (= Rec.2020), or F-Gamut C |
| Leica | L-Log | BT.2020 |
| ARRI | LogC3, EI 800 | ARRI Wide Gamut 3 |
| Print films | Cineon (95 black, 685 white) | Rec.709 |

**Highlight stretch.** Log curves keep a lot of room above white, which video needs and photos don't. At 100 %, the app maps the raw file's brightest value to the LUT's white, so highlights come out bright like an in-camera JPEG. Lower it for softer, greyer highlights.

**Choosing the log format.** The app reads it from the LUT's file or folder name (`FLog2`, `FLog2C`, `FLog`, `LLog`, `LogC3`, `Cineon`). You can change it under **LUT input**.

## Adding your own LUTs

Drop `.cube` files or zipped LUT packs anywhere inside `luts/` and reload the page. **Add LUTs** in the app does the same for a single session.

The LUT must take a log input that the app knows. If the file name doesn't say which one, pick it under **LUT input**. HDR output LUTs (PQ, HLG, Rec.2100) are skipped.

## Project layout

```
fujiproject/
├── Start Film LUT Lab.command   double-click to start
├── serve.py                     local server (Python 3, standard library only)
├── index.html                   the app: interface, previews, export
├── proc.js                      colour engine (runs in a Web Worker)
├── lib/                         LibRaw (WebAssembly) and fflate
├── luts/                        loaded when the app opens, at any depth
│   ├── fujifilm-film-simulations/   official Fujifilm LUTs: F-Log2, F-Log2 C, F-Log
│   ├── approximations/              the 10 Fujifilm looks marked ≈
│   ├── leica/                       Pure, Cine, Spectra, Classic, Natural
│   ├── arri/                        ARRI Look Library, 87 looks
│   └── film-stocks/                 Kodak 2383, Kodak 2393, Fujifilm 3510
├── luts-unused/                 kept but not loaded (65-point versions, original zips)
├── photos/                      your raw files
├── exports/                     exported images, one folder per export
└── docs/                        the images in this README
```

## Troubleshooting

| Problem | Fix |
|---|---|
| A red box says the page was opened as a file, or *"Cross-origin script load denied"* | You opened `index.html` directly. Start the app with `Start Film LUT Lab.command` instead. |
| Export fails with error 501 | An older version of the server is still running. Close its Terminal window and start the app again. |
| macOS won't open `Start Film LUT Lab.command` | Right-click it, choose **Open**, and confirm. |
| A raw file won't open | LibRaw may not support that camera yet. Try converting it to DNG. |
| Something misbehaves in Safari or another browser | Use Chrome, the tested browser. |

## Credits and licences

**Code**

- [LibRaw](https://www.libraw.org/) (LGPL 2.1 / CDDL 1.0), compiled to WebAssembly by [libraw-wasm](https://github.com/ybouane/LibRaw-Wasm) (ISC)
- [fflate](https://github.com/101arrowz/fflate) (MIT), for reading and writing zip files

**LUTs.** The LUT files belong to their makers. Download them from the source and check each maker's terms before you share or publish them.

- Fujifilm: [LUT downloads on fujifilm-x.com](https://www.fujifilm-x.com/en-ie/support/download/lut/)
- Leica: the L-Log LUT downloads on leica-camera.com
- ARRI: the Look Library on arri.com
- Print film emulation: [Juan Melara](https://juan-melara.squarespace.com/blog/print-film-emulation-luts-for-download)

**Technical references.** Fujifilm's F-Log and F-Log2 data sheets, Leica's *L-Log Reference Manual*, ARRI's LogC3 specification and Kodak's Cineon specification.

Film LUT Lab is not affiliated with Fujifilm, Leica, ARRI or Kodak.

# Film LUT Lab

A browser app that applies Fujifilm film-simulation, Leica and ARRI Look Library 3D LUTs (`.cube`) to raw photos, such as Sony A7 IV `.ARW` files.

Pipeline for each pixel:

```
raw (LibRaw, camera white balance)
  → linear Rec.2020  (same primaries as F-Gamut)
  → exposure (+0.5 EV baseline, so camera-metered mid-grey ≈ 18%) + white-balance trim
  → optional highlight stretch (sensor white → the LUT's white)
  → [Rec.2020 → F-Gamut C matrix, for F-Log2 C LUTs only]
  → F-Log / F-Log2 encoding (Fujifilm's published curves), L-Log (Leica) or LogC3 + ARRI Wide Gamut 3 (ARRI)
  → 3D LUT, tetrahedral interpolation
  → Rec.709 / sRGB output (JPEG 8-bit or TIFF 16-bit, with EXIF)
```

All processing happens in the browser. Nothing is uploaded.

## Start it

Double-click **`Start Film LUT Lab.command`**. A Terminal window opens and starts a small local server (`serve.py`, port 5879, or the next free one). The app then opens in Chrome, or in your default browser if Chrome isn't installed. Keep the Terminal window open while you work, and close it to stop.

You can also run it by hand: `python3 serve.py`. Use `PORT=6000 python3 serve.py` for another port.

Don't open `index.html` directly. A page opened as a file can't run the raw decoder or read the folders. The app warns you if you do.

If macOS refuses to open the `.command` file the first time, right-click it, choose **Open**, and confirm.

## Folders

```
fujiproject/
├── Start Film LUT Lab.command   double-click to start
├── serve.py                     the local server (Python, no extra packages)
├── luts/                        every .cube or .zip in here, at any depth, loads by itself
│   ├── fujifilm-film-simulations/   official Fujifilm LUTs (GFX ETERNA 55 pack v1.10, 33-point):
│   │                                F-Log2, F-Log2 C and F-Log versions
│   ├── approximations/              10 looks Fujifilm publishes no LUT for, marked ≈ in the app
│   ├── leica/                       official Leica LUTs (L-Log / BT.2020 input): Pure, Cine, Spectra,
│   │                                and the older Classic and Natural
│   └── arri/                        ARRI Look Library, 87 looks (LogC3 / ARRI Wide Gamut 3 in, Rec.709 out)
├── luts-unused/                 kept but not loaded: Fujifilm 65-point versions, the original zips, the X100VI pack,
│                                Leica's monitor "Viewing LUTs" and its Rec.2020-output versions
├── photos/                      every raw (.ARW, .DNG, …) in here loads by itself
├── exports/                     Run all saves here, one subfolder per run
├── index.html, proc.js, lib/    the app
```

Drop new LUT packs (zipped or unzipped) into `luts/` and new raws into `photos/`, then reload the page (Cmd+R). Files you drag onto the page work too.

## Looks

The **All looks** tab holds 114 looks, named `Fujifilm - …`, `Leica - …` and `ARRI - …`. Exports use the same names, for example `DSC01234_ARRI-3110-Film-A.jpg`. The filter tabs (Fujifilm, Leica, ARRI, ARRI film & period) narrow the film strip, and **Run all** follows the tab you pick. With every look selected, that's 114 images per photo.

**ARRI (87 official looks):** ARRI's free *Look Library*, in its LogC3-to-Rec.709 version (33-point). It includes ARRI's display rendering, so each file gives a finished image. The app encodes the raw in ARRI LogC3 (EI 800) with ARRI Wide Gamut 3 colour. Looks keep ARRI's numbers, which group them by theme: 1xxx black-and-white, 2xxx commercial, fashion and beauty, **3xxx film** (Film A–E, bleach bypass, vintage, analog, retro, faded, cross-process, teal & orange), 4xxx tinted, 5xxx nature and city, 6xxx seasons and weather, 7xxx contrast, **8xxx decades** (20s to 90s), and 9xxx dream, flashback and day-for-night. The **ARRI film & period** tab shows the 3xxx and 8xxx looks.

**Leica (5 official LUTs):** Pure, Cine, Spectra (current Leica SL3 LUTs, 65-point), plus the older Classic and Natural from the SL2-S. They take Leica L-Log with BT.2020 colour. The app encodes the raw with the L-Log curve from Leica's *L-Log Reference Manual* (18% grey → 0.435, full range). Leica's in-camera *Leica Looks* (Contemporary, Eternal, Chrome, Selenium, …) aren't published as files, so they aren't here.

**Fujifilm (22 in F-Log2), in Fujifilm's order:**

- **Official Fujifilm LUTs (12):** Provia, Velvia, Astia, Classic Chrome, Reala Ace, Pro Neg. Std, Classic Neg., Eterna, Eterna Bleach Bypass, Acros, WDR (neutral), and Flat log (gamut conversion only).
- **Approximations ≈ (10):** Fujifilm publishes no LUT for these in-camera looks, so they are built from the official LUTs:
  - Acros + Ye / R / G: colour-filter gains (yellow #8, red #25, green #11 style) before the official Acros. Grey keeps its brightness.
  - Monochrome and + Ye / R / G: the luminance of the official Provia, with the same filters.
  - Sepia: Monochrome toned brown, strongest in the mid-tones.
  - Pro Neg. Hi: the official Pro Neg. Std with a ×1.15 contrast around 18% grey.
  - Nostalgic Neg.: the official Pro Neg. Std with amber highlights, richer shadows and a softer top end. This one is a stylistic guess.

  The approximate files have `-approx` in their export names. Each `.cube` file says how it was made in its header. To drop them, move `luts/approximations` out of `luts/`.

The F-Log2 C and F-Log groups hold Fujifilm's official versions only.

To use the 65-point LUTs instead, swap the `F-Log2` folder in `luts/fujifilm-film-simulations` with the one in `luts-unused`. The difference is very small, and the 33-point set loads about 8× faster.

## Run all

**Run all** develops every photo in every look of the current tab (*All looks* by default). **Export N photos** at the top right exports each photo once, in the look shown under its name. When the app is started with the launcher, the images go straight into `exports/<date_time>/`, named like `DSC01234_Eterna.jpg`. Opened any other way, you get one `.zip` instead. To export only the selected look, set *Looks* to *This look*. TIFF 16-bit gives separate files instead of a zip. The F-Log and F-Log2 versions of a look give nearly the same result, so use the tabs above the film strip to choose the group. HDR LUTs are skipped. When a look exists as both a 33- and a 65-point LUT, the larger one is kept.

## Files

| File | What it does |
|---|---|
| `serve.py` | Local server: serves the folder, lists `luts/` and `photos/` at `/api/files`, saves exports into `exports/` through `/api/save` (only from the app's own page), and sends the cross-origin isolation headers the decoder needs in Safari |
| `index.html` | UI: photo list, preview, film strip of looks, controls, export, LUT import (zip or .cube), LUT memory in IndexedDB |
| `proc.js` | Colour worker: .cube parsing, F-Log / F-Log2 curves, tetrahedral LUT, highlight stretch, auto exposure, neutral picker, JPEG/TIFF encoding with EXIF |
| `lib/libraw/` | LibRaw compiled to WebAssembly (`libraw-wasm` 1.6.0 build). Decodes the raw files |
| `lib/fflate.js` | Zip reading (Fujifilm's LUT zips) and writing (batch export), from fflate 0.8.4 |

## Notes

- Raw decoding settings live in `DEV` in `index.html`. `gamm` must be an array of **six** numbers (`[1, 1, 0, 0, 0, 0]` = linear). libraw-wasm ignores a shorter array, and you would get BT.709 gamma instead of linear data.
- `BASE_EV`, the highlight-stretch knee (`KNEE`, `KNEE_W`) and the auto-exposure target (`0.075` in `autoEV`) are in `proc.js`.
- The LUT's log type is detected from its file or folder name (`FLog2C` / `FLog2` / `FLog` / `LLog` / `LogC3`). Leica LUTs without it are read as L-Log. You can override it in the UI.
- Fujifilm's `…_to_FLog2_BT.709` / `…_to_FLog_BT.709` LUTs only convert the gamut. They give a flat, ungraded image and appear as **Flat log**.
- When the app runs on claude.ai, it saves exports through the artifact `downloads` capability. When it runs locally, it falls back to a normal browser download.

## Third-party code

- **LibRaw** (dual-licensed LGPL 2.1 / CDDL 1.0), via **libraw-wasm** by ybouane (ISC): <https://github.com/ybouane/LibRaw-Wasm>
- **fflate** by 101arrowz (MIT): <https://github.com/101arrowz/fflate>

Fujifilm's LUT files are not included. Download them from <https://www.fujifilm-x.com/support/download/lut/> and load them in the app.

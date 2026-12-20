Approximate film-simulation LUTs for Film LUT Lab
==================================================

Fujifilm publishes no LUT for these in-camera looks, so they were built from Fujifilm's
official F-Log2 LUTs (GFX ETERNA 55 pack v1.10). Input: F-Log2 / F-Gamut. Output: BT.709.

Acros + Ye / R / G      colour-filter gains before the official ACROS LUT
Monochrome (+ Ye/R/G)   luminance of the official PROVIA LUT (+ the same filters)
Sepia                   Monochrome toned brown
Pro Neg. Hi             official PRO Neg.Std with x1.15 contrast around 18% grey
Nostalgic Neg.          official PRO Neg.Std + amber highlights, richer shadows (a stylistic guess)

They are approximations, not Fujifilm's. Each .cube file's header says how it was made.
Move this folder out of luts/ to hide them in the app.

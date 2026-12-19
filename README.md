# DOTFORM®

Created by Anastasia, a first-year Design student at Central University.

DOTFORM turns images into discrete graphic structures in your browser. Use one photograph as the background and a second image as the source for the pattern. Try Digital Bloom, Embroidered Matrix or Organic Signal in the pattern library.

![DOTFORM desktop studio](docs/dotform-1440x900.png)

## Using the studio

1. Replace either image or choose **Load example** beneath a preset.
2. Choose a pattern and adjust size, spacing and density. Use **Mask** to isolate a subject and **Pattern** to inspect transparency.
3. Drag the pattern to move it. Use the Transform section to rotate, reflect or resize it.
4. Export the composition as PNG, JPEG or WebP. Export the pattern as transparent PNG, WebP or vector SVG.

Your images stay in the browser. DOTFORM stores only your theme preference locally. Refreshing the page clears the current composition.

<img src="docs/dotform-390x844.png" alt="DOTFORM on a phone" width="300">

## Local development

Use Node.js 24. The app has no package dependencies.

```sh
node --test tests/processing.test.mjs
node build.mjs
node tests/check-build.mjs
node serve.mjs
```

Open [the local studio](http://127.0.0.1:4192/dotform/). Run the build again after editing source files. To run browser tests separately, stop the local server and run `node tests/browser.mjs`. The test uses Chrome on Windows by default. Set `DOTFORM_CHROME` to the browser executable on other systems. Set `DOTFORM_SCREENSHOTS` to choose a screenshot directory.

## Publishing updates

Commit the changed source files to `main`. The Publish DOTFORM workflow runs the algorithm tests, builds the site using the Pages URL, checks the output files and deploys the contents of `dist`. The Actions tab shows the status and any test failures. A manual run is also available there.

The studio uses relative paths and hash navigation. The creator page is available at `#creator`. The build writes the canonical URL, Open Graph image URL, sitemap and custom 404 link using the configured Pages address.

## Rendering

The worker samples a rotated grid and computes the pattern from luminance, color and alpha. Variable halftone maps density to area. Matrix modes use fixed-size marks. Bayer and Floyd–Steinberg distribute marks across cells. Organic halftone adds seeded variation. Canvas and SVG share shape geometry and transforms.

The analysis grid uses a source up to 1024 pixels on its longest side. Export reuses the same pattern at the selected output size. Limits are 450,000 cells, 75 MB per input and 24 megapixels per export with a maximum side of 8192 pixels. Device memory may impose lower limits. SVG modules require a viewBox and flat, filled paths. WebP encoding depends on the browser.

The demo photos and lily source were generated with ImageGen. The ornament and halftone effects are computed locally.

© 2026 Anastasia. All rights reserved.

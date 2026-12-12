// Build the Psych 221 final-project deck from results/deck_data.json and the figures.
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const fa = require("react-icons/fa6");
const { applyTheme } = require(process.env.APPLY_THEME);

const HERE = __dirname;
const DATA = path.join(HERE, "..", "datasets", "project-datasets-png");
const D = JSON.parse(fs.readFileSync(path.join(HERE, "results", "deck_data.json"), "utf8"));
const FIG = (f) => path.join(HERE, "figures", f);
const ASSET = (f) => path.join(HERE, "assets", f);
const CAM = (n) => path.join(DATA, "camera-captured", `${n}.png`);
const AI = (n) => path.join(DATA, "ai", "pngs", `${n}.png`);
const REN = (n) => path.join(DATA, "rendered", `${n}.png`);

const THEME = {
  name: "Sensor Mosaic",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "141A2B", lt1: "FFFFFF", dk2: "0B1020", lt2: "F2F4F8",
    accent1: "1BA39C", accent2: "E5484D", accent3: "E8A317", accent4: "7C5CFF",
    accent5: "5B6478", accent6: "3B6FE0", hlink: "7C5CFF", folHlink: "5B6478",
  },
};
const HEX = { ...THEME.colors, grid: "E3E6ED", gray: "B9BFCC", light: "C9D0DF" };

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.title = "Real, Rendered, or Generated?";
pres.subject = "Psych 221 Image Systems Engineering final project";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const W = 13.333, M = 0.6;
const AR = (f) => { const b = fs.readFileSync(FIG(f)); return b.readUInt32BE(16) / b.readUInt32BE(20); };

// ---------- helpers ----------
async function icon(Comp, color, size = 256) {
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(Comp, { color: "#" + color, size: String(size) }));
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}
const pct = (v) => `${Math.round(v * 100)}%`;
const f2 = (v) => v.toFixed(2);

function bayer(slide, x, y, s = 0.1, gap = 0.025) {
  [[C.accent2, 0, 0], [C.accent1, 1, 0], [C.accent1, 0, 1], [C.accent6, 1, 1]].forEach(([c, i, j], k) =>
    slide.addShape(pres.shapes.RECTANGLE, { x: x + i * (s + gap), y: y + j * (s + gap), w: s, h: s, fill: { color: c }, line: { type: "none" }, objectName: `bayer-${k}` }));
}
function card(slide, x, y, w, h, opts = {}) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
    x, y, w, h, rectRadius: 0.12, fill: { color: opts.fill || C.background2, transparency: opts.transparency || 0 },
    line: opts.line ? { color: opts.line, width: 1 } : { type: "none" }, objectName: opts.name || "card",
  });
}
function iconCircle(slide, data, x, y, d, fill) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { type: "none" }, objectName: "icon-circle" });
  const p = d * 0.24;
  slide.addImage({ data, x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p, objectName: "icon" });
}
function text(slide, t, o) {
  slide.addText(t, { isTextBox: true, margin: 0, valign: "top", fontSize: 14, color: C.text1, ...o });
}
function stat(slide, x, y, w, big, label, color, o = {}) {
  text(slide, big, { x, y, w, h: o.bigH || 0.8, fontSize: o.bigSize || 40, bold: true, color, fontFace: THEME.headFontFace, valign: "bottom" });
  text(slide, label, { x, y: y + (o.bigH || 0.8) + 0.06, w, h: o.labelH || 0.7, fontSize: o.labelSize || 13, color: o.labelColor || C.accent5 });
}
function picture(slide, file, x, y, w, h, name, rounding = false) {
  slide.addImage({ path: file, x, y, w, h, objectName: name, altText: name, rounding });
}
function chip(slide, t, x, y, w, fill, color) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.3, rectRadius: 0.15, fill: { color: fill }, line: { type: "none" }, objectName: "chip" });
  text(slide, t, { x, y, w, h: 0.3, fontSize: 11, bold: true, color, align: "center", valign: "middle" });
}
function arrow(slide, x1, y1, x2, y2, color = C.accent5) {
  slide.addShape(pres.shapes.LINE, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 0.001, h: Math.abs(y2 - y1) || 0.001,
    flipV: y2 < y1, line: { color, width: 1.75, endArrowType: "triangle" }, objectName: "arrow" });
}
const CHART_BASE = () => ({
  catAxisLabelColor: HEX.accent5, valAxisLabelColor: HEX.accent5, catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt",
  catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, valGridLine: { color: HEX.grid, size: 0.75 }, catGridLine: { style: "none" },
  catAxisLineShow: false, valAxisLineShow: false, dataLabelFontFace: "+mn-lt", dataLabelFontSize: 11, dataLabelColor: HEX.dk1,
  legendFontFace: "+mn-lt", legendFontSize: 12, legendColor: HEX.dk1, titleFontFace: "+mn-lt", titleFontSize: 13, titleColor: HEX.dk1,
});

// ---------- layouts ----------
const footer = { text: { text: "Psych 221 · Image Systems Engineering", options: { x: M, y: 7.02, w: 6, h: 0.28, fontSize: 9, color: C.accent5, margin: 0 } } };
function contentLayout(name, dark) {
  pres.defineSlideMaster({
    title: name,
    background: { color: dark ? C.text2 : C.background1 },
    objects: [
      { rect: { x: M, y: 0.43, w: 0.1, h: 0.1, fill: { color: C.accent2 }, line: { type: "none" } } },
      { rect: { x: M + 0.125, y: 0.43, w: 0.1, h: 0.1, fill: { color: C.accent1 }, line: { type: "none" } } },
      { rect: { x: M, y: 0.555, w: 0.1, h: 0.1, fill: { color: C.accent1 }, line: { type: "none" } } },
      { rect: { x: M + 0.125, y: 0.555, w: 0.1, h: 0.1, fill: { color: C.accent6 }, line: { type: "none" } } },
      { placeholder: { options: { name: "kicker", type: "body", x: M + 0.38, y: 0.4, w: 9, h: 0.3, fontSize: 11, bold: true, charSpacing: 2,
        color: dark ? C.background2 : C.accent5, margin: 0, valign: "middle" }, text: "" } },
      { placeholder: { options: { name: "title", type: "title", x: M, y: 0.78, w: W - 2 * M, h: 0.85, fontSize: 32, bold: true,
        fontFace: THEME.headFontFace, color: dark ? C.background1 : C.text1, margin: 0, valign: "top" }, text: "" } },
      footer,
    ],
    slideNumber: { x: W - M - 0.6, y: 7.02, w: 0.6, h: 0.28, fontSize: 9, color: C.accent5, align: "right" },
  });
}
contentLayout("CONTENT", false);
contentLayout("CONTENT_DARK", true);
pres.defineSlideMaster({
  title: "TITLE",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 1.9, w: 6.2, h: 2.0, fontSize: 46, bold: true, fontFace: THEME.headFontFace,
      color: C.background1, margin: 0, valign: "bottom" }, text: "" } },
    { placeholder: { options: { name: "subtitle", type: "body", x: M, y: 4.1, w: 6.1, h: 1.3, fontSize: 18, color: C.background2,
      margin: 0, valign: "top" }, text: "" } },
    { placeholder: { options: { name: "meta", type: "body", x: M, y: 6.25, w: 6.1, h: 0.6, fontSize: 12, color: C.accent3, margin: 0, valign: "top", bold: true, charSpacing: 1 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "SECTION",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "number", type: "body", x: M, y: 1.45, w: 3, h: 1.6, fontSize: 88, bold: true, fontFace: THEME.headFontFace,
      color: C.accent4, margin: 0, valign: "bottom" }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: M, y: 3.15, w: 6.6, h: 0.95, fontSize: 44, bold: true, fontFace: THEME.headFontFace,
      color: C.background1, margin: 0, valign: "top" }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: M, y: 4.25, w: 6.2, h: 1.5, fontSize: 20, color: C.background2, margin: 0, valign: "top" }, text: "" } },
    footer,
  ],
});

let section = "";
function newSlide(master, kicker, title, notes) {
  const s = pres.addSlide({ masterName: master, sectionTitle: section });
  if (kicker) s.addText(kicker.toUpperCase(), { placeholder: "kicker" });
  if (title) s.addText(title, { placeholder: "title" });
  if (notes) s.addNotes(notes);
  return s;
}
function sectionSlide(num, title, body, notes) {
  const s = pres.addSlide({ masterName: "SECTION", sectionTitle: section });
  s.addText(num, { placeholder: "number" });
  s.addText(title, { placeholder: "title" });
  s.addText(body, { placeholder: "body" });
  s.addNotes(notes);
  return s;
}

async function build() {
  const I = {
    camera: await icon(fa.FaCameraRetro, "FFFFFF"), wand: await icon(fa.FaWandMagicSparkles, "FFFFFF"),
    cube: await icon(fa.FaCube, "FFFFFF"), shield: await icon(fa.FaShieldHalved, "FFFFFF"),
    wave: await icon(fa.FaWaveSquare, "FFFFFF"), eye: await icon(fa.FaEye, "FFFFFF"), brain: await icon(fa.FaBrain, "FFFFFF"),
    grid: await icon(fa.FaTableCells, "FFFFFF"), fingerprint: await icon(fa.FaFingerprint, "FFFFFF"), palette: await icon(fa.FaPalette, "FFFFFF"),
    search: await icon(fa.FaMagnifyingGlass, "FFFFFF"), bolt: await icon(fa.FaBolt, "FFFFFF"), flask: await icon(fa.FaFlask, "FFFFFF"),
    warn: await icon(fa.FaTriangleExclamation, "FFFFFF"), arrowR: await icon(fa.FaArrowRight, HEX.accent5),
  };
  const fid = (m) => D.fidelity[`${m}|ai`];
  const gap = D.generation_gap;
  const det = D.detection, attacks = D.attacks;
  const meanDet = D.mean_detection_under_edits;
  const methods = ["DWT-DCT", "TrustMark", "PixelSeal"];
  const methodColor = { "DWT-DCT": HEX.accent4, TrustMark: HEX.accent1, PixelSeal: HEX.accent2 };

  // ===== 1. Title =====
  section = "Introduction";
  pres.addSection({ title: section });
  {
    const s = pres.addSlide({ masterName: "TITLE", sectionTitle: section });
    s.addText("Real, Rendered, or Generated?", { placeholder: "title" });
    s.addText("How close prompt-generated images get to camera ground truth, and how to mark them so they can still be found", { placeholder: "subtitle" });
    s.addText("PSYCH 221 · IMAGE SYSTEMS ENGINEERING · FINAL PROJECT", { placeholder: "meta" });
    bayer(s, M, 1.35, 0.16, 0.04);
    picture(s, ASSET("title_mosaic.jpg"), W - 5.99, 0, 5.99, 7.5, "Mosaic of camera, rendered and AI images");
    s.addNotes("Open with the mosaic: 20 tiles, a mix of camera captures, physically based renders and AI images generated from text prompts. Ask the room which are real.\n\nAnswer key, left to right, top to bottom:\nRow 1: camera (Fruit), AI (RedRose), rendered (pbrt-v4 crown), camera (building1)\nRow 2: AI (Tomatoes), camera (Macbeth chart), AI (sculpture1), rendered (bunny fur)\nRow 3: rendered (ISET3d chess set), camera (woman with flowers), AI (Esser blocks), camera (cars3)\nRow 4: AI (Lily), rendered (Bitterli staircase), camera (stuffed animals), AI (tower3)\nRow 5: camera (books), AI (Japanese doll), rendered (Disney cloud), camera (peppers)\n\nMost people can't tell. That motivates both halves of the talk.");
  }

  // ===== 2. Two questions =====
  {
    const s = newSlide("CONTENT", "Motivation", "Two questions about AI-generated images",
      "Two questions, one per branch of the repository.\nQ1 (similarity-analysis branch): if you describe a photograph in about 1,000 words, how close does a text-to-image model get, and which metrics can tell?\nQ2 (watermark branch): if generated images can be this close to real ones, can we embed an invisible, robust mark so they can be identified later?\nThe new analyses in this deck connect the two: the Part A metrics also grade how visible the Part B watermarks are.");
    const qs = [
      ["QUESTION 1 · FIDELITY", "How close can a 1,000-word prompt get to a photograph?", "Score 60 AI images against their source photos with SSIM, S-CIELAB and LPIPS.", "similarity-analysis", I.camera, C.accent1],
      ["QUESTION 2 · PROVENANCE", "If generated images pass as real, can we mark them invisibly?", "Embed DWT-DCT, TrustMark and PixelSeal watermarks, then try to break them.", "watermark", I.shield, C.accent4],
    ];
    qs.forEach(([k, q, d, br, ic, col], i) => {
      const x = M + i * 6.2;
      card(s, x, 1.85, 5.93, 3.25);
      iconCircle(s, ic, x + 0.35, 2.15, 0.75, col);
      text(s, k, { x: x + 1.3, y: 2.3, w: 4.3, h: 0.3, fontSize: 12, bold: true, color: col, charSpacing: 1.5 });
      text(s, q, { x: x + 0.35, y: 3.1, w: 5.25, h: 0.95, fontSize: 22, bold: true, fontFace: THEME.headFontFace });
      text(s, d, { x: x + 0.35, y: 4.05, w: 5.25, h: 0.55, fontSize: 14, color: C.accent5 });
      text(s, [{ text: "branch  ", options: { color: C.accent5 } }, { text: br, options: { fontFace: "Courier New", bold: true, color: C.text1 } }],
        { x: x + 0.35, y: 4.62, w: 5.2, h: 0.3, fontSize: 12 });
    });
    text(s, "NEW IN THIS DECK", { x: M, y: 5.38, w: 4, h: 0.3, fontSize: 12, bold: true, color: C.accent5, charSpacing: 1.5 });
    const adds = [
      [I.wave, "Spectral forensics", "Power spectra, noise and gradients for all 183 images, rendered set included"],
      [I.eye, "Watermark visibility", "The Part A metrics, used to grade each watermark"],
      [I.bolt, "Robustness stress test", "17 edits × 3 methods × 60 images, plus unmarked controls"],
    ];
    adds.forEach(([ic, h, d], i) => {
      const x = M + i * 4.13;
      iconCircle(s, ic, x, 5.8, 0.55, C.text1);
      text(s, h, { x: x + 0.72, y: 5.78, w: 3.25, h: 0.3, fontSize: 15, bold: true });
      text(s, d, { x: x + 0.72, y: 6.1, w: 3.25, h: 0.65, fontSize: 12, color: C.accent5 });
    });
  }

  // ===== 3. Data =====
  {
    const s = newSlide("CONTENT", "Data", "Three image sources, 183 images",
      "All images are 512 by 512 sRGB.\nCamera: ISETCam scenes, 41 HDR (mostly the Stanford campus outdoors) and 19 multispectral (studio objects), rendered to sRGB with per-image max-XYZ normalisation.\nAI: one image per detailed prompt, generated at 1254 px and resized and cropped to 512. The camera and AI columns show the same four scenes, so you can compare them directly.\nRendered: physically based renders from pbrt-v4, ISET3d and the Bitterli scenes. Their content is independent, so they only enter the statistics comparison.");
    const cols = [
      ["60", "Camera-captured", "ISETCam scenes: 41 HDR outdoor + 19 multispectral studio", C.accent1,
        [CAM("multispectral1__Fruit"), CAM("hdr__building1"), CAM("multispectral3__AsianFemaleWithFlowers"), CAM("hdr__cars3")]],
      ["60", "AI-generated", "1 image per prompt · prompts 978–1,123 words (mean 1,042)", C.accent2,
        [AI("multispectral1__Fruit"), AI("hdr__building1"), AI("multispectral3__AsianFemaleWithFlowers"), AI("hdr__cars3")]],
      ["63", "Physically rendered", "pbrt-v4 (28) · ISET3d (19) · Bitterli (16) · unpaired content", C.accent3,
        [REN("pbrtv4__crown"), REN("iset3d__chessset"), REN("bitterli__staircase2"), REN("pbrtv4__bunny-fur")]],
    ];
    const cw = 3.84, gapx = (W - 2 * M - 3 * cw) / 2, t = 1.62, tg = 0.12;
    cols.forEach(([n, h, d, col, ims], i) => {
      const x = M + i * (cw + gapx);
      text(s, n, { x, y: 1.75, w: 1.2, h: 0.7, fontSize: 40, bold: true, color: col, fontFace: THEME.headFontFace, valign: "bottom" });
      text(s, h, { x: x + 1.2, y: 1.98, w: 2.6, h: 0.4, fontSize: 18, bold: true, valign: "bottom" });
      ims.forEach((im, k) => picture(s, im, x + (k % 2) * (t + tg) + (cw - 2 * t - tg) / 2, 2.6 + Math.floor(k / 2) * (t + tg), t, t, `${h} example ${k + 1}`));
      text(s, d, { x, y: 6.12, w: cw, h: 0.65, fontSize: 13, color: C.accent5, align: "center" });
    });
  }

  // ===== 4. Pipeline =====
  {
    const s = newSlide("CONTENT", "Method", "From photograph to prompt to pixels",
      "The top row is generation: each photograph has a very detailed text description, including object outlines in pixel coordinates, exposure, colour cast and texture. The prompt is the only thing the generator sees.\nThree analyses branch off the AI image. Part A compares it with its source photograph. Part B measures natural-image statistics across all three sources. Part C watermarks it, edits it, and checks whether the mark survives.");
    const y0 = 1.95, ih = 1.55;
    picture(s, CAM("multispectral1__Fruit"), M, y0, ih, ih, "Camera image");
    text(s, "Camera photo", { x: M, y: y0 + ih + 0.08, w: ih, h: 0.3, fontSize: 12, align: "center", color: C.accent5 });
    arrow(s, M + ih + 0.12, y0 + ih / 2, M + ih + 0.62, y0 + ih / 2);
    const px = M + ih + 0.75, pw = 5.6;
    card(s, px, y0, pw, ih);
    text(s, "DETAILED PROMPT · ≈1,040 WORDS", { x: px + 0.25, y: y0 + 0.15, w: pw - 0.5, h: 0.28, fontSize: 11, bold: true, color: C.accent2, charSpacing: 1 });
    text(s, "“…Preserve the subdued, slightly muddy photographic exposure, warm yellow cast, dense shadows, and imperfect sharpness… Place a dark burgundy red apple in the lower center, its visible outline extending roughly from x157 to x306 and y253 to y401…”",
      { x: px + 0.25, y: y0 + 0.45, w: pw - 0.5, h: 1.0, fontSize: 12, italic: true, color: C.text1 });
    arrow(s, px + pw + 0.12, y0 + ih / 2, px + pw + 0.62, y0 + ih / 2);
    const gx = px + pw + 0.75;
    iconCircle(s, I.wand, gx, y0 + ih / 2 - 0.42, 0.84, C.accent2);
    text(s, "Text-to-image", { x: gx - 0.3, y: y0 + ih / 2 + 0.5, w: 1.44, h: 0.3, fontSize: 12, align: "center", color: C.accent5 });
    arrow(s, gx + 0.96, y0 + ih / 2, gx + 1.4, y0 + ih / 2);
    const ax = W - M - ih;
    picture(s, AI("multispectral1__Fruit"), ax, y0, ih, ih, "AI image");
    text(s, "AI image", { x: ax, y: y0 + ih + 0.08, w: ih, h: 0.3, fontSize: 12, align: "center", color: C.accent5 });

    const by = 4.3, bw = 3.84, bgap = (W - 2 * M - 3 * bw) / 2;
    const branches = [
      ["A · FIDELITY", "Compare with source", "SSIM · S-CIELAB · CIELAB ΔE00 · LPIPS on the full 60 × 60 camera × AI matrix → retrieval, AUC, d′", I.eye, C.accent1],
      ["B · FORENSICS", "Measure statistics", "Power-spectrum slope, high-frequency energy, noise residual, gradients, colour for camera, rendered and AI images", I.wave, C.accent3],
      ["C · PROVENANCE", "Mark → edit → detect", "DWT-DCT · TrustMark · PixelSeal; 17 edits (JPEG, resize, blur, noise, colour, geometry); unmarked controls", I.shield, C.accent4],
    ];
    branches.forEach(([k, h, d, ic, col], i) => {
      const x = M + i * (bw + bgap);
      card(s, x, by, bw, 2.45);
      iconCircle(s, ic, x + 0.25, by + 0.25, 0.55, col);
      text(s, k, { x: x + 0.95, y: by + 0.3, w: bw - 1.1, h: 0.25, fontSize: 11, bold: true, color: col, charSpacing: 1 });
      text(s, h, { x: x + 0.95, y: by + 0.55, w: bw - 1.1, h: 0.3, fontSize: 15, bold: true });
      text(s, d, { x: x + 0.25, y: by + 1.0, w: bw - 0.5, h: 1.3, fontSize: 13, color: C.accent5 });
    });
    arrow(s, ax + ih / 2, y0 + ih + 0.45, ax + ih / 2, by - 0.08, C.accent5);
  }

  // ===== Section 01 =====
  section = "Part A · Fidelity";
  pres.addSection({ title: section });
  {
    const s = sectionSlide("01", "Fidelity", "How close can a 1,000-word prompt get to a photograph, and which metric can tell?",
      "Part A: the similarity-analysis branch. We compare each AI image with the photograph its prompt describes.");
    picture(s, CAM("hdr__cars3"), 7.75, 1.55, 2.4, 2.4, "Camera cars3");
    picture(s, AI("hdr__cars3"), 10.35, 1.55, 2.4, 2.4, "AI cars3");
    picture(s, CAM("multispectral1__RedRose"), 7.75, 4.15, 2.4, 2.4, "Camera RedRose");
    picture(s, AI("multispectral1__RedRose"), 10.35, 4.15, 2.4, 2.4, "AI RedRose");
    text(s, "CAMERA", { x: 7.75, y: 6.62, w: 2.4, h: 0.3, fontSize: 11, bold: true, color: C.accent1, align: "center", charSpacing: 2 });
    text(s, "AI", { x: 10.35, y: 6.62, w: 2.4, h: 0.3, fontSize: 11, bold: true, color: C.accent2, align: "center", charSpacing: 2 });
  }

  // ===== 6. Metrics =====
  {
    const s = newSlide("CONTENT", "Part A · Metrics", "Three metrics, three models of vision",
      "SSIM compares local mean, local contrast and local correlation of luma in 11 by 11 Gaussian windows. It reproduces skimage to machine precision.\nS-CIELAB converts to an opponent colour space, blurs each channel with a filter that approximates human contrast sensitivity, then computes CIEDE2000. Viewing geometry: a 96 dpi display at 50 cm, so 33 pixels per degree; the image spans 15.5 degrees.\nLPIPS compares AlexNet features, weighted to match human similarity judgements.\nPlain CIELAB ΔE00 serves as a control: S-CIELAB without the spatial filter.");
    const cards = [
      ["SSIM", "Local structure", "Wang et al. 2004", I.grid, C.accent6,
        "l · c · s on luma in 11 × 11 Gaussian windows", ["l: local mean brightness", "c: local contrast", "s: local correlation of the pixel pattern"], "Higher = more similar (max 1)"],
      ["S-CIELAB", "Human colour & spatial vision", "Zhang & Wandell 1997", I.palette, C.accent1,
        "Opponent channels → CSF-like filters → CIEDE2000", ["Luminance, red–green and blue–yellow channels", "33 px/deg: image spans 15.5°", "ΔE00 ≈ 1 is about one JND"], "Lower = more similar"],
      ["LPIPS", "Learned perceptual similarity", "Zhang et al. 2018", I.brain, C.accent2,
        "Distance between deep-network features (AlexNet)", ["Features normalised per channel", "Linear weights fit to human 2AFC judgements", "Sensitive to object and texture identity"], "Lower = more similar"],
    ];
    const cw = 3.84, gx = (W - 2 * M - 3 * cw) / 2;
    cards.forEach(([n, sub, ref, ic, col, f, bullets, dir], i) => {
      const x = M + i * (cw + gx), y = 1.85, h = 4.3;
      card(s, x, y, cw, h);
      iconCircle(s, ic, x + 0.3, y + 0.3, 0.7, col);
      text(s, n, { x: x + 1.15, y: y + 0.3, w: cw - 1.3, h: 0.42, fontSize: 24, bold: true, fontFace: THEME.headFontFace });
      text(s, sub, { x: x + 1.15, y: y + 0.72, w: cw - 1.3, h: 0.3, fontSize: 13, color: col, bold: true });
      text(s, f, { x: x + 0.3, y: y + 1.25, w: cw - 0.6, h: 0.7, fontSize: 15, bold: true });
      text(s, bullets.map((b, k) => ({ text: b, options: { bullet: true, breakLine: k < bullets.length - 1 } })),
        { x: x + 0.3, y: y + 2.0, w: cw - 0.6, h: 1.45, fontSize: 14, color: C.text1, paraSpaceAfter: 6 });
      text(s, dir, { x: x + 0.3, y: y + 3.45, w: cw - 0.6, h: 0.3, fontSize: 12, bold: true, color: C.accent5 });
      text(s, ref, { x: x + 0.3, y: y + 3.8, w: cw - 0.6, h: 0.3, fontSize: 11, italic: true, color: C.accent5 });
    });
    text(s, "Control: plain CIELAB ΔE00, i.e. S-CIELAB without the spatial filter, shows what the vision model contributes.",
      { x: M, y: 6.4, w: W - 2 * M, h: 0.3, fontSize: 13, color: C.accent5 });
  }

  // ===== 7. Evaluation design =====
  {
    const s = newSlide("CONTENT", "Part A · Evaluation design", "Unregistered images need a relative test",
      "The AI images are not pixel-registered: objects sit tens of pixels from their true positions, and textures are re-invented. So an absolute value like SSIM 0.53 means little on its own.\nInstead we score every AI image against all 60 photographs. The diagonal holds the true pairs; the 3,540 off-diagonal entries are the 'unrelated photo' baseline. A dark diagonal means the metric can find the source photograph. It is sharpest for LPIPS.");
    picture(s, FIG("matrices.png"), M + 0.4, 1.8, 11.2, 11.2 / AR("matrices.png"), "Camera × AI similarity matrices");
    const items = [["60", "true pairs on the diagonal"], ["3,540", "mismatched pairs: the 'unrelated photo' baseline"], ["Rank", "of the true photo among 60 → top-1, top-5"], ["AUC", "P(true photo beats a random wrong one)"]];
    items.forEach(([b, l], i) => {
      const x = M + i * 3.08;
      text(s, b, { x, y: 5.75, w: 2.9, h: 0.5, fontSize: 26, bold: true, color: C.accent2, fontFace: THEME.headFontFace });
      text(s, l, { x, y: 6.27, w: 2.85, h: 0.55, fontSize: 13, color: C.accent5 });
    });
  }

  // ===== 8. Headline retrieval =====
  {
    const s = newSlide("CONTENT", "Part A · Headline result", "LPIPS finds the source photo 60 out of 60 times",
      "This is the headline. Every metric says AI images resemble their own photograph more than unrelated ones (Wilcoxon p < 2e-11 for all four), so the prompts carry real scene-specific information.\nBut reliability differs a lot. LPIPS ranks the true photograph first for every AI image (AUC 1.000). The colour metrics get 78% top-1. SSIM gets only 55%, and for 4 images it ranks the true photo below 30th. Chance is 1 in 60.");
    s.addChart(pres.charts.BAR, [
      { name: "Top-1 retrieval", labels: ["SSIM", "CIELAB ΔE00", "S-CIELAB", "LPIPS"], values: [55.0, 78.3, 78.3, 100] },
      { name: "Top-5 retrieval", labels: ["SSIM", "CIELAB ΔE00", "S-CIELAB", "LPIPS"], values: [75.0, 91.7, 95.0, 100] },
    ], {
      x: M, y: 1.8, w: 7.6, h: 5.0, barDir: "col", barGrouping: "clustered", barGapWidthPct: 60, chartColors: [HEX.dk1, HEX.light],
      showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0\"%\"", valAxisMaxVal: 110, valAxisMinVal: 0, valAxisMajorUnit: 25,
      valAxisLabelFormatCode: "0\"%\"", showLegend: true, legendPos: "t", ...CHART_BASE(),
      showTitle: true, title: "% of AI images whose source photo ranks first / in the top 5 (of 60)",
    });
    const x = 8.75;
    stat(s, x, 1.8, 4, "1.000", "LPIPS per-image AUC: the true photo always beats every wrong one", C.accent2, { bigSize: 44 });
    stat(s, x, 3.45, 4, "1.7%", "Chance top-1 (1 in 60)", C.accent5, { bigSize: 44 });
    stat(s, x, 5.1, 4, [{ text: "p < 10" }, { text: "−10", options: { superscript: true } }], "Every metric: true pairs beat mismatched ones (Wilcoxon)", C.text1, { bigSize: 40, labelH: 0.7 });
  }

  // ===== 9. Examples =====
  {
    const s = newSlide("CONTENT", "Part A · Examples", "What “close” looks like, pair by pair",
      "Four pairs that show how the metrics disagree.\nMemorial Church interior is dark and flat, so every metric likes it.\nThe Macbeth chart with NIR has the best LPIPS: strong, simple geometry the prompt can describe exactly. But its colours are off by ΔE 11.7.\nThe stuffed animals have the worst LPIPS and the worst colour error: a brighter, more saturated dog and different blocks.\nstone1 is dense foliage. SSIM ranks its true photo 42nd of 60, yet LPIPS still ranks it first.");
    const pairs = [
      ["multispectral1__MemorialChurchInterior", "Dark & flat: all agree", "SSIM 0.74 · ΔE 2.3 · LPIPS 0.29", C.accent1],
      ["multispectral2__MCCfullresWithNIR", "Best LPIPS", "SSIM 0.67 · ΔE 11.7 · LPIPS 0.28", C.accent1],
      ["multispectral1__StuffedAnimals", "Worst colour & LPIPS", "SSIM 0.53 · ΔE 25.2 · LPIPS 0.69", C.accent2],
      ["hdr__stone1", "SSIM ranks it 42nd of 60", "SSIM 0.25 · ΔE 10.7 · LPIPS 0.54", C.accent2],
    ];
    const t = 2.08, x0 = 1.5, gx = (W - M - x0 - 4 * t) / 3;
    text(s, "CAMERA", { x: M - 0.05, y: 2.1 + t / 2 - 0.15, w: 0.85, h: 0.3, fontSize: 11, bold: true, color: C.accent1, charSpacing: 1.5 });
    text(s, "AI", { x: M - 0.05, y: 2.1 + t + 0.1 + t / 2 - 0.15, w: 0.85, h: 0.3, fontSize: 11, bold: true, color: C.accent2, charSpacing: 1.5 });
    pairs.forEach(([n, tag, m, col], i) => {
      const x = x0 + i * (t + gx);
      chip(s, tag, x, 1.72, t, col === C.accent1 ? C.accent1 : C.accent2, C.background1);
      picture(s, CAM(n), x, 2.1, t, t, `Camera ${n}`);
      picture(s, AI(n), x, 2.1 + t + 0.1, t, t, `AI ${n}`);
      text(s, m, { x: x - 0.15, y: 6.42, w: t + 0.3, h: 0.3, fontSize: 12, align: "center", color: C.text1, bold: true });
    });
  }

  // ===== 10. SSIM =====
  {
    const s = newSlide("CONTENT", "Part A · SSIM deconstructed", "SSIM measures flatness, not structure",
      "We split SSIM into its three terms. All of its ability to separate true pairs comes from the luminance and contrast terms: the AI image puts bright and dark regions in roughly the right places.\nThe structure term, the local correlation of pixel patterns, is no higher for true pairs (0.69) than for unrelated ones (0.71). In windows that actually have texture it is about 0.15 for both. So the generator invents textures; it does not copy them.\nPer-image SSIM mostly tracks how flat and dark the scene is: in flat windows the stabilising constant pushes s towards 1. One dark, featureless photo, buildingInside4, is the best SSIM match for 9 of the 60 AI images.");
    s.addChart(pres.charts.BAR, [
      { name: "True pairs", labels: ["Luminance l", "Contrast c", "Structure s", "s, textured windows"], values: [0.853, 0.843, 0.694, 0.156] },
      { name: "Mismatched pairs", labels: ["Luminance l", "Contrast c", "Structure s", "s, textured windows"], values: [0.617, 0.764, 0.714, 0.138] },
    ], {
      x: M, y: 1.8, w: 7.3, h: 5.0, barDir: "col", barGrouping: "clustered", barGapWidthPct: 55, chartColors: [HEX.accent2, HEX.gray],
      showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.00", valAxisMaxVal: 1, valAxisMinVal: 0, valAxisMajorUnit: 0.25,
      valAxisLabelFormatCode: "0.00", showLegend: true, legendPos: "t", ...CHART_BASE(), showTitle: true, title: "Mean value of each SSIM term (image average)",
    });
    const x = 8.4, w = 4.33;
    [["0.16 vs 0.14", "Structure correlation in textured windows: true pairs ≈ unrelated pairs. Textures are re-invented, not copied."],
     ["ρ = −0.83", "SSIM vs fraction of textured windows across the 60 pairs: flat, dark scenes score high."],
     ["9 / 60", "AI images whose best SSIM match is one dark, featureless photo (buildingInside4)."]].forEach(([b, l], i) => {
      stat(s, x, 1.8 + i * 1.7, w, b, l, i === 0 ? C.accent2 : C.text1, { bigSize: 32, bigH: 0.6, labelH: 0.85, labelSize: 13 });
    });
  }

  // ===== 11. S-CIELAB =====
  {
    const s = newSlide("CONTENT", "Part A · S-CIELAB", "S-CIELAB sees exposure and white balance",
      "Left: across the 60 pairs, S-CIELAB correlates with global appearance differences (mean lightness, chroma, a*, b*) at about 0.5, but not with sharpness differences. LPIPS barely responds to any of these. The worst S-CIELAB pairs are the ones where the generator changed exposure or white balance.\nRight: a frequency probe. We added a 15% luminance modulation at each frequency to a test photo. Plain CIELAB gives about 2.95 at every frequency. S-CIELAB amplifies differences below about 2 cycles per degree and suppresses finer ones. Camera-versus-AI errors are mostly large-scale (misplaced objects, exposure), so the spatial filter changes little: S-CIELAB and CIELAB agree at rho = 0.98.");
    s.addChart(pres.charts.BAR, [
      { name: "S-CIELAB", labels: ["|Δ mean a*|", "|Δ mean L*|", "|Δ chroma C*|", "|Δ mean b*|", "|Δ contrast|", "|Δ sharpness|"], values: [0.556, 0.547, 0.536, 0.414, 0.280, 0.057] },
      { name: "LPIPS", labels: ["|Δ mean a*|", "|Δ mean L*|", "|Δ chroma C*|", "|Δ mean b*|", "|Δ contrast|", "|Δ sharpness|"], values: [0.188, 0.239, 0.158, 0.056, 0.051, 0.135] },
    ], {
      x: M, y: 1.8, w: 5.9, h: 4.55, barDir: "bar", barGrouping: "clustered", barGapWidthPct: 45, chartColors: [HEX.accent1, HEX.gray],
      showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.00", valAxisMaxVal: 0.7, valAxisMinVal: 0, valAxisMajorUnit: 0.1, valAxisHidden: true,
      catAxisOrientation: "maxMin", showLegend: true, legendPos: "t", ...CHART_BASE(), showTitle: true, title: "Spearman ρ between metric and appearance difference",
    });
    s.addChart(pres.charts.LINE, [
      { name: "S-CIELAB ΔE00", labels: ["0.1", "0.5", "1", "2", "4", "8"], values: [3.48, 3.69, 3.54, 3.09, 2.32, 0.80] },
      { name: "CIELAB ΔE00", labels: ["0.1", "0.5", "1", "2", "4", "8"], values: [2.95, 2.95, 2.95, 2.95, 2.95, 2.95] },
    ], {
      x: 6.8, y: 1.8, w: 5.95, h: 4.55, chartColors: [HEX.accent1, HEX.accent5], lineSize: 2.5, lineDataSymbol: "circle", lineDataSymbolSize: 8,
      valAxisMinVal: 0, valAxisMaxVal: 4, valAxisMajorUnit: 1, showLegend: true, legendPos: "t", ...CHART_BASE(),
      showCatAxisTitle: true, catAxisTitle: "Modulation frequency (cycles / degree)", catAxisTitleColor: HEX.accent5, catAxisTitleFontSize: 11,
      showTitle: true, title: "Frequency probe: 15% luminance modulation",
    });
    text(s, [{ text: "ρ = 0.98 ", options: { bold: true, color: C.accent1 } }, { text: "between S-CIELAB and CIELAB across pairs: camera–AI errors are low-frequency, so the spatial filter barely changes the ranking." }],
      { x: M, y: 6.45, w: W - 2 * M, h: 0.4, fontSize: 14 });
  }

  // ===== 12. LPIPS =====
  {
    const s = newSlide("CONTENT", "Part A · LPIPS", "LPIPS ranks perfectly but has no threshold",
      "Histograms of true-pair scores (coral) against the 3,540 mismatched pairs (gray). SSIM's distributions overlap heavily. S-CIELAB's mismatched distribution is wide and skewed because unrelated scenes differ wildly in exposure. LPIPS separates the two best.\nYet 20% of mismatched pairs score below the worst true pair, StuffedAnimals at 0.69. So LPIPS reliably ranks candidates for a given AI image, but no single global cut-off separates 'same scene' from 'different scene'.");
    picture(s, FIG("distributions.png"), (W - 10.4) / 2, 1.75, 10.4, 10.4 / AR("distributions.png"), "Histograms of true vs mismatched pair scores");
    const items = [["0.128", "median lead of the true photo over the best wrong one (1.4 SD)", C.accent2], ["0.019", "smallest lead, but never negative", C.text1], ["20%", "of mismatched pairs beat the worst true pair: no global threshold", C.text1]];
    items.forEach(([b, l, col], i) => {
      const x = M + i * 4.1;
      text(s, b, { x, y: 6.4, w: 1.5, h: 0.45, fontSize: 24, bold: true, color: col, fontFace: THEME.headFontFace, valign: "middle" });
      text(s, l, { x: x + 1.55, y: 6.4, w: 2.45, h: 0.45, fontSize: 11, color: C.accent5, valign: "middle" });
    });
  }

  // ===== 13. Biases =====
  {
    const s = newSlide("CONTENT", "Part A · Systematic biases", "The generator is darker, warmer and sharper",
      "Global statistics transfer in rank order: rho is 0.90 to 0.96 between camera and AI for lightness, contrast, chroma and colour cast. So prompts carry the exposure regime and colourfulness of each scene.\nBut there are three systematic shifts. AI images are 2.4 L* darker (more so in the studio scenes), redder and yellower in three quarters of pairs (the prompts often mention warm casts, and the generator exaggerates them), and sharper in 78% of pairs, even though nearly every prompt asks for 'slight softness' or 'imperfect sharpness'. The generator's prior for crisp detail overrides the instruction.");
    const tiles = [
      ["−2.4", "L*", "Darker in 73% of pairs", "The prompts stress dim exposure, and the generator overshoots (studio scenes −4.2)", C.text1],
      ["+1.4", "a*", "Redder in 75% of pairs", "Warm casts in the prompts get reinforced", C.accent2],
      ["+2.0", "b*", "Yellower in 75% of pairs", "Strongest in the multispectral studio set (+3.9)", C.accent3],
      ["+17%", "", "Sharper in 78% of pairs", "Despite ‘slight softness’ requested in nearly every prompt", C.accent4],
    ];
    const tw = 2.88, tg = (W - 2 * M - 4 * tw) / 3;
    tiles.forEach(([b, u, h, d, col], i) => {
      const x = M + i * (tw + tg);
      card(s, x, 1.85, tw, 2.75);
      text(s, [{ text: b, options: { fontSize: 44, bold: true, color: col, fontFace: THEME.headFontFace } }, { text: "  " + u, options: { fontSize: 16, color: C.accent5, bold: true } }],
        { x: x + 0.25, y: 2.0, w: tw - 0.4, h: 0.85, valign: "bottom" });
      text(s, h, { x: x + 0.25, y: 2.95, w: tw - 0.45, h: 0.35, fontSize: 15, bold: true });
      text(s, d, { x: x + 0.25, y: 3.35, w: tw - 0.45, h: 1.1, fontSize: 13, color: C.accent5 });
    });
    const cy = 4.95;
    iconCircle(s, I.camera, M, cy, 0.55, C.accent1);
    text(s, "What transfers", { x: M + 0.72, y: cy + 0.05, w: 5, h: 0.35, fontSize: 17, bold: true });
    text(s, "Large-region layout, exposure regime, contrast range, colourfulness: global statistics keep their rank order (ρ = 0.90–0.96)",
      { x: M + 0.72, y: cy + 0.45, w: 5.2, h: 1.2, fontSize: 14, color: C.accent5 });
    iconCircle(s, I.warn, 6.85, cy, 0.55, C.accent2);
    text(s, "What does not", { x: 6.85 + 0.72, y: cy + 0.05, w: 5, h: 0.35, fontSize: 17, bold: true });
    text(s, "Pixel-level texture (correlation ≈ unrelated images) and colourimetry: median S-CIELAB ΔE00 = 11.7, about 12 JNDs",
      { x: 6.85 + 0.72, y: cy + 0.45, w: 5.15, h: 1.2, fontSize: 14, color: C.accent5 });
  }

  // ===== Section 02 =====
  section = "Part B · Forensics";
  pres.addSection({ title: section });
  {
    const s = sectionSlide("02", "Forensics", "Without a watermark, can image statistics alone tell captured, rendered and generated images apart?",
      "Part B is a new analysis for this deck. It uses all three image sources, including the 63 rendered images that neither branch analysed.");
    [[CAM("multispectral2__books"), "CAMERA", C.accent1], [REN("pbrtv4__bunny-fur"), "RENDERED", C.accent3], [AI("multispectral1__Tomatoes"), "AI", C.accent2]].forEach(([p, l, col], i) => {
      const y = 1.0 + i * 1.95;
      picture(s, p, 9.1, y, 1.75, 1.75, l);
      text(s, l, { x: 11.05, y: y + 0.72, w: 1.7, h: 0.3, fontSize: 13, bold: true, color: col, charSpacing: 2 });
    });
  }

  // ===== 15. Spectra =====
  {
    const p = D.paired_features;
    const s = newSlide("CONTENT", "Part B · Spatial-frequency statistics", "AI images carry extra high-frequency energy",
      `Left: the mean radially averaged luma power spectrum of each source on log-log axes. Natural images fall off roughly as 1/f^alpha. Above about 50 cycles per image, the AI spectrum (coral) sits above the camera spectrum (teal).\nRight: the fitted slope alpha for each camera/AI pair. In 55 of 60 pairs the AI image has the shallower spectrum: mean alpha ${f2(p.spectral_slope.ai)} vs ${f2(p.spectral_slope.camera)}, Wilcoxon p = 7e-11. Its high-frequency share is about twice as large, and its noise residual 1.4 times larger.\nThis is the spectral signature of the 'sharper' bias from Part A. The ISETCam camera renders also include optics blur, which steepens the camera spectra.`);
    picture(s, FIG("domain_spectra.png"), M, 1.75, 5.9, 5.9 / AR("domain_spectra.png"), "Mean luma power spectra");
    picture(s, FIG("paired_slopes.png"), 6.75, 1.75, 4.3, 4.3 / AR("paired_slopes.png"), "Paired spectral slopes");
    const x = 11.25, w = 1.55;
    [["55/60", "pairs with a shallower AI spectrum"], ["2.2×", "median high-frequency share"], ["1.4×", "median noise residual"]].forEach(([b, l], i) => {
      text(s, b, { x, y: 1.85 + i * 1.5, w, h: 0.55, fontSize: 28, bold: true, color: C.accent2, fontFace: THEME.headFontFace });
      text(s, l, { x, y: 2.42 + i * 1.5, w, h: 0.8, fontSize: 12, color: C.accent5 });
    });
    text(s, "Spectra: mean ± SEM over each set; α fit over 8–200 cycles/image (Hann-windowed luma).",
      { x: M, y: 6.55, w: W - 2 * M, h: 0.3, fontSize: 11, color: C.accent5 });
  }

  // ===== 16. Passive detection =====
  {
    const c = D.classifier, p = D.paired_features, dm = D.domain_means;
    const s = newSlide("CONTENT", "Part B · Passive detection", "Passive detection works in pairs, not alone",
      `With the source photo in hand, one number is enough: the image with the shallower spectrum is the AI one in 55 of 60 pairs (92%).\nWithout a reference, we trained a logistic-regression classifier on 9 hand-crafted statistics (spectral slope, high-frequency share, noise residual, gradient kurtosis, sharpness, mean L*, contrast, chroma, clipped fraction). We held out each scene, with its camera/AI pair, in turn. Camera vs AI reaches only ${pct(c["camera vs ai"])}.\nRendered images are easier to spot (${pct(c["camera vs rendered"])} against camera): flat CG surfaces give heavy-tailed gradients (kurtosis about 1,750 vs 36) and many pure-black or clipped pixels.\nThis motivates Part C: forensics that depend on the generator are fragile, so provenance should be embedded actively.`);
    s.addChart(pres.charts.BAR, [{ name: "Accuracy", labels: ["Paired test: spectral slope only", "Camera vs AI (9 statistics)", "Camera vs rendered", "Rendered vs AI"],
      values: [55 / 60 * 100, c["camera vs ai"] * 100, c["camera vs rendered"] * 100, c["rendered vs ai"] * 100] }], {
      x: M, y: 1.8, w: 7.3, h: 4.6, barDir: "bar", barGapWidthPct: 45, chartColors: [HEX.accent2, HEX.dk1, HEX.accent3, HEX.accent5],
      showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0\"%\"", valAxisMinVal: 0, valAxisMaxVal: 100, valAxisMajorUnit: 25,
      valAxisLabelFormatCode: "0\"%\"", catAxisOrientation: "maxMin", showLegend: false, ...CHART_BASE(), showTitle: true,
      title: "Leave-one-scene-out accuracy (chance = 50%)",
    });
    text(s, "Unpaired: logistic regression on 9 statistics, each held-out scene removed together with its pair.",
      { x: M, y: 6.45, w: 7.3, h: 0.35, fontSize: 11, color: C.accent5 });
    const x = 8.35, w = 4.4;
    card(s, x, 1.85, w, 2.3);
    text(s, "AI vs ITS OWN PHOTO", { x: x + 0.3, y: 2.05, w: w - 0.6, h: 0.3, fontSize: 11, bold: true, color: C.accent2, charSpacing: 1 });
    text(s, [
      { text: `Higher high-frequency share: ${pct(p.hf_fraction.ai_higher)} of pairs`, options: { bullet: true, breakLine: true } },
      { text: `Larger noise residual: ${pct(p.noise_residual.ai_higher)} of pairs`, options: { bullet: true, breakLine: true } },
      { text: `More gradient energy: ${pct(p.sharpness.ai_higher)} of pairs`, options: { bullet: true } },
    ], { x: x + 0.3, y: 2.45, w: w - 0.6, h: 1.5, fontSize: 14, paraSpaceAfter: 6 });
    card(s, x, 4.35, w, 2.1, { fill: C.text2 });
    text(s, "TAKEAWAY", { x: x + 0.3, y: 4.55, w: w - 0.6, h: 0.3, fontSize: 11, bold: true, color: C.accent3, charSpacing: 1 });
    text(s, `Without a reference photo, statistics separate camera from AI only ${pct(c["camera vs ai"])} of the time. Provenance needs an active, embedded signal.`,
      { x: x + 0.3, y: 4.9, w: w - 0.6, h: 1.4, fontSize: 17, bold: true, color: C.background1, fontFace: THEME.headFontFace });
  }

  // ===== Section 03 =====
  section = "Part C · Provenance";
  pres.addSection({ title: section });
  {
    const s = sectionSlide("03", "Provenance", "Can we mark generated images invisibly, and keep the mark through everyday edits?",
      "Part C covers the watermark branch plus the new fidelity and robustness experiments. The image on the right shows a TrustMark residual amplified 20 times.");
    picture(s, FIG("residual_source.png"), 7.75, 2.0, 2.4, 2.4, "AI image Fruit");
    picture(s, FIG("residual_trustmark.png"), 10.35, 2.0, 2.4, 2.4, "TrustMark residual ×20");
    text(s, "AI IMAGE", { x: 7.75, y: 4.5, w: 2.4, h: 0.3, fontSize: 11, bold: true, color: C.background2, align: "center", charSpacing: 2 });
    text(s, "WATERMARK ×20", { x: 10.35, y: 4.5, w: 2.4, h: 0.3, fontSize: 11, bold: true, color: C.accent4, align: "center", charSpacing: 2 });
  }

  // ===== 18. Methods =====
  {
    const s = newSlide("CONTENT", "Part C · Methods", "Three watermarks, three design philosophies",
      "DWT-DCT is the classical approach (Al-Haj 2007, invisible-watermark library). Take a Haar wavelet of luma, then a DCT of each 4 by 4 block in the low-frequency band. Each block's largest non-DC coefficient is quantised to carry one bit, and the 64-bit marker repeats across the image.\nTrustMark (Adobe, ICCV 2025) is learned. An encoder network predicts a residual at 256 by 256, which is upsampled and added to the image at any resolution. Its 100-bit code uses BCH error correction: 61 data bits, up to 5 bit flips corrected. The payload is the text P221.\nPixelSeal (Meta, VideoSeal family) is also learned. It embeds 256 bits as a luma residual weighted by a just-noticeable-difference (JND) map, and detection needs at least 231 of 256 matching bits.");
    const cards = [
      ["DWT-DCT", "Classical transform domain", C.accent4, I.grid,
        [["Payload", "64-bit marker, repeated"], ["Embed", "Haar DWT → 4×4 DCT; quantise the largest non-DC coefficient (step 12)"], ["Detect", "≤ 6 of 64 bit errors"]], "Al-Haj 2007 · invisible-watermark 0.2.0"],
      ["TrustMark Q", "Learned, any resolution", C.accent1, I.brain,
        [["Payload", "100-bit code: 61 data bits + BCH (corrects 5 errors)"], ["Embed", "Encoder network predicts a residual at 256², upsampled to full size"], ["Detect", "Decoded payload == “P221”"]], "Bui, Agarwal & Collomosse, ICCV 2025"],
      ["PixelSeal", "Learned, JND-weighted", C.accent2, I.fingerprint,
        [["Payload", "256 bits (SHA-256 of “P221”)"], ["Embed", "Luma residual scaled by a just-noticeable-difference map"], ["Detect", "≥ 231 of 256 bits match"]], "Meta FAIR · VideoSeal family"],
    ];
    const cw = 3.84, gx = (W - 2 * M - 3 * cw) / 2;
    cards.forEach(([n, sub, col, ic, rows, ref], i) => {
      const x = M + i * (cw + gx), y = 1.85, h = 4.95;
      card(s, x, y, cw, h);
      iconCircle(s, ic, x + 0.3, y + 0.3, 0.7, col);
      text(s, n, { x: x + 1.15, y: y + 0.3, w: cw - 1.3, h: 0.42, fontSize: 22, bold: true, fontFace: THEME.headFontFace });
      text(s, sub, { x: x + 1.15, y: y + 0.72, w: cw - 1.3, h: 0.3, fontSize: 13, bold: true, color: col });
      rows.forEach(([k, v], j) => {
        text(s, k.toUpperCase(), { x: x + 0.3, y: y + 1.3 + j * 1.05, w: cw - 0.6, h: 0.25, fontSize: 10, bold: true, color: C.accent5, charSpacing: 1.5 });
        text(s, v, { x: x + 0.3, y: y + 1.55 + j * 1.05, w: cw - 0.6, h: 0.75, fontSize: 14 });
      });
      text(s, ref, { x: x + 0.3, y: y + h - 0.45, w: cw - 0.6, h: 0.3, fontSize: 11, italic: true, color: C.accent5 });
    });
  }

  // ===== 19. Imperceptibility =====
  {
    const s = newSlide("CONTENT", "Part C · Imperceptibility", "All three watermarks sit below one JND",
      `We scored each watermarked AI image against its unmarked original with the same metrics as Part A. All three methods stay below about 0.4 S-CIELAB ΔE00, well under one just-noticeable difference, and their LPIPS is 70 to 190 times smaller than the camera-versus-AI gap.\nTrustMark has the highest peak pixel change (up to 26 levels) but spreads it smoothly. DWT-DCT changes at most 3 levels per pixel.\nRight: something we found along the way. The camera-image copies in the branch were made with an older DWT-DCT encoder, and they are not invisible. On average 1.6% of pixels change by more than 20 levels (up to 7.6%), PSNR drops as low as 29.6 dB, and saturated edges show block ringing. The current AI-set encoder rounds and clips after the inverse transform and avoids this. We recommend regenerating the camera set with it.`);
    const hdr = (t) => ({ text: t, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 }, fontSize: 12, align: "center", valign: "middle" } });
    const cell = (t, o = {}) => ({ text: t, options: { fontSize: 13, align: "center", valign: "middle", color: HEX.dk1, ...o } });
    const rows = [[hdr("Comparison"), hdr("PSNR (dB)"), hdr("SSIM"), hdr("CIELAB ΔE"), hdr("S-CIELAB ΔE"), hdr("LPIPS")]];
    methods.forEach((m) => {
      const f = fid(m);
      rows.push([cell(m, { bold: true, align: "left", color: methodColor[m] }), cell(f.psnr.toFixed(1)), cell(f.ssim.toFixed(3)), cell(f.cielab.toFixed(2)), cell(f.scielab.toFixed(2), { bold: true }), cell(f.lpips.toFixed(4))]);
    });
    const g = (k) => gap[k];
    rows.push([cell("Camera vs AI (true pair)", { bold: true, align: "left", color: HEX.accent2, fill: { color: "FDECEC" } }), cell("—", { fill: { color: "FDECEC" } }),
      cell(g("SSIM").paired_mean.toFixed(3), { fill: { color: "FDECEC" } }), cell(g("CIELAB ΔE00").paired_mean.toFixed(2), { fill: { color: "FDECEC" } }),
      cell(g("S-CIELAB ΔE00").paired_mean.toFixed(2), { bold: true, fill: { color: "FDECEC" } }), cell(g("LPIPS").paired_mean.toFixed(3), { fill: { color: "FDECEC" } })]);
    s.addTable(rows, { x: M, y: 1.85, w: 7.75, colW: [2.35, 1.0, 0.95, 1.1, 1.25, 1.1], rowH: 0.55, border: { type: "solid", color: HEX.grid, pt: 0.75 }, fontFace: THEME.bodyFontFace });
    text(s, [{ text: "≈1 ΔE00 ", options: { bold: true, color: C.text1 } }, { text: "is one just-noticeable difference. Every watermark stays below 0.4; the generator's error is 30–40× larger." }],
      { x: M, y: 4.85, w: 7.75, h: 0.6, fontSize: 14, color: C.accent5 });
    const pm = fid("PixelSeal"), dm = fid("DWT-DCT"), tm = fid("TrustMark");
    text(s, [{ text: "Peak pixel change: ", options: { bold: true, color: C.text1 } }, { text: `DWT-DCT ${dm.max_abs.toFixed(0)} levels · PixelSeal ${pm.max_abs.toFixed(1)} · TrustMark ${tm.max_abs.toFixed(1)} (mean of per-image max, 8-bit)` }],
      { x: M, y: 5.5, w: 7.75, h: 0.6, fontSize: 13, color: C.accent5 });
    const x = 8.75, w = 3.98;
    card(s, x, 1.85, w, 4.95, { fill: C.text2 });
    iconCircle(s, I.warn, x + 0.3, 2.05, 0.5, C.accent3);
    text(s, "FOUND ALONG THE WAY", { x: x + 0.95, y: 2.15, w: w - 1.1, h: 0.3, fontSize: 11, bold: true, color: C.accent3, charSpacing: 1 });
    picture(s, ASSET("artifact_orig.png"), x + 0.3, 2.75, 1.6, 1.6, "Original crop");
    picture(s, ASSET("artifact_dwt.png"), x + 2.08, 2.75, 1.6, 1.6, "Legacy DWT-DCT crop");
    text(s, "original", { x: x + 0.3, y: 4.38, w: 1.6, h: 0.25, fontSize: 10, color: C.background2, align: "center" });
    text(s, "legacy DWT-DCT, 4× zoom", { x: x + 2.0, y: 4.38, w: 1.76, h: 0.25, fontSize: 10, color: C.background2, align: "center" });
    text(s, "The camera-set DWT-DCT copies change 1.6% of pixels by more than 20 levels (PSNR down to 29.6 dB), causing ringing at saturated edges. The AI-set encoder clips and avoids it.",
      { x: x + 0.3, y: 4.8, w: w - 0.6, h: 1.85, fontSize: 13, color: C.background1 });
  }

  // ===== 20. Where it hides =====
  {
    const s = newSlide("CONTENT", "Part C · Spatial-frequency footprint", "Where each watermark hides its energy",
      "Left: watermarked minus original for the Fruit image, amplified 20 times around mid-gray.\nDWT-DCT is a fine, image-independent block texture. Its energy sits at 2 to 6 cycles per degree, where S-CIELAB's filters attenuate, so its S-CIELAB ΔE (0.31) is about half its CIELAB ΔE (0.56). It hides under the eye's contrast-sensitivity roll-off.\nTrustMark is smooth blobs. The encoder works at 256 by 256 and upsamples, so its energy peaks near 1 cycle per degree, where S-CIELAB gives no discount. It relies on low amplitude, plus per-channel mean removal so it adds no colour cast.\nPixelSeal follows the image content: the JND map puts the mark in edges and texture, where masking hides it.\nThe S-CIELAB filter that barely mattered for generation error clearly separates the watermark designs.");
    const t = 2.3, g = 0.18, x0 = M, y0 = 1.8;
    [["residual_source.png", "AI image", C.text1], ["residual_dwt-dct.png", "DWT-DCT ×20", C.accent4], ["residual_trustmark.png", "TrustMark ×20", C.accent1], ["residual_pixelseal.png", "PixelSeal ×20", C.accent2]].forEach(([f, l, col], i) => {
      const x = x0 + (i % 2) * (t + g), y = y0 + Math.floor(i / 2) * (t + g + 0.12);
      picture(s, FIG(f), x, y, t, t, l);
      chip(s, l, x + 0.1, y + 0.1, 1.45, col, C.background1);
    });
    picture(s, FIG("residual_spectra.png"), 5.65, 1.8, 4.3, 4.3 / AR("residual_spectra.png"), "Residual power spectra");
    text(s, "Residual luma power spectrum, mean of 60 AI images. Dotted lines: cycles/degree at 33 px/deg.",
      { x: 5.65, y: 1.8 + 4.3 / AR("residual_spectra.png") + 0.05, w: 4.3, h: 0.5, fontSize: 11, color: C.accent5 });
    const x = 10.2, w = 2.55;
    [["DWT-DCT", "2–6 c/deg, where the eye's sensitivity falls off: S-CIELAB halves its ΔE (0.56 → 0.31)", C.accent4],
     ["TrustMark", "Peaks near 1 c/deg (encoded at 256², upsampled); no S-CIELAB discount (0.40 → 0.39)", C.accent1],
     ["PixelSeal", "Follows edges and texture, where visual masking hides the change", C.accent2]].forEach(([h, d, col], i) => {
      text(s, h, { x, y: 1.85 + i * 1.5, w, h: 0.32, fontSize: 15, bold: true, color: col });
      text(s, d, { x, y: 2.18 + i * 1.5, w, h: 0.95, fontSize: 12, color: C.text1 });
    });
    text(s, [{ text: "Takeaway: ", options: { bold: true } }, { text: "S-CIELAB barely mattered for generation error, but it separates watermark designs clearly." }],
      { x: 5.65, y: 6.3, w: 7.1, h: 0.55, fontSize: 13, color: C.accent5 });
  }

  // ===== 21. Robustness heatmap =====
  {
    const s = newSlide("CONTENT", "Part C · Robustness", "Neural marks survive edits that erase DWT-DCT",
      `Each cell is the share of the 60 watermarked AI images still detected after the edit. Edits are grouped as compression, resampling, filtering and noise, photometric, and geometric.\nDWT-DCT survives mild JPEG and resizing, but noise of only 5 levels, a brightness change, or any geometric change erases it. Its quantisation grid is fragile.\nTrustMark survives almost everything, including rotation and flips. Its one weakness is the 75% crop (${pct(det.TrustMark[attacks.indexOf("Crop 75%")])}). PixelSeal is the mirror image: it survives the crop but fails at JPEG 30 (${pct(det.PixelSeal[attacks.indexOf("JPEG 30")])}) and strong noise (${pct(det.PixelSeal[attacks.indexOf("Noise σ=15")])}).\nFalse positives: the unmarked originals, put through the same 18 conditions, were never detected by any method.`);
    const ramp = (v) => {
      const a = [0xF2, 0xF4, 0xF8], b = [0x4B, 0x2F, 0xC9];
      return a.map((c, k) => Math.round(c + (b[k] - c) * v).toString(16).padStart(2, "0")).join("").toUpperCase();
    };
    const head = (t) => ({ text: t, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 }, fontSize: 11, align: "center", valign: "middle" } });
    const rows = [[head("Edit"), ...methods.map(head)]];
    attacks.forEach((a, i) => rows.push([
      { text: a === "None" ? "None (saved PNG)" : a, options: { fontSize: 11, color: HEX.dk1, valign: "middle", bold: a === "None" } },
      ...methods.map((m) => { const v = det[m][i]; return { text: pct(v), options: { fontSize: 11, align: "center", valign: "middle", bold: true, color: v > 0.55 ? HEX.lt1 : HEX.dk1, fill: { color: ramp(v) } } }; }),
    ]));
    s.addTable(rows, { x: M, y: 1.75, w: 6.0, colW: [2.1, 1.3, 1.3, 1.3], rowH: 0.262, border: { type: "solid", color: "FFFFFF", pt: 1.5 }, fontFace: THEME.bodyFontFace, margin: [0, 0.08, 0, 0.08] });
    const x = 7.05, w = 5.68;
    const fam = (lo, hi, m) => det[m].slice(lo, hi).reduce((a, b) => a + b, 0) / (hi - lo);
    const families = [["Compression (JPEG 90–30)", 1, 5], ["Resampling (0.75–0.25×)", 5, 8], ["Blur & noise", 8, 12], ["Photometric", 12, 15], ["Geometric (crop, rotate, flip)", 15, 18]];
    s.addChart(pres.charts.BAR, methods.map((m) => ({ name: m, labels: families.map((f) => f[0]), values: families.map(([, lo, hi]) => fam(lo, hi, m) * 100) })), {
      x, y: 1.75, w, h: 3.7, barDir: "bar", barGrouping: "clustered", barGapWidthPct: 40, chartColors: methods.map((m) => methodColor[m]),
      showValue: false, valAxisMinVal: 0, valAxisMaxVal: 100, valAxisMajorUnit: 25, valAxisLabelFormatCode: "0\"%\"", catAxisOrientation: "maxMin",
      showLegend: true, legendPos: "t", ...CHART_BASE(), catAxisLabelFontSize: 11, showTitle: true, title: "Mean detection rate by edit family",
    });
    const fp = D.false_positive_max_attack;
    card(s, x, 5.6, w, 1.25);
    iconCircle(s, I.shield, x + 0.25, 5.9, 0.6, C.accent4);
    text(s, [{ text: "0 false positives. ", options: { bold: true, color: C.text1 } },
      { text: `Unmarked originals under all 18 conditions: highest detection rate ${pct(Math.max(...Object.values(fp)))} for any method.` }],
      { x: x + 1.05, y: 5.75, w: w - 1.3, h: 0.95, fontSize: 14, color: C.accent5, valign: "middle" });
  }

  // ===== 22. Detection theory =====
  {
    const T = D.pixelseal_threshold;
    const s = newSlide("CONTENT", "Part C · Signal detection", "PixelSeal's threshold, not its signal, fails",
      `This is a signal-detection view of PixelSeal. Gray: matching bits for unmarked images under all 18 conditions. They cluster around 128, as chance predicts, and never exceed ${D.pixelseal_clean_bits_max}. Violet: marked images after mild edits, near 256. Coral: marked images after JPEG 30 or strong noise. They still match 170 to 240 bits, but most fall below the 231-bit criterion.\nThe criterion is extremely conservative: if bits were independent coin flips, the false-alarm probability at 231 would be 3e-43. Moving it to 180 keeps the binomial false-alarm rate at 3e-11 (about 1 in 30 billion images) and raises mean detection across the 17 edits from ${pct(T["231"].mean_detection)} to ${pct(T["180"].mean_detection)}, with JPEG 30 going from ${pct(T["231"].jpeg30)} to ${pct(T["180"].jpeg30)}.\nThe caveat: real unmarked images are not exactly binomial, so this should be validated on a much larger set of clean images.`);
    picture(s, FIG("detection_theory.png"), M, 1.8, 6.5, 6.5 / AR("detection_theory.png"), "Matching-bit distributions for PixelSeal");
    text(s, "PixelSeal matching bits, 60 AI images. Hits need ≥ criterion; unmarked images should fall below it.",
      { x: M, y: 1.8 + 6.5 / AR("detection_theory.png") + 0.05, w: 6.5, h: 0.4, fontSize: 11, color: C.accent5 });
    const hdr = (t) => ({ text: t, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 }, fontSize: 12, align: "center", valign: "middle" } });
    const cell = (t, o = {}) => ({ text: t, options: { fontSize: 13, align: "center", valign: "middle", color: HEX.dk1, ...o } });
    const sci = (v) => { const e = Math.floor(Math.log10(v)); return `${(v / 10 ** e).toFixed(0)}×10^${e}`; };
    const rows = [[hdr("Criterion (of 256)"), hdr("Mean hit rate"), hdr("JPEG 30"), hdr("Noise σ=15"), hdr("False alarm*")]];
    ["231", "200", "180", "170"].forEach((t) => {
      const hi = t === "180" ? { fill: { color: "EEEAFF" } } : {};
      rows.push([cell(`${t}${t === "231" ? " (used)" : ""}`, { bold: true, align: "left", ...hi }), cell(pct(T[t].mean_detection), { bold: true, ...hi }),
        cell(pct(T[t].jpeg30), hi), cell(pct(T[t].noise15), hi), cell(sci(T[t].binomial_fpr), { fontSize: 12, ...hi })]);
    });
    s.addTable(rows, { x: 7.4, y: 1.85, w: 5.33, colW: [1.45, 1.0, 0.85, 0.95, 1.08], rowH: 0.5, border: { type: "solid", color: HEX.grid, pt: 0.75 }, fontFace: THEME.bodyFontFace });
    text(s, "*P(≥ criterion matches | 256 random bits). Max observed on unmarked images: " + D.pixelseal_clean_bits_max + " / 256.",
      { x: 7.4, y: 4.4, w: 5.33, h: 0.45, fontSize: 11, color: C.accent5 });
    card(s, 7.4, 5.0, 5.33, 1.8, { fill: C.text2 });
    text(s, "DESIGN LESSON", { x: 7.7, y: 5.18, w: 4.8, h: 0.3, fontSize: 11, bold: true, color: C.accent3, charSpacing: 1 });
    text(s, `The soft bits survive; the decision rule is the bottleneck. A 180-bit criterion raises PixelSeal from ${pct(T["231"].mean_detection)} to ${pct(T["180"].mean_detection)}.`,
      { x: 7.7, y: 5.5, w: 4.8, h: 1.2, fontSize: 15, bold: true, color: C.background1 });
  }

  // ===== 23. Complementary =====
  {
    const s = newSlide("CONTENT", "Part C · Synthesis", "TrustMark and PixelSeal fail on different edits",
      `JPEG is the most common edit in the wild; the left chart traces detection as quality drops. TrustMark degrades gracefully, while PixelSeal (at its default criterion) and DWT-DCT fall off.\nThe scorecard sums up the watermark branch. The learned marks cost no more visibility than DWT-DCT but survive far more edits. Their weak spots are complementary: TrustMark loses the 75% crop, and PixelSeal loses heavy JPEG and noise. If both marks were embedded and didn't interfere (untested), at least one would be detected after ${pct(D.union_mean_under_edits)} of edits.\nDWT-DCT only suits lossless pipelines.`);
    const q = ["None", "JPEG 90", "JPEG 75", "JPEG 50", "JPEG 30"].map((a) => attacks.indexOf(a));
    s.addChart(pres.charts.LINE, methods.map((m) => ({ name: m, labels: ["PNG", "Q90", "Q75", "Q50", "Q30"], values: q.map((i) => det[m][i] * 100) })), {
      x: M, y: 1.8, w: 5.3, h: 5.0, chartColors: methods.map((m) => methodColor[m]), lineSize: 2.5, lineDataSymbol: "circle", lineDataSymbolSize: 8,
      valAxisMinVal: 0, valAxisMaxVal: 100, valAxisMajorUnit: 25, valAxisLabelFormatCode: "0\"%\"", showLegend: true, legendPos: "t", ...CHART_BASE(),
      showTitle: true, title: "Detection rate vs JPEG quality",
    });
    const hdr = (t) => ({ text: t, options: { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 }, fontSize: 12, align: "center", valign: "middle" } });
    const cell = (t, o = {}) => ({ text: t, options: { fontSize: 14, align: "center", valign: "middle", color: HEX.dk1, ...o } });
    const worst = (m) => { let k = 1; attacks.forEach((a, i) => { if (i > 0 && det[m][i] < det[m][k]) k = i; }); return `${attacks[k]} (${pct(det[m][k])})`; };
    const bitsOf = { "DWT-DCT": "64", TrustMark: "61 + ECC", PixelSeal: "256" };
    const rows = [[hdr("Method"), hdr("Payload bits"), hdr("S-CIELAB ΔE"), hdr("Mean hit rate, 17 edits"), hdr("Weakest edit")]];
    methods.forEach((m) => rows.push([cell(m, { bold: true, color: methodColor[m], align: "left" }), cell(bitsOf[m]), cell(fid(m).scielab.toFixed(2)),
      cell(pct(meanDet[m]), { bold: true }), cell(worst(m), { fontSize: 12 })]));
    s.addTable(rows, { x: 6.2, y: 1.85, w: 6.53, colW: [1.35, 1.15, 1.15, 1.3, 1.58], rowH: 0.6, border: { type: "solid", color: HEX.grid, pt: 0.75 }, fontFace: THEME.bodyFontFace });
    card(s, 6.2, 4.55, 6.53, 2.25);
    text(s, "WHAT THIS MEANS", { x: 6.5, y: 4.72, w: 6, h: 0.3, fontSize: 11, bold: true, color: C.accent4, charSpacing: 1 });
    text(s, [
      { text: "Learned marks cost no more visibility (ΔE ≤ 0.4) than DWT-DCT, yet survive far more edits.", options: { bullet: true, breakLine: true } },
      { text: `Failure modes are complementary: either mark is detected after ${pct(D.union_mean_under_edits)} of edits (untested as a stacked pair).`, options: { bullet: true, breakLine: true } },
      { text: "DWT-DCT suits lossless pipelines only: noise, brightness or any re-framing erases it.", options: { bullet: true } },
    ], { x: 6.5, y: 5.05, w: 6.0, h: 1.65, fontSize: 13, paraSpaceAfter: 4 });
  }

  // ===== 23. Bridge =====
  {
    const s = newSlide("CONTENT", "Bringing it together", "Generation error dwarfs watermark error",
      "The same two perceptual metrics put both halves of the project on one scale. Note the log axis.\nIn S-CIELAB, an AI image is about 12 just-noticeable differences away from its own photograph, and the watermarks are below a third of one JND. In LPIPS the gap is two orders of magnitude.\nSo a watermark costs essentially nothing perceptually, compared with what the generator already changes. The open question is robustness, not visibility.");
    const sc = [["Unrelated photo vs AI", gap["S-CIELAB ΔE00"].unpaired_mean], ["Source photo vs AI", gap["S-CIELAB ΔE00"].paired_mean], ["1 JND (ΔE00 ≈ 1)", 1.0],
      ["TrustMark", fid("TrustMark").scielab], ["DWT-DCT", fid("DWT-DCT").scielab], ["PixelSeal", fid("PixelSeal").scielab]];
    s.addChart(pres.charts.BAR, [{ name: "S-CIELAB ΔE00", labels: sc.map((r) => r[0]), values: sc.map((r) => r[1]) }], {
      x: M, y: 1.8, w: 5.95, h: 4.75, barDir: "bar", barGapWidthPct: 35, chartColors: [HEX.gray, HEX.accent2, HEX.accent5, HEX.accent1, HEX.accent4, HEX.accent2],
      valAxisLogScaleBase: 10, valAxisMinVal: 0.1, valAxisMaxVal: 100, showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.00",
      catAxisOrientation: "maxMin", showLegend: false, ...CHART_BASE(), showTitle: true, title: "S-CIELAB ΔE00 (log scale)",
    });
    const lp = [["Unrelated photo vs AI", gap.LPIPS.unpaired_mean], ["Source photo vs AI", gap.LPIPS.paired_mean], ["TrustMark", fid("TrustMark").lpips],
      ["DWT-DCT", fid("DWT-DCT").lpips], ["PixelSeal", fid("PixelSeal").lpips]];
    s.addChart(pres.charts.BAR, [{ name: "LPIPS", labels: lp.map((r) => r[0]), values: lp.map((r) => r[1]) }], {
      x: 6.8, y: 1.8, w: 5.95, h: 4.75, barDir: "bar", barGapWidthPct: 35, chartColors: [HEX.gray, HEX.accent2, HEX.accent1, HEX.accent4, HEX.accent2],
      valAxisLogScaleBase: 10, valAxisMinVal: 0.001, valAxisMaxVal: 1, showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.000",
      catAxisOrientation: "maxMin", showLegend: false, ...CHART_BASE(), showTitle: true, title: "LPIPS (log scale)",
    });
    text(s, [{ text: "30–40× ", options: { bold: true, color: C.accent2 } }, { text: "S-CIELAB gap between the generator's error and the watermarks' error; " },
      { text: "70–190× ", options: { bold: true, color: C.accent2 } }, { text: "in LPIPS." }], { x: M, y: 6.55, w: W - 2 * M, h: 0.35, fontSize: 14, color: C.accent5 });
  }

  // ===== 24. Conclusions =====
  section = "Conclusions";
  pres.addSection({ title: section });
  {
    const s = newSlide("CONTENT_DARK", "Conclusions", "What we learned",
      "Five takeaways, one per part plus a recommendation on choosing metrics.");
    const items = [
      ["Prompts transfer scene identity", "LPIPS retrieves the source photo 60/60. Layout, exposure, contrast and colourfulness keep their rank order (ρ ≥ 0.90)."],
      ["…but not pixels or colourimetry", "Textures are re-invented (local correlation ≈ unrelated images). Colour error ≈ 12 JNDs. The generator runs darker, warmer and sharper."],
      ["Choose the metric for the question", "LPIPS for “same scene?”, S-CIELAB for colour and tone. SSIM alone misleads on unregistered images: it measures flatness."],
      ["Generators leave a spectral fingerprint", `Shallower 1/f slope in 55/60 pairs, but unpaired detection is only ${pct(D.classifier["camera vs ai"])}. Passive forensics is not enough.`],
      ["Learned watermarks are the practical choice", `Invisible (ΔE < 0.4) and robust across 17 edits: TrustMark ${pct(meanDet.TrustMark)}, PixelSeal ${pct(meanDet.PixelSeal)} (${pct(D.pixelseal_threshold["180"].mean_detection)} at 180 bits), DWT-DCT ${pct(meanDet["DWT-DCT"])}.`],
    ];
    items.forEach(([h, d], i) => {
      const y = 1.85 + i * 0.98;
      text(s, String(i + 1).padStart(2, "0"), { x: M, y, w: 0.8, h: 0.6, fontSize: 30, bold: true, color: C.accent4, fontFace: THEME.headFontFace });
      text(s, h, { x: M + 0.95, y: y + 0.02, w: 4.6, h: 0.75, fontSize: 18, bold: true, color: C.background1 });
      text(s, d, { x: 6.25, y: y + 0.04, w: 6.48, h: 0.85, fontSize: 14, color: C.background2 });
    });
  }

  // ===== 25. Limitations =====
  {
    const s = newSlide("CONTENT", "Outlook", "Limitations and next steps",
      "Limitations: one generator and one sample per prompt; camera brightness depends on ISETCam's per-image normalisation; no spatial registration; S-CIELAB depends on the assumed viewing distance; our edits are benign rather than adversarial.\nNext steps, with the image-systems angle in mind: use ISETCam to simulate showing a watermarked image on a display and recapturing it with a camera model (the analog hole); add registration and exposure matching before computing metrics; draw several seeds per prompt to get a seed-to-seed ceiling; run a small human 2AFC study; try regeneration attacks and TrustMark's own removal network; regenerate the legacy DWT-DCT camera set.");
    const cols = [
      ["Limitations", C.accent2, I.warn, [
        "One generator and one sample per prompt: no seed-to-seed ceiling",
        "Camera exposure follows ISETCam's per-image max-XYZ normalisation",
        "Unregistered pairs: misplacement is mixed into every pixel metric",
        "S-CIELAB depends on the assumed viewing geometry (33 px/deg)",
        "Benign edits only; no adversarial or regeneration attacks"]],
      ["Next steps", C.accent1, I.flask, [
        "Display → recapture through an ISETCam camera model (the analog hole)",
        "Flow-registered and exposure-matched SSIM / S-CIELAB",
        "Several seeds per prompt; human 2AFC: “which photo is the source?”",
        "Diffusion-regeneration and removal-network attacks on each mark",
        "Regenerate the legacy DWT-DCT camera set with the clipping encoder"]],
    ];
    cols.forEach(([h, col, ic, items], i) => {
      const x = M + i * 6.2, w = 5.93;
      card(s, x, 1.85, w, 4.95);
      iconCircle(s, ic, x + 0.3, 2.1, 0.6, col);
      text(s, h, { x: x + 1.1, y: 2.2, w: w - 1.3, h: 0.45, fontSize: 22, bold: true, fontFace: THEME.headFontFace });
      text(s, items.map((t, k) => ({ text: t, options: { bullet: true, breakLine: k < items.length - 1 } })),
        { x: x + 0.35, y: 3.0, w: w - 0.7, h: 3.6, fontSize: 15, paraSpaceAfter: 10 });
    });
  }

  // ===== 26. References =====
  {
    const s = newSlide("CONTENT", "References", "References",
      "Code: the similarity-analysis branch (src/, Makefile) and the watermark branch (watermark/). This deck's extra analyses are in presentation/analysis.");
    const refs = [
      "Wang, Bovik, Sheikh & Simoncelli (2004). Image quality assessment: from error visibility to structural similarity. IEEE TIP 13(4).",
      "Zhang & Wandell (1997). A spatial extension of CIELAB for digital color-image reproduction. J. SID 5(1).",
      "Sharma, Wu & Dalal (2005). The CIEDE2000 color-difference formula. Color Res. Appl. 30(1).",
      "Zhang, Isola, Efros, Shechtman & Wang (2018). The unreasonable effectiveness of deep features as a perceptual metric. CVPR.",
      "Field (1987). Relations between the statistics of natural images and the response properties of cortical cells. JOSA A 4(12).",
      "Al-Haj (2007). Combined DWT-DCT digital image watermarking. Journal of Computer Science 3(9).",
      "Bui, Agarwal & Collomosse (2025). TrustMark: robust watermarking and watermark removal for arbitrary resolution images. ICCV.",
      "Meta FAIR. PixelSeal model card, facebookresearch/videoseal (commit f12875a).",
      "Farrell, Catrysse & Wandell (2012). Digital camera simulation. Applied Optics 51(4). ISETCam / ISET3d toolboxes.",
      "Pharr, Jakob & Humphreys (2023). Physically Based Rendering, 4th ed. (pbrt-v4); Bitterli (2016). Rendering resources.",
    ];
    text(s, refs.map((r, k) => ({ text: r, options: { bullet: { type: "number" }, breakLine: k < refs.length - 1 } })),
      { x: M, y: 1.85, w: W - 2 * M, h: 4.95, fontSize: 14, paraSpaceAfter: 7, color: C.text1 });
  }

  const out = path.join(HERE, "Real_Rendered_or_Generated.pptx");
  await pres.writeFile({ fileName: out });
  await applyTheme(out, THEME);
  console.log("wrote", out);
}

build().catch((e) => { console.error(e); process.exit(1); });

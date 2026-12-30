"use strict";
const limit = 10485760;
async function pdfRead(file, read) {
  const lib = await import("./pdf/pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = new URL(
    "./pdf/pdf.worker.min.mjs",
    location.href,
  ).href;
  const task = lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    useWasm: false,
    standardFontDataUrl: new URL("./pdf/standard_fonts/", location.href).href,
    cMapUrl: new URL("./pdf/cmaps/", location.href).href,
    cMapPacked: true,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 3)
      throw Error("Choose a PDF with three pages or fewer.");
    if (!read) return doc.numPages;
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      let text = (await page.getTextContent()).items
        .map((x) => (x.str || "") + (x.hasEOL ? "\n" : " "))
        .join("");
      if (text.trim().length < 25) {
        const v = page.getViewport({ scale: 1 }),
          viewport = page.getViewport({
            scale: Math.min(3, 2300 / Math.max(v.width, v.height)),
          });
        const c = document.createElement("canvas");
        c.width = viewport.width;
        c.height = viewport.height;
        await page.render({ canvasContext: c.getContext("2d"), viewport })
          .promise;
        text = await read(c);
      }
      pages.push(text);
      page.cleanup();
    }
    return pages.join("\n");
  } finally {
    await task.destroy();
  }
}
async function valid(f) {
  if (!f.size || f.size > limit)
    throw Error("Select a nonempty file up to 10 MB.");
  const s = String.fromCharCode(
    ...new Uint8Array(await f.slice(0, 12).arrayBuffer()),
  );
  const mime = s.startsWith("%PDF-")
    ? "application/pdf"
    : s.startsWith("\xff\xd8\xff")
      ? "image/jpeg"
      : s.startsWith("\x89PNG\r\n\x1a\n")
        ? "image/png"
        : s.startsWith("RIFF") && s.slice(8) === "WEBP"
          ? "image/webp"
          : "";
  if (!mime) throw Error("Choose a JPEG, PNG, WebP or PDF.");
  const file = new File([f], f.name, { type: mime });
  if (mime === "application/pdf") return { file, pages: await pdfRead(file) };
  const b = await createImageBitmap(file);
  const pixels = b.width * b.height;
  b.close();
  if (pixels > 50000000) throw Error("Please use a smaller image.");
  return { file, pages: 1 };
}
async function canvasFor(f, size) {
  const b = await createImageBitmap(f),
    c = document.createElement("canvas");
  const k = Math.min(1, size / Math.max(b.width, b.height));
  c.width = Math.max(1, Math.round(b.width * k));
  c.height = Math.max(1, Math.round(b.height * k));
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(b, 0, 0, c.width, c.height);
  b.close();
  return c;
}
async function pack(items, original) {
  const f = items[0].file;
  if (f.type === "application/pdf" || (original && items.length === 1))
    return f;
  const pages = [];
  for (const x of items) pages.push(await canvasFor(x.file, 2200));
  const c = document.createElement("canvas");
  c.width = Math.max(...pages.map((x) => x.width));
  c.height = pages.reduce((a, x) => a + x.height, 0);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  let y = 0;
  for (const x of pages) {
    ctx.drawImage(x, 0, y);
    y += x.height;
  }
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.92));
  if (!blob || blob.size > limit)
    throw Error("Combined file too large. Use smaller images.");
  return items.length === 1 && blob.size >= f.size
    ? f
    : new File([blob], "scan.jpg", { type: blob.type });
}
function enhance(source) {
  const c = document.createElement("canvas");
  const scale = Math.min(2.2, 3200 / Math.max(source.width, source.height));
  c.width = source.width * scale;
  c.height = source.height * scale;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, c.width, c.height);
  const im = ctx.getImageData(0, 0, c.width, c.height);
  ctx.filter = "blur(12px)";
  ctx.drawImage(source, 0, 0, c.width, c.height);
  const bg = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < im.data.length; i += 4) {
    const v = 238 + 4 * (im.data[i + 1] - bg.data[i + 1]);
    im.data[i] = im.data[i + 1] = im.data[i + 2] = v;
  }
  ctx.putImageData(im, 0, 0);
  return c;
}
async function scanPages(items, update, boost = false) {
  let worker,
    timer,
    ended = false,
    unclear = false;
  async function read(c) {
    if (!worker) {
      const base = new URL("ocr/", location.href).href;
      worker = await Tesseract.createWorker("eng", 1, {
        workerPath: base + "worker.min.js",
        corePath: base + "tesseract-core-lstm.js",
        langPath: base.slice(0, -1),
        gzip: true,
        workerBlobURL: false,
        cacheMethod: "none",
        errorHandler: () => {},
        logger: (m) => {
          if (!ended)
            update(m.status + " " + Math.round(100 * (m.progress || 0)) + "%");
        },
      });
      if (ended) {
        await worker.terminate();
        throw Error("Timeout");
      }
    }
    if (boost) await worker.setParameters({ tessedit_pageseg_mode: "11" });
    // Give small thermal print enough pixels for line segmentation.
    let input = c;
    if (!boost && c.height > c.width * 1.65 && c.width < 900) {
      const scale = Math.min(2, 3200 / c.height);
      input = document.createElement("canvas");
      input.width = Math.round(c.width * scale);
      input.height = Math.round(c.height * scale);
      const ctx = input.getContext("2d");
      ctx.filter = "contrast(150%)";
      ctx.drawImage(c, 0, 0, input.width, input.height);
      await worker.setParameters({ tessedit_pageseg_mode: "3" });
    }
    const result = (await worker.recognize(boost ? enhance(c) : input)).data;
    if (!boost && input !== c)
      await worker.setParameters({ tessedit_pageseg_mode: "6" });
    if (result.confidence < 70) unclear = true;
    return result.text;
  }
  async function run() {
    let text = "";
    for (const { file } of items) {
      if (ended) break;
      text +=
        (file.type === "application/pdf"
          ? await pdfRead(file, read)
          : await read(await canvasFor(file, 2600))) + "\n";
    }
    return { text: text.slice(0, 50000), unclear };
  }
  try {
    return await Promise.race([
      run(),
      new Promise(
        (_, reject) =>
          (timer = setTimeout(() => reject(Error("Scan timed out")), 100000)),
      ),
    ]);
  } finally {
    ended = true;
    clearTimeout(timer);
    await worker?.terminate();
  }
}
function candidates(text) {
  const t = text
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\b(invoice|bill|receipt|document) no[.,;: ]+/gi, "$1 No: ")
    .replace(/^(name|pay|total invoice value) *[;:}]+ */gim, "$1: ");
  const take = (re) => t.match(re)?.[1]?.trim().slice(0, 180) || "";
  const eway =
    /e[- ]?way\s*bill|transport(?:er| document)|vehicle details|dispatch from/i.test(
      t,
    );
  const n =
    (eway
      ? take(
          /(?:invoice|receipt) *(?:no\.?|number|#|id|:) *[:#-]? *([a-z0-9][\w.\/-]{1,48})/i,
        )
      : take(
          /(?:invoice|receipt|document|doc\.?) *(?:no\.?|number|#|id|:) *[:#-]? *([a-z0-9][\w./-]{1,48})/i,
        )) ||
    (!eway && take(/\bbill *(?:no\.?|number|#|:) *[:#-]? *([\w./-]+)/i));
  function iso(s) {
    const m = s.match(/\b(\d{1,4})[-/. ]([a-z]+|\d{1,2})[-/. ](\d{2,4})\b/i);
    if (!m) return "";
    let [, d, b, y] = m;
    if (d.length === 4) [d, y] = [y, d];
    if (y.length === 2) y = "20" + y;
    const month =
      Number(b) ||
      "jan feb mar apr may jun jul aug sep oct nov dec"
        .split(" ")
        .indexOf(b.toLowerCase().slice(0, 3)) + 1;
    const date = [y, String(month).padStart(2, "0"), d.padStart(2, "0")].join(
      "-",
    );
    return Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date)
      ? date
      : "";
  }
  const dt = take(
    /(?:invoice|bill|purchase|document|doc\.?) *(?:date|dt\.?) *[:.-]? *([^\n]{6,24})/i,
  );
  const first = t.trim().split("\n")[0];
  const compact = t.replace(/[ \t]*\n[ \t]*/g, " ");
  const takeNearby = (label, pattern) => {
    const m = t.match(new RegExp("(?:^|\\n)\\s*(?:" + label + ")\\s*[:#=.-]?\\s*([^\\n]{1,90})", "im"));
    const line = m?.[1]?.trim() || "";
    return line && pattern.test(line) ? line : "";
  };
  const money = (label) =>
    take(
      new RegExp(
        "^ *(?:" +
          label +
          ") *[:=-]? *(?:inr|rs\\.?|₹)? *([0-9][0-9,]*(?:\\.\\d{1,2})?)\\b",
        "im",
      ),
    ).replaceAll(",", "");
  const paid = money("paid amount|amount paid|total paid"),
    due = money("due amount|amount due|balance due"),
    discount = money("discount(?: amount)?"),
    gross = money("bill amount");
  // The last total in a payment table can represent only the receipts.
  const explicitTotal =
    money("final (?:bill )?(?:amount|total)|net payable|net amount|amount to pay|total due") ||
    money(
      "total invoice value|grand total|net total|total payable|amount payable|invoice total|total amount|invoice value|invoice amount",
    ) ||
    (!discount && gross) ||
    (!/^(?:payment|receipt no|paid amount|amount paid|discount amount)/im.test(
      t,
    ) &&
      money("total")) ||
    "";
  const pay = money("pay");
  const amount = explicitTotal || (!paid && !due && pay) || "";
  const conflict = !!(
    pay &&
    explicitTotal &&
    Number(pay) !== Number(explicitTotal)
  );
  const receipt =
    /\b(?:dine in|takeaway|table number|steward|covers|kots|staff contribution)\b/i.test(
      t,
    );
  const breakdown = [
    ["Before discount", discount && gross],
    ["Discount", discount],
    ["Paid", paid],
    ["Due", due],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => k + " ₹" + v);
  const refs = [
    ...new Set(
      Array.from(t.matchAll(/\bINV[ -]?\d[\w/-]*/gi), (m) =>
        m[0].toUpperCase(),
      ),
    ),
  ].slice(0, 10);
  const primary = n && /\d/.test(n) ? n : "";
  const lines = t
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const header = lines.findIndex((x) =>
    /^(?:particulars|description|item(?: name)?|product(?: name)?|service)\b.*\b(?:rate|qty|quantity|price)\b/i.test(
      x,
    ),
  );
  const start =
    header >= 0
      ? header
      : receipt
        ? lines.findIndex((x) => /^items?\b/i.test(x))
        : -1;
  const entries = [];
  if (start >= 0)
    for (const row of lines.slice(start + 1, start + 31)) {
      if (
        /^(?:sub ?total|total|bill amount|discount|tax|payment|grand total|net total|final bill|paid amount)/i.test(
          row,
        )
      )
        break;
      const match = row.match(
        /^(?:\d+[.)]? )?(.+?) +(?:₹ ?)?[\d,]+(?:\.\d+)? +[\d,]+(?:\.\d+)?(?: +[\d,]+(?:\.\d+)?)?$/,
      );
      if (match && /[a-z]/i.test(match[1])) entries.push(match[1]);
    }
  const lab = /\b(?:pathology|diagnostics|UHID)\b/i.test(t);
  const ageIndex = lines.findIndex((x) => /^age *:/i.test(x));
  let patient = "";
  if (lab && ageIndex > 0) {
    const prev = lines[ageIndex - 1];
    const line = /^booking$/i.test(prev) ? lines[ageIndex - 2] : prev;
    patient =
      line
        ?.match(/^[A-Z][a-zA-Z.'-]+(?: [A-Z][a-zA-Z.'-]*){1,5}(?= |$)/)?.[0]
        ?.replace(/ Booking$/, "") || "";
  }
  const incomplete = /\b\d{1,2}[./-]\d{1,2}[./-](?:20)?x{2,4}\b/i.test(t);
  const notes = [
    entries.length > 1 ? "Items — " + entries.join(", ") : "",
    ...breakdown,
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 2000);
  const name =
    take(
      /(?:^|\n) *(?:item|product|service|description of goods)(?: name)? *[:=-] *([^\n]+)/i,
    ) ||
    (entries.length === 1
      ? entries[0]
      : entries.length > 1
        ? (lab ? "Lab tests" : "Items") + " (" + entries.length + ")"
        : "");
  return {
    eway,
    receipt,
    conflict,
    pay,
    payFallback: !explicitTotal && !!amount,
    refs: primary ? [] : refs,
    incomplete,
    notes,
    breakdown,
    name: (name || takeNearby("item\\s*description|product\\s*details|particulars", /[a-z]{3}/i)).slice(0, 180),
    bill_number: primary || (refs.length === 1 ? refs[0] : "") || take(/(?:invoice|bill|receipt)\s*(?:#|number|no\.?|id)\s*[:#=-]?\s*([a-z0-9][a-z0-9\/-]{2,35})/i),
    purchase_date: iso(
      (eway
        ? take(/(?:invoice|purchase) *date *[:.-]? *([^\n]{6,24})/i)
        : dt) ||
        (!eway && take(/(?:^|\n) *date *[:.-]? *([^\n]+)/i)) ||
        "",
    ),
    amount: amount || money("total\\s*\\(inr\\)|grand\\s*total\\s*\\(inr\\)|amount\\s*due"),
    seller:
      take(/(?:seller|supplier|sold by|company|from|merchant|vendor|billed by)\s*[:=-]\s*([^\n]+)/i) ||
      (!eway &&
      /^[a-z][a-z &.'-]{4,70}$/i.test(first.replace(/,+$/, "")) &&
      !/invoice|bill|receipt/i.test(first)
        ? first.replace(/,+$/, "")
        : ""),
    customer_name:
      take(
        /(?:bill(?:ed)? to|customer(?: name)?|patient(?: name)?|buyer|consignee|ship to)\s*[:=-]\s*([^\n]+)/i,
      ) ||
      patient ||
      (/(?:customer|guest) details?/i.test(t) || receipt
        ? take(/^ *name *: *([^\n|]+)/im)
        : ""),
    serial_number: take(
      /(?:serial (?:no\.?|number)|s\/n) *[:#-]? *([\w./-]+)/i,
    ),
    brand: take(/\b(?:brand|make|manufacturer)\s*[:=-]\s*([^\n]+)/i),
    warranty_expiry: iso(
      take(/warranty (?:expiry|expires|valid until) *:? *([^\n]+)/i),
    ),
  };
}

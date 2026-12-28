import type { Page } from "@playwright/test";

/**
 * Contrast measured on the finished screen. The colour of each piece of text is read from the page, then the text is
 * hidden and the screen is photographed, so the background is what is really behind it: gradients, hatching and the
 * moving sign-in picture included.
 */
export interface Reading { where: string; text: string; ratio: number; colour: string; under: string }

export async function measure(page: Page, where: string): Promise<Reading[]> {
  const items = await page.evaluate(() => {
    const paint = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const rgba = (value: string) => {
      paint.clearRect(0, 0, 1, 1);
      paint.fillStyle = value;
      paint.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255];
    };
    const out: { text: string; colour: number[]; boxes: number[][] }[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const el = node.parentElement!;
      const text = node.textContent!.trim();
      if (!text || el.closest(":disabled, [aria-hidden='true'] > [data-tab], .sr-only, option, script, style")) continue;
      const style = getComputedStyle(el);
      if (style.visibility !== "visible") continue;
      // Text kept only for screen readers.
      let unseen = false;
      for (let p: Element | null = el; p; p = p.parentElement) if (getComputedStyle(p).position === "absolute" && p.clientWidth <= 1) unseen = true;
      if (unseen) continue;
      let alpha = 1;
      for (let p: Element | null = el; p; p = p.parentElement) alpha *= Number(getComputedStyle(p).opacity);
      if (alpha < 0.05) continue;
      const range = document.createRange();
      // Only the letters, not the spaces around them, which can reach under a neighbouring chip.
      const raw = node.textContent!;
      range.setStart(node, raw.length - raw.trimStart().length);
      range.setEnd(node, raw.trimEnd().length);
      const boxes = [...range.getClientRects()].filter((r) => {
        if (r.width < 2 || r.height < 6 || r.bottom > innerHeight || r.right > innerWidth || r.left < 0 || r.top < 0) return false;
        // Skip text that something else covers, wholly or in part: a page behind a side sheet or under the floating dock.
        return [1, r.width / 2, r.width - 1].every((dx) => [0.2, 0.5, 0.8].every((dy) => {
          const top = document.elementFromPoint(r.left + dx, r.top + r.height * dy);
          return !!top && (top === el || el.contains(top) || top.contains(el));
        }));
      }).map((r) => [r.left, r.top + r.height * 0.2, r.width, r.height * 0.58]);
      if (!boxes.length) continue;
      // Under the selected tab the screen shows the pill's own white copy of the label, so that is the colour to judge.
      const chosen = el.closest("[data-tab][aria-selected='true'], [data-tab][aria-current='page']");
      const pill = chosen && !el.closest(".chip") ? chosen.parentElement!.querySelector(":scope > [aria-hidden='true']") : null;
      const colour = rgba(pill ? getComputedStyle(pill).color : style.color);
      colour[3]! *= alpha;
      out.push({ text: text.slice(0, 60), colour, boxes });
    }
    return out;
  });

  const hide = await page.addStyleTag({ content: "*,*::before,*::after,::placeholder{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important;transition:none!important}" });
  const shot = (await page.screenshot()).toString("base64");
  await hide.evaluate((el) => (el as Element).remove());

  const measured = await page.evaluate(async ({ shot, items }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${shot}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(image, 0, 0);
    const lum = (c: number[]) => {
      const [r, g, b] = c.slice(0, 3).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    return items.map(({ text, colour, boxes }) => {
      const found: { ratio: number; under: number[] }[] = [];
      for (const [x, y, w, h] of boxes) {
        const data = ctx.getImageData(Math.floor(x!), Math.floor(y!), Math.max(1, Math.floor(w!)), Math.max(1, Math.floor(h!))).data;
        for (let i = 0; i < data.length; i += 4) {
          const under = [data[i]!, data[i + 1]!, data[i + 2]!];
          const over = under.map((u, k) => colour[k]! * colour[3]! + u * (1 - colour[3]!));
          const a = lum(over), b = lum(under);
          found.push({ ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), under });
        }
      }
      found.sort((p, q) => p.ratio - q.ratio);
      // The worst two in a hundred pixels are edges of boxes, not the ground the letters stand on.
      const worst = found[Math.floor(found.length * 0.02)]!;
      return { text, ratio: Math.round(worst.ratio * 100) / 100, colour: colour.map((v, k) => (k < 3 ? v : Math.round(v * 100) / 100)).join(","), under: worst.under.join(",") };
    });
  }, { shot, items });
  return measured.map((m) => ({ where, ...m }));
}

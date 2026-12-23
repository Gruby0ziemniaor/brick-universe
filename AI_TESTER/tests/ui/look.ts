/** Looks at a page the way a careful person would and lists what can be measured. */
import type { Page } from '@playwright/test';

/** problems that can be measured on the page; every entry names the element */
export const inspect = (p: Page) =>
  p.evaluate(() => {
    const out: string[] = [];
    const name = (e: Element) => {
      const t = (e.getAttribute('aria-label') || (e as HTMLElement).innerText || e.className || e.tagName)
        .toString()
        .trim()
        .replace(/\s+/g, ' ');
      return `<${e.tagName.toLowerCase()}> "${t.slice(0, 40)}"`;
    };
    const seen = (e: Element) => {
      // folded away, for example inside a closed <details>
      if (!e.checkVisibility()) return null;
      const r = e.getBoundingClientRect(),
        s = getComputedStyle(e);
      return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 ? r : null;
    };
    /** false when a scrolling list hides this point: then the element is simply scrolled away */
    const shown = (e: Element, x: number, y: number) => {
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
      for (let q = e.parentElement; q; q = q.parentElement) {
        const s = getComputedStyle(q);
        if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
        const r = q.getBoundingClientRect();
        if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
      }
      return true;
    };
    // 1. nothing sticks out of the window
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push('the page is wider than the window');
    // an open dialog lies over everything else on purpose: then only the dialog counts
    const root: Element = [...document.querySelectorAll('[role=dialog]')].pop() ?? document.body;
    const controls = [...root.querySelectorAll('button,a[href],input,select,textarea,[role=button],[role=tab],[role=radio],[role=switch]')];
    const live: [Element, DOMRect][] = [];
    for (const e of controls) {
      const r = seen(e);
      if (!r) continue;
      // 2. every control can be named by a screen reader, and so by a tester
      const label =
        e.getAttribute('aria-label') ||
        (e as HTMLElement).innerText?.trim() ||
        e.getAttribute('title') ||
        e.getAttribute('placeholder') ||
        (e as HTMLInputElement).labels?.length ||
        e.closest('label') ||
        e.getAttribute('aria-labelledby');
      if (!label) out.push(`no name: ${name(e)} ${e.outerHTML.slice(0, 80)}`);
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2;
      if (!shown(e, x, y)) continue;
      live.push([e, r]);
      // 3. the middle of a control belongs to that control, not to something lying on top of it
      const top = document.elementFromPoint(x, y);
      if (
        top &&
        !e.contains(top) &&
        !top.contains(e) &&
        !top.closest('[role=dialog],[role=menu],.toasts') &&
        !(e as HTMLInputElement).labels?.[0]?.contains(top) &&
        !e.closest('label')?.contains(top)
      )
        out.push(`covered: ${name(e)} by ${name(top)}`);
      // 4. text on a button is not cut off
      if (
        e.tagName === 'BUTTON' &&
        e.scrollWidth > e.clientWidth + 2 &&
        getComputedStyle(e).textOverflow !== 'ellipsis' &&
        getComputedStyle(e).overflowX !== 'visible'
      )
        out.push(`text cut off: ${name(e)}`);
    }
    for (const [e, r] of live) {
      // a number or word typed into a field can be read whole
      if (e.tagName === 'INPUT' && /^(text|number|search|)$/.test((e as HTMLInputElement).type) && (e as HTMLInputElement).value) {
        const s = getComputedStyle(e),
          c = document.createElement('canvas').getContext('2d')!;
        c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        const free = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
        const need = c.measureText((e as HTMLInputElement).value).width;
        if (need > free + 1 && need < 120) out.push(`value cut off: ${name(e)} shows ${Math.round(free)} of ${Math.round(need)} px`);
      }
      // a control does not stick out of the panel it is drawn on
      for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) {
        const s = getComputedStyle(q);
        if (/auto|scroll|hidden|clip/.test(s.overflowX)) break;
        if (s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.backgroundImage === 'none') continue;
        const b = q.getBoundingClientRect();
        if (r.right > b.right + 2 || r.left < b.left - 2)
          out.push(`sticks out of its panel by ${Math.round(Math.max(r.right - b.right, b.left - r.left))} px: ${name(e)}`);
        break;
      }
      // it does not lie on a neighbour that is no control, such as a colour sample
      for (const q of e.parentElement?.parentElement?.children ?? []) {
        if (q.contains(e) || q.matches('button,input,select,label') || q.childElementCount || q.closest('svg')) continue;
        const b = seen(q);
        if (!b || getComputedStyle(q).position === 'absolute') continue;
        const w = Math.min(r.right, b.right) - Math.max(r.left, b.left),
          h = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
        if (w > 3 && h > 3) out.push(`lies on its neighbour: ${name(e)} on ${name(q)} by ${Math.round(w)} px`);
      }
    }
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const [a, r] = live[i],
          [b, s] = live[j];
        if (a.contains(b) || b.contains(a)) continue;
        const w = Math.min(r.right, s.right) - Math.max(r.left, s.left),
          h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
        if (w > 3 && h > 3 && w * h > 0.2 * Math.min(r.width * r.height, s.width * s.height)) {
          // one of them may be inside a scrolled box and not really visible
          const x = Math.max(r.left, s.left) + w / 2,
            y = Math.max(r.top, s.top) + h / 2;
          const at = document.elementsFromPoint(x, y);
          if (at.includes(a) && at.includes(b)) out.push(`overlap: ${name(a)} and ${name(b)}`);
        }
      }
    // 5. pictures are loaded
    for (const i of document.images) if (seen(i) && i.complete && !i.naturalWidth) out.push(`broken picture: ${i.src.slice(-60)}`);
    // a picture stays inside its box and does not lie on the text below it
    for (const i of root.querySelectorAll('img')) {
      const r = seen(i),
        box = i.parentElement!.getBoundingClientRect();
      if (r && (r.bottom > box.bottom + 2 || r.right > box.right + 2 || r.top < box.top - 2 || r.left < box.left - 2))
        out.push(
          `picture larger than its box by ${Math.round(Math.max(r.bottom - box.bottom, r.right - box.right))} px: ${name(i.parentElement!)}`,
        );
    }
    // a line of text does not end in the middle of a word because its box is too narrow
    const lines = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (lines.nextNode()) {
      const e = lines.currentNode.parentElement!;
      if (!lines.currentNode.textContent!.trim() || !seen(e) || e.closest('svg,script,style,noscript,select')) continue;
      const range = document.createRange();
      range.selectNodeContents(lines.currentNode);
      const r = range.getBoundingClientRect();
      for (let q: Element | null = e; q && q !== document.body; q = q.parentElement) {
        const st: CSSStyleDeclaration = getComputedStyle(q);
        if (st.overflowX === 'auto' || st.overflowX === 'scroll' || (q === e && st.textOverflow === 'ellipsis')) break;
        const b = q.getBoundingClientRect();
        if ((st.overflowX === 'hidden' || st.overflowX === 'clip') && b.width > 1 && r.left < b.right && r.right > b.right + 2) {
          out.push(`text cut off: "${lines.currentNode.textContent!.trim().slice(0, 40)}"`);
          break;
        }
      }
    }
    // 6. text can be read: contrast against the nearest solid background, WCAG level AA
    const rgb = (c: string) => {
      const m = /rgba?\(([^)]+)\)/.exec(c);
      if (!m) return null;
      const v = m[1].split(/[ ,/]+/).map(Number);
      return { r: v[0], g: v[1], b: v[2], a: v[3] ?? 1 };
    };
    const lum = (c: { r: number; g: number; b: number }) =>
      [c.r, c.g, c.b]
        .map(v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    // "1 parts" is wrong, "1 part" and "21 parts" are right
    for (const m of (root as HTMLElement).innerText.matchAll(
      /(?<![\d.,])1 (parts|steps|lots|connections|points|motors|bricks|colours|joints|projects)\b/g,
    ))
      out.push(`wrong plural: "${m[0]}"`);
    // 7. a filled button can be told from the surface it lies on
    for (const [e] of live) {
      const st = getComputedStyle(e),
        c = rgb(st.backgroundColor);
      if (e.tagName !== 'BUTTON' || !c || c.a < 0.99 || parseFloat(st.borderTopWidth) > 0 || st.boxShadow !== 'none') continue;
      let q = e.parentElement;
      while (q && !((rgb(getComputedStyle(q).backgroundColor)?.a ?? 0) > 0.75) && getComputedStyle(q).backgroundImage === 'none')
        q = q.parentElement;
      const g = q && rgb(getComputedStyle(q).backgroundColor);
      if (g && g.a > 0.75 && Math.max(Math.abs(c.r - g.r), Math.abs(c.g - g.g), Math.abs(c.b - g.b)) < 5)
        out.push(`button looks like plain text: ${name(e)}`);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const done = new Set<Element>();
    const pale = new Map<string, { n: number; c: number; e: string }>();
    while (walker.nextNode()) {
      const e = walker.currentNode.parentElement!;
      if (
        !walker.currentNode.textContent!.trim() ||
        done.has(e) ||
        !seen(e) ||
        e.closest('[disabled],[aria-disabled=true],svg,script,style,noscript')
      )
        continue;
      done.add(e);
      const s = getComputedStyle(e),
        f = rgb(s.color);
      let q: Element | null = e,
        bg = null,
        dim = 1;
      while (q) {
        const st: CSSStyleDeclaration = getComputedStyle(q);
        dim *= +st.opacity;
        const c = rgb(st.backgroundColor);
        if (c && c.a > 0.75) {
          bg = c;
          break;
        }
        if (st.backgroundImage !== 'none') break; // on a picture or gradient: judged by eye
        q = q.parentElement;
      }
      if (!f || !bg || f.a < 0.99 || dim < 0.99) continue;
      const [a, b] = [lum(f), lum(bg)].sort((x, y) => y - x);
      const c = (a + 0.05) / (b + 0.05),
        big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700);
      if (c < (big ? 3 : 4.5) - 0.05) {
        const k = `${s.color} on ${getComputedStyle(q!).backgroundColor}`;
        const old = pale.get(k);
        if (old) old.n++;
        else pale.set(k, { n: 1, c, e: name(e) });
      }
    }
    const contrast: string[] = [];
    for (const [k, v] of pale) contrast.push(`hard to read, ${v.c.toFixed(1)}:1 where 4.5:1 is needed: ${k}, for example ${v.e}`);
    return { layout: [...new Set(out)], contrast };
  });

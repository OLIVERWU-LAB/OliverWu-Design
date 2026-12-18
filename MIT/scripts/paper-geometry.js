// A cut belongs to the complete backing sheet, not just its coloured child.
// Measure only on layout changes. No scroll or animation-frame polling.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const configurations = [
    [".page-panel-about", [[".index-nav", "top"], [".index-nav", "bottom"]]],
    [".work-section", [[".section-marquee", "bottom"]]],
    [".experience-section", [[".section-marquee", "bottom"]]],
    [".contact-panel", [[".site-footer", "top"]]],
    [".project-sheet", [[".project-facts", "top"], [".project-facts", "bottom"], [".project-sheet-footer", "top"]]],
  ];
  const extensionOutline = document.createElementNS(NS, "svg");
  extensionOutline.classList.add("paper-edge-extensions");
  extensionOutline.setAttribute("aria-hidden", "true");
  extensionOutline.setAttribute("preserveAspectRatio", "none");
  const extensionPath = document.createElementNS(NS, "path");
  extensionOutline.append(extensionPath);
  // Share the paper's native document-scrolling ancestor. A fixed SVG moved
  // by scroll events trails asynchronous touch scrolling on the compositor.
  // Keep document-space path coordinates; compensate the body's origin once
  // per layout pass, never per scroll frame.
  document.body.append(extensionOutline);
  // A viewport-sized outline shares the first paper's temporary moving parent.
  // The long document SVG remains stationary during entry.
  const arrivalOutline = document.createElementNS(NS, "svg");
  arrivalOutline.classList.add("home-arrival-outline");
  arrivalOutline.setAttribute("aria-hidden", "true");
  const arrivalPath = document.createElementNS(NS, "path");
  arrivalOutline.append(arrivalPath);
  let arrivalStage;
  const records = configurations.map(([selector, seams]) => {
    const sheet = document.querySelector(selector);
    if (!sheet) return null;
    const detail = selector === ".project-sheet";
    let outline;
    let holeGroup;
    if (!detail) {
      outline = document.createElementNS(NS, "svg");
      outline.classList.add("paper-edge-outline");
      outline.setAttribute("aria-hidden", "true");
      outline.setAttribute("preserveAspectRatio", "none");
      holeGroup = document.createElementNS(NS, "g");
      holeGroup.classList.add("binding-hole-outlines");
      outline.append(holeGroup);
      sheet.append(outline);
    }
    return { sheet, detail, outline, holeGroup, seams: seams.map(([sel, edge]) => ({ node: sheet.querySelector(sel), edge })).filter(item => item.node), signature: "" };
  }).filter(Boolean);
  const detailRecord = records.find(record => record.detail);
  const detailHero = document.querySelector('.project-sheet-hero');
  let frame;
  let homePull = 0;
  function cutPath({width:w, height:h, depth:d, seams}) {
    const points = [[0,0],[w,0]];
    seams.forEach(y => points.push([w,y-d],[w-d,y],[w,y+d]));
    points.push([w,h],[0,h]);
    [...seams].reverse().forEach(y => points.push([0,y+d],[d,y],[0,y-d]));
    return `polygon(${points.map(([x,y]) => `${x}px ${y}px`).join(',')})`;
  }
  function writeDetailGeometry(record, geometry) {
    record.sheet.paperGeometry = geometry;
    const {width:w, height:h, depth:d, seams} = geometry;
    record.sheet.parentElement?.style.setProperty('--project-scroll-height', `${h * geometry.scale}px`);
    const signature = JSON.stringify([w,h,d,seams]);
    if (signature === record.signature) return;
    record.signature = signature;
    record.sheet.style.setProperty('--paper-cut-path', cutPath(geometry));
    if (!record.sheet.classList.contains('paper-cut-sheet')) record.sheet.classList.add('paper-cut-sheet');
  }
  window.updateProjectPaperPull = pull => {
    if (!detailRecord?.baseGeometry || detailRecord.projectId !== detailRecord.sheet.dataset.projectId
      || detailRecord.pull === pull) return;
    detailRecord.pull = pull;
    const base = detailRecord.baseGeometry;
    writeDetailGeometry(detailRecord, {...base, height:base.height + pull, seams:base.seams.map(y => y + pull)});
    document.dispatchEvent(new CustomEvent('portfolio:paper-geometry', {detail:{detailOnly:true}}));
  };
  function measure({ sheet, seams, detail }) {
    const rect = sheet.getBoundingClientRect();
    const width = sheet.offsetWidth;
    if (!width || !rect.height || !rect.width) return null;
    const scale = rect.width / width;
    const height = rect.height / scale;
    const nav = document.querySelector(".index-nav");
    // Reference: notch depth is roughly a third of the navigation strip height.
    const depth = detail ? 18 : Math.min(18, (nav?.offsetHeight || 54) / 3);
    // Collection boundaries cut the backing sheet as well, not just the
    // coloured article. Query after rendering: these children are dynamic.
    const collectionSeams = detail && sheet.dataset.projectId === "sound-design"
      ? [...sheet.querySelectorAll(".sound-project + .sound-project")].map(node => ({ node, edge: "top" }))
      : [];
    const ys = [...seams, ...collectionSeams]
      .filter(({node}) => node.getClientRects().length && node.offsetHeight > 0)
      .map(({ node, edge }) => (node.getBoundingClientRect()[edge] - rect.top) / scale)
      .filter(y => y > depth && y < height - depth)
      .sort((a, b) => a - b)
      .filter((y, i, all) => !i || y - all[i - 1] > .8);
    const f = n => Math.round(n * 100) / 100;
    const arrivalTranslation = arrivalStage && sheet.parentElement === arrivalStage
      ? new DOMMatrix(getComputedStyle(arrivalStage).transform).m42 : 0;
    return {
      width,
      height,
      depth: f(depth),
      seams: ys.map(f),
      scale,
      homePull: detail ? 0 : homePull,
      pageLeft: rect.left + window.scrollX,
      pageRight: rect.right + window.scrollX,
      pageTop: rect.top + window.scrollY - arrivalTranslation
        + (detail ? 0 : (window.portfolioLockedHomeY || 0) - homePull),
    };
  }
  function update() {
    frame = null;
    const extensionSegments = [];
    const homepageGeometry = [];
    records.forEach(record => {
      const geometry = measure(record);
      if (!geometry) return;
      if (record.detail) {
        const pull = Number.parseFloat(detailHero?.style.getPropertyValue('--project-hero-pull')) || 0;
        record.baseGeometry = {...geometry, height:geometry.height-pull, seams:geometry.seams.map(y => y-pull)};
        record.projectId = record.sheet.dataset.projectId;
        record.pull = pull;
        writeDetailGeometry(record, geometry);
        return;
      }
      // A viewport translation never changes a detail sheet's local cuts.
      // Do not rebuild its full clip polygon while it is sliding onscreen.
      const signature = JSON.stringify(geometry);
      record.sheet.paperGeometry = geometry;
      const { width: w, height: h, depth: d, seams } = geometry;
      if (signature !== record.signature) {
        record.signature = signature;
        record.sheet.style.setProperty("--paper-cut-path", cutPath(geometry));
        record.sheet.classList.add("paper-cut-sheet");
        if (record.outline) {
          record.outline.setAttribute("viewBox", `0 0 ${w} ${h}`);

          const style = getComputedStyle(record.sheet);
          const radius = parseFloat(style.getPropertyValue("--binding-hole")) || 0;
          const pitch = parseFloat(style.getPropertyValue("--binding-pitch")) || 0;
          record.holeGroup.replaceChildren();
          if (radius > 0 && pitch > 0) {
            for (let x = pitch / 2; x < w; x += pitch) {
              const circle = document.createElementNS(NS, "circle");
              circle.classList.add("binding-hole-outline");
              circle.setAttribute("cx", x.toFixed(2));
              circle.setAttribute("cy", (radius * 3).toFixed(2));
              // The mask removes the inner half of a centred stroke. Moving the
              // ring outward leaves a full one-pixel #868686 outline on paper.
              circle.setAttribute("r", (radius + .5).toFixed(2));
              record.holeGroup.append(circle);
            }
          }
        }
      }
      if (record.outline) {
        homepageGeometry.push(geometry);
        // Only the outer top/bottom of a complete panel reaches the viewport.
        [0, h].forEach(localY => {
          const y = geometry.pageTop + localY * geometry.scale;
          extensionSegments.push(`M0 ${y.toFixed(2)} H${window.innerWidth}`);
        });
        // Preserve layout dimensions while handing the bottom boundary to SVG.
        const sheetBottom = record.sheet.getBoundingClientRect().bottom;
        record.sheet.querySelectorAll('.hero, .case-card, .experience-grid > article').forEach(node => {
          const atBottom = node.getClientRects().length > 0
            && Math.abs(node.getBoundingClientRect().bottom - sheetBottom) < 1.5;
          node.classList.toggle('paper-bottom-edge', atBottom);
        });
      }
    });
    // Positioned SVGs contribute to scrollable overflow. Use layout height,
    // not scrollHeight, so the overlay can never recursively lengthen the page.
    const documentHeight = Math.max(
      document.documentElement.offsetHeight,
      document.body.offsetHeight,
      window.innerHeight,
    );
    // A single rail on each side, with its straight segment replaced by the
    // actual notch contour. There is no vertical chord through any cutout.
    homepageGeometry.sort((a,b) => a.pageTop - b.pageTop);
    if (arrivalStage && homepageGeometry.length) {
      const g=homepageGeometry[0], parts=[];
      const top=g.pageTop-window.scrollY, bottom=top+g.height*g.scale;
      [top,bottom].forEach(y=>parts.push(`M0 ${y.toFixed(2)} H${window.innerWidth}`));
      for(const side of ['left','right']){
        const x=side==='left'?g.pageLeft:g.pageRight, inward=side==='left'?1:-1;
        let path=`M${x.toFixed(2)} ${-window.innerHeight}`;
        for(const seam of g.seams){const y=top+seam*g.scale,d=g.depth*g.scale;
          path+=` V${(y-d).toFixed(2)} L${(x+inward*d).toFixed(2)} ${y.toFixed(2)} L${x.toFixed(2)} ${(y+d).toFixed(2)}`;
        }
        parts.push(path+` V${Math.max(window.innerHeight,bottom).toFixed(2)}`);
      }
      const stageRect = arrivalStage.getBoundingClientRect();
      const translation = new DOMMatrix(getComputedStyle(arrivalStage).transform).m42;
      arrivalOutline.style.left = `${-stageRect.left}px`;
      arrivalOutline.style.top = `${translation-stageRect.top}px`;
      arrivalOutline.setAttribute('width', String(window.innerWidth));
      arrivalOutline.setAttribute('height', String(window.innerHeight));
      arrivalOutline.setAttribute('viewBox',`0 0 ${window.innerWidth} ${window.innerHeight}`);
      arrivalPath.setAttribute('d',parts.join(' '));
    }
    if (homepageGeometry.length) {
      for (const side of ['left','right']) {
        const first = homepageGeometry[0];
        const x = side === 'left' ? first.pageLeft : first.pageRight;
        const inward = side === 'left' ? 1 : -1;
        // Paint beyond both document ends, in this SAME contour. Native
        // rubber-band may be compositor-only and leave scrollY clamped at0.
        // SVG paint overflow does not change the CSS viewport/layout box.
        let path = `M${x.toFixed(2)} ${-window.innerHeight}`;
        for (const g of homepageGeometry) {
          for (const seam of g.seams) {
            const y = g.pageTop + seam * g.scale;
            const depth = g.depth * g.scale;
            path += ` V${(y-depth).toFixed(2)} L${(x+inward*depth).toFixed(2)} ${y.toFixed(2)} L${x.toFixed(2)} ${(y+depth).toFixed(2)}`;
          }
        }
        path += ` V${documentHeight + window.innerHeight}`;
        extensionSegments.push(path);
      }
    }
    const bodyRect = document.body.getBoundingClientRect();
    extensionOutline.style.left = `${-(bodyRect.left + window.scrollX)}px`;
    extensionOutline.style.top = `calc(${-(bodyRect.top + window.scrollY + (window.portfolioLockedHomeY || 0))}px + var(--home-edge-pull,0px))`;
    extensionOutline.setAttribute("viewBox", `0 0 ${window.innerWidth} ${documentHeight}`);
    extensionOutline.setAttribute("width", String(window.innerWidth));
    extensionOutline.setAttribute("height", String(documentHeight));
    extensionPath.setAttribute("d", extensionSegments.join(" "));
    document.documentElement.classList.add("has-paper-geometry");
    document.dispatchEvent(new Event("portfolio:paper-geometry"));
  }
  function queue() { if (!frame) frame = requestAnimationFrame(update); }
  const sizes = new ResizeObserver(entries => {
    // Pull frames already move the cached seams in the same frame. Avoid
    // measuring the full document again; real layout changes still update.
    if (entries.every(({target}) => target.closest('.project-sheet'))
      && Number.parseFloat(detailHero?.style.getPropertyValue('--project-hero-pull')) > 0) return;
    queue();
  });
  records.forEach(({ sheet, seams }) => {
    sizes.observe(sheet);
    seams.forEach(({node}) => sizes.observe(node));
  });
  // Loading/switching a case study and changing language alter seam positions.
  const sheet = document.querySelector(".project-sheet");
  if (sheet) new MutationObserver(queue).observe(sheet, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-project-id", "class"] });
  new MutationObserver(queue).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  window.addEventListener("resize", queue, { passive: true });
  // Browser toolbar changes do not necessarily resize the layout viewport.
  window.visualViewport?.addEventListener('resize', queue, {passive:true});
  // iOS can rubber-band its root canvas outside painted document bounds.
  // Cancel only outward edge drags; retain native interior scrolling/pinch.
  // Relative top shifts avoid promoting a many-screen document to a GPU layer.
  const coarse = matchMedia('(pointer:coarse)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let edgeTouch = null, edgeReturnTimer = 0;
  const root = document.documentElement;
  function writeHomePull(value) {
    homePull = value;
    root.style.setProperty('--home-edge-pull', `${value}px`);
  }
  function endEdgeTouch() {
    edgeTouch = null;
    if (!homePull) return;
    root.classList.add('home-edge-settling');
    writeHomePull(0);
    clearTimeout(edgeReturnTimer);
    edgeReturnTimer = setTimeout(() => { root.classList.remove('home-edge-settling'); queue(); }, reduced.matches ? 0 : 240);
  }
  document.addEventListener('touchstart', event => {
    if (!coarse.matches || event.touches.length !== 1) { endEdgeTouch(); return; }
    const t = event.touches[0];
    edgeTouch = {x:t.clientX,y:t.clientY,lastY:t.clientY,maxY:Math.max(0,root.scrollHeight-window.innerHeight)};
    clearTimeout(edgeReturnTimer);
    root.classList.remove('home-edge-settling');
    writeHomePull(0);
  }, {passive:true});
  document.addEventListener('touchmove', event => {
    if (!edgeTouch || event.touches.length !== 1) return;
    const t=event.touches[0],delta=t.clientY-edgeTouch.lastY;
    edgeTouch.lastY=t.clientY;
    const vertical=Math.abs(t.clientY-edgeTouch.y)>=Math.abs(t.clientX-edgeTouch.x);
    if (!vertical) return;
    if (document.body.classList.contains('project-open')) {
      // In-app WebKit must not hand unused detail momentum to the root page.
      if (!event.target.closest?.('.project-scroller') || window.projectRuntime?.phase !== 'idle') {
        if (event.cancelable) event.preventDefault();
      }
      return;
    }
    if (root.matches('.boot-pending,.boot-entering') || event.target.closest?.('dialog,.project-preparation')) return;
    const outward=(window.scrollY<=1 && delta>0) || (window.scrollY>=edgeTouch.maxY-1 && delta<0);
    if (!outward && !homePull) return;
    if (event.cancelable) event.preventDefault();
    if (!reduced.matches) {
      const next=homePull+delta*.28;
      writeHomePull(Math.max(-64,Math.min(64,homePull && Math.sign(next)!==Math.sign(homePull) ? 0 : next)));
    }
  }, {passive:false});
  document.addEventListener('touchend', endEdgeTouch, {passive:true});
  document.addEventListener('touchcancel', endEdgeTouch, {passive:true});
  document.fonts.ready.then(queue);
  document.fonts.addEventListener("loadingdone", queue);
  document.addEventListener('portfolio:boot-enter', () => {
    if(frame) cancelAnimationFrame(frame);
    const sheet = records[0].sheet;
    arrivalStage = document.createElement('div');
    arrivalStage.className = 'home-arrival-stage';
    sheet.before(arrivalStage);
    arrivalStage.append(sheet, arrivalOutline);
    update();
  }, {once:true});
  document.addEventListener('portfolio:boot-ready', () => {
    // Unlocking the document changes its origin. Rebase the permanent outline
    // before the first visible frame, in the same turn as removing the arrival SVG.
    if (frame) cancelAnimationFrame(frame);
    if (arrivalStage) {
      const sheet = records[0].sheet;
      arrivalStage.before(sheet);
      arrivalStage.remove();
      arrivalStage = null;
    }
    update();
  }, {once:true});
  queue();
})();

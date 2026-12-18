// Static contour shadows reuse the existing paper-geometry layout pass.
// Non-overlapping narrow SVG tiles bound the blur surface to the perimeter,
// not a full-height image/filter of the whole case study. No scroll listener,
// extra observer, timer, RAF, clones of media, or animation loop.
(() => {
  const NS='http://www.w3.org/2000/svg';
  const shell=document.querySelector('.site-shell');
  const scroller=document.querySelector('.project-scroller');
  const detailContent=document.querySelector('.project-scroll-content') || scroller;
  const sheets=[...document.querySelectorAll('.page-panel-about,.work-section,.experience-section,.contact-panel,.project-sheet')];
  const roots=new Map();
  let serial=0;
  const svgNode=(name,attributes={})=>{
    const node=document.createElementNS(NS,name);
    for(const [key,value] of Object.entries(attributes))node.setAttribute(key,String(value));
    return node;
  };
  function contour(g,sheet) {
    const {width:w,height:h,depth:d,seams}=g;
    const points=[[0,0],[w,0]];
    for(const y of seams)points.push([w,y-d],[w-d,y],[w,y+d]);
    points.push([w,h],[0,h]);
    for(const y of [...seams].reverse())points.push([0,y+d],[d,y],[0,y-d]);
    let path=points.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join(' ')+'Z';
    // Home binding holes are real holes in the backing paper, too.
    if(!sheet.classList.contains('project-sheet')) {
      const style=getComputedStyle(sheet);
      const r=parseFloat(style.getPropertyValue('--binding-hole'))||0;
      const pitch=parseFloat(style.getPropertyValue('--binding-pitch'))||0;
      if(r>0&&pitch>0)for(let x=pitch/2;x<w;x+=pitch)
        path+=` M${x-r} ${r*3} a${r} ${r} 0 1 0 ${2*r} 0 a${r} ${r} 0 1 0 ${-2*r} 0Z`;
    }
    return path;
  }
  function paint(root,g,sheet) {
    const {width:w,height:h,depth}=g;
    const dy=w*10/1696, sigma=w*7.5/1696, pad=Math.ceil(dy+sigma*4);
    const band=Math.min(h/2,depth+pad);
    const tiles=[[-pad,-pad,w+pad*2,band+pad],[-pad,h-band,w+pad*2,band+pad]];
    // Bound each filter surface, including on very long mobile case studies.
    // A narrow but document-height SVG can still exceed WebKit raster limits.
    const detail=sheet.classList.contains('project-sheet');
    const step=detail ? 1024/Math.max(g.scale,.01) : Math.max(1,h-band*2);
    for(let y=band;y<h-band;y+=step) {
      const height=Math.min(step,h-band-y);
      tiles.push([-pad,y,band+pad,height],[w-band,y,band+pad,height]);
    }
    const path=contour(g,sheet);
    const existing=[...(root.children || [])];
    const reuse=detail && existing.length>0 && existing.every(svg=>svg.paperShadowParts);
    const fragment=reuse ? null : document.createDocumentFragment();
    let index=0;
    for(const [x,y,width,height] of tiles) {
      if(!height)continue;
      const previous=existing[index++];
      if(reuse && previous) {
        const {filter,clip,ink}=previous.paperShadowParts;
        previous.setAttribute('viewBox',`${x} ${y} ${width} ${height}`);
        Object.assign(previous.style,{left:`${x*g.scale}px`,top:`${y*g.scale}px`,width:`${width*g.scale}px`,height:`${height*g.scale}px`});
        for(const [key,value] of Object.entries({x:x-pad,y:y-pad,width:width+pad*2,height:height+pad*2}))filter.setAttribute(key,String(value));
        filter.children[0].setAttribute('stdDeviation',String(sigma));
        filter.children[1].setAttribute('dy',String(dy));
        clip.setAttribute('d',`M${x} ${y}h${width}v${height}h${-width}Z ${path}`);
        ink.setAttribute('d',path);
        continue;
      }
      const id=`paper-shadow-${++serial}`;
      const svg=svgNode('svg',{'aria-hidden':'true',viewBox:`${x} ${y} ${width} ${height}`,preserveAspectRatio:'none'});
      Object.assign(svg.style,{left:`${x*g.scale}px`,top:`${y*g.scale}px`,width:`${width*g.scale}px`,height:`${height*g.scale}px`});
      const defs=svgNode('defs');
      // Paint only outside the real paper contour, never a solid interior
      // rectangle that can become exposed during native WebView overscroll.
      const clip=svgNode('clipPath',{id:`${id}-outside`,clipPathUnits:'userSpaceOnUse'});
      const outside=svgNode('path',{d:`M${x} ${y}h${width}v${height}h${-width}Z ${path}`,'clip-rule':'evenodd'});
      clip.append(outside);
      const filter=svgNode('filter',{id,filterUnits:'userSpaceOnUse',x:x-pad,y:y-pad,width:width+pad*2,height:height+pad*2,'color-interpolation-filters':'sRGB'});
      filter.append(svgNode('feGaussianBlur',{in:'SourceAlpha',stdDeviation:sigma,result:'soft'}),
        svgNode('feOffset',{in:'soft',dy,result:'offset'}),svgNode('feFlood',{'flood-color':'black','flood-opacity':.25,result:'ink'}),
        svgNode('feComposite',{in:'ink',in2:'offset',operator:'in'}));
      const ink=svgNode('path',{d:path,fill:'black','fill-rule':'evenodd',filter:`url(#${id})`});
      defs.append(filter);
      if(detail) {
        defs.append(clip);
        const group=svgNode('g',{'clip-path':`url(#${id}-outside)`});
        group.append(ink);svg.append(defs,group);
        svg.paperShadowParts={filter,clip:outside,ink};
      } else svg.append(defs,ink);
      if(reuse)root.append(svg);else fragment.append(svg);
    }
    if(reuse)for(const svg of existing.slice(index))svg.remove();
    if(!reuse)root.replaceChildren(fragment);
  }
  function sync(event) {
    if(event?.detail?.detailOnly) {
      const sheet=sheets.find(sheet=>sheet.classList.contains('project-sheet'));
      const record=roots.get(sheet), g=sheet?.paperGeometry;
      if(record && g) {
        const left=record.root.firstElementChild?.style.marginLeft || '0px';
        paint(record.root,g,sheet);
        for(const svg of record.root.children)if(!svg.style.marginLeft)svg.style.marginLeft=left;
        record.signature=JSON.stringify([g.width,g.height,g.depth,g.seams,g.scale]);
        record.root.style.height=`${g.height*g.scale}px`;
      }
      return;
    }
    // Read positions first; write afterwards, only when shared geometry changes.
    const shellRect=shell.getBoundingClientRect(), scrollerRect=scroller.getBoundingClientRect();
    const jobs=sheets.map(sheet=>{
      const g=sheet.paperGeometry;if(!g)return null;
      const detail=sheet.classList.contains('project-sheet');
      const rect=detail?sheet.getBoundingClientRect():null;
      const stage = !detail && sheet.parentElement?.classList.contains('home-arrival-stage') ? sheet.parentElement : null;
      return {sheet,g,detail,parent:detail?detailContent:stage||shell,
        left:detail?rect.left-scrollerRect.left:g.pageLeft-shellRect.left-window.scrollX-(stage?.offsetLeft||0),
        top:detail?rect.top-scrollerRect.top+scroller.scrollTop:g.pageTop-shellRect.top-window.scrollY-(window.portfolioLockedHomeY || 0)+(g.homePull || 0)-(stage?.offsetTop||0)};
    }).filter(Boolean);
    for(const {sheet,g,detail,parent,left,top} of jobs) {
      let record=roots.get(sheet);
      if(!record) {
        const root=document.createElement('div');root.className='paper-contour-shadow';root.setAttribute('aria-hidden','true');
        record={root,signature:''};roots.set(sheet,record);
      }
      const signature=JSON.stringify([g.width,g.height,g.depth,g.seams,g.scale]);
      const {root}=record;
      if(root.parentElement!==parent)parent.prepend(root);
      if(signature!==record.signature){paint(root,g,sheet);record.signature=signature;}
      // Detail root clips only at the scrollable viewport's horizontal edges
      // and document bottom: shadow never increases the case's scroll height.
      Object.assign(root.style,{left:detail?'0':`${left}px`,top:`${top}px`,height:`${g.height*g.scale}px`});
      if(detail)for(const svg of root.children)svg.style.marginLeft=`${left}px`;
      root.dataset.paper=detail?'detail':sheet.matches('.page-panel-about')?'about':sheet.matches('.contact-panel')?'contact':sheet.className.split(' ')[0];
    }
  }
  document.addEventListener('portfolio:paper-geometry',sync);
  sync();
})();

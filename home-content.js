/* V20: live content from Pages CMS-managed JSON; layout/art/animations remain V19. */
(() => {

  // Keep the golden-hour rays at original intensity; soften only their very bottom edge.
  // Attached once to the ambient light itself; no animation or layout changes.
  const ambientLight = document.querySelector('.light-ambient');
  if (ambientLight) {
    const fade = 'linear-gradient(to bottom, #000 0%, #000 86%, rgba(0,0,0,.96) 89%, rgba(0,0,0,.78) 93%, rgba(0,0,0,.32) 97%, transparent 100%)';
    ambientLight.style.setProperty('mask-image', fade, 'important');
    ambientLight.style.setProperty('-webkit-mask-image', fade, 'important');
  }


  /* V35: Keep V33 image presentation; download visible images first, then continue.
     A matching *SMALL.ext file is optional; missing previews never block the full photo. */
  function createImageLoader(){
    const style=document.createElement('style');
    style.dataset.imageLoader='v33';
    style.textContent=`
      img.cms-photo-v33 {opacity:0 !important; transition:opacity .25s ease !important;}
      img.cms-photo-v33[data-cms-image-ready="true"] {opacity:1 !important; filter:none !important;}
      .memory-photo {background-color:#e9dfcf;}
      .memory-photo:nth-child(3n) {background-color:#d6c4aa;}
      .memory-photo:nth-child(4n) {background-color:#f2e9dc;}
      .cms-photo-slot {background-color:#373032;}
      .masonry:not(.justified-gallery) .image-tile.cms-photo-slot,
      .gallery:not(.justified-gallery) button.cms-photo-slot {aspect-ratio:4 / 3; min-height:115px;}
      .masonry.justified-gallery .image-tile.cms-photo-slot,
      .gallery.justified-gallery button.cms-photo-slot {aspect-ratio:auto; min-height:0;}
      .nav-polaroid {position:relative; overflow:hidden;}
      .gallery button,.film-frame {position:relative;}
      img.cms-preview-overlay {display:block; position:absolute; top:0; left:0; width:100% !important;
        height:100% !important; object-fit:cover !important; filter:blur(6px) !important;
        opacity:0; z-index:1; pointer-events:none; transition:opacity .2s ease;}
      img.cms-preview-overlay[data-cms-preview-ready="true"] {opacity:1;}
      .memory-photo > img.cms-preview-overlay {top:9px;left:9px;width:calc(100% - 18px) !important;
        height:calc(100% - 32px) !important;}
      .nav-polaroid > img.cms-preview-overlay {top:2px;left:2px;width:calc(100% - 4px) !important;
        height:calc(100% - 8px) !important;}
      .portrait > img.cms-preview-overlay {top:10px;left:10px;width:calc(100% - 20px) !important;
        height:calc(100% - 20px) !important;}
      .sketch-photo > img.cms-preview-overlay {top:8px;left:8px;width:calc(100% - 16px) !important;
        height:calc(100% - 16px) !important;}
      @media(max-width:520px){
        .memory-photo > img.cms-preview-overlay {top:6px;left:6px;width:calc(100% - 12px) !important;
          height:calc(100% - 26px) !important;}
      }
      @media (prefers-reduced-motion:reduce) {img.cms-photo-v33{transition:none !important;}
        img.cms-preview-overlay{transition:none !important;}}
    `;
    document.head.appendChild(style);

    const waiting=new Map();
    let running=0;
    const maxParallel=3;
    let scheduled=false;
    window.addEventListener('scroll',queueDrain,{passive:true});
    window.addEventListener('resize',queueDrain,{passive:true});
    window.addEventListener('hashchange',queueDrain);

    function previewUrl(url){
      try{
        const u=new URL(url,document.baseURI);
        if(!/^https?:$/.test(u.protocol) || u.origin!==new URL(document.baseURI).origin) return '';
        const path=u.pathname;
        const last=path.lastIndexOf('/');
        let name=decodeURIComponent(path.slice(last+1));
        const match=name.match(/^(.*)(\.(?:jpe?g|png|webp|avif))$/i);
        if(!match || /SMALL$/i.test(match[1])) return '';
        u.pathname=path.slice(0,last+1)+encodeURIComponent(match[1]+'SMALL'+match[2]);
        // Reuse the user's media folder. Example: my-photo.webp -> my-photoSMALL.webp
        return u.href;
      }catch(_){return '';}
    }
    function distance(t){
      const r=t.target.getBoundingClientRect();
      const h=window.innerHeight||800;
      return r.bottom<0 ? -r.bottom : r.top>h ? r.top-h : 0;
    }
    function queueDrain(){
      if(scheduled)return;
      scheduled=true;
      requestAnimationFrame(()=>{scheduled=false;drain();});
    }
    function drain(){
      if(running>=maxParallel)return;
      // Every attached CMS photo is eligible. Visible first, then nearer first.
      // Continue in the background even when the visitor never scrolls.
      const list=[...waiting.values()].filter(t=>
        t.status==='pending'&&t.img.isConnected&&!t.target.closest('[hidden]'));
      list.sort((a,b)=>{
        const d=distance(a)-distance(b);
        return Math.abs(d)>1?d:(a.rank-b.rank)||(a.index-b.index);
      });
      for(const t of list){if(running>=maxParallel)break;begin(t);}
    }
    function begin(t){
      t.status='loading';
      running++;
      
      const img=t.img;
      const fullUrl=t.source;
      const smallUrl=previewUrl(fullUrl);
      const offscreen=distance(t)>0;
      // Load the full image ONCE, directly in its visible element.
      // The optional SMALL overlay is separate; it cannot delay the real image.
      if(smallUrl){
        const tiny=document.createElement('img');
        tiny.className='cms-preview-overlay';
        tiny.alt='';
        tiny.setAttribute('aria-hidden','true');
        tiny.decoding='async';
        tiny.fetchPriority='low';
        tiny.onload=()=>{
          if(t.cancelled || t.fullReady){tiny.remove();return;}
          if(tiny.naturalWidth>0) tiny.dataset.cmsPreviewReady='true';
        };
        tiny.onerror=()=>tiny.remove();
        img.after(tiny);
        t.tiny=tiny;
        tiny.src=smallUrl;
      }
      img.onload=()=>{
        if(t.cancelled){finish(t);return;}
        if(img.naturalWidth>0){
          t.fullReady=true;
          img.dataset.cmsImageReady='true';
          t.tiny?.remove();
          t.target.classList.remove('cms-photo-slot');
          t.onReady?.();
        }
        finish(t);
      };
      img.onerror=()=>{
        // Broken full photo: leave a flat frame or matching SMALL thumbnail.
        img.removeAttribute('src');
        finish(t);
      };
      img.loading='eager';
      img.fetchPriority=offscreen?'low':'high';
      img.src=fullUrl;
      if(img.complete && img.naturalWidth>0)img.onload();
    }
    function finish(t){
      if(t.status==='done')return;
      t.status='done';
      running=Math.max(0,running-1);
      queueDrain();
    }
    function remove(img){
      const t=waiting.get(img);
      if(t){t.cancelled=true;t.tiny?.remove();waiting.delete(img);if(t.status==='loading')finish(t);}
      img.onload=null;
      img.onerror=null;
      img.removeAttribute('src');
      img.removeAttribute('srcset');
      img.removeAttribute('data-cms-preview-ready');
      img.removeAttribute('data-cms-image-ready');
    }
    let nextIndex=0;
    function set(img,source,options={}){
      if(!img)return;
      remove(img);
      img.classList.add('cms-photo-v33');
      if(!source)return;
      const target=options.target || img.closest('.memory-photo,.nav-polaroid,.portrait,.sketch-photo,.image-tile,.film-frame,.gallery button') || img;
      const task={img,source:new URL(source,document.baseURI).href,target,onReady:options.onReady,
                  rank:options.priority==='low'?2:options.priority==='high'?0:1,
                  index:nextIndex++, status:'pending',near:false,cancelled:false,fullReady:false};
      img.dataset.cmsFullSrc=task.source;
      img.decoding='async';
      // The browser must not prefetch offscreen full-resolution images on its own.
      img.removeAttribute('loading');
      img.removeAttribute('fetchpriority');
      if(target.matches('.image-tile,.gallery button')) target.classList.add('cms-photo-slot');
      waiting.set(img,task);
      // Start scheduling after this synchronous DOM update; do not wait for scrolling.
      queueDrain();
    }
    return {set,remove};
  }
  const imageLoader=createImageLoader();

  // Preserve the physical white Polaroid frames before site.json arrives.
  document.querySelectorAll('.memory-photo').forEach(frame=>{frame.hidden=false;});


  /* V35: The CMS sequence, not CSS column balancing, chooses collage positions.
     Each column is independent; loading a photo cannot move it to another column. */
  const orderedStyle=document.createElement('style');
  orderedStyle.dataset.cmsOrderedGallery='v35';
  orderedStyle.textContent=`
    .masonry.cms-ordered-columns:not(.justified-gallery),
    .gallery.cms-ordered-columns:not(.justified-gallery) {
      display:flex !important;
      column-count:auto !important;
      columns:auto !important;
      align-items:flex-start;
      gap:17px;
    }
    .masonry.cms-ordered-columns:not(.justified-gallery) > .cms-gallery-column,
    .gallery.cms-ordered-columns:not(.justified-gallery) > .cms-gallery-column {
      min-width:0;flex:1 1 0;
      display:flex;flex-direction:column;
      gap:17px;
    }
    .masonry.cms-ordered-columns .cms-gallery-column > .image-tile,
    .gallery.cms-ordered-columns .cms-gallery-column > button {
      width:100% !important;
      margin:0 !important;
      break-inside:auto !important;
    }
    @media(max-width:920px){
      .masonry.cms-ordered-columns:not(.justified-gallery),
      .gallery.cms-ordered-columns:not(.justified-gallery){gap:12px;}
      .masonry.cms-ordered-columns > .cms-gallery-column,
      .gallery.cms-ordered-columns > .cms-gallery-column{gap:12px;}
    }
  `;
  document.head.appendChild(orderedStyle);

  /* V35: stable gallery order. Rows follow CMS order directly; loose collage
     assigns each image a fixed column in that order (1,2,3 left-to-right).
     No regrouping when a photo finishes downloading. */
  function galleryLayoutController(container, selector) {
    if(!container) return () => {};
    let mode='masonry';
    let columnCount=0;
    let pending=false;
    let widthLast=-1;

    const allItems=()=>{
      const els=[...container.querySelectorAll(selector)];
      // CMS index is assigned *before* image downloads start.
      els.forEach((el,i)=>{if(!el.hasAttribute('data-cms-order'))el.dataset.cmsOrder=String(i);});
      return els.sort((a,b)=>Number(a.dataset.cmsOrder)-Number(b.dataset.cmsOrder));
    };
    const clearSizing=()=>allItems().forEach(el=>{
      el.style.removeProperty('width');el.style.removeProperty('height');
    });
    const columnsForViewport=()=>{
      const project=container.classList.contains('gallery');
      return window.innerWidth <= (project?620:520) ? 1 :
             window.innerWidth <= (project?920:980) ? 2 : 3;
    };
    function rebuildMasonry(force=false){
      if(mode!=='masonry')return;
      const count=columnsForViewport();
      // Never run on an image load; only on CMS change / breakpoint changes.
      if(!force&&count===columnCount)return;
      columnCount=count;
      const photos=allItems();
      const cols=Array.from({length:count},()=>{
        const col=document.createElement('div');
        col.className='cms-gallery-column';
        return col;
      });
      // Each image may declare its own CMS column: 0=left, 1=center, 2=right.
      // Keep those assignments on desktop. Smaller screens collapse gracefully.
      // Unlike CSS balancing, image downloads never change column assignment.
      photos.forEach((photo,index)=>{
        const chosen=Number(photo.dataset.cmsColumn);
        const col=count===3 && photo.hasAttribute('data-cms-column') &&
                  Number.isInteger(chosen) && chosen>=0 && chosen<=2
          ? chosen : index%count;
        cols[col].append(photo);
      });
      container.classList.add('cms-ordered-columns');
      container.replaceChildren(...cols);
    }
    function layoutRows(){
      pending=false;
      if(mode!=='rows')return;
      const children=allItems();
      if(!children.length)return;
      const css=getComputedStyle(container);
      const available=container.clientWidth-(parseFloat(css.paddingLeft)||0)-(parseFloat(css.paddingRight)||0);
      if(available<1)return;
      const gap=parseFloat(css.columnGap)||16;
      const columns=window.matchMedia('(max-width: 620px)').matches?1:
                    window.matchMedia('(max-width: 920px)').matches?2:3;
      for(let start=0;start<children.length;start+=columns){
        const row=children.slice(start,start+columns);
        const ratios=row.map(el=>{
          const img=el.querySelector('img.cms-photo-v33')||el.querySelector('img:not(.cms-preview-overlay)');
          return img?.naturalWidth>0&&img?.naturalHeight>0
            ?img.naturalWidth/img.naturalHeight:4/3;
        });
        const total=ratios.reduce((s,x)=>s+x,0);
        const usable=Math.max(1,available-gap*(row.length-1)-2);
        const limit=row.length===columns?Infinity:(columns===3?540:640);
        const h=Math.min(usable/total,limit);
        row.forEach((el,n)=>{el.style.width=(h*ratios[n]).toFixed(1)+'px';el.style.height=h.toFixed(1)+'px';});
      }
    }
    function scheduleRows(){
      if(mode!=='rows'||pending)return;
      pending=true;requestAnimationFrame(layoutRows);
    }
    // Only the ordered row option recalculates its natural image ratios on load.
    container.addEventListener('load',e=>{if(e.target.tagName==='IMG')scheduleRows();},true);
    new ResizeObserver(()=>{
      const w=container.clientWidth;
      if(w!==widthLast){widthLast=w;scheduleRows();}
    }).observe(container);
    window.addEventListener('resize',()=>{
      if(mode==='masonry')rebuildMasonry();else scheduleRows();
    },{passive:true});

    return next=>{
      mode=next==='rows'?'rows':'masonry';
      columnCount=0;clearSizing();
      const photos=allItems();
      if(mode==='rows'){
        container.classList.remove('cms-ordered-columns');
        container.classList.add('justified-gallery');
        container.replaceChildren(...photos);
        scheduleRows();
      }else{
        container.classList.remove('justified-gallery');
        rebuildMasonry(true);
      }
    };
  }
  const selectStillsLayout = galleryLayoutController(document.getElementById('stills-gallery'), '.image-tile');
  const selectWorldsLayout = galleryLayoutController(document.getElementById('worlds-gallery'), '.image-tile');
  selectStillsLayout('masonry');
  selectWorldsLayout('rows');

  // The old AI-generated demo images must never be displayed, even if a legacy
  // Pages CMS field still contains one of their original default paths.
  const demoPhotos=new Set([
    'girl_autumn.webp','fantasy_ruins.webp','stills_woods.webp','world_cozy.webp',
    'friends_sunset.webp','cottage_game.webp','world_falls.webp',
    'stills_people.webp','world_minecraft.webp','orange_sunset.webp',
    'cinema_faces.webp','portrait.webp','warm_field.webp',
    'stills_tower.webp','friendship.webp','lake_sunset.webp',
    'world_mountain.webp'
  ]);
  const siteRoot = './';
  const validSlug = v => typeof v === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
  function media(path) {
    if (typeof path !== 'string' || !path.trim()) return '';
    if (/^https?:\/\//i.test(path)) return path;
    // GitHub image uploads may contain spaces, parentheses, Unicode, etc.
    // Encode each filename segment for the browser while rejecting path traversal.
    const raw = path.trim().replace(/^(\.\.\/)+/, '').replace(/^\/?(?:\.\/)?/, '');
    if (!/^(assets|videos)\//.test(raw)) return '';
    if (/^assets\/[^/]+$/.test(raw) && demoPhotos.has(raw.slice(7).toLowerCase())) return '';
    const segments = raw.split('/');
    if (segments.some(s => !s)) return '';
    const encoded = [];
    for (const segment of segments) {
      let name;
      try { name = decodeURIComponent(segment); }
      catch { name = segment; }
      if (name === '.' || name === '..' || name.includes('/') || name.includes('\\')) return '';
      encoded.push(encodeURIComponent(name));
    }
    return siteRoot + encoded.join('/');
  }
  const put = (node, text) => { if(node && text !== undefined && text !== null) node.textContent = String(text); };
  // Only Pages CMS content supplies photo URLs. The visible-first loader handles
  // loading priorities, optional SMALL previews, and missing images.
  function setCmsImage(img,source,options={}){
    imageLoader.set(img,source,options);
  }
  const visibleList = v => Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()) : [];

  async function loadJson(url) {
    const res = await fetch(url, {cache:'no-cache'});
    if (!res.ok) throw Error(`${url}: HTTP ${res.status}`);
    return res.json();
  }
  function fillWords(container, words, tag='span') {
    if (!container || !Array.isArray(words)) return;
    container.replaceChildren(...visibleList(words).map(x => {
      const item=document.createElement(tag);
      if(tag==='li') {const em=document.createElement('em');em.textContent=x;item.append(em);} else item.textContent=x;
      return item;
    }));
  }
  /* V36: In loose-collage mode, optional CMS column lists take precedence.
     The older single gallery array remains the source for Rows (and is the
     fallback for collage until the editor chooses a photo in the new lists). */
  function galleryEntries(images, columns, layout){
    const legacy=Array.isArray(images)?images.map(media).filter(Boolean):[];
    const groups=columns.map(list=>Array.isArray(list)?list.map(media).filter(Boolean):[]);
    const hasColumns=groups.some(group=>group.length);
    if(layout==='masonry' && hasColumns){
      return groups.flatMap((group,column)=>group.map(src=>({src,column})));
    }
    // Rows always uses the original ordered image list, never custom columns.
    // Loose collage also uses this list as the fallback if all columns are empty.
    return legacy.map(src=>({src,column:null}));
  }
  function drawGallery(id, images, label, columns=[[],[],[]], layout='masonry') {
    const root=document.getElementById(`${id}-gallery`);
    if (!root) return;
    const fragment=document.createDocumentFragment();
    galleryEntries(images,columns,layout).forEach(({src,column},i)=>{
      const b=document.createElement('button');
      b.type='button'; b.className='image-tile'; b.dataset.cmsOrder=String(i);
      if(column!==null) b.dataset.cmsColumn=String(column);
      b.style.setProperty('--tilt', (((i%5)-2)*.34)+'deg');
      b.setAttribute('aria-label',`View ${label.toLowerCase()} image ${i+1}`);
      const img=document.createElement('img');img.loading='lazy';img.decoding='async';img.alt=`${label} image ${i+1}`;
      setCmsImage(img,src);
      b.append(img);
      b.addEventListener('click',()=>{
        const overlay=document.getElementById('overlay');
        document.getElementById('overlay-image').src=src;
        document.getElementById('overlay-title').textContent='';
        document.getElementById('overlay-text').textContent='';
        document.getElementById('overlay-text').style.display='none';
        overlay.classList.add('open');document.body.style.overflow='hidden';
      });
      fragment.append(b);
    });
    root.replaceChildren(fragment);
  }
  // V37: Optional one-line CMS descriptions, inserted below each gallery title.
  // We create them in JS to avoid replacing the user's customized index.html.
  const galleryDescriptionStyle=document.createElement('style');
  galleryDescriptionStyle.dataset.cmsGalleryDescriptions='v37';
  galleryDescriptionStyle.textContent=`
    .image-section .cms-gallery-description {
      max-width:1320px;
      margin:-16px auto 30px;
      padding:0 30px;
      color:#cbbb9f;
      font-size:clamp(13px,1.25vw,15px);
      line-height:1.75;
      letter-spacing:.01em;
    }
    .image-section .cms-gallery-description[hidden] { display:none !important; }
    @media(max-width:760px) { .image-section .cms-gallery-description { padding:0 22px; } }
    /* Homepage Stills / Worldbuilding lightbox: show artwork only, no title underneath. */
    #overlay .popup-info { display:none !important; }
  `;
  document.head.appendChild(galleryDescriptionStyle);
  function setGalleryDescription(sectionId, value) {
    const section=document.getElementById(sectionId);
    const heading=section?.querySelector('.section-heading');
    if(!heading)return;
    let description=section.querySelector('.cms-gallery-description');
    if(!description){
      description=document.createElement('p');
      description.className='cms-gallery-description';
      description.hidden=true;
      heading.insertAdjacentElement('afterend',description);
    }
    const text=typeof value==='string'?value.trim():'';
    description.textContent=text;
    description.hidden=!text;
  }

  function applySite(site) {
    if (!site || typeof site !== 'object') return;
    put(document.querySelector('.topnav .logo'), site.site_name);
    const heading=document.querySelector('.about-copy h1');
    if (heading) {
      heading.replaceChildren(document.createTextNode(`${site.about_heading_prefix || "Hi, I'm"} `));
      const em=document.createElement('em');em.textContent=site.about_heading_highlight || 'Anaelle.';heading.append(em);
    }
    if (Array.isArray(site.about_paragraphs)) {
      document.querySelectorAll('.about-copy > p').forEach(p=>p.remove());
      const tags=document.querySelector('.about-copy .tiny-tags');
      visibleList(site.about_paragraphs).forEach(v=>{const p=document.createElement('p');p.textContent=v;tags?.before(p)});
    }
    const portrait=media(site.portrait);
    setCmsImage(document.querySelector('.about .portrait img'), portrait, {priority:'normal'});
    fillWords(document.querySelector('.tiny-tags'), site.creative_fields);
    fillWords(document.querySelector('.tools-list'), site.tools, 'li');
    put(document.querySelector('.contact-kicker'), site.contact_kicker);
    const contactTitle=document.querySelector('.footer h2');
    if (contactTitle) {
      contactTitle.replaceChildren(document.createTextNode(`${site.contact_heading_prefix||"Let's make"} `));
      const em=document.createElement('em');em.textContent=site.contact_heading_highlight||'something new.';contactTitle.append(em);
    }
    put(document.querySelector('.footer > p'), site.contact_text);
    const email=document.querySelector('.email-link');
    if (email) {
      const address=String(site.contact_email || '').trim();
      email.hidden=!address;
      email.href=`mailto:${address}?subject=${encodeURIComponent("Let's make something new")}`;
      put(email.querySelector('span'),address);
    }
    for(const [field,id] of [['nav_about_image','about'],['nav_projects_image','projects'],['nav_stills_image','stills'],['nav_worlds_image','worlds']]) {
      const source=media(site[field]);
      const img=document.querySelector(`.nav-link[data-memory="${id}"] img`);
      setCmsImage(img, source, {priority:'low'});
    }
    if (Array.isArray(site.memories)) {
      const photos=[...document.querySelectorAll('.memory-photo')];
      const sources=site.memories.slice(0,photos.length).map(media);
      photos.forEach((el,i)=>{
        const src=sources[i];
        // Show the white Polaroid frame immediately. No hidden frame = no lazy-load deadlock.
        el.hidden=!src;
        const img=el.querySelector('img');
        setCmsImage(img,src,{priority:i<3?'high':'normal'});
      });
    } else {
      document.querySelectorAll('.memory-photo').forEach(el=>{
        el.hidden=true;
        setCmsImage(el.querySelector('img'),null);
      });
    }
    setGalleryDescription('stills',site.stills_description);
    setGalleryDescription('worlds',site.worlds_description);
    // The default remains the previous CMS behavior until custom columns are filled.
    const stillsLayout=site.stills_layout === 'rows' ? 'rows' : 'masonry';
    const worldsLayout=site.worlds_layout === 'masonry' ? 'masonry' : 'rows';
    drawGallery('stills',site.stills,'Stills',
      [site.stills_left,site.stills_center,site.stills_right],stillsLayout);
    drawGallery('worlds',site.worlds,'Worldbuilding',
      [site.worlds_left,site.worlds_center,site.worlds_right],worldsLayout);
    selectStillsLayout(stillsLayout);
    selectWorldsLayout(worldsLayout);
    // Browser title comes from <title> in index.html; don't overwrite it here.
    document.documentElement.classList.add('cms-site-ready');
  }
  function applyProjects(projects) {
    if(!Array.isArray(projects)) return;
    const parent=document.querySelector('.journal-list');
    if(!parent) return;
    const old=[...parent.querySelectorAll('.journal-entry')];
    const bySlug=new Map(old.map(node=>[node.id.replace(/^journal-/,''),node]));
    const sample=document.getElementById('journal-entry-template')?.content.querySelector('.journal-entry');
    const fragment=document.createDocumentFragment();
    const knownPaths=new Set(['trust-the-plan','between-the-trees','a-place-to-return-to','dragon-forest-scene','last-summer-tape','lantern-paths']);
    let count=0;
    for(const p of projects) {
      if(!p || !validSlug(p.slug) || !p.title) continue;
      const link=bySlug.get(p.slug) || sample?.cloneNode(true);
      if(!link) continue;
      link.id=`journal-${p.slug}`;
      link.href=knownPaths.has(p.slug) ? `projects/${p.slug}.html` : `projects/project.html?slug=${encodeURIComponent(p.slug)}`;
      link.dataset.kind=p.type||'Project';
      link.dataset.name=p.title;
      link.dataset.description=p.summary||'';
      const thumbnail=media(p.image);
      if(thumbnail) link.dataset.image=thumbnail; else delete link.dataset.image;
      setCmsImage(link.querySelector('.sketch-photo img'), thumbnail);
      put(link.querySelector('.entry-type'),p.type||'Project');
      put(link.querySelector('.entry-copy h3'),p.title);
      put(link.querySelector('.entry-copy p'),p.summary||p.subtitle||'');
      link.querySelector('.sketch-photo img').alt=`${p.title} thumbnail`;
      link.querySelector('.sketch-photo').style.setProperty('--tilt',`${(count%2 ? .6 : -.6)}deg`);
      fragment.append(link);
      count++;
    }
    parent.replaceChildren(fragment);
    document.documentElement.classList.add('cms-projects-ready');
    // Maintain correct bookmark geometry if number of projects changes.
    // Layout observers in the original homepage update it automatically.
    if(window.location.hash.startsWith('#journal-')) {
      requestAnimationFrame(()=>{
        const el=document.getElementById(decodeURIComponent(location.hash.substring(1)));
        el?.scrollIntoView({block:'center',behavior:'instant'});
      });
    }
  }
  loadJson('content/site.json').then(applySite).catch(err=>{
    console.warn('Site content unavailable; leaving photos empty:',err);
    document.documentElement.classList.add('cms-site-ready');
  });
  loadJson('content/projects.json').then(applyProjects).catch(err=>{
    console.warn('Project content unavailable; journal stays empty:',err);
    document.documentElement.classList.add('cms-projects-ready');
  });
})();

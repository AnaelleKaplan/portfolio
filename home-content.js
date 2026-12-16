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


  /* V34: load all CMS photos continuously, nearest to the viewport first.
     Fixed gallery slots prevent reshuffling as individual photos finish loading.
     The aspect ratios learned from real photos are remembered for later visits. */
  function createImageLoader(){
    const style=document.createElement('style');
    style.dataset.imageLoader='v34';
    style.textContent=`
      img.cms-photo-v34 {opacity:0 !important;transition:opacity .24s ease !important;}
      img.cms-photo-v34[data-cms-image-ready="true"] {opacity:1 !important;filter:none !important;}
      .memory-photo {background-color:#e9dfcf;}
      .memory-photo:nth-child(3n) {background-color:#d6c4aa;}
      .memory-photo:nth-child(4n) {background-color:#f2e9dc;}
      .cms-photo-slot {background-color:#373032;}
      .nav-polaroid {position:relative;overflow:hidden;}
      .gallery button,.film-frame {position:relative;}
      /* Stable tile dimensions: never change when the real image finishes. */
      .masonry:not(.justified-gallery) .image-tile.cms-stable-tile,
      .gallery:not(.justified-gallery) button.cms-stable-tile {
        position:relative;aspect-ratio:var(--cms-photo-ratio,4 / 3) !important;
        height:auto !important;min-height:0 !important;overflow:hidden;
      }
      .masonry.justified-gallery .image-tile.cms-stable-tile,
      .gallery.justified-gallery button.cms-stable-tile {position:relative;aspect-ratio:auto !important;overflow:hidden;}
      .masonry .image-tile.cms-stable-tile > img.cms-photo-v34,
      .gallery button.cms-stable-tile > img.cms-photo-v34 {
        display:block;position:absolute !important;inset:0 !important;
        width:100% !important;height:100% !important;object-fit:contain !important;
        max-width:none !important;max-height:none !important;
      }
      img.cms-preview-overlay {display:block;position:absolute;top:0;left:0;width:100% !important;
        height:100% !important;object-fit:cover !important;filter:blur(6px) !important;
        opacity:0;z-index:1;pointer-events:none;transition:opacity .2s ease;}
      img.cms-preview-overlay[data-cms-preview-ready="true"] {opacity:1;}
      .memory-photo > img.cms-preview-overlay {top:9px;left:9px;width:calc(100% - 18px) !important;
        height:calc(100% - 32px) !important;}
      .nav-polaroid > img.cms-preview-overlay {top:2px;left:2px;width:calc(100% - 4px) !important;
        height:calc(100% - 8px) !important;}
      .portrait > img.cms-preview-overlay {top:10px;left:10px;width:calc(100% - 20px) !important;
        height:calc(100% - 20px) !important;}
      .sketch-photo > img.cms-preview-overlay {top:8px;left:8px;width:calc(100% - 16px) !important;
        height:calc(100% - 16px) !important;}
      @media(max-width:520px){.memory-photo > img.cms-preview-overlay {top:6px;left:6px;
        width:calc(100% - 12px) !important;height:calc(100% - 26px) !important;}}
      @media(prefers-reduced-motion:reduce){img.cms-photo-v34,img.cms-preview-overlay{transition:none !important;}}
    `;
    document.head.appendChild(style);

    const tasks=new Map();
    let running=0;
    let scheduled=false;
    let nextIndex=0;
    const maxParallel=4;
    const cachedRatios=Object.create(null);
    const storageKey='anaelle-portfolio-image-ratios-v34';
    try {
      const read=JSON.parse(localStorage.getItem(storageKey)||'{}');
      if(read && typeof read==='object') Object.assign(cachedRatios,read);
    } catch(_) {/* Storage is optional: the website works in private mode too. */}
    let saveTimer=0;
    function recordRatio(url,width,height){
      const ratio=width/height;
      if(!Number.isFinite(ratio) || ratio<.3 || ratio>5) return;
      cachedRatios[url]=Number(ratio.toFixed(5));
      // Save after a batch, rather than writing to storage for every image.
      clearTimeout(saveTimer);
      saveTimer=setTimeout(()=>{
        try{
          const keys=Object.keys(cachedRatios).slice(-350);
          const compact=Object.fromEntries(keys.map(key=>[key,cachedRatios[key]]));
          localStorage.setItem(storageKey,JSON.stringify(compact));
        }catch(_){}
      },350);
    }
    const starterShapes=[1.45,.90,1.3,1.7,1.07,.82,1.5,1.18,1.8,.95,1.35,1.1];
    function photoRatio(url,index){
      const cached=Number(cachedRatios[url]);
      return Number.isFinite(cached)&&cached>=.3&&cached<=5
        ? cached : starterShapes[index%starterShapes.length];
    }
    function previewUrl(url){
      try {
        const u=new URL(url,document.baseURI);
        if(!/^https?:$/.test(u.protocol)||u.origin!==new URL(document.baseURI).origin)return '';
        const path=u.pathname;
        const slash=path.lastIndexOf('/');
        const name=decodeURIComponent(path.slice(slash+1));
        const m=name.match(/^(.*)(\.(?:jpe?g|png|webp|avif))$/i);
        if(!m||/SMALL$/i.test(m[1]))return '';
        u.pathname=path.slice(0,slash+1)+encodeURIComponent(m[1]+'SMALL'+m[2]);
        return u.href;
      }catch(_){return '';}
    }
    function distance(t){
      if(!t.target.isConnected||t.target.closest('[hidden]'))return Infinity;
      const r=t.target.getBoundingClientRect();
      const h=window.innerHeight||800;
      // 0 = visible now; otherwise pixels from the nearest viewport edge.
      return r.bottom<0 ? -r.bottom : r.top>h ? r.top-h : 0;
    }
    function queueDrain(){
      if(scheduled)return;
      scheduled=true;
      requestAnimationFrame(()=>{scheduled=false;drain();});
    }
    function drain(){
      if(running>=maxParallel)return;
      // Important: NO IntersectionObserver gate here. Every image is queued,
      // including photos below the fold, and the queue drains to completion.
      const pending=[...tasks.values()].filter(t=>t.status==='pending'&&t.img.isConnected&&Number.isFinite(distance(t)));
      pending.sort((a,b)=>{
        const d=distance(a)-distance(b);
        return Math.abs(d)>1 ? d : (a.rank-b.rank)||(a.index-b.index);
      });
      for(const t of pending){
        if(running>=maxParallel)break;
        begin(t);
      }
    }
    window.addEventListener('scroll',queueDrain,{passive:true});
    window.addEventListener('resize',queueDrain,{passive:true});
    window.addEventListener('hashchange',queueDrain);
    window.addEventListener('load',queueDrain);

    function begin(t){
      if(t.status!=='pending')return;
      t.status='loading';running++;
      const img=t.img;
      const fullUrl=t.source;
      const offscreen=distance(t)>0;
      const smallUrl=previewUrl(fullUrl);
      // Preview only for the nearby region. Offscreen originals still download
      // in order, without a second SMALL request competing for bandwidth.
      if(smallUrl&&distance(t)<(window.innerHeight||800)*1.5){
        const tiny=document.createElement('img');
        tiny.className='cms-preview-overlay';tiny.alt='';
        tiny.setAttribute('aria-hidden','true');tiny.decoding='async';tiny.fetchPriority='low';
        tiny.onload=()=>{
          if(t.cancelled||t.fullReady){tiny.remove();return;}
          if(tiny.naturalWidth>0){
            recordRatio(fullUrl,tiny.naturalWidth,tiny.naturalHeight);
            tiny.dataset.cmsPreviewReady='true';
          }
        };
        tiny.onerror=()=>tiny.remove();
        img.after(tiny);t.tiny=tiny;
        tiny.src=smallUrl;
      }
      img.onload=()=>{
        if(t.cancelled||t.status==='done')return;
        if(img.naturalWidth>0){
          recordRatio(fullUrl,img.naturalWidth,img.naturalHeight);
          t.fullReady=true;
          img.dataset.cmsImageReady='true';
          if(t.tiny){
            t.tiny.style.opacity='0';
            const overlay=t.tiny;
            setTimeout(()=>overlay.remove(),250);
            t.tiny=null;
          }
          t.target.classList.remove('cms-photo-slot');
          t.onReady?.();
        }
        finish(t);
      };
      img.onerror=()=>{
        if(t.cancelled||t.status==='done')return;
        img.onload=null;img.onerror=null;
        img.removeAttribute('src'); // The reserved slot stays in place.
        finish(t);
      };
      img.loading='eager';
      img.fetchPriority=offscreen?'low':'high';
      img.src=fullUrl;  // Original fetched once; no preload duplicate.
      if(img.complete&&img.naturalWidth>0)img.onload();
    }
    function finish(t){
      if(t.status==='done')return;
      t.status='done';running=Math.max(0,running-1);
      queueDrain(); // Continue through ALL remaining photos in distance order.
    }
    function remove(img){
      const t=tasks.get(img);
      if(t){t.cancelled=true;t.tiny?.remove();tasks.delete(img);if(t.status==='loading')finish(t);}
      img.onload=null;img.onerror=null;
      img.removeAttribute('src');img.removeAttribute('srcset');
      img.removeAttribute('data-cms-image-ready');
    }
    function set(img,source,options={}){
      if(!img)return;
      remove(img);
      img.classList.add('cms-photo-v34');
      if(!source)return;
      const target=options.target||img.closest('.memory-photo,.nav-polaroid,.portrait,.sketch-photo,.image-tile,.film-frame,.gallery button')||img;
      const url=new URL(source,document.baseURI).href;
      if(target.matches('.image-tile,button[data-lightbox]')){
        // Freeze this element's size BEFORE any image loads. The actual aspect
        // ratio is recorded for the next visit, not applied mid-scroll.
        const ratio=photoRatio(url,options.shapeIndex||0);
        target.dataset.cmsRatio=String(ratio);
        target.style.setProperty('--cms-photo-ratio',String(ratio));
        target.classList.add('cms-stable-tile','cms-photo-slot');
      }
      const t={img,source:url,target,onReady:options.onReady,
        rank:options.priority==='high'?0:options.priority==='low'?2:1,
        index:nextIndex++,status:'pending',cancelled:false,fullReady:false,tiny:null};
      img.dataset.cmsFullSrc=url;
      img.decoding='async';
      img.removeAttribute('loading');img.removeAttribute('fetchpriority');
      tasks.set(img,t);
      queueDrain();
    }
    return {set,remove};
  }
  const imageLoader=createImageLoader();

  // Preserve the physical white Polaroid frames before site.json arrives.
  document.querySelectorAll('.memory-photo').forEach(frame=>{frame.hidden=false;});

  /* V24: independent gallery layout choices from Pages CMS. */
  function galleryLayoutController(container, selector) {
    if (!container) return () => {};
    let mode = 'masonry';
    let pending = false;
    let widthLast = -1;
    const items = () => [...container.children].filter(el => el.matches(selector));
    const clearSizing = () => items().forEach(item => {
      item.style.removeProperty('width');
      item.style.removeProperty('height');
    });
    function layout() {
      pending = false;
      if (mode !== 'rows') return;
      const children = items();
      if (!children.length) return;
      const css = getComputedStyle(container);
      const available = container.clientWidth - (parseFloat(css.paddingLeft) || 0) - (parseFloat(css.paddingRight) || 0);
      if (available < 1) return;
      const gap = parseFloat(css.columnGap) || 16;
      const columns = window.matchMedia('(max-width: 620px)').matches ? 1 :
                      window.matchMedia('(max-width: 920px)').matches ? 2 : 3;
      for (let start = 0; start < children.length; start += columns) {
        const row = children.slice(start, start + columns);
        const ratios = row.map(item => {
          const ratio = Number(item.dataset.cmsRatio);
          return Number.isFinite(ratio) && ratio > 0 ? ratio : 4 / 3;
        });
        const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
        const usable = Math.max(1, available - gap * (row.length - 1) - 2);
        // Don't let an incomplete last row become enormous.
        const limit = row.length === columns ? Infinity : (columns === 3 ? 540 : 640);
        const h = Math.min(usable / total, limit);
        row.forEach((item, n) => {
          item.style.width = (h * ratios[n]).toFixed(1) + 'px';
          item.style.height = h.toFixed(1) + 'px';
        });
      }
    }
    function schedule() {
      if (pending || mode !== 'rows') return;
      pending = true;
      requestAnimationFrame(layout);
    }
    // Do not relayout when a photo loads: its tile geometry is already frozen.
    new MutationObserver(schedule).observe(container, {childList: true});
    new ResizeObserver(() => {
      const w = container.clientWidth;
      if (w !== widthLast) { widthLast = w; schedule(); }
    }).observe(container);
    window.addEventListener('resize', schedule, {passive: true});
    return next => {
      const selected = next === 'rows' ? 'rows' : 'masonry';
      mode = selected;
      container.classList.toggle('justified-gallery', selected === 'rows');
      clearSizing();
      if (selected === 'rows') schedule();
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
  // Only Pages CMS content supplies photo URLs. The V34 image loader handles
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
  function drawGallery(id, images, label) {
    if (!Array.isArray(images)) return;
    const root=document.getElementById(`${id}-gallery`);
    if (!root) return;
    const fragment=document.createDocumentFragment();
    images.map(media).filter(Boolean).forEach((src,i)=>{
      const b=document.createElement('button');
      b.type='button'; b.className='image-tile';
      b.style.setProperty('--tilt', (((i%5)-2)*.34)+'deg');
      b.setAttribute('aria-label',`View ${label.toLowerCase()} image ${i+1}`);
      const img=document.createElement('img');img.loading='lazy';img.decoding='async';img.alt=`${label} image ${i+1}`;
      setCmsImage(img,src,{shapeIndex:i,target:b});
      b.append(img);
      b.addEventListener('click',()=>{
        const overlay=document.getElementById('overlay');
        document.getElementById('overlay-image').src=src;
        document.getElementById('overlay-title').textContent=label;
        document.getElementById('overlay-text').textContent='';
        document.getElementById('overlay-text').style.display='none';
        overlay.classList.add('open');document.body.style.overflow='hidden';
      });
      fragment.append(b);
    });
    root.replaceChildren(fragment);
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
    drawGallery('stills',site.stills,'Stills');
    drawGallery('worlds',site.worlds,'Worldbuilding');
    // Defaults protect existing content/sites until these fields are saved in Pages CMS.
    selectStillsLayout(site.stills_layout === 'rows' ? 'rows' : 'masonry');
    selectWorldsLayout(site.worlds_layout === 'masonry' ? 'masonry' : 'rows');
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

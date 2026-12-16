/* V20: the same Pages CMS JSON updates all individual HTML project pages. */
(() => {

  // Use original-strength rays with a soft edge built into the image; do not fade the beams twice.
  // Overrides any earlier project.css background rule without replacing gallery styles.
  if (!document.querySelector('style[data-rays-fix="v27"]')) {
    const raysStyle = document.createElement('style');
    raysStyle.dataset.raysFix = 'v27';
    raysStyle.textContent = `.light-layer::before {
      background-image: url('../assets/light_rays_feathered_v27.webp') !important;
      background-size: cover !important;
      background-position: 68% top !important;
      -webkit-mask-image: none !important;
      mask-image: none !important;
    }`;
    document.head.appendChild(raysStyle);
  }


  // The poster uses its natural aspect ratio when no playable video exists.
  if (!document.querySelector('style[data-project-poster="v29"]')) {
    const style=document.createElement('style');
    style.dataset.projectPoster='v29';
    style.textContent = `.film-frame.cms-poster-only {aspect-ratio:auto;background:transparent;}
      .film-frame.cms-poster-only img.cms-project-poster {display:block;width:100%;height:auto;object-fit:contain;}
      .film-frame[hidden],.video-caption[hidden] {display:none!important;}`;
    document.head.appendChild(style);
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
  const selectProjectLayout = galleryLayoutController(document.querySelector('.gallery'), 'button');
  selectProjectLayout('rows');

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
  const root=document.body;
  const slug=root.dataset.projectSlug || new URLSearchParams(location.search).get('slug');
  if (!slug) return;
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
    return '../' + encoded.join('/');
  }
  const put=(el,value)=>{if(el&&value!==undefined&&value!==null)el.textContent=String(value)};
  function embedUrl(url){
    if(!url) return null;
    try{
      const u=new URL(url);
      if(u.protocol!=='https:')return null;
      const host=u.hostname.toLowerCase().replace(/^www\./,'');
      let id='';
      if(host==='youtu.be')id=u.pathname.slice(1).split('/')[0];
      if(host==='youtube.com'||host==='m.youtube.com') {
        id=u.searchParams.get('v')||'';
        if(!id && u.pathname.startsWith('/shorts/')) id=u.pathname.split('/')[2]||'';
        if(!id && u.pathname.startsWith('/embed/')) id=u.pathname.split('/')[2]||'';
      }
      if(/^[a-zA-Z0-9_-]{11}$/.test(id))return `https://www.youtube-nocookie.com/embed/${id}`;
      if(host==='vimeo.com'||host==='player.vimeo.com') {
        const match=u.pathname.match(/\/(?:video\/)?(\d+)/);
        if(match)return `https://player.vimeo.com/video/${match[1]}`;
      }
      if(host==='drive.google.com') {
        // Supports Drive /file/d/FILE_ID/view and /preview links.
        const match=u.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/);
        const fileId=match?.[1] || (u.pathname==='/open' ? u.searchParams.get('id') : null);
        if(fileId && /^[a-zA-Z0-9_-]+$/.test(fileId))
          return `https://drive.google.com/file/d/${fileId}/preview`;
      }
    }catch(_error){ /* Invalid external URL: ignore instead of embedding */ }
    return null;
  }
  function apply(projects){
    const project=Array.isArray(projects)?projects.find(p=>p.slug===slug):null;
    if(!project){
      if(!root.dataset.projectSlug) {
        document.querySelector('.heading h1').textContent='Project not found';
        document.querySelector('.subtitle').textContent='Return to the journal to explore the projects.';
      }
      return;
    }
    document.title=`${project.title} | Anaelle Kaplan`;
    const back=`../index.html#journal-${project.slug}`;
    document.querySelectorAll('a.back, .more a, .topnav .logo, .topnav-links a:first-child').forEach(a=>a.href=back);
    const category=document.querySelector('.heading .category');
    if(category)category.textContent=[project.type,project.tag].filter(Boolean).join(' · ');
    put(document.querySelector('.heading h1'),project.title);
    put(document.querySelector('.heading .subtitle'),project.subtitle);
    const paragraphs=document.querySelector('.description');
    if(paragraphs && Array.isArray(project.description)){
      paragraphs.replaceChildren(...project.description.filter(x=>typeof x==='string'&&x.trim()).map(x=>{
        const p=document.createElement('p');p.textContent=x;return p;
      }));
    }
    const notes=document.querySelector('.notes');
    const detailLines=notes?.querySelectorAll(':scope > p');
    if(detailLines?.[0])detailLines[0].replaceChildren(Object.assign(document.createElement('b'),{textContent:'Type'}),document.createTextNode(` — ${project.type||'Project'}`));
    if(detailLines?.[1])detailLines[1].replaceChildren(Object.assign(document.createElement('b'),{textContent:'Focus'}),document.createTextNode(` — ${project.tag||'—'}`));
    const external=notes?.querySelector('.external-link');
    const externalHeading=external?.previousElementSibling;
    const note=notes?.querySelector('.example-note');
    const dest=project.external_url;
    let validExternal='';
    if(typeof dest==='string'&&dest.trim()){
      try{const u=new URL(dest);if(['https:','http:'].includes(u.protocol))validExternal=u.href}catch(_e){}
    }
    if(external){
      external.hidden=!validExternal; // hide generic YouTube/itch homepages until real URL supplied
      if(validExternal){
        external.href=validExternal;
        // Keep the existing external arrow icon while replacing visible text.
        external.firstChild.nodeValue=(project.external_label||'View project')+' ';
      }
    }
    if(externalHeading)externalHeading.hidden=!validExternal;
    if(note){note.hidden=!validExternal||!project.external_note;put(note,project.external_note||'');}

    const frame=document.querySelector('.film-frame');
    const caption=document.querySelector('.video-caption');
    const poster=media(project.image);
    const embed=embedUrl(project.embed_url);
    const videoPath=media(project.video);
    if(frame) {
      frame.hidden=false;
      frame.classList.remove('cms-poster-only');
      if(embed){
        const iframe=document.createElement('iframe');
        iframe.src=embed; iframe.title=`${project.title} video`;iframe.loading='lazy';
        iframe.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
        iframe.allowFullscreen=true;
        frame.replaceChildren(iframe);
      } else if(videoPath){
        const video=document.createElement('video');
        video.controls=true;video.playsInline=true;video.preload='metadata';
        if(poster) video.poster=poster;
        video.setAttribute('aria-label',`${project.title} video`);
        const source=document.createElement('source');
        source.src=videoPath;
        source.type=videoPath.toLowerCase().split('?')[0].endsWith('.webm')?'video/webm':'video/mp4';
        video.append(source);
        frame.replaceChildren(video);
        video.load();
      } else if(poster) {
        // Without a video, the project image itself is the hero. No trailer placeholder.
        const image=document.createElement('img');
        image.alt=`${project.title} project image`;
        image.className='cms-project-poster';
        frame.classList.add('cms-poster-only');
        frame.replaceChildren(image);
        imageLoader.set(image,poster,{priority:'high',target:frame});
      } else {
        frame.replaceChildren();
        frame.hidden=true; // No poster or video: omit the whole media area.
      }
      frame.classList.add('cms-media-ready');
    }
    if(caption){
      // A still photograph does not need a misleading 'PROJECT VIDEO' label.
      const hasVideo=Boolean(embed||videoPath);
      caption.hidden=!hasVideo;
      if(hasVideo){
        const children=caption.querySelectorAll('span');
        if(children[0])put(children[0],embed?'WATCH VIDEO':'PROJECT VIDEO');
        if(children[1])put(children[1],project.video_caption || '');
      }
      caption.classList.add('cms-media-ready');
    }
    const gallery=document.querySelector('.gallery');
    if(gallery && Array.isArray(project.gallery)){
      const fragment=document.createDocumentFragment();
      project.gallery.map(media).filter(Boolean).forEach((src,i)=>{
        const b=document.createElement('button');b.type='button';b.dataset.lightbox='';
        b.setAttribute('aria-label',`Expand image ${i+1}`);
        const img=document.createElement('img');img.alt=`${project.title} image ${i+1}`;
        img.loading='lazy';img.decoding='async';b.append(img);fragment.append(b);
        imageLoader.set(img,src,{target:b,shapeIndex:i});
        b.addEventListener('click',()=>{
          // project.js opens the lightbox; use original quality even if SMALL is still showing.
          requestAnimationFrame(()=>{
            const enlarged=document.querySelector('.viewer img');
            if(enlarged && document.querySelector('.viewer.open')) enlarged.src=src;
          });
        });
      });
      gallery.replaceChildren(fragment);
      // Every project may independently choose its layout in Pages CMS.
      selectProjectLayout(project.gallery_layout === 'masonry' ? 'masonry' : 'rows');
    }
    document.querySelector('.heading')?.classList.add('cms-project-ready');
    document.querySelector('.info-row')?.classList.add('cms-project-ready');
    document.querySelector('.gallery')?.classList.add('cms-gallery-ready');
  }
  fetch('../content/site.json',{cache:'no-cache'}).then(res=>res.ok?res.json():null).then(site=>{
    if(site && site.site_name){
      put(document.querySelector('.topnav .logo'),site.site_name);
      put(document.querySelector('.footer'),`${site.site_name} · A collection of stories & worlds`);
    }
  }).catch(()=>{});
  fetch('../content/projects.json',{cache:'no-cache'})
    .then(res=>{if(!res.ok)throw Error('Projects not found');return res.json()})
    .then(apply)
    .catch(err=>{
      console.warn('Unable to load project details:',err);
      put(document.querySelector('.heading h1'),'Project temporarily unavailable');
      put(document.querySelector('.heading .subtitle'),'Please refresh this page in a moment.');
      document.querySelector('.heading')?.classList.add('cms-project-ready');
      document.querySelector('.film-frame')?.setAttribute('hidden','');
      document.querySelector('.video-caption')?.setAttribute('hidden','');
      document.querySelector('.gallery')?.replaceChildren();
      document.querySelector('.gallery')?.classList.add('cms-gallery-ready');
    });
})();

/* V31: Show the same favicon on all project pages. */
(() => {
  const icon = document.querySelector('link[rel="icon"]') || document.createElement('link');
  icon.rel = 'icon';
  icon.type = 'image/png';
  icon.href = '../assets/favicon.png';
  document.head.appendChild(icon);
})();

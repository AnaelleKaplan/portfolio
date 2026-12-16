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
    if(gallery){
      const layout=project.gallery_layout === 'masonry' ? 'masonry' : 'rows';
      const legacy=Array.isArray(project.gallery)?project.gallery.map(media).filter(Boolean):[];
      const groups=[project.gallery_left,project.gallery_center,project.gallery_right]
        .map(list=>Array.isArray(list)?list.map(media).filter(Boolean):[]);
      const custom=groups.some(group=>group.length);
      let entries=[];
      if(layout==='masonry' && custom){
        entries=groups.flatMap((group,column)=>group.map(src=>({src,column})));
      }else if(legacy.length){
        entries=legacy.map(src=>({src,column:null}));
      }else{
        const max=Math.max(0,...groups.map(group=>group.length));
        for(let i=0;i<max;i++) for(const group of groups) if(group[i])entries.push({src:group[i],column:null});
      }
      const fragment=document.createDocumentFragment();
      entries.forEach(({src,column},i)=>{
        const b=document.createElement('button');b.type='button';b.dataset.lightbox='';b.dataset.cmsOrder=String(i);
        if(column!==null)b.dataset.cmsColumn=String(column);
        b.setAttribute('aria-label',`Expand image ${i+1}`);
        const img=document.createElement('img');img.alt=`${project.title} image ${i+1}`;
        img.loading='lazy';img.decoding='async';b.append(img);fragment.append(b);
        imageLoader.set(img,src,{target:b});
        b.addEventListener('click',()=>{
          // project.js opens the lightbox; use original quality even if SMALL is still showing.
          requestAnimationFrame(()=>{
            const enlarged=document.querySelector('.viewer img');
            if(enlarged && document.querySelector('.viewer.open')) enlarged.src=src;
          });
        });
      });
      gallery.replaceChildren(fragment);
      selectProjectLayout(layout);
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

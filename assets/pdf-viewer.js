// PDF pages render independently of their Paint layers. Only visible and nearby
// sheets need a full-resolution PDF bitmap, even when the reader zooms in.
(() => {
  const $=id=>document.getElementById(id)
  const paper=$('paper'), viewport=$('viewport'), pages=$('pdf-pages')
  const number=$('pdf-number'), total=$('pdf-total'), zoom=$('pdf-zoom')
  const status=$('pdf-status'), files=$('pdf-files')
  const params=new URLSearchParams(location.search)
  const filename=params.get('file')
  const link=[...files.querySelectorAll('a')].find(a=>decodeURIComponent(a.pathname.split('/').pop())===filename)
  const sheets=[]
  let current=0, scale=1, printing=false

  // Limit return links to site pages. A bookmark without an origin goes to
  // the document's usual section, even if the browser has no page history.
  const back=$('pdf-back')
  const from=params.get('from')
  const destinations=new Map([
    ['index.html','About'],['research.html','Research'],['teaching.html','Teaching'],
    ['organizing.html','Organizing'],['blog.html','Blog'],['paint.html','Paint']
  ])
  if(/^misc(?:-\d+)?\.html$/.test(from)) destinations.set(from,'Misc.')
  if(/^(?:math|other)-[\w.%-]+\.html$/.test(from)) destinations.set(from,'Article')
  const fallback=filename==='cv.pdf' ? 'index.html' : link?.pathname.includes('/files/') ? 'research.html' : 'blog.html'
  const destination=destinations.has(from) ? from : fallback
  if(link){
    back.href=destination
    back.title='Back to '+destinations.get(destination)
    $('pdf-back-label').textContent=back.title
  }

  function close(){
    if(history.length>1 && document.referrer && new URL(document.referrer).origin===location.origin) history.back()
    else location.assign(destination)
  }
  const exit=document.querySelector('header .close')
  exit.title='Close PDF'
  exit.setAttribute('aria-label',exit.title)
  exit.onclick=$('pdf-close').onclick=close
  if(!link){
    status.textContent='Choose a document to open.'
    files.hidden=false
    $('pdf-toolbar').hidden=true
    return
  }
  $('pdf-download').href=link.href
  const original=link.cloneNode(false)
  original.dataset.original=''
  original.target='_blank'
  original.rel='noopener'
  original.title='Open original PDF in a new tab'
  original.textContent=filename
  const title=document.querySelector('header strong')
  title.replaceChildren(original,' - Paint')
  document.title=link.textContent+' · Micah’s Homepage'
  $('viewport').setAttribute('aria-label',link.textContent)
  function failure(message,error){
    console.error(message,error)
    status.replaceChildren(message)
    const fallback=original.cloneNode(true)
    fallback.textContent='Open original PDF'
    status.append(fallback)
    status.hidden=false
  }

  // Keep a fixed drawing coordinate system (CSS pixels at 100%) on each page.
  const base=96/72
  function render(sheet,quality){
    const {page,width,height}=sheet
    const canvas=document.createElement('canvas')
    const factor=Math.min(quality,Math.sqrt(6000000/(width*height)),4096/Math.max(width,height))
    const view=page.getViewport({scale:base*factor})
    canvas.width=Math.ceil(view.width)
    canvas.height=Math.ceil(view.height)
    canvas.className='pdf-bitmap'
    canvas.setAttribute('aria-hidden','true')
    const task=page.render({canvas,viewport:view})
    return {canvas,task}
  }
  function refresh(sheet){
    const quality=Math.min(4,scale*Math.max(1.5,devicePixelRatio))
    if(!sheet.near || sheet.quality===quality) return
    sheet.task?.cancel()
    sheet.quality=quality
    const {node}=sheet
    node.setAttribute('aria-busy','true')
    const {canvas,task}=render(sheet,quality)
    sheet.task=task
    task.promise.then(()=>{
      if(sheet.task!==task) return
      node.querySelector('.pdf-bitmap')?.remove()
      node.prepend(canvas)
      delete node.dataset.error
    }).catch(error=>{
      if(error.name!=='RenderingCancelledException'){
        node.dataset.error='Unable to draw this page. Open the original PDF in the title bar.'
        console.error(error)
      }
    }).finally(()=>{
      if(sheet.task===task){
        sheet.task=null
        node.removeAttribute('aria-busy')
      }
    })
  }
  const visible=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      const sheet=sheets[Number(target.dataset.index)]
      sheet.near=isIntersecting
      if(isIntersecting) refresh(sheet)
      else {
        sheet.task?.cancel()
        sheet.quality=0
        target.querySelector('.pdf-bitmap')?.remove()
      }
    }
  },{root:viewport,rootMargin:'250px 0px'})

  function setCurrent(index){
    current=index
    if(document.activeElement!==number) number.value=index+1
    $('pdf-prev').disabled=index===0
    $('pdf-next').disabled=index===sheets.length-1
  }
  // On small screens more than one whole slide can fit in the viewport.
  // Save and Clear should act on the page the visitor is marking.
  pages.addEventListener('pointerdown',e=>{
    const sheet=e.target.closest('.pdf-sheet')
    if(!sheet || !e.isPrimary || paper.classList.contains('reading')) return
    if(document.activeElement===number) number.blur()
    setCurrent(Number(sheet.dataset.index))
  })
  function trackPage(){
    if(!sheets.length || !viewport.clientHeight) return
    const v=viewport.getBoundingClientRect()
    const active=sheets[current].node.getBoundingClientRect()
    if(active.top>=v.top && active.bottom<=v.bottom) return
    const mid=v.top+v.height/2
    const index=sheets.findIndex(s=>s.node.getBoundingClientRect().bottom>=mid)
    const next=index<0?sheets.length-1:index
    if(next!==current) setCurrent(next)
  }
  function jump(index){
    const next=Math.max(0,Math.min(sheets.length-1,index))
    const sheet=sheets[next]
    if(!sheet) return
    setCurrent(next)
    const rect=sheet.node.getBoundingClientRect(), box=viewport.getBoundingClientRect()
    const top=Math.max(0,(box.height-rect.height)/2)
    viewport.scrollTop+=rect.top-box.top-(top||parseFloat(getComputedStyle(pages).paddingTop))
    viewport.scrollLeft=0
  }
  function changeZoom(mode,point){
    if(!sheets.length || !viewport.clientWidth) return
    const padding=2*parseFloat(getComputedStyle(pages).paddingLeft)
    const width=(viewport.clientWidth-padding)/Math.max(...sheets.map(s=>s.width))
    const height=(viewport.clientHeight-padding)/Math.max(...sheets.map(s=>s.height))
    const next=mode==='width'?width:mode==='page'?Math.min(width,height):
      mode==='auto'?Math.min(1,width):Number(mode)
    const node=point?.sheet || sheets[current].node
    const before=node.getBoundingClientRect(), view=viewport.getBoundingClientRect()
    const x=point?point.x/node.offsetWidth:(view.left+view.width/2-before.left)/before.width
    const wasFullyVisible=before.top>=view.top-1 && before.bottom<=view.bottom+1
    const anchor=point || viewport.scrollTop>1 ? view.height/2 : 0
    const y=point?point.y/node.offsetHeight:(view.top+anchor-before.top)/before.height
    scale=next
    for(const option of zoom.options) {
      if(option.value===mode || Number(option.value)===mode) option.selected=true
    }
    paper.style.setProperty('--zoom',scale)
    const after=node.getBoundingClientRect()
    viewport.scrollLeft+=after.left+after.width*x-view.left-view.width/2
    viewport.scrollTop+=after.top+after.height*y-view.top-anchor
    if(mode==='page' || (!point && wasFullyVisible)) jump(current)
    $('pdf-plus').disabled=scale>=4
    $('pdf-minus').disabled=scale<=.25
    zoom.title=Math.round(scale*100)+'%'
    paper.dispatchEvent(new CustomEvent('zoomchange',{detail:scale}))
    sheets.forEach(refresh)
  }
  function step(direction,point){
    const levels=[...zoom.options].map(o=>Number(o.value)).filter(Number.isFinite)
    if(direction<0) levels.reverse()
    const value=levels.find(n=>(n-scale)*direction>.001)
    if(value) changeZoom(value,point)
  }
  function goToInput(){
    const page=Number(number.value)
    if(Number.isInteger(page)&&page>0) jump(page-1)
    number.value=current+1
  }
  number.onfocus=()=>number.select()
  number.onchange=goToInput
  number.onkeydown=e=>{
    if(e.key==='Enter'){goToInput();viewport.focus()}
    if(e.key==='Escape'){number.value=current+1;viewport.focus()}
  }
  $('pdf-prev').onclick=()=>jump(current-1)
  $('pdf-next').onclick=()=>jump(current+1)
  $('pdf-minus').onclick=()=>step(-1)
  $('pdf-plus').onclick=()=>step(1)
  zoom.onchange=()=>changeZoom(zoom.value)

  // Re-render at print resolution, then flatten the paper, white mask and ink
  // in that order. No changes are made to the PDF served by the download link.
  async function flatten(sheet){
    const {node,width,height}=sheet
    const {canvas,task}=render(sheet,1.5)
    await task.promise
    const ctx=canvas.getContext('2d')
    ctx.scale(canvas.width/width,canvas.height/height)
    ctx.strokeStyle='white'
    ctx.lineCap=ctx.lineJoin='round'
    for(const line of node.querySelectorAll('polyline')){
      ctx.lineWidth=Number(line.getAttribute('stroke-width'))
      ctx.beginPath()
      for(const {x,y} of line.points) ctx.lineTo(x,y)
      ctx.stroke()
    }
    const ink=node.querySelector('.pdf-ink')
    if(ink) ctx.drawImage(ink,0,0,width,height)
    return canvas
  }
  const preview=$('pdf-save')
  const download=preview.querySelector('a'), image=preview.querySelector('img')
  for(const button of preview.querySelectorAll('button')) button.onclick=()=>preview.close()
  preview.onclose=()=>{
    URL.revokeObjectURL(image.src)
    image.removeAttribute('src')
    download.removeAttribute('href')
  }
  async function save(){
    const index=current
    if(!sheets[index]) return
    try{
      const canvas=await flatten(sheets[index])
      const blob=await new Promise(resolve=>canvas.toBlob(resolve))
      download.download=filename.replace(/\.pdf$/i,'')+'-page-'+(index+1)+'.png'
      image.src=download.href=URL.createObjectURL(blob)
      $('pdf-save-title').textContent='Save page '+(index+1)+' as PNG'
      preview.showModal()
    }catch(error){failure('Could not save this page.',error)}
  }
  async function print(){
    if(printing || !sheets.length) return
    window.dispatchEvent(new Event('pdf-export'))
    printing=true
    $('pdf-print').disabled=true
    const progress=document.createElement('div'), copy=document.createElement('div')
    progress.className='raised'
    progress.id='pdf-printing'
    progress.setAttribute('role','status')
    copy.id='print-pages'
    const rule=document.createElement('style')
    const {width,height}=sheets[0]
    rule.textContent='@page {size:'+width+'px '+height+'px;margin:0}'
    document.body.append(progress,copy,rule)
    function cleanup(){
      copy.remove();rule.remove();progress.remove()
      printing=false
      $('pdf-print').disabled=false
      window.removeEventListener('afterprint',cleanup)
    }
    try{
      for(const sheet of sheets){
        progress.textContent='Preparing page '+(copy.childElementCount+1)+' of '+sheets.length+'…'
        copy.append(await flatten(sheet))
      }
      progress.remove()
      window.addEventListener('afterprint',cleanup)
      window.print()
    }catch(error){cleanup();failure('Could not prepare the PDF for printing.',error)}
  }
  $('pdf-print').onclick=print
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented || preview.open || $('window').hidden || !$('actions').hidden || e.target.closest('textarea,input,select')) return
    if(e.key==='Escape') return close()
    if(!sheets.length) return
    if(e.ctrlKey||e.metaKey){
      if(e.key.toLowerCase()==='p'){e.preventDefault();print()}
      return
    }
    if(e.key==='PageDown'||e.key==='PageUp'){
      e.preventDefault()
      jump(current+(e.key==='PageDown'?1:-1))
    }
  })
  window.pdfViewer={zoom:changeZoom,step,save,currentSheet:()=>sheets[current]?.node}

  async function open(){
    const root=new URL('assets/pdfjs/',document.baseURI).href
    const pdfjs=await import(root+'pdf.min.mjs')
    pdfjs.GlobalWorkerOptions.workerSrc=root+'pdf.worker.min.mjs'
    const doc=await pdfjs.getDocument({
      url:link.href,standardFontDataUrl:root+'standard_fonts/',wasmUrl:root+'wasm/',iccUrl:root+'iccs/'
    }).promise
    const list=await Promise.all(Array.from({length:doc.numPages},(_,i)=>doc.getPage(i+1)))
    for(const [index,page] of list.entries()){
      const view=page.getViewport({scale:base})
      const width=Math.round(view.width),height=Math.round(view.height)
      const node=document.createElement('section')
      node.className='pdf-sheet'
      node.dataset.index=index
      node.setAttribute('aria-label','Page '+(index+1)+' of '+doc.numPages)
      Object.assign(node.style,{width:width+'px',height:height+'px'})
      const text=document.createElement('div')
      text.className='pdf-text'
      text.style.setProperty('--total-scale-factor',view.scale)
      node.append(text)
      sheets.push({page,node,width,height})
      pages.append(node)
      // Keep text available to browser Find and screen readers even when
      // the bitmap is outside the visible rendering window.
      const layer=new pdfjs.TextLayer({container:text,viewport:view,textContentSource:page.streamTextContent()})
      layer.render().catch(error=>console.warn('PDF text unavailable',error))
    }
    status.hidden=true
    number.max=doc.numPages
    total.textContent='/ '+doc.numPages
    number.disabled=zoom.disabled=$('pdf-print').disabled=false
    changeZoom('auto')
    jump(Number(location.hash.match(/^#page=(\d+)$/)?.[1]||1)-1)
    for(const sheet of sheets) visible.observe(sheet.node)
    viewport.addEventListener('scroll',trackPage)
    new ResizeObserver(()=>changeZoom(zoom.value)).observe(viewport)
  }
  open().catch(error=>failure('Could not display this PDF.',error))
})()

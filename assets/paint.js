// Visitors draw on a transparent layer over the page.
// The page below remains ordinary HTML. No visitor's drawing leaves their browser.
(() => {
  const $ = id => document.getElementById(id)
  let canvas = $('ink'), ctx = canvas.getContext('2d',{willReadFrequently:true})
  const paper = $('paper'), viewport = $('viewport'), typing = $('typing')
  const blank = document.body.dataset.page==='paint'
  const pdf = document.body.dataset.page==='pdf'
  let pageMarks = $('page-erasures')
  const windowMarks = $('window-erasures'), revive = $('restore-site')
  const tools = {
    lasso:['Free-form select','Trace around ink, then drag it to move it.'],
    select:['Select','Drag around ink, then move it or press Delete.'],
    eraser:['Eraser',blank?'Drag to erase drawing marks.':'Drag to erase the page and your drawing.'],
    fill:['Fill with color','Click a region of your drawing to fill it.'],
    pick:['Pick color','Click your drawing or a picture to pick a color.'],
    zoom:['Magnifier','Click to zoom in. Right-click to zoom out.'],
    pencil:['Pencil','Drag to draw on the page.'],
    brush:['Brush','Drag to paint a brush stroke.'],
    spray:['Airbrush','Drag to spray color.'],
    text:['Text','Click to type. Press Enter to place the text.'],
    line:['Line','Drag between two points. Hold Shift to snap.'],
    curve:['Curve','Drag a line, then drag again to bend it.'],
    rect:['Rectangle','Drag to draw. Hold Shift for a square.'],
    polygon:['Polygon','Click corners. Double-click to finish.'],
    ellipse:['Ellipse','Drag to draw. Hold Shift for a circle.'],
    round:['Rounded rectangle','Drag to draw. Hold Shift for a square.']
  }
  const swatches = [
    '000000','808080','800000','808000','008000','008080','000080','800080','808040','004040','0080ff','004080','4000ff','804000',
    'ffffff','c0c0c0','ff0000','ffff00','00ff00','00ffff','0000ff','ff00ff','ffff80','00ff80','80ffff','8080ff','ff0080','ff8040'
  ]
  const names = ['Black','Gray','Maroon','Olive','Green','Teal','Navy','Purple','Khaki','Dark teal','Azure','Ocean blue','Indigo','Brown','White','Silver','Red','Yellow','Lime','Cyan','Blue','Magenta','Pale yellow','Spring green','Light cyan','Periwinkle','Rose','Orange']
  const shapes = ['rect','polygon','ellipse','round']
  const widths = {pencil:2,brush:8,eraser:16,spray:14,line:2,curve:2,text:24}
  const touch = matchMedia('(pointer: coarse)').matches
  let showSizes=false, tool='pencil', foreground='#000000', background='#ffffff', solid=false
  let scale=1, drawTouch=!touch, drag=null, selection=null, curve=null, vertices=[], timer
  // A PDF sheet owns its ink and eraser mask. Undo follows the order of strokes
  // across sheets without allocating drawing canvases for untouched pages.
  const sheets=new Map(), past=[], future=[]
  let surface={ink:null,erasures:[]}, ready=false, erasures=surface.erasures
  const key='paint.v1:'+location.pathname.replace(/\/index\.html$/,'/')
  const W=()=>canvas.width, H=()=>canvas.height
  function button(parent,name,fn) {
    const b=document.createElement('button')
    b.title=name
    b.setAttribute('aria-label',name)
    b.onclick=fn
    $(parent).append(b)
    return b
  }
  for(const [id,[name,description]] of Object.entries(tools)) {
    const b=button('toolbox',name,()=>{
      if(tool===id && touch && drawTouch){drawTouch=false}
      else drawTouch=true
      showSizes=true
      choose(id)
    })
    b.dataset.tool=id
    b.innerHTML=`<img alt="" draggable="false" src="assets/icons/${id}.svg">`
    b.setAttribute('aria-description',description)
  }
  function options(){
    $('options').replaceChildren()
    if(tool==='pencil' && !showSizes) return
    function option(label,html,on,fn) {
      const b=button('options',label,()=>{fn(); options()})
      b.innerHTML=html
      b.setAttribute('aria-pressed',on)
    }
    if(tool==='zoom'){
      for(const n of [1,2,4]) option(n+'× zoom',n+'×',n===scale,()=>zoom(n))
    } else if(shapes.includes(tool)){
      for(const f of [false,true]) option(f?'Filled shape':'Outline',`<i class="sample ${f?'solid':''}"></i>`,f===solid,()=>solid=f)
    } else if(widths[tool]){
      const text=tool==='text', large=['brush','eraser','spray'].includes(tool)
      const sizes=text?[16,24,32,48]:large?[4,8,14,16,24]:[1,2,3,5,8]
      for(const n of sizes) option(n+' px',text?n+'':`<i class="${large?'dot':''}" style="height:${large?Math.min(n,18):n}px"></i>`,n===widths[tool],()=>widths[tool]=n)
    }
  }
  function choose(id){
    finish()
    tool=id
    for(const b of $('toolbox').children) b.setAttribute('aria-pressed',drawTouch && b.dataset.tool===id)
    paper.classList.toggle('erasing',id==='eraser' && drawTouch)
    paper.style.cursor=({pencil:'url(assets/icons/pencil.svg) 6 21, crosshair',eraser:'url(assets/icons/eraser.svg) 2 15, crosshair',pick:'url(assets/icons/pick.svg) 2 21, crosshair',brush:'url(assets/icons/brush.svg) 6 21, crosshair',zoom:'zoom-in',text:'text'})[tool]||'crosshair'
    if(pdf){
      paper.style.setProperty('--sheet-touch',drawTouch?'none':'auto')
      paper.classList.toggle('reading',!drawTouch)
      $('pdf-select').setAttribute('aria-pressed',!drawTouch)
      if(drawTouch) window.getSelection()?.removeAllRanges()
    }else paper.style.touchAction=drawTouch?'none':'auto'
    options()
  }
  function colors(){
    $('colors').style.setProperty('--fg',foreground)
    $('colors').style.setProperty('--bg',background)
    for(const b of $('palette').children) b.setAttribute('aria-pressed',b.dataset.color===foreground)
  }
  $('swap').onclick=()=>{[foreground,background]=[background,foreground];colors()}
  swatches.forEach((hex,i)=>{
    const b=button('palette',names[i],()=>{foreground='#'+hex; colors()})
    b.style.backgroundColor=b.dataset.color='#'+hex
    b.oncontextmenu=e=>{e.preventDefault();background='#'+hex;colors()}
  })
  function zoom(next,p){
    if(pdf) return window.pdfViewer?.zoom(next,p && {sheet:surface.sheet,...p})
    const x=p?.x??(viewport.scrollLeft+viewport.clientWidth/2)/scale
    const y=p?.y??(viewport.scrollTop+viewport.clientHeight/2)/scale
    scale=next
    paper.style.setProperty('--zoom',scale)
    viewport.scrollLeft=x*scale-viewport.clientWidth/2
    viewport.scrollTop=y*scale-viewport.clientHeight/2
    $('scale').textContent=(scale*100)+'%'
    $('scale').title='Change zoom ('+(scale*100)+'%)'
    $('scale').setAttribute('aria-label',$('scale').title)
    paper.dispatchEvent(new Event('zoomchange'))
    options()
  }
  $('scale').onclick=()=>pdf ? window.pdfViewer?.step(1) : zoom(scale===4?1:scale*2)
  if(pdf) paper.addEventListener('zoomchange',e=>{
    scale=e.detail
    $('scale').title='Change zoom ('+Math.round(scale*100)+'%)'
    $('scale').setAttribute('aria-label',$('scale').title)
    if(tool==='zoom') options()
  })

  // Erase the site visually, keeping the actual HTML and the saved drawing separate.
  // Paper strokes scroll and zoom with the page. The rest stay on the window frame.
  function clipWindowMarks(){
    const {left,top,right,bottom}=viewport.getBoundingClientRect()
    windowMarks.style.clipPath=`path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z M${left} ${top}H${right}V${bottom}H${left}Z")`
  }
  new ResizeObserver(clipWindowMarks).observe(viewport)
  function eraserLine(layer,width){
    const line=document.createElementNS(layer.namespaceURI,'polyline')
    line.setAttribute('stroke-width',width)
    layer.append(line)
    return line
  }
  function addPoint(line,x,y){
    const point=line.ownerSVGElement.createSVGPoint()
    point.x=x
    point.y=y
    line.points.appendItem(point)
  }
  function eraseSite(points){
    if(pdf){
      if(!drag.line){
        drag.line=eraserLine(pageMarks,widths.eraser)
        erasures=[...erasures,{page:drag.line}]
        revive.hidden=false
      }
      for(const p of points) addPoint(drag.line,p.x,p.y)
      return
    }
    if(!drag.mark){
      // Crossing the frame must not erase the article hidden above or below it.
      const x=viewport.scrollLeft/scale,y=viewport.scrollTop/scale
      const w=viewport.clientWidth/scale,h=viewport.clientHeight/scale
      const page=document.createElementNS(pageMarks.namespaceURI,'svg')
      page.setAttribute('x',x)
      page.setAttribute('y',y)
      page.setAttribute('width',w)
      page.setAttribute('height',h)
      page.setAttribute('viewBox',`${x} ${y} ${w} ${h}`)
      page.setAttribute('overflow','hidden')
      pageMarks.append(page)
      drag.line=eraserLine(page,widths.eraser)
      drag.clip=new Path2D()
      drag.clip.rect(x,y,w,h)
      drag.mark={page,frame:eraserLine(windowMarks,widths.eraser*scale)}
      erasures=[...erasures,drag.mark]
      revive.hidden=false
    }
    const bounds=canvas.getBoundingClientRect()
    for(const {x,y} of points){
      addPoint(drag.line,x,y)
      addPoint(drag.mark.frame,bounds.left+x*bounds.width/W(),bounds.top+y*bounds.height/H())
    }
  }
  function showErasures(marks){
    if(erasures===marks) return
    erasures=marks
    pageMarks.replaceChildren(...marks.map(mark=>mark.page))
    if(!pdf) windowMarks.replaceChildren(...marks.map(mark=>mark.frame))
    revive.hidden=!marks.length && ![...sheets.values()].some(s=>s!==surface && s.erasures.length)
  }
  function resetSite(){
    showErasures([])
    surface.erasures=erasures
    for(const s of sheets.values()){
      s.marks.replaceChildren()
      s.erasures=erasures
    }
    for(const state of [...past,...future]) state.erasures=erasures
    revive.hidden=true
  }
  revive.onclick=()=>{
    drawTouch=!touch
    showSizes=false
    choose('pencil')
    resetSite()
    viewport.focus({preventScroll:true})
  }

  // Store a bounded stack of bitmap checkpoints for fast rubber-band previews.
  function activate(sheet){
    if(sheet===surface.sheet) return
    finish()
    if(!sheets.has(sheet)){
      const ink=document.createElement('canvas')
      ink.className='pdf-ink'
      ink.width=sheet.offsetWidth
      ink.height=sheet.offsetHeight
      const marks=document.createElementNS(pageMarks.namespaceURI,'svg')
      marks.setAttribute('class','erasures')
      marks.setAttribute('viewBox',`0 0 ${ink.width} ${ink.height}`)
      marks.setAttribute('preserveAspectRatio','none')
      marks.setAttribute('aria-hidden','true')
      sheet.append(marks,ink)
      sheets.set(sheet,{sheet,canvas:ink,marks,ink:null,erasures:[]})
    }
    surface=sheets.get(sheet)
    canvas=surface.canvas
    ctx=canvas.getContext('2d',{willReadFrequently:true})
    pageMarks=surface.marks
    erasures=surface.erasures
    sheet.append(typing)
    ready=true
  }
  function snapshot(){
    const layer=document.createElement('canvas')
    layer.width=W(); layer.height=H()
    layer.getContext('2d').putImageData(ctx.getImageData(0,0,W(),H()),0,0)
    return layer
  }
  function buttons(){
    $('undo').disabled=!past.length
    $('redo').disabled=!future.length
  }
  function checkpoint(){
    return {surface,ink:surface.ink,erasures:surface.erasures}
  }
  function commit(ink=snapshot()){
    past.push(checkpoint())
    future.length=0
    surface.ink=ink
    surface.erasures=erasures
    const limit=Math.min(24,Math.max(3,Math.floor(16000000/(W()*H()))))
    if(past.length>limit) past.splice(0,past.length-limit)
    buttons()
  }
  function fitLayer(layer){
    if(!layer) return
    const k=Math.min(W()/layer.width,H()/layer.height)
    const w=layer.width*k, h=layer.height*k
    ctx.drawImage(layer,(W()-w)/2,(H()-h)/2,w,h)
  }
  function restore(){
    ctx.clearRect(0,0,W(),H())
    fitLayer(surface.ink)
    showErasures(surface.erasures)
  }
  function travel(delta){
    finish(true)
    const step=(delta<0?past:future).pop()
    if(!step) return
    if(pdf){
      activate(step.surface.sheet)
      const rect=surface.sheet.getBoundingClientRect(), view=viewport.getBoundingClientRect()
      if(rect.bottom<=view.top || rect.top>=view.bottom) surface.sheet.scrollIntoView({block:'start'})
    }
    const reverse=delta<0?future:past
    reverse.push(checkpoint())
    surface.ink=step.ink
    surface.erasures=step.erasures
    restore()
    buttons()
  }
  $('undo').onclick=()=>travel(-1)
  $('redo').onclick=()=>travel(1)
  $('clear').onclick=()=>{
    if(pdf){
      const sheet=window.pdfViewer?.currentSheet()
      if(!sheets.has(sheet)) return
      activate(sheet)
    }
    finish(true)
    ctx.clearRect(0,0,W(),H())
    showErasures([])
    commit(null)
  }
  $('save').onclick=()=>{
    finish()
    if(pdf) return window.pdfViewer?.save()
    const layer=snapshot(), c=layer.getContext('2d')
    c.globalCompositeOperation='destination-over'
    c.fillStyle='white'; c.fillRect(0,0,W(),H())
    const a=document.createElement('a')
    a.download='my-drawing.png'
    a.href=layer.toDataURL(); a.click()
  }

  function sizeCanvas(){
    const w=paper.clientWidth,h=paper.clientHeight
    if(!w||!h||W()===w&&H()===h&&ready) return
    if(ready) finish()
    canvas.width=w;canvas.height=h
    if(ready) return restore()
    // A transparent starting layer needs no bitmap, even after resizing.
    ready=true
    buttons()
    try {
      const saved=sessionStorage.getItem(key)
      if(saved){
        const img=new Image()
        img.onload=()=>{
          if(past.length||future.length||drag) return
          ctx.clearRect(0,0,W(),H());fitLayer(img);commit()
        }
        img.src=saved
      }
    } catch {}
  }
  window.addEventListener('pagehide',()=>{
    if(pdf) return
    finish()
    resetSite()
    try{
      if(!surface.ink) sessionStorage.removeItem(key)
      else sessionStorage.setItem(key,canvas.toDataURL())
    }catch{}
  })
  function coords(e){
    const bounds=canvas.getBoundingClientRect()
    return {x:(e.clientX-bounds.left)*W()/bounds.width, y:(e.clientY-bounds.top)*H()/bounds.height}
  }
  function stroke(color,width,points,erase=false){
    ctx.save()
    ctx.lineJoin=ctx.lineCap='round'
    ctx.lineWidth=width;ctx.strokeStyle=color
    if(erase){
      if(drag.clip) ctx.clip(drag.clip)
      ctx.globalCompositeOperation='destination-out'
    }
    ctx.beginPath()
    ctx.moveTo(points[0].x,points[0].y)
    for(const p of points) ctx.lineTo(p.x,p.y)
    ctx.stroke()
    ctx.restore()
  }
  function spray(){
    const {last,color}=drag, r=widths.spray
    ctx.fillStyle=color
    for(let i=0;i<r*1.2;i++){
      const a=Math.random()*2*Math.PI,d=Math.sqrt(Math.random())*r
      ctx.fillRect(Math.round(last.x+d*Math.cos(a)),Math.round(last.y+d*Math.sin(a)),1,1)
    }
  }
  function figure(start,end,shift,color,control){
    const {x,y}=start
    let w=end.x-x,h=end.y-y
    if(shift){
      if(shapes.includes(tool)){
        const side=Math.max(Math.abs(w),Math.abs(h))
        w=Math.sign(w||1)*side;h=Math.sign(h||1)*side
      }else{
        const angle=Math.round(Math.atan2(h,w)*4/Math.PI)*Math.PI/4
        const len=Math.hypot(w,h)
        w=Math.cos(angle)*len; h=Math.sin(angle)*len
      }
    }
    ctx.save()
    ctx.strokeStyle=ctx.fillStyle=color
    ctx.lineWidth=widths[tool]||widths.line
    ctx.lineCap=ctx.lineJoin='round'
    ctx.beginPath()
    if(tool==='ellipse') ctx.ellipse(x+w/2,y+h/2,Math.abs(w/2),Math.abs(h/2),0,0,Math.PI*2)
    else if(tool==='rect') ctx.rect(x,y,w,h)
    else if(tool==='round') ctx.roundRect(x,y,w,h,14)
    else if(tool==='polygon'){
      vertices.forEach(p=>ctx.lineTo(p.x,p.y))
      ctx.lineTo(end.x,end.y)
      ctx.closePath()
    }else{
      ctx.moveTo(x,y)
      if(control) ctx.quadraticCurveTo(control.x,control.y,x+w,y+h)
      else ctx.lineTo(x+w,y+h)
    }
    if(shapes.includes(tool)&&solid) ctx.fill()
    else ctx.stroke()
    ctx.restore()
  }
  function fill(p,color){
    const w=W(),h=H(), im=ctx.getImageData(0,0,w,h)
    const pixels=new Uint32Array(im.data.buffer)
    const sample=ctx.createImageData(1,1)
    sample.data.set([...color.slice(1).match(/../g).map(x=>parseInt(x,16)),255])
    const replacement=new Uint32Array(sample.data.buffer)[0]
    const start=Math.floor(p.y)*w+Math.floor(p.x),old=pixels[start]
    if(old===replacement) return
    const queue=new Uint32Array(w*h)
    let first=0,last=0
    function add(n){ if(pixels[n]===old){pixels[n]=replacement;queue[last++]=n} }
    add(start)
    while(first<last){
      const i=queue[first++]
      if(i%w) add(i-1)
      if((i+1)%w) add(i+1)
      if(i>=w) add(i-w)
      if(i<w*(h-1)) add(i+w)
    }
    ctx.putImageData(im,0,0)
    commit()
  }
  function pick(p,e){
    let pixels=ctx.getImageData(p.x,p.y,1,1).data
    if(pixels[3]===0) {
      for(const img of paper.querySelectorAll('main img:not([aria-hidden=true]), main canvas')){
        const r=img.getBoundingClientRect()
        if(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom) continue
        try {
          const c=document.createElement('canvas').getContext('2d')
          const w=img.naturalWidth || img.width, h=img.naturalHeight || img.height
          // The portrait shows a square crop, offset to center the face.
          const square=img.closest('.portrait') && Math.min(w,h)
          const x=(e.clientX-r.left)*(square||w)/r.width
          const y=(e.clientY-r.top)*(square||h)/r.height
          const left=square ? (w-square)*parseFloat(getComputedStyle(img).objectPosition)/100 : 0
          const top=square ? (h-square)/2 : 0
          c.drawImage(img,left+x,top+y,1,1,0,0,1,1)
          pixels=c.getImageData(0,0,1,1).data
        }catch{}
      }
    }
    const color = pixels[3]?'#'+[...pixels.slice(0,3)].map(c=>c.toString(16).padStart(2,'0')).join(''):'#ffffff'
    if(e.button===2) background=color
    else foreground=color
    colors()
    choose('pencil')
  }

  function outline(path){
    ctx.save()
    ctx.lineWidth=1
    ctx.strokeStyle='white';ctx.stroke(path)
    ctx.strokeStyle='black';ctx.setLineDash([4,4]);ctx.stroke(path)
    ctx.restore()
  }
  function selectPath(){
    const {start,last,points}=drag, path=new Path2D()
    if(tool==='lasso'){
      points.forEach(p=>path.lineTo(p.x,p.y))
      path.closePath()
    }else path.rect(start.x,start.y,last.x-start.x,last.y-start.y)
    return path
  }
  function cut(){
    ctx.save()
    ctx.globalCompositeOperation='destination-out'
    ctx.fillStyle='#000000'
    ctx.fill(selection)
    ctx.restore()
  }
  function putText(cancel=false){
    if(typing.hidden) return
    typing.hidden=true
    if(!cancel && typing.value.trim()){
      ctx.save()
      ctx.font=widths.text+'px Arial'
      ctx.textBaseline='top'
      ctx.fillStyle=typing.style.color
      typing.value.split('\n').forEach((line,i)=>ctx.fillText(line,parseFloat(typing.style.left),parseFloat(typing.style.top)+i*widths.text*1.2))
      ctx.restore()
      commit()
    }
    typing.value=''
  }
  typing.onkeydown=e=>{
    if(e.key==='Escape'||(e.key==='Enter'&&!e.shiftKey)){
      e.preventDefault()
      putText(e.key==='Escape')
      canvas.focus()
    }
  }
  typing.onblur=()=>putText()
  function finish(cancel=false){
    putText(cancel)
    if(drag||selection||vertices.length||curve) restore()
    if(!cancel&&curve){figure(curve.start,curve.end,false,curve.color);commit()}
    clearInterval(timer)
    selection=curve=drag=null
    vertices=[]
  }
  function polygonDone(){
    restore()
    if(vertices.length>=3){figure(vertices[0],vertices[0],false,vertices[0].color);commit()}
    vertices=[]
  }
  function down(e){
    if(!e.isPrimary||e.button>2||e.button===1||drag||!ready) return
    if(!drawTouch && e.pointerType==='touch') return
    e.preventDefault()
    putText()
    const p=coords(e), color=e.button===2?background:foreground
    if(tool==='fill') return fill(p,color)
    if(tool==='pick') return pick(p,e)
    if(tool==='zoom'){
      if(pdf) return window.pdfViewer.step(e.button===2?-1:1,{sheet:surface.sheet,...p})
      return zoom(e.button===2?Math.max(1,scale/2):scale===4?1:scale*2,p)
    }
    if(tool==='text'){
      Object.assign(typing.style,{left:Math.min(p.x,W()-90)+'px',top:Math.min(p.y,H()-50)+'px',fontSize:widths.text+'px',color,width:Math.max(85,Math.min(360,W()-p.x-8))+'px'})
      typing.hidden=false
      typing.focus()
      return
    }
    if(tool==='polygon'){
      if(vertices.length>2&&Math.hypot(p.x-vertices[0].x,p.y-vertices[0].y)<7) return polygonDone()
      vertices.push({...p,color})
      return
    }
    paper.setPointerCapture(e.pointerId)
    drag={start:p,last:p,points:[p],id:e.pointerId,color}
    if(selection){
      restore()
      if(ctx.isPointInPath(selection,p.x,p.y)) drag.moving=true
      else selection=null
    }
    if(tool==='spray') timer=setInterval(spray,42)
    draw(e)
  }
  function draw(e){
    if(e.pointerId!==drag?.id) return
    const p=coords(e)
    const {last,start,color}=drag
    drag.last=p
    if(['pencil','eraser','brush'].includes(tool)){
      const samples=e.getCoalescedEvents?.()||[]
      const points=[last,...samples.map(coords),p]
      if(tool==='eraser' && !blank) eraseSite(points)
      if(tool!=='eraser' || surface.ink) stroke(color,widths[tool],points,tool==='eraser')
    }else if(tool==='spray') spray()
    else {
      restore()
      if(drag.moving){
        cut()
        ctx.save()
        ctx.translate(p.x-start.x,p.y-start.y)
        ctx.clip(selection);fitLayer(surface.ink)
        ctx.restore()
      }else if(tool==='select'||tool==='lasso'){
        drag.points.push(p)
        outline(selectPath())
      }else if(curve) figure(curve.start,curve.end,false,curve.color,p)
      else figure(start,p,e.shiftKey,color)
    }
  }
  // Wait for a drag before drawing on the portrait so a simple click flips it.
  let portraitPress=null
  paper.onpointerdown=e=>{
    if(pdf){
      const sheet=e.target.closest('.pdf-sheet')
      if(!sheet || e.target===typing || !e.isPrimary || drag || !drawTouch) return
      activate(sheet)
      return down(e)
    }
    const portrait=e.target.closest('.portrait')
    if(portrait && e.isPrimary && drawTouch && e.button===0){
      portraitPress=e
      portrait.setPointerCapture(e.pointerId)
    }else if(portrait || !e.target.closest('main,textarea')) down(e)
  }
  $('window').addEventListener('pointerdown',e=>{
    if(pdf || blank || tool!=='eraser' || e.target.closest('#paper,button,a,dialog,.scroll-track')) return
    down(e)
  })
  paper.onpointermove=e=>{
    if(pdf && !drag && !surface.sheet?.contains(e.target)) {
      $('position').textContent=''
      return
    }
    if(e.pointerId===portraitPress?.pointerId && Math.hypot(e.clientX-portraitPress.clientX,e.clientY-portraitPress.clientY)>4){
      down(portraitPress)
      portraitPress=null
    }
    const p=coords(e)
    $('position').textContent=Math.round(p.x)+', '+Math.round(p.y)
    if(drag) draw(e)
    else if(vertices.length) {restore();figure(vertices[0],p,false,vertices[0].color)}
    else if(selection) paper.style.cursor=ctx.isPointInPath(selection,p.x,p.y)?'move':'crosshair'
  }
  paper.onpointerleave=()=>{$('position').textContent=''}
  paper.onpointerup=e=>{
    if(e.pointerId===portraitPress?.pointerId) portraitPress=null
    if(e.pointerId!==drag?.id) return
    clearInterval(timer)
    draw(e)
    if(!drag.moving && (tool==='select'||tool==='lasso')){
      selection=selectPath()
    }else if(tool==='curve'&&!curve){
      curve={start:drag.start,end:drag.last,color:drag.color}
    }else{
      selection=curve=null
      // Erasing just the site needs no bitmap of an empty canvas.
      commit(tool==='eraser' && !surface.ink ? null : snapshot())
    }
    drag=null
  }
  paper.onpointercancel=()=>{portraitPress=null;finish(true)}
  paper.oncontextmenu=e=>{if((drawTouch && e.target.closest('.pdf-sheet')) || !e.target.closest('main,textarea')) e.preventDefault()}
  paper.ondblclick=()=>{if(tool==='polygon')polygonDone()}
  document.addEventListener('keydown',e=>{
    if(e.target.closest('textarea,input,select')||document.querySelector('dialog[open]')||$('window').hidden) return
    if(e.ctrlKey||e.metaKey){
      const k=e.key.toLowerCase()
      if(k==='z'||k==='y'){
        e.preventDefault()
        travel(k==='y'||e.shiftKey?1:-1)
      }
      return
    }
    if(e.key==='Escape'){
      if(drag||selection||curve||vertices.length) e.preventDefault()
      finish(true)
    }
    if(e.key==='Enter' && vertices.length) polygonDone()
    if(e.key==='Enter' && curve) finish()
    if(selection && ['Delete','Backspace'].includes(e.key)){
      e.preventDefault()
      restore();cut();selection=null;commit()
    }
  })
  choose('pencil')
  colors()
  if(pdf){
    buttons()
    $('pdf-select').onclick=()=>{drawTouch=!drawTouch;choose(tool)}
    $('clear').textContent='Clear page'
    $('save').textContent='Save page as PNG…'
    $('save').title='Save current PDF page with drawings'
    window.addEventListener('pdf-export',()=>finish())
  }else{
    sizeCanvas()
    new ResizeObserver(sizeCanvas).observe(paper)
  }
})()

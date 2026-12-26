// Window controls, working scrollbars and the gallery viewer.
(() => {
  const $ = selector => document.querySelector(selector)
  const app = $('#window'), desktop = $('#desktop'), viewport = $('#viewport'), paper = $('#paper')
  // File previews need physical filenames. The repository homepage opens dist/ pages.
  if (location.protocol==='file:') {
    const folder=$('a[href="content/cv.pdf"]') ? 'dist/' : ''
    for (const link of document.links) {
      const path=link.getAttribute('href')
      if (path==='./') link.href=folder+'index.html'
      else if (/^(?:[\w-]+|(?:math|other)-[^/:?#]+)(?:[?#].*)?$/.test(path)) {
        link.href=folder+path.replace(/^[^?#]+/,name=>name+'.html')
      }
    }
  }
  // Keep normal PDF URLs for downloads, modified clicks, file previews and no-JS browsers.
  if (location.protocol==='https:' || location.protocol==='http:') {
    // Normalize old bookmarks in place so Back still goes to the previous page.
    const url=new URL(location.href)
    url.pathname=url.pathname.replace(/\.html$/,'').replace(/\/index$/,'/')
    if (document.body.dataset.page==='pdf') {
      const from=url.searchParams.get('from')
      if (from?.endsWith('.html')) url.searchParams.set('from',from.slice(0,-5))
    }
    if (url.href!==location.href) history.replaceState(history.state,'',url)

    document.addEventListener('click',e=>{
      const link=e.target.closest('a[href]')
      if(!link || link.hasAttribute('download') || link.hasAttribute('data-original') ||
        e.defaultPrevented || e.button!==0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
        link.origin!==location.origin || !/\.pdf$/i.test(link.pathname)) return
      const target=new URL('pdf',location.href)
      target.searchParams.set('file',decodeURIComponent(link.pathname.split('/').pop()))
      // Keep the original page when switching from another PDF to the CV.
      const origin=document.body.dataset.page==='pdf' ? $('#pdf-back') : location
      target.searchParams.set('from',origin.pathname.split('/').pop() || 'index')
      if(/^#page=\d+$/.test(link.hash)) target.hash=link.hash
      e.preventDefault()
      location.assign(target)
    })
  }
  const full = $('.max'), minimized = $('.min'), exit = $('.close')
  function showDesktop(close) {
    desktop.hidden = false
    app.hidden = true
    $('#restore').hidden = close
    $(close ? '#reopen' : '#restore').focus()
  }
  minimized.onclick = () => showDesktop(false)
  exit.onclick = () => showDesktop(true)
  $('#reopen').onclick = $('#restore').onclick = () => {
    app.hidden = false
    desktop.hidden = true
    full.focus()
    fitPaper()
  }
  full.onclick = () => {
    const expanded = app.classList.toggle('expanded')
    full.title = expanded ? 'Restore toolbox' : 'Maximize canvas'
    full.setAttribute('aria-label',full.title)
    fitPaper()
  }
  $('.titlebar').ondblclick = e => { if (!e.target.closest('button')) full.click() }

  // Edit menu
  const edit = $('#edit'), actions = $('#actions')
  function closeMenu(restoreFocus=false){
    if(actions.hidden) return
    actions.hidden=true
    edit.setAttribute('aria-expanded','false')
    if(restoreFocus) edit.focus()
  }
  function openMenu(){
    edit.setAttribute('aria-expanded','true')
    actions.hidden=false
  }
  edit.onclick=()=>actions.hidden?openMenu():closeMenu()
  edit.onkeydown=e=>{
    if(e.key==='ArrowDown'){
      e.preventDefault()
      e.stopPropagation()
      openMenu()
      actions.querySelector('button:enabled,a').focus()
    }
  }
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('.dropdown')) closeMenu()
  })
  document.addEventListener('focusin',e=>{
    if(!edit.parentNode.contains(e.target)) closeMenu()
  })
  document.addEventListener('click',e=>{
    if(e.target.closest('.popup button,.popup a')) closeMenu()
  })
  document.addEventListener('keydown',e=>{
    if(actions.hidden) return
    if(e.key==='Escape'){e.preventDefault();closeMenu(true);return}
    if(e.key==='ArrowUp'||e.key==='ArrowDown'){
      e.preventDefault()
      const rows=[...actions.querySelectorAll('button:enabled,a')]
      const i=rows.indexOf(document.activeElement)
      rows[(i+(e.key==='ArrowUp'?-1:1)+rows.length)%rows.length].focus()
    }
  })

  const tracks = [...document.querySelectorAll('.scroll-track')].map(track => {
    const v = track.classList.contains('vertical')
    const [pos,size,total,dim,axis,coord] = v
      ? ['scrollTop','clientHeight','scrollHeight','height','top','clientY']
      : ['scrollLeft','clientWidth','scrollWidth','width','left','clientX']
    const slot = track.querySelector('div'), thumb = track.querySelector('span')
    const max = () => viewport[total] - viewport[size]
    const range = () => slot[size] - thumb[size]
    function update(){
      const done = max() < 1
      thumb.hidden = done
      if (done) return
      thumb.style[dim] = Math.max(26,slot[size]*viewport[size]/viewport[total])+'px'
      thumb.style[axis] = range()*viewport[pos]/max()+'px'
    }
    function step(b,amount){
      let timer
      b.onclick = e => { if(!e.detail) viewport[pos] += amount }
      b.onpointerdown = e => {
        b.setPointerCapture(e.pointerId)
        viewport[pos] += amount
        timer = setTimeout(()=>{timer=setInterval(()=>viewport[pos]+=amount,50)},300)
      }
      b.onlostpointercapture = () => clearTimeout(timer)
    }
    step(track.querySelector('.prev'),-36)
    step(track.querySelector('.next'),36)
    slot.onpointerdown = e => {
      if(e.target===thumb) return
      viewport[pos] += (e[coord]<thumb.getBoundingClientRect()[axis]?-1:1)*viewport[size]*.9
    }
    thumb.onpointerdown = e => {
      thumb.setPointerCapture(e.pointerId)
      const start = e[coord], orig = viewport[pos]
      thumb.onpointermove = ev => viewport[pos] = orig+(ev[coord]-start)*max()/Math.max(range(),1)
    }
    thumb.onlostpointercapture = () => thumb.onpointermove=null
    return update
  })
  function updateTracks(){ tracks.forEach(fn=>fn()) }
  function fitPaper(){
    if(!viewport.clientWidth) return
    if(document.body.dataset.page==='pdf') return updateTracks()
    const blank=document.body.dataset.page==='paint'
    const width=viewport.clientWidth,height=viewport.clientHeight
    paper.style.width = (blank?Math.max(width,1664):width)+'px'
    paper.style.minHeight = (blank?Math.max(height,1080):height)+'px'
    updateTracks()
  }
  window.addEventListener('show-article',fitPaper)
  new ResizeObserver(fitPaper).observe(viewport)
  new ResizeObserver(updateTracks).observe(paper)
  viewport.addEventListener('scroll',updateTracks)
  paper.addEventListener('zoomchange',updateTracks)
  fitPaper()

  const portrait = $('.portrait')
  if (portrait) {
    const [drawing,photo] = portrait.querySelectorAll('img')
    portrait.onclick = () => {
      const showPhoto = photo.ariaHidden === 'true'
      drawing.ariaHidden = String(showPhoto)
      photo.ariaHidden = String(!showPhoto)
      portrait.setAttribute('aria-label',showPhoto ? 'Show drawing of Micah' : 'Show photograph of Micah')
    }
  }

  // Let readers scroll wide formulas while keeping the drawing layer over the rest.
  const equations = document.querySelectorAll('article .katex-display > .katex')
  if(equations.length) {
    const observer = new ResizeObserver(entries => {
      for(const {target} of entries) {
        const box = target.parentElement
        if(box.scrollWidth > box.clientWidth) box.tabIndex = 0
        else box.removeAttribute('tabindex')
      }
    })
    equations.forEach(eq => observer.observe(eq))
  }

  const viewer = $('#lightbox')
  if (!viewer) return
  const pics = [...document.querySelectorAll('figure > a')]
  let current
  function display(i) {
    current = (i+pics.length)%pics.length
    const img = pics[current].querySelector('img')
    const large = viewer.querySelector('img')
    large.src = img.src
    large.alt = img.alt
    const caption = pics[current].nextElementSibling
    const label = viewer.querySelector('.viewer > span')
    if (caption) label.replaceChildren(...caption.cloneNode(true).childNodes)
    else label.textContent = `${current+1} / ${pics.length}`
    if (!viewer.open) viewer.showModal()
  }
  for(const [i,a] of pics.entries()) a.onclick = e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey) return
    e.preventDefault()
    display(i)
  }
  $('#previous').onclick = () => display(current-1)
  $('#next').onclick = () => display(current+1)
  $('#previous').disabled = $('#next').disabled = pics.length<2
  viewer.querySelector('button.close').onclick = () => viewer.close()
  viewer.onclick = e => {
    if(e.target!==viewer) return
    const r=viewer.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) viewer.close()
  }
  viewer.onkeydown=e=>{
    if (e.key==='ArrowLeft') display(current-1)
    if (e.key==='ArrowRight') display(current+1)
  }
})()

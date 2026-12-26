// Run with node test.mjs. All fixtures are built in a temporary directory.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cpSync,existsSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync,mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const src=fileURLToPath(new URL('.', import.meta.url))
const dir=mkdtempSync(join(tmpdir(),'paint-test-'))
const read=name=>readFileSync(join(dir,'dist',name),'utf8')
const htmlFiles=folder=>readdirSync(folder).filter(f=>f.endsWith('.html')).sort()
const publishedPath=file=>file.endsWith('.html') && file!=='index.html' ? 'pages/'+file : file
function readPublished(file){
  const source=readFileSync(join(dir,publishedPath(file)),'utf8')
  if(file==='index.html') return source
  const page=source.match(/^---\npermalink: "([^"]+)"\n---\n\{% raw %\}([\s\S]*)\{% endraw %\}\n$/)
  assert(page,'Missing GitHub Pages permalink or Liquid protection in '+file)
  assert.equal(decodeURIComponent(page[1]),'/'+file)
  return page[2]+'\n'
}
function mathSections(html) {
  const groups=html.matchAll(/<details open><summary><h3>([^<]+)<\/h3><\/summary><ul>([\s\S]*?)<\/ul><\/details>/g)
  return Object.fromEntries([...groups].map(m=>[m[1],m[2]]))
}
function build(){
  execFileSync(process.execPath,['build.mjs'],{cwd:dir,stdio:'inherit'})
  assert(!existsSync(join(dir,'.nojekyll')))
  assert(existsSync(join(dir,'dist/.nojekyll')))
  assert.deepEqual(htmlFiles(dir),['index.html'])
  const files=htmlFiles(join(dir,'dist'))
  assert.deepEqual(htmlFiles(join(dir,'pages')),files.filter(f=>f!=='index.html'))
  assert.match(readPublished('index.html'),/<body data-page="index">/)
  for(const file of files){
    const html=read(file)
    const published=readPublished(file)
    const redirect=html.match(/<meta http-equiv="refresh" content="0;url=misc#([a-z-]+)">/)
    if(redirect){
      assert.match(file,/^misc-[2-5]\.html$/)
      for(const [page,personal] of [[html,read('misc.html')],[published,readPublished('misc.html')]]){
        assert(page.includes(redirect[0]))
        assert(page.includes(`href="misc#${redirect[1]}"`))
        assert(personal.includes(`<figure id="${redirect[1]}">`))
      }
      continue
    }
    assert.match(published,/<main>/,file)
    assert.match(html,/<main>/)
    assert.match(html,/<\/main>\s*<svg id="page-erasures"[^>]*><\/svg>\s*<canvas id="ink"/,file)
    assert.match(html,/<button [^>]*id="restore-site"[^>]* hidden>\[restore me!!\]<\/button>/,file)
    assert.match(html,/<svg id="window-erasures"[^>]*><\/svg>/,file)
    assert.equal(html.match(/<header class="titlebar">/g)?.length,1,file)
    const nav=html.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/)?.[1]
    assert.match(nav,/id="edit"/,file)
    assert.match(nav,/<a href="teaching"[^>]*><u>T<\/u>eaching<\/a>/,file)
    assert.match(nav,/<a href="organizing"[^>]*><u>O<\/u>rganizing<\/a>/,file)
    assert.match(nav,/<a href="cv\.pdf"[^>]*><u>C<\/u>V<\/a>/,file)
    assert.doesNotMatch(nav,/id="help"|\{\{/i,file)
    assert.doesNotMatch(html,/id="(?:manual|hint|status)"|\{\{header\}\}/,file)
    const footer=html.match(/<footer>([\s\S]*?)<\/footer>/)?.[1]
    assert.match(footer,/id="palette"[\s\S]*id="position"[\s\S]*id="scale"/,file)
    const active=html.match(/<body data-page="([^"]+)"/)[1]
    if(active!=='pdf'){
      const slug=file==='index.html'?'':encodeURIComponent(file.slice(0,-5))
      assert(published.includes(`rel="canonical" href="https://micah-li.github.io/${slug}"`),file)
    }
    assert.equal(html.includes('src="assets/mobius.js"'),active==='index',file)
    assert.equal(html.includes('class="mobius"'),active==='index',file)
    assert.deepEqual([...nav.matchAll(/href="([^"]+)" aria-current="page"/g)].map(m=>m[1]),active==='pdf'?[]:[active==='index'?'./':active],file)
    assert.equal(html.includes('id="pdf-toolbar"'),active==='pdf',file)
    assert.equal(html.includes('src="assets/pdf-viewer.js"'),active==='pdf',file)
    for(const [root,page] of [['dist',html],['.',published]]){
      for(const [,href] of page.matchAll(/(?:href|src)="([^"]+)"/g)){
        if(/^(#|\w+:)/.test(href)) continue
        const to=decodeURIComponent(href.split(/[?#]/)[0].replaceAll('&amp;','&'))
        assert(!to.endsWith('.html'),file+' links to a legacy URL: '+href)
        const filename=to==='./'?'index.html':files.includes(to+'.html')?to+'.html':to
        const target=root==='dist'?filename:publishedPath(filename)
        assert(!to.startsWith('/')&&existsSync(join(dir,root,target)),root+'/'+file+' has a missing or absolute link to '+href)
      }
    }
  }
}
try {
  for(const file of ['build.mjs','templates','assets','content','vendor']) cpSync(join(src,file),join(dir,file),{recursive:true})
  assert(!existsSync(join(src,'.nojekyll')),'The root .nojekyll file disables page permalinks')
  for(const script of ['assets/paint.js','assets/interface.js','assets/mobius.js','assets/pdf-viewer.js']) execFileSync(process.execPath,['--check',script],{cwd:dir})
  build()
  assert(readFileSync(join(dir,'dist/cv.pdf')).equals(readFileSync(join(src,'content/cv.pdf'))))
  const about=read('index.html').match(/<main>([\s\S]*?)<\/main>/)[1]
  for(const section of ['Teaching','Organizing']){
    const id=section.toLowerCase()
    assert(about.includes('href="'+id+'"'))
    const page=read(id+'.html')
    assert(page.includes('data-page="'+id+'"'))
    assert(page.includes('<h1>'+section+'</h1>'))
    assert.equal(page.includes('<details class="grading">'),id==='teaching')
    assert.equal(page.includes('Student Topology &amp; Geometry Seminar'),id==='organizing')
  }
  assert.match(read('paint.html'), /data-page="paint"/)
  assert.match(read('index.html'), /href="paint"/)
  assert.match(readPublished('index.html'),/href="blog">blog<\/a>/)
  const portrait=read('index.html').match(/<button [^>]*class="portrait"[^>]*>([\s\S]*?)<\/button>/)?.[1]
  assert.match(portrait,/<img src="micah-prof\.jpg"[^>]*>\s*<img src="micah-photo\.jpg"[^>]*aria-hidden="true"/)
  assert.doesNotMatch(portrait,/<img src="micah-prof\.jpg"[^>]*aria-hidden="true"/)
  const blog=read('blog.html').match(/<main>([\s\S]*?)<\/main>/)[1]
  assert.doesNotMatch(blog,/<h2>PDFs<\/h2>|href="cv\.pdf"/)
  const math=blog.match(/<h2>Mathematics<\/h2>([\s\S]*?)<\/section>/)?.[1] || ''
  const groups=mathSections(math)
  assert.deepEqual(Object.keys(groups),['Algebra','Analysis','Geometry','Topology','Daily Diary'])
  const postsDir=join(dir,'content/posts/math')
  const posts=existsSync(postsDir)?readdirSync(postsDir).filter(name=>!name.startsWith('.') && /\.md$/i.test(name)):[]
  const postLinks=[...math.matchAll(/href="math-([^"]+)"/g)]
  const published=posts.filter(name=>{
    const source=readFileSync(join(postsDir,name),'utf8')
    const front=source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] || ''
    if(!/^draft:\s*["']?true["']?\s*$/im.test(front)) return true
    assert(!existsSync(join(dir,'dist','math-'+name.slice(0,-3)+'.html')),name+' draft was built')
    return false
  })
  assert.deepEqual(postLinks.map(m=>decodeURIComponent(m[1])).sort(),published.map(name=>name.slice(0,-3)).sort())
  const links=[...math.matchAll(/href="pdfs\/([^"]+)"[^>]*>[^<]+<\/a> \(PDF\)/g)]
  const pdfDir=join(dir,'content/pdfs')
  const pdfs=existsSync(pdfDir)?readdirSync(pdfDir).filter(name=>!name.startsWith('.') && /\.pdf$/i.test(name)):[]
  const titles=join(pdfDir,'titles.json')
  const metadata=existsSync(titles)?JSON.parse(readFileSync(titles,'utf8')):{}
  const listed=pdfs.filter(name=>metadata[name]?.blog!==false)
  assert.deepEqual(links.map(m=>decodeURIComponent(m[1])).sort(),listed.sort())
  assert.equal(blog.match(/\(PDF\)/g)?.length ?? 0,listed.length)
  for(const name of pdfs) assert(existsSync(join(dir,'dist/pdfs',name)))
  for(const root of ['dist','.']){
    const from=root==='dist'?read:readPublished
    const pdfLinks=html=>[...html.matchAll(/href="([^"]+\.pdf)"/gi)].map(m=>m[1])
    const sources=new Set(['index.html','research.html','teaching.html','organizing.html','blog.html'].flatMap(name=>pdfLinks(from(name))))
    const viewer=from('pdf.html')
    assert.match(viewer,/<a id="pdf-back"[^>]*>.*?<span id="pdf-back-label">Back<\/span>\s*<\/a>/s)
    assert.deepEqual(new Set(pdfLinks(viewer.match(/<div id="pdf-files"[^>]*>(.*?)<\/div>/s)[1])),sources)
    for(const resource of ['pdf.min.mjs','pdf.worker.min.mjs','LICENSE']) assert(existsSync(join(dir,root,'assets/pdfjs',resource)))
  }
  for(const name of ['system.ttf','system-bold.ttf']) assert(existsSync(join(dir,'dist/assets',name)))
  const gallery=join(dir,'content/gallery')
  const captions=JSON.parse(readFileSync(join(gallery,'captions.json'),'utf8'))
  const personal=read('misc.html')
  const mathGallery=read('misc-6.html')
  assert.match(personal,/<p class="pages"><strong aria-current="page">Personal<\/strong> <a href="misc-6">Math Objects<\/a><\/p>/)
  assert.match(mathGallery,/<p class="pages"><a href="misc">Personal<\/a> <strong aria-current="page">Math Objects<\/strong><\/p>/)
  const photos=[...personal.matchAll(/<img src="gallery\/([^"]+)"/g)].map(([,path])=>decodeURIComponent(path))
  assert.equal(new Set(photos).size,photos.length)
  assert(photos.every(path=>!path.startsWith('Math Objects/')))
  for(const path of Object.keys(captions)){
    if(!path.startsWith('Math Objects/')) assert(photos.includes(path),path)
  }
  for(const [i,anchor] of ['ben-barnes-concert','berlin','crochet-kirby','stanford'].entries()){
    assert(read(`misc-${i+2}.html`).includes(`content="0;url=misc#${anchor}"`))
  }
  const objects=[...mathGallery.matchAll(/<figure><a href="([^"]+)"><img src="\1" alt="[^"]+"><\/a><figcaption>(.*?)<\/figcaption><\/figure>/g)]
  assert.deepEqual(objects.map(([,url])=>url.split('.').pop()),['gif','svg','png','jpg','png','png','png','png','png'])
  const galleryPath=url=>decodeURIComponent(url).slice('gallery/'.length)
  assert.deepEqual(objects.slice(4).map(([,url])=>captions[galleryPath(url)].license.name),
    ['CC0 1.0','CC BY-SA 4.0','CC BY-SA 4.0','CC BY-SA 4.0','CC BY-SA 3.0'])
  for(const [,url,caption] of objects){
    const path=galleryPath(url)
    const info=captions[path]
    assert(path.startsWith('Math Objects/'))
    assert(caption.startsWith(info.caption))
    assert(caption.includes(`<a href="${info.source}">${info.author}</a>`))
    if(info.original) assert(caption.includes(`<a href="${info.original.source}">${info.original.author}</a>`))
    if(info.license) assert(caption.includes(`<a href="${info.license.url}">${info.license.name}</a>`))
    assert(readFileSync(join(dir,'dist',decodeURIComponent(url))).equals(readFileSync(join(gallery,path))))
  }
  rmSync(gallery,{recursive:true,force:true});mkdirSync(gallery)
  for(const album of ['A & B','Second album']){
    mkdirSync(join(gallery,album))
    writeFileSync(join(gallery,album,'1 sample.svg'),'<svg xmlns="http://www.w3.org/2000/svg"/>')
  }
  writeFileSync(join(gallery,'captions.json'),JSON.stringify({'A & B/1 sample.svg':{alt:'First album photo'}}))
  build()
  assert.match(read('misc.html'),/<strong aria-current="page">A &amp; B<\/strong>/)
  assert.match(read('misc.html'),/href="misc-2">Second album<\/a>/)
  assert.match(read('misc.html'),/src="gallery\/A%20%26%20B\/1%20sample.svg" alt="First album photo"/)
  assert.match(read('misc-2.html'),/src="gallery\/Second%20album\/1%20sample.svg" alt="1 sample"/)
  assert.doesNotMatch(read('misc-2.html'),/First album photo/)
  rmSync(gallery,{recursive:true});mkdirSync(gallery)
  for(let i=1;i<=10;i++) writeFileSync(join(gallery,i+' sample.svg'),'<svg xmlns="http://www.w3.org/2000/svg"/>')
  writeFileSync(join(gallery,'captions.json'),JSON.stringify({'1 sample.svg':'A & B','10 sample.svg':{alt:'An image'}}))
  for(const section of ['math','other']){
    const folder=join(dir,'content/posts',section)
    mkdirSync(folder,{recursive:true})
    writeFileSync(join(folder,'test.md'),'# First post\n\nA **bold** word and `$y$` as code.')
  }
  writeFileSync(join(dir,'content/posts/math/diary.md'),String.raw`---
title: "Limits & sums"
date: 2026-07-14
section: Algebra
excerpt: "A short note."
---
## Example

- A sequence $x_{n+1}$.
  $\begin{align*}
    a &= b \\
    c &= d
  \end{align*}$

$$x^2$$`)
  build()
  for(const section of ['math','other']) assert.match(read(section+'-test.html'),/<strong>bold<\/strong>/)
  assert.match(read('math-test.html'),/<code>\$y\$<\/code>/)
  const diary=read('math-diary.html')
  const sections=mathSections(read('blog.html'))
  assert.match(sections.Algebra,/href="math-diary">Limits &amp; sums<\/a>/)
  assert.match(sections['Daily Diary'],/href="math-test"/)
  assert.match(read('blog.html'),/<h2>Not math<\/h2><ul>[\s\S]*?href="other-test"/)
  assert.match(diary,/href="blog">Back to Blog<\/a>/)
  assert.match(diary,/<h1>Limits &amp; sums<\/h1>/)
  assert.match(diary,/<time datetime="2026-07-14">July 14, 2026<\/time>/)
  assert.match(diary,/<meta name="description" content="A short note.">/)
  assert.match(diary,/<link rel="stylesheet" href="assets\/katex\/katex.min.css">/)
  assert.equal(diary.match(/class="katex"/g).length,3)
  assert.equal(diary.match(/class="katex-display"/g).length,2)
  assert.doesNotMatch(diary,/katex-error|title: "Limits|excerpt: "/)
  assert.equal(read('misc.html').match(/<figure>/g).length,9)
  assert.equal(read('misc-2.html').match(/<figure>/g).length,1)
  assert.match(read('misc.html'),/<figcaption>A &amp; B<\/figcaption>/)
  assert.match(read('misc-2.html'),/alt="An image"/)
  assert.doesNotMatch(read('misc-2.html'),/<figcaption>/)
  rmSync(join(gallery,'captions.json'))
  rmSync(join(gallery,'10 sample.svg'))
  writeFileSync(join(postsDir,'diary.md'),'---\ndraft: true\n---\n# Hidden diary entry')
  build()
  assert.doesNotMatch(read('blog.html'),/math-diary|Hidden diary entry/)
  assert(!existsSync(join(dir,'dist/math-diary.html')))
  assert(!existsSync(join(dir,'pages/math-diary.html')))
  assert(!existsSync(join(dir,'pages/misc-2.html')))
  assert.doesNotMatch(read('misc.html'),/<figcaption>/)
  console.log('Build, links, CV, Mathematics PDFs, Markdown, math rendering and gallery tests passed.')
}finally {
  rmSync(dir,{recursive:true,force:true})
}

// Keep .html files for GitHub Pages and old bookmarks, but link to their short URLs.
import {readFileSync, writeFileSync, readdirSync, rmSync, cpSync, mkdirSync, existsSync} from 'node:fs'
import {marked} from './vendor/marked.mjs'
import katex from './vendor/katex.min.cjs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))

const site = "Micah’s Homepage"
const pages = {index:'About', research:'Research', teaching:'Teaching', organizing:'Organizing', blog:'Blog', misc:'Misc.'}
const pageURL = id => id==='index' ? './' : encodeURIComponent(id)
const read = path => readFileSync(path, 'utf8')
const escape = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const files = (dir,pattern) => readdirSync(dir,{withFileTypes:true}).filter(f=>f.isFile() && !f.name.startsWith('.') && pattern.test(f.name)).map(f=>f.name).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
const pretty = name => name.replace(/\.[^.]+$/,'').replace(/[-_]/g,' ')
// Include the shared header once, then fill in the active links for each page.
const header = read('templates/header.html').trimEnd().replaceAll('\n', '\n    ')
const layout = read('templates/layout.html').replace('{{header}}', () => header)
const out = 'dist/'
rmSync(out,{recursive:true,force:true})
mkdirSync(out)
cpSync('assets',out+'assets',{recursive:true})
cpSync('content/micah-prof.jpg',out+'micah-prof.jpg')
cpSync('content/micah-photo.jpg',out+'micah-photo.jpg')
cpSync('content/cv.pdf',out+'cv.pdf')
writeFileSync(out+'.nojekyll','')
function page(file, active, content, title=pages[active], description='') {
  const nav = Object.entries(pages).map(([id,label])=>
    `<a href="${pageURL(id)}"${id===active?' aria-current="page"':''}><u>${label[0]}</u>${label.slice(1)}</a>`).join('\n      ')
  const pageHead = [
    active!=='pdf' && `<link rel="canonical" href="https://micah-li.github.io/${file==='index'?'':pageURL(file)}">`,
    description && `<meta name="description" content="${escape(description)}">`,
    content.includes('class="katex"') && '<link rel="stylesheet" href="assets/katex/katex.min.css">',
    active==='index' && '<script defer src="assets/mobius.js"></script>',
    active==='pdf' && '<link rel="stylesheet" href="assets/pdf-viewer.css">',
    active==='pdf' && '<script defer src="assets/pdf-viewer.js"></script>'
  ].filter(Boolean).join('\n  ')
  const fields = {site:escape(site),title:escape(title),page:active,nav,content,pageHead,paintCurrent:active==='paint'?' aria-current="page"':''}
  fields.pdfToolbar = active==='pdf' ? '\n'+read('templates/pdf-toolbar.html').trimEnd() : ''
  writeFileSync(out+file+'.html',layout.replace(/\{\{(\w+)\}\}/g,(_,key)=>fields[key]))
}
page('index','index',read('content/about.html'))
page('research','research',read('content/research.html'))
page('teaching','teaching',read('content/teaching.html'))
page('organizing','organizing',read('content/organizing.html'))
page('paint','paint','','Blank canvas')

// Tokenize TeX before Markdown can interpret its subscripts, stars or backslashes.
marked.use({extensions:[{
  name:'math', level:'inline',
  start(src) { return src.indexOf('$') },
  tokenizer(src) {
    const match=/^(\${1,2})((?:\\[\s\S]|[^$\\])+?)\1/.exec(src)
    if(!match) return
    const text=match[2].trim()
    const displayMode=match[1]==='$$' || text.startsWith('\\begin{align')
    return {type:'math',raw:match[0],text,displayMode}
  },
  renderer({text,displayMode}) {
    return katex.renderToString(text,{displayMode})
  }
}]})

// Posts use simple, single-line metadata fields.
function readPost(dir,name) {
  const source=read(dir+'/'+name).trim().replaceAll('\r\n','\n')
  const front=source.match(/^---\n([\s\S]*?)\n---(?:\n|$)/)
  const meta={}
  if(front) {
    for(const [,key,value] of front[1].matchAll(/^(title|date|excerpt|section|draft):[ \t]*(.*)$/gm)) {
      meta[key]=value.trim().replace(/^(["'])(.*)\1$/,'$2')
    }
  }
  if(meta.draft?.toLowerCase()==='true') return null
  const md=source.slice(front?.[0].length || 0).trim()
  const heading=md.match(/^# +([^\n]+)/)
  const title=meta.title || heading?.[1].trim() || pretty(name)
  const date=meta.date || name.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || ''
  return {name,title,date,excerpt:meta.excerpt,section:meta.section,md,heading}
}

const longDate=new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'UTC'})
function posts(category) {
  const dir='content/posts/'+category
  if(!existsSync(dir)) return []
  const entries=files(dir,/\.md$/i).reverse().map(name=>readPost(dir,name)).filter(Boolean)
  entries.sort((a,b)=>b.date.localeCompare(a.date))
  return entries.map(({name,title,date,excerpt,section,md,heading})=>{
    const file=category+'-'+name.slice(0,-3)
    const formatted=date && longDate.format(new Date(date))
    const datedTitle=formatted && title.replace(/(\d)(st|nd|rd|th)\b/g,'$1')===formatted
    const stamp=formatted && !datedTitle ? `<time datetime="${escape(date)}">${formatted}</time>` : ''
    const top=`<div class="post-meta"><a href="blog">Back to Blog</a>${stamp}</div>`
    const body=(heading?'':'<h1>'+escape(title)+'</h1>')+marked.parse(md)
    page(file,'blog',`<article>${top}${body}</article>`,title,excerpt)
    const html=`<li><a href="${pageURL(file)}">${escape(title)}</a></li>`
    return {name,section,html}
  })
}
const pdfDir='content/pdfs/'
const titles=existsSync(pdfDir+'titles.json')?JSON.parse(read(pdfDir+'titles.json')):{}
const documents=existsSync(pdfDir)?files(pdfDir,/\.pdf$/i):[]
for(const name of documents) cpSync(pdfDir+name,out+'pdfs/'+name)
// Keep the original publication URL working after the repository rename.
const poster = 'ClosestPointExteriorCalculus__SigAsiaPosterAbstract_.pdf'
cpSync(pdfDir+poster,out+'files/'+poster)
const pdfs=documents.filter(name=>titles[name]?.blog!==false)
  .map(name=>{
    const info=titles[name]
    const title=typeof info==='string'?info:info?.title || pretty(name)
    return {name,title,section:info?.section || 'Geometry'}
  })
  .sort((a,b)=>a.title.localeCompare(b.title,'en',{numeric:true}))
  .map(({name,title,section})=>{
    const html=`<li><a href="pdfs/${encodeURIComponent(name)}" target="_blank" rel="noopener">${escape(title)}</a> (PDF)</li>`
    return {name,title,section,html}
  })
// The viewer can only load the PDFs already linked from this site.
const pdfLinks = [
  ['cv.pdf','Curriculum vitae'],
  ['files/'+poster,titles[poster]?.title || pretty(poster)],
  ...pdfs.map(({name,title})=>['pdfs/'+encodeURIComponent(name),title])
].map(([url,title])=>`<li><a href="${url}">${escape(title)}</a></li>`).join('\n')
page('pdf','pdf',`<div id="pdf-status" role="status">Opening PDF…</div>
  <div id="pdf-files" hidden><h1>PDFs</h1><ul>${pdfLinks}</ul></div>
  <div id="pdf-pages"></div>`,'PDF viewer')
function blogSection(heading,items,collapsible=false) {
  if(!items.length) return ''
  const list=`<ul>${items.map(item=>item.html).join('\n')}</ul>`
  if(collapsible) return `<details open><summary><h3>${heading}</h3></summary>${list}</details>`
  return `<h2>${heading}</h2>${list}`
}
const mathSections=new Map([['Algebra',[]],['Analysis',[]],['Geometry',[]],['Topology',[]],['Daily Diary',[]]])
for(const item of [...posts('math'),...pdfs]) {
  const section=item.section || 'Daily Diary'
  if(!mathSections.has(section)) throw new Error(`Unknown math section "${section}" in ${item.name}`)
  mathSections.get(section).push(item)
}
const math=[...mathSections].map(([heading,items])=>blogSection(heading,items,true)).join('\n').trim()
page('blog','blog','<h1>Blog</h1>'+
  (math ? `<section class="math-topics"><h2>Mathematics</h2>${math}</section>` : '')+
  blogSection('Not math',posts('other')))

const dir = 'content/gallery/'
const captions = existsSync(dir+'captions.json')?JSON.parse(read(dir+'captions.json')):{}
const folders = existsSync(dir) ? readdirSync(dir,{withFileTypes:true})
  .filter(entry=>entry.isDirectory() && !entry.name.startsWith('.'))
  .map(entry=>entry.name).sort((a,b)=>a.localeCompare(b,'en',{numeric:true})) : []
function galleryImages(folder){
  const prefix=folder?folder+'/':''
  return existsSync(dir+prefix) ? files(dir+prefix,/\.(jpe?g|png|gif|webp|svg|avif)$/i).map(name=>prefix+name) : []
}
// Keep the original photo paths and send old album bookmarks to the matching photo.
const formerAlbums = ['Arizona','Ben Barnes concert','Berlin','Crochet Kirby','Stanford']
const gallery = n => n===0?'misc':'misc-'+(n+1)
const galleryPages = []
const anchors = new Map()
const personal = formerAlbums.flatMap((folder,i)=>{
  const images=galleryImages(folder)
  if(i && images.length){
    const id=folder.toLowerCase().replaceAll(' ','-')
    anchors.set(images[0],id)
    const target='misc#'+id
    writeFileSync(out+gallery(i)+'.html',`<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<script>if(location.protocol==='file:') location.replace('misc.html#${id}')</script>
<meta http-equiv="refresh" content="0;url=${target}">
<title>Personal · ${site}</title></head><body><a href="${target}">Go to Personal</a></body></html>
`)
  }
  return images
})
personal.push(...galleryImages('Personal'))
if(personal.length) galleryPages.push({file:'misc',album:'Personal',title:'Personal',images:personal})
// Keep Math Objects at /misc-6, including its original .html alias.
let nextPage=personal.length?formerAlbums.length:0
const albums=folders.filter(name=>!formerAlbums.includes(name) && name!=='Personal' && name!=='Math Objects')
for(const album of ['Math Objects','',...albums]){
  const pictures=galleryImages(album)
  for(let start=0;start<pictures.length;start+=9){
    const label=album || (folders.length?'Other':'')
    const number=pictures.length>9?start/9+1:''
    const title=[label,number].filter(Boolean).join(' ')
    galleryPages.push({file:gallery(nextPage++),album,title,images:pictures.slice(start,start+9)})
  }
}
if(!galleryPages.length) galleryPages.push({file:'misc',title:'',images:[]})
const pictureCount=galleryPages.reduce((total,page)=>total+page.images.length,0)
const creditLink = ({source,author}) => `<a href="${escape(source)}">${escape(author)}</a>`
for(const {file,album='',title,images} of galleryPages){
  const items=images.map((name,i)=>{
    cpSync(dir+name,out+'gallery/'+name)
    const url='gallery/'+name.split('/').map(encodeURIComponent).join('/')
    const info=captions[name]||''
    const caption=typeof info==='string'?info:info.caption
    const alt=info.alt || caption || pretty(name.split('/').pop())
    const credit=info.source ? creditLink(info) : ''
    const attribution=info.original ? `<span>${creditLink(info.original)}, color by ${credit}</span>` : credit
    const license=info.license ? ` <a href="${escape(info.license.url)}">${escape(info.license.name)}</a>` : ''
    const byline=credit ? `<small>${attribution}${license}</small>` : ''
    const label=caption ? `<figcaption>${escape(caption)}${byline}</figcaption>` : ''
    const anchor=anchors.has(name)?` id="${anchors.get(name)}"`:''
    const lazy=album==='Personal' && i>=6?' loading="lazy"':''
    return `<figure${anchor}><a href="${url}"><img src="${url}" alt="${escape(alt)}"${lazy}></a>${label}</figure>`
  })
  const links=galleryPages.map(item=>item.file===file
    ? `<strong aria-current="page">${escape(item.title)}</strong>`
    : `<a href="${pageURL(item.file)}">${escape(item.title)}</a>`)
  const pager=title?`<p class="pages">${links.join(' ')}</p>`:''
  page(file,'misc',`<h1>Misc.</h1>${pager}<div class="gallery" data-album="${escape(album)}">${items.join('\n')}</div>
    <dialog id="lightbox" aria-labelledby="album-title">
      <div class="titlebar"><strong id="album-title">${escape(title||'Misc.')}</strong><button class="raised close" aria-label="Close image"></button></div>
      <img alt="">
      <div class="viewer"><button class="raised" id="previous">Previous</button><span aria-live="polite"></span><button class="raised" id="next">Next</button></div>
    </dialog>`,title?'Misc. – '+title:'Misc.')
}

// Keep the public URLs flat while grouping generated pages in the repository.
// Liquid must leave the pre-rendered math and code examples untouched.
const generated = '<!-- Generated by build.mjs. Edit the source files and rebuild. -->'
const pagesBuilt = files(out,/\.html$/)
mkdirSync('pages',{recursive:true})
for(const file of pagesBuilt) {
  const html = read(out+file)
    .replace(/\b(href|src)="(?=micah-(?:photo|prof)\.jpg"|cv\.pdf"|gallery\/|pdfs\/)/g, '$1="content/')
    .replace(/[ \t]+$/gm, '')
    .replace('<!doctype html>', '<!doctype html>\n'+generated)
  if(file==='index.html'){
    writeFileSync(file,html)
  } else {
    const permalink=JSON.stringify('/'+encodeURIComponent(file))
    const body=html.trimEnd().replace(/{%\s*endraw\s*%}/g, token=>'&#123;'+token.slice(1))
    writeFileSync('pages/'+file,`---\npermalink: ${permalink}\n---\n{% raw %}${body}{% endraw %}\n`)
  }
}
for(const file of files('pages',/\.html$/)) {
  if(!pagesBuilt.includes(file) && read('pages/'+file).includes(generated)) rmSync('pages/'+file)
}
cpSync(out+'files/'+poster,'files/'+poster)
console.log('Built '+pagesBuilt.length+' pages, '+pictureCount+' gallery images, '+pdfs.length+' blog PDFs and the CV for GitHub Pages and dist/.')

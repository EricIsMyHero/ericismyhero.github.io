// Produce public playlist candidates for editorial review. No automatic publication.
import fs from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {pathToFileURL} from 'node:url'

function* walk(obj) {
  if (!obj || typeof obj !== 'object') return
  yield obj
  for (const child of Object.values(obj)) yield* walk(child)
}
export function playlists(data) {
  const found = new Map()
  for (const {lockupViewModel:v,playlistRenderer:p} of walk(data)) {
    const m=v?.metadata?.lockupMetadataViewModel
    const id=p?.playlistId || v?.contentId
    if (!/^PL[\w-]{12,48}$/.test(id)) continue
    const title=m?.title?.content || p?.title?.simpleText
    const by=m?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content || p?.shortBylineText?.runs?.[0]?.text
    if (title && by) found.set(id,[id,title,by])
  }
  return [...found.values()]
}
async function page(path) {
  const response=await fetch('https://www.youtube.com/'+path,{headers:{connection:'close'},signal:AbortSignal.timeout(10000)})
  if (!response.ok) throw Error('HTTP '+response.status)
  const html=await response.text()
  const initial=html.match(/var ytInitialData = (\{.*?\});<\/script>/s)
  if (!initial) throw Error('Page not available')
  return JSON.parse(initial[1])
}
async function build() {
  const out={}
  Object.assign(out,JSON.parse(fs.readFileSync('candidates.json')))
  const queries=JSON.parse(fs.readFileSync('tools/subjects.json'))
  let errors=0
  for(const q of queries) {
    if (Array.isArray(out[q]) && out[q].length) continue
    try {
      const data=await page('results?sp=EgIQAw%253D%253D&search_query='+encodeURIComponent(q))
      out[q]=playlists(data).slice(0,12)
      errors=0
    } catch(e) {
      out[q]=e.cause?.code || e.message
      if(++errors>=4) break
    }
    await delay(1000)
  }
  fs.writeFileSync('candidates.json',JSON.stringify(out,null,2)+'\n')
}
if (import.meta.url===pathToFileURL(process.argv[1]).href) { await build(); await verify() }
export function lessons(data) {
  const found=new Map()
  for (const {playlistVideoRenderer:v,lockupViewModel:m} of walk(data.contents || data)) {
    const label=m?.metadata?.lockupMetadataViewModel?.title?.content
    if (label && /^[\w-]{11}$/.test(m?.contentId)) found.set(m.contentId,label)
    if (v?.isPlayable===false || !/^[\w-]{11}$/.test(v?.videoId)) continue
    const title=v.title?.runs?.[0]?.text || v.title?.simpleText
    if (title) found.set(v.videoId,title)
  }
  return [...found]
}
async function verify() {
  const out={}
  if (fs.existsSync('lessons.json')) Object.assign(out,JSON.parse(fs.readFileSync('lessons.json')))
  const selected=JSON.parse(fs.readFileSync('tools/selection.json'))
  const more=Object.values(JSON.parse(fs.readFileSync('candidates.json'))).slice(87).filter(Array.isArray).flatMap(group=>group.slice(0,3).map(row=>row[0]))
  for (const id of [...selected,...more]) {
    if(out[id]?.lessons?.length) continue
    if(!/^PL[\w-]{12,48}$/.test(id)) throw Error('Unexpected playlist ID')
    try {
      const data=await page('playlist?list='+id)
      const m=data.metadata?.playlistMetadataRenderer
      const rows=lessons(data)
      const schema=rows.length?undefined:[...new Set([...walk(data.contents)].flatMap(v=>Object.keys(v)).filter(k=>/Renderer$|ViewModel$/.test(k)))]
      out[id]={title:m?.title,lessons:rows,schema}
    } catch(e) {
      out[id]={error:e.message}
    }
    await delay(1000)
  }
  fs.writeFileSync('lessons.json',JSON.stringify(out,null,2)+'\n')
}

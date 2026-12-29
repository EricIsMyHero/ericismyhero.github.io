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
  const response=await fetch('https://www.youtube.com/'+path,{signal:AbortSignal.timeout(12000)})
  if (!response.ok) throw Error('HTTP '+response.status)
  const html=await response.text()
  const initial=html.match(/var ytInitialData = (\{.*?\});<\/script>/s)
  if (!initial) throw Error('Page not available')
  return JSON.parse(initial[1])
}
async function build() {
  const out={}
  const queries=JSON.parse(fs.readFileSync('tools/subjects.json'))
  let errors=0
  for(const q of queries) {
    try {
      const data=await page('results?sp=EgIQAw%253D%253D&search_query='+encodeURIComponent(q))
      out[q]=playlists(data).slice(0,12)
      if(!out[q].length && ++errors>=5) break
    } catch(e) {
      out[q]=e.message
      if(++errors>=4) break
    }
    await delay(1250)
  }
  fs.writeFileSync('candidates.json',JSON.stringify(out,null,2)+'\n')
}
if (import.meta.url===pathToFileURL(process.argv[1]).href) await build()

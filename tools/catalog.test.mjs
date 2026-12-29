import { test } from 'node:test'
import assert from 'node:assert/strict'
import { playlists } from './catalog.mjs'

test('reads only playlists with their source and skips repeated shelves', () => {
 const item={lockupViewModel:{contentType:'LOCKUP_CONTENT_TYPE_PLAYLIST',contentId:'PL221E2BBF13BECF6C',metadata:{lockupMetadataViewModel:{title:{content:'Linear algebra'},metadata:{contentMetadataViewModel:{metadataRows:[{metadataParts:[{text:{content:'MIT'}}]}]}}}}}}
 assert.deepEqual(playlists([item,item,{playlistRenderer:{playlistId:'123'}}]),[['PL221E2BBF13BECF6C','Linear algebra','MIT']])
})

import { lessons } from './catalog.mjs'
test('only includes playable lessons in order, without duplicates', () => {
 const item = {playlistVideoRenderer:{videoId:'12345678901',isPlayable:true,title:{runs:[{text:'Intro'}]}}}
 assert.deepEqual(lessons([item,item,{playlistVideoRenderer:{videoId:'ABCDEFGHIJK',isPlayable:false}}]),[['12345678901','Intro']])
})
test('modern playlist video layout',()=>{
 assert.deepEqual(lessons([{lockupViewModel:{contentId:'abcdefghijk',contentType:'LOCKUP_CONTENT_TYPE_VIDEO',metadata:{lockupMetadataViewModel:{title:{content:'First'}}}}}]),[['abcdefghijk','First']])
})

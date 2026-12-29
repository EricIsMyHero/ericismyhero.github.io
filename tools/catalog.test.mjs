import { test } from 'node:test'
import assert from 'node:assert/strict'
import { playlists } from './catalog.mjs'

test('reads only playlists with their source and skips repeated shelves', () => {
 const item={lockupViewModel:{contentType:'LOCKUP_CONTENT_TYPE_PLAYLIST',contentId:'PL221E2BBF13BECF6C',metadata:{lockupMetadataViewModel:{title:{content:'Linear algebra'},metadata:{contentMetadataViewModel:{metadataRows:[{metadataParts:[{text:{content:'MIT'}}]}]}}}}}}
 assert.deepEqual(playlists([item,item,{playlistRenderer:{playlistId:'123'}}]),[['PL221E2BBF13BECF6C','Linear algebra','MIT']])
})

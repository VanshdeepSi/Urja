import assert from 'node:assert/strict'
import { test } from 'node:test'
import { streamSource } from '../src/site/streams.ts'

test('YouTube watch, share, live, shorts and embed URLs produce the same private embed', () => {
  for (const path of [
    'www.youtube.com/watch?v=abc-123_456&t=23', 'youtu.be/abc-123_456?si=share',
    'youtube.com/live/abc-123_456', 'm.youtube.com/shorts/abc-123_456',
    'www.youtube-nocookie.com/embed/abc-123_456',
  ]) {
    const source = streamSource('https://' + path)
    assert.equal(source?.player, 'youtube')
    assert.equal(source.embed, 'https://www.youtube-nocookie.com/embed/abc-123_456')
  }
})

test('rejects invalid or non-HTTPS sources and only allows relative previews in development', () => {
  for (const value of [null, '', 'bad url', 'https://example.com/stream', 'http://example.org/live', '/preview.mp4']) assert.equal(streamSource(value), null)
  assert.equal(streamSource('/preview.mp4', 'http://localhost:5173')?.player, 'video')
})

test('other stream types retain their own players', () => {
  assert.equal(streamSource('https://example.org/live.m3u8?lang=en')?.player, 'hls')
  assert.equal(streamSource('https://example.org/clip.webm')?.player, 'video')
  assert.equal(streamSource('https://youtube.com/@channel/live')?.player, 'external')
  assert.equal(streamSource('https://youtube.com/watch?v=short')?.player, 'external')
})

/*
 * Bible Quiz Game service worker.
 * Cache-first with network fallback: the whole game (board, question bank,
 * audio) works offline, and navigations fall back to the cached shell.
 * Bump CACHE_NAME whenever the precached shell changes.
 */

const CACHE_NAME = 'bible-quiz-v3';

const APP_SHELL = [
  '.',
  'index.html',
  'manifest.json',
  'css/styles.css',
  'js/game.js',
  'js/vendor/three.min.js',
  'Christian_Bible_Knowledge_Question_Bank_Converted.md',
  'assets/images/bible_snakes_and_ladders_board-600.webp',
  'assets/images/bible_snakes_and_ladders_board-1200.webp',
  'assets/images/bible_snakes_and_ladders_board-600.png',
  'assets/images/bible_snakes_and_ladders_board-1200.png',
  'assets/images/player11.png',
  'assets/images/player22.png',
  'assets/images/avatar-male-1.svg',
  'assets/images/avatar-male-2.svg',
  'assets/images/avatar-female-1.svg',
  'assets/images/avatar-female-2.svg',
  'assets/images/icon-192.png',
  'assets/images/icon-512.png',
  'assets/audio/background-music.mp3',
  'assets/audio/dice.mp3',
  'assets/audio/ladder.mp3',
  'assets/audio/question.mp3',
  'assets/audio/spill.mp3',
  'assets/audio/win.mp3',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      // Cache each URL independently so one 404 can't fail the whole install.
      Promise.allSettled(APP_SHELL.map(url => cache.add(url)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first, fall back to the cached shell offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match('index.html').then(res => res || caches.match('.'))
      )
    );
    return;
  }

  // Everything else: cache-first, then network (and cache the response).
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }).catch(() =>
        // Nothing cached and the network is gone. Fail explicitly: returning
        // `cached` here would always be undefined (a hit already returned
        // above), which surfaces as an opaque TypeError instead of a response.
        new Response('', { status: 504, statusText: 'Offline and not cached' })
      );
    })
  );
});

/*
 * Bible Quiz Game service worker.
 * Network-first with cache fallback: players always get fresh files when
 * online, and the whole game (board, question bank, audio) works offline.
 */

const CACHE_NAME = 'bible-quiz-v2';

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
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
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

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then(cached =>
          cached || (request.mode === 'navigate' ? caches.match('index.html') : undefined)
        )
      )
  );
});

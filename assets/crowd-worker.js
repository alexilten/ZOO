/* A worker around crowd-host.js. ?role=live or ?role=day; v keeps the files in step with the page. */
const q = new URLSearchParams(self.location.search), v = q.get('v') ? '?v=' + q.get('v') : '';
self.window = self;
importScripts('building.js' + v, 'crowd-data.js' + v, 'crowd.js' + v, 'crowd-host.js' + v);
const host = new self.CrowdHost[q.get('role') === 'day' ? 'Day' : 'Live']((m, t) => self.postMessage(m, t || []));
self.onmessage = e => host.on(e.data);
self.postMessage({ k: 'up' });

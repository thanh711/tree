// Lưu file app xuống máy để mở được khi mất mạng. Dữ liệu do js/api.js lưu riêng. 
 // Ưu tiên mạng nên cập nhật app không cần đổi số phiên bản. 
 const CACHE = 'familytree-app'; 
 const FILES = [ 
 './', 'index.html', 'manifest.json', 'icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 
 'css/style.css', 'js/config.js', 'js/mock-data.js', 'js/api.js', 'js/photo.js', 
 'js/layout.js', 'js/render.js', 'js/app.js' 
 ]; 

 self.addEventListener('install', function (event) { 
 event.waitUntil(caches.open(CACHE).then(function (cache) { return cache.addAll(FILES); }) 
 .then(function () { return self.skipWaiting(); })); 
 }); 

 self.addEventListener('activate', function (event) { 
 event.waitUntil(self.clients.claim()); 
 }); 

 self.addEventListener('fetch', function (event) { 
 const request = event.request; 
 // chỉ xử lý file của app; API và ảnh đi thẳng ra mạng 
 if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return; 

 const network = fetch(request).then(function (response) { 
 if (!response.ok) return response; 
 const copy = response.clone(); 
 return caches.open(CACHE).then(function (cache) { return cache.put(request, copy); }) 
 .then(function () { return response; }); 
 }); 
 const saved = function () { return caches.match(request, { ignoreSearch: true }); }; 
 // mạng chập chờn: chờ 3 giây rồi dùng bản đã lưu 
 const slow = new Promise(function (resolve) { setTimeout(resolve, 3000); }).then(saved); 

 event.respondWith( 
 Promise.race([network, slow.then(function (hit) { return hit || network; })]) 
 .catch(function () { return saved().then(function (hit) { return hit || Response.error(); }); }) 
 ); 
 event.waitUntil(network.catch(function () { /* offline */ })); 
 }); 
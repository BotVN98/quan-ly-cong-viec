/* Service worker: thông báo + sẵn sàng nhận push (FCM) + cache để mở app khi mất mạng */
var VER='v5',SHELL='shell-'+VER,LIB='lib-'+VER;
var SHELL_FILES=['./','index.html','manifest.json','icon.png','apple-touch-icon.png','favicon-32.png','icon-192.png','icon-512.png','splash.png'];
/* Thư viện ghim phiên bản: tải sẵn lúc cài để lần mở đầu tiên đã dùng được offline */
var LIB_FILES=[
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
  'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap'
];
var LIB_HOSTS=['cdn.jsdelivr.net','cdnjs.cloudflare.com','fonts.googleapis.com','fonts.gstatic.com'];
function noop(){}

self.addEventListener('install',function(e){
  self.skipWaiting();
  /* Thiếu file nào thì bỏ qua file đó, không làm hỏng cả lần cài */
  e.waitUntil(Promise.all([
    caches.open(SHELL).then(function(c){
      return Promise.all(SHELL_FILES.map(function(f){return c.add(new Request(f,{cache:'reload'})).catch(noop)}))
    }),
    caches.open(LIB).then(function(c){
      return Promise.all(LIB_FILES.map(function(u){
        return fetch(u,{mode:'cors'}).then(function(r){if(r&&r.ok)return c.put(u,r)}).catch(noop)
      }))
    })
  ]))
});

self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){return k!==SHELL&&k!==LIB}).map(function(k){return caches.delete(k)}))
  }).then(function(){return self.clients.claim()}))
});

/* Trang và file cùng nguồn: ưu tiên mạng (luôn lấy bản mới), mất mạng thì dùng bản đã lưu.
   Thư viện CDN (đã ghim phiên bản): dùng bản đã lưu, lần đầu tải thì lưu lại.
   CSS font: dùng bản đã lưu nhưng âm thầm cập nhật nền. */
self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  var url;try{url=new URL(req.url)}catch(x){return}

  if(url.origin===self.location.origin){
    e.respondWith(
      new Promise(function(resolve,reject){
        var t=setTimeout(function(){reject(new Error('timeout'))},req.mode==='navigate'?8000:15000);
        fetch(req,(req.mode==='navigate'||/\.html?$|\/$/.test(url.pathname))?{cache:'no-store'}:undefined).then(function(r){clearTimeout(t);resolve(r)},function(err){clearTimeout(t);reject(err)})
      }).then(function(res){
        /* chỉ lưu phản hồi đầy đủ (200), tránh lỗi khi gặp 206 từng phần */
        if(res&&res.status===200){var cp=res.clone();caches.open(SHELL).then(function(c){return c.put(req,cp)}).catch(noop)}
        return res
      }).catch(function(){
        return caches.match(req,{ignoreSearch:true}).then(function(r){
          return r||(req.mode==='navigate'?(caches.match('index.html').then(function(i){return i||caches.match('./')})):undefined)
        })
      })
    );
    return
  }

  if(LIB_HOSTS.indexOf(url.hostname)!==-1){
    e.respondWith(caches.match(req).then(function(hit){
      var net=fetch(req).then(function(res){
        if(res&&(res.status===200||res.type==='opaque')){var cp=res.clone();caches.open(LIB).then(function(c){return c.put(req,cp)}).catch(noop)}
        return res
      });
      if(hit){
        if(url.hostname==='fonts.googleapis.com')e.waitUntil(net.catch(noop));
        else net.catch(noop);
        return hit
      }
      return net
    }))
  }
});

/* ── Thông báo (giữ nguyên) ── */
function quiet(){var h=new Date().getHours();return h===17}   /* không thông báo 17h–18h */
function show(title,body){return self.registration.showNotification(title,{body:body,tag:'don-online',renotify:true,requireInteraction:true,silent:false,vibrate:[300,120,300,120,600],timestamp:Date.now(),icon:'icon.png',badge:'icon.png'})}
self.addEventListener('push',function(e){if(quiet())return;var d={};try{d=e.data?e.data.json():{}}catch(x){}
  e.waitUntil(show(d.title||'Cập nhật đơn online',d.body||'Mở ứng dụng để cập nhật đơn mới.'))});
self.addEventListener('periodicsync',function(e){if(e.tag==='don-update'&&!quiet())e.waitUntil(show('Cập nhật đơn online','Đã đến giờ cập nhật đơn — chạm để mở và tải file mới.'))});
self.addEventListener('notificationclick',function(e){e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(l){for(var i=0;i<l.length;i++){if('focus' in l[i])return l[i].focus()}return self.clients.openWindow('./')}))});

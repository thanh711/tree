// Lớp dữ liệu: đọc/ghi Google Sheets qua Apps Script. Các hàm đều trả về Promise. 
 (function (global) { 
 const url = global.APP_CONFIG.apiUrl.trim(); 
 const CACHE_KEY = 'familytree.cache:' + url; 
 const PIN_KEY = 'familytree.pin'; 

 function stored(key) { 
 try { return localStorage.getItem(key) || ''; } catch (e) { return ''; } 
 } 

 let pin = stored(PIN_KEY); 

 function fail(message, code) { 
 const error = new Error(message); 
 error.code = code || ''; 
 return error; 
 } 

 function forget() { 
 try { localStorage.removeItem(CACHE_KEY); } catch (e) { /* bỏ qua */ } 
 } 

 // Luôn dùng POST để PIN không nằm trên URL. text/plain để trình duyệt không gửi preflight, 
 // thứ mà Apps Script không trả lời được. 
 function call(action, payload) { 
 const used = pin; 
 if (!url) return Promise.reject(fail('Chưa có URL Apps Script trong js/config.js, xem SETUP.md.', 'CONFIG')); 
 if (!pin) return Promise.reject(fail('Hãy nhập mã PIN.', 'PIN')); 
 return fetch(url, { 
 method: 'POST', 
 headers: { 'Content-Type': 'text/plain;charset=utf-8' }, 
 body: JSON.stringify(Object.assign({ action: action, pin: pin }, payload)) 
 }).then(function (response) { 
 return response.json(); 
 }).catch(function () { 
 throw fail('Không kết nối được máy chủ. Kiểm tra mạng và URL trong js/config.js.', 'NETWORK'); 
 }).then(function (body) { 
 if (!body.ok) { 
 if (body.code === 'PIN') forget(); 
 throw fail(body.error, body.code); 
 } 
 if (used === pin) try { localStorage.setItem(CACHE_KEY, JSON.stringify(body.data)); } catch (e) { /* bỏ qua */ } 
 return body.data; 
 }); 
 } 

 global.Api = { 
 // dữ liệu lần tải trước; chưa có PIN thì không hiện 
 cached: function () { 
 if (!pin) return null; 
 try { return JSON.parse(stored(CACHE_KEY)); } catch (e) { return null; } 
 }, 
 setPin: function (value) { 
 pin = value; 
 forget(); // dữ liệu lưu của PIN cũ có thể rộng hơn quyền của PIN mới 
 try { localStorage.setItem(PIN_KEY, value); } catch (e) { /* chỉ giữ trong RAM */ } 
 }, 
 load: function () { return call('list'); }, 
 addFamily: function (person) { return call('addFamily', { person: person }); }, 
 addSpouse: function (personId, person) { return call('addSpouse', { personId: personId, person: person }); }, 
 addChild: function (parentId, person) { return call('addChild', { parentId: parentId, person: person }); }, 
 update: function (id, changes) { return call('update', { id: id, changes: changes }); }, 
 remove: function (id) { return call('remove', { id: id }); } 
 }; 
 })(this); 
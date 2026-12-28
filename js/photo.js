// Đổi link người dùng dán vào thành link ảnh hiển thị được. 
 (function (global) { 
 // Link chia sẻ Google Drive là trang web, không phải file ảnh: đổi sang link ảnh. 
 // File phải được chia sẻ "Anyone with the link". 
 function driveId(url) { 
 const match = /^https?:\/\/drive\.google\.com\/(?:file\/d\/|(?:open|uc)\?(?:[^#]*&)?id=)([\w-]+)/.exec(url); 
 return match ? match[1] : ''; 
 } 

 function source(url, width) { 
 const id = driveId(url); 
 return id ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w' + width : url; 
 } 

 function isValid(url) { return /^https?:\/\/\S+$/i.test(url); } 

 global.Photo = { source: source, isValid: isValid }; 
 })(this); 
/** 
 * API cho app Gia phả. Dán vào Google Sheet: Tiện ích mở rộng > Apps Script. 
 * Cách cài đặt: xem SETUP.md 
 */ 

 const SHEETS = { 
 members: ['id', 'name', 'gender', 'birth', 'death', 'deceased', 'parentId', 'otherParentId', 'order', 'isRoot', 'note', 'photo'], 
 marriages: ['id', 'personId', 'spouseId', 'order'] 
 }; 
 const BOOLEANS = ['deceased', 'isRoot']; 
 const NUMBERS = ['order']; 
 const ADDED_LATER = ['photo']; // sheet tạo từ bản cũ chưa có: tự thêm khi ghi 
 const EDITABLE = ['name', 'gender', 'birth', 'death', 'deceased', 'otherParentId', 'order', 'isRoot', 'note', 'photo']; 

 /** Chạy 1 lần trong trình soạn thảo để tạo 2 sheet và tiêu đề cột. Chạy lại không mất dữ liệu. */ 
 function setup() { 
 const book = SpreadsheetApp.getActiveSpreadsheet(); 
 Object.keys(SHEETS).forEach(function (name) { 
 const sheet = book.getSheetByName(name) || book.insertSheet(name); 
 const columns = SHEETS[name]; 
 if (sheet.getLastRow() === 0) sheet.appendRow(columns); 
 // định dạng văn bản thuần để Sheets không tự đổi "1950" hay "M0001" 
 sheet.getRange(1, 1, sheet.getMaxRows(), columns.length).setNumberFormat('@'); 
 sheet.getRange(1, 1, 1, columns.length).setFontWeight('bold'); 
 sheet.setFrozenRows(1); 
 }); 
 } 

 function doPost(e) { 
 try { 
 const request = JSON.parse(e.postData.contents); 
 const access = checkPin(request.pin); 
 return reply({ ok: true, data: handle(request, access) }); 
 } catch (error) { 
 return reply({ ok: false, error: error.message, code: error.code || '' }); 
 } 
 } 

 function doGet() { 
 return reply({ ok: false, error: 'API đang chạy. App gọi bằng POST.' }); 
 } 

 function reply(body) { 
 return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON); 
 } 

 /** 
 * PIN : quản trị, xem và sửa mọi gia phả. 
 * VIEW_<id root> : chỉ xem cây của người đó, vd VIEW_M0001. Cần nhiều PIN cho 1 cây thì 
 * thêm hậu tố (VIEW_M0001_2). Một PIN đặt cho nhiều cây thì xem được các cây đó. 
 */ 
 function checkPin(pin) { 
 const properties = PropertiesService.getScriptProperties().getProperties(); 
 if (!properties.PIN) throw new Error('Chưa đặt PIN trong Script Properties.'); 
 const given = String(pin || ''); 
 if (given === properties.PIN) return { admin: true }; 

 const roots = Object.keys(properties) 
 .filter(function (key) { return viewRoot(key) && given && properties[key] === given; }) 
 .map(viewRoot); 
 if (roots.length) return { admin: false, roots: roots }; 

 Utilities.sleep(1000); // làm chậm việc dò mã 
 const error = new Error('Sai mã PIN.'); 
 error.code = 'PIN'; 
 throw error; 
 } 

 function viewRoot(key) { 
 const match = /^VIEW_(M\d+)(_.*)?$/.exec(key); 
 return match ? match[1] : ''; 
 } 

 function handle(request, access) { 
 if (request.action === 'list') return access.admin ? forAdmin(readAll()) : forViewer(readAll(), access.roots); 
 if (!access.admin) throw new Error('Mã PIN này chỉ được xem.'); 

 const lock = LockService.getScriptLock(); 
 lock.waitLock(20000); 
 try { 
 const db = readAll(); 
 if (request.action === 'addFamily') addFamily(db, request.person); 
 else if (request.action === 'addSpouse') addSpouse(db, request.personId, request.person); 
 else if (request.action === 'addChild') addChild(db, request.parentId, request.person); 
 else if (request.action === 'update') update(db, request.id, request.changes); 
 else if (request.action === 'remove') remove(db, request.id); 
 else throw new Error('Yêu cầu không hợp lệ.'); 
 SpreadsheetApp.flush(); 
 return forAdmin(readAll()); 
 } finally { 
 lock.releaseLock(); 
 } 
 } 

 // ---------- dữ liệu trả về ---------- 

 function withoutRow(item) { 
 const copy = Object.assign({}, item); 
 delete copy._row; 
 return copy; 
 } 

 function forAdmin(db) { 
 return { canEdit: true, members: db.members.map(withoutRow), marriages: db.marriages.map(withoutRow) }; 
 } 

 /** Chỉ gửi root, vợ/chồng, hậu duệ và vợ/chồng của họ. Phải khớp với cách vẽ trong js/layout.js. */ 
 function forViewer(db, roots) { 
 const visible = {}; 
 function partners(id) { 
 return db.marriages.reduce(function (list, x) { 
 if (x.personId === id) list.push(x.spouseId); 
 else if (x.spouseId === id) list.push(x.personId); 
 return list; 
 }, []); 
 } 
 function walk(id) { 
 if (visible[id]) return; 
 const unit = [id].concat(partners(id)); 
 unit.forEach(function (x) { visible[x] = true; }); 
 db.members.forEach(function (child) { 
 const linked = unit.indexOf(child.parentId) >= 0 || 
 (child.parentId && unit.indexOf(child.otherParentId) >= 0); 
 if (linked) walk(child.id); 
 }); 
 } 
 roots.forEach(function (id) { 
 if (db.members.some(function (x) { return x.id === id; })) walk(id); 
 }); 

 return { 
 canEdit: false, 
 members: db.members.filter(function (x) { return visible[x.id]; }).map(function (x) { 
 const person = withoutRow(x); 
 // không để lộ id người ngoài cây, và không cho dâu/rể làm root 
 if (!visible[person.parentId]) person.parentId = ''; 
 if (!visible[person.otherParentId]) person.otherParentId = ''; 
 person.isRoot = roots.indexOf(person.id) >= 0 || (person.isRoot && person.parentId !== ''); 
 return person; 
 }), 
 marriages: db.marriages 
 .filter(function (x) { return visible[x.personId] && visible[x.spouseId]; }) 
 .map(withoutRow) 
 }; 
 } 

 // ---------- đọc / ghi sheet ---------- 

 function sheetOf(name) { 
 const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name); 
 if (!sheet) throw new Error('Thiếu sheet "' + name + '". Hãy chạy hàm setup().'); 
 return sheet; 
 } 

 /** Đọc theo tên cột nên có thể đổi thứ tự cột hoặc thêm cột riêng. _row là số dòng trên sheet. */ 
 function readSheet(name) { 
 const values = sheetOf(name).getDataRange().getValues(); 
 const header = values[0]; 
 return values.slice(1).map(function (row, i) { 
 const item = { _row: i + 2 }; 
 SHEETS[name].forEach(function (column) { 
 const at = header.indexOf(column); 
 if (at < 0 && ADDED_LATER.indexOf(column) < 0) throw new Error('Sheet "' + name + '" thiếu cột "' + column + '".'); 
 const value = at < 0 ? '' : row[at]; 
 if (BOOLEANS.indexOf(column) >= 0) item[column] = String(value).toUpperCase() === 'TRUE'; 
 else if (NUMBERS.indexOf(column) >= 0) item[column] = Number(value) || 1; 
 else item[column] = String(value).trim(); 
 }); 
 return item; 
 }).filter(function (item) { return item.id; }); 
 } 

 function readAll() { 
 return { members: readSheet('members'), marriages: readSheet('marriages') }; 
 } 

 function cellValue(value) { 
 if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'; 
 const text = String(value === undefined || value === null ? '' : value); 
 return /^[=+\-@]/.test(text) ? "'" + text : text; // không cho nhập thành công thức 
 } 

 /** Ghi 1 dòng, giữ nguyên các cột do người dùng tự thêm. row = 0 nghĩa là thêm dòng mới. */ 
 function writeRow(name, item, row) { 
 const sheet = sheetOf(name); 
 const width = sheet.getLastColumn(); 
 const header = sheet.getRange(1, 1, 1, width).getValues()[0]; 
 const target = row || sheet.getLastRow() + 1; 
 if (target > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 100); 
 SHEETS[name].forEach(function (column) { 
 let at = header.indexOf(column); 
 if (at < 0) { 
 at = header.push(column) - 1; 
 if (at >= sheet.getMaxColumns()) sheet.insertColumnAfter(sheet.getMaxColumns()); 
 sheet.getRange(1, at + 1).setNumberFormat('@').setValue(column).setFontWeight('bold'); 
 } 
 const range = sheet.getRange(target, at + 1); 
 range.setNumberFormat('@').setValue(cellValue(item[column])); 
 }); 
 } 

 // ---------- nghiệp vụ ---------- 

 function nextId(list, prefix) { 
 // không cấp lại id đang gắn với PIN xem, kẻo PIN cũ mở được người mới 
 const reserved = Object.keys(PropertiesService.getScriptProperties().getProperties()) 
 .map(viewRoot) 
 .filter(function (id) { return id.charAt(0) === prefix; }); 
 const max = list.map(function (x) { return x.id; }).concat(reserved) 
 .reduce(function (n, id) { return Math.max(n, Number(id.slice(1)) || 0); }, 0); 
 return prefix + ('000' + (max + 1)).slice(-Math.max(4, String(max + 1).length)); 
 } 

 function find(db, id) { 
 const person = db.members.filter(function (x) { return x.id === id; })[0]; 
 if (!person) throw new Error('Không tìm thấy người này. Hãy tải lại dữ liệu.'); 
 return person; 
 } 

 /** Chỉ nhận các trường cho phép. */ 
 function pick(input) { 
 const clean = {}; 
 EDITABLE.forEach(function (key) { 
 if (input && input[key] !== undefined) clean[key] = input[key]; 
 }); 
 if (clean.name !== undefined && !String(clean.name).trim()) throw new Error('Hãy nhập họ tên.'); 
 if (clean.photo && !/^https?:\/\//i.test(clean.photo)) throw new Error('Link ảnh phải bắt đầu bằng http:// hoặc https://'); 
 if (clean.gender !== undefined && ['M', 'F'].indexOf(clean.gender) < 0) throw new Error('Giới tính không hợp lệ.'); 
 return clean; 
 } 

 function insert(db, input, parentId) { 
 const clean = pick(input); 
 if (!clean.name || !clean.gender) throw new Error('Thiếu họ tên hoặc giới tính.'); 
 const person = Object.assign( 
 { birth: '', death: '', deceased: false, otherParentId: '', order: 1, isRoot: false, note: '', photo: '' }, 
 clean, { id: nextId(db.members, 'M'), parentId: parentId }); 
 writeRow('members', person, 0); 
 return person; 
 } 

 /** Người đầu tiên của một gia phả mới, không nối với ai. */ 
 function addFamily(db, input) { 
 insert(db, Object.assign({}, input, { isRoot: true }), ''); 
 } 

 function addSpouse(db, personId, input) { 
 find(db, personId); 
 const spouse = insert(db, Object.assign({}, input, { otherParentId: '' }), ''); 
 const order = db.marriages.reduce(function (n, x) { return Math.max(n, x.order); }, 0) + 1; 
 writeRow('marriages', { id: nextId(db.marriages, 'H'), personId: personId, spouseId: spouse.id, order: order }, 0); 
 } 

 function addChild(db, parentId, input) { 
 find(db, parentId); 
 insert(db, input, parentId); 
 } 

 function isLastRoot(db, id) { 
 const roots = db.members.filter(function (x) { return x.isRoot; }); 
 return roots.length === 1 && roots[0].id === id; 
 } 

 function update(db, id, changes) { 
 const person = find(db, id); 
 const clean = pick(changes); 
 if (clean.isRoot === false && isLastRoot(db, id)) throw new Error('Danh sách root phải có ít nhất 1 người.'); 
 writeRow('members', Object.assign({}, person, clean), person._row); 
 } 

 function remove(db, id) { 
 const person = find(db, id); 
 const hasSpouse = db.marriages.some(function (x) { return x.personId === id || x.spouseId === id; }); 
 if (db.members.some(function (x) { return x.parentId === id; })) throw new Error('Người này còn con. Hãy xoá các con trước.'); 
 if (hasSpouse && (person.parentId || person.isRoot)) throw new Error('Hãy xoá vợ/chồng của người này trước.'); 
 if (isLastRoot(db, id)) throw new Error('Đây là root duy nhất. Hãy chọn thêm root khác trước.'); 

 db.members.forEach(function (x) { 
 if (x.otherParentId === id) writeRow('members', Object.assign({}, x, { otherParentId: '' }), x._row); 
 }); 
 // xoá từ dưới lên để số dòng không bị lệch 
 const marriages = sheetOf('marriages'); 
 db.marriages.slice().reverse().forEach(function (x) { 
 if (x.personId === id || x.spouseId === id) marriages.deleteRow(x._row); 
 }); 
 sheetOf('members').deleteRow(person._row); 
 } 
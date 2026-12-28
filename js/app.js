// Điều khiển: cài đặt, form, kéo/zoom. 
 (function () { 
 const SETTINGS_KEY = 'familytree.settings.v1'; 
 const $ = function (id) { return document.getElementById(id); }; 
 const viewport = $('viewport'); 
 const stage = $('stage'); 
 const settingsDialog = $('settingsDialog'); 
 const personDialog = $('personDialog'); 
 const form = $('personForm'); 

 const settings = loadSettings(); 
 const view = { x: 0, y: 0, scale: 1 }; 
 let data = null; 
 let size = { width: 0, height: 0 }; 
 let editing = null; // { mode: 'edit' | 'spouse' | 'child' | 'first', id } 
 let saving = false; 
 let loadedAt = 0; 
 const pinDialog = $('pinDialog'); 

 // ---------- cài đặt ---------- 

 function loadSettings() { 
 const defaults = { rootId: '', orientation: 'vertical', showMarriedDaughters: true }; 
 try { 
 return Object.assign(defaults, JSON.parse(localStorage.getItem(SETTINGS_KEY))); 
 } catch (e) { 
 return defaults; 
 } 
 } 

 function saveSettings() { 
 try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* bỏ qua */ } 
 } 

 function person(id) { return data.members.find(function (x) { return x.id === id; }); } 

 function roots() { return data.members.filter(function (x) { return x.isRoot; }); } 

 function currentRoot() { 
 const list = roots(); 
 return list.find(function (x) { return x.id === settings.rootId; }) || list[0] || data.members[0]; 
 } 

 function fillSettings() { 
 const select = $('rootSelect'); 
 select.textContent = ''; 
 roots().forEach(function (r) { 
 select.add(new Option(r.name + (r.birth ? ' (' + r.birth + ')' : ''), r.id)); 
 }); 
 const root = currentRoot(); 
 if (root) select.value = root.id; 
 document.querySelector('input[name="orientation"][value="' + settings.orientation + '"]').checked = true; 
 $('showMarried').checked = settings.showMarriedDaughters; 
 document.querySelector('.new-family').hidden = !canEdit(); 
 } 

 // ---------- vẽ ---------- 

 function canEdit() { return !!data && data.canEdit; } 

 function draw() { 
 $('btnFirst').hidden = data.members.length > 0 || !canEdit(); 
 const root = currentRoot(); 
 const tree = root ? Layout.buildTree(data, root.id, settings) : null; 
 const result = Layout.layout(tree, settings.orientation); 
 Render.render(stage, result, canEdit()); 
 size = { width: result.width, height: result.height }; 
 $('title').textContent = root ? 'Gia phả – ' + root.name : 'Gia phả'; 
 } 

 // ---------- kéo / zoom ---------- 

 function clampScale(s) { return Math.min(2.5, Math.max(0.2, s)); } 

 function apply() { 
 stage.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')'; 
 } 

 const READABLE_SCALE = 0.8; // nhỏ hơn mức này thì chữ khó đọc trên điện thoại 

 // Mặc định giữ chữ đọc được và kéo để xem phần còn lại; minScale = 0 là thu cả cây. 
 function fit(minScale) { 
 const w = viewport.clientWidth; 
 const h = viewport.clientHeight; 
 view.scale = clampScale(Math.max(minScale, Math.min(1, w / size.width, h / size.height))); 
 // cây quá lớn so với màn hình thì canh vào đầu cây thay vì giữa 
 const root = stage.querySelector('.card'); 
 const vertical = settings.orientation === 'vertical'; 
 view.x = (w - size.width * view.scale) / 2; 
 view.y = (h - size.height * view.scale) / 2; 
 if (root && size.width * view.scale > w) { 
 view.x = vertical ? w / 2 - (root.offsetLeft + root.offsetWidth / 2) * view.scale : 0; 
 } 
 if (root && size.height * view.scale > h) { 
 view.y = vertical ? 0 : h / 2 - (root.offsetTop + root.offsetHeight / 2) * view.scale; 
 } 
 apply(); 
 } 

 function zoomAt(cx, cy, factor) { 
 const next = clampScale(view.scale * factor); 
 const k = next / view.scale; 
 view.x = cx - (cx - view.x) * k; 
 view.y = cy - (cy - view.y) * k; 
 view.scale = next; 
 apply(); 
 } 

 const pointers = new Map(); 
 let travelled = 0; 
 let dragged = false; 

 function local(e) { 
 const r = viewport.getBoundingClientRect(); 
 return { x: e.clientX - r.left, y: e.clientY - r.top }; 
 } 

 viewport.addEventListener('pointerdown', function (e) { 
 if (pointers.size === 0) { travelled = 0; dragged = false; } 
 pointers.set(e.pointerId, local(e)); 
 }); 

 viewport.addEventListener('pointermove', function (e) { 
 const prev = pointers.get(e.pointerId); 
 if (!prev) return; 
 const now = local(e); 

 if (pointers.size === 1) { 
 travelled += Math.hypot(now.x - prev.x, now.y - prev.y); 
 // dưới ngưỡng thì vẫn coi là chạm, để nút bấm được 
 if (!dragged && travelled < 8) { pointers.set(e.pointerId, now); return; } 
 view.x += now.x - prev.x; 
 view.y += now.y - prev.y; 
 apply(); 
 } else if (pointers.size === 2) { 
 const other = Array.from(pointers).find(function (p) { return p[0] !== e.pointerId; })[1]; 
 const before = Math.hypot(prev.x - other.x, prev.y - other.y); 
 const after = Math.hypot(now.x - other.x, now.y - other.y); 
 view.x += (now.x - prev.x) / 2; 
 view.y += (now.y - prev.y) / 2; 
 if (before > 0) zoomAt((now.x + other.x) / 2, (now.y + other.y) / 2, after / before); 
 } 

 if (!dragged) { 
 dragged = true; 
 pointers.forEach(function (_, id) { 
 try { viewport.setPointerCapture(id); } catch (err) { /* con trỏ đã nhả */ } 
 }); 
 } 
 pointers.set(e.pointerId, now); 
 }); 

 ['pointerup', 'pointercancel'].forEach(function (type) { 
 window.addEventListener(type, function (e) { pointers.delete(e.pointerId); }); 
 }); 

 viewport.addEventListener('wheel', function (e) { 
 e.preventDefault(); 
 const p = local(e); 
 zoomAt(p.x, p.y, e.deltaY < 0 ? 1.1 : 1 / 1.1); 
 }, { passive: false }); 

 // ---------- form ---------- 

 function openForm(mode, id) { 
 const target = mode === 'first' ? {} : person(id); 
 if (!target) return; 
 editing = { mode: mode, id: id }; 
 form.reset(); 
 $('formError').textContent = ''; 

 const field = form.elements; 
 let parent = null; 

 if (mode === 'edit') { 
 $('personTitle').textContent = 'Thông tin thành viên'; 
 field.fullName.value = target.name; 
 field.gender.value = target.gender; 
 field.birth.value = target.birth; 
 field.death.value = target.death; 
 field.deceased.checked = target.deceased; 
 field.order.value = target.order; 
 field.note.value = target.note; 
 field.photo.value = target.photo || ''; 
 field.isRoot.checked = target.isRoot; 
 parent = person(target.parentId); 
 } else if (mode === 'first') { 
 $('personTitle').textContent = 'Gia phả mới: người đầu tiên'; 
 field.gender.value = 'M'; 
 field.isRoot.checked = true; 
 } else if (mode === 'spouse') { 
 $('personTitle').textContent = 'Thêm vợ/chồng của ' + target.name; 
 field.gender.value = target.gender === 'M' ? 'F' : 'M'; 
 } else { 
 $('personTitle').textContent = 'Thêm con của ' + target.name; 
 field.gender.value = 'M'; 
 const siblings = data.members.filter(function (x) { return x.parentId === id || x.otherParentId === id; }); 
 field.order.value = siblings.reduce(function (n, x) { return Math.max(n, x.order); }, 0) + 1; 
 parent = target; 
 } 

 const spouses = parent ? Layout.partnersOf(data, parent.id) : []; 
 const select = field.otherParentId; 
 select.textContent = ''; 
 select.add(new Option('(không rõ)', '')); 
 spouses.forEach(function (s) { select.add(new Option(s.name, s.id)); }); 
 if (mode === 'child' && spouses.length) select.value = spouses[0].id; 
 if (mode === 'edit') select.value = target.otherParentId; 

 $('otherParentField').hidden = spouses.length === 0; 
 $('orderField').hidden = mode === 'spouse' || mode === 'first' || (mode === 'edit' && !target.parentId); 
 $('btnDelete').hidden = mode !== 'edit'; 

 // người chỉ có quyền xem: mở thẻ để đọc, không sửa được 
 const readOnly = !canEdit(); 
 Array.from(form.querySelectorAll('input, select, textarea')).forEach(function (x) { x.disabled = readOnly; }); 
 if (readOnly) { 
 $('personTitle').textContent = 'Thông tin thành viên'; 
 $('btnDelete').hidden = true; 
 } 
 form.querySelector('[type="submit"]').hidden = readOnly; 
 field.isRoot.closest('label').hidden = readOnly || mode === 'first'; 
 $('btnCancel').textContent = readOnly ? 'Đóng' : 'Huỷ'; 
 $('shareHint').hidden = !(!readOnly && mode === 'edit' && target.isRoot); 
 $('shareHint').textContent = shareText(id); 
 $('photoField').hidden = readOnly; 
 showPhoto(field.photo.value); 

 personDialog.showModal(); 
 } 

 function formValues() { 
 const field = form.elements; 
 const values = { 
 name: field.fullName.value.trim(), 
 gender: field.gender.value, 
 birth: field.birth.value.trim(), 
 death: field.death.value.trim(), 
 deceased: field.deceased.checked || field.death.value.trim() !== '', 
 order: Number(field.order.value) || 1, 
 note: field.note.value.trim(), 
 photo: field.photo.value.trim(), 
 isRoot: field.isRoot.checked 
 }; 
 if (!$('otherParentField').hidden) values.otherParentId = field.otherParentId.value; 
 return values; 
 } 

 function setStatus(message) { 
 $('status').textContent = message || ''; 
 $('status').hidden = !message; 
 } 

 $('status').addEventListener('click', function () { setStatus(''); }); 

 // Ghi vào Google Sheets mất vài giây: khoá nút để không bấm lưu 2 lần. 
 function setSaving(value) { 
 saving = value; 
 Array.from(form.querySelectorAll('.actions button')).forEach(function (b) { b.disabled = value; }); 
 form.querySelector('[type="submit"]').textContent = value ? 'Đang lưu…' : 'Lưu'; 
 } 

 function show(next) { 
 const rootBefore = settings.rootId; 
 const wasEmpty = !data || !data.members.length; 
 data = next; 
 const root = currentRoot(); 
 if (root) { 
 settings.rootId = root.id; 
 saveSettings(); 
 } 
 draw(); 
 if (wasEmpty || rootBefore !== settings.rootId) fit(READABLE_SCALE); 
 } 

 function shareText(id) { 
 return 'Cho người khác chỉ xem gia phả này: thêm Script Property VIEW_' + id; 
 } 

 // ---------- ảnh ---------- 

 function showPhoto(url) { 
 const valid = Photo.isValid(url); 
 $('photoButton').hidden = !valid; 
 $('photoError').hidden = true; 
 if (valid) $('photoThumb').src = Photo.source(url, 800); 
 else $('photoThumb').removeAttribute('src'); 
 } 

 $('photoThumb').addEventListener('error', function () { 
 $('photoButton').hidden = true; 
 $('photoError').hidden = false; 
 }); 

 form.elements.photo.addEventListener('change', function (e) { showPhoto(e.target.value.trim()); }); 

 $('photoButton').addEventListener('click', function () { 
 const url = form.elements.photo.value.trim(); 
 $('photoStage').classList.remove('actual'); 
 $('photoFull').src = Photo.source(url, 4000); 
 $('photoLink').href = url; 
 $('photoDialog').showModal(); 
 }); 

 // chạm vào ảnh: đổi giữa vừa màn hình và kích thước thật 
 $('photoFull').addEventListener('click', function () { $('photoStage').classList.toggle('actual'); }); 
 $('btnPhotoClose').addEventListener('click', function () { $('photoDialog').close(); }); 

 // Sau khi tạo gia phả mới: chuyển sang cây của người vừa thêm. 
 function showNewFamily(known) { 
 const added = data.members.find(function (x) { return !known.has(x.id); }); 
 if (!added) return; 
 settings.rootId = added.id; 
 saveSettings(); 
 draw(); 
 fit(READABLE_SCALE); 
 return added.id; 
 } 

 function finish(promise, isNewFamily) { 
 const known = new Set(data.members.map(function (x) { return x.id; })); 
 setSaving(true); 
 $('formError').textContent = ''; 
 return promise.then(function (next) { 
 personDialog.close(); 
 show(next); 
 const newId = isNewFamily ? showNewFamily(known) : ''; 
 setStatus(newId ? 'Đã tạo gia phả mới. ' + shareText(newId) + '. (Chạm để ẩn)' : ''); 
 }).catch(function (error) { 
 $('formError').textContent = error.message; 
 if (!personDialog.open) setStatus(error.message); 
 if (error.code === 'PIN') askPin(error.message); 
 }).then(function () { 
 setSaving(false); 
 }); 
 } 

 function refresh() { 
 setStatus('Đang tải dữ liệu…'); 
 return Api.load().then(function (next) { 
 loadedAt = Date.now(); 
 setStatus(''); 
 show(next); 
 if (!next.canEdit && !next.members.length) setStatus('Chưa có dữ liệu cho mã PIN này.'); 
 }).catch(function (error) { 
 setStatus(error.message); 
 if (error.code === 'PIN') { 
 clearTree(); // PIN bị đổi hoặc thu hồi: không giữ dữ liệu cũ trên màn hình 
 askPin(error.message); 
 } 
 }); 
 } 

 function clearTree() { 
 data = null; 
 stage.textContent = ''; 
 $('btnFirst').hidden = true; 
 $('title').textContent = 'Gia phả'; 
 if ($('photoDialog').open) $('photoDialog').close(); 
 if (personDialog.open) personDialog.close(); 
 } 

 function askPin(message) { 
 $('pinError').textContent = message === 'Hãy nhập mã PIN.' ? '' : message || ''; 
 if (!pinDialog.open) pinDialog.showModal(); 
 } 

 $('pinForm').addEventListener('submit', function (e) { 
 e.preventDefault(); 
 Api.setPin(e.target.elements.pin.value.trim()); 
 e.target.reset(); 
 pinDialog.close(); 
 refresh(); 
 }); 

 $('btnPinCancel').addEventListener('click', function () { pinDialog.close(); }); 
 $('btnPin').addEventListener('click', function () { settingsDialog.close(); askPin(''); }); 
 $('btnReload').addEventListener('click', function () { settingsDialog.close(); refresh(); }); 
 $('btnFirst').addEventListener('click', function () { openForm('first'); }); 
 $('btnNewFamily').addEventListener('click', function () { settingsDialog.close(); openForm('first'); }); 

 // Người khác có thể vừa sửa: quay lại app sau 1 phút thì tải lại. 
 document.addEventListener('visibilitychange', function () { 
 if (!document.hidden && !saving && !document.querySelector('dialog[open]') && 
 Date.now() - loadedAt > 60000) refresh(); 
 }); 

 form.addEventListener('submit', function (e) { 
 e.preventDefault(); 
 if (saving || !canEdit()) return; 
 const values = formValues(); 
 if (!values.name) { 
 $('formError').textContent = 'Hãy nhập họ tên.'; 
 return; 
 } 
 if (editing.mode === 'first') finish(Api.addFamily(values), true); 
 else if (editing.mode === 'edit') finish(Api.update(editing.id, values)); 
 else if (editing.mode === 'spouse') finish(Api.addSpouse(editing.id, values)); 
 else finish(Api.addChild(editing.id, Object.assign({ otherParentId: '' }, values))); 
 }); 

 $('btnCancel').addEventListener('click', function () { personDialog.close(); }); 

 $('btnDelete').addEventListener('click', function () { 
 if (confirm('Xoá ' + person(editing.id).name + '?')) finish(Api.remove(editing.id)); 
 }); 

 stage.addEventListener('click', function (e) { 
 const button = e.target.closest('[data-action]'); 
 if (button && !dragged) openForm(button.dataset.action, button.dataset.id); 
 }); 

 // ---------- thanh trên và cài đặt ---------- 

 $('btnFit').addEventListener('click', function () { fit(0); }); 

 $('btnSettings').addEventListener('click', function () { 
 if (!data) { askPin(''); return; } 
 fillSettings(); 
 settingsDialog.showModal(); 
 }); 

 settingsDialog.addEventListener('change', function () { 
 settings.rootId = $('rootSelect').value; 
 settings.orientation = document.querySelector('input[name="orientation"]:checked').value; 
 settings.showMarriedDaughters = $('showMarried').checked; 
 saveSettings(); 
 draw(); 
 fit(READABLE_SCALE); 
 }); 

 // Thanh địa chỉ / bàn phím ảo chỉ đổi chiều cao: giữ nguyên khung nhìn. Chỉ canh lại khi xoay máy. 
 let lastWidth = window.innerWidth; 
 window.addEventListener('resize', function () { 
 if (window.innerWidth === lastWidth) return; 
 lastWidth = window.innerWidth; 
 fit(READABLE_SCALE); 
 }); 

 // service worker chỉ chạy trên https hoặc localhost 
 if ('serviceWorker' in navigator && location.protocol !== 'file:') { 
 navigator.serviceWorker.register('sw.js').catch(function () { /* app vẫn chạy khi online */ }); 
 } 

 // hiện ngay dữ liệu lần trước, rồi tải bản mới 
 const cached = Api.cached(); 
 if (cached) show(cached); 
 refresh(); 
 })(); 
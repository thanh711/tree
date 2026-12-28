// Tính cây và toạ độ. Không đụng tới DOM. 
 // Tính theo 2 trục: "ngang hàng" (giữa anh chị em) và "đời" (cha -> con), 
 // sau đó mới đổi ra x/y theo kiểu xem dọc hoặc ngang. 
 (function (global) { 
 // kích thước gọn cho màn hình điện thoại 
 const SIZES = { 
 vertical: { width: 98, height: 80, siblingGap: 30, levelGap: 68 }, 
 horizontal: { width: 118, height: 66, siblingGap: 30, levelGap: 68 } 
 }; 
 const MARGIN = 20; 
 const BUS_FIRST = 26; // đủ xa để không bị dấu + che 
 const BUS_END = 12; 

 // Mỗi cha/mẹ trong thẻ có 1 đường ngang riêng tới các con. Chọn tầng cho từng đường 
 // sao cho không đường nào cắt nhau: nếu các con của người bên trái lan sang quá 
 // chỗ người bên phải thì đường của người bên trái phải nằm sâu hơn, và ngược lại. 
 function busLevels(groups) { 
 const level = groups.map(function () { return 0; }); 
 for (let pass = 0; pass < groups.length; pass++) { 
 for (let i = 0; i < groups.length; i++) { 
 for (let j = i + 1; j < groups.length; j++) { 
 const left = groups[i]; 
 const right = groups[j]; 
 if (Math.max.apply(null, left.to) >= right.from - 8) level[i] = Math.max(level[i], level[j] + 1); 
 else if (Math.min.apply(null, right.to) <= left.from + 8) level[j] = Math.max(level[j], level[i] + 1); 
 } 
 } 
 } 
 return level; 
 } 

 function index(data) { 
 const byId = new Map(data.members.map(function (x) { return [x.id, x]; })); 
 const partners = new Map(); 
 function link(a, b) { 
 if (!partners.has(a)) partners.set(a, []); 
 partners.get(a).push(b); 
 } 
 data.marriages.slice() 
 .sort(function (a, b) { return a.order - b.order; }) 
 .forEach(function (x) { 
 link(x.personId, x.spouseId); 
 link(x.spouseId, x.personId); 
 }); 
 return { byId: byId, partners: partners }; 
 } 

 function partnersOf(idx, id) { 
 return (idx.partners.get(id) || []).map(function (p) { return idx.byId.get(p); }).filter(Boolean); 
 } 

 function buildTree(data, rootId, options) { 
 const idx = index(data); 
 const seen = new Set(); 

 function isMarriedDaughter(person) { 
 return person.gender === 'F' && partnersOf(idx, person.id).length > 0; 
 } 

 function build(person, level) { 
 seen.add(person.id); 
 const persons = [person]; 
 partnersOf(idx, person.id).forEach(function (p) { 
 if (!seen.has(p.id)) { seen.add(p.id); persons.push(p); } 
 }); 
 const ids = persons.map(function (p) { return p.id; }); 

 const children = data.members 
 .map(function (c) { 
 let anchor = ids.indexOf(c.parentId); 
 if (anchor < 0 && c.parentId) anchor = ids.indexOf(c.otherParentId); 
 return { person: c, anchor: anchor }; 
 }) 
 .filter(function (c) { 
 if (c.anchor < 0 || seen.has(c.person.id)) return false; 
 return options.showMarriedDaughters || !isMarriedDaughter(c.person); 
 }) 
 .sort(function (a, b) { 
 return a.anchor - b.anchor || a.person.order - b.person.order || 
 a.person.id.localeCompare(b.person.id); 
 }) 
 .map(function (c) { 
 if (seen.has(c.person.id)) return null; 
 const node = build(c.person, level + 1); 
 node.anchor = c.anchor; 
 return node; 
 }) 
 .filter(Boolean); 

 return { persons: persons, children: children, level: level }; 
 } 

 const root = idx.byId.get(rootId); 
 return root ? build(root, 0) : null; 
 } 

 function layout(tree, orientation) { 
 const vertical = orientation !== 'horizontal'; 
 const size = SIZES[vertical ? 'vertical' : 'horizontal']; 
 const cell = vertical ? size.width : size.height; // 1 người chiếm theo trục ngang hàng 
 const depth = vertical ? size.height : size.width; // chiều dày 1 đời 

 function measure(node) { 
 node.size = node.persons.length * cell; 
 node.childrenSpan = node.children.reduce(function (sum, c) { return sum + measure(c); }, 0) + 
 Math.max(0, node.children.length - 1) * size.siblingGap; 
 node.span = Math.max(node.size, node.childrenSpan); 
 return node.span; 
 } 

 const nodes = []; 
 const links = []; 
 let maxB = 0; 
 let maxD = 0; 

 function place(node, start) { 
 const b = start + (node.span - node.size) / 2; 
 const d = MARGIN + node.level * (depth + size.levelGap); 
 node.b = b; 
 node.d = d; 
 node.x = vertical ? b : d; 
 node.y = vertical ? d : b; 
 node.width = vertical ? node.size : depth; 
 node.height = vertical ? depth : node.size; 
 nodes.push(node); 
 maxB = Math.max(maxB, b + node.size); 
 maxD = Math.max(maxD, d + depth); 

 let next = start + (node.span - node.childrenSpan) / 2; 
 node.children.forEach(function (child) { 
 place(child, next); 
 next += child.span + size.siblingGap; 
 }); 
 connect(node, b, d); 
 } 

 function connect(node, b, d) { 
 const groups = []; 
 node.persons.forEach(function (parent, anchor) { 
 const children = node.children.filter(function (c) { return c.anchor === anchor; }); 
 if (!children.length) return; 
 groups.push({ 
 parent: parent, 
 from: b + anchor * cell + cell / 2, 
 children: children, 
 to: children.map(function (c) { return c.b + cell / 2; }) 
 }); 
 }); 

 const levels = busLevels(groups); 
 const deepest = Math.max.apply(null, levels.concat(0)); 
 const step = deepest ? Math.min(16, (size.levelGap - BUS_FIRST - BUS_END) / deepest) : 0; 
 const fromD = d + depth; 

 groups.forEach(function (group, i) { 
 const midD = fromD + BUS_FIRST + levels[i] * step; 
 group.children.forEach(function (child, k) { 
 const points = [[group.from, fromD], [group.from, midD], [group.to[k], midD], [group.to[k], child.d]]; 
 links.push({ 
 from: group.parent, 
 to: child.persons[0], 
 points: points.map(function (p) { return vertical ? p : [p[1], p[0]]; }) 
 }); 
 }); 
 }); 
 } 

 if (tree) { 
 measure(tree); 
 place(tree, MARGIN); 
 } 

 return { 
 nodes: nodes, 
 links: links, 
 vertical: vertical, 
 width: (vertical ? maxB : maxD) + MARGIN, 
 height: (vertical ? maxD : maxB) + MARGIN 
 }; 
 } 

 const api = { buildTree: buildTree, layout: layout, partnersOf: function (data, id) { return partnersOf(index(data), id); } }; 
 global.Layout = api; 
 })(this); 
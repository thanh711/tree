// Vẽ thẻ (HTML) và đường nối (SVG). 
 (function (global) { 
 const SVG = 'http://www.w3.org/2000/svg'; 

 function el(tag, className, text) { 
 const node = document.createElement(tag); 
 if (className) node.className = className; 
 if (text !== undefined) node.textContent = text; 
 return node; 
 } 

 function colorClass(person) { 
 return person.deceased ? 'D' : person.gender; 
 } 

 function years(person) { 
 if (person.death) return (person.birth || '?') + ' – ' + person.death; 
 return person.birth || ''; 
 } 

 function plus(className, label, action, personId) { 
 const button = el('button', 'plus ' + className, '+'); 
 button.type = 'button'; 
 button.title = label; 
 button.setAttribute('aria-label', label); 
 button.dataset.action = action; 
 button.dataset.id = personId; 
 return button; 
 } 

 function card(node, vertical, canEdit) { 
 const box = el('div', 'card' + (vertical ? '' : ' horizontal')); 
 Object.assign(box.style, { 
 left: node.x + 'px', top: node.y + 'px', 
 width: node.width + 'px', height: node.height + 'px' 
 }); 

 node.persons.forEach(function (person) { 
 const half = el('div', 'person ' + colorClass(person)); 

 const info = el('button', 'info'); 
 info.type = 'button'; 
 info.dataset.action = 'edit'; 
 info.dataset.id = person.id; 
 info.append(el('span', 'name', person.name), el('span', 'years', years(person))); 

 half.append(info); 
 if (canEdit) half.append(plus(vertical ? 'at-bottom' : 'at-right', 'Thêm con của ' + person.name, 'child', person.id)); 
 box.append(half); 
 }); 

 const primary = node.persons[0]; 
 if (canEdit) box.append(plus('spouse ' + (vertical ? 'at-right' : 'at-bottom'), 
 'Thêm vợ/chồng của ' + primary.name, 'spouse', primary.id)); 
 return box; 
 } 

 function render(stage, result, canEdit) { 
 stage.textContent = ''; 
 stage.style.width = result.width + 'px'; 
 stage.style.height = result.height + 'px'; 

 const svg = document.createElementNS(SVG, 'svg'); 
 svg.setAttribute('width', result.width); 
 svg.setAttribute('height', result.height); 
 result.links.forEach(function (link) { 
 const path = document.createElementNS(SVG, 'path'); 
 path.setAttribute('class', colorClass(link.from)); 
 path.setAttribute('d', 'M' + link.points.map(function (p) { return p.join(' '); }).join(' L')); 
 svg.append(path); 
 }); 
 stage.append(svg); 

 result.nodes.forEach(function (node) { stage.append(card(node, result.vertical, canEdit)); }); 
 } 

 global.Render = { render: render }; 
 })(this); 
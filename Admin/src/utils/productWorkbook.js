import * as XLSX from 'xlsx';

const originalHeaders = [
  'Name', 'Category', 'Subcategory', 'Gender', 'Price', 'MRP', 'Stock', 'GST Rate', 'GST Type',
  'Weight kg', 'Length cm', 'Breadth cm', 'Height cm', 'Options', 'Color Hex', 'Low Stock Threshold',
  'Slug', 'Short Description', 'Description', 'Fabric', 'Style', 'Pockets', 'Collection',
  'Details and Fit', 'Fabric and Care', 'Return and Exchange', 'Specifications', 'Complete Look IDs',
  'New Arrival', 'Best Seller', 'Active', 'Embroidery Available', 'Embroidery Top', 'Embroidery Bottom'
];
const legacyHeaders = [...originalHeaders];
legacyHeaders.splice(legacyHeaders.indexOf('Options'), 0, 'Size', 'Color');
legacyHeaders.splice(legacyHeaders.indexOf('Embroidery Top'), 0, 'Custom Embroidery');
const headers = legacyHeaders.filter(key => key !== 'Slug');

const isCatalogActive = item => ![false,0,'0','false'].includes(item.isActive);

export async function template(categories, subs) {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  function sheet(name, rows) {
    const ws = book.addWorksheet(name);
    ws.addRows(rows);
    ws.columns.forEach((col,i) => {
      col.width = rows.reduce((width,row) => Math.max(width,String(row[i] ?? '').length + 5), 18);
      col.font = { name:'Arial', size:11 };
    });
    ws.getRow(1).height = 24;
    ws.getRow(1).eachCell(cell => {
      cell.font = { name:'Arial', bold:true, color:{argb:'FFFFFFFF'} };
      cell.fill = { type:'pattern', pattern:'solid', fgColor:{argb:'FF201D59'} };
      cell.alignment = { vertical:'middle' };
    });
    return ws;
  }
  const catalog = categories.filter(isCatalogActive);
  check(catalog.length, 'No active categories. Activate a category before downloading the template.');
  const children = c => subs.filter(s => +s.categoryId === +c.id);
  const activeChildren = c => children(c).filter(isCatalogActive);
  const c = catalog.find(cat => /scrub suit/i.test(cat.name)) || catalog[0];
  const sample = ['[Sample] Classic Scrub', c.name, activeChildren(c)[0]?.name || '', 'Unisex',
    899,1099,25,5,'inclusive',0.45,30,22,4,'M','Navy','Fit=Regular | Sleeve=Short | Neck=V','#102040',5,
    'Soft everyday scrub','Relaxed V-neck scrub top','Cotton','V-neck, Relaxed','Two','Essentials',
    'Available in two fits','Cold wash','Request cancellation before dispatch within 24 hours','Fabric=Cotton|Pockets=Two','','Yes','No','No','Yes','Yes','Yes','No'];
  const large = [...sample];
  large[headers.indexOf('Size')] = 'L';
  large[headers.indexOf('Stock')] = 15;
  large[headers.indexOf('Price')] = 949;
  large[headers.indexOf('Options')] = 'Fit=Relaxed | Sleeve=Long | Neck=Round';
  const products = sheet('Products', [headers, sample, large]);
  sheet('Guide', [
    ['Field', 'Instructions'],
    ['Products', 'Rows 2 and 3 show one sample product in two sizes. Rows with names starting [Sample] are skipped.'],
    ['Start here', 'Replace the sample name on both rows or enter your products from row 4. Only Products is imported.'],
    ['Required', 'Name, Category, Gender, Price, GST Rate, all four shipping measurements and at least one variant option.'],
    ['Size and Color', 'Enter Size, Color or another option. Use Options for additional attributes such as Fit=Regular.'],
    ['Color Hex', 'Optional six-digit color code starting with #. Example: #102040.'],
    ['Embroidery', 'Enable Embroidery Available for the product. Use Custom Embroidery, Top and Bottom for each variant.'],
    ['Dropdowns', 'Select a cell under a teal heading to see the dropdown. Choices are available through row 10001.'],
    ['Category', 'Choose an active category first. Select its subcategory if listed. Clear the old subcategory when changing category.'],
    ['More options', 'In Options, type Fit=Regular | Sleeve=Short | Neck=V | Cuff=Elastic. Add more pairs with |. Use each key once.'],
    ['More combinations', 'Copy a row for each size, color or option combination. Keep the same Name. Do not repeat Size or Color in Options.'],
    ['Shortcuts', 'Select a teal column cell and press Alt + Down Arrow in Excel. Size and Color also accept custom text.'],
    ['Gender', 'Men, Women or Unisex'],
    ['Pricing', 'Positive price in INR. Optional MRP must be at least the price. Stock defaults to 0, threshold to 10.'],
    ['GST', 'Enter whole points (5 for 5%). GST Type is inclusive by default or exclusive.'],
    ['Variants', 'For more variants, repeat the same product name and details. Change options, price, MRP, stock, threshold or color.'],
    ['Options and Specifications', 'Use Name=Value pairs separated by | as on Example. Each variant needs unique options.'],
    ['Lists', 'Separate Style, Pockets, Collection and existing Complete Look product IDs with commas.'],
    ['Flags', 'Yes or No. Only Embroidery Available defaults to Yes. Set Active to Yes to publish immediately.'],
    ['New products', 'Use a different name for each product. Product URLs and SKUs are generated automatically.']
  ]);
  sheet('Example', [headers, sample, large]);
  const reference = sheet('Categories', [['Category ID','Category','Subcategory ID','Subcategory','Category status','Subcategory status'], ...categories.flatMap(cat => {
    const list = children(cat);
    return (list.length ? list : [{}]).map(s => [cat.id,cat.name,s.id,s.name,isCatalogActive(cat) ? 'Active' : 'Inactive',s.id ? (isCatalogActive(s) ? 'Active' : 'Inactive') : '—']);
  })]);
  reference.autoFilter = 'A1:F' + reference.rowCount;
  function dropdown(field, formula, strict = true, prompt = '') {
    const column = products.getColumn(headers.indexOf(field) + 1).letter;
    products.getCell(column + '1').fill = { type:'pattern', pattern:'solid', fgColor:{argb:'FF08756D'} };
    products.dataValidations.add(column + '2:' + column + '10001', {
      type:'list', allowBlank:true, formulae:[formula], showErrorMessage:strict,
      errorStyle:'stop', errorTitle:'Invalid ' + field, error:'Select a value from the list.',
      ...(prompt && { showInputMessage:true, promptTitle:field, prompt })
    });
  }
  dropdown('Gender','"Men,Women,Unisex"');
  dropdown('GST Type','"inclusive,exclusive"');
  dropdown('Size','"XS,S,M,L,XL,XXL,3XL,4XL,5XL,Free Size"',false,'Choose a size or type your own.');
  dropdown('Color','"Navy,Black,White,Blue,Green,Teal,Grey,Maroon,Purple,Pink"',false,'Choose a color or type your own. Check Color Hex when changing colors.');
  for (const field of headers.slice(headers.indexOf('New Arrival'))) dropdown(field,'"Yes,No"');

  // Named ranges keep long lists and punctuation in category names Excel-safe.
  const lists = book.addWorksheet('Choices', { state:'hidden' });
  const define = (name, col, start, end) =>
    book.definedNames.add('Choices!$' + col + '$' + start + ':$' + col + '$' + end, name);
  let next = 1;
  catalog.forEach((cat,i) => {
    lists.getCell('A' + (i+1)).value = cat.name;
    const names = activeChildren(cat);
    const start = next;
    for (const sub of names) lists.getCell('B' + next++).value = sub.name;
    if (!names.length) next++;
    define('SubList_' + (i+1),'B',start,next-1);
  });
  define('ProductCategories','A',1,catalog.length);
  define('SubList_0','B',next,next);
  dropdown('Category','ProductCategories',true,'Choose a category, then select its subcategory.');
  dropdown('Subcategory','INDIRECT("SubList_"&IFERROR(MATCH($B2,ProductCategories,0),0))',true,'Choose Category first. If there are no choices, leave this cell blank.');
  return book.xlsx.writeBuffer();
}

function check(ok, message) {
  if (!ok) throw new Error(message);
}
const list = (s, sep = ',') => s.split(sep).map(x => x.trim()).filter(Boolean);
function pairs(s, field) {
  const entries = list(s,'|').map(item => {
    const i = item.indexOf('=');
    const key = item.slice(0,i).trim(), value = item.slice(i+1).trim();
    check(i > 0 && key && value, field + ' needs Name=Value pairs');
    return [key,value];
  });
  check(new Set(entries.map(([k]) => k.toLowerCase())).size === entries.length, field + ' has duplicate keys');
  return entries;
}

export function parseProducts(buffer, categories, subs) {
  const ws = XLSX.read(buffer, {type:'array'}).Sheets.Products;
  check(ws?.['!ref'], 'Use the template with a Products sheet');
  const range = XLSX.utils.decode_range(ws['!ref']);
  check(range.e.c < legacyHeaders.length && range.e.r <= 10000, 'Keep the template columns and use up to 10,000 rows');
  const [head,...rows] = XLSX.utils.sheet_to_json(ws,{header:1,defval:'',blankrows:true,range:0});
  const columns = [headers,legacyHeaders,originalHeaders].find(keys => keys.length === head.length && keys.every((h,i) => head[i] === h));
  check(columns, 'Use the original Products headers in order');
  return validateRows(rows,columns,categories,subs);
}

export function editProductRows(records, lines, categories, subs) {
  const rows = records.map(record => headers.map(key => record[key] ?? ''));
  check(records.every(record => !/^\[sample\]/i.test(record.Name.trim())), 'Replace the sample name');
  const result = validateRows(rows,headers,categories,subs,lines);
  check(result.length === 1, 'Use one name for all variants');
  return result[0];
}

function validateRows(rows, columns, categories, subs, lines) {
  const groups = new Map(), errors = [];
  rows.forEach((row,index) => {
    const line = lines?.[index] ?? index+2;
    const values = row.map(x => String(x).trim());
    if (/^\[sample\]/i.test(values[0])) return;
    if (!values.some(Boolean)) return;
    try {
      const r = Object.fromEntries(columns.map((h,i) => [h,values[i]]));
      function number(key, fallback, integer=false) {
        const n = r[key] || fallback;
        if (n === null) return null;
        check((integer ? /^\d+$/ : /^\d+(\.\d{1,2})?$/).test(n) && (integer ? +n <= 2147483647 : +n > 0), 'Invalid ' + key);
        return +n;
      }
      function flag(key, defaultValue=false) {
        const s = r[key].toLowerCase();
        if (!s) return defaultValue;
        check(['yes','no','true','false','1','0'].includes(s), key + ' needs Yes or No');
        return ['yes','true','1'].includes(s);
      }
      function lookup(items,key) {
        const found = items.filter(x => String(x.id) === r[key] || x.name.trim().toLowerCase() === r[key].toLowerCase());
        check(found.length === 1, 'Check ' + key + ' against Categories');
        check(isCatalogActive(found[0]), key + ' is inactive. Select an active option.');
        return found[0].id;
      }
      const categoryId = lookup(categories,'Category');
      const children = subs.filter(s => +s.categoryId === +categoryId && isCatalogActive(s));
      const subCategoryId = children.length || r.Subcategory ? lookup(children,'Subcategory') : null;
      check(r.Name && r.Name.length <= 200 && r['Short Description'].length <= 300, 'Check name or short description length');
      check(/^(men|women|unisex)$/i.test(r.Gender), 'Gender must be Men, Women or Unisex');
      const gstType = r['GST Type'].toLowerCase() || 'inclusive';
      const gst = number('GST Rate',undefined,true);
      check(gst <= 100 && ['inclusive','exclusive'].includes(gstType), 'Check GST rate and type');
      const completeLook = list(r['Complete Look IDs']).map(Number);
      check(completeLook.every(id => Number.isSafeInteger(id) && id > 0), 'Invalid Complete Look IDs');
      const product = {
        name:r.Name, categoryId, subCategoryId, gstType, gstRate:gst+'%',
        weight:number('Weight kg'), length:number('Length cm'), breadth:number('Breadth cm'), height:number('Height cm'),
        shortDescription:r['Short Description'], description:r.Description,
        filters:{gender:r.Gender, fabric:r.Fabric, style:list(r.Style), pockets:list(r.Pockets), collection:list(r.Collection)},
        productSections:{detailsAndFit:r['Details and Fit'],fabricAndCare:r['Fabric and Care'],returnAndExchange:r['Return and Exchange']},
        specifications:pairs(r.Specifications,'Specifications').map(([label,value]) => ({label,value})), completeLook,
        isNewArrival:flag('New Arrival'), isBestSeller:flag('Best Seller'), isActive:flag('Active'),
        isEmbroideryAvailable:flag('Embroidery Available',true)
      };
      const options = pairs(r.Options,'Options');
      for (const key of ['Size','Color']) {
        if (!r[key]) continue;
        check(!options.some(([name]) => name.toLowerCase() === key.toLowerCase()), key + ' is repeated in Options');
        options.push([key,r[key]]);
      }
      options.sort(([a],[b]) => a.localeCompare(b));
      check(options.length && options.every(([k]) => !/^(filters|productSections|specifications|completeLook|__proto__|constructor|prototype)$/i.test(k)), 'Enter valid Options');
      const price = number('Price'), mrp = number('MRP',null);
      check(mrp === null || mrp >= price, 'MRP is below price');
      const colorHex = r['Color Hex'] || null;
      check(!colorHex || /^#[0-9a-f]{6}$/i.test(colorHex),'Use #RRGGBB for Color Hex');
      const top = flag('Embroidery Top'), bottom = flag('Embroidery Bottom');
      const enabled = r['Custom Embroidery'] ? flag('Custom Embroidery') : top || bottom;
      check(enabled || !(top || bottom), 'Enable Custom Embroidery for top or bottom');
      check(product.isEmbroideryAvailable || !enabled, 'Enable Embroidery Available for the product');
      const variant = {price,mrp,colorHex,stock:number('Stock',0,true),lowStockThreshold:number('Low Stock Threshold',10,true),
        attributes:Object.fromEntries(options), customEmbroidery:{enabled,top:{enabled:top},bottom:{enabled:bottom}}};
      const key = r.Name.toLowerCase();
      if (!groups.has(key)) groups.set(key,{product,variants:[],lines:[],records:[],seen:new Set()});
      const group = groups.get(key);
      check(JSON.stringify(product) === JSON.stringify(group.product),'Product details differ from row '+group.lines[0]);
      const signature = JSON.stringify(options).toLowerCase();
      check(!group.seen.has(signature),'Duplicate variant for '+r.Name);
      group.seen.add(signature);
      group.variants.push(variant);
      group.lines.push(line);
      group.records.push(r);
    } catch (e) { errors.push('Row '+line+' — '+e.message); }
  });
  check(!errors.length,errors.join('\n'));
  check(groups.size,'No products to upload. Replace the [Sample] names or add your own rows.');
  return Array.from(groups.values(),({product,variants,lines,records}) => {
    const {price,mrp,stock,attributes,lowStockThreshold} = variants[0];
    return {lines,records,data:{...product,price,comparePrice:mrp,stock,attributes,lowStockThreshold,variants}};
  });
}

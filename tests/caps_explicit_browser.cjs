const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(process.env.XY_SITE_ROOT||'prototype');
const checks=[];
const check=(label,pass)=>{assert.ok(pass,label);checks.push(label);};
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const p=await browser.newPage({acceptDownloads:true});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.hostname!=='localhost'||!u.pathname.startsWith('/Word-to-Table/'))return r.abort();
   const f=path.resolve(root,decodeURIComponent(u.pathname.slice('/Word-to-Table/'.length))||'index.html');
   return f.startsWith(root+path.sep)&&fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({body:fs.readFileSync(f),
    contentType:f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html'}):r.fulfill({status:404});
  });
  await p.goto('http://localhost/Word-to-Table/');
  const fixture=await p.evaluate(async ()=>{
   const zip=new JSZip();
   const cell=t=>'<w:tc><w:p><w:r><w:t>'+t+'</w:t></w:r></w:p></w:tc>';
   const row=(...t)=>'<w:tr>'+t.map(cell).join('')+'</w:tr>';
   zip.file('word/document.xml','<w:document xmlns:w="'+XYInventory.W+'"><w:body><w:tbl>'+
    row('Pipes','Group','DN')+row('Name','MESC','25','40')+
    row('Pipe','0123456','031','-')+row('Pipe','7654321','','071')+row('Pipe','7654321','-','071')+
    '</w:tbl></w:body></w:document>');
   return zip.generateAsync({type:'base64'});
  });
  await p.locator('#fileInput').setInputFiles({name:'matrix.docx',mimeType:'application/octet-stream',buffer:Buffer.from(fixture,'base64')});
  await p.locator('#xy-tab-diffhtml').click();await p.locator('#word-preserve-panel summary').click();
  await p.locator('#word-preserve-run').click();
  await p.waitForFunction(()=>!document.getElementById('word-preserve-html').disabled);
  await p.locator('#xy-tab-caps').click();await p.locator('#caps-explicit-panel summary').click();
  await p.locator('#caps-map-use-current').click();
  await p.waitForFunction(()=>document.getElementById('caps-map-table').options.length>1);
  async function configure(table,last,lastCol,profile='caps-30'){
   await p.locator('#caps-map-table').selectOption({index:table});
   await p.locator('#caps-map-profile').selectOption(profile);
   const plan={headerRow:2,firstRow:3,lastRow:last,prefixColumn:2,firstSizeColumn:3,lastSizeColumn:lastCol,suffixWidth:3,marker:'-'};
   for(const [k,v] of Object.entries(plan))await p.locator('#caps-map-form [name="'+k+'"]').fill(String(v));
  }
  async function preview(){
   await p.getByRole('button',{name:'Preview explicit mapping'}).click();
   await p.waitForFunction(()=>!document.getElementById('caps-map-evidence').disabled);
   const request=p.waitForEvent('download');await p.locator('#caps-map-evidence').click();
   return JSON.parse(fs.readFileSync(await(await request).path(),'utf8'));
  }
  await configure(1,5,4);
  let v=await preview();
  check('matrix emits ordered 30-field preview, not a CAPS file',v.columns.length===30&&v.records.length===3);
  check('leading zeros preserved in both matrix inputs and output',
      v.records[0].mesc==='0123456031'&&v.records[0].source[1].raw==='031');
  check('blank is unresolved; explicit marker excluded',v.issues.length===1&&v.exclusions.length===2);
  check('duplicate source keys both visible and unresolved',
      v.records.filter(r=>r.disposition==='duplicate-source-key').length===2);
  check('mapped values carry raw Word occurrences and two source digests',
      v.records[0].fields.find(f=>f.column==='MESC number').sources.length===2&&
      v.records[0].fields.find(f=>f.column==='Size 1 (DN)').sources.length===1&&!!v.wordSha&&!!v.htmlSha);
  await p.locator('#caps-map-profile').selectOption('caps-28');
  check('changing the schema invalidates an old evidence download',await p.locator('#caps-map-evidence').isDisabled());
  v=await preview();
  check('28-column reference omits only Rating and Ca inches',v.columns.length===28&&!v.columns.includes('Rating')&&!v.columns.includes('Ca (in)'));
  const fields={allowance:0,material:null};
  async function database(rows){
   await p.locator('#caps-map-db').setInputFiles({name:'db.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
    schema:'caps-db/v1',authority:'Browser test catalog',version:'v1',rows
   }))});
   await p.waitForFunction(()=>document.querySelector('[data-caps-column="Ca (mm)"]'));
   await p.locator('[data-caps-column="Ca (mm)"]').selectOption('allowance');
   await p.locator('[data-caps-column="Mat Description"]').selectOption('material');
  }
  await database([{mesc:'0123456031',dn:25,values:fields}]);
  v=await preview();
  check('zero, catalog null, and unmatched key stay distinct',
      v.records[0].fields.find(f=>f.column==='Ca (mm)').value===0&&
      v.records[0].fields.find(f=>f.column==='Mat Description').status==='explicit-db-null'&&
      v.records[1].fields.find(f=>f.column==='Ca (mm)').status==='no-db-match');
  check('database proof uses version, authority, digest and record index',
      v.records[0].fields.find(f=>f.column==='Ca (mm)').evidence.records[0]===1&&v.db.version==='v1'&&!!v.db.digest);
  await database([{mesc:'0123456031',dn:25,values:fields},{mesc:'0123456031',dn:25,values:{...fields,allowance:5}}]);
  v=await preview();
  check('duplicate DB matches remain ambiguous, not first-row-wins',
      v.records[0].fields.find(f=>f.column==='Ca (mm)').status==='ambiguous-db-key');
  check('mismatched source report cannot bind HTML',await p.evaluate(async()=>{
    const {converted,report}=WordPreservationUI.get();
    try {await CapsExplicit.readSource(converted.html+' ',report);return false;}catch{return true;}
  }));
  if(process.env.WORD_PRESERVATION_NATIVE){
   await p.locator('#xy-tab-diffhtml').click();
   await p.locator('#fileInput').setInputFiles(process.env.WORD_PRESERVATION_NATIVE);
   await p.locator('#word-preserve-run').click();
   await p.waitForFunction(()=>!document.getElementById('word-preserve-html').disabled);
   await p.locator('#xy-tab-caps').click();
   await p.locator('#caps-map-use-current').click();
   await p.waitForFunction(()=>document.getElementById('caps-map-table').options.length>140);
   await configure(33,8,22);
   const v=await preview();
   check('real pipe matrix yields 20 candidates and 100 explicit exclusions without DB',v.records.length===20&&v.exclusions.length===100&&
    v.issues.length===0&&v.records.every(x=>x.disposition==='incomplete'&&x.fields.filter(f=>f.status==='mapped').length===2));
   if(process.env.WORD_PRESERVATION_OUTPUT)fs.writeFileSync(path.join(process.env.WORD_PRESERVATION_OUTPUT,'native-pipes-mapping.json'),JSON.stringify(v));
  }
  check('no uncaught browser errors',!errors.length);
  console.log(JSON.stringify({checks,total:checks.length}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

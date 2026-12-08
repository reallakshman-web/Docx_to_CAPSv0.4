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
  await p.locator('#xy-tab-caps').click();await p.locator('#caps-explicit-panel > summary').click();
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
  await p.locator('#caps-map-profile').selectOption('caps-30');
  const columns=await p.evaluate(()=>CapsExplicit.profiles['caps-30']);
  const label='Heat, "grade"\nB';
  const opts=columns.filter(x=>!['MESC number','Size 1 (DN)'].includes(x));
  const entries=Object.fromEntries(opts.map(x=>[x,x==='Ca (mm)'?0:x==='Short name bolts'?null:x==='Mat Description'?label:'Fixture text']));
  await p.locator('#caps-map-db').setInputFiles({name:'fixture-db.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({
    schema:'caps-db/v1',authority:'Test fixture catalog',version:'v1',rows:[{mesc:'0123456031',dn:25,values:entries,units:{'Ca (mm)':'mm'}}]
  }))});
  await p.waitForFunction(()=>document.querySelector('[data-caps-column="Ca (mm)"]'));
  for(const name of opts) await p.locator('[data-caps-column]').filter({}).evaluateAll((nodes,name)=>{
   const s=nodes.find(n=>n.dataset.capsColumn===name);s.value=name;s.dispatchEvent(new Event('input',{bubbles:true}));
  },name);
  await preview();
  const profile={schema:'caps-export/v1',profile:'caps-30',authority:'Test fixture authority',name:'Browser fixture',version:'v1',
   fields:columns.map(column=>({column,type:column==='MESC number'?'identifier':['Size 1 (DN)','Ca (mm)'].includes(column)?'integer':'text',
    allowBlank:column==='Short name bolts',...(column==='Size 1 (DN)'?{unit:'DN'}:column==='Ca (mm)'?{unit:'mm'}:{})}))};
  await p.getByText('Export typed CAPS CSV / XLSX',{exact:true}).click();
  await p.locator('#caps-typed-policy').setInputFiles({name:'fixture-policy.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(profile))});
  await p.locator('#caps-typed-prepare').click();
  await p.waitForFunction(()=>!document.getElementById('caps-typed-csv').disabled);
  const files={};
  for(const format of ['csv','xlsx','audit']){
   const request=p.waitForEvent('download');await p.locator('#caps-typed-'+format).click();
   const file=await request;files[format]={name:file.suggestedFilename(),data:fs.readFileSync(await file.path())};
  }
  const proof=JSON.parse(files.audit.data);
  const expectedDigest=require('node:crypto').createHash;
  check('typed export keeps one proven row and explicitly reports two rejected rows',
      proof.accepted.length===1&&proof.rejected.length===2&&proof.partial);
  check('both exports use partial filenames and match the audit hashes',
      ['csv','xlsx'].every(f=>files[f].name==='CAPS_PARTIAL.'+f&&proof.outputs[f].digest===expectedDigest('sha256').update(files[f].data).digest('hex')));
  check('CSV keeps identifier, literal zero, and multiline quotes',files.csv.data.toString().includes('"0123456031"')&&
      files.csv.data.toString().includes('"Heat, ""grade""\nB"')&&files.csv.data.toString().includes(',0,'));
  check('XLSX encodes identifiers as strings and numeric zero as a number',await p.evaluate(async b64=>{
   const zip=await JSZip.loadAsync(b64,{base64:true});
   const sheet=await zip.file('xl/worksheets/sheet1.xml').async('string');
   return sheet.includes('<c r="AA2" t="inlineStr"><is><t xml:space="preserve">0123456031</t>')&&
       sheet.includes('<c r="C2" t="n"><v>0</v>')&&!sheet.includes('<f>');
  },files.xlsx.data.toString('base64')));
  check('writer refuses risky CSV formula-like text while allowing literal XLSX',await p.evaluate(async proof=>{
   proof.accepted[0].cells[1]='=1+1';
   try{CapsTypedExport.csv(proof);return false;}catch{
    const z=await JSZip.loadAsync(await CapsTypedExport.xlsx(proof));
    const x=await z.file('xl/worksheets/sheet1.xml').async('string');
    return x.includes('>=1+1</t>')&&!x.includes('<f>');
   }
  },proof));
  if(process.env.WORD_PRESERVATION_OUTPUT) for(const {name,data} of Object.values(files))
   fs.writeFileSync(path.join(process.env.WORD_PRESERVATION_OUTPUT,name),data);
  await p.locator('#caps-map-profile').selectOption('caps-28');
  check('changing mapping disables previous typed output',await p.locator('#caps-typed-xlsx').isDisabled());

  if(process.env.WORD_PRESERVATION_NATIVE){
   await p.locator('#caps-map-db').setInputFiles([]);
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
   const expanded=await p.evaluate(async()=>{
    const {converted,report}=WordPreservationUI.get();
    const source=await CapsExplicit.readSource(converted.html,report);
    return [[33,8,3],[35,11,4],[37,10,4],[39,18,4],[41,8,4]].map(([n,lastRow,suffixWidth])=>{
     const table=source.tables.find(t=>t.number===n);
     return CapsExplicit.map(source,{profile:'caps-30',tableId:table.id,headerRow:2,firstRow:3,lastRow,
      prefixColumn:2,firstSizeColumn:3,lastSizeColumn:22,suffixWidth,marker:'-'});
    });
   });
   check('five native matrices keep 322 numeric pairs, 546 exclusions and 32 unresolved alphanumeric positions',
      expanded.reduce((a,x)=>a+x.records.length,0)===322&&expanded.reduce((a,x)=>a+x.exclusions.length,0)===546&&
      expanded.reduce((a,x)=>a+x.issues.length,0)===32&&expanded[3].issues.length===32);
   for(const [n,last,width] of [[33,8,3],[35,11,4],[37,10,4],[39,18,4],[41,8,4]]){
    await configure(n,last,22);
    await p.locator('#caps-map-form [name="suffixWidth"]').fill(String(width));
    await p.getByRole('button',{name:'Preview explicit mapping'}).click();
    await p.locator('#caps-map-add').click();
   }
   await p.locator('#caps-map-combine').click();
   const combined=await p.evaluate(()=>CapsMappingUI.get());
   check('UI combines five saved matrices with one identity and keeps unselected tables visible',
    combined.plan.matrices.length===5&&combined.records.length===322&&combined.unclassifiedTables.length===171&&
    combined.issues.length===32&&combined.exclusions.length===546);
   if(process.env.WORD_PRESERVATION_OUTPUT)fs.writeFileSync(path.join(process.env.WORD_PRESERVATION_OUTPUT,'native-five-matrices.json'),
      JSON.stringify(expanded.map(x=>({table:x.plan.tableId,records:x.records.map(r=>({mesc:r.mesc,dn:r.dn})),issues:x.issues.length,excluded:x.exclusions.length}))));
  }
  check('no uncaught browser errors',!errors.length);
  console.log(JSON.stringify({checks,total:checks.length}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

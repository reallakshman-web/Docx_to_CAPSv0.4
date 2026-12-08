const CapsMappingUI = (() => {
    'use strict';
    const $=id=>document.getElementById(id);
    const root=$('tab-caps'), template=$('caps-mapping-template');
    const panel=template.content.firstElementChild.cloneNode(true);
    root.before(panel);
    panel.hidden=true;
    for(const b of document.querySelectorAll('.xy-tab')) b.addEventListener('click',()=>{panel.hidden=b.id!=='xy-tab-caps';});
    // Programmatic tab changes must follow the existing tab visibility, too.
    new MutationObserver(()=>{panel.hidden=root.hidden;}).observe(root,{attributes:true,attributeFilter:['hidden']});
    const form=$('caps-map-form'), message=$('caps-map-status'), preview=$('caps-map-preview');
    const table=$('caps-map-table'), bindingArea=$('caps-map-bindings');
    let source=null, database=null, result=null, sourceVersion=0, dbVersion=0, liveRun=null;
    const saved=new Map();
    const option=(list,label,value)=>list.append(new Option(label,value));
    const fail=e=>{message.textContent=e.message;};
    function clearResult(){result=null;$('caps-map-evidence').disabled=true;preview.replaceChildren();document.dispatchEvent(new Event('caps-mapping-invalidated'));}
    const changed=()=>{clearResult();if(source)message.textContent='Ready to preview the current settings.';};
    function sourceControls(s) {
        saved.clear();showSaved();source=s; table.replaceChildren();option(table,'Select the physical matrix','');
        if(s)for(const t of s.tables)option(table,t.number+' · '+t.part+' · '+(t.title||'(untitled)'),t.id);
        changed();
    }
    async function loadSource(fromCurrent) {
        const token=++sourceVersion;
        sourceControls(null);liveRun=null;message.textContent='Reading source evidence…';
        try {
            let html,ledger,current=null;
            if(fromCurrent) {
                current=WordPreservationUI.get();
                if(!current)throw Error('Convert Word to structured HTML in Word/HTML diff first.');
                html=current.converted.html;ledger=current.report;
            } else {
                const hf=$('caps-map-html').files[0],af=$('caps-map-audit').files[0];
                if(!hf||!af)throw Error('Select the matching structured HTML and audit JSON files.');
                if(hf.size>32*1024*1024||af.size>64*1024*1024)throw Error('Source review files exceed the import limit.');
                html=await hf.text();ledger=JSON.parse(await af.text());
            }
            const candidate=await CapsExplicit.readSource(html,ledger);
            if(token!==sourceVersion||(current && WordPreservationUI.get()!==current))return;
            liveRun=current;sourceControls(candidate);
            message.textContent=candidate.tables.length+' source tables loaded. Select the physical CAPS matrix.';
        } catch(e){if(token===sourceVersion)fail(e);}
    }
    function refreshBindings() {
        bindingArea.replaceChildren();
        const cols=CapsExplicit.profiles[$('caps-map-profile').value]||[];
        if(!database)return;
        for(const name of cols) {
            if(['MESC number','Size 1 (DN)'].includes(name))continue;
            const label=document.createElement('label'), select=document.createElement('select');
            label.append(name+' ',select); label.style.display='block';
            select.dataset.capsColumn=name;option(select,'Unmapped','');
            for(const k of database.fields)option(select,k,k);
            bindingArea.append(label);
        }
    }
    $('caps-map-use-current').onclick=()=>loadSource(true);
    $('caps-map-load').onclick=()=>loadSource(false);
    for(const id of ['caps-map-html','caps-map-audit']) $(id).addEventListener('change',()=>{
        ++sourceVersion;liveRun=null;sourceControls(null);message.textContent='Load the matching HTML and audit files.';
    });
    $('caps-map-profile').onchange=refreshBindings;
    $('caps-map-db').onchange=async e=>{
        const f=e.target.files[0],token=++dbVersion;
        database=null;saved.clear();showSaved();refreshBindings();clearResult();
        try {
            if(!f) return;
            if(f.size>32*1024*1024)throw Error('DB snapshot exceeds the import limit.');
            const next=await CapsExplicit.readDb(await f.text());
            if(token!==dbVersion)return;
            database=next;refreshBindings();
            message.textContent='Loaded '+next.authority+' · version '+next.version+'. Bind each field explicitly.';
        } catch(error){if(token===dbVersion)fail(error);}
    };
    form.addEventListener('input',changed);
    document.getElementById('fileInput').addEventListener('change',()=>{
        if(liveRun) {++sourceVersion;liveRun=null;sourceControls(null);}
    });
    form.onsubmit=e=>{
        e.preventDefault();clearResult();
        try {
            if(!source||(liveRun&&WordPreservationUI.get()!==liveRun))
                throw Error('Load or refresh the structured source.');
            const inputs=new FormData(form);
            const numeric=['headerRow','firstRow','lastRow','prefixColumn','firstSizeColumn','lastSizeColumn','suffixWidth'];
            const plan={profile:inputs.get('profile'),tableId:table.value,marker:inputs.get('marker'),dbBindings:{}};
            for(const k of numeric)plan[k]=Number(inputs.get(k));
            for(const node of bindingArea.querySelectorAll('select')) {
                if(node.value)plan.dbBindings[node.dataset.capsColumn]=node.value;
            }
            result=CapsExplicit.map(source,plan,database);
            const incomplete=result.records.filter(r=>r.disposition!=='mapped-preview').length;
            message.textContent=result.records.length+' candidates · '+incomplete+' incomplete or conflicting · '+result.issues.length+
                ' input issues · '+result.exclusions.length+' explicit exclusions · '+result.unclassifiedTables.length+' tables not mapped.';
            const list=document.createElement('ol');
            for(const x of result.records.slice(0,40)) {
                const item=document.createElement('li'), heading=document.createElement('strong');
                heading.textContent=x.mesc+' · DN '+x.dn+' · '+x.disposition;
                const d=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('pre');
                s.textContent='Source and field evidence';p.textContent=JSON.stringify({source:x.source,fields:x.fields},null,2);
                p.style.overflow='auto';d.append(s,p);item.append(heading,d);list.append(item);
            }
            preview.append(list);$('caps-map-evidence').disabled=false;
        }catch(err){fail(err);}
    };
    $('caps-map-evidence').onclick=()=>{
        if(!result||(liveRun&&WordPreservationUI.get()!==liveRun)){clearResult();return;}
        const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
        const a=document.createElement('a');a.href=url;a.download='caps-mapping-evidence.json';a.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
    };
    function showSaved() {
        $('caps-map-saved').textContent=saved.size+' reviewed matrices selected.';
        $('caps-map-combine').disabled=!saved.size;
        $('caps-map-clear-saved').disabled=!saved.size;
    }
    $('caps-map-add').onclick=()=>{
        const x=result;
        if(!x?.plan?.tableId||(liveRun&&WordPreservationUI.get()!==liveRun))return;
        saved.set(x.plan.tableId,x);showSaved();
    };
    $('caps-map-clear-saved').onclick=()=>{saved.clear();showSaved();clearResult();};
    $('caps-map-combine').onclick=()=>{
        clearResult();
        try {
            if(!source||(liveRun&&WordPreservationUI.get()!==liveRun))throw Error('Load or refresh the structured source.');
            if([...saved.values()].some(p=>p.profile!==$('caps-map-profile').value))
                throw Error('Saved matrices use a different layout. Use that layout or clear the saved selection.');
            result=CapsExplicit.combine([...saved.values()]);
            message.textContent=result.records.length+' combined candidates · '+result.issues.length+
                ' input issues · '+result.exclusions.length+' explicit exclusions · '+result.unclassifiedTables.length+' tables not mapped. Field evidence is in the download.';
            $('caps-map-evidence').disabled=false;
        }catch(error){fail(error);}
    };
    showSaved();

    return {get:()=>result&&(!liveRun||WordPreservationUI.get()===liveRun)?result:null};
})();

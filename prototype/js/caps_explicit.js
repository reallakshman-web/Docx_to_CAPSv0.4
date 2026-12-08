/* Explicit CAPS mapping. No legacy table detection, inferred defaults or fuzzy joins. */
const CapsExplicit = (() => {
    'use strict';
    const integer = s => /^[0-9]+$/.test(s) && Number.isSafeInteger(Number(s));
    const position = (value,name,min=1) => {
        if (!Number.isSafeInteger(value)||value<min) throw Error(name+' must be an integer ≥ '+min+'.');
        return value;
    };
    const key=(id,dn)=>JSON.stringify([id,dn]);
    const profiles = Object.freeze({
        'caps-30': Object.freeze(XYCapsColumns.slice()),
        'caps-28': Object.freeze(XYCapsColumns.filter(c=>!['Ca (in)','Rating'].includes(c)))
    });
    const owned=(parent,kind)=>[...parent.querySelectorAll('[data-kind="'+kind+'"][data-source-id]')]
        .filter(e=>e.parentElement.closest('[data-source-id]')===parent);
    const id=e=>e?.getAttribute('data-source-id')??null;
    function cellText(cell) {
        const paragraphs=owned(cell,'paragraph');
        return paragraphs.map(p=>owned(p,'text').map(s=>s.textContent).join('')).join('\n');
    }
    function sectionCells(row) { return owned(row,'cell'); }
    async function readSource(html,report) {
        if (typeof html!=='string' || !html || html.length>32*1024*1024) throw Error('Structured HTML is missing or too large.');
        if (report?.schema!=='word-preservation/v1' || typeof report.revision!=='string' ||
            await XYInventory.hash(html)!==report.htmlSha256) throw Error('Audit and HTML do not describe the same conversion.');
        const template=document.createElement('template');
        template.innerHTML=html;
        const dom=template.content;
        const ledger=new Map(report.dispositions.map(r=>[r.id,r]));
        const sourceIds=[...dom.querySelectorAll('[data-source-id]')].map(id);
        if(new Set(sourceIds).size!==sourceIds.length||ledger.size!==report.dispositions.length)
            throw Error('Duplicate source occurrence in HTML or audit.');
        const tables=[...dom.querySelectorAll('table[data-source-id]')].map((table,i)=>{
            const source=ledger.get(id(table));
            if(source?.kind!=='table'||source?.status!=='preserved')return null;
            const rows=owned(table,'row');
            const first=rows.length?sectionCells(rows[0])[0]:null;
            return {table,rows,id:id(table),number:i+1,part:source.part,path:source.path,title:first?cellText(first):''};
        }).filter(Boolean);
        return {tables,ledger,revision:report.revision,htmlSha256:report.htmlSha256};
    }
    async function readDb(raw) {
        if(raw.length>32*1024*1024)throw Error('DB snapshot exceeds the import limit.');
        const value=JSON.parse(raw);
        if(value?.schema!=='caps-db/v1' || typeof value.version!=='string' || !value.version.trim() ||
            typeof value.authority!=='string' || !value.authority.trim() || !Array.isArray(value.rows))
            throw Error('DB snapshot must declare schema, version, authority, and rows.');
        const rows=new Map(), fields=new Set();
        value.rows.forEach((record,index)=>{
            if(typeof record?.mesc!=='string'||!/^[0-9]{10}$/.test(record.mesc)||
                !Number.isSafeInteger(record.dn)||record.dn<=0 || !record.values ||
                typeof record.values!=='object' || Array.isArray(record.values))
                throw Error('Invalid DB record '+(index+1)+'. Keys require 10-character MESC and positive DN.');
            for(const [name,v] of Object.entries(record.values)) {
                if(v!==null&&typeof v!=='string'&&(typeof v!=='number'||!Number.isFinite(v)||
                    (Number.isInteger(v)&&!Number.isSafeInteger(v))))throw Error('Invalid DB field '+name+' on record '+(index+1)+'.');
                fields.add(name);
            }
            for(const [name,unit] of Object.entries(record.units||{})) {
                if(!Object.hasOwn(record.values,name)||typeof unit!=='string'||!unit.trim())throw Error('Invalid DB unit for '+name+' on record '+(index+1)+'.');
            }
            const k=key(record.mesc,record.dn), matches=rows.get(k)||[];
            matches.push({record,index:index+1});rows.set(k,matches);
        });
        return {version:value.version,authority:value.authority,digest:await XYInventory.hash(raw),rows,fields};
    }
    function map(source, plan, db=null) {
        const columns=profiles[plan.profile];
        if(!columns)throw Error('Select a CAPS layout.');
        const chosen=source.tables.find(t=>t.id===plan.tableId);
        if(!chosen)throw Error('Select a preserved table from the current Word revision.');
        const h=position(plan.headerRow,'DN header row'), first=position(plan.firstRow,'First data row'), last=position(plan.lastRow,'Last data row');
        const p=position(plan.prefixColumn,'MESC prefix cell'), l=position(plan.firstSizeColumn,'First DN cell'), r=position(plan.lastSizeColumn,'Last DN cell');
        const width=position(plan.suffixWidth,'Suffix digit count');
        if(first<=h||last<first||last>chosen.rows.length||r<l||p>=l||width>=10)
            throw Error('Row/column ranges or suffix length do not fit the selected matrix.');
        if(r>sectionCells(chosen.rows[h-1]).length)
            throw Error('Selected DN range extends beyond the header row.');
        if(typeof plan.marker!=='string'||!plan.marker || /^[0-9]+$/.test(plan.marker))
            throw Error('Declare the exact non-applicable marker used by this source.');
        const bindings=plan.dbBindings||{};
        for(const [field,name] of Object.entries(bindings)) {
            if(!columns.includes(field)||['MESC number','Size 1 (DN)'].includes(field)||typeof name!=='string'||!name||
                !db?.fields.has(name))throw Error('Invalid or unavailable DB binding for '+field+'.');
        }
        const cellFacts=(cell)=>{
            const row=cell?.parentElement;
            const fact=source.ledger.get(id(cell));
            if (!cell||fact?.kind!=='cell'||fact.status!=='preserved'||fact.owner!==id(row)||
                cell.colSpan!==1||cell.hasAttribute('data-vertical-merge')||row.hasAttribute('data-grid-before')||
                row.hasAttribute('data-grid-after')||cell.querySelector('table, [data-kind="story"]'))
                return null;
            return {id:fact.id,part:fact.part,path:fact.path,raw:cellText(cell)};
        };
        const header=sectionCells(chosen.rows[h-1]), exclusions=[], issues=[], candidates=[];
        for(let row=first;row<=last;row++){
            const cells=sectionCells(chosen.rows[row-1]), prefix=cellFacts(cells[p-1]);
            for(let col=l;col<=r;col++){
                const dnCell=cellFacts(header[col-1]), suffix=cellFacts(cells[col-1]);
                const witness={row,column:col,source:[prefix,suffix,dnCell].filter(Boolean)};
                if(suffix&&suffix.raw===plan.marker) {
                    exclusions.push({...witness,reason:'Explicit not-applicable marker',status:'excluded'});continue;
                }
                if(!prefix||!suffix||!dnCell) {issues.push({...witness,reason:'Missing, nested or merged physical cell.'});continue;}
                if(!integer(dnCell.raw)||Number(dnCell.raw)<=0||!/^[0-9]+$/.test(prefix.raw)||
                    !/^[0-9]+$/.test(suffix.raw)||suffix.raw.length!==width||prefix.raw.length+width!==10){
                    issues.push({...witness,reason:'Expected positive DN and a literal 10-digit prefix + suffix; no trimming or padding applied.'});continue;
                }
                candidates.push({...witness,mesc:prefix.raw+suffix.raw,dn:Number(dnCell.raw)});
            }
        }
        const counts=new Map();
        candidates.forEach(x=>{const k=key(x.mesc,x.dn);counts.set(k,(counts.get(k)||0)+1);});
        const records=candidates.map(candidate=>{
            const matchKey=key(candidate.mesc,candidate.dn), duplicate=counts.get(matchKey)>1;
            const matches=db?.rows.get(matchKey)||[];
            const fields=columns.map(column=>{
                if(column==='MESC number')return {column,status:'mapped',type:'identifier',value:candidate.mesc,
                    rule:'literal prefix + fixed-width suffix',sources:candidate.source.slice(0,2)};
                if(column==='Size 1 (DN)')return {column,status:'mapped',type:'integer',unit:'DN',value:candidate.dn,
                    rule:'positive integer from selected DN header',sources:candidate.source.slice(2)};
                const bind=bindings[column];
                if(!bind)return {column,status:'unmapped',value:null};
                const evidence={authority:db.authority,version:db.version,digest:db.digest,column:bind,
                    sourceKey:{mesc:candidate.mesc,dn:candidate.dn},records:matches.map(m=>m.index),unit:matches.length===1?matches[0].record.units?.[bind]??null:null};
                if(matches.length!==1)return {column,status:matches.length?'ambiguous-db-key':'no-db-match',value:null,evidence};
                const values=matches[0].record.values;
                if(!Object.hasOwn(values,bind))return {column,status:'no-db-field',value:null,evidence};
                return {column,status:values[bind]===null?'explicit-db-null':'mapped',type:values[bind]===null?'blank':typeof values[bind],value:values[bind],evidence};
            });
            const complete=!duplicate&&fields.every(f=>f.status==='mapped'||f.status==='explicit-db-null');
            return {...candidate,fields,disposition:duplicate?'duplicate-source-key':complete?'mapped-preview':'incomplete'};
        });
        return {schema:'caps-explicit-preview/v1',profile:plan.profile,wordSha:source.revision,htmlSha:source.htmlSha256,
            plan,columns,records,issues,exclusions,
            unclassifiedTables:source.tables.filter(t=>t.id!==chosen.id).map(({id,part,path})=>({id,part,path})),
            db:db?{digest:db.digest,version:db.version,authority:db.authority}:null};
    }
    function combine(previews) {
        if(!Array.isArray(previews)||previews.length===0)throw Error('Add at least one reviewed matrix.');
        const base=previews[0], selected=new Set(), labels=new Map();
        for(const part of previews) {
            if(part.schema!=='caps-explicit-preview/v1'||part.wordSha!==base.wordSha||part.htmlSha!==base.htmlSha||
                part.profile!==base.profile||part.db?.digest!==base.db?.digest||!part.plan?.tableId)
                throw Error('Reviewed matrices must use one current source, CAPS layout, and DB snapshot.');
            if(selected.has(part.plan.tableId))throw Error('A physical table was selected twice.');
            selected.add(part.plan.tableId);
            labels.set(part.plan.tableId,part.plan);
        }
        const records=previews.flatMap(part=>part.records.map(r=>({...r,tableId:part.plan.tableId})));
        const seen=new Map();
        records.forEach(r=>{const k=key(r.mesc,r.dn);seen.set(k,(seen.get(k)||0)+1);});
        for(const r of records)if(seen.get(key(r.mesc,r.dn))>1)r.disposition='duplicate-source-key';
        return {...base,plan:{profile:base.profile,matrices:[...labels.values()]},records,
            issues:previews.flatMap(part=>part.issues.map(x=>({...x,tableId:part.plan.tableId}))),
            exclusions:previews.flatMap(part=>part.exclusions.map(x=>({...x,tableId:part.plan.tableId}))),
            unclassifiedTables:base.unclassifiedTables.filter(x=>!selected.has(x.id))};
    }

    return {profiles,readSource,readDb,map,combine};
})();

/* WANI AND CO – private backup service (Google Apps Script, runs AS waniandco2026@gmail.com)
   - Every request needs the ACCESS KEY (stored only in Script Properties, never in app source).
   - Live snapshot: WANI AND CO Backups/_live/live.json (the only file that is overwritten).
   - Dated backups: WANI AND CO Backups/YYYY/MM/YYYY-MM-DD/wani-backup-<timestamp>-<kind>.json (never overwritten, never deleted). */
const ROOT='WANI AND CO Backups',OWNER='waniandco2026@gmail.com',TZ='Asia/Kolkata';
const PR=()=>PropertiesService.getScriptProperties();
const J=o=>ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const fmt=(d,f)=>Utilities.formatDate(d,TZ,f);
const sha=s=>Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');
const safe=s=>{try{return JSON.parse(s)}catch(e){return null}};
function sub(p,n){const i=p.getFoldersByName(n);return i.hasNext()?i.next():p.createFolder(n)}
function root(){const i=DriveApp.getFoldersByName(ROOT);return i.hasNext()?i.next():DriveApp.createFolder(ROOT)}
function liveFile(){const d=sub(root(),'_live'),i=d.getFilesByName('live.json');return i.hasNext()?i.next():d.createFile('live.json','{}','application/json')}
function counts(d){const o=d.orders||[];return{retailers:(d.retailers||[]).length,products:(d.products||[]).length,orders:o.filter(x=>x.st!=='del').length,deletedOrders:o.filter(x=>x.st==='del').length,visits:(d.visits||[]).length,followups:(d.fu||[]).length,audit:(d.audit||[]).length,tallyDays:d.tally&&d.tally.h?Object.keys(d.tally.h).length:0}}
function eq(a,b){a=String(a||'');b=String(b||'');let r=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)r|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return r===0}
function mail(s,b){try{MailApp.sendEmail(OWNER,s,b)}catch(e){}}

/* ONE-TIME: run setup() from the editor while signed in as the owner account. */
function setup(){const me=Session.getEffectiveUser().getEmail();if(me.toLowerCase()!==OWNER)throw new Error('Run this while signed in as '+OWNER+' (currently '+me+')');
if(!PR().getProperty('KEY'))PR().setProperty('KEY',Utilities.getUuid()+Utilities.getUuid());root();
ScriptApp.getProjectTriggers().forEach(t=>{if(t.getHandlerFunction()==='dailyBackup')ScriptApp.deleteTrigger(t)});
ScriptApp.newTrigger('dailyBackup').timeBased().everyDays(1).atHour(2).create();
Logger.log('ACCESS KEY (paste into the app once, keep private): '+PR().getProperty('KEY'))}

function doGet(){return J({ok:true,service:'WANI AND CO backup'})}
function doPost(e){try{const c=CacheService.getScriptCache(),f=+c.get('f')||0;if(f>=10)return J({ok:false,error:'Too many failed attempts. Try again in 15 minutes.'});
const q=JSON.parse(e.postData.contents);if(!eq(q.key,PR().getProperty('KEY'))){c.put('f',String(f+1),900);return J({ok:false,error:'Unauthorised'})}
const L=LockService.getScriptLock();L.waitLock(30000);try{return J(Object.assign({ok:true},act(q)))}finally{L.releaseLock()}}catch(x){return J({ok:false,error:String(x.message||x)})}}
function act(q){switch(q.action){case 'status':return status();case 'put':return put(q.data,q.force);case 'backup':return backup('manual');case 'list':return{files:listAll().slice(0,100)};case 'get':return get(q.id);default:throw new Error('Unknown action')}}

function put(d,force){if(!d||!['retailers','products','orders','visits'].every(k=>Array.isArray(d[k])))throw new Error('Invalid data');
const txt=JSON.stringify(d),n=counts(d),tot=x=>x.retailers+x.products+x.orders+x.deletedOrders+x.visits,prev=safe(PR().getProperty('LIVE_COUNTS'));
if(!force&&prev&&tot(n)===0&&tot(prev)>0)throw new Error('Refused: this would replace existing cloud data with an empty database.');
const f=liveFile();f.setContent(txt);if(sha(f.getBlob().getDataAsString())!==sha(txt))throw new Error('Cloud copy failed verification – will retry');
PR().setProperties({LIVE_AT:new Date().toISOString(),LIVE_COUNTS:JSON.stringify(n),LIVE_HASH:sha(txt)});return{synced:PR().getProperty('LIVE_AT'),counts:n}}

function backup(kind,now){now=now||new Date();const txt=liveFile().getBlob().getDataAsString(),h=PR().getProperty('LIVE_HASH');
if(!h||txt.length<3)throw new Error('No data synced yet – open the app and sync first');if(sha(txt)!==h)throw new Error('Cloud snapshot failed its integrity check');
const d=JSON.parse(txt),n=counts(d),dir=sub(sub(sub(root(),fmt(now,'yyyy')),fmt(now,'MM')),fmt(now,'yyyy-MM-dd'));
const base='wani-backup-'+fmt(now,'yyyyMMdd-HHmmss')+'-'+kind;let name=base+'.json',k=1;while(dir.getFilesByName(name).hasNext())name=base+'-'+(++k)+'.json';
const file=dir.createFile(name,txt,'application/json');file.setDescription(JSON.stringify({counts:n,sha:h,kind,at:now.toISOString()}));
const back=DriveApp.getFileById(file.getId()).getBlob().getDataAsString();
const ok=sha(back)===h&&JSON.stringify(counts(JSON.parse(back)))===JSON.stringify(n)&&file.getSize()===Utilities.newBlob(txt).getBytes().length;
if(!ok){file.setName('FAILED-'+name);throw new Error('Verification failed for '+name+' (kept as FAILED-… for inspection)')}
const rec={name,id:file.getId(),at:now.toISOString(),size:file.getSize(),counts:n,sha:h,kind,path:fmt(now,'yyyy/MM/yyyy-MM-dd')};
PR().setProperty('LAST_OK',JSON.stringify(rec));PR().deleteProperty('LAST_FAIL');return{backup:rec}}

/* Time-driven trigger target – runs on Google's servers, independent of phone/app. */
function dailyBackup(){try{const r=backup('auto').backup;mail('WANI AND CO backup OK','Saved '+r.path+'/'+r.name+'\nSize '+r.size+' bytes · verified (SHA-256)\n'+JSON.stringify(r.counts))}
catch(x){PR().setProperty('LAST_FAIL',JSON.stringify({at:new Date().toISOString(),error:String(x.message||x)}));mail('WARNING: WANI AND CO backup FAILED',String(x.message||x))}}

function listAll(){const out=[],it=DriveApp.searchFiles("title contains 'wani-backup-' and mimeType = 'application/json' and trashed = false");
while(it.hasNext()){const f=it.next();if(/^wani-backup-/.test(f.getName()))out.push({id:f.getId(),name:f.getName(),size:f.getSize(),at:f.getDateCreated().toISOString(),meta:safe(f.getDescription())})}return out.sort((a,b)=>a.at<b.at?1:-1)}
function get(id){const f=DriveApp.getFileById(id);if(!/^wani-backup-/.test(f.getName()))throw new Error('Not a backup file');return{name:f.getName(),data:f.getBlob().getDataAsString()}}
function status(){const p=PR(),g=k=>safe(p.getProperty(k)),now=new Date();let nx=new Date(fmt(now,'yyyy-MM-dd')+'T02:00:00+05:30');if(nx<=now)nx=new Date(nx.getTime()+864e5);
const sch=ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='dailyBackup');
return{account:Session.getEffectiveUser().getEmail(),lastSync:p.getProperty('LIVE_AT'),liveCounts:g('LIVE_COUNTS'),lastBackup:g('LAST_OK'),lastFail:g('LAST_FAIL'),nextBackup:sch?nx.toISOString():null,scheduled:sch,history:listAll().length}}

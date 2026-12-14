import pg from 'pg';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes,randomInt,createHmac,timingSafeEqual,scryptSync} from 'node:crypto';
import {promises as dns} from 'node:dns';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:2});
let initialized;const schema=`CREATE TABLE IF NOT EXISTS sirks_videos (id text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_video_slugs (slug text PRIMARY KEY, video_id text NOT NULL REFERENCES sirks_videos(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS sirks_leads (email text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_access (token text PRIMARY KEY, email text NOT NULL REFERENCES sirks_leads(email), expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_meta (id text PRIMARY KEY, data jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_login_attempts (ip text PRIMARY KEY, attempts integer NOT NULL, until_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS sirks_lead_verifications (email text PRIMARY KEY, code_hash text NOT NULL, salt text NOT NULL, pending jsonb NOT NULL, attempts integer NOT NULL DEFAULT 0, resends integer NOT NULL DEFAULT 1, resend_until timestamptz NOT NULL, expires timestamptz NOT NULL);
`;async function q(s,v=[]){if(!initialized)initialized=pool.query(schema).catch(e=>{initialized=undefined;throw e});await initialized;return pool.query(s,v)};const eq=(a,b)=>{const x=Buffer.from(String(a||'')),y=Buffer.from(String(b||''));return x.length===y.length&&timingSafeEqual(x,y)};
function sign(s){return createHmac('sha256',process.env.SESSION_SECRET).update(s).digest('hex')}
function cookie(req,n){return (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(n+'='))?.slice(n.length+1)||''}
function admin(req){const [t,h]=cookie(req,'sirks_admin').split('.');return !!(process.env.SESSION_SECRET&&t&&Number(t)>Date.now()&&eq(h,sign(t)))}
function setCookie(res,n,v,max){res.setHeader('Set-Cookie',`${n}=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${max}`)}
const DDD_SET=new Set([11,12,13,14,15,16,17,18,19,21,22,24,27,28,31,32,33,34,35,37,38,41,42,43,44,45,46,47,48,49,51,53,54,55,61,62,63,64,65,66,67,68,69,71,73,74,75,77,79,81,82,83,84,85,86,87,88,89,91,92,93,94,95,96,97,98,99]);
const DISPOSABLE_DOMAINS=new Set(['mailinator.com','yopmail.com','guerrillamail.com','guerrillamail.info','sharklasers.com','10minutemail.com','10minutemail.net','temp-mail.org','tempmail.com','tempmail.net','throwawaymail.com','trashmail.com','dispostable.com','getnada.com','maildrop.cc','mintemail.com','fakeinbox.com','mohmal.com','mailcatch.com','moakt.com','discard.email','mailnesia.com','emailondeck.com','spambog.com','spamgourmet.com','getairmail.com','burnermail.io','mytemp.email','mailpoof.com','tempr.email','mailtemp.net','mailsac.com','mailbox92.ddns.net','crazymailing.com','deadaddress.com']);
function normalizePhone(raw){let d=String(raw||'').replace(/\D/g,'');if(d.length>=12&&d.startsWith('55'))d=d.slice(2);return d}
// shortcut: heuristic fake-number screen catches only repeated/sequential digits; upgrade to a carrier lookup if spam gets through.
function isFakeLocalNumber(local){return /^(\d)\1+$/.test(local)||'0123456789'.slice(0,local.length)===local||'9876543210'.slice(0,local.length)===local}
function validBrazilPhone(raw){const d=normalizePhone(raw);if(d.length!==10&&d.length!==11)return false;if(!DDD_SET.has(Number(d.slice(0,2))))return false;const local=d.slice(2);if(d.length===11&&local[0]!=='9')return false;return !isFakeLocalNumber(local)}
async function emailDomainExists(email){const domain=(email.split('@')[1]||'').toLowerCase();if(!domain||DISPOSABLE_DOMAINS.has(domain))return false;try{if((await dns.resolveMx(domain)).length)return true}catch{}try{await dns.resolve(domain);return true}catch{return false}}
function hashCode(code,salt){return scryptSync(code,salt,64).toString('hex')}
function verificationEmailHtml(code){
  const digits=code.split('').map(d=>`<td style="width:40px;height:52px;background:#0d1320;border:1px solid #245ce8;border-radius:8px;font:600 26px 'Courier New',monospace;color:#c9f36b;text-align:center;vertical-align:middle;" align="center">${d}</td>`).join('<td style="width:8px"></td>');
  return `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#050505;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" style="max-width:420px;margin:0 auto;background:#080b13;border:1px solid #16202f;border-radius:16px;overflow:hidden" cellpadding="0" cellspacing="0">
<tr><td style="padding:28px 32px 8px;text-align:center">
<div style="font:700 20px/1 Arial,sans-serif;color:#ffffff;letter-spacing:2px">SIRKS</div>
</td></tr>
<tr><td style="padding:12px 32px 4px;text-align:center">
<p style="margin:0;color:#ffffff;font:600 17px/1.4 Arial,sans-serif">Confirme seu e-mail</p>
<p style="margin:10px 0 0;color:#9aa4b2;font:14px/1.6 Arial,sans-serif">Use o código abaixo para liberar seus materiais. Ele expira em 10 minutos.</p>
</td></tr>
<tr><td style="padding:22px 32px">
<table role="presentation" align="center" cellpadding="0" cellspacing="0"><tr>${digits}</tr></table>
</td></tr>
<tr><td style="padding:4px 32px 28px;text-align:center">
<p style="margin:0;color:#5b6472;font:12px/1.6 Arial,sans-serif">Se você não pediu esse código, pode ignorar este e-mail.</p>
</td></tr>
</table>
</body></html>`
}
async function sendVerificationEmail(email,code){
  if(!process.env.RESEND_API_KEY)throw Error('RESEND_API_KEY não configurada');
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({from:process.env.RESEND_FROM||'SIRKS <onboarding@resend.dev>',to:email,subject:`${code} é seu código de confirmação SIRKS`,html:verificationEmailHtml(code),text:`Seu código de confirmação é ${code}. Ele expira em 10 minutos.`}),signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error('Falha ao enviar e-mail de confirmação ('+r.status+')')
}
async function issueVerification(email,pending,isResend){
  let data=pending;
  if(isResend){const existing=(await q('SELECT pending FROM sirks_lead_verifications WHERE email=$1',[email])).rows[0];if(!existing){const e=Error('Solicite o cadastro novamente para receber um novo código.');e.status=400;throw e}data=existing.pending}
  const code=String(randomInt(0,1000000)).padStart(6,'0'),salt=randomBytes(16).toString('hex'),json=JSON.stringify(data);
  const row=(await q(`INSERT INTO sirks_lead_verifications(email,code_hash,salt,pending,attempts,resends,resend_until,expires) VALUES($1,$2,$3,$4,0,1,now()+interval '10 minutes',now()+interval '10 minutes')
    ON CONFLICT(email) DO UPDATE SET code_hash=EXCLUDED.code_hash,salt=EXCLUDED.salt,pending=$4,attempts=0,expires=now()+interval '10 minutes',
    resends=CASE WHEN sirks_lead_verifications.resend_until<now() THEN 1 ELSE sirks_lead_verifications.resends+1 END,
    resend_until=CASE WHEN sirks_lead_verifications.resend_until<now() THEN now()+interval '10 minutes' ELSE sirks_lead_verifications.resend_until END
    RETURNING resends`,[email,hashCode(code,salt),salt,json])).rows[0];
  if(row.resends>6){const e=Error('Muitos códigos solicitados. Aguarde alguns minutos e tente novamente.');e.status=429;throw e}
  await sendVerificationEmail(email,code)
}
async function finalizeLead(email,pending){
  const existing=(await q('SELECT data FROM sirks_leads WHERE email=$1',[email])).rows[0]?.data;
  const data={name:pending.name,email,phone:pending.phone,emailConsent:pending.emailConsent===true,phoneConsent:pending.phoneConsent===true,consentDate:new Date().toISOString(),date:existing?.date||new Date().toISOString(),verified:true,videos:[...new Set([...(existing?.videos||[]),String(pending.id||'')])]};
  await q(`INSERT INTO sirks_leads VALUES($1,$2) ON CONFLICT(email) DO UPDATE SET data=sirks_leads.data || jsonb_build_object('verified',true)`,[email,JSON.stringify(data)]);
  await q('DELETE FROM sirks_lead_verifications WHERE email=$1',[email]);
  const token=randomBytes(32).toString('hex');
  await q("INSERT INTO sirks_access VALUES($1,$2,now()+interval '30 days')",[token,email]);
  return token
}
async function yt(path,p){const r=await fetch('https://www.googleapis.com/youtube/v3/'+path+'?'+new URLSearchParams({...p,key:process.env.YOUTUBE_API_KEY}),{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('YouTube API '+r.status);return r.json()}
async function sync(){if(!process.env.YOUTUBE_API_KEY)throw Error('Configure YOUTUBE_API_KEY');const c=(await yt('channels',{part:'contentDetails',forHandle:'sirksvinii'})).items?.[0];if(!c)throw Error('Canal não encontrado');let ids=[],pageToken;do{const p=await yt('playlistItems',{part:'contentDetails',playlistId:c.contentDetails.relatedPlaylists.uploads,maxResults:'50',...(pageToken?{pageToken}:{})});ids.push(...p.items.map(x=>x.contentDetails.videoId));pageToken=p.nextPageToken}while(pageToken);let count=0;for(let i=0;i<ids.length;i+=50){const d=await yt('videos',{part:'snippet,contentDetails,status',id:ids.slice(i,i+50).join(',')});for(const x of d.items||[]){if(x.status.privacyStatus!=='public')continue;const s=x.snippet,m=/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(x.contentDetails.duration),duration=m?+ (m[1]||0)*3600+ +(m[2]||0)*60+ +(m[3]||0):0;const links=[...new Set((s.description.match(/https?:\/\/[^\s<>]+/g)||[]).map(v=>v.replace(/[.,;)]+$/,'')))].map(value=>({type:'link',name:value,value}));const id='yt-'+x.id;const v={id,title:s.title,url:'https://www.youtube.com/watch?v='+x.id,category:'YouTube',description:s.description,date:s.publishedAt,thumbnail:s.thumbnails?.high?.url,duration,isShort:duration>0&&duration<=180&&/#shorts\b/i.test(s.title+' '+s.description),published:true,resources:links};await q(`INSERT INTO sirks_videos VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET data=sirks_videos.data || jsonb_build_object('date',EXCLUDED.data->'date','thumbnail',EXCLUDED.data->'thumbnail','duration',EXCLUDED.data->'duration')`,[id,JSON.stringify(v)]);count++}}await q(`INSERT INTO sirks_meta VALUES('sync',$1) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data`,[JSON.stringify({count,updatedAt:new Date().toISOString()})]);await ensureSlugs();return count}
// Stable URLs. Previous slugs remain reserved as aliases for their original video.
const SITE_ORIGIN='https://sirks.com.br';
const slugify=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,90).replace(/-+$/g,'');
const validSlug=s=>typeof s==='string'&&s.length<=100&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s);
const defaultSlug=v=>v.id==='yt-YriMz7xHqp0'?'guia-openbot':slugify(v.title)||'video-'+slugify(v.id);
async function slugTransaction(fn){
  await q('SELECT 1');
  const c=await pool.connect();
  try{await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(70311280)');const result=await fn(c);await c.query('COMMIT');return result}
  catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
async function reserveSlug(c,v,requested){
  const base=requested||defaultSlug(v);let candidate=base,n=2;
  while(true){const row=(await c.query('SELECT video_id FROM sirks_video_slugs WHERE slug=$1',[candidate])).rows[0];
    if(!row||row.video_id===v.id){await c.query('INSERT INTO sirks_video_slugs(slug,video_id) VALUES($1,$2) ON CONFLICT(slug) DO NOTHING',[candidate,v.id]);return candidate}
    if(requested){const e=Error('Esse endereço já está reservado para outra publicação.');e.status=409;throw e}
    candidate=base.slice(0,88).replace(/-+$/g,'')+'-'+n++;
  }
}
async function backfillSlugs(c){
  const rows=(await c.query("SELECT id,data FROM sirks_videos WHERE COALESCE(data->>'slug','')='' ORDER BY CASE WHEN id='yt-YriMz7xHqp0' THEN 0 ELSE 1 END,id")).rows;
  for(const {id,data} of rows){const slug=await reserveSlug(c,{...data,id});await c.query("UPDATE sirks_videos SET data=jsonb_set(data,'{slug}',to_jsonb($2::text),true) WHERE id=$1",[id,slug])}
}
async function ensureSlugs(){const r=await q("SELECT 1 FROM sirks_videos WHERE COALESCE(data->>'slug','')='' LIMIT 1");if(r.rowCount)await slugTransaction(backfillSlugs)}
async function saveVideoWithSlug(v){
  return slugTransaction(async c=>{await backfillSlugs(c);const old=(await c.query('SELECT data FROM sirks_videos WHERE id=$1',[v.id])).rows[0]?.data;
    const requested=String(v.slug??'').trim();if(requested&&!validSlug(requested)){const e=Error('Use apenas letras minúsculas, números e hífens, até 100 caracteres.');e.status=400;throw e}
    const desired=requested||old?.slug||'';
    // Insert first to satisfy the alias table foreign key; the transaction is atomic.
    if(!old)await c.query('INSERT INTO sirks_videos(id,data) VALUES($1,$2)',[v.id,JSON.stringify(v)]);
    const slug=await reserveSlug(c,v,desired);const data={...v,slug};
    await c.query('UPDATE sirks_videos SET data=$2 WHERE id=$1',[v.id,JSON.stringify(data)]);return slug
  })
}
const htmlEsc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function publicVideoHtml(v){
  const title=String(v.title||'Vídeo')+' | SIRKS',description=String(v.description||v.title||'Vídeos, prompts e ferramentas de desenvolvimento.').replace(/\s+/g,' ').trim().slice(0,200),url=SITE_ORIGIN+'/br/'+v.slug;
  const id=/^yt-([\w-]{11})$/.exec(v.id)?.[1];
  const image=id?'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg':SITE_ORIGIN+'/apple-touch-icon.png';
  const meta=(name,value,property=false)=>`<meta ${property?'property':'name'}="${htmlEsc(name)}" content="${htmlEsc(value)}">`;
  const head='<title>'+htmlEsc(title)+'</title>'+meta('description',description)+`<link rel="canonical" href="${htmlEsc(url)}">`+meta('og:type','video.other',true)+meta('og:site_name','SIRKS',true)+meta('og:title',title,true)+meta('og:description',description,true)+meta('og:url',url,true)+meta('og:image',image,true)+meta('twitter:card','summary_large_image')+meta('twitter:title',title)+meta('twitter:description',description)+meta('twitter:image',image);
  const template=readFileSync(join(process.cwd(),'public','index.html'),'utf8');
  return template.replace(/<title>[\s\S]*?<\/title>/i,()=>head)
}
async function serveVideoPage(req,res){
  await ensureSlugs();const slug=String(req.query.slug||'');
  const v=validSlug(slug)?(await q("SELECT v.data FROM sirks_video_slugs s JOIN sirks_videos v ON v.id=s.video_id WHERE s.slug=$1 AND v.data->>'published'='true'",[slug])).rows[0]?.data:null;
  res.setHeader('Content-Type','text/html; charset=utf-8');
  if(!v)return res.status(404).send('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Vídeo não encontrado | SIRKS</title><body style="background:#080808;color:#fff;font:18px system-ui;padding:10vw"><h1>Vídeo não encontrado</h1><p>O conteúdo pode ter sido removido ou não está publicado.</p><a style="color:#83a8ff" href="/#recursos">Voltar à biblioteca</a></body></html>');
  if(slug!==v.slug){res.setHeader('Location','/br/'+v.slug);return res.status(301).end()}
  return res.status(200).send(publicVideoHtml(v))
}

export default async function handler(req,res){res.setHeader('Cache-Control','no-store');const a=req.query.action||'catalog',b=typeof req.body==='string'?JSON.parse(req.body):req.body||{};const send=(n,d)=>res.status(n).json(d);try{if(req.method==='POST'&&req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return send(403,{error:'Origem inválida'});if(a==='page'&&(req.method==='GET'||req.method==='HEAD'))return await serveVideoPage(req,res);if(a==='cron'){if(!process.env.CRON_SECRET||!eq(req.headers.authorization,'Bearer '+process.env.CRON_SECRET))return send(401,{error:'Não autorizado'});return send(200,{count:await sync()})}if(a==='catalog'&&req.method==='GET'){await ensureSlugs();const rows=(await q(`SELECT data FROM sirks_videos WHERE data->>'published'='true' ORDER BY data->>'date' DESC NULLS LAST`)).rows;const status=(await q("SELECT data FROM sirks_meta WHERE id='sync'")).rows[0]?.data;return send(200,{videos:rows.map(({data:v})=>({...v,resources:(v.resources||[]).map(({type,name,description})=>({type,name,description}))})),status})}if(a==='login'&&req.method==='POST'){if(!process.env.SESSION_SECRET||process.env.SESSION_SECRET.length<32)return send(503,{error:'Configure credenciais fortes'});const ip=String(req.headers['x-forwarded-for']||'unknown').split(',')[0].trim();const r=(await q(`INSERT INTO sirks_login_attempts VALUES($1,1,now()+interval '15 minutes') ON CONFLICT(ip) DO UPDATE SET attempts=CASE WHEN sirks_login_attempts.until_at<now() THEN 1 ELSE sirks_login_attempts.attempts+1 END,until_at=CASE WHEN sirks_login_attempts.until_at<now() THEN now()+interval '15 minutes' ELSE sirks_login_attempts.until_at END RETURNING attempts`,[ip])).rows[0];if(r.attempts>8)return send(429,{error:'Tente novamente em 15 minutos'});const email=String(b.email||'').trim().toLowerCase(), password=String(b.password||'');const emailOk=eq(email,(process.env.ADMIN_EMAIL||'sirqueiravinni@gmail.com').toLowerCase());const passwordOk=password.length<=256&&(process.env.ADMIN_PASSWORD?eq(password,process.env.ADMIN_PASSWORD):eq(scryptSync(password,'613bb2eb69798f46cdcc1951418963a5',64).toString('hex'),'62f33bd0e744fd3b382cef91326fb2f976fcb6b086ab261c04e009068d46389d79a1c9cc1a9765d31bf28df3ee42a06a68a1f84d37f843342fb8993f19ac2ae4'));if(!emailOk||!passwordOk)return send(401,{error:'E-mail ou senha incorretos'});await q('DELETE FROM sirks_login_attempts WHERE ip=$1',[ip]);const t=String(Date.now()+8*3600000);setCookie(res,'sirks_admin',t+'.'+sign(t),28800);return send(200,{ok:true})}if(a==='lead'&&req.method==='POST'){const email=String(b.email||'').trim().toLowerCase(),name=String(b.name||'').trim(),phone=String(b.phone||'');if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||!name||name.length>120)return send(400,{error:'Confira seus dados'});if(!validBrazilPhone(phone))return send(400,{error:'Informe um WhatsApp válido com DDD.'});const pending={name,email,phone:normalizePhone(phone),emailConsent:b.emailConsent===true,phoneConsent:b.phoneConsent===true,id:String(b.id||'')};
  // shortcut: verificação por código desativada por padrão (gerou reclamações); ligue com REQUIRE_LEAD_VERIFICATION=true quando revisarmos o fluxo.
  if(process.env.REQUIRE_LEAD_VERIFICATION==='true'){if(!await emailDomainExists(email))return send(400,{error:'Não foi possível confirmar esse e-mail. Use um endereço válido.'});await issueVerification(email,pending,false);return send(200,{ok:true,pending:true})}
  const token=await finalizeLead(email,pending);setCookie(res,'sirks_access',token,2592000);return send(200,{ok:true})}if(a==='resend'&&req.method==='POST'){const email=String(b.email||'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return send(400,{error:'E-mail inválido'});await issueVerification(email,null,true);return send(200,{ok:true,pending:true})}if(a==='verify'&&req.method==='POST'){const email=String(b.email||'').trim().toLowerCase(),code=String(b.code||'').trim();const row=(await q('UPDATE sirks_lead_verifications SET attempts=attempts+1 WHERE email=$1 AND expires>now() RETURNING code_hash,salt,pending,attempts',[email])).rows[0];if(!row)return send(400,{error:'Código expirado ou não solicitado. Peça um novo código.'});if(row.attempts>5)return send(429,{error:'Muitas tentativas. Peça um novo código.'});if(!eq(hashCode(code,row.salt),row.code_hash))return send(400,{error:'Código incorreto.'});const token=await finalizeLead(email,row.pending);setCookie(res,'sirks_access',token,2592000);return send(200,{ok:true})}if((a==='resource'||a==='resources')&&req.method==='POST'){const access=(await q('SELECT email FROM sirks_access WHERE token=$1 AND expires>now()',[cookie(req,'sirks_access')])).rows[0];if(!access)return send(401,{error:'Cadastro necessário'});const v=(await q("SELECT data FROM sirks_videos WHERE id=$1 AND data->>'published'='true'",[b.id])).rows[0]?.data;if(!v)return send(404,{error:'Publicação não encontrada'});const r=v.resources?.[Number(b.i)];if(a==='resource'&&!r)return send(404,{error:'Recurso não encontrado'});await q(`UPDATE sirks_leads SET data=jsonb_set(data,'{videos}',(SELECT jsonb_agg(DISTINCT val) FROM jsonb_array_elements(COALESCE(data->'videos','[]'::jsonb)||jsonb_build_array($2::text)) AS t(val))) WHERE email=$1`,[access.email,b.id]);return send(200,a==='resources'?{resources:v.resources||[]}:{resource:r})}if(!admin(req))return send(401,{error:'Faça login'});if(a==='admin'&&req.method==='GET'){await ensureSlugs();return send(200,{videos:(await q('SELECT data FROM sirks_videos')).rows.map(x=>x.data),leads:(await q('SELECT data FROM sirks_leads')).rows.map(x=>x.data)})}if(a==='save'&&req.method==='POST'){const v=b.video;if(!v||!/^[-\w]{1,80}$/.test(v.id)||typeof v.title!=='string'||!Array.isArray(v.resources)||v.resources.length>100||v.title.length>500||v.resources.some(r=>!r||!['prompt','skill','link','texto','arquivo'].includes(r.type)||typeof r.name!=='string'||!r.name.trim()||r.name.length>200||typeof r.value!=='string'||!r.value.trim()||r.value.length>250000||(r.type==='link'&&!/^https?:\/\//i.test(r.value))))return send(400,{error:'Publicação ou material inválido'});const slug=await saveVideoWithSlug(v);return send(200,{ok:true,slug})}if(a==='sync'&&req.method==='POST')return send(200,{count:await sync()});if(a==='logout'&&req.method==='POST'){setCookie(res,'sirks_admin','',0);return send(200,{ok:true})}return send(404,{error:'Não encontrado'})}catch(e){if(e.status===400||e.status===409||e.status===429)return send(e.status,{error:e.message});console.error('hub failure',e.code||e.name);return send(500,{error:'Falha no servidor. Confira configuração e logs.'})}}

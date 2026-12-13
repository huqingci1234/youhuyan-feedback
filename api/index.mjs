import { Pool } from "pg";
import { createHash, randomBytes, createPublicKey, verify as cryptoVerify } from "node:crypto";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10000 });
const ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const ADMIN_EMAIL = "89181207@aliyun.com";
const AUTH_BASE = process.env.NEON_AUTH_BASE_URL || "https://ep-round-surf-be88xps2.neonauth.c-9.us-east-2.aws.neon.tech/feedback/auth";
const JWKS_URL = process.env.NEON_AUTH_JWKS_URL || AUTH_BASE.replace(/\/$/,"") + "/.well-known/jwks.json";
let jwksCache = { keys: [], expires: 0 };
const hash = value => createHash("sha256").update(value).digest("hex");
const json = (data, status=200) => new Response(JSON.stringify(data), {status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
const cors = response => { const h=new Headers(response.headers); h.set("Access-Control-Allow-Origin",ORIGIN); h.set("Access-Control-Allow-Headers","Content-Type, Authorization"); h.set("Access-Control-Allow-Methods","GET, POST, OPTIONS"); h.set("Vary","Origin"); return new Response(response.body,{status:response.status,headers:h}); };
const clean = s => String(s??"").trim();
const ticket = () => randomBytes(24).toString("base64url");

async function getJwks(){
  if(jwksCache.expires>Date.now() && jwksCache.keys.length)return jwksCache.keys;
  const r=await fetch(JWKS_URL,{headers:{"Accept":"application/json"}});
  if(!r.ok)throw new Error("无法获取登录验证公钥");
  const d=await r.json();if(!Array.isArray(d.keys))throw new Error("登录验证公钥格式无效");
  jwksCache={keys:d.keys,expires:Date.now()+5*60*1000};return d.keys;
}
function b64url(s){return Buffer.from(s,"base64url");}
async function admin(req){
  const auth=req.headers.get("authorization")||"";
  if(!/^Bearer\s+/i.test(auth))return false;
  const token=auth.replace(/^Bearer\s+/i,"").trim(), parts=token.split(".");
  if(parts.length!==3)return false;
  try{
    const header=JSON.parse(b64url(parts[0]).toString("utf8"));
    const payload=JSON.parse(b64url(parts[1]).toString("utf8"));
    if(!["RS256","EdDSA"].includes(header.alg)||!header.kid)return false;
    const keys=await getJwks(), jwk=keys.find(k=>k.kid===header.kid);
    if(!jwk)return false;
    const key=createPublicKey({key:jwk,format:"jwk"});
    const signed=Buffer.from(parts[0]+"."+parts[1]);
    const signature=b64url(parts[2]);
    const valid=header.alg==="EdDSA" ? (jwk.kty==="OKP" && jwk.crv==="Ed25519" && cryptoVerify(null,signed,key,signature)) : (jwk.kty==="RSA" && cryptoVerify("RSA-SHA256",signed,key,signature));
    if(!valid)return false;
    const issuer=new URL(AUTH_BASE).origin;
    if(payload.iss!==issuer && payload.iss!==AUTH_BASE)return false;
    if(!payload.sub || !payload.exp || payload.exp*1000<Date.now())return false;
    if(payload.nbf && payload.nbf*1000>Date.now()+30000)return false;
    return String(payload.email||"").toLowerCase()===ADMIN_EMAIL && payload.email_verified!==false;
  }catch(error){console.error("admin-auth",error);return false;}
}

async function handle(req) {
  if(req.method==="OPTIONS") return new Response(null,{status:204});
  const url=new URL(req.url), path=url.pathname.replace(/\/$/,"");
  if(req.method==="GET"&&path==="/health") return json({ok:true,service:"youhuyan-feedback-api"});
  if(req.method==="POST"&&path==="/api/feedback"){
    let body; try{body=await req.json()}catch{return json({error:"请求格式无效"},400)}
    const nickname=clean(body.nickname).slice(0,30)||"访客", message=clean(body.message);
    if(message.length<2||message.length>3000)return json({error:"问题描述需为 2 至 3000 个字符"},400);
    const code=ticket();
    const result=await pool.query("INSERT INTO public.feedback_messages(ticket_code,access_token_hash,nickname,message,status) VALUES($1,$2,$3,$4,'open') RETURNING id,created_at",[code.slice(0,12),hash(code),nickname,message]);
    return json({ticket_code:code,created_at:result.rows[0].created_at},201);
  }
  if(req.method==="GET"&&path.startsWith("/api/feedback/")){
    const code=clean(decodeURIComponent(path.slice("/api/feedback/".length)));
    if(!/^[A-Za-z0-9_-]{25,40}$/.test(code))return json({error:"查询凭证无效"},404);
    const found=await pool.query("SELECT id,ticket_code,nickname,message,status,created_at,updated_at FROM public.feedback_messages WHERE access_token_hash=$1 LIMIT 1",[hash(code)]);
    if(!found.rowCount)return json({error:"没有找到这条反馈，请检查查询凭证"},404);
    const replies=await pool.query("SELECT body,created_at FROM public.feedback_replies WHERE message_id=$1 AND is_admin=true ORDER BY created_at ASC",[found.rows[0].id]);
    return json({...found.rows[0],replies:replies.rows});
  }
  if(path==="/api/admin/feedback"&&req.method==="GET"){
    if(!await admin(req))return json({error:"管理员登录验证失败"},401);
    const rows=await pool.query("SELECT id,ticket_code,nickname,message,status,created_at FROM public.feedback_messages ORDER BY created_at DESC LIMIT 100");
    return json({items:rows.rows});
  }
  if(path==="/api/admin/reply"&&req.method==="POST"){
    if(!await admin(req))return json({error:"管理员登录验证失败"},401);
    let body;try{body=await req.json()}catch{return json({error:"请求格式无效"},400)}
    const id=clean(body.message_id), reply=clean(body.body);
    if(!/^[0-9a-f-]{36}$/i.test(id)||!reply||reply.length>3000)return json({error:"留言编号或回复内容无效"},400);
    const exists=await pool.query("SELECT id FROM public.feedback_messages WHERE id=$1",[id]);
    if(!exists.rowCount)return json({error:"反馈不存在"},404);
    await pool.query("INSERT INTO public.feedback_replies(message_id,body,is_admin) VALUES($1,$2,true)",[id,reply]);
    await pool.query("UPDATE public.feedback_messages SET status='replied',updated_at=now() WHERE id=$1",[id]);
    return json({ok:true});
  }
  return json({error:"Not found"},404);
}
export default { async fetch(request) { try { return cors(await handle(request)); } catch(error) { console.error("feedback-api",error); return cors(json({error:"服务暂时不可用，请稍后再试"},500)); } } };

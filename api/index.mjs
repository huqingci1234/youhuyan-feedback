import { Pool } from "pg";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10000 });
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const ORIGIN = process.env.ALLOWED_ORIGIN || "*";
const hash = value => createHash("sha256").update(value).digest("hex");
const json = (data, status=200) => new Response(JSON.stringify(data), {status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
const cors = response => { const h=new Headers(response.headers); h.set("Access-Control-Allow-Origin",ORIGIN); h.set("Access-Control-Allow-Headers","Content-Type, Authorization"); h.set("Access-Control-Allow-Methods","GET, POST, OPTIONS"); h.set("Vary","Origin"); return new Response(response.body,{status:response.status,headers:h}); };
const admin = req => { const value=(req.headers.get("authorization")||"").replace(/^Bearer\s+/i,""); if(!ADMIN_TOKEN||value.length!==ADMIN_TOKEN.length)return false; try{return timingSafeEqual(Buffer.from(value),Buffer.from(ADMIN_TOKEN));}catch{return false;} };
const clean = s => String(s??"").trim();
const ticket = () => randomBytes(24).toString("base64url");

async function handle(req) {
  if(req.method==="OPTIONS") return new Response(null,{status:204});
  const url=new URL(req.url), path=url.pathname.replace(/\/$/,"");
  if(req.method==="GET"&&path==="/health") return json({ok:true,service:"youhuyan-feedback-api"});
  if(req.method==="POST"&&path==="/api/feedback"){
    let body; try{body=await req.json()}catch{return json({error:"请求格式无效"},400)}
    const nickname=clean(body.nickname).slice(0,30)||"访客", message=clean(body.message);
    if(message.length<2||message.length>3000)return json({error:"问题描述需为 2 至 3000 个字符"},400);
    // A random, unguessable ticket is shown once. Only its SHA-256 digest is stored.
    const code=ticket();
    const result=await pool.query(
      "INSERT INTO public.feedback_messages(ticket_code,access_token_hash,nickname,message,status) VALUES($1,$2,$3,$4,'open') RETURNING id,created_at",
      [code.slice(0,12),hash(code),nickname,message]
    );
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
    if(!admin(req))return json({error:"管理员身份验证失败"},401);
    const rows=await pool.query("SELECT id,ticket_code,nickname,message,status,created_at FROM public.feedback_messages ORDER BY created_at DESC LIMIT 100");
    return json({items:rows.rows});
  }
  if(path==="/api/admin/reply"&&req.method==="POST"){
    if(!admin(req))return json({error:"管理员身份验证失败"},401);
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
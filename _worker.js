const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
});
const fail = (message, status = 400) => json({ error: message }, status);
const enc = new TextEncoder();
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"===".slice((s.length+3)%4)), c=>c.charCodeAt(0));
const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))].map(x=>x.toString(16).padStart(2,"0")).join("");
const uuid = () => crypto.randomUUID();
const clean = (s, n=3000) => String(s ?? "").trim().slice(0,n);
const cookie = (name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

async function signSession(email, secret) {
  const payload = b64u(enc.encode(JSON.stringify({ email, exp: Date.now()+12*60*60*1000 })));
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return payload+"."+b64u(sig);
}
async function isAdmin(request, env) {
  const raw = request.headers.get("cookie") || "";
  const match = raw.match(/(?:^|; )yh_admin=([^;]+)/);
  if (!match || !env.SESSION_SECRET) return false;
  try {
    const [payload, signature] = match[1].split(".");
    const key = await crypto.subtle.importKey("raw", enc.encode(env.SESSION_SECRET), {name:"HMAC",hash:"SHA-256"}, false, ["verify"]);
    if (!await crypto.subtle.verify("HMAC", key, unb64u(signature), enc.encode(payload))) return false;
    const data = JSON.parse(new TextDecoder().decode(unb64u(payload)));
    return data.email === String(env.ADMIN_EMAIL || "").toLowerCase() && data.exp > Date.now();
  } catch { return false; }
}
const requireBindings = (env) => !!(env.DB && env.UPLOADS);
async function attachmentResponse(object, filename="image") {
  if (!object) return fail("图片不存在",404);
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("cache-control","private, no-store");
  headers.set("content-disposition",`inline; filename="${filename.replace(/["\\\\]/g,"")}"`);
  return new Response(object.body,{headers});
}

async function api(request, env, url) {
  const path = url.pathname.replace(/\/$/,"");
  if (request.method==="GET" && path==="/health") return json({ok:true,service:"youhuyan-cloudflare"});
  if (!requireBindings(env)) return fail("Cloudflare D1 或 R2 绑定尚未配置",503);

  if (request.method==="POST" && path==="/api/admin/login") {
    let body; try { body=await request.json(); } catch { return fail("请求格式无效"); }
    const email=clean(body.email,254).toLowerCase(), password=String(body.password||"");
    if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD || !env.SESSION_SECRET) return fail("管理员密钥尚未在 Cloudflare 设置",503);
    if (email!==String(env.ADMIN_EMAIL).toLowerCase() || password!==env.ADMIN_PASSWORD) return fail("邮箱或密码错误",401);
    const token=await signSession(email,env.SESSION_SECRET);
    return json({ok:true,email},{headers:{"set-cookie":cookie("yh_admin",token,43200)}});
  }
  if (request.method==="POST" && path==="/api/admin/logout")
    return json({ok:true},{headers:{"set-cookie":cookie("yh_admin","",0)}});
  if (request.method==="GET" && path==="/api/admin/session") {
    if (!await isAdmin(request,env)) return fail("请先登录",401);
    return json({ok:true,email:String(env.ADMIN_EMAIL).toLowerCase()});
  }

  if (request.method==="POST" && path==="/api/feedback") {
    let form; try { form=await request.formData(); } catch { return fail("表单格式无效"); }
    const nickname=clean(form.get("nickname"),30)||"访客";
    const message=clean(form.get("message"),3000);
    if (message.length<2) return fail("问题描述至少需要 2 个字符");
    const files=form.getAll("images").filter(x=>x && typeof x.arrayBuffer==="function" && x.size>0);
    if (files.length>4) return fail("最多上传 4 张图片");
    for (const f of files) if (!["image/jpeg","image/png","image/webp"].includes(f.type) || f.size>8*1024*1024) return fail("图片仅支持 JPG、PNG、WEBP，且每张不超过 8MB");
    const ticket=b64u(crypto.getRandomValues(new Uint8Array(24)));
    const id=uuid(), now=new Date().toISOString();
    const keyHash=await sha256(ticket);
    await env.DB.prepare("INSERT INTO feedback_messages (id,ticket_code,access_token_hash,nickname,message,status,created_at,updated_at) VALUES (?,?,?,?,?,'open',?,?)")
      .bind(id,ticket.slice(0,12),keyHash,nickname,message,now,now).run();
    const uploaded=[];
    try {
      for (const f of files) {
        const aid=uuid(), objectKey=`feedback/${id}/${aid}`;
        await env.UPLOADS.put(objectKey, f.stream(), {httpMetadata:{contentType:f.type}});
        uploaded.push(objectKey);
        await env.DB.prepare("INSERT INTO feedback_attachments (id,message_id,object_key,content_type,byte_size) VALUES (?,?,?,?,?)")
          .bind(aid,id,objectKey,f.type,f.size).run();
      }
    } catch (e) {
      for (const k of uploaded) await env.UPLOADS.delete(k);
      await env.DB.prepare("DELETE FROM feedback_messages WHERE id=?").bind(id).run();
      return fail("图片保存失败，请稍后重新提交",500);
    }
    return json({ticket_code:ticket,created_at:now},201);
  }

  if (request.method==="GET" && path.startsWith("/api/feedback/")) {
    const ticket=clean(decodeURIComponent(path.slice("/api/feedback/".length)),100);
    if (!/^[A-Za-z0-9_-]{30,40}$/.test(ticket)) return fail("查询凭证无效",404);
    const hash=await sha256(ticket);
    const row=await env.DB.prepare("SELECT id,ticket_code,nickname,message,status,created_at,updated_at FROM feedback_messages WHERE access_token_hash=?").bind(hash).first();
    if (!row) return fail("没有找到这条反馈，请检查查询凭证",404);
    const replies=await env.DB.prepare("SELECT body,created_at FROM feedback_replies WHERE message_id=? AND is_admin=1 ORDER BY created_at ASC").bind(row.id).all();
    const attachments=await env.DB.prepare("SELECT id,content_type,byte_size FROM feedback_attachments WHERE message_id=?").bind(row.id).all();
    return json({...row,replies:replies.results,attachments:attachments.results.map(a=>({...a,url:`/api/attachment/${a.id}?ticket=${encodeURIComponent(ticket)}`}))});
  }

  if (request.method==="GET" && path.startsWith("/api/attachment/")) {
    const aid=path.split("/").pop(), ticket=url.searchParams.get("ticket")||"";
    if (!/^[0-9a-f-]{36}$/i.test(aid) || !ticket) return fail("图片凭证无效",404);
    const row=await env.DB.prepare("SELECT a.object_key FROM feedback_attachments a JOIN feedback_messages m ON m.id=a.message_id WHERE a.id=? AND m.access_token_hash=?").bind(aid,await sha256(ticket)).first();
    if (!row) return fail("无权查看这张图片",403);
    return attachmentResponse(await env.UPLOADS.get(row.object_key),aid);
  }

  if (path.startsWith("/api/admin/")) {
    if (!await isAdmin(request,env)) return fail("管理员登录已失效，请重新登录",401);
    if (request.method==="GET" && path==="/api/admin/feedback") {
      const rows=await env.DB.prepare("SELECT id,ticket_code,nickname,message,status,created_at FROM feedback_messages ORDER BY created_at DESC LIMIT 100").all();
      const at=await env.DB.prepare("SELECT id,message_id FROM feedback_attachments").all();
      const grouped={}; for (const a of at.results) (grouped[a.message_id] ||= []).push(a.id);
      return json({items:rows.results.map(r=>({...r,attachments:(grouped[r.id]||[]).map(id=>({url:`/api/admin/attachment/${id}`}))}))});
    }
    if (request.method==="GET" && path.startsWith("/api/admin/attachment/")) {
      const aid=path.split("/").pop();
      const row=await env.DB.prepare("SELECT object_key FROM feedback_attachments WHERE id=?").bind(aid).first();
      if (!row) return fail("图片不存在",404);
      return attachmentResponse(await env.UPLOADS.get(row.object_key),aid);
    }
    if (request.method==="POST" && path==="/api/admin/reply") {
      let body; try { body=await request.json(); } catch { return fail("请求格式无效"); }
      const id=clean(body.message_id,50), reply=clean(body.body,3000);
      if (!/^[0-9a-f-]{36}$/i.test(id) || !reply) return fail("留言编号或回复内容无效");
      const exists=await env.DB.prepare("SELECT id FROM feedback_messages WHERE id=?").bind(id).first();
      if (!exists) return fail("反馈不存在",404);
      const now=new Date().toISOString();
      await env.DB.prepare("INSERT INTO feedback_replies (id,message_id,body,is_admin,created_at) VALUES (?,?,?,1,?)").bind(uuid(),id,reply,now).run();
      await env.DB.prepare("UPDATE feedback_messages SET status='replied',updated_at=? WHERE id=?").bind(now,id).run();
      return json({ok:true});
    }
  }
  return fail("Not found",404);
}

export default {
  async fetch(request, env) {
    const url=new URL(request.url);
    if (url.pathname === "/health" || url.pathname.startsWith("/api/")) {
      try { return await api(request,env,url); }
      catch (e) { console.error("feedback-worker",e); return fail("服务暂时不可用，请稍后再试",500); }
    }
    return env.ASSETS.fetch(request);
  }
};

/** Optional temporary text-only coding provider. Disabled by default. No fallback. */
import { QwenError } from "./qwen.server";
type Message = { role: "system" | "user" | "assistant"; content: string; images?: string[] };
const model = "alibaba/qwen3-coder-30b-a3b";
const endpoint = "https://ai-gateway.vercel.sh/v1/chat/completions";
const expires = Date.parse("2027-01-02T20:00:00Z");
let inflight = false;
export async function requestVercelTrial(messages: Message[], signal: AbortSignal): Promise<Response> {
  // This env flag is not evidence of complimentary credit or an account-level hard budget.
  // Set only after owner-approved billing/allowance verification and no automatic refill.
  if (process.env["BUILDER88_AI_PROVIDER"] !== "vercel-trial" ||
      process.env["BUILDER88_VERCEL_TRIAL_ENABLED"] !== "true" ||
      Date.now() >= expires) throw new QwenError("Temporary Vercel coding trial is disabled or expired.");
  const key = process.env["AI_GATEWAY_API_KEY"]?.trim();
  if (!key) throw new QwenError("Temporary coding provider credential is not configured.");
  if (messages.some(m => m.images?.length)) throw new QwenError("The temporary coding model supports text only.", 400);
  const input = messages.map(m => ({role:m.role, content:m.content}));
  if (input.reduce((n, m)=>n+m.content.length, 0)>80_000) throw new QwenError("Trial prompt exceeds 80,000 characters.",400);
  if (inflight) throw new QwenError("A trial request is already in progress.",429);
  const cancel = new AbortController();
  const stop = () => cancel.abort();
  signal.addEventListener("abort",stop,{once:true});
  if (signal.aborted) stop();
  const timer = setTimeout(stop, 120_000);
  inflight = true;
  try {
    const res = await fetch(endpoint,{method:"POST",redirect:"error",signal:cancel.signal,
      headers:{"Content-Type":"application/json","Authorization":"Bearer "+key},
      body:JSON.stringify({model,messages:input,max_tokens:8192,stream:false})});
    if (!res.ok) { await res.body?.cancel().catch(()=>{}); throw new QwenError("Temporary coding provider rejected the request.",res.status===429?429:503); }
    const reader=res.body?.getReader();
    if (!reader) throw new QwenError("Missing coding response.");
    let length=0;const decoder=new TextDecoder();let raw="";
    try {while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>2_000_000)throw new QwenError("Coding response exceeded limit.");raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();} finally {await reader.cancel().catch(()=>{});}
    const result=JSON.parse(raw) as {model?:string;choices?:{finish_reason?:string;message?:{content?:string}}[]};
    const first=result.choices?.[0];const output=first?.message?.content;
    if (!output?.trim() || !first || first.finish_reason!=="stop") throw new QwenError("Coding response is empty or incomplete; nothing saved.");
    // This is a model ID, not a claim that our own model served inference.
    return new Response(output,{headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store","x-builder88-provider":"vercel-trial","x-builder88-model":model}});
  } catch (err) { if (err instanceof QwenError) throw err; throw new QwenError("Temporary coding provider unavailable. No fallback or retry attempted."); }
  finally { inflight=false;clearTimeout(timer);signal.removeEventListener("abort",stop); }
}

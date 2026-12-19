import fs from "node:fs/promises";

const FRONTEND_FEED = "https://cprss.s3.amazonaws.com/frontendfoc.us.xml";
const FRU_API = "https://newsletters.fru.dev/api";

async function getText(url) {
  const response = await fetch(url, {headers: {"User-Agent":"DevReading/1.0 (scheduled public newsletter reader)"}});
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.text();
}
async function getJson(url) {
  const response = await fetch(url, {headers: {"User-Agent":"DevReading/1.0 (scheduled public newsletter reader)"}});
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.json();
}
function decodeXml(value) {
  return String(value??"")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1")
    .replace(/&#(x[0-9a-f]+|[0-9]+);/gi,(_,code)=>{
      const n=code[0].toLowerCase()==="x"?parseInt(code.slice(1),16):parseInt(code,10);
      try{return String.fromCodePoint(n);}catch{return "";}
    })
    .replace(/&nbsp;/gi," ").replace(/&apos;/gi,"'").replace(/&quot;/gi,'"')
    .replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&amp;/gi,"&");
}
function plainText(value) {
  return decodeXml(value).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ")
    .replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim();
}
function tag(fragment,name) {
  const re=new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}\\s*>`,"i");
  return fragment.match(re)?.[1]||"";
}
function linkFrom(fragment) {
  const href=fragment.match(/<(?:[\w.-]+:)?link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?\s*>/i)?.[1];
  if(href) return decodeXml(href).trim();
  return plainText(tag(fragment,"link")||tag(fragment,"guid"));
}
function toIso(value) {
  if(!value)return null;const date=new Date(plainText(value));
  return Number.isNaN(date.getTime())?null:date.toISOString();
}
async function frontendFocus() {
  const xml=await getText(FRONTEND_FEED);
  const blocks=[...xml.matchAll(/<(item|entry)\b[^>]*>[\s\S]*?<\/\1>/gi)].map(match=>match[0]);
  if(!blocks.length)throw new Error("RSS feed contained no item or entry elements.");
  return blocks.map((block,index)=>{
    let url=linkFrom(block);try{url=new URL(url,"https://frontendfoc.us/").toString();}catch{url="";}
    const title=plainText(tag(block,"title"));
    const description=tag(block,"description")||tag(block,"summary")||tag(block,"content");
    const categories=[...block.matchAll(/<(?:[\w.-]+:)?category\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?category\s*>/gi)].map(m=>plainText(m[1])).filter(Boolean).slice(0,8);
    return {id:"frontend-"+(url||index),title,url,source:"Frontend Focus",publishedAt:toIso(tag(block,"pubDate")||tag(block,"published")||tag(block,"updated")),summary:plainText(description).slice(0,900),tags:["frontend","web platform",...categories]};
  }).filter(item=>item.title&&/^https?:\/\//i.test(item.url));
}
async function fruIssues() {
  const topics=["engineering","ai","product"];
  const pages=await Promise.all(topics.map(topic=>getJson(`${FRU_API}/issues?topic=${encodeURIComponent(topic)}&limit=200`)));
  const items=[];
  for(const page of pages)for(const issue of page.issues||[]){
    if(!issue.title||!issue.url||!/^https?:\/\//i.test(issue.url))continue;
    items.push({id:"fru-"+issue.url,title:issue.title,url:issue.url,source:"Fru.dev",publishedAt:toIso(issue.date),summary:`Issue from ${issue.author||issue.newsletter}. Topic: ${issue.topic||"technology"}.`,tags:[issue.topic||"technology",issue.newsletter].filter(Boolean),author:issue.author||issue.newsletter});
  }
  return items;
}
const results=await Promise.allSettled([frontendFocus(),fruIssues()]);
const articles=[...(results[0].status==="fulfilled"?results[0].value:[]),...(results[1].status==="fulfilled"?results[1].value:[])];
const sourceErrors=results.flatMap((result,index)=>result.status==="rejected"?[`${index===0?"Frontend Focus":"Fru.dev"}: ${String(result.reason)}`]:[]);
if(!articles.length)throw new Error("Both newsletter sources failed. "+sourceErrors.join(" | "));
const unique=new Map();
for(const article of articles){const url=article.url.split("#")[0].replace(/\/$/,"");if(!unique.has(url))unique.set(url,article);}
const dataset={generatedAt:new Date().toISOString(),totalCollected:unique.size,articles:[...unique.values()].sort((a,b)=>(b.publishedAt||"").localeCompare(a.publishedAt||"")),sourceErrors};
await fs.writeFile("articles.json",JSON.stringify(dataset,null,2)+"\n","utf8");
console.log(`Collected ${dataset.totalCollected} unique items.`);
if(sourceErrors.length)console.warn(sourceErrors.join("\n"));

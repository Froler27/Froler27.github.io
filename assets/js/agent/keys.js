// Keep credentials out of chat records and exports. Same-origin scripts can still use them.
const encoder = new TextEncoder()
let database
async function access(write, fn) {
  if (!database) database = await new Promise((resolve,reject)=>{
    const open = indexedDB.open('quanpu-agent-keys',1)
    open.onupgradeneeded = ()=>open.result.createObjectStore('keys')
    open.onsuccess = ()=>resolve(open.result)
    open.onerror = ()=>reject(open.error)
  })
  return new Promise((resolve,reject)=>{
    const tx = database.transaction('keys',write?'readwrite':'readonly')
    const request = fn(tx.objectStore('keys'))
    tx.oncomplete = ()=>resolve(request.result)
    tx.onabort = ()=>reject(tx.error)
  })
}
export async function remember(id, value, options) {
  const key = await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(id)},key,encoder.encode(value))
  await access(true,store=>store.put({id,key,iv,data,options:{...options,system:''},time:Date.now()},id))
}
export async function restore() {
  const records = await access(false,store=>store.getAll())
  return Promise.all(records.sort((a,b)=>b.time-a.time).map(async ({id,key,iv,data,options})=>{
    const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encoder.encode(id)},key,data)
    return {id,value:new TextDecoder().decode(bytes),options}
  }))
}
export const forget = id=>access(true,store=>id ? store.delete(id) : store.clear())

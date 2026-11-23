export const permissions=['members','journal','front','members.add','members.update','journal.add','journal.update','switch','storage','script','network','compose','addMember','editMember','editJournal','link','stats','polls']
export function build(files){
  const c=JSON.parse(files['config.json'])
  const check=(ok,msg)=>{if(!ok)throw Error(msg)}
  check(typeof c.name==='string'&&c.name.trim()&&c.name.length<=48,'Choose a name up to 48 characters.')
  check(['background','ink','accent'].every(k=>/^#[a-f0-9]{6}$/i.test(c.palette?.[k])),'Choose three hex colours.')
  check(Array.isArray(c.permissions)&&c.permissions.every(p=>permissions.includes(p)),'Check your permission names.')
  check(c.pages?.dashboard,'Choose a dashboard file.')
  for(const [key,name] of Object.entries(c.pages)){
    check(/^[a-z][a-zA-Z0-9_-]{0,39}$/.test(key)&&key!=='settings'&&typeof name==='string'&&name.endsWith('.html')&&files[name]?.trim(),'Missing or invalid page '+key)
  }
  if(c.permissions.includes('network'))check(/^https:\/\/[a-z0-9.-]+(\/[^\\\s]*)?$/i.test(c.endpoint),'Set a fixed HTTPS endpoint.')
  check(Object.keys(files).every(n=>/^[\w.-]+\.(html|css|js|json|txt|md|csv|png|jpe?g|gif|webp)$/.test(n)&&typeof files[n]==='string'),'Check file names.')
  const pkg={version:2,files}
  check(new TextEncoder().encode(JSON.stringify(pkg)).length<=1048576,'Project exceeds 1 MiB.')
  return pkg
}

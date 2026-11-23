import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {build} from './contract.mjs'
const files={}
for(const name of readdirSync('src')){
  const ext=name.split('.').pop()
  if(!/^(html|js|css|json|txt|md|csv|png|jpe?g|gif|webp)$/.test(ext))continue
  const image=/^(png|jpe?g|gif|webp)$/.test(ext)
  const bytes=readFileSync('src/'+name)
  files[name]=image?'data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+bytes.toString('base64'):bytes.toString('utf8')
}
const result=build(files)
mkdirSync('dist',{recursive:true})
writeFileSync('dist/shell.json',JSON.stringify(result))
console.log('Built shell.json')

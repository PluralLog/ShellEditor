import {readFileSync,readdirSync,mkdirSync,writeFileSync} from 'node:fs'
import {build} from './contract.mjs'
const files=Object.fromEntries(readdirSync('src').filter(n=>/\.(html|js|css|json)$/.test(n)).map(n=>[n,readFileSync('src/'+n,'utf8')]))
const result=build(files)
mkdirSync('dist',{recursive:true})
writeFileSync('dist/shell.json',JSON.stringify(result))
console.log('Built shell.json')

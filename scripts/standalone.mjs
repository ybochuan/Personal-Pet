// Keep the offline file identical to the production UI. It never issues a file:// fetch.
import { readFileSync as read, writeFileSync as write } from 'node:fs'
const files = {}
const readJSON = name => files[name] = JSON.parse(read('dist/characters/'+name,'utf8'))
for(const {id} of readJSON('index.json')){
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(id)) throw Error('Bad role identifier')
  const {actions} = readJSON(id+'/pet.json')
  for (const filename of Object.values(actions)){
    if(!/^[a-zA-Z0-9_-]+\.(svg|png|webp)$/.test(filename))throw Error('Unsafe asset path')
    const path=id+'/'+filename
    files[path]=read('dist/characters/'+path,'base64')
  }
}
const data = JSON.stringify(files).replaceAll('<','\\u003c')
let html=read('dist/index.html','utf8')
html=html.replace(/<script[^>]*src="\/([^"]+\.js)"[^>]*><\/script>/,(_,p)=>{
 const js=read('dist/'+p,'utf8').replace(/<\/script/gi,'<\\/script')
 return '<script type="module">window.__ROLES__='+data+';\n'+js+'</script>'
}).replace(/<link[^>]*href="\/([^"]+\.css)"[^>]*>/,(_,p)=>'<style>'+read('dist/'+p,'utf8')+'</style>')
if(!html.includes('window.__ROLES__=') || !html.includes('<style>'))throw Error('Inline build failed')
const notice = ["KuroCat", "Lucide", "Vue", "Tauri-API", "Motion"].map(id => id + "\n" + read("dist/third-party/" + id + "-LICENSE.txt", "utf8").trim()).join("\n\n")
html = html.replace("</head>", () => "<!-- Third-party notices\n" + notice + "\n--></head>")
write('Personal Pet.html',html)
console.log('Personal Pet.html:',Buffer.byteLength(html),'bytes (offline)')

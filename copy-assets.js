import fs from 'node:fs';
import path from 'node:path';
// Only renderer code and non-personal templates/styles reach the static build.
for (const name of ['css','jss','sections']) fs.cpSync(name,path.join('dist',name),{recursive:true,filter:src=>!src.endsWith('data.json')&&!src.endsWith('/photo.svg')});
fs.copyFileSync('favicon.svg','dist/favicon.svg');

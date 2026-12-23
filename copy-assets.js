import fs from 'node:fs';
import path from 'node:path';

if(process.argv.includes('--fonts')){
    const fonts=path.join('node_modules','@fontsource-variable','inter');
    const destination='public/fonts';
    fs.mkdirSync(destination,{recursive:true});
    for(const name of fs.readdirSync(path.join(fonts,'files')))if(/-wght-(normal|italic)\.woff2$/.test(name))fs.copyFileSync(path.join(fonts,'files',name),path.join(destination,name));
    fs.copyFileSync(path.join(fonts,'LICENSE'),path.join(destination,'LICENSE'));
}else{
    // Only renderer code and non-personal templates/styles reach the static build.
    for(const name of ['css','jss','sections'])fs.cpSync(name,path.join('dist',name),{recursive:true,filter:src=>!src.endsWith('data.json')&&!src.endsWith('/photo.svg')});
    fs.copyFileSync('favicon.svg','dist/favicon.svg');
}

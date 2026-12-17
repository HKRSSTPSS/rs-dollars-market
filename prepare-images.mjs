import {mkdirSync,copyFileSync,readdirSync} from 'node:fs';
mkdirSync('public',{recursive:true});
const files = readdirSync('docs').filter(f => /^[\w-]+\.webp$/.test(f));
if (files.length<54) throw Error('Check out the full docs folder with all 54 image assets.');
for(const file of files) copyFileSync('docs/'+file,'public/'+file);
copyFileSync('docs/service.json','public/service.json');

copyFileSync('docs/market-qr.png','public/market-qr.png');

const sharp = require('sharp'),fs=require('fs');
fs.mkdirSync('icons/BlankClean.iconset',{recursive:true})
for (let s of [16,32,128,256,512])for(let f of [1,2])sharp('icons/graphite.png').resize(s*f).png().toFile('icons/BlankClean.iconset/icon_'+s+'x'+s+(f>1?'@2x':'')+'.png')
sharp('icons/graphite.png').resize(512).png().toFile('icons/icon.png')

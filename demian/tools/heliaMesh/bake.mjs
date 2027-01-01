import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, renameSync } from 'node:fs';
import { resolve } from 'node:path';

process.env.MAGICK_THREAD_LIMIT = '2';
process.chdir(resolve(import.meta.dirname, '../..'));
const path = 'public/assets/classic/helia/17.0/';
const magick = (...args) => execFileSync('magick', args);
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const quality = ['-strip', '-define', 'webp:method=6', '-quality', '90'];
const slots = [125,542,934,1324,1726];
const cells = [];
for (const left of slots) {
    cells.push('(', '-clone', '0');
    for (const [y, h, target] of [[0,225,284], [225,135,160], [360,288,290], [648,70,66]]) {
        cells.push('(', '-clone', '0', '-crop', '312x'+h+'+'+left+'+'+y, '+repage',
            '-resize', '384x'+target+'!', ')');
    }
    cells.push('-delete', '0', '-append', ')');
}
magick('sources/helia-mesh/views.webp', '-channel', 'alpha', '-level', '5%,97%', '+channel', ...cells, '-delete','0','+append', ...quality, path+'turnaround.webp');
const hero = 'sources/helia-mesh/hero.webp';
magick(hero, '-crop','552x1536+218+0','+repage','-resize','442x1230!',...quality.slice(0,-1),'87',path+'nocturne.webp');
magick(hero,'-crop','504x504+244+0','+repage','-resize','688x688','-channel','alpha','-level','3%,97%','+channel',...quality.slice(0,-1),'85',path+'portrait.webp');
magick(path+"nocturne.webp","-resize","x1024","-gravity","center","-background","none","-extent","512x1024","-strip","../engines/Caspian/Content/Run/HeliaSelect.png");
const sheet = path+'turnaround.webp';
const head = 'public/assets/transfer/helia-runner.webp';
const patches = ['384x284+384+6', '148x212+866+258','192x70+846+730','146x126+116+520', '34x84+144+336'];
magick('-size','1920x800','xc:none', ...patches.flatMap(rect => ['(',sheet,'-crop',rect,'+repage', ...(rect.startsWith('384x') ? [] : ['+dither','-colors','24','-sample','50%','-sample','200%']),')','-geometry','+'+rect.split('+').slice(1).join('+'),'-composite']),
    '-define','webp:lossless=true','-define','webp:method=6',head);
const transfer = head.replace(".webp","-"+sha(head).slice(0,8)+".webp");
renameSync(head, transfer);
console.log([sheet,transfer,path+'portrait.webp',path+'nocturne.webp'].map(file=>[file,readFileSync(file).length,sha(file)]));

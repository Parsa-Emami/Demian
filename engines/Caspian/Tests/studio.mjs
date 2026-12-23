import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, symlinkSync, mkdirSync, readFileSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import roster from '../Roster.json' with {type:'json'};

const root=resolve(import.meta.dirname,'..');
const temp=mkdtempSync(join(tmpdir(),'caspian-'));
const project=join(temp,'engines/Caspian');
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const cli=(args,error)=>{
    const result=spawnSync(process.execPath,['Tools/studio.mjs',...args],{cwd:project, encoding:'utf8'});
    if (error) {
        assert.notEqual(result.status,0);
        assert.match(result.stderr,error);
    } else assert.equal(result.status,0,result.stderr);
};
try {
    mkdirSync(join(project,'Tools'),{recursive:true});
    for(const dir of ['demian','playable']) symlinkSync(resolve(root,'../..',dir),join(temp,dir),'dir');
    symlinkSync(join(root,'Content'),join(project,'Content'),'dir');
    for(const f of ['Tools/studio.mjs','Roster.json']) copyFileSync(join(root,f),join(project,f));
    cli(['prepare','../helia'],/Unknown character/);
    cli(['prepare']);
    cli(['prepare',roster.reference],/EEXIST/);
    for(const {slug} of roster.characters){
        const work=join(project,'Saved/CharacterStudio',slug);
        const layout=join(work,'layout.json');
        const meta=JSON.parse(readFileSync(layout));
        assert.equal(meta.slots.length,174);
        const out=join(work,'Output');
        mkdirSync(out);
        const receipt={slug,source:hash(layout),output:{}};
        const save=()=>writeFileSync(join(out,'receipt.json'),JSON.stringify(receipt));
        for(const name of Object.keys(meta.files).filter(key=>key!=='Reference')){
            const f=join(out,name+'.png');
            copyFileSync(join(work,'Input',name+'.png'),f);
            receipt.output[name]=hash(f);
        }
        receipt.slug='wrong';
        save();
        cli(['collect',slug],/AssertionError/);
        receipt.slug=slug;
        save();
        const runner=join(out,'Runner.png');
        copyFileSync(join(out,'Portrait.png'),runner);
        cli(['collect',slug],/Export mismatch/);
        receipt.output.Runner=hash(runner);
        save();
        cli(['collect',slug],/Dimensions changed/);
        copyFileSync(join(work,'Input','Runner.png'),runner);
        receipt.output.Runner=hash(runner);
        save();
        cli(['collect',slug]);
        const review=JSON.parse(readFileSync(join(work,'Candidate/review.json')));
        assert.equal(review.sheet,meta.files.Reference.source);
        for (const art of Object.values(review.assets)){
            assert.equal(art.candidate,hash(join(work,'Candidate',art.source)));
            assert.equal(art.original,hash(join(temp,art.source)));
        }
        assert.ok(!existsSync(join(work,'Candidate',meta.files.Reference.path)));
        console.log('Studio file contract',slug,'passed');
    }
} finally { rmSync(temp,{recursive:true,force:true}); }

import { samplePose } from './poses.mjs';

export function motionCounts(motion) {
    const idle=motion.groups.world.clips.find(c=>c.name==='idle' && c.direction==='se');
    const counts={ rest:samplePose(motion,idle,0) };
    for(const [group,{clips,keys}] of Object.entries(motion.groups)) {
        const index=counts[group]={};
        for (const clip of clips) {
            const duration=Math.max(1,clip.frames.length-Number(!clip.loop));
            if (group==='runner') clip.frames.forEach((f,i)=>{index[keys[f]]??=i/duration;});
            else if(group==='combat') clip.frames.forEach((f,i)=>{
                const key=keys[f].split('/')[1];
                if (index[key]!==undefined && index[key]!==i/duration) throw Error('Ambiguous combat timing '+key);
                index[key]=i/duration;
            });
            else index[clip.name]=duration/(['walk','run','sprint'].includes(clip.name)?2:1);
        }
    }
    return counts;
}

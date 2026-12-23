import {writeFileSync} from 'node:fs';
import {chains, buildChain} from '../../../demian/resources/js/game/games/dino-run/RunnerUltimateChains.js';
import rules from '../../../demian/resources/game/runner-rules.json' with {type:'json'};

const id = word => word.replace(/(^|-)([a-z])/g, (_,prefix,c)=>c.toUpperCase());
const types = rules.obstacleCatalog.map(p=>p.appearance).concat(['cart','swing','drop','charge','pounce','shutter','stride','stack','awning']);
const names = ['crate','overhead','pit','cart','swing','lift','drop','pair','charge','pounce','canopy','convoy','triple','double-gap','hurdles','tunnel',...Object.keys(chains)];
const lines = [
    'enum class Prop { '+types.map(id).join(', ')+' };',
    'enum class Pattern { '+names.map(id).join(', ')+', None };',
    'constexpr Shape Props[] = {',
    ...rules.obstacleCatalog.map(({appearance,w,h,y})=>'    {Prop::'+id(appearance)+', '+[w,h,y].join(', ')+'},'),
    '};',
    'constexpr Chain Chains[] = {'
];
for (const [name,chain] of Object.entries(chains)) {
    const {hazards,pickups} = buildChain({anchor:0,hazards:[],pickups:[]},chain,v=>v*100);
    const props = hazards.map(h=>{
        const item = pickups.find(x=>x.x===h.x+12);
        return '{Prop::'+id(h.appearance)+', '+[h.anchor,h.w,h.h,h.y,item?.y??0,item?.value??0].join(', ')+'}';
    });
    const commands = chain.commands.map(([a,b,action])=>'{'+[a,b,{duck:4,down:8,jump:2}[action]].join(', ')+'}');
    lines.push('    {Pattern::'+id(name)+', '+chain.recovery+', {'+props.join(', ')+'}, {'+commands.join(', ')+'}},');
}
lines.push('};','');
writeFileSync(new URL('../Source/DinoRun59/Private/Run/Catalog.inl',import.meta.url),lines.join('\n'));

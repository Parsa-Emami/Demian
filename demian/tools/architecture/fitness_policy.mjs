const sha = /^[a-f0-9]{40}$/;
const positive = new Set(['IMPLEMENTED_PENDING_CI_REVIEW','IMPLEMENTED','TESTED','REVIEWED','VERIFIED','MERGED','BLOCKED','REOPENED']);
const accepted = new Set(['VERIFIED','MERGED']);

export function validatePhaseEvidence(roadmap, read) {
    const errors=[], seen=new Map();
    if (roadmap?.schemaVersion!==1 || !Array.isArray(roadmap.phases) || roadmap.phases.length!==70) return ['Invalid roadmap shape'];
    for (const [i,p] of roadmap.phases.entries()) {
        const expected='DEA-'+String(i+1).padStart(2,'0');
        if (p.id!==expected || seen.has(p.id) || !Array.isArray(p.dependencies) || new Set(p.dependencies).size!==p.dependencies.length || p.dependencies.some(d=>!seen.has(d))) errors.push('Invalid phase graph: '+expected);
        if (p.evidence!=='evidence/'+expected+'.json') errors.push('Invalid evidence path: '+expected);
        if (p.status!=='PLANNED' && !positive.has(p.status)) errors.push('Unknown phase status: '+expected);
        if (positive.has(p.status)) {
            try {
                const evidence=read('evidence/'+expected+'.json');
                const review=read('reviews/'+expected+'.json');
                if (evidence.phase!==expected || review.phase!==expected || !sha.test(evidence.baseline??'') || evidence.productionAuthorized!==false || review.productionAuthorized!==false) errors.push('Invalid phase evidence or review: '+expected);
                if (accepted.has(p.status)) {
                    if (p.dependencies.some(d=>!accepted.has(seen.get(d)))) errors.push('Unaccepted phase dependency: '+expected);
                    const receipt=evidence.acceptanceReceipt;
                    if (!receipt || !sha.test(receipt.candidateSha??'') || receipt.ciConclusion!=='success' || typeof receipt.independentReviewUrl!=='string' || !receipt.independentReviewUrl.startsWith('https://') || !Array.isArray(receipt.workflowUrls) || !receipt.workflowUrls.length || receipt.workflowUrls.some(x=>typeof x!=='string'||!x.startsWith('https://'))) errors.push('Missing formal acceptance receipt: '+expected);
                    if (p.status==='MERGED' && !sha.test(receipt?.mergeSha??'')) errors.push('Missing merge receipt: '+expected);
                }
            } catch { errors.push('Missing phase evidence/review: '+expected); }
        }
        seen.set(p.id,p.status);
    }
    return errors;
}

export function summarize(checks, results, mode) {
    const byId=new Map(results.map(r=>[r.id,r]));
    const missing=checks.filter(c=>c.mode==='blocking'&&!byId.has(c.id)).map(c=>c.id);
    const duplicates=results.length!==byId.size;
    const failed=results.filter(r=>r.status==='FAIL').map(r=>r.id);
    const skipped=results.filter(r=>r.status==='NOT_RUN').map(r=>r.id);
    const invalid=results.filter(r=>!checks.some(c=>c.id===r.id&&c.mode==='blocking')||!['PASS','FAIL','NOT_RUN'].includes(r.status));
    const ok=!missing.length&&!duplicates&&!failed.length&&!invalid.length&&(mode==='strict'?!skipped.length:true);
    return {status:ok?(mode==='strict'?'PASS':'LOCAL_ONLY'):'FAIL',missing,duplicates,failed,skipped,invalid:invalid.map(r=>r.id),productionAuthorized:false,tenancyAuthorized:false};
}

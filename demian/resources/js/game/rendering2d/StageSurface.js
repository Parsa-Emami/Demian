const stages = new WeakMap();

export function bindStageContext(ctx, source) {
    const stage = stages.get(source) ?? source?.canvas?.parentElement ?? source;
    if (stage?.dataset) stages.set(ctx, stage);
    else stages.delete(ctx);
}

export function stageFinish(ctx) {
    return (stages.get(ctx) ?? ctx.canvas?.parentElement)?.dataset?.stageFinish;
}

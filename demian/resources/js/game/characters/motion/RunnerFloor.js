export function runnerFloor(name) {
    const stride = /^side_(run|sprint)_[ew]_(\d+)$/.exec(name);
    let sole = 90;
    if (stride) {
        const phase = Number(stride[2]) % 16;
        if (phase >= 11 && phase <= 13) sole = 88;
        else if (phase === 10 || phase === 14 || (phase === 9 && stride[1] === 'sprint')) sole = 89;
    }
    return sole;
}

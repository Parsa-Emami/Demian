export function supportAt(clip, frame) {
    const events = clip?.contactEvents;
    if (!events || !Number.isInteger(frame) || frame < 0 || frame >= clip.frames.length) return null;
    for (let i = events.length - 1; i >= 0; i--) {
        const event = events[i];
        if (event.frame <= frame) return frame <= event.through ? event : null;
    }
    return null;
}

export function nextFootContact(clip, start, count) {
    const frames = clip?.contactFrames;
    if (!Number.isInteger(start) || start < 0 || start >= count || frames?.length !== 2
        || frames[0] !== 0 || frames[1] !== count / 2) return null;
    const contacts = clip.contactEvents;
    if (contacts && (contacts.length !== frames.length || contacts[0].foot === contacts[1].foot
        || contacts.some((entry, i) => entry.frame !== frames[i] || !Number.isInteger(entry.through)
            || entry.through < entry.frame || entry.through > entry.frame + count / 2))) return null;
    const index = start === 0 || start > frames[1] ? 0 : 1;
    const target = contacts?.[index]?.frame ?? frames[index];
    return { phase: target / count, distance: (target - start + count) % count };
}

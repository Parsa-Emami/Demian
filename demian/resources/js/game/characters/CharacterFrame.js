export function drawCharacterFrame(context, image, frame, x, y, width, height) {
    const trim = frame.trim;
    if (trim) {
        const scaleX = width / trim.w;
        const scaleY = height / trim.h;
        x += trim.x * scaleX;
        y += trim.y * scaleY;
        width = frame.w * scaleX;
        height = frame.h * scaleY;
    }
    context.drawImage(image, frame.x, frame.y, frame.w, frame.h, x, y, width, height);
}

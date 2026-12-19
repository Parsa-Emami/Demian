const sheet = new URL('../../../sources/helia-v1615/helia.webp', import.meta.url);
const silhouette = [
    'M 192 481 L 193 452 Q 196 428 237 419 L 254 400 L 252 380',
    'Q 245 407 222 393 L 231 388 Q 214 389 200 374 L 212 395',
    'Q 168 390 163 344 Q 139 356 132 336 Q 149 346 150 318',
    'Q 138 314 140 332 Q 120 292 165 280 Q 136 277 145 252',
    'Q 150 276 173 250 Q 165 215 210 184 Q 250 146 316 153',
    'Q 349 150 374 182 Q 391 183 400 211 Q 439 234 431 280',
    'Q 428 304 446 290 Q 445 303 428 307 Q 457 317 441 343',
    'Q 442 327 423 323 Q 442 343 415 366 L 427 356',
    'Q 418 385 396 383 Q 392 401 370 401 L 376 389',
    'Q 362 414 342 405 L 349 392 L 334 396 L 338 415',
    'Q 373 421 374 459 L 375 481 Z',
].join(' ');

let portrait;

export function heliaSelectionPortrait() {
    portrait ??= (async () => {
        const image = new Image();
        image.src = sheet.href;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 344;
        const ctx = canvas.getContext('2d');
        ctx.translate(-117, -137);
        ctx.clip(new Path2D(silhouette));
        ctx.drawImage(image, 0, 0);
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const pixels = frame.data;
        for (let y = 0; y < frame.height; y++) {
            for (let x = 0; x < frame.width; x++) {
                const px = x + 117;
                const py = y + 137;
                if (py < 392 && px > 205 && px < 388 && py > 210) continue;
                if (py >= 392 && px > 253 && px < 334) continue;
                const i = (y * frame.width + x) * 4;
                const blue = pixels[i + 2];
                if (blue > 125 || (py < 206 && blue > pixels[i] + 12)) pixels[i + 3] = 0;
            }
        }
        ctx.putImageData(frame, 0, 0);
        return canvas.toDataURL();
    })().catch(() => {
        portrait = null;
        return null;
    });
    return portrait;
}

const names = new Map([['helia', 'هلیا'], ['hannaneh', 'حنانه'], ['arsal', 'ارسل']]);

export function mountCharacterSheet(root) {
    const orbit = root?.querySelector?.('[data-selection-hero] [data-helia-view]');
    if (!orbit?.parentElement) return () => {};

    const actions = document.createElement('div');
    actions.className = 'character-selection__actions';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'helia-view';
    open.dataset.characterSheet = '';
    open.setAttribute('aria-haspopup', 'dialog');
    open.textContent = 'شیت شخصیت';
    open.hidden = true;
    orbit.replaceWith(actions);
    actions.append(orbit, open);

    const dialog = document.createElement('dialog');
    dialog.dataset.sheetDialog = '';
    dialog.setAttribute('aria-labelledby', 'character-sheet-title');
    dialog.innerHTML = `
        <header>
            <h2 id="character-sheet-title"></h2>
            <button type="button" data-sheet-zoom aria-pressed="false" disabled>بزرگ‌نمایی</button>
            <button type="button" data-sheet-close aria-label="بستن شیت" autofocus>×</button>
        </header>
        <div class="sheet-viewport" tabindex="0" dir="ltr" role="region" aria-label="تصویر شیت">
            <p role="status" dir="rtl"></p>
            <img decoding="async" alt="">
        </div>
        <footer>
            <a data-sheet-motion>نمایش حرکت‌ها</a>
            <a data-sheet-slide href="cast.html?pose=slide#arsal">اسلاید خونسرد</a>
        </footer>`;
    orbit.closest('[data-selection-hero]').after(dialog);
    const image = dialog.querySelector('img');
    const viewport = dialog.querySelector('.sheet-viewport');
    const zoom = dialog.querySelector('[data-sheet-zoom]');
    const status = dialog.querySelector('[role=status]');
    let slug;

    function resize(enlarged, point) {
        const bounds = image.getBoundingClientRect();
        const x = point ? (point.clientX - bounds.left) / bounds.width : .5;
        const y = point ? (point.clientY - bounds.top) / bounds.height : .5;
        zoom.setAttribute('aria-pressed', String(enlarged));
        viewport.classList.toggle('is-enlarged', enlarged);
        viewport.scrollLeft = image.width * x - viewport.clientWidth / 2;
        viewport.scrollTop = image.height * y - viewport.clientHeight / 2;
    }

    zoom.onclick = () => resize(!viewport.classList.contains('is-enlarged'));
    image.onclick = event => resize(!viewport.classList.contains('is-enlarged'), event);
    image.onload = () => {
        status.textContent = '';
        image.hidden = false;
        zoom.disabled = false;
    };
    image.onerror = () => { status.textContent = 'شیت بارگیری نشد. دوباره بازش کن.'; };
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.querySelector('[data-sheet-close]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => open.focus({ preventScroll: true }));
    open.onclick = () => {
        if (!names.has(slug) || dialog.open) return;
        const name = names.get(slug);
        dialog.querySelector('h2').textContent = 'شیت ' + name;
        dialog.querySelector('[data-sheet-motion]').href = 'cast.html#' + slug;
        dialog.querySelector('[data-sheet-slide]').hidden = slug !== 'arsal';
        image.alt = 'طرح اصلی، نماهای مختلف و حرکت‌های ' + name;
        status.textContent = 'در حال بارگیری شیت…';
        image.hidden = zoom.disabled = true;
        dialog.showModal();
        resize(false);
        image.src = 'ensemble/' + slug + '-sheet.webp';
    };
    return selected => {
        if (dialog.open && slug !== selected) dialog.close();
        slug = selected;
        open.hidden = !names.has(slug);
    };
}

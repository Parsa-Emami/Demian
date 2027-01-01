import SidebarController from '../../../resources/js/ui/SidebarController.js';
import { subjects } from '../released-subjects.mjs';
import { look, studio } from './session.mjs';
import './sidebar.css';

const roster=[{slug:'helia',name:'هلیا'}, {slug:'hannaneh',name:'حنانه'}, ...subjects];
const count=roster.length.toLocaleString('fa-IR');

export default class PracticePicker extends SidebarController {
    readDesktopState() {
        return 'collapsed';
    }

    persistState() {}

    boot() {
        const badge=this.sidebar.querySelector('[data-roster-count]');
        const total=badge.cloneNode();
        total.removeAttribute('data-roster-count');
        total.textContent=count;
        total.className='ensemble-count';
        badge.replaceWith(total);
        this.panel=document.createElement('div');
        this.panel.className='ensemble-choices';
        this.sidebar.querySelector('.character-selection').append(this.panel);
        super.boot();
    }

    applyState(options) {
        const expanded=this.state==='expanded';
        if(expanded && !this.panel.childElementCount) this.populate();
        super.applyState(options);
        for(const button of this.toggleButtons) {
            button.title=button.ariaLabel=expanded?'بستن انتخاب شخصیت':'انتخاب از میان '+count+' شخصیت';
        }
        this.cardSize?.disconnect();
        if(expanded) {
            const card=this.panel.querySelector('.is-active');
            const grid=card.parentElement;
            this.cardSize=new ResizeObserver(()=>{
                grid.scrollTop=card.offsetTop-Math.max(0,(grid.clientHeight-card.offsetHeight)/2);
            });
            this.cardSize.observe(card);
        }
    }

    dispose() {
        this.cardSize?.disconnect();
        super.dispose();
    }

    onKeyDown(event) {
        if(this.root.querySelector('[data-helia-orbit][open]')) return;
        super.onKeyDown(event);
    }

    populate() {
        const compare=document.createElement('a');
        compare.href=studio+'#'+look;
        compare.tabIndex=0;
        compare.textContent=look==='helia'?'مشاهده و مقایسهٔ حرکت‌ها':'مقایسهٔ حرکت با هلیا';
        const grid=document.createElement('div');
        grid.className='character-portrait-grid';
        grid.setAttribute('role','list');
        grid.setAttribute('aria-label','شخصیت‌ها');
        const course=document.createElement('a');
        course.href='roofline.html?look='+look;
        course.tabIndex=0;
        course.textContent='تمرین صعود';
        course.addEventListener('click',event=>{if(!this.leave())event.preventDefault();});
        const links=document.createElement('div');
        links.className='ensemble-links';
        links.append(compare,course);
        this.panel.append(grid,links);
        for(const {slug,name} of roster) {
            const card=document.createElement('article');
            card.className='character-card character-card--portrait';
            card.classList.toggle('is-active',slug===look);
            card.setAttribute('role','listitem');
            const button=document.createElement('button');
            button.type='button';
            button.dataset.lookChoice=slug;
            button.dataset.selectCharacter=slug;
            button.setAttribute('aria-pressed',String(slug===look));
            button.setAttribute('aria-label','انتخاب '+name);
            const icon=document.createElement('span');
            icon.className='character-card__preview';
            const face=new Image(176,176);
            face.alt='';
            face.loading='lazy';
            face.decoding='async';
            face.className='character-card__preview-canvas';
            face.src=slug==='helia'||slug==='hannaneh'
                ?'assets/classic/'+slug+'/17.0/portrait.webp':'ensemble/cards/'+slug+'-tile.webp';
            const label=document.createElement('span');
            label.textContent=name;
            label.className='character-card__name';
            icon.append(face);
            button.append(icon,label);
            button.addEventListener('click',()=>{
                if(slug===look)return this.collapse();
                if(this.leave()) location.href='play.html?look='+slug;
            });
            card.append(button);
            grid.append(card);
        }
        grid.addEventListener('keydown',event=>{
            const selected=event.target.closest('[data-look-choice]');
            if(!selected)return;
            const buttons=[...grid.querySelectorAll('button')];
            const columns=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
            const offset={ArrowLeft:1,ArrowRight:-1,ArrowDown:columns,ArrowUp:-columns}[event.key];
            if(!offset)return;
            event.preventDefault();
            buttons[buttons.indexOf(selected)+offset]?.focus();
        });
        compare.addEventListener('click',event=>{if(!this.leave())event.preventDefault();});
    }

    leave() {
        const app=window.demianGameApplication;
        return !app?.activeGame || app.sessionState==='menu' || confirm('از این دور خارج می‌شوی؟ پیشرفت این دور ذخیره نمی‌شود.');
    }
}

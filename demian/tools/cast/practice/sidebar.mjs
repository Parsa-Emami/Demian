import SidebarController from '../../../resources/js/ui/SidebarController.js';
import { subjects } from '../subjects.mjs';
import { look, studio } from './session.mjs';
import './sidebar.css';

const roster=[{slug:'helia',name:'هلیا'}, {slug:'hannaneh',name:'حنانه'}, ...subjects];

export default class PracticePicker extends SidebarController {
    readDesktopState() {
        return 'collapsed';
    }

    persistState() {}

    boot() {
        const heading=this.sidebar.querySelector('.character-selection__title');
        heading.textContent='انتخاب شخصیت · ۲۹ نفر';
        this.panel=document.createElement('section');
        this.panel.className='ensemble-choices';
        heading.parentElement.after(this.panel);
        super.boot();
    }

    applyState(options) {
        if(this.state==='expanded' && !this.panel.childElementCount) this.populate();
        super.applyState(options);
        for(const button of this.toggleButtons) {
            button.title=button.ariaLabel=this.state==='expanded'?'بستن انتخاب شخصیت':'انتخاب از میان ۲۹ شخصیت';
        }
    }

    populate() {
        const compare=document.createElement('a');
        compare.href=studio+'#'+look;
        compare.textContent='مقایسهٔ حرکت با هلیا';
        const help=document.createElement('p');
        help.textContent='با تغییر شخصیت به منوی تمرین برمی‌گردی.';
        const grid=document.createElement('div');
        this.panel.append(compare,help,grid);
        for(const {slug,name,chin} of roster) {
            const button=document.createElement('button');
            button.type='button';
            button.dataset.lookChoice=slug;
            button.setAttribute('aria-pressed',String(slug===look));
            const icon=document.createElement('span');
            const face=new Image();
            face.alt='';
            face.loading='lazy';
            face.decoding='async';
            face.src=chin?'ensemble/'+slug+'.webp':'assets/classic/'+slug+'/17.0/portrait.webp';
            if(chin){
                const k=52/Math.max(164,chin+6);
                face.style.width=1344*k+'px';
                face.style.left=26-84*k+'px';
                face.style.top=26-chin*k*.5+'px';
            }
            icon.append(face);
            button.append(icon,name);
            button.addEventListener('click',()=>{
                if(slug===look)return this.collapse();
                if(this.leave()) location.href='play.html?look='+slug;
            });
            grid.append(button);
        }
        compare.addEventListener('click',event=>{if(!this.leave())event.preventDefault();});
    }

    leave() {
        const app=window.demianGameApplication;
        return !app?.activeGame || app.sessionState==='menu' || confirm('از این دور خارج می‌شوی؟ پیشرفت این دور ذخیره نمی‌شود.');
    }
}

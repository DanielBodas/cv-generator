/** Install the shell only. No service worker, offline CV copies, or API caching. */
(() => {
    const productionUrl = 'https://cv-generator-tool.vercel.app/';
    let environment = null;
    let deferredPrompt = null;
    let installed = false;

    const standalone = () => installed || navigator.standalone === true ||
        matchMedia('(display-mode: standalone)').matches ||
        matchMedia('(display-mode: fullscreen)').matches ||
        matchMedia('(display-mode: window-controls-overlay)').matches;

    function installationSteps() {
        const apple = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
            (/Mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1);
        if (apple) return [
            'Abre CV Studio en Safari.',
            'Pulsa Compartir (cuadrado con flecha hacia arriba).',
            'Elige Añadir a pantalla de inicio, activa Abrir como app web si aparece y confirma.'
        ];
        if (/Android/i.test(navigator.userAgent)) return [
            'Abre CV Studio en Chrome.',
            'Abre el menú de tres puntos.',
            'Selecciona Instalar aplicación o Añadir a pantalla de inicio.'
        ];
        return [
            'Abre CV Studio en Chrome o Edge.',
            'Busca el icono de instalación en la barra de direcciones o la opción de instalar esta aplicación en el menú.'
        ];
    }

    function showInstructions(slot) {
        const panel = slot.querySelector('.cv-install-guide');
        const button = slot.querySelector('.cv-install-btn');
        const expand = panel.hidden;
        panel.hidden = !expand;
        button.setAttribute('aria-expanded', String(expand));
        if (!expand) return;
        panel.replaceChildren();
        const title = document.createElement('strong');
        title.textContent = environment === 'preview' ? 'Instala la versión de producción' : 'Añadir CV Studio a tu dispositivo';
        panel.append(title);
        if (environment === 'preview') {
            const p = document.createElement('p');
            p.textContent = 'Usa la dirección definitiva para no instalar esta rama de pruebas.';
            const link = document.createElement('a');
            link.href = productionUrl;
            link.textContent = 'Abrir CV Studio';
            panel.append(p,link);
            return;
        }
        const list = document.createElement('ol');
        installationSteps().forEach(step => { const li=document.createElement('li');li.textContent=step;list.append(li); });
        panel.append(list);
    }

    function render(slot) {
        slot.hidden = !environment || standalone();
        if (slot.hidden || slot.querySelector('.cv-install-btn')) return;
        const id = 'cv-install-guide-' + (slot.id || 'account');
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'cv-install-btn';
        button.setAttribute('aria-expanded','false');
        button.setAttribute('aria-controls',id);
        button.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="3"/><path d="M12 6v8m-3-3 3 3 3-3m-4 5h2"/></svg><span>Instalar CV Studio</span><svg class="cv-install-chevron" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
        const panel = document.createElement('div');
        panel.id=id;
        panel.className='cv-install-guide';
        panel.hidden=true;
        slot.append(button,panel);
        button.addEventListener('click',async()=>{
            if(environment==='preview'||!deferredPrompt){showInstructions(slot);return;}
            const prompt=deferredPrompt;deferredPrompt=null;
            try {
                await prompt.prompt();
                const result=await prompt.userChoice;
                if(result?.outcome==='accepted'){installed=true;renderAll();}
                else if(panel.hidden)showInstructions(slot);
            } catch { if(panel.hidden)showInstructions(slot); }
        });
    }

    function renderAll(){document.querySelectorAll('[data-cv-install-slot]').forEach(render);}
    function setEnvironment(value){environment=value;renderAll();}
    window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();deferredPrompt=event;renderAll();});
    window.addEventListener('appinstalled',()=>{installed=true;deferredPrompt=null;renderAll();});
    document.addEventListener('DOMContentLoaded',renderAll);
    window.CVInstall={setEnvironment,renderAll};
})();

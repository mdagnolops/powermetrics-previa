// Quem somos: na equipe, o anel gira até as frentes de quem está no meio da tela, com um fio ligando a pessoa a elas.
// Quem cuida dos bastidores (sem frente própria) tem o fio passando pelo vão do anel até o centro: sustenta as cinco.
// O manifesto e a história acendem uma vez pelo data-acende (js/site.js).
(() => {
  'use strict';
  const raiz = document.documentElement;
  const reduzido = raiz.classList.contains('reduzido');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reiniciar = (el, classe) => { el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); };

  const equipe = $('.equipe');
  if (!equipe) return;
  const pessoas = $$('.pessoa', equipe);
  const fotos = pessoas.map((p) => $('.pessoa-foto', p));
  const dial = $('.dial-equipe', equipe);
  const roda = $('.dial-roda', dial);
  const arcos = $$('.arco', dial);
  const nEl = $('.dial-n', dial), verboEl = $('.dial-verbo', dial), extraEl = $('.dial-extra', dial);
  const faixa = $$('.equipe-faixa span', equipe);
  const fioSvg = $('.equipe-fio', equipe);
  // um fio e um pulso por frente (até 5: o comercial atende todas)
  const NS = 'http://www.w3.org/2000/svg';
  const linhas = [], pulsos = [];
  for (let i = 0; i < arcos.length; i++) {
    const l = document.createElementNS(NS, 'path'); l.setAttribute('class', 'fio-linha'); fioSvg.append(l); linhas.push(l);
  }
  for (let i = 0; i < arcos.length; i++) {
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('class', 'fio-pulso'); c.setAttribute('r', '4'); fioSvg.append(c); pulsos.push(c);
  }
  const centro = Object.fromEntries(arcos.map((a) => [a.dataset.frente, parseFloat(a.dataset.centro)]));
  const bloco = Object.fromEntries(arcos.map((a) => [a.dataset.frente, a.dataset.bloco]));
  // o vão entre a Marketing (05) e a Consultoria (01): os dois arcos têm a mesma largura, então o meio do vão é o meio dos centros
  const VAO = (centro['05'] + centro['01'] + 360) / 2;
  const largo = matchMedia('(min-width: 1100px)');
  let foco = null, sobre = null, visivel = false, rodando = false, inicioFio = 0, giro = 0, fiosDe = [];

  // na grade, as pessoas alternam: ímpares à esquerda do anel, pares à direita
  const naEsquerda = (p) => pessoas.indexOf(p) % 2 === 0;
  const frentesDe = (p) => (p ? p.dataset.frentes.split(',').filter(Boolean) : []);
  const girarPara = (alvo) => {
    giro += (((alvo - giro) % 360) + 540) % 360 - 180;
    roda.style.setProperty('--giro', `${giro}deg`);
  };

  const definirFoco = (p) => {
    if (p === foco) return;
    foco?.classList.remove('foco');
    foco = p;
    equipe.classList.toggle('com-foco', Boolean(p));
    const frentes = frentesDe(p);
    const bastidores = Boolean(p) && !frentes.length;
    arcos.forEach((a) => {
      a.classList.toggle('aceso', frentes.includes(a.dataset.frente));
      a.classList.toggle('meio', bastidores);
    });
    faixa.forEach((s) => {
      s.classList.toggle('acesa', frentes.includes(s.dataset.frente));
      s.classList.toggle('meio', bastidores);
    });
    fiosDe = [];
    if (p) {
      p.classList.add('foco');
      const lado = naEsquerda(p) ? 180 : 0;
      extraEl.textContent = p.dataset.especialidade;
      if (bastidores) {
        // o vão do anel vira pro lado da pessoa e o fio passa por ele até o centro
        nEl.textContent = 'Bastidores';
        verboEl.textContent = 'Sustenta as 5 frentes';
        girarPara(lado - VAO);
        fiosDe = ['centro'];
      } else {
        const blocos = [...new Set(frentes.map((f) => bloco[f]))];
        nEl.textContent = frentes.join(' · ');
        verboEl.textContent = frentes.length === arcos.length ? 'Todas as frentes' : blocos.join(' + ');
        // o anel gira até as frentes da pessoa ficarem viradas pra ela (9h pra quem está à esquerda, 3h à direita),
        // mirando no meio delas; quem atende todas não faz o anel girar
        let sx = 0, sy = 0;
        frentes.forEach((f) => { const a = (centro[f] * Math.PI) / 180; sx += Math.cos(a); sy += Math.sin(a); });
        if (Math.hypot(sx, sy) > 0.5) girarPara(lado - (Math.atan2(sy, sx) * 180) / Math.PI);
        // fio só pros arcos que ficam do lado da pessoa (os outros acendem sem fio, pra o fio não cruzar o anel)
        fiosDe = frentes.filter((f) => Math.cos(((centro[f] + giro - lado) * Math.PI) / 180) > 0.05);
      }
    } else {
      nEl.textContent = '5 frentes';
      verboEl.textContent = 'Um time só';
      extraEl.textContent = '';
    }
    [nEl, verboEl, extraEl].forEach((el) => reiniciar(el, 'troca'));
    inicioFio = performance.now();
  };

  // ponto no meio do arco da frente, já considerando o giro atual (o --giro é animado pelo CSS);
  // 'centro' é a borda do miolo do anel, do lado da pessoa
  const ponto = (frente, lado) => {
    const r = dial.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (frente === 'centro') {
      const a = (lado * Math.PI) / 180;
      return [cx + Math.cos(a) * r.width * 0.27, cy + Math.sin(a) * r.width * 0.27];
    }
    const g = parseFloat(getComputedStyle(roda).getPropertyValue('--giro')) || 0;
    const ang = ((centro[frente] + g) * Math.PI) / 180;
    const raio = (140 / 320) * r.width;
    return [cx + Math.cos(ang) * raio, cy + Math.sin(ang) * raio];
  };

  const desenhar = (agora) => {
    if (!foco || !fiosDe.length || !largo.matches || reduzido) { fioSvg.classList.remove('ligado'); return; }
    fioSvg.classList.add('ligado');
    const foto = fotos[pessoas.indexOf(foco)].getBoundingClientRect();
    const esq = naEsquerda(foco);
    const sx = esq ? foto.right : foto.left, sy = foto.top + foto.height * 0.5;
    const t = clamp((agora - inicioFio) / 800, 0, 1), ease = 1 - Math.pow(1 - t, 3);
    linhas.forEach((linha, i) => {
      const f = fiosDe[i];
      linha.style.display = pulsos[i].style.display = f ? '' : 'none';
      if (!f) return;
      const [ax, ay] = ponto(f, esq ? 180 : 0);
      const dx = ax - sx;
      linha.setAttribute('d', `M${sx.toFixed(1)} ${sy.toFixed(1)} C${(sx + dx * 0.5).toFixed(1)} ${sy.toFixed(1)} ${(ax - dx * 0.3).toFixed(1)} ${ay.toFixed(1)} ${ax.toFixed(1)} ${ay.toFixed(1)}`);
      const len = linha.getTotalLength();
      linha.style.strokeDasharray = `${len.toFixed(1)} ${len.toFixed(1)}`;
      linha.style.strokeDashoffset = (len * (1 - ease)).toFixed(1);
      // Kinetics · Packet Trace: um pulso corre da pessoa até a frente
      const pt = linha.getPointAtLength(len * ease * ((agora / 1500 + i * 0.37) % 1));
      pulsos[i].setAttribute('cx', pt.x.toFixed(1));
      pulsos[i].setAttribute('cy', pt.y.toFixed(1));
      pulsos[i].style.opacity = ease.toFixed(2);
    });
  };

  const escolher = () => {
    if (sobre) { definirFoco(sobre); return; }
    const meio = innerHeight * 0.5;
    let melhor = null, dist = Infinity;
    fotos.forEach((f, i) => {
      const r = f.getBoundingClientRect();
      const d = Math.abs(r.top + r.height / 2 - meio);
      if (d < dist) { dist = d; melhor = pessoas[i]; }
    });
    definirFoco(dist < innerHeight * 0.3 ? melhor : null);
  };

  const laco = (agora) => {
    if (!visivel) { rodando = false; fioSvg.classList.remove('ligado'); return; }
    escolher();
    desenhar(agora);
    requestAnimationFrame(laco);
  };

  pessoas.forEach((p) => {
    p.addEventListener('mouseenter', () => { sobre = p; if (reduzido) definirFoco(p); });
    p.addEventListener('mouseleave', () => { if (sobre === p) sobre = null; if (reduzido) definirFoco(null); });
  });
  if (!reduzido) {
    new IntersectionObserver(([e]) => {
      visivel = e.isIntersecting;
      if (visivel && !rodando) { rodando = true; requestAnimationFrame(laco); }
    }).observe($('.equipe-corpo', equipe));
  }
})();

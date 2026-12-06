// Quem somos: na história, a linha do tempo traça e o símbolo enche peça por peça conforme a seção sobe na tela.
// Na equipe, o anel gira até as frentes de quem está no meio da tela, com um fio ligando a pessoa a elas.
// Quem cuida dos bastidores (sem frente própria) tem o fio passando pelo vão do anel até o centro: sustenta as cinco.
// O manifesto acende uma vez pelo data-acende (js/site.js).
(() => {
  'use strict';
  const raiz = document.documentElement;
  const reduzido = raiz.classList.contains('reduzido');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reiniciar = (el, classe) => { el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); };

  // ---------- história: a linha traça pro lado, os marcos acendem quando ela chega e o símbolo na ponta enche peça
  // por peça (as 299 da v1, na ordem em que se montam na abertura). Segue a rolagem nos dois sentidos, sem prender a
  // página. No celular a linha desce ao lado dos marcos e o símbolo enche quando aparece, embaixo deles.
  const historia = $('.historia');
  if (historia) {
    const eixo = $('.tempo-eixo', historia);
    const lista = $('.marcos', historia);
    const marcos = $$('.marco', historia);
    const simbolo = $('.historia-simbolo', historia);
    const celulas = $$('.chevron-celulas rect', simbolo);
    const contador = $('.historia-contador b', simbolo);
    const vertical = matchMedia('(max-width: 1099px)');
    let acesas = -1, visivel = false, pedido = 0;
    const acender = (n) => {
      if (n === acesas) return;
      const [a, b] = acesas < 0 ? [0, celulas.length] : [Math.min(n, acesas), Math.max(n, acesas)];
      for (let i = a; i < b; i++) celulas[i].classList.toggle('acesa', i < n);
      acesas = n;
      contador.textContent = String(n);
    };
    // 0 quando o topo do elemento está em `ini` da altura da tela; 1 quando a base dele chega em `fim`
    const progresso = (el, ini, fim) => {
      const r = el.getBoundingClientRect();
      return clamp((ini * innerHeight - r.top) / Math.max(1, r.height + (ini - fim) * innerHeight), 0, 1);
    };
    const topoH = () => parseFloat(getComputedStyle(raiz).getPropertyValue('--topo-h')) || 76;
    const atualizar = () => {
      pedido = 0;
      const vert = vertical.matches;
      const e = eixo.getBoundingClientRect();
      let pLinha, pPecas;
      if (vert) {
        pLinha = progresso(lista, 0.72, 0.6);
        pPecas = progresso(simbolo, 0.95, 0.9);
      } else {
        // a linha começa a traçar quando aparece embaixo da tela e termina quando a seção encaixa embaixo do topo;
        // o símbolo enche no mesmo passo
        const fim = topoH() + (e.top - historia.getBoundingClientRect().top);
        pLinha = pPecas = clamp((innerHeight - e.top) / Math.max(1, innerHeight - fim), 0, 1);
      }
      historia.style.setProperty('--p', pLinha.toFixed(4));
      const ponta = vert ? e.top + pLinha * e.height : e.left + pLinha * e.width;
      marcos.forEach((m) => {
        const r = m.getBoundingClientRect();
        m.classList.toggle('ativo', (vert ? r.top : r.left) + 6 <= ponta + 0.5);
      });
      acender(Math.round(pPecas * celulas.length));
    };
    const pedir = () => { if (!pedido) pedido = requestAnimationFrame(atualizar); };
    if (reduzido) {
      historia.style.setProperty('--p', '1');
      marcos.forEach((m) => m.classList.add('ativo'));
      acender(celulas.length);
    } else {
      new IntersectionObserver(([e]) => { visivel = e.isIntersecting; pedir(); }, { rootMargin: '10% 0px' }).observe(historia);
      addEventListener('scroll', () => { if (visivel) pedir(); }, { passive: true });
      addEventListener('resize', pedir);
      atualizar();
    }
  }

  // ---------- Jeito: cada princípio é um cubo. Com o mouse, passar por cima vira e sair desvira, sem clique; no toque,
  // tocar vira e desvira; no teclado, Enter ou Espaço. Quando a seção aparece, os cubos descem pro lugar e o primeiro
  // vira uma vez, pra mostrar que dá; com movimento reduzido, nada vira sozinho.
  const jeito = $('.jeito');
  if (jeito) {
    const cubos = $$('.principio', jeito);
    const virar = (li, sim) => {
      li.classList.toggle('virado', sim);
      $('.virar', li).setAttribute('aria-pressed', String(sim));
    };
    const tocados = new Set();
    let ponteiro = '';
    cubos.forEach((li) => {
      li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { tocados.add(li); virar(li, true); } });
      li.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') virar(li, false); });
      li.addEventListener('pointerdown', (e) => { ponteiro = e.pointerType; });
      // o clique do mouse não desvira o cubo que a passada do mouse acabou de virar; toque e teclado alternam
      $('.virar', li).addEventListener('click', (e) => {
        const doMouse = e.detail > 0 && ponteiro === 'mouse';
        ponteiro = '';
        if (doMouse) return;
        tocados.add(li);
        virar(li, !li.classList.contains('virado'));
      });
    });
    if (reduzido) jeito.classList.add('acesa');
    else {
      // uma vez só: o primeiro cubo vira, mostra o outro lado e volta, pra ninguém perder o título dele
      const io = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        jeito.classList.add('acesa');
        setTimeout(() => {
          if (tocados.size) return;
          virar(cubos[0], true);
          setTimeout(() => { if (!tocados.has(cubos[0])) virar(cubos[0], false); }, 2600);
        }, 1300);
      }, { threshold: 0.45 });
      io.observe(jeito);
    }
  }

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

  // depois da última pessoa, o anel fica inteiro aceso: o time todo, as cinco frentes
  const TODOS = 'todos';
  const definirFoco = (alvo) => {
    if (alvo === foco) return;
    if (foco && foco !== TODOS) foco.classList.remove('foco');
    foco = alvo;
    const todos = alvo === TODOS;
    const p = todos ? null : alvo;
    equipe.classList.toggle('com-foco', Boolean(p));
    dial.classList.toggle('completo', todos);
    if (todos) girarPara(0);
    const frentes = todos ? arcos.map((a) => a.dataset.frente) : frentesDe(p);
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

  // ponto no meio do arco da frente, onde ele vai parar quando o anel terminar de girar: o fio já vai pro lugar certo
  // e o arco chega até ele. Seguir o arco durante o giro fazia o fio cruzar o anel por dentro quando a pessoa seguinte
  // tem as mesmas frentes do outro lado (meia-volta de 1 s, mais longa que a vez de cada pessoa na rolagem).
  // 'centro' é a borda do miolo do anel, do lado da pessoa
  const ponto = (frente, lado) => {
    const r = dial.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (frente === 'centro') {
      const a = (lado * Math.PI) / 180;
      return [cx + Math.cos(a) * r.width * 0.27, cy + Math.sin(a) * r.width * 0.27];
    }
    const ang = ((centro[frente] + giro) * Math.PI) / 180;
    const raio = (140 / 320) * r.width;
    return [cx + Math.cos(ang) * raio, cy + Math.sin(ang) * raio];
  };

  const desenhar = (agora) => {
    if (!foco || foco === TODOS || !fiosDe.length || !largo.matches || reduzido) { fioSvg.classList.remove('ligado'); return; }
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
    let melhor = null, dist = Infinity, maisBaixa = -Infinity;
    fotos.forEach((f, i) => {
      const r = f.getBoundingClientRect();
      const c = r.top + r.height / 2;
      const d = Math.abs(c - meio);
      if (d < dist) { dist = d; melhor = pessoas[i]; }
      maisBaixa = Math.max(maisBaixa, c);
    });
    // ninguém no meio da tela: antes da primeira pessoa o anel espera apagado; depois da última, fica inteiro aceso
    if (dist < innerHeight * 0.3) definirFoco(melhor);
    else definirFoco(maisBaixa < meio ? TODOS : null);
  };

  const laco = (agora) => {
    if (!visivel) { rodando = false; fioSvg.classList.remove('ligado'); return; }
    escolher();
    desenhar(agora);
    requestAnimationFrame(laco);
  };

  pessoas.forEach((p) => {
    p.addEventListener('mouseenter', () => { sobre = p; if (reduzido) definirFoco(p); });
    p.addEventListener('mouseleave', () => { if (sobre === p) sobre = null; if (reduzido) definirFoco(TODOS); });
  });
  if (reduzido) definirFoco(TODOS); // sem rolagem guiando o foco, o anel fica inteiro aceso
  else {
    new IntersectionObserver(([e]) => {
      visivel = e.isIntersecting;
      if (visivel && !rodando) { rodando = true; requestAnimationFrame(laco); }
    }).observe($('.equipe-corpo', equipe));
  }
})();

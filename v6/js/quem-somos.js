// Quem somos: na história, a linha do tempo traça e o símbolo enche peça por peça conforme a seção sobe na tela.
// Na equipe, o anel gira até as frentes de quem está no meio da tela e um fio liga a pessoa a elas, seguindo o arco
// enquanto ele gira. Quem cuida dos bastidores (sem frente própria) tem o fio passando pelo vão do anel até o centro.
// Embaixo do anel, a faixa com o dia a dia do time. O manifesto, no topo, acende uma vez pelo data-acende (js/site.js).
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


  // ---------- dia a dia do time: a faixa de fotos corre sozinha (CSS) e para com o mouse em cima, com o botão e fora
  // da tela. Com movimento reduzido ela fica parada e desliza de lado; o botão some (CSS).
  const bastidores = $('.bastidores');
  if (bastidores) {
    const botao = $('.tempo-botao', bastidores);
    botao.addEventListener('click', () => botao.setAttribute('aria-pressed', String(bastidores.classList.toggle('parada'))));
    new IntersectionObserver(([e]) => bastidores.classList.toggle('em-vista', e.isIntersecting)).observe(bastidores);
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
  // um fio, uma ponta e um pulso por frente (até 5: o comercial atende todas). Os fios vão embaixo, os pulsos por cima
  const NS = 'http://www.w3.org/2000/svg';
  const criar = (tag, classe, r) => {
    const el = document.createElementNS(NS, tag);
    el.setAttribute('class', classe);
    if (r) el.setAttribute('r', r);
    fioSvg.append(el);
    return el;
  };
  const linhas = arcos.map(() => criar('path', 'fio-linha'));
  const pontas = arcos.map(() => criar('circle', 'fio-ponta', '3.5'));
  const pulsos = arcos.map(() => criar('circle', 'fio-pulso', '4'));
  const centro = Object.fromEntries(arcos.map((a) => [a.dataset.frente, parseFloat(a.dataset.centro)]));
  const bloco = Object.fromEntries(arcos.map((a) => [a.dataset.frente, a.dataset.bloco]));
  // o vão entre a Marketing (05) e a Consultoria (01): os dois arcos têm a mesma largura, então o meio do vão é o meio dos centros
  const VAO = (centro['05'] + centro['01'] + 360) / 2;
  const largo = matchMedia('(min-width: 1100px)');
  let foco = null, sobre = null, visivel = false, rodando = false, ultimo = 0, fiosDe = [], ligadoEm = {};

  // na grade, as pessoas alternam: ímpares à esquerda do anel, pares à direita
  const naEsquerda = (p) => pessoas.indexOf(p) % 2 === 0;
  const frentesDe = (p) => (p ? p.dataset.frentes.split(',').filter(Boolean) : []);

  // ---------- o giro do anel. Uma mola amortecida (sem passar do ponto) leva o ângulo até o alvo, quadro a quadro, em
  // cerca de 0,8 s; trocar de alvo no meio do caminho não dá tranco. Fica no JS, e não numa transição do CSS, pra o fio
  // saber onde o arco está a cada quadro e ir junto com ele.
  let giro = 0, giroAlvo = 0, giroVel = 0;
  const MOLA = 7;
  const pintarGiro = () => roda.style.setProperty('--giro', `${giro.toFixed(2)}deg`);
  const girarPara = (alvo) => {
    giroAlvo += ((((alvo - giroAlvo) % 360) + 540) % 360) - 180; // pelo caminho mais curto
    if (reduzido) { giro = giroAlvo; giroVel = 0; pintarGiro(); }
  };
  const andarGiro = (dt) => {
    const falta = giro - giroAlvo;
    if (Math.abs(falta) < 0.02 && Math.abs(giroVel) < 0.5) {
      if (falta) { giro = giroAlvo; giroVel = 0; pintarGiro(); }
      return;
    }
    giroVel += (-MOLA * MOLA * falta - 2 * MOLA * giroVel) * dt;
    giro += giroVel * dt;
    pintarGiro();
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
    const bastidoresP = Boolean(p) && !frentes.length;
    arcos.forEach((a) => {
      a.classList.toggle('aceso', frentes.includes(a.dataset.frente));
      a.classList.toggle('meio', bastidoresP);
    });
    faixa.forEach((s) => {
      s.classList.toggle('acesa', frentes.includes(s.dataset.frente));
      s.classList.toggle('meio', bastidoresP);
    });
    // os fios da pessoa anterior somem; os da nova nascem quando os arcos dela chegarem (desenhar)
    fiosDe = [];
    ligadoEm = {};
    if (p) {
      p.classList.add('foco');
      const lado = naEsquerda(p) ? 180 : 0;
      extraEl.textContent = p.dataset.especialidade;
      if (bastidoresP) {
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
        fiosDe = frentes;
      }
    } else {
      nEl.textContent = '5 frentes';
      verboEl.textContent = 'Um time só';
      extraEl.textContent = '';
    }
    [nEl, verboEl, extraEl].forEach((el) => reiniciar(el, 'troca'));
  };

  // ---------- os fios. Cada um sai da foto e chega na borda de fora do arco da frente, no ângulo em que o arco está
  // agora: enquanto o anel gira, o fio vai junto. Um fio só nasce quando o arco dele está do lado da pessoa (assim
  // nunca cruza o anel) e cresce em 420 ms; arco que fica do outro lado acende sem fio. Quem cuida dos bastidores tem
  // o fio passando pelo vão do anel até o miolo, quando o vão chega na frente dela.
  const R_ARCO = 137 / 320; // a borda de fora da fileira de fora (raio 132, traço 10)
  const R_MIOLO = 0.27;
  const CRESCE = 420;
  const angulo = (f, g = giro) => (f === 'centro' ? VAO : centro[f]) + g;
  const cosLado = (f, lado, g) => Math.cos(((angulo(f, g) - lado) * Math.PI) / 180);
  // o arco precisa estar do lado da pessoa agora e continuar lá quando o anel parar (senão o fio nasceria e sumiria
  // no meio do giro); o vão, bem de frente pra ela
  const doLado = (f, lado) => (f === 'centro'
    ? cosLado(f, lado, giro) > 0.97
    : cosLado(f, lado, giro) > 0.12 && cosLado(f, lado, giroAlvo) > 0.12);
  const apagar = (i) => { linhas[i].style.display = pontas[i].style.display = pulsos[i].style.display = 'none'; };
  const desenhar = (agora) => {
    if (!foco || foco === TODOS || !fiosDe.length || !largo.matches || reduzido) { fioSvg.classList.remove('ligado'); return; }
    fioSvg.classList.add('ligado');
    const foto = fotos[pessoas.indexOf(foco)].getBoundingClientRect();
    const esq = naEsquerda(foco), lado = esq ? 180 : 0;
    const sx = esq ? foto.right : foto.left, sy = foto.top + foto.height * 0.5;
    const d = dial.getBoundingClientRect();
    const cx = d.left + d.width / 2, cy = d.top + d.height / 2, w = d.width;
    linhas.forEach((linha, i) => {
      const f = fiosDe[i];
      if (!f || !doLado(f, lado)) { if (f) delete ligadoEm[f]; apagar(i); return; }
      ligadoEm[f] ??= agora;
      const t = clamp((agora - ligadoEm[f]) / CRESCE, 0, 1), ease = 1 - Math.pow(1 - t, 3);
      const a = (angulo(f) * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
      const em = (r) => [cx + ca * r * w, cy + sa * r * w];
      let caminho, ax, ay;
      if (f === 'centro') {
        // até a frente do vão, por fora do anel, e dali reto pelo vão até o miolo
        const [gx, gy] = em(0.5), [bx, by] = em(0.62);
        [ax, ay] = em(R_MIOLO);
        caminho = `M${sx.toFixed(1)} ${sy.toFixed(1)} C${((sx + bx) / 2).toFixed(1)} ${sy.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)} ${gx.toFixed(1)} ${gy.toFixed(1)} L${ax.toFixed(1)} ${ay.toFixed(1)}`;
      } else {
        // chega no arco de frente, na direção do raio, como um cabo encaixado
        const [bx, by] = em(R_ARCO + 0.17);
        [ax, ay] = em(R_ARCO);
        caminho = `M${sx.toFixed(1)} ${sy.toFixed(1)} C${((sx + bx) / 2).toFixed(1)} ${sy.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)} ${ax.toFixed(1)} ${ay.toFixed(1)}`;
      }
      linha.style.display = pontas[i].style.display = pulsos[i].style.display = '';
      linha.setAttribute('d', caminho);
      const len = linha.getTotalLength();
      linha.style.strokeDasharray = `${len.toFixed(1)} ${len.toFixed(1)}`;
      linha.style.strokeDashoffset = (len * (1 - ease)).toFixed(1);
      pontas[i].setAttribute('cx', ax.toFixed(1));
      pontas[i].setAttribute('cy', ay.toFixed(1));
      pontas[i].style.opacity = clamp((t - 0.75) / 0.25, 0, 1).toFixed(2);
      // Kinetics · Packet Trace: um pulso corre da pessoa até a frente
      const pt = linha.getPointAtLength(len * ease * ((agora / 1500 + i * 0.37) % 1));
      pulsos[i].setAttribute('cx', pt.x.toFixed(1));
      pulsos[i].setAttribute('cy', pt.y.toFixed(1));
      pulsos[i].style.opacity = ease.toFixed(2);
    });
  };

  // quem está mais perto do meio da tela ganha o foco. Pra trocar, a outra pessoa precisa estar 24 px mais perto que a
  // atual: sem essa folga, duas fotos quase à mesma altura faziam o anel ir e voltar e o fio nunca chegava
  const FOLGA = 24;
  const escolher = () => {
    if (sobre) { definirFoco(sobre); return; }
    const meio = innerHeight * 0.5, alcance = innerHeight * 0.3;
    let melhor = null, dist = Infinity, distAtual = Infinity, maisBaixa = -Infinity;
    fotos.forEach((f, i) => {
      const r = f.getBoundingClientRect();
      const c = r.top + r.height / 2;
      const dd = Math.abs(c - meio);
      if (dd < dist) { dist = dd; melhor = pessoas[i]; }
      if (pessoas[i] === foco) distAtual = dd;
      maisBaixa = Math.max(maisBaixa, c);
    });
    if (dist < alcance) {
      if (melhor !== foco && distAtual < alcance && distAtual - dist < FOLGA) return;
      definirFoco(melhor);
    } else {
      // ninguém no meio da tela: antes da primeira pessoa o anel espera apagado; depois da última, fica inteiro aceso
      definirFoco(maisBaixa < meio ? TODOS : null);
    }
  };

  const laco = (agora) => {
    if (!visivel) { rodando = false; fioSvg.classList.remove('ligado'); return; }
    const dt = ultimo ? Math.min((agora - ultimo) / 1000, 1 / 30) : 0;
    ultimo = agora;
    escolher();
    andarGiro(dt);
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
      if (visivel && !rodando) { rodando = true; ultimo = 0; requestAnimationFrame(laco); }
    }).observe($('.equipe-corpo', equipe));
  }

  // pra revisão (scripts de captura): onde o anel está e quais fios estão ligados
  window.__equipe = {
    estado: () => ({
      foco: foco === TODOS ? 'todos' : foco ? $('.pessoa-nome', foco).textContent.trim() : null,
      giro: +giro.toFixed(2), alvo: +giroAlvo.toFixed(2), fios: fiosDe.filter((f) => f in ligadoEm),
    }),
  };
})();

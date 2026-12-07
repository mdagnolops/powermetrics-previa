// Grupo PowerMetrics · comportamento do site (todas as páginas).
// Efeitos com referência no Kinetics (kinetics.colorion.co): Odometer Count-up, Stagger Entrance, Magnetic Button.
// Regra de movimento: fora da abertura 3D, cada seção se anima uma vez, quando aparece (data-acende).
(() => {
  'use strict';
  const raiz = document.documentElement;
  const reduzido = raiz.classList.contains('reduzido');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const reiniciar = (el, classe) => { el.classList.remove(classe); void el.offsetWidth; el.classList.add(classe); };
  const topoH = () => parseFloat(getComputedStyle(raiz).getPropertyValue('--topo-h')) || 76;
  const mouseFino = matchMedia('(hover: hover) and (pointer: fine)').matches;
  window.__siteOk = true;

  // ---------- topo: fica sólido e mostra o botão quando a abertura termina ----------
  const abertura = $('.abertura');
  const aoPassar = []; // quem precisa saber quando a página passa da abertura (o botão de conversa)
  let passouAntes = null;
  function estadoTopo() {
    const y = scrollY;
    const fim = abertura ? abertura.offsetTop + abertura.offsetHeight - innerHeight * 0.6 : 0;
    const passou = abertura ? y > fim : y > 160;
    raiz.classList.toggle('passou', passou);
    raiz.classList.toggle('topo-solido', abertura ? y > fim : y > 10);
    if (passou !== passouAntes) { passouAntes = passou; aoPassar.forEach((f) => f()); }
  }
  addEventListener('scroll', estadoTopo, { passive: true });
  addEventListener('resize', estadoTopo);
  estadoTopo();

  // submenu "Frentes": abre no hover (CSS), no clique e no teclado
  const sub = $('.tem-sub');
  if (sub) {
    const botao = $('[data-sub]', sub);
    const abrir = (sim) => { sub.classList.toggle('aberto', sim); botao.setAttribute('aria-expanded', String(sim)); };
    botao.addEventListener('click', () => abrir(!sub.classList.contains('aberto')));
    sub.addEventListener('mouseleave', () => abrir(false));
    sub.addEventListener('focusout', (e) => { if (!sub.contains(e.relatedTarget)) abrir(false); });
    $$('a', sub).forEach((a) => a.addEventListener('click', () => abrir(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && sub.classList.contains('aberto')) { abrir(false); botao.focus(); } });
  }

  // menu do celular
  const menuBotao = $('[data-menu]');
  const menu = $('#menu-celular');
  if (menuBotao && menu) {
    const abrirMenu = (sim) => {
      menu.hidden = !sim;
      raiz.classList.toggle('menu-aberto', sim);
      // com o menu aberto, o que fica por trás sai do caminho do teclado e do leitor de tela
      $$('main, .rodape, .whats-flutua, .aviso-cookies, .pular-conteudo').forEach((el) => { el.inert = sim; });
      menuBotao.setAttribute('aria-expanded', String(sim));
      menuBotao.setAttribute('aria-label', sim ? 'Fechar menu' : 'Abrir menu');
    };
    menuBotao.addEventListener('click', () => abrirMenu(menu.hidden));
    $$('a', menu).forEach((a) => a.addEventListener('click', () => abrirMenu(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { abrirMenu(false); menuBotao.focus(); } });
    matchMedia('(min-width: 1024px)').addEventListener('change', (m) => { if (m.matches) abrirMenu(false); });
  }

  // ---------- botão flutuante de conversa: some quando ia cobrir alguma coisa ----------
  // A área do botão, com uma folga, vira a janela de um IntersectionObserver: quando algum conteúdo passa por ela
  // (texto, link, botão, foto, vídeo, desenho), o botão sai; com a área livre de novo, ele volta. No celular a coluna
  // de texto ocupa a largura toda: ali só contam link, botão, título, foto, vídeo e desenho, senão o botão ficaria
  // escondido quase o tempo todo (o texto corrido passa por baixo dele).
  const whats = $('[data-whats-flutua]');
  if (whats) {
    const rotulo = $('.whats-rotulo', whats);
    const SEMPRE = 'a, button, [role="tab"], input, select, textarea, label, img, video, iframe, canvas, svg, h1, h2, h3, h4, [data-protege]';
    const TEXTO = 'p, li, dt, dd, blockquote, figcaption, small, time, .selo, .rodape-base > span, .rodape-contato > span';
    const cobertos = new Set();
    let io = null, volta = 0, chave = '';
    const decidir = () => {
      clearTimeout(volta);
      if (cobertos.size) whats.classList.add('escondido');
      else volta = setTimeout(() => whats.classList.remove('escondido'), 260);
    };
    const montar = () => {
      const estreita = innerWidth < 760;
      const aberto = document.body.classList.contains('pagina-inicio') && !raiz.classList.contains('passou');
      const cs = getComputedStyle(whats);
      const lado = whats.offsetHeight || 56;
      const largura = aberto ? lado + rotulo.scrollWidth + 16 : lado; // aberto, o texto cresce pra esquerda
      const W = document.documentElement.clientWidth, H = innerHeight, folga = 10;
      const x1 = W - parseFloat(cs.right) + folga, x0 = x1 - largura - 2 * folga;
      const y1 = H - parseFloat(cs.bottom) + folga, y0 = y1 - lado - 2 * folga;
      const nova = [estreita, Math.round(x0), Math.round(x1), Math.round(y0), Math.round(y1)].join('|');
      if (nova === chave) return;
      chave = nova;
      io?.disconnect();
      cobertos.clear();
      const px = (v) => `${-Math.max(0, Math.round(v))}px`;
      io = new IntersectionObserver((entradas) => {
        for (const e of entradas) e.isIntersecting ? cobertos.add(e.target) : cobertos.delete(e.target);
        decidir();
      }, { rootMargin: `${px(y0)} ${px(W - x1)} ${px(H - y1)} ${px(x0)}` });
      // a abertura da home é desenhada com o canto livre pro botão; topo e menu ficam por cima de tudo; o aviso de
      // cookies tem regra própria (no celular, o botão sai enquanto ele está aberto)
      for (const el of $$(estreita ? SEMPRE : `${SEMPRE}, ${TEXTO}`)) {
        if (!whats.contains(el) && !el.closest('.abertura, .topo, .menu-celular, .pular-conteudo, .aviso-cookies')) io.observe(el);
      }
    };
    let tMontar = 0;
    const remontar = () => { clearTimeout(tMontar); tMontar = setTimeout(montar, 120); };
    addEventListener('resize', remontar);
    aoPassar.push(remontar);
    document.fonts?.ready.then(remontar);
    montar();
  }

  // ---------- aviso de cookies (LGPD): o pixel da Meta só carrega com o "Aceitar" ----------
  // A escolha fica no navegador por 6 meses (window.pmCookies, em partes/cabeca.html). Na home, o aviso chega junto com
  // a frase do hero (ou na primeira rolagem), pra não cortar a abertura. "Preferências de cookies", no rodapé, reabre o
  // aviso; recusar depois de aceitar desliga o pixel na hora e apaga os cookies da Meta.
  const aviso = $('[data-cookies]');
  if (aviso && window.pmCookies) {
    const cookies = window.pmCookies;
    let quemAbriu = null, tFechar = 0;
    const descrever = (c) => c
      ? `Agora: cookies de anúncio ${c.escolha === 'aceitou' ? 'aceitos' : 'recusados'} em ${new Date(c.em).toLocaleDateString('pt-BR')}.`
      : 'Você ainda não respondeu ao aviso de cookies.';
    const mostrarEstado = () => {
      const c = cookies.ler();
      $$('[data-cookies-estado]').forEach((el) => {
        el.textContent = descrever(c);
        if (aviso.contains(el)) el.hidden = !c; // no aviso, só quando ele foi reaberto
      });
    };
    const apagarCookiesMeta = () => { // a Meta grava no domínio principal: tenta em cada nível do endereço
      const partes = location.hostname.split('.');
      for (const nome of ['_fbp', '_fbc']) {
        document.cookie = `${nome}=; Max-Age=0; path=/`;
        for (let i = 0; i < partes.length - 1; i++) document.cookie = `${nome}=; Max-Age=0; path=/; domain=.${partes.slice(i).join('.')}`;
      }
    };
    const abrir = (pelaPessoa) => {
      clearTimeout(tFechar);
      mostrarEstado();
      aviso.hidden = false;
      raiz.classList.add('cookies-aberto');
      requestAnimationFrame(() => requestAnimationFrame(() => aviso.classList.add('aberto')));
      if (pelaPessoa) { quemAbriu = document.activeElement; aviso.focus({ preventScroll: true }); }
    };
    const fechar = () => {
      aviso.classList.remove('aberto');
      raiz.classList.remove('cookies-aberto');
      tFechar = setTimeout(() => { aviso.hidden = true; }, reduzido ? 0 : 360);
      if (quemAbriu && aviso.contains(document.activeElement)) quemAbriu.focus({ preventScroll: true });
      quemAbriu = null;
    };
    aviso.addEventListener('click', (e) => {
      const botao = e.target.closest('[data-cookies-escolha]');
      if (!botao) return;
      const escolha = botao.dataset.cookiesEscolha;
      cookies.gravar(escolha);
      if (escolha === 'aceitou') {
        if (typeof window.fbq === 'function') window.fbq('consent', 'grant');
        else window.pmPixel?.();
      } else {
        if (typeof window.fbq === 'function') window.fbq('consent', 'revoke');
        apagarCookiesMeta();
      }
      mostrarEstado();
      fechar();
    });
    // reaberto (já existe escolha), o Esc fecha sem mudar nada
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !aviso.hidden && cookies.ler()) fechar(); });
    $$('[data-cookies-abrir]').forEach((b) => b.addEventListener('click', () => abrir(true)));
    mostrarEstado();

    if (!cookies.ler() && !new URLSearchParams(location.search).has('revisar')) {
      const naHome = document.body.classList.contains('pagina-inicio');
      const pronto = () => !naHome || reduzido || ['hero-on', 'passou', 'sem-3d'].some((c) => raiz.classList.contains(c));
      if (pronto()) abrir(false);
      else {
        let tReserva = 0;
        const vigia = new MutationObserver(() => {
          if (!pronto()) return;
          vigia.disconnect(); clearTimeout(tReserva); abrir(false);
        });
        vigia.observe(raiz, { attributes: true, attributeFilter: ['class'] });
        tReserva = setTimeout(() => { vigia.disconnect(); if (aviso.hidden && !cookies.ler()) abrir(false); }, 14000);
      }
    }
  }

  // ---------- conversa no WhatsApp vira o evento "Contact" do pixel (que só existe com os cookies aceitos) ----------
  // Os links de WhatsApp abrem em outra aba (montar.py): a página continua aberta e o evento termina de sair.
  const ORIGENS = [['[data-whats-flutua]', 'botão flutuante'], ['.topo', 'topo'], ['.menu-celular', 'menu do celular'],
    ['.rodape', 'rodapé'], ['[data-frentes]', 'frentes'], ['.perguntas', 'perguntas'], ['.cta-final', 'chamada final'],
    ['.artigo-cta', 'fim do artigo']];
  let ultimoContato = -1e9;
  const contato = (e) => {
    if (e.type === 'auxclick' && e.button !== 1) return; // botão do meio abre em outra aba: também conta
    const a = e.target.closest?.('a[href*="wa.me/"], a[href*="api.whatsapp.com/"]');
    if (!a || typeof window.fbq !== 'function' || performance.now() - ultimoContato < 1500) return;
    ultimoContato = performance.now();
    const onde = ORIGENS.find(([s]) => a.closest(s))?.[1] || 'página';
    const texto = a.textContent.replace(/\s+/g, ' ').replace(/[→]/g, '').trim();
    window.fbq('track', 'Contact', { content_name: `${onde}: ${texto}`.slice(0, 80), content_category: 'WhatsApp' });
  };
  document.addEventListener('click', contato);
  document.addEventListener('auxclick', contato);

  // ---------- entrada ao rolar (Kinetics · Stagger Entrance) ----------
  $$('[data-revelar-grupo]').forEach((grupo) => {
    $$(':scope > [data-revelar]', grupo).forEach((el, i) => el.style.setProperty('--i', String(i % 6)));
  });
  const ioRevelar = new IntersectionObserver((entradas) => {
    for (const e of entradas) if (e.isIntersecting) { e.target.classList.add('visivel'); ioRevelar.unobserve(e.target); }
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.01 });
  $$('[data-revelar]').forEach((el) => ioRevelar.observe(el));

  // ---------- seções que acendem uma vez quando aparecem (roda, manifesto, história, chamada final) ----------
  const ioAcende = new IntersectionObserver((entradas) => {
    for (const e of entradas) if (e.isIntersecting) { e.target.classList.add('acesa'); ioAcende.unobserve(e.target); }
  }, { threshold: 0.4 });
  $$('[data-acende]').forEach((el) => (reduzido ? el.classList.add('acesa') : ioAcende.observe(el)));

  // ---------- números (Kinetics · Odometer Count-up) ----------
  const ioContar = new IntersectionObserver((entradas) => {
    for (const e of entradas) {
      if (!e.isIntersecting) continue;
      ioContar.unobserve(e.target);
      const el = e.target, alvo = Number(el.dataset.contar);
      if (reduzido) { el.textContent = String(alvo); continue; }
      const t0 = performance.now();
      const passo = (t) => {
        const p = clamp((t - t0) / 1400, 0, 1);
        el.textContent = String(Math.round(alvo * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(passo);
      };
      requestAnimationFrame(passo);
    }
  }, { threshold: 0.6 });
  $$('[data-contar]').forEach((el) => {
    el.style.minWidth = `${el.dataset.contar.length}ch`;
    if (!reduzido) el.textContent = '0';
    ioContar.observe(el);
  });

  // ---------- frentes: o anel de cinco arcos em volta da "sua empresa". Escolher um arco (mouse parado em cima, clique,
  // toque ou setas do teclado) acende o arco, troca a tela do meio no lugar (a nova acende por cima da velha) e o texto
  // do lado. Quando o anel aparece, as frentes passam sozinhas uma vez (01 a 05 e volta pra 01) e param; escolher uma
  // frente para a volta, e o botão do meio pausa e continua. Com o mouse no anel ou o foco do teclado na seção, o tempo espera.
  const frentesSec = $('section[data-frentes]'); // só a seção: na equipe, cada pessoa também tem data-frentes
  let escolherFrente = () => {};
  if (frentesSec) {
    const anel = $('.anel-frentes', frentesSec);
    const abas = $$('[role="tab"]', anel);
    const paineis = abas.map((b) => document.getElementById(b.getAttribute('aria-controls')));
    const telas = $$('.anel-tela img', anel);
    const blocos = $$('.anel-bloco', anel);
    const botao = $('.tempo-botao', anel);
    let atual = -1, automatico = !reduzido, emVista = false, porMouse = false, porFoco = false, pairar = 0;
    const reiniciarTempo = () => {
      const t = abas[atual] && $('.arco-tempo', abas[atual]);
      if (!t) return;
      t.style.animation = 'none'; void t.getBoundingClientRect(); t.style.animation = '';
    };
    const estado = () => {
      anel.classList.toggle('rodando', automatico && emVista);
      anel.classList.toggle('segura', porMouse || porFoco);
      botao.setAttribute('aria-pressed', String(!automatico));
    };
    const selecionar = (i, focar = false) => {
      i = (i + abas.length) % abas.length;
      if (focar) abas[i].focus();
      if (i === atual) return;
      const anima = !reduzido && atual >= 0, antes = atual;
      atual = i;
      abas.forEach((b, j) => {
        const sel = j === i;
        b.setAttribute('aria-selected', String(sel));
        b.setAttribute('tabindex', sel ? '0' : '-1');
        paineis[j].hidden = !sel;
      });
      blocos.forEach((t) => t.classList.toggle('aceso', t.dataset.frentes.split(' ').includes(String(i))));
      // a velha fica embaixo até a nova terminar de acender por cima
      telas.forEach((img, j) => {
        img.classList.remove('entra');
        img.classList.toggle('saindo', anima && j === antes);
        img.classList.toggle('ativa', j === i);
      });
      if (anima) { reiniciar(telas[i], 'entra'); reiniciar(paineis[i], 'entra'); }
    };
    const avancar = () => {
      if (atual === abas.length - 1) automatico = false; // uma volta só: termina de novo na primeira frente
      selecionar(atual + 1);
      estado();
    };
    const escolher = (i, focar) => { clearTimeout(pairar); automatico = false; estado(); selecionar(i, focar); };
    escolherFrente = escolher;
    abas.forEach((b, i) => {
      b.addEventListener('click', () => escolher(i));
      // com mouse, parar em cima de um arco já escolhe; a espera curta evita trocar só de passagem
      b.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse' || i === atual) return;
        clearTimeout(pairar);
        pairar = setTimeout(() => escolher(i), 220);
      });
      b.addEventListener('pointerleave', () => clearTimeout(pairar));
    });
    anel.addEventListener('keydown', (e) => {
      if (!e.target.matches('[role="tab"]')) return;
      const mapa = { ArrowRight: atual + 1, ArrowDown: atual + 1, ArrowLeft: atual - 1, ArrowUp: atual - 1, Home: 0, End: abas.length - 1 };
      if (e.key in mapa) { e.preventDefault(); escolher(mapa[e.key], true); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); escolher(abas.indexOf(e.target)); }
    });
    botao.addEventListener('click', () => { automatico = !automatico; reiniciarTempo(); estado(); });
    anel.addEventListener('animationend', (e) => {
      if (e.animationName === 'arco-tempo' && automatico && emVista) avancar();
      if (e.animationName === 'tela-acende') telas.forEach((img) => img.classList.remove('saindo'));
    });
    anel.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { porMouse = true; estado(); } });
    anel.addEventListener('pointerleave', () => { porMouse = false; estado(); });
    // o foco no botão de pausa não segura o tempo: senão o "continuar" só valeria depois de sair dele
    frentesSec.addEventListener('focusin', (e) => { porFoco = e.target !== botao && e.target.matches(':focus-visible'); estado(); });
    frentesSec.addEventListener('focusout', (e) => { if (!frentesSec.contains(e.relatedTarget)) { porFoco = false; estado(); } });
    selecionar(0);
    new IntersectionObserver(([e]) => {
      const antes = emVista;
      emVista = e.isIntersecting;
      if (emVista && !antes) reiniciarTempo();
      estado();
    }, { threshold: 0.5 }).observe(anel);
    estado();
  }

  // ---------- o ciclo: uma fileira de gente em contraluz, apagada à esquerda (quem ainda não conhece a empresa) e acesa
  // à direita (quem já indica). Em cima, a seta vai de Atrair a Encantar; embaixo, outra volta com a frase. O desenho ocupa
  // a largura da tela e as setas começam e terminam na borda do conteúdo: são refeitas quando a largura muda.
  // No celular a fila é mais curta, pra caber inteira.
  const ciclo = $('section.ciclo');
  if (ciclo) {
    const NS = 'http://www.w3.org/2000/svg';
    const fila = $('.ciclo-fileira svg', ciclo), volta = $('.ciclo-volta svg', ciclo), conteudo = $('.conteiner', ciclo);
    const estreito = matchMedia('(max-width: 759px)');
    const A = 300, BASE = 294, FRASE = 'O CLIENTE BEM ATENDIDO VOLTA E TRAZ OUTRO';
    let L = 1536, setas = [];
    const el = (tag, at, pai) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); pai.appendChild(e); return e; };
    const grad = (pai, id, at, paradas, tipo = 'linearGradient') => {
      const g = el(tipo, { id, ...at }, pai);
      paradas.forEach(([o, c, op]) => el('stop', { offset: o, 'stop-color': c, 'stop-opacity': op }, g));
    };
    // borda do conteúdo em coordenadas do desenho (que ocupa a tela toda e é cortado nos lados ou em cima).
    // Mede pela caixa sem transformação (o desenho é centrado no pai), pra não errar se a entrada estiver no meio.
    const bordas = (svg, largura, altura) => {
      const p = svg.parentElement.getBoundingClientRect(), c = conteudo.getBoundingClientRect();
      const lw = svg.clientWidth || p.width, lh = svg.clientHeight || p.height, esq = p.left + (p.width - lw) / 2;
      const s = Math.max(lw / largura, lh / altura), dx = (lw - largura * s) / 2;
      return [(c.left - esq - dx) / s, (c.right - esq - dx) / s];
    };
    // ponta de seta em V em (x, y), apontando no sentido (vx, vy)
    const ponta = (x, y, vx, vy, t = 12) => {
      const n = Math.hypot(vx, vy), ux = vx / n, uy = vy / n, a = 0.5;
      const lado = (k) => [x - t * (ux * Math.cos(a) - k * uy * Math.sin(a)), y - t * (uy * Math.cos(a) + k * ux * Math.sin(a))];
      const [ax, ay] = lado(1), [bx, by] = lado(-1);
      return `M${ax.toFixed(1)} ${ay.toFixed(1)}L${x.toFixed(1)} ${y.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`;
    };
    const desenharFila = () => {
      L = estreito.matches ? 768 : 1536;
      fila.setAttribute('viewBox', `0 0 ${L} ${A}`);
      fila.replaceChildren();
      let semente = 11;
      const rnd = () => { semente = (semente * 16807) % 2147483647; return (semente - 1) / 2147483646; };
      const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
      const mistura = (c1, c2, t) => c1.map((v, i) => Math.round(v + (c2[i] - v) * t));
      const defs = el('defs', {}, fila);
      grad(defs, 'ciclo-sombra', { x1: 0, y1: 0, x2: 0, y2: 1 }, [[0, '#0C0D0F', 1], [1, '#15161A', 1]]);
      grad(defs, 'ciclo-chao', { x1: 0, y1: BASE - 96, x2: 0, y2: BASE - 4, gradientUnits: 'userSpaceOnUse' }, [[0, '#121316', 0], [1, '#121316', 1]]);
      grad(defs, 'ciclo-ida-g', { x1: 0, y1: 0, x2: 1, y2: 0 }, [[0, '#868C98', 0.3], [0.5, '#F58434', 0.62], [1, '#FFB36B', 1]]);
      [['ciclo-g1', '#868C98', .10], ['ciclo-g2', '#F58434', .30], ['ciclo-g3', '#FFB36B', .72]].forEach(([id, c, op]) =>
        grad(defs, id, {}, [[0, c, op], [0.5, c, op * 0.45], [1, c, 0]], 'radialGradient'));
      // bordô só como profundidade, atrás de quem já é cliente
      grad(defs, 'ciclo-bordo', {}, [[0, '#7A1A33', .34], [0.6, '#5C0F22', .14], [1, '#5C0F22', 0]], 'radialGradient');
      const k = L / 1536;
      el('ellipse', { cx: L * 0.78, cy: 220, rx: 560 * k, ry: 170, fill: 'url(#ciclo-bordo)' }, fila);
      // brilho atrás da fileira: quase nada à esquerda, quente no meio, forte à direita
      el('ellipse', { cx: L * 0.16, cy: 180, rx: 360 * k, ry: 150, fill: 'url(#ciclo-g1)' }, fila);
      el('ellipse', { cx: L * 0.52, cy: 184, rx: 420 * k, ry: 160, fill: 'url(#ciclo-g2)' }, fila);
      el('ellipse', { cx: L * 0.86, cy: 180, rx: 380 * k, ry: 170, fill: 'url(#ciclo-g3)' }, fila);
      // duas fileiras de bustos, a de trás menor; cabeça, pescoço e ombros num contorno só, com luz por trás
      const busto = (rx, ry) => {
        const yj = (-20 + ry * Math.sqrt(1 - (4.2 / rx) ** 2)).toFixed(2);
        return `M4.2 ${yj}A${rx} ${ry} 0 1 0-4.2 ${yj}C-4.3-6.2-4.8-4.2-6.5-3.2C-13-.5-24 2.5-28 10C-31 16-32 26-32 60H32C32 26 31 16 28 10C24 2.5 13-.5 6.5-3.2C4.8-4.2 4.3-6.2 4.2 ${yj}Z`;
      };
      const cabelo = (rx) => `M${-rx * 1.04}-21C${-rx * 1.22}-6 ${-rx * 1.3} 3 ${-rx * 1.5} 9H${rx * 1.5}C${rx * 1.3} 3 ${rx * 1.22}-6 ${rx * 1.04}-21Z`;
      const pessoas = [];
      for (let x = 30; x < L; x += 92) pessoas.push({ x: x + (rnd() - 0.5) * 22, esc: 1.32 + rnd() * 0.16, chao: BASE - 24, fila: 0 });
      for (let x = -20; x < L + 60; x += 112) pessoas.push({ x: x + 56 + (rnd() - 0.5) * 26, esc: 1.78 + rnd() * 0.26, chao: BASE, fila: 1 });
      const corte = el('clipPath', { id: 'ciclo-corte' }, defs);
      el('rect', { x: -100, y: 0, width: L + 200, height: BASE }, corte);
      const grupo = el('g', { 'clip-path': 'url(#ciclo-corte)' }, fila);
      for (const p of pessoas) {
        const t = p.x / L, luz = suave(0.04, 0.98, t);
        const [cr, cg, cb] = mistura([110, 116, 128], [255, 179, 107], suave(0.22, 0.9, t));
        const op = (0.18 + 0.8 * luz) * (p.fila ? 1 : 0.72);
        const rx = 9.6 + rnd() * 1.9, ry = 11.6 + rnd() * 1.8, longo = rnd() < 0.34;
        const formas = (longo ? `<path d="${cabelo(rx)}"/>` : '') + `<path d="${busto(rx, ry)}"/>`;
        const g = el('g', { transform: `translate(${p.x.toFixed(1)} ${(p.chao - 34 * p.esc).toFixed(1)}) scale(${p.esc.toFixed(3)})` }, grupo);
        const borda = el('g', { class: 'ciclo-borda', style: `--t:${clamp(t, 0, 1).toFixed(3)}`, fill: 'none', stroke: `rgb(${cr},${cg},${cb})`,
          'stroke-opacity': op.toFixed(2), 'stroke-width': ((1.6 + 1.6 * luz) / p.esc).toFixed(2), 'stroke-linejoin': 'round' }, g);
        borda.innerHTML = formas;
        el('g', { fill: 'url(#ciclo-sombra)' }, g).innerHTML = formas;
      }
      // o chão cobre a base das pessoas e o brilho que passaria da fileira
      el('rect', { x: 0, y: BASE - 96, width: L, height: 240, fill: 'url(#ciclo-chao)' }, fila);
    };
    const desenharSetas = () => {
      setas.forEach((e) => e.remove());
      setas = [];
      // em cima: de Atrair a Encantar, esquentando no caminho
      {
        const [x0, x1] = bordas(fila, L, A), w = x1 - x0, y = 116, sobe = 34;
        const d = `M${(x0 + 4).toFixed(1)} ${y} C ${(x0 + w * 0.3).toFixed(1)} ${y - sobe}, ${(x0 + w * 0.7).toFixed(1)} ${y - sobe}, ${(x1 - 2).toFixed(1)} ${y}`;
        const g = el('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, fila);
        el('path', { class: 'ciclo-ida', d, pathLength: 1, stroke: 'url(#ciclo-ida-g)', 'stroke-width': 10, opacity: 0.16, style: 'filter: blur(4px)' }, g);
        el('path', { class: 'ciclo-ida', d, pathLength: 1, stroke: 'url(#ciclo-ida-g)', 'stroke-width': 2.4 }, g);
        el('path', { class: 'ciclo-ponta', d: ponta(x1 - 2, y, w * 0.3, sobe), stroke: '#FFB36B', 'stroke-width': 2.4 }, g);
        setas.push(g);
      }
      // embaixo: de Encantar volta pra Atrair, com a frase no meio (no celular, a frase vai embaixo da linha)
      {
        const largura = 1536, altura = estreito.matches ? 54 : 40;
        volta.setAttribute('viewBox', `0 0 ${largura} ${altura}`);
        const [x0, x1] = bordas(volta, largura, altura), w = x1 - x0, y = 12, desce = estreito.matches ? 10 : 18;
        const g = el('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, volta);
        const defs = el('defs', {}, g);
        grad(defs, 'ciclo-volta-g', { x1: 1, y1: 0, x2: 0, y2: 0 }, [[0, '#FFB36B', 0.95], [0.5, '#F58434', 0.7], [1, '#F58434', 0.5]]);
        const linha = el('path', { d: `M${(x1 - 4).toFixed(1)} ${y} C ${(x0 + w * 0.7).toFixed(1)} ${y + desce}, ${(x0 + w * 0.3).toFixed(1)} ${y + desce}, ${(x0 + 2).toFixed(1)} ${y}`,
          stroke: 'url(#ciclo-volta-g)', 'stroke-width': 2.4 }, g);
        el('path', { d: ponta(x0 + 2, y, -w * 0.3, -desce), stroke: '#F58434', 'stroke-opacity': 0.7, 'stroke-width': 2.4 }, g);
        const t = el('text', { fill: '#FFD3AE', 'font-family': 'IBM Plex Mono, monospace', 'font-size': estreito.matches ? 9.5 : 10.5,
          'letter-spacing': estreito.matches ? 1.1 : 2.2 }, g);
        if (estreito.matches) {
          Object.entries({ x: (x0 + x1) / 2, y: y + desce + 22, 'text-anchor': 'middle' }).forEach(([a, v]) => t.setAttribute(a, v));
          t.textContent = FRASE;
        } else {
          el('path', { id: 'ciclo-volta-texto', d: `M${(x0 + 2).toFixed(1)} ${y} C ${(x0 + w * 0.3).toFixed(1)} ${y + desce}, ${(x0 + w * 0.7).toFixed(1)} ${y + desce}, ${(x1 - 4).toFixed(1)} ${y}` }, defs);
          t.setAttribute('dominant-baseline', 'central');
          el('textPath', { href: '#ciclo-volta-texto', startOffset: '50%', 'text-anchor': 'middle' }, t).textContent = FRASE;
          // a linha abre um vão do tamanho da frase
          const P = linha.getTotalLength(), vao = t.getComputedTextLength() + 44;
          linha.setAttribute('stroke-dasharray', `${((P - vao) / 2).toFixed(1)} ${vao.toFixed(1)} ${P.toFixed(1)}`);
        }
        setas.push(g);
      }
    };
    desenharFila();
    desenharSetas();
    document.fonts.ready.then(desenharSetas);
    estreito.addEventListener('change', () => { desenharFila(); desenharSetas(); });
    let largura = innerWidth, espera = 0;
    addEventListener('resize', () => {
      if (innerWidth === largura) return;
      largura = innerWidth;
      clearTimeout(espera);
      espera = setTimeout(desenharSetas, 120);
    });
  }

  // ---------- vídeo do caso: o botão da marca dá o play; os controles nativos aparecem depois ----------
  $$('[data-video]').forEach((fig) => {
    const video = $('video', fig), botao = $('.video-play', fig);
    if (!video || !botao) return;
    video.controls = false;
    botao.addEventListener('click', () => {
      fig.classList.add('tocando');
      video.controls = true;
      video.play().catch(() => {});
      video.focus({ preventScroll: true });
    });
  });

  // ---------- perguntas: vira uma conversa ----------
  const conversa = $('[data-conversa]');
  if (conversa) {
    const msgs = $('.conversa-msgs', conversa);
    const itens = $$('.faq-item', conversa).map((it) => ({ p: $('dt', it).textContent.trim(), r: $('dd', it).textContent.trim() }));
    const opcoes = $('[data-opcoes]', conversa) || Object.assign(document.createElement('div'), { className: 'conversa-opcoes' });
    let ocupado = false;
    const rolar = () => msgs.scrollTo({ top: msgs.scrollHeight, behavior: reduzido ? 'instant' : 'smooth' });
    const bolha = (texto, quem) => {
      const p = document.createElement('p');
      p.className = `msg ${quem}`;
      p.textContent = texto;
      msgs.append(p);
      rolar();
    };
    const perguntar = async (i) => {
      if (ocupado) return;
      ocupado = true;
      botoes[i].classList.add('feita');
      bolha(itens[i].p, 'eu');
      await espera(reduzido ? 0 : 320);
      const digitando = document.createElement('p');
      digitando.className = 'msg digitando';
      digitando.setAttribute('aria-label', 'digitando');
      digitando.innerHTML = '<i></i><i></i><i></i>';
      msgs.append(digitando);
      rolar();
      await espera(reduzido ? 0 : 850);
      digitando.remove();
      bolha(itens[i].r, 'pm');
      ocupado = false;
    };
    const botoes = itens.map((it, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opcao';
      b.textContent = it.p;
      b.addEventListener('click', () => perguntar(i));
      opcoes.append(b);
      return b;
    });
    if (!opcoes.isConnected) $('.conversa-janela', conversa).after(opcoes);
    conversa.classList.add('pronta');
    const ioConversa = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      ioConversa.disconnect();
      bolha('Oi! Essas são as perguntas que mais chegam pra gente. Toca numa delas.', 'pm');
      await espera(reduzido ? 0 : 900);
      perguntar(0);
    }, { threshold: 0.35 });
    ioConversa.observe(conversa);
  }

  // ---------- filtros do blog ----------
  const filtros = $$('.filtro');
  if (filtros.length) {
    const itens = $$('.blog-lista [data-frente]');
    filtros.forEach((f) => f.addEventListener('click', () => {
      filtros.forEach((o) => o.setAttribute('aria-pressed', String(o === f)));
      const v = f.dataset.filtro;
      itens.forEach((c) => { c.hidden = v !== 'todos' && c.dataset.frente !== v; });
    }));
  }

  // ---------- botões com ímã (Kinetics · Magnetic Button) ----------
  if (!reduzido && mouseFino) {
    $$('.ima').forEach((zona) => {
      const botao = $('.btn', zona);
      zona.addEventListener('mousemove', (e) => {
        const r = zona.getBoundingClientRect();
        botao.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * 0.3).toFixed(1)}px, ${((e.clientY - r.top - r.height / 2) * 0.3).toFixed(1)}px)`;
      });
      zona.addEventListener('mouseleave', () => { botao.style.transform = ''; });
    });
  }

  // ---------- âncoras: rolagem com desconto do topo; #frente-0N abre a frente ----------
  function irPara(alvo, suave) {
    const y = Math.max(0, alvo.getBoundingClientRect().top + scrollY - topoH() - 8);
    const longe = Math.abs(y - scrollY) > innerHeight * 2.5;
    scrollTo({ top: y, behavior: suave && !reduzido && !longe ? 'smooth' : 'instant' });
  }
  function seguirAncora(hash, suave) {
    if (!hash || hash === '#') return false;
    const m = hash.match(/^#frente-0([1-5])$/);
    if (m && frentesSec) { escolherFrente(Number(m[1]) - 1); irPara(frentesSec, suave); return true; }
    if (hash === '#inicio') { scrollTo({ top: 0, behavior: suave && !reduzido ? 'smooth' : 'instant' }); return true; }
    const alvo = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (alvo) { irPara(alvo, suave); return true; }
    return false;
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.classList.contains('pular-conteudo') || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const hash = a.getAttribute('href');
    if (seguirAncora(hash, true)) { e.preventDefault(); history.replaceState(null, '', hash); }
  });
  if (location.hash) requestAnimationFrame(() => seguirAncora(location.hash, false));
  addEventListener('hashchange', () => seguirAncora(location.hash, true));
})();

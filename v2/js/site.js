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
  function estadoTopo() {
    const y = scrollY;
    const fim = abertura ? abertura.offsetTop + abertura.offsetHeight - innerHeight * 0.6 : 0;
    raiz.classList.toggle('passou', abertura ? y > fim : y > 160);
    raiz.classList.toggle('topo-solido', abertura ? y > fim : y > 10);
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
      menuBotao.setAttribute('aria-expanded', String(sim));
      menuBotao.setAttribute('aria-label', sim ? 'Fechar menu' : 'Abrir menu');
    };
    menuBotao.addEventListener('click', () => abrirMenu(menu.hidden));
    $$('a', menu).forEach((a) => a.addEventListener('click', () => abrirMenu(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { abrirMenu(false); menuBotao.focus(); } });
    matchMedia('(min-width: 1024px)').addEventListener('change', (m) => { if (m.matches) abrirMenu(false); });
  }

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

  // ---------- frentes: um fio liga as cinco e cada uma mostra a sua tela no palco.
  // Sem ninguém mexer, a luz corre até a próxima frente e ela troca sozinha; escolher uma frente (clique ou teclado)
  // para a troca, e o botão no fim do fio pausa e continua. Com o mouse no fio ou o foco na seção, a luz espera.
  const frentesSec = $('section[data-frentes]'); // só a seção: na equipe, cada pessoa também tem data-frentes
  let escolherFrente = () => {};
  if (frentesSec) {
    const fio = $('.fio', frentesSec);
    const abas = $$('[role="tab"]', fio);
    const paineis = abas.map((b) => document.getElementById(b.getAttribute('aria-controls')));
    const blocos = $$('.fio-blocos li', frentesSec);
    const luz = $('.fio-luz', fio);
    const play = $('.fio-play', fio);
    let atual = -1, automatico = !reduzido, emVista = false;
    const reiniciarLuz = () => { luz.style.animation = 'none'; void luz.offsetWidth; luz.style.animation = ''; };
    const estado = () => {
      fio.classList.toggle('rodando', automatico && emVista);
      play.setAttribute('aria-pressed', String(!automatico));
    };
    const selecionar = (i, focar = false) => {
      i = (i + abas.length) % abas.length;
      if (focar) abas[i].focus();
      if (i === atual) return;
      atual = i;
      fio.style.setProperty('--k', String(i));
      fio.classList.toggle('no-fim', i === abas.length - 1);
      abas.forEach((b, j) => {
        const sel = j === i;
        b.setAttribute('aria-selected', String(sel));
        b.tabIndex = sel ? 0 : -1;
        b.classList.toggle('feito', j < i);
        paineis[j].hidden = !sel;
      });
      const bloco = abas[i].dataset.bloco;
      blocos.forEach((li) => li.classList.toggle('ativo', li.dataset.bloco === bloco));
      if (!reduzido) reiniciar(paineis[i], 'entra');
      reiniciarLuz();
    };
    const escolher = (i, focar) => { automatico = false; estado(); selecionar(i, focar); };
    escolherFrente = escolher;
    abas.forEach((b, i) => b.addEventListener('click', () => escolher(i)));
    fio.addEventListener('keydown', (e) => {
      if (!e.target.matches('[role="tab"]')) return;
      const mapa = { ArrowRight: atual + 1, ArrowLeft: atual - 1, Home: 0, End: abas.length - 1 };
      if (e.key in mapa) { e.preventDefault(); escolher(mapa[e.key], true); }
    });
    play.addEventListener('click', () => { automatico = !automatico; reiniciarLuz(); estado(); });
    luz.addEventListener('animationend', (e) => { if (e.animationName === 'fio-luz' && automatico && emVista) selecionar(atual + 1); });
    fio.addEventListener('mouseenter', () => fio.classList.add('segura'));
    fio.addEventListener('mouseleave', () => { if (!frentesSec.contains(document.activeElement)) fio.classList.remove('segura'); });
    frentesSec.addEventListener('focusin', () => fio.classList.add('segura'));
    frentesSec.addEventListener('focusout', (e) => { if (!frentesSec.contains(e.relatedTarget) && !fio.matches(':hover')) fio.classList.remove('segura'); });
    selecionar(0);
    new IntersectionObserver(([e]) => {
      const antes = emVista;
      emVista = e.isIntersecting;
      if (emVista && !antes) reiniciarLuz();
      estado();
    }, { threshold: 0.5 }).observe($('.frentes-palco', frentesSec));
    estado();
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

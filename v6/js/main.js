// Abertura do Grupo PowerMetrics, em três atos que andam sozinhos no alto da página (a página rola livre):
//   1. Sua empresa: um prédio de peças cinza (o cliente).
//   2. Despedaça: as peças voam, viram laranja e pousam no círculo 360° da PowerMetrics,
//      cinco arcos (as frentes) em volta do núcleo "Sua empresa".
//   3. Símbolo: o círculo sobe e monta o chevron do logo; uma faixa de luz desce por ele e, por onde passa,
//      os cubos viram uma peça só de vidro laranja (o chevron liso do logo novo). Depois o hero entra.
// As mesmas 873 peças passam pelas três formas. Tudo é função de p (de 0 a 1), que anda pelo relógio
// (ver TRECHOS); a construção inicial, as luzes e o balanço também usam o relógio direto.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOGO } from './celulas.js';

const raiz = document.documentElement;
const reduzido = raiz.classList.contains('reduzido');
const PARAMS = new URLSearchParams(location.search);
const revisando = PARAMS.has('revisar'); // modo de captura: nada anda sozinho
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const tela = $('.cena');
const secao = $('.abertura');
const palco = $('.palco');
const svg = $('.linhas');
const rotulos = $$('.frente');
const nucleoEl = $('.nucleo');
const holofote = $('.holofote');
const atosEl = $$('.ato');
const etapasEl = $$('.etapa');
const barraEl = $('.etapas-barra i');
const reguaEl = $('.etapas');
const assinaturaEsq = $('.assinatura-esq');
const assinaturaDir = $('.assinatura-dir');
const spanEsq = assinaturaEsq.firstElementChild;
const spanDir = assinaturaDir.firstElementChild;
let alturaAssinatura = 0, assinaturaVisivel = false;

// ---------- utilidades ----------
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const etapa = (p, a, b) => clamp01((p - a) / (b - a));
const suave = (t) => t * t * (3 - 2 * t);
const entraSai = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const saiCubica = (t) => 1 - Math.pow(1 - t, 3);
const lerp = (a, b, t) => a + (b - a) * t;
const amortece = (atual, alvo, lambda, dt) => lerp(atual, alvo, 1 - Math.exp(-lambda * dt));
let semente = 20261007;
const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
const angulo = (x, z) => (Math.atan2(-z, x) + Math.PI * 2) % (Math.PI * 2);

// ---------- renderizador, pós-processamento ----------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: false, powerPreference: 'high-performance' }); // o antialias é o FXAA da saída do composer
} catch (erro) {
  raiz.classList.add('sem-3d');
  throw erro;
}
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // refeita só quando alguma peça se mexe (ver quadro)

const cena = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
cena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const FOV = 28;
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);
const camAux = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);

// A cena é desenhada no alvo do composer, e o antialias do canvas não vale ali: sem nada, as beiras do vidro (e dos cubos)
// ficam serrilhadas. MSAA 4x no alvo do composer alisava, mas custava 7 a 12 ms de GPU por quadro com o vidro na tela
// (timer query num Iris Xe); o FXAA do three, numa passada a mais, uns 5 ms a 125%. Aqui a saída (tom Neutral e sRGB,
// o mesmo da OutputPass) e um FXAA leve de 9 amostras vão juntos, numa passada só, direto pra tela.
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(cena, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.45, 0.92);
composer.addPass(bloom);
const saida = new ShaderPass(new THREE.RawShaderMaterial({
  name: 'SaidaComFXAA',
  uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, passo: { value: new THREE.Vector2(1, 1) } },
  vertexShader: `precision highp float;
    uniform mat4 modelViewMatrix, projectionMatrix;
    attribute vec3 position;
    attribute vec2 uv;
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `precision highp float;
    uniform sampler2D tDiffuse;
    uniform vec2 passo;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    varying vec2 vUv;
    vec3 cor(vec2 uv) { return sRGBTransferOETF(vec4(NeutralToneMapping(texture2D(tDiffuse, uv).rgb), 1.0)).rgb; }
    void main() {
      // FXAA (Lottes), versão de 9 amostras: acha a direção da beira pelos 4 cantos e mistura ao longo dela
      const vec3 Y = vec3(0.299, 0.587, 0.114);
      vec3 m = cor(vUv);
      float lm = dot(m, Y);
      float no = dot(cor(vUv + vec2(-1.0, -1.0) * passo), Y), ne = dot(cor(vUv + vec2(1.0, -1.0) * passo), Y);
      float so = dot(cor(vUv + vec2(-1.0, 1.0) * passo), Y), se = dot(cor(vUv + vec2(1.0, 1.0) * passo), Y);
      float lmin = min(lm, min(min(no, ne), min(so, se))), lmax = max(lm, max(max(no, ne), max(so, se)));
      vec2 dir = vec2((so + se) - (no + ne), (no + so) - (ne + se));
      float reduz = max((no + ne + so + se) * (0.25 / 8.0), 1.0 / 128.0);
      dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduz), -8.0, 8.0) * passo;
      vec3 a = 0.5 * (cor(vUv - dir / 6.0) + cor(vUv + dir / 6.0));
      vec3 b = a * 0.5 + 0.25 * (cor(vUv - dir * 0.5) + cor(vUv + dir * 0.5));
      float lb = dot(b, Y);
      gl_FragColor = vec4(lb < lmin || lb > lmax ? a : b, 1.0);
    }`,
  defines: { NEUTRAL_TONE_MAPPING: '', SRGB_TRANSFER: '' },
}));
composer.addPass(saida);

// ---------- luz ----------
const luzChave = new THREE.DirectionalLight(0xfff0e0, 2.6);
luzChave.position.set(-5, 9, 6);
luzChave.castShadow = true;
luzChave.shadow.mapSize.set(2048, 2048);
Object.assign(luzChave.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
luzChave.shadow.camera.updateProjectionMatrix();
luzChave.shadow.bias = -0.0004;
luzChave.shadow.normalBias = 0.02;
const luzRecorte = new THREE.DirectionalLight(0xbfd0ff, 1.7);
luzRecorte.position.set(6, 3, -7);
// a luz de recorte é fria nos cubos e esquenta quando o vidro entra: no laranja, a beira azulada parecia geada
const RIM_FRIO = new THREE.Color(0xbfd0ff), RIM_QUENTE = new THREE.Color(0xffc49a);
cena.add(luzChave, luzChave.target, luzRecorte, new THREE.HemisphereLight(0x9aa3b5, 0x1a1208, 0.35));

// ---------- fundo (gradiente, brilho laranja e grão) ----------
const fundoMat = new THREE.ShaderMaterial({
  uniforms: {
    uRes: { value: new THREE.Vector2(1, 1) },
    uTempo: { value: 0 },
    uDia: { value: 0 },
    uFoco: { value: 0.05 },
    uNoite0: { value: new THREE.Color('#2A2D33') },
    uNoite1: { value: new THREE.Color('#101114') },
    uDia0: { value: new THREE.Color('#3A3E46') },
    uDia1: { value: new THREE.Color('#1C1D21') },
    uLaranja: { value: new THREE.Color('#F58434') },
  },
  vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.9999, 1.0); }',
  fragmentShader: `
    uniform vec2 uRes; uniform float uTempo; uniform float uDia; uniform float uFoco;
    uniform vec3 uNoite0; uniform vec3 uNoite1; uniform vec3 uDia0; uniform vec3 uDia1; uniform vec3 uLaranja;
    float ruido(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
      float d = length(p * vec2(0.8, 1.0) - vec2(0.0, -0.1));
      vec3 noite = mix(uNoite0, uNoite1, smoothstep(0.05, 1.0, d));
      vec3 dia = mix(uDia0, uDia1, smoothstep(0.0, 1.15, d));
      vec3 cor = mix(noite, dia, uDia);
      float g = exp(-pow(length(p * vec2(0.7, 1.0) - vec2(0.0, -0.28)), 2.0) * 5.0);
      cor += uLaranja * g * uFoco;
      cor *= 1.0 + (ruido(gl_FragCoord.xy + fract(uTempo * 0.37) * 911.0) - 0.5) * 0.07;
      gl_FragColor = vec4(cor, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
});
const fundo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fundoMat);
fundo.frustumCulled = false;
fundo.renderOrder = -10;
cena.add(fundo);

// ---------- piso: escurece o reflexo, grade técnica e sombra ----------
const textura = (tam, desenha) => {
  const c = document.createElement('canvas');
  c.width = c.height = tam;
  desenha(c.getContext('2d'), tam);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
};
const TAM_PISO = 26;
const pisoAlpha = textura(512, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, '#fff');
  gr.addColorStop(0.42, '#d0d0d0');
  gr.addColorStop(1, '#000');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
});
const piso = new THREE.Mesh(
  new THREE.PlaneGeometry(TAM_PISO, TAM_PISO),
  new THREE.MeshBasicMaterial({ color: 0x0e0f12, transparent: true, opacity: 0.8, alphaMap: pisoAlpha, depthWrite: false }),
);
const texGrade = textura(2048, (g, s) => {
  const celulas = TAM_PISO / 0.5;
  const passo = s / celulas;
  g.strokeStyle = 'rgba(255,255,255,0.10)';
  g.lineWidth = 2;
  for (let i = 0; i <= celulas; i++) {
    const v = Math.round(i * passo) + 0.5;
    g.beginPath(); g.moveTo(v, 0); g.lineTo(v, s); g.stroke();
    g.beginPath(); g.moveTo(0, v); g.lineTo(s, v); g.stroke();
  }
  g.globalCompositeOperation = 'destination-in';
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(0,0,0,1)');
  gr.addColorStop(0.45, 'rgba(0,0,0,0.55)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, s, s);
});
texGrade.colorSpace = THREE.SRGBColorSpace;
const grade = new THREE.Mesh(
  new THREE.PlaneGeometry(TAM_PISO, TAM_PISO),
  new THREE.MeshBasicMaterial({ map: texGrade, transparent: true, depthWrite: false }),
);
const sombra = new THREE.Mesh(new THREE.PlaneGeometry(TAM_PISO, TAM_PISO), new THREE.ShadowMaterial({ opacity: 0.42, depthWrite: false }));
sombra.receiveShadow = true;
[piso, grade, sombra].forEach((m, i) => {
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.001 * (i + 1);
  m.renderOrder = i + 1;
  cena.add(m);
});

// ---------- peças ----------
const PX = 1 / 60;                 // 60 px do logo = 1 unidade 3D
const CX = 82, CY = 156;            // centro do conjunto no logo (700x310)
const G = LOGO.passo * PX;          // passo da grade de peças
const LADO = G * 0.84;              // lado de cada cubo
const FRENTES = 5;
const R_ANEL = 2.55;
const VAO = (Math.PI * 2) / FRENTES - 0.24;
const ANG0 = Array.from({ length: FRENTES }, (_, k) => Math.PI / 2 - k * ((Math.PI * 2) / FRENTES));
const Y_SIMBOLO = (310 - CY) * PX + 0.24; // o chevron fica de pé, com os quadradinhos rentes ao piso
const Y_PONTA = -(150 - CY) * PX + Y_SIMBOLO; // altura da ponta do chevron (e do fundo do V)
const Q_ID = new THREE.Quaternion();
const EIXO_Y = new THREE.Vector3(0, 1, 0);

// Prédio escalonado: base, corpo, torre, coroa e antena, somando exatamente as 861 células do chevron.
const BLOCOS = [[11, 7, 4, 0], [9, 5, 5, 4], [6, 4, 13, 9], [4, 3, 1, 22], [1, 1, 4, 23]];
const ANDARES = 27;
const vagasPredio = [];
for (const [nx, nz, ny, y0] of BLOCOS) {
  for (let iy = 0; iy < ny; iy++) for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const x = (ix - (nx - 1) / 2) * G, z = (iz - (nz - 1) / 2) * G;
    const andar = y0 + iy;
    const borda = ix === 0 || ix === nx - 1 || iz === 0 || iz === nz - 1;
    vagasPredio.push({ pos: new THREE.Vector3(x, andar * G + G / 2, z), borda, andar, ang: angulo(x, z) });
  }
}

// Anel: cada frente vira um arco de 4 fileiras e 3 camadas, na mesma ordem em que as células correm no chevron.
const FILEIRAS = 4;
const vagaAnel = new Map();
const celulasFrente = Array.from({ length: FRENTES }, () => []);
LOGO.celulas.forEach((c) => celulasFrente[c.k].push(c));
celulasFrente.forEach((lista, k) => {
  const ordem = [...lista].sort((a, b) => a.t - b.t);
  const colunas = Math.ceil(ordem.length / FILEIRAS);
  for (let col = 0; col < colunas; col++) {
    ordem.slice(col * FILEIRAS, (col + 1) * FILEIRAS)
      .sort((a, b) => a.u - b.u)
      .forEach((c, fila) => vagaAnel.set(c, {
        ang: ANG0[k] + (0.5 - (col + 0.5) / colunas) * VAO,
        raio: R_ANEL + (fila - (FILEIRAS - 1) / 2) * G * 1.1,
      }));
  }
});

const eixoAleatorio = () => new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
const pecas = [];
for (const c of LOGO.celulas) {
  const vaga = vagaAnel.get(c);
  for (const camada of [-1, 0, 1]) {
    pecas.push({
      bit: false, k: c.k, t: c.t, camada,
      ang: vaga.ang, raio: vaga.raio, yAnel: (camada + 1) * G * 1.06 + G / 2,
      simbolo: new THREE.Vector3((c.x - CX) * PX, -(c.y - CY) * PX + Y_SIMBOLO, camada * G),
    });
  }
}
// Cada peça do prédio voa para a vaga do anel no mesmo ângulo: a explosão sai para todos os lados.
{
  const porAngulo = (a, b) => ((a.ang + Math.PI * 2) % (Math.PI * 2)) - ((b.ang + Math.PI * 2) % (Math.PI * 2));
  const ordemPecas = [...pecas].sort((a, b) => porAngulo(a, b) || a.camada - b.camada);
  const ordemVagas = [...vagasPredio].sort((a, b) => a.ang - b.ang || a.andar - b.andar);
  ordemPecas.forEach((pc, i) => {
    const v = ordemVagas[i];
    pc.predio = v.pos;
    pc.andar = v.andar;
    pc.janela = v.borda && v.andar < 22 && rnd() < (v.andar % 5 === 2 ? 0.62 : 0.2) ? 0.45 + rnd() * 0.35 : 0;
    pc.farol = v.andar === ANDARES - 1;
  });
}
// Os quadradinhos soltos do logo: blocos na praça do prédio, núcleo "sua empresa" no anel, pixels do logo no fim.
LOGO.bits.forEach((b, i, todos) => {
  const fi = Math.acos(1 - (2 * (i + 0.5)) / todos.length);
  const te = Math.PI * (1 + Math.sqrt(5)) * i;
  const a = (i / todos.length) * Math.PI * 2 + 0.4;
  const r = 1.0 + rnd() * 0.3;
  const escalaLogo = (b.s * PX * 0.92) / LADO;
  const escalaPraca = Math.min(1.6, escalaLogo * 0.75);
  pecas.push({
    bit: true, k: -1, t: 1 + rnd() * 0.05, camada: 0, andar: 0,
    predio: new THREE.Vector3(Math.cos(a) * r, (escalaPraca * LADO) / 2, -Math.sin(a) * r),
    nucleo: new THREE.Vector3(Math.sin(fi) * Math.cos(te), Math.sin(fi) * Math.sin(te), Math.cos(fi)).multiplyScalar(0.3),
    simbolo: new THREE.Vector3((b.x - CX) * PX, -(b.y - CY) * PX + Y_SIMBOLO, 0),
    escalaPraca, escalaNucleo: 0.62, escalaLogo,
    janela: 0, farol: false,
  });
});
const N = pecas.length;

// Parâmetros de voo, atrasos e cores de cada peça
{
  const corPredio = new THREE.Color('#646B78');
  const corJanela = new THREE.Color('#FFD2A3');
  const corPraca = new THREE.Color('#545A66');
  const corLaranja = new THREE.Color('#F58434');
  const corNucleo = new THREE.Color('#F3F4F6');
  for (const pc of pecas) {
    pc.fase = rnd() * Math.PI * 2;
    pc.eixoQ = eixoAleatorio();
    pc.giroQ = 3 + rnd() * 4;
    pc.altQuebra = 1.3 + rnd() * 1.9;
    pc.eixoM = eixoAleatorio();
    pc.giroM = 2 + rnd() * 2.5;
    pc.altMonta = 0.5 + rnd() * 1.4;
    pc.queda = 2.6 + rnd() * 2.4;
    pc.atrasoChega = (pc.andar / ANDARES) * 0.72 + rnd() * 0.28;
    pc.atrasoQuebra = (1 - pc.andar / ANDARES) * 0.62 + rnd() * 0.38;
    pc.atrasoMonta = clamp01(pc.t) * 0.72 + rnd() * 0.28;
    if (!pc.bit) { pc.escalaPraca = pc.escalaNucleo = pc.escalaLogo = 1; }
    pc.cor0 = (pc.bit ? corPraca : pc.janela ? corJanela : corPredio).clone();
    if (!pc.bit && !pc.janela) pc.cor0.offsetHSL(0, 0, (rnd() - 0.5) * 0.06);
    if (pc.farol) pc.cor0.copy(corLaranja);
    pc.cor1 = pc.bit ? corNucleo.clone() : corLaranja.clone().offsetHSL(0, 0, pc.camada * 0.02 + (rnd() - 0.5) * 0.025);
    pc.cor2 = corLaranja.clone().offsetHSL(0, 0, pc.bit ? 0 : pc.camada * 0.02);
  }
}

// Malha instanciada com brilho por peça (janelas, varredura de luz, cometa no anel)
const geo = new RoundedBoxGeometry(LADO, LADO, LADO, 2, LADO * 0.16);
const atribBrilho = new THREE.InstancedBufferAttribute(new Float32Array(N), 1);
atribBrilho.setUsage(THREE.DynamicDrawUsage);
geo.setAttribute('aBrilho', atribBrilho);

function comBrilho(material, forca, chave) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uForca = { value: forca };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBrilho;\nvarying float vBrilho;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBrilho = aBrilho;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uForca;\nvarying float vBrilho;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vBrilho * uForca;');
  };
  material.customProgramCacheKey = () => chave;
  return material;
}

const malha = new THREE.InstancedMesh(geo, comBrilho(new THREE.MeshStandardMaterial({
  color: 0xffffff, roughness: 0.36, metalness: 0.14, envMapIntensity: 0.6,
}), 1.5, 'pecas'), N);
malha.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
malha.frustumCulled = false;
malha.castShadow = true;
malha.receiveShadow = true;
const corTmp = new THREE.Color();
pecas.forEach((pc, i) => malha.setColorAt(i, pc.cor0));
malha.instanceColor.setUsage(THREE.DynamicDrawUsage);
cena.add(malha);

// Reflexo no piso: a mesma malha espelhada, mais escura, coberta pelo piso translúcido
const espelho = new THREE.InstancedMesh(geo, comBrilho(new THREE.MeshStandardMaterial({
  color: 0x4a4a4a, roughness: 0.6, metalness: 0.0, envMapIntensity: 0.25,
}), 1.1, 'espelho'), N);
espelho.instanceMatrix = malha.instanceMatrix;
espelho.instanceColor = malha.instanceColor;
espelho.frustumCulled = false;
const grupoEspelho = new THREE.Group();
grupoEspelho.scale.y = -1;
grupoEspelho.add(espelho);
cena.add(grupoEspelho);

// ---------- símbolo de vidro ----------
// No fim, os cubos viram uma peça só: o chevron liso do logo novo do Grupo, em vidro laranja, com a espessura das
// três camadas de cubos. O desenho é o de assets/simbolo-powermetrics.svg (o "d" do path está copiado abaixo, sem
// mudar nada), posto exatamente sobre as células; os quadradinhos do logo viram cubinhos de vidro. A troca é uma
// faixa de luz que desce pelo símbolo: acima dela, o vidro; abaixo, os cubos, que encolhem quando a faixa passa.
const SIMBOLO_D = 'M 1224.273438 3244.601562 L 1290.070312 3244.613281 L 1290.070312 3281.363281 C 1344.777344 3207.273438 1395.183594 3130.128906 1451.574219 3057.710938 C 1465.5 3039.832031 1480.101562 3021.066406 1490.035156 3001.378906 C 1497.574219 2986.433594 1500.347656 2973.140625 1500.066406 2956.714844 C 1499.78125 2940.195312 1496.355469 2920.503906 1478.511719 2893.257812 C 1470.265625 2880.664062 1460.769531 2868.46875 1451.574219 2856.660156 C 1383.847656 2769.683594 1324.753906 2675.886719 1256.46875 2588.753906 C 1246.234375 2574.441406 1231.667969 2563.007812 1213.824219 2556.6875 C 1167.488281 2540.277344 1116.625 2564.535156 1100.214844 2610.871094 C 1085.558594 2652.246094 1100.492188 2675.269531 1123.335938 2706.78125 L 1241.390625 2869.65625 C 1259.746094 2894.976562 1276.382812 2923.042969 1275.617188 2955.503906 C 1275.25 2996.847656 1260.890625 3017.816406 1238.25 3049.050781 L 1142.375 3181.324219 C 1147.0625 3181.324219 1151.746094 3181.359375 1156.429688 3181.398438 L 1156.429688 3198.371094 C 1178.992188 3198.371094 1201.429688 3198.34375 1224.273438 3198.300781 Z M 1071.164062 3301.859375 L 1102.144531 3301.859375 L 1102.144531 3332.84375 L 1071.164062 3332.84375 Z M 1076.238281 3264.207031 L 1091.285156 3264.207031 L 1091.285156 3279.253906 L 1076.238281 3279.253906 Z M 1129.402344 3280.121094 L 1163.230469 3280.121094 L 1163.230469 3313.949219 L 1129.402344 3313.949219 Z M 1110.925781 3217.882812 L 1154.972656 3217.882812 L 1154.972656 3261.925781 L 1110.925781 3261.925781 Z M 1168.835938 3203.699219 L 1219.078125 3203.699219 L 1219.078125 3253.945312 L 1168.835938 3253.945312 Z M 1207.851562 3278.945312 L 1207.851562 3299.921875 L 1186.871094 3299.921875 L 1186.871094 3278.945312 Z M 1130.6875 3184.292969 L 1153.097656 3184.292969 L 1153.097656 3206.703125 L 1130.6875 3206.703125 Z M 1295.980469 3205.921875 L 1295.980469 3235.605469 L 1266.296875 3235.605469 L 1266.296875 3205.921875 Z M 1206.519531 3173.410156 L 1206.519531 3194.039062 L 1185.894531 3194.039062 L 1185.894531 3173.410156 Z M 1250.59375 3242.722656 L 1250.59375 3218.292969 L 1226.164062 3218.292969 L 1226.164062 3242.722656 Z M 1224.328125 3254.183594 L 1281.632812 3254.183594 L 1281.632812 3311.496094 L 1224.328125 3311.496094 Z M 1064.484375 3391.835938 L 1074.855469 3391.835938 L 1074.855469 3402.203125 L 1064.484375 3402.203125 Z M 1097.910156 3350.753906 L 1132.667969 3350.753906 L 1132.667969 3385.507812 L 1097.910156 3385.507812 Z M 1142.765625 3323.738281 L 1194.785156 3323.738281 L 1194.785156 3375.75 L 1142.765625 3375.75 Z M 1055.589844 3350.273438 L 1075.667969 3350.273438 L 1075.667969 3370.351562 L 1055.589844 3370.351562 Z M 1055.589844 3350.273438 ';
const SIMBOLO_CAIXA = { x: 1055.6, y: 2551.6, w: 444.5, h: 850.6 }; // viewBox do SVG
const ESPESSURA = 2 * G + LADO; // a das três camadas de cubos
const Y_TOPO = LOGO.celulas.reduce((m, c) => Math.min(m, c.y), Infinity);
const FRENTE_INICIO = -(Y_TOPO - LOGO.passo - CY) * PX + Y_SIMBOLO; // um pouco acima do topo do símbolo
const FRENTE_FIM = -0.08;                                             // um pouco abaixo do piso
// Os furos do símbolo (os quadradinhos que saíram de dentro do braço) são cortados no shader, não na malha: extrudados,
// eles ganhavam o chanfro arredondado do chevron e viravam janelinhas com moldura acesa, que pareciam defeito.
const N_FUROS = 4;
const uniFaixa = {
  uFrente: { value: FRENTE_INICIO }, uFaixa: { value: 0 },
  uFuros: { value: Array.from({ length: N_FUROS }, () => new THREE.Vector4(0, 0, 0, 0)) },
};
// O vidro só existe acima da faixa: cada ponto abaixo dela é descartado no próprio shader (altura medida na peça,
// igual no reflexo e na sombra). Plano de corte do three não serve aqui: ele muda a chave do shader, e aí a
// compilação antecipada (ver prepararShaders) não acerta. A faixa também acende o vidro logo acima do corte.
// borda: as quinas e os chanfros acendem conforme olham de lado pra câmera (como a beira de um vidro grosso);
// degrade: mais claro em cima, mais fundo embaixo, pra dar volume.
// apaga: no reflexo, quanto mais longe do piso, mais apagado (o reflexo inteiro enchia o pé da tela).
function comFaixa(material, chave, { borda = 0, degrade = 0, apaga = 0 } = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniFaixa);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vAltura;\nvarying vec2 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAltura = transformed.y;\nvLocal = transformed.xy;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uFrente;\nuniform float uFaixa;\nuniform vec4 uFuros[${N_FUROS}];\nvarying float vAltura;\nvarying vec2 vLocal;`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vAltura < uFrente) discard;
        for (int i = 0; i < ${N_FUROS}; i++) {
          vec4 f = uFuros[i];
          if (vLocal.x > f.x && vLocal.x < f.z && vLocal.y > f.y && vLocal.y < f.w) discard;
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance *= mix(1.0 - ${degrade.toFixed(3)}, 1.0 + ${degrade.toFixed(3)}, clamp((vAltura - 0.3) / 5.0, 0.0, 1.0));
        float lado = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        totalEmissiveRadiance += vec3(1.0, 0.74, 0.52) * pow(lado, 2.5) * ${borda.toFixed(3)};
        totalEmissiveRadiance += vec3(1.0, 0.5, 0.2) * clamp(-inverseTransformDirection(normal, viewMatrix).y, 0.0, 1.0) * ${(borda * 0.33).toFixed(3)};
        float dFaixa = max(vAltura - uFrente, 0.0) / 0.22;
        totalEmissiveRadiance += vec3(1.0, 0.6, 0.3) * exp(-dFaixa * dFaixa) * uFaixa;`)
      .replace('#include <opaque_fragment>', apaga
        ? `#include <opaque_fragment>
 gl_FragColor.rgb *= exp(-max(vAltura - 0.15, 0.0) / ${apaga.toFixed(3)});`
        : '#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => chave;
  return material;
}
// Vidro laranja grosso: as faces de trás aparecem através da frente (DoubleSide com transmissão), a cor vem da
// absorção dentro do vidro e de um pouco de luz própria; as beiras acendem e o topo é mais claro que a base.
const vidroMat = comFaixa(new THREE.MeshPhysicalMaterial({
  color: 0xffd9b8, metalness: 0, roughness: 0.06, ior: 1.5,
  transmission: 1, thickness: 0.6, attenuationColor: 0xf26a1b, attenuationDistance: 0.55,
  clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 1, envMapIntensity: 2.4,
  emissive: 0xf58434, emissiveIntensity: 0.4, side: THREE.DoubleSide,
}), 'vidro', { borda: 1.5, degrade: 0.32 });
const reflexoMat = comFaixa(new THREE.MeshStandardMaterial({
  color: 0xb4561c, roughness: 0.3, metalness: 0, envMapIntensity: 0.4, emissive: 0xf58434, emissiveIntensity: 0.12,
}), 'vidro-reflexo', { apaga: 0.32 });
// a sombra do vidro desce com a faixa, como ele (o lado é o que o three usa pra sombra de peça de duas faces)
const sombraVidroMat = comFaixa(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), 'vidro-sombra');
let vidro, reflexoVidro;
{
  const { paths } = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="${SIMBOLO_D}"/></svg>`);
  const s = 310 / SIMBOLO_CAIXA.h;                // altura do símbolo no logo: 310 px
  const dx = (164 - SIMBOLO_CAIXA.w * s) / 2;     // centrado na largura das células (164 px)
  const paraCena = (v) => v.set(((v.x - SIMBOLO_CAIXA.x) * s + dx - CX) * PX, -((v.y - SIMBOLO_CAIXA.y) * s - CY) * PX + Y_SIMBOLO);
  const partes = [];
  for (const forma of SVGLoader.createShapes(paths[0])) {
    const pts = forma.extractPoints(18);
    const contorno = pts.shape.map(paraCena);
    const nova = new THREE.Shape(contorno);
    const caixa = new THREE.Box2().setFromPoints(contorno);
    const lado = Math.min(caixa.max.x - caixa.min.x, caixa.max.y - caixa.min.y);
    const chevron = lado > 1;
    // o chevron sai inteiro; os furos dele viram retângulos que o shader corta (ver comFaixa)
    pts.holes.slice(0, N_FUROS).forEach((h, i) => {
      const f = new THREE.Box2().setFromPoints(h.map(paraCena));
      uniFaixa.uFuros.value[i].set(f.min.x, f.min.y, f.max.x, f.max.y);
    });
    // Os quadradinhos soltos viram plaquinhas finas de vidro, com a face da frente no plano do chevron: cubos fundos,
    // de lado, mostravam o topo e a lateral acesos e pareciam um monte de caixas caídas.
    const fundo = chevron ? ESPESSURA : Math.min(lado, 0.06);
    const chanfro = chevron ? 0.07 : Math.min(0.012, lado * 0.12);
    let geoVidro = new THREE.ExtrudeGeometry(nova, {
      depth: fundo - 2 * chanfro, steps: 1, curveSegments: 18,
      bevelEnabled: true, bevelThickness: chanfro, bevelSize: chanfro, bevelOffset: -chanfro, bevelSegments: chevron ? 6 : 3,
      // mais pontos e faixas no chanfro não aparecem no tamanho do símbolo e, com antialias, deixam o vidro bem mais caro
    });
    geoVidro.computeBoundingBox();
    // todas as peças com a face da frente no mesmo plano, como no desenho chapado; a espessura vai pra trás
    geoVidro.translate(0, 0, -(geoVidro.boundingBox.min.z + geoVidro.boundingBox.max.z) / 2 + (ESPESSURA - fundo) / 2);
    partes.push(toCreasedNormals(geoVidro, Math.PI / 5)); // curvas e chanfros lisos, quinas vivas
  }
  // O chevron e os cubinhos numa malha só: um desenho por passada em vez de dezesseis. Conta no vidro de duas faces,
  // que o three redesenha pelo avesso a cada quadro pra refração.
  const geoSimbolo = mergeGeometries(partes);
  partes.forEach((g) => g.dispose());
  vidro = new THREE.Mesh(geoSimbolo, vidroMat);
  vidro.castShadow = true;
  vidro.customDepthMaterial = sombraVidroMat;
  reflexoVidro = new THREE.Mesh(geoSimbolo, reflexoMat);
}
vidro.visible = reflexoVidro.visible = false;
cena.add(vidro);
grupoEspelho.add(reflexoVidro);

// ---------- extras do anel: órbita, raios com pulsos de dados, feixe do núcleo; ondas de choque ----------
const matLinha = (opacidade) => new THREE.LineBasicMaterial({
  color: 0xf58434, transparent: true, opacity: opacidade, depthWrite: false, blending: THREE.AdditiveBlending,
});
const orbita = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 200 }, (_, i) => {
  const a = (i / 200) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a) * (R_ANEL + 0.42), 0.012, -Math.sin(a) * (R_ANEL + 0.42));
})), matLinha(0));
const raiosGeo = new THREE.BufferGeometry();
raiosGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FRENTES * 6), 3));
const raios = new THREE.LineSegments(raiosGeo, matLinha(0));
const feixe = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.01, 0), new THREE.Vector3(0, 0.62, 0)]), matLinha(0));
const pulsos = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.05),
  new THREE.MeshBasicMaterial({ color: 0xffc89a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), FRENTES * 2);
pulsos.frustumCulled = false;
const onda = () => {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.985, 1.0, 160),
    new THREE.MeshBasicMaterial({ color: 0xf58434, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  m.renderOrder = 5;
  return m;
};
const ondaQuebra = onda();
const ondaSimbolo = onda();
cena.add(orbita, raios, feixe, pulsos, ondaQuebra, ondaSimbolo);

// ---------- linhas dos rótulos (SVG) ----------
const NS = 'http://www.w3.org/2000/svg';
const pinos = rotulos.map(() => {
  const linha = document.createElementNS(NS, 'line');
  const ponto = document.createElementNS(NS, 'circle');
  ponto.setAttribute('r', '2.5');
  svg.append(linha, ponto);
  return { linha, ponto };
});

// ---------- títulos: cada ato vira unidades (olho, palavras, apoio) reveladas pela linha do tempo ----------
const atos = atosEl.map((el) => {
  const unidades = [];
  const marcar = (no) => { no.classList.add('unidade'); unidades.push(no); };
  const olho = el.querySelector('.olho');
  if (olho) marcar(olho);
  const titulo = el.querySelector('.titulo');
  titulo.setAttribute('aria-label', titulo.textContent.replace(/\s+/g, ' ').trim());
  for (const filho of [...titulo.childNodes]) {
    if (filho.nodeType === Node.TEXT_NODE) {
      const frag = document.createDocumentFragment();
      for (const parte of filho.textContent.split(/(\s+)/)) {
        if (!parte) continue;
        if (/^\s+$/.test(parte)) { frag.append(' '); continue; }
        const palavra = document.createElement('span');
        palavra.className = 'palavra';
        palavra.textContent = parte;
        palavra.setAttribute('aria-hidden', 'true');
        frag.append(palavra);
        unidades.push(palavra);
        palavra.classList.add('unidade');
      }
      filho.replaceWith(frag);
    } else if (filho.nodeType === Node.ELEMENT_NODE) {
      filho.setAttribute('aria-hidden', 'true');
      marcar(filho); // o destaque laranja entra inteiro, para o brilho correr contínuo
    }
  }
  const sub = el.querySelector('.sub');
  if (sub) marcar(sub);
  return { el, unidades, ultimo: unidades.map(() => ''), olho: el.querySelector('[data-embaralha]'), visto: false };
});

const GLIFOS = '!<>-_/[]{}=+*^?#';
function embaralhar(el) { // Kinetics · Scramble Reveal
  if (!el) return;
  const texto = el.dataset.texto ?? (el.dataset.texto = el.textContent);
  if (reduzido) { el.textContent = texto; return; }
  let quadro = 0;
  const total = 24;
  clearInterval(el._embaralha);
  el._embaralha = setInterval(() => {
    quadro++;
    el.textContent = [...texto].map((c, i) => {
      if (c === ' ' || c === '·') return c;
      return quadro - i * 1.2 > total * 0.6 ? c : GLIFOS[Math.floor(Math.random() * GLIFOS.length)];
    }).join('');
    if (quadro > total + texto.length) {
      clearInterval(el._embaralha);
      el.textContent = texto;
    }
  }, 35);
}

function revelar(ato, vin, vout) {
  const n = ato.unidades.length;
  const st = 0.55;
  ato.unidades.forEach((el, i) => {
    const atraso = (i / Math.max(1, n - 1)) * st;
    const ri = entraSai(clamp01((vin - atraso) / (1 - st)));
    const ro = entraSai(clamp01((vout - atraso) / (1 - st)));
    const r = ri * (1 - ro);
    const y = (1 - ri) * 0.42 - ro * 0.3;
    const desfoque = (1 - ri) * 12 + ro * 10;
    const chave = `${r.toFixed(3)}|${y.toFixed(3)}|${desfoque.toFixed(1)}`;
    if (chave === ato.ultimo[i]) return;
    ato.ultimo[i] = chave;
    el.style.opacity = r.toFixed(3);
    el.style.transform = `translate3d(0, ${y.toFixed(3)}em, 0)`;
    el.style.filter = desfoque > 0.1 ? `blur(${desfoque.toFixed(1)}px)` : 'none';
    el.style.visibility = r < 0.002 ? 'hidden' : 'visible';
  });
  if (vin > 0.35 && vout < 0.5 && !ato.visto) { ato.visto = true; embaralhar(ato.olho); }
  if (vin < 0.05 || vout > 0.95) ato.visto = false;
}

// ---------- enquadramento: cada ato tem uma câmera e uma região da tela abaixo do seu título ----------
const caixaPontos = ([a, b]) => {
  const pts = [];
  for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) pts.push(new THREE.Vector3(x, y, z));
  return pts;
};
const circulo = (raio, y, n = 32) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(a) * raio, y, -Math.sin(a) * raio);
});
const ESTAGIOS = {
  predio: { alvo: new THREE.Vector3(0, 1.75, 0), elev: 0.22, azim: -0.6,
    pontos: caixaPontos([new THREE.Vector3(-0.8, 0, -0.52), new THREE.Vector3(0.8, ANDARES * G, 0.52)]) },
  anel: { alvo: new THREE.Vector3(0, 0.3, 0), elev: 0.66, azim: -0.12,
    pontos: [...circulo(R_ANEL + 0.45, 0), ...circulo(R_ANEL + 0.45, 0.45), ...circulo(R_ANEL + 1.15, 0.32, 24), new THREE.Vector3(0, 1.6, 0)] },
  // quase de frente, de leve de lado: a espessura aparece na beira direita e o rastro de quadradinhos lê como no logo
  simbolo: { alvo: new THREE.Vector3(0, Y_SIMBOLO, 0), elev: 0.04, azim: -0.14,
    pontos: caixaPontos([new THREE.Vector3(-1.42, 0.2, -0.24), new THREE.Vector3(1.42, Y_SIMBOLO + 2.6, 0.24)]) },
};
// No celular a câmera olha o anel mais de cima: ele fica mais redondo e usa a altura da tela.
const ANEL_CELULAR = {
  ...ESTAGIOS.anel, elev: 1.1,
  pontos: [...circulo(R_ANEL + 0.5, 0), ...circulo(R_ANEL + 0.5, 0.45), ...circulo(R_ANEL + 0.8, 0.32, 24), new THREE.Vector3(0, 1.6, 0)],
};
let L = 1, A = 1, aspecto = 1, estreito = false, margem = 32, enq = null;
const vAux = new THREE.Vector3();

function direcao(elev, azim, saida) {
  return saida.set(Math.cos(elev) * Math.sin(azim), Math.sin(elev), Math.cos(elev) * Math.cos(azim));
}
function enquadrar(est, reg) {
  const dir = direcao(est.elev, est.azim, new THREE.Vector3());
  const cantos = est.pontos;
  camAux.aspect = aspecto;
  camAux.clearViewOffset();
  camAux.updateProjectionMatrix();
  const medir = (D) => {
    camAux.position.copy(est.alvo).addScaledVector(dir, D);
    camAux.lookAt(est.alvo);
    camAux.updateMatrixWorld();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const c of cantos) {
      vAux.copy(c).project(camAux);
      const sx = (vAux.x * 0.5 + 0.5) * L, sy = (-vAux.y * 0.5 + 0.5) * A;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x0, x1, y0, y1 };
  };
  const rw = Math.max(40, reg.x1 - reg.x0), rh = Math.max(40, reg.y1 - reg.y0);
  let lo = 4, hi = 160;
  for (let i = 0; i < 30; i++) {
    const D = (lo + hi) / 2;
    const e = medir(D);
    if (e.x1 - e.x0 <= rw && e.y1 - e.y0 <= rh) hi = D; else lo = D;
  }
  const e = medir(hi);
  return {
    D: hi, elev: est.elev, azim: est.azim, alvo: est.alvo,
    dx: (reg.x0 + reg.x1) / 2 - (e.x0 + e.x1) / 2,
    dy: (reg.y0 + reg.y1) / 2 - (e.y0 + e.y1) / 2,
  };
}

function medidas() {
  L = tela.clientWidth || innerWidth;
  A = tela.clientHeight || innerHeight;
  aspecto = L / A;
  estreito = aspecto < 0.9 || L < 760;
  raiz.classList.toggle('estreito', estreito);
  raiz.classList.toggle('compacto', estreito || L < 1100);
  const dpr = Math.min(devicePixelRatio || 1, estreito ? 1.5 : 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(L, A, false);
  composer.setPixelRatio(dpr);
  composer.setSize(L, A);
  saida.uniforms.passo.value.set(1 / (L * dpr), 1 / (A * dpr));
  bloom.resolution.set(L * (estreito ? 0.5 : 0.75), A * (estreito ? 0.5 : 0.75));
  const tamSombra = estreito ? 1024 : 2048;
  if (luzChave.shadow.mapSize.x !== tamSombra) {
    luzChave.shadow.mapSize.set(tamSombra, tamSombra);
    luzChave.shadow.map?.dispose();
    luzChave.shadow.map = null;
  }
  renderer.shadowMap.needsUpdate = true;
  // Refração do vidro em meia resolução: através dele se vê o fundo liso e as faces de trás, e o three refaz essa
  // imagem a cada quadro. O r170 não tem transmissionResolutionScale; numa câmera comum, só a passada de
  // transmissão lê camera.viewport, e é dele que ela tira o tamanho.
  camera.viewport = new THREE.Vector4(0, 0, Math.max(1, Math.round(L * dpr / 2)), Math.max(1, Math.round(A * dpr / 2)));
  fundoMat.uniforms.uRes.value.set(L * dpr, A * dpr);
  camera.aspect = aspecto;
  svg.setAttribute('viewBox', `0 0 ${L} ${A}`);
  margem = Math.min(56, Math.max(16, L * 0.04));

  const topoPalco = palco.getBoundingClientRect().top;
  const fundoAto = (i) => atosEl[i].getBoundingClientRect().bottom - topoPalco;
  const folga = estreito ? 12 : 18;
  const regua = estreito ? 0 : 150; // espaço da régua de etapas (o mesmo dos dois lados, para centrar)
  alturaAssinatura = spanEsq.offsetHeight;
  // Respiro embaixo: o símbolo fica mais alto e o canto de baixo fica livre pro botão "Falar com a gente".
  // No celular, a assinatura desce da base do símbolo e o botão fica embaixo dela.
  const respiro = estreito ? alturaAssinatura * 2 + 30 + 66 : Math.min(140, Math.max(84, A * 0.15));
  enq = {
    predio: enquadrar(ESTAGIOS.predio, { x0: margem, y0: fundoAto(0) + folga, x1: L - margem, y1: A - (estreito ? 24 : respiro * 0.5) }),
    anel: enquadrar(estreito ? ANEL_CELULAR : ESTAGIOS.anel, { x0: margem + regua, y0: fundoAto(1) + folga, x1: L - margem - regua, y1: A - (estreito ? 24 : respiro * 0.5) }),
    simbolo: enquadrar(ESTAGIOS.simbolo, { x0: margem, y0: fundoAto(2) + (estreito ? 14 : 22), x1: L - margem, y1: A - respiro }),
  };
}
new ResizeObserver(() => medidas()).observe(tela);
document.fonts?.ready.then(() => medidas());

let mx = 0, my = 0, mxS = 0, myS = 0;
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  mx = (e.clientX / L) * 2 - 1;
  my = (e.clientY / A) * 2 - 1;
  holofote.style.transform = `translate3d(${e.clientX - 340}px, ${e.clientY - 340}px, 0)`; // Kinetics · Cursor Spotlight
  raiz.classList.add('com-mouse');
}, { passive: true });
// (o ímã dos botões, Kinetics · Magnetic Button, está em js/site.js e vale pro site inteiro)

// ---------- linha do tempo ----------
// A abertura anda sozinha, pelo relógio, e a página rola livre: quem rola desce o site, a animação segue no alto.
// p:  0 ─ prédio ─ .05 treme ─ .09 ─ despedaça e pousa no anel ─ .36 ─ anel ─ .48 ─ monta o símbolo (a frase do
//     hero entra junto, .52 a .64) ─ .7 ─ a faixa desce e o símbolo vira vidro ─ .8 ─ fim
const TRECHOS = [ // [início, fim, segundos]: mais tempo onde há o que ler
  [0, 0.09, 1.0], [0.09, 0.36, 2.6], [0.36, 0.48, 2.2], [0.48, 0.7, 2.0], [0.7, 0.8, 1.6], [0.8, 1, 1.0],
];
const ATRASO_INICIAL = 2.8; // deixa o prédio se montar e o primeiro título ser lido
const ate = (pFim) => TRECHOS.reduce((s, [a, , seg]) => (a < pFim ? s + seg : s), 0);
const T_FUSAO = ate(0.7), T_TOTAL = ate(1);
function pDoTempo(t) {
  let resto = t;
  for (const [a, b, seg] of TRECHOS) {
    if (resto < seg) return a + (b - a) * (resto / seg);
    resto -= seg;
  }
  return 1;
}
const LIGA_HERO = 0.6; // a frase do hero já entrou: o botão de conversa aparece no canto
let p = 0, pAlvo = 0, pFixo = null, tempo = 0, esperaVidro = 0;
let chegada = reduzido ? 1 : 0, heroLigado = false, etapaAtual = -1, pSombra = -1;
let vidroPronto = revisando; // na captura, o quadro único espera a compilação
// Linha do tempo em segundos: começa depois do atraso inicial e, se os shaders do vidro ainda não estiverem prontos,
// espera antes da fusão (ver prepararShaders) em vez de pular o vidro.
function andarLinha() {
  let t = tempo - ATRASO_INICIAL - esperaVidro;
  if (!vidroPronto && t > T_FUSAO) { esperaVidro += t - T_FUSAO; t = T_FUSAO; }
  return pDoTempo(Math.max(0, t));
}
const relogio = new THREE.Clock();
const vPos = new THREE.Vector3(), vAnel = new THREE.Vector3(), vCtrl = new THREE.Vector3(), vEsc = new THREE.Vector3();
const vAlvo = new THREE.Vector3(), vDir = new THREE.Vector3();
const qRot = new THREE.Quaternion(), qAnel = new THREE.Quaternion(), qGiro = new THREE.Quaternion();
const mtx = new THREE.Matrix4();
const arrCor = malha.instanceColor.array;
const arrBrilho = atribBrilho.array;

function bezier(a, c, b, t, saida) {
  const u = 1 - t;
  return saida.set(
    u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    u * u * a.z + 2 * u * t * c.z + t * t * b.z,
  );
}
function noAnel(pc, giro, pos, q) {
  if (pc.bit) {
    pos.copy(pc.nucleo).applyAxisAngle(EIXO_Y, tempo * 0.8).add(vAux.set(0, 0.95 + Math.sin(tempo * 1.6) * 0.05, 0));
    q.setFromAxisAngle(EIXO_Y, tempo * 1.1 + pc.fase);
    return;
  }
  const a = pc.ang + giro;
  pos.set(Math.cos(a) * pc.raio, pc.yAnel, -Math.sin(a) * pc.raio);
  q.setFromAxisAngle(EIXO_Y, a);
}
const distAng = (a, b) => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

function quadro(dtForcado, desenhar = true) {
  const dt = dtForcado ?? Math.min(relogio.getDelta(), 0.05);
  tempo += dt;
  pAlvo = pFixo ?? andarLinha();
  p = reduzido ? 1 : amortece(p, pAlvo, 6, dt); // a suavização só arredonda as trocas de velocidade entre trechos
  if (Math.abs(p - pAlvo) < 1e-5 || Math.abs(p - pAlvo) > 0.05) p = pAlvo; // salto grande: a cena estava fora da tela
  if (chegada < 1) chegada = Math.min(1, chegada + dt / 2.4);
  const calmo = reduzido ? 0 : 1;

  const eQ = etapa(p, 0.09, 0.36), eM = etapa(p, 0.48, 0.68);
  // a câmera recua pro enquadramento do símbolo antes das peças subirem: assim elas não passam por cima da frase do
  // hero, que entra enquanto o símbolo se monta
  const sQ = suave(etapa(p, 0.1, 0.34)), sM = suave(etapa(p, 0.46, 0.6));
  const pesoAnel = sQ * (1 - sM);
  const giro = (p - 0.3) * 1.1 + tempo * 0.07 * calmo;
  const tremor = Math.sin(Math.PI * etapa(p, 0.045, 0.1)) * 0.02 * calmo;
  const clarao = Math.sin(Math.PI * etapa(p, 0.085, 0.15)) * 0.7;
  const cometa = tempo * 1.3;

  // fusão: a faixa de luz desce pelo símbolo montado. Acima dela, o vidro; os cubos que ela já passou encolhem
  // dentro do vidro. A faixa acende rápido, anda, e apaga quando chega ao piso.
  const fF = vidroPronto ? etapa(p, 0.7, 0.8) : 0; // sem os shaders do vidro prontos, a fusão espera (prepararShaders)
  const yFrente = lerp(FRENTE_INICIO, FRENTE_FIM, entraSai(fF));
  const faixa = reduzido ? 0 : clamp01(Math.min(fF / 0.06, (1 - fF) / 0.14));
  luzRecorte.color.copy(RIM_FRIO).lerp(RIM_QUENTE, fF);

  const SQ = 0.5, SM = 0.5;
  for (let i = 0; i < N; i++) {
    const pc = pecas[i];
    const lq = entraSai(clamp01((eQ - pc.atrasoQuebra * SQ) / (1 - SQ)));
    const lm = entraSai(clamp01((eM - pc.atrasoMonta * SM) / (1 - SM)));
    noAnel(pc, giro, vAnel, qAnel);

    if (lm > 0) {
      vCtrl.copy(vAnel).add(pc.simbolo).multiplyScalar(0.5);
      vCtrl.y += pc.altMonta;
      bezier(vAnel, vCtrl, pc.simbolo, lm, vPos);
      qRot.copy(qAnel).slerp(Q_ID, lm);
      qRot.multiply(qGiro.setFromAxisAngle(pc.eixoM, Math.sin(Math.PI * lm) * pc.giroM));
    } else if (lq > 0) {
      vCtrl.copy(pc.predio).add(vAnel).multiplyScalar(0.5);
      vCtrl.y += pc.altQuebra;
      bezier(pc.predio, vCtrl, vAnel, lq, vPos);
      qRot.copy(Q_ID).slerp(qAnel, lq);
      qRot.multiply(qGiro.setFromAxisAngle(pc.eixoQ, Math.sin(Math.PI * lq) * pc.giroQ));
    } else {
      vPos.copy(pc.predio);
      qRot.identity();
      if (tremor > 0) {
        vPos.x += Math.sin(tempo * 61 + pc.fase) * tremor * (0.4 + pc.andar / ANDARES);
        vPos.z += Math.cos(tempo * 53 + pc.fase) * tremor * (0.4 + pc.andar / ANDARES);
      }
      if (chegada < 1) {
        const lc = saiCubica(clamp01((chegada - pc.atrasoChega * 0.5) / 0.5));
        vPos.y += (1 - lc) * pc.queda;
        qRot.setFromAxisAngle(pc.eixoQ, (1 - lc) * 1.2);
      }
    }

    // tamanho, cor e brilho. Altura da peça em relação à faixa: positiva, a faixa já passou por ela.
    const passou = pc.simbolo.y - yFrente;
    const esc = lerp(lerp(pc.escalaPraca, pc.escalaNucleo, lq), pc.escalaLogo, lm) * (1 - suave(clamp01(passou / 0.3)));
    vEsc.setScalar(Math.max(esc, 1e-4));
    if (chegada < 1 && lq === 0) {
      const lc = clamp01((chegada - pc.atrasoChega * 0.5) / 0.5);
      vEsc.multiplyScalar(lc > 0 ? 1 : 0.0001);
    }
    mtx.compose(vPos, qRot, vEsc);
    malha.setMatrixAt(i, mtx);

    corTmp.copy(pc.cor0).lerp(pc.cor1, lq).lerp(pc.cor2, lm);
    arrCor[i * 3] = corTmp.r; arrCor[i * 3 + 1] = corTmp.g; arrCor[i * 3 + 2] = corTmp.b;

    let brilho = 0;
    if (pc.janela) brilho += pc.janela * clamp01((tempo - 1.9 - pc.andar * 0.035) / 0.5) * (1 - lq) * (0.88 + 0.12 * Math.sin(tempo * 1.7 + pc.fase));
    if (pc.farol) brilho += (Math.sin(tempo * 3.2) > 0.55 ? 1.2 : 0.12) * (1 - lq);
    brilho += clarao * (1 - lq * 0.6) * (1 - lm);
    if (pc.bit) brilho += pesoAnel * 0.4;
    else {
      const d = distAng(pc.ang + giro, cometa);
      brilho += pesoAnel * (0.03 + Math.exp(-(d * d) / 0.09) * 0.55);
    }
    if (faixa > 0) brilho += faixa * Math.exp(-(passou * passou) / 0.018) * 1.5;
    arrBrilho[i] = brilho;
  }
  malha.instanceMatrix.needsUpdate = true;
  malha.instanceColor.needsUpdate = true;
  atribBrilho.needsUpdate = true;
  uniFaixa.uFrente.value = yFrente;
  uniFaixa.uFaixa.value = faixa * 1.4;
  vidro.visible = reflexoVidro.visible = fF > 0;
  malha.visible = espelho.visible = fF < 1;

  // --- extras do anel e ondas (apagados, nem entram no desenho) ---
  orbita.visible = raios.visible = feixe.visible = pulsos.visible = pesoAnel > 0.001;
  orbita.material.opacity = pesoAnel * 0.35;
  raios.material.opacity = pesoAnel * 0.55;
  feixe.material.opacity = pesoAnel * 0.8;
  pulsos.material.opacity = pesoAnel;
  const pos = raiosGeo.attributes.position.array;
  for (let k = 0; k < FRENTES; k++) {
    const a = ANG0[k] + giro;
    const fx = Math.cos(a) * (R_ANEL - 0.32), fz = -Math.sin(a) * (R_ANEL - 0.32);
    pos.set([0, 0.012, 0, fx, 0.012, fz], k * 6);
    for (let j = 0; j < 2; j++) {
      const f = 0.12 + ((tempo * 0.5 * calmo + j * 0.5 + k * 0.17) % 1) * 0.88;
      vPos.set(fx * f, 0.04, fz * f);
      vEsc.setScalar(pesoAnel > 0.01 ? 1 : 0.0001);
      mtx.compose(vPos, Q_ID, vEsc);
      pulsos.setMatrixAt(k * 2 + j, mtx);
    }
  }
  raiosGeo.attributes.position.needsUpdate = true;
  pulsos.instanceMatrix.needsUpdate = true;
  const oq = etapa(p, 0.092, 0.22);
  ondaQuebra.scale.setScalar(0.6 + oq * 5.5);
  ondaQuebra.material.opacity = oq > 0 && oq < 1 ? (1 - oq) * 0.75 : 0;
  const os = etapa(p, 0.66, 0.78);
  ondaSimbolo.scale.setScalar(0.4 + os * 4.5);
  ondaSimbolo.material.opacity = os > 0 && os < 1 ? (1 - os) * 0.7 : 0;
  ondaQuebra.visible = ondaQuebra.material.opacity > 0;
  ondaSimbolo.visible = ondaSimbolo.material.opacity > 0;

  // --- câmera ---
  const E = enq;
  const mistura = (prop) => lerp(lerp(E.predio[prop], E.anel[prop], sQ), E.simbolo[prop], sM);
  vAlvo.lerpVectors(E.predio.alvo, E.anel.alvo, sQ).lerp(E.simbolo.alvo, sM);
  mxS = amortece(mxS, mx, 3, dt);
  myS = amortece(myS, my, 3, dt);
  const elev = mistura('elev') - myS * 0.03 * calmo;
  const azim = mistura('azim') + (mxS * 0.08 + Math.sin(tempo * 0.21) * 0.035) * calmo;
  const D = mistura('D') * (1 + Math.sin(Math.PI * sQ) * 0.18 + Math.sin(Math.PI * sM) * 0.1);
  camera.position.copy(vAlvo).addScaledVector(direcao(elev, azim, vDir), D);
  camera.lookAt(vAlvo);
  const chacoalha = Math.sin(Math.PI * etapa(p, 0.088, 0.13)) * 5 * calmo;
  const dx = mistura('dx') + Math.sin(tempo * 47) * chacoalha;
  const dy = mistura('dy') + Math.cos(tempo * 41) * chacoalha;
  camera.setViewOffset(L, A, -dx, -dy, L, A);
  camera.updateMatrixWorld();

  // --- fundo ---
  const u = fundoMat.uniforms;
  u.uTempo.value = tempo;
  u.uDia.value = sM * 0.85;
  u.uFoco.value = 0.018 + pesoAnel * 0.015 + sM * 0.025 + clarao * 0.02;

  // sombra: até o anel subir, as peças andam sozinhas; dali em diante só o avanço da linha do tempo muda alguma coisa nela
  if (p < 0.7 || p !== pSombra || chegada < 1) renderer.shadowMap.needsUpdate = true;
  pSombra = p;

  if (desenhar) composer.render(dt);
  atualizarTextos(giro, pesoAnel);
}

// ---------- rótulos, títulos, etapas ----------
const tAncora = [0, 0], tRotulo = [0, 0];
const vAncora = new THREE.Vector3();
let tamanhos = [], larguraNucleo = 0, alturaNucleo = 0, compactoAtual = null;
function naTela(v, saida) {
  vAux.copy(v).project(camera);
  saida[0] = (vAux.x * 0.5 + 0.5) * L;
  saida[1] = (-vAux.y * 0.5 + 0.5) * A;
  return saida;
}

function atualizarTextos(giro, pesoAnel) {
  const compacto = raiz.classList.contains('compacto');
  if (compacto !== compactoAtual) {
    compactoAtual = compacto;
    tamanhos = rotulos.map((el) => [el.offsetWidth, el.offsetHeight]);
    larguraNucleo = nucleoEl.offsetWidth;
    alturaNucleo = nucleoEl.offsetHeight;
  }

  rotulos.forEach((el, k) => {
    const op = reduzido ? 0
      : clamp01((p - (0.33 + k * 0.008)) / 0.035) * (1 - clamp01((p - 0.46) / 0.045));
    const a = ANG0[k] + giro;
    vAncora.set(Math.cos(a) * (R_ANEL + 0.3), 0.32, -Math.sin(a) * (R_ANEL + 0.3));
    naTela(vAncora, tAncora);
    const fora = R_ANEL + (estreito ? 0.8 : 1.1);
    vAncora.set(Math.cos(a) * fora, 0.32, -Math.sin(a) * fora);
    naTela(vAncora, tRotulo);
    const [w, h] = tamanhos[k];
    const x = Math.min(Math.max(tRotulo[0] - w / 2, 8), L - 8 - w);
    const y = tRotulo[1] - h / 2;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    el.style.opacity = op.toFixed(3);
    const { linha, ponto } = pinos[k];
    const lx = Math.min(Math.max(tAncora[0], x), x + w);
    const ly = Math.min(Math.max(tAncora[1], y), y + h);
    linha.setAttribute('x1', lx.toFixed(1));
    linha.setAttribute('y1', ly.toFixed(1));
    linha.setAttribute('x2', tAncora[0].toFixed(1));
    linha.setAttribute('y2', tAncora[1].toFixed(1));
    ponto.setAttribute('cx', tAncora[0].toFixed(1));
    ponto.setAttribute('cy', tAncora[1].toFixed(1));
    linha.style.opacity = ponto.style.opacity = op.toFixed(3);
    if (op > 0.5 && !el._visto) { el._visto = true; embaralhar(el.querySelector(compacto ? '.nome-curto' : '.nome-longo')); }
    if (op < 0.05) el._visto = false;
  });

  const opNucleo = reduzido ? 0 : clamp01((p - 0.31) / 0.04) * (1 - clamp01((p - 0.46) / 0.045));
  naTela(vAncora.set(0, 1.42, 0), tAncora);
  nucleoEl.style.opacity = opNucleo.toFixed(3);
  nucleoEl.style.transform = `translate3d(${(tAncora[0] - larguraNucleo / 2).toFixed(1)}px, ${(tAncora[1] - alturaNucleo).toFixed(1)}px, 0)`;

  // Assinatura: sai de dentro do símbolo. No desktop, "Grupo PowerMetrics" pelo fundo do V e
  // "Ecossistema de crescimento" pela ponta; no celular, as duas linhas descem da base.
  const ra = reduzido ? 1 : entraSai(etapa(p, 0.69, 0.79));
  if (ra < 0.002) {
    if (assinaturaVisivel) {
      assinaturaVisivel = false;
      assinaturaEsq.style.visibility = assinaturaDir.style.visibility = 'hidden';
    }
  } else {
    assinaturaVisivel = true;
    assinaturaEsq.style.visibility = assinaturaDir.style.visibility = 'visible';
    const h = alturaAssinatura;
    if (!estreito) {
      naTela(vAncora.set(0.02, Y_PONTA, 0), tAncora); // fundo do V
      naTela(vAncora.set(1.4, Y_PONTA, 0), tRotulo);  // ponta
      const xEsq = Math.max(0, tAncora[0] - 34); // folga pro braço do chevron liso
      const xDir = tRotulo[0] + 14;
      Object.assign(assinaturaEsq.style, { left: '0px', width: `${xEsq.toFixed(1)}px`, top: `${(tAncora[1] - h / 2).toFixed(1)}px`, height: `${h}px` });
      Object.assign(assinaturaDir.style, { left: `${xDir.toFixed(1)}px`, width: `${Math.max(0, L - xDir).toFixed(1)}px`, top: `${(tRotulo[1] - h / 2).toFixed(1)}px`, height: `${h}px` });
      spanEsq.style.transform = `translate3d(${((1 - ra) * 100).toFixed(2)}%, 0, 0)`;
      spanDir.style.transform = `translate3d(${(-(1 - ra) * 100).toFixed(2)}%, 0, 0)`;
    } else {
      naTela(vAncora.set(0, 0.16, 0), tAncora); // base do símbolo
      const y1 = tAncora[1] + 10;
      Object.assign(assinaturaEsq.style, { left: '0px', width: `${L}px`, top: `${y1.toFixed(1)}px`, height: `${h}px` });
      Object.assign(assinaturaDir.style, { left: '0px', width: `${L}px`, top: `${(y1 + h).toFixed(1)}px`, height: `${h}px` });
      spanEsq.style.transform = spanDir.style.transform = `translate3d(0, ${(-(1 - ra) * 100).toFixed(2)}%, 0)`;
    }
    spanEsq.style.opacity = spanDir.style.opacity = ra.toFixed(3);
    spanEsq.style.filter = spanDir.style.filter = ra < 0.99 ? `blur(${((1 - ra) * 8).toFixed(1)}px)` : 'none';
  }

  // títulos
  revelar(atos[0], reduzido ? 0 : clamp01((tempo - 0.35) / 1.3), etapa(p, 0.05, 0.12));
  revelar(atos[1], reduzido ? 0 : etapa(p, 0.15, 0.26), etapa(p, 0.44, 0.5));
  revelar(atos[2], reduzido ? 1 : etapa(p, 0.52, 0.64), 0); // a frase do hero entra enquanto o símbolo se monta

  // etapas
  const et = p < 0.2 ? 0 : p < 0.5 ? 1 : 2;
  if (et !== etapaAtual) {
    etapaAtual = et;
    etapasEl.forEach((el, i) => el.classList.toggle('ativa', i === et));
  }
  barraEl.style.transform = `scaleY(${p.toFixed(4)})`;
  reguaEl.style.opacity = (reduzido ? 0 : 1 - etapa(p, 0.6, 0.68)).toFixed(3);

  if (!heroLigado && p > LIGA_HERO) {
    heroLigado = true;
    raiz.classList.add('hero-on');
  }
}

// Atalhos de revisão: __abertura.saltar(0.4) para a animação no ponto, sem suavização;
// __abertura.avancar(2) simula 2 s de animação (útil com a aba em segundo plano).
window.__abertura = {
  saltar(f) {
    pFixo = clamp01(f);
    p = pAlvo = pFixo;
    chegada = 1;
  },
  avancar(segundos = 1) {
    for (let t = 0; t < segundos; t += 1 / 30) quadro(1 / 30, false);
    quadro(0);
  },
  programas: () => renderer.info.programs.length, // quantos shaders a cena já compilou
  // Na revisão: a linha mais alta (em px de tela) que alguma peça visível alcança. Serve pra conferir que as peças
  // subindo pro símbolo não passam por cima da frase do hero.
  topoPecas() {
    let topo = Infinity;
    if (!malha.geometry.boundingBox) malha.geometry.computeBoundingBox();
    for (let i = 0; i < N; i++) {
      malha.getMatrixAt(i, mtx);
      vEsc.setFromMatrixScale(mtx);
      if (!malha.visible || vEsc.x < 0.01) continue;
      vPos.setFromMatrixPosition(mtx);
      vAux.copy(vPos); vAux.y += vEsc.y * malha.geometry.boundingBox.max.y; // a face de cima da peça
      topo = Math.min(topo, naTela(vAux, tAncora)[1]);
    }
    return topo;
  },
  pronto: () => vidroPronto,
  estado: () => ({ p: +p.toFixed(3), tempo: +tempo.toFixed(2), vidro: vidroPronto }),
  // Copia o quadro atual para uma imagem sobre o canvas (a captura de tela não vê WebGL com a aba oculta).
  foto() {
    quadro(0);
    let img = document.querySelector('.foto-cena');
    if (!img) {
      img = document.createElement('img');
      img.className = 'foto-cena';
      Object.assign(img.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '1', pointerEvents: 'none' });
      tela.after(img);
    }
    img.src = tela.toDataURL('image/jpeg', 0.9);
  },
};

// ---------- shaders, antes da hora ----------
// O vidro só aparece no fim da abertura, e os shaders dele (vidro com refração, frente e avesso, reflexo e sombra)
// levavam segundos pra compilar no primeiro quadro em que ele entrava: a página travava bem quando a faixa começa a
// descer (3,6 s num Iris Xe). Logo depois do primeiro quadro, todos os shaders da cena são pedidos de uma vez; o
// navegador compila em paralelo, sem travar a página. Quando estão prontos e o prédio já se montou, um quadro fora
// da tela desenha uma vez tudo o que ainda vai aparecer (no Windows, parte da preparação só acontece no primeiro
// desenho de verdade); só então a fusão fica liberada.
function prepararShaders() {
  const alvo = renderer.getRenderTarget();
  renderer.setRenderTarget(composer.readBuffer); // a cena é desenhada fora da tela, e isso entra na chave do shader
  vidroMat.side = THREE.BackSide; // o avesso, que a refração redesenha a cada quadro
  vidroMat.needsUpdate = true;
  renderer.compile(cena, camera);
  vidroMat.side = THREE.DoubleSide;
  vidroMat.needsUpdate = true;
  vidro.material = sombraVidroMat; // a sombra
  renderer.compile(cena, camera);
  vidro.material = vidroMat;
  renderer.compile(cena, camera); // a frente e todo o resto (inclusive o que ainda está escondido)
  renderer.setRenderTarget(alvo);
  const conferir = () => {
    if (!renderer.info.programs.every((pr) => pr.isReady()) || chegada < 1) { setTimeout(conferir, 60); return; }
    aquecer();
    vidroPronto = true;
  };
  conferir();
}
function aquecer() {
  const escondidos = [vidro, reflexoVidro, orbita, raios, feixe, pulsos, ondaQuebra, ondaSimbolo];
  const antes = escondidos.map((o) => [o.visible, o.frustumCulled]);
  escondidos.forEach((o) => { o.visible = true; o.frustumCulled = false; });
  const alvo = renderer.getRenderTarget();
  renderer.setRenderTarget(composer.readBuffer); // o próximo quadro limpa e redesenha por cima
  renderer.shadowMap.needsUpdate = true;
  renderer.render(cena, camera);
  renderer.setRenderTarget(alvo);
  escondidos.forEach((o, i) => { [o.visible, o.frustumCulled] = antes[i]; });
  renderer.shadowMap.needsUpdate = true;
}

// ---------- início ----------
medidas();
// Chegou por um link pra uma seção (#frentes, #casos...): a abertura já está pronta quando a pessoa subir.
if (location.hash.length > 1) {
  tempo = ATRASO_INICIAL + T_TOTAL;
  chegada = 1;
}
p = pAlvo = pFixo ?? andarLinha();
// A cena só desenha enquanto a abertura está na tela: no resto do site, a GPU descansa. A linha do tempo segue
// andando fora da tela; na volta, a cena aparece onde estaria (não recomeça de onde a pessoa saiu).
let desenhando = false, paradoEm = 0;
function ligarDesenho(ligar) {
  if (revisando || ligar === desenhando) return;
  desenhando = ligar;
  renderer.setAnimationLoop(ligar ? () => quadro() : null);
  if (ligar) {
    relogio.getDelta(); // o tempo parado entra de uma vez, não como um quadro longo
    if (paradoEm) {
      const parado = (performance.now() - paradoEm) / 1000;
      tempo += parado;
      chegada = Math.min(1, chegada + parado / 2.4);
    }
  } else paradoEm = performance.now();
}
ligarDesenho(true);
if (!revisando) requestAnimationFrame(() => setTimeout(prepararShaders, 0)); // depois do primeiro quadro
new IntersectionObserver(([e]) => ligarDesenho(e.isIntersecting)).observe(secao);
window.__cenaPronta = true;
raiz.classList.remove('sem-3d'); // se a rede atrasou e o hero estático já apareceu, a cena assume
raiz.classList.add('cena-ok');

// Revisão por captura: ?revisar=0.42&t=3 leva a animação até o ponto e simula t segundos.
if (revisando) {
  renderer.setAnimationLoop(null); // na captura, um quadro só: nada roda sozinho
  (document.fonts?.ready ?? Promise.resolve()).then(() => {
    medidas();
    window.__abertura.saltar(parseFloat(PARAMS.get('revisar')));
    window.__abertura.avancar(parseFloat(PARAMS.get('t') ?? '3'));
    raiz.classList.add('revisado');
  });
}

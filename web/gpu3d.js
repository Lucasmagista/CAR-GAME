// Detecção do aparelho e perfis de qualidade do 3D. O jogo escolhe sozinho o nível que o aparelho aguenta
// (o jogador pode trocar à mão). Só usa o que o navegador/WebView2 expõe: WebGL2, MSAA, anisotropia, memória e núcleos.
// Ray tracing em hardware (RTX, RDNA2+) existe nas placas, mas NÃO é exposto a páginas web nem ao WebView2:
// por isso o nível Ultra usa oclusão de ambiente (GTAO), bloom HDR e sombras maiores, que dão um resultado parecido sem RT.
export function probeHardware() {
  const info = { gpu: 'desconhecida', mobile: false, rtClass: false, integrated: true, software: false, memory: navigator.deviceMemory || 4, cores: navigator.hardwareConcurrency || 4, maxTex: 4096, maxAniso: 4, maxSamples: 0, webgpu: !!navigator.gpu, tier: 1, aa: true, ratioCap: 1.5 };
  try {
    info.mobile = (window.matchMedia && matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 900) || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
    const c = document.createElement('canvas'), gl = c.getContext('webgl2');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) info.gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || info.gpu);
      info.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
      info.maxSamples = gl.getParameter(gl.MAX_SAMPLES) || 0;
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      info.maxAniso = an ? gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1;
      const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    }
  } catch (e) { /* segue com os padrões */ }
  const g = info.gpu;
  info.software = /swiftshader|llvmpipe|software|basic render/i.test(g);
  const discrete = /nvidia|geforce|rtx|gtx|radeon rx|radeon pro|arc\s?[ab]\d|quadro/i.test(g);
  info.rtClass = /rtx|radeon rx (6|7|9)\d{3}|arc\s?[ab]\d{3}|apple m[3-9]/i.test(g);
  info.integrated = !discrete;
  let tier;
  if (info.software) tier = 0;
  else if (info.mobile) {
    const flagship = /adreno \(?tm\)? ?(7|8)\d\d|apple|mali-g(7|8|9)\d|xclipse/i.test(g);
    tier = info.memory <= 3 || info.cores <= 4 ? 0 : flagship ? 2 : 1;
  } else if (discrete) tier = info.rtClass ? 3 : 2;
  else tier = /apple m/i.test(g) ? 2 : (info.memory >= 8 && info.cores >= 8 ? 2 : 1);
  info.tier = tier;
  info.aa = !(info.software || (info.mobile && tier === 0)) && info.maxSamples >= 2;
  info.ratioCap = info.mobile ? (tier >= 2 ? 1.75 : 1.25) : 2;
  return info;
}

// 0 Leve · 1 Equilibrada · 2 Alta · 3 Ultra
export const PROFILES = [
  { name: 'Leve',        ratio: 1,    shadow: 0,    bloom: false, ao: false, aniso: 2,  samples: 0 },
  { name: 'Equilibrada', ratio: 1.5,  shadow: 2048, bloom: false, ao: false, aniso: 4,  samples: 4 },
  { name: 'Alta',        ratio: 1.75, shadow: 4096, bloom: true,  ao: false, aniso: 8,  samples: 4 },
  { name: 'Ultra',       ratio: 2,    shadow: 4096, bloom: true,  ao: true,  aniso: 16, samples: 4 },
];

// Pós-processamento opcional do 3D (níveis Alta e Ultra): render em HDR com MSAA, bloom e oclusão de ambiente (GTAO).
// Nos níveis menores nada disso é carregado: o renderer desenha direto na tela.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function createPost(renderer, scene, camera) {
  let composer = null, bloom = null, ao = null, on = { bloom: false, ao: false }, size = [2, 2], ratio = 1, samples = 4;
  function build() {
    if (composer) composer.dispose();
    const target = new THREE.WebGLRenderTarget(size[0] * ratio, size[1] * ratio, { type: THREE.HalfFloatType, samples });
    composer = new EffectComposer(renderer, target);
    composer.setPixelRatio(ratio); composer.setSize(size[0], size[1]);
    composer.addPass(new RenderPass(scene, camera));
    ao = null; bloom = null;
    if (on.ao) { ao = new GTAOPass(scene, camera, size[0], size[1]); ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = 0.85; composer.addPass(ao); }
    if (on.bloom) { bloom = new UnrealBloomPass(new THREE.Vector2(size[0], size[1]), 0.32, 0.55, 0.88); composer.addPass(bloom); }
    composer.addPass(new OutputPass());
  }
  return {
    get active() { return on.bloom || on.ao; },
    configure(opts) {
      const next = { bloom: !!opts.bloom, ao: !!opts.ao };
      if (!composer || next.bloom !== on.bloom || next.ao !== on.ao || opts.samples !== samples || opts.ratio !== ratio) { on = next; samples = opts.samples; ratio = opts.ratio; if (next.bloom || next.ao) build(); else if (composer) { composer.dispose(); composer = null; } }
    },
    setSize(w, h) { size = [w, h]; if (composer) { composer.setPixelRatio(ratio); composer.setSize(w, h); } },
    // a noite pede mais brilho nas luzes; de dia o bloom quase some
    night(v) { if (bloom) { bloom.strength = 0.22 + 0.5 * v; bloom.threshold = 0.9 - 0.25 * v; } },
    render(dt) { composer.render(dt); },
  };
}

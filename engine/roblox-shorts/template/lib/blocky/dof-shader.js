// Clean depth-aware background blur (DOF) shader for Three.js EffectComposer.
// Blurs only pixels strictly behind (focus + range) and rejects blur bleed from foreground silhouettes,
// fixing the halo artifacts of Three.js's built-in BokehPass while also supporting full-frame narrative blur.
export const DofShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 600.0 },
    focusDist: { value: 7.5 },
    focusRange: { value: 3.5 },
    maxBlur: { value: 0.012 },
    screenBlur: { value: 0.0 },
    aspect: { value: 0.5625 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    #include <packing>
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform float focusDist;
    uniform float focusRange;
    uniform float maxBlur;
    uniform float screenBlur;
    uniform float aspect;
    varying vec2 vUv;

    float readViewZ(vec2 uv) {
      float fragCoordZ = texture2D(tDepth, uv).x;
      return -perspectiveDepthToViewZ(fragCoordZ, cameraNear, cameraFar);
    }

    void main() {
      vec4 center = texture2D(tDiffuse, vUv);
      float z = readViewZ(vUv);
      float coc = max(screenBlur, clamp((z - (focusDist + focusRange)) / max(1.0, focusDist * 1.4), 0.0, 1.0));
      vec2 rad = vec2(maxBlur * coc, maxBlur * coc * aspect);
      vec4 acc = center;
      float wsum = 1.0;

      // 12-tap Poisson disc that weights against foreground depth bleed
      vec2 taps[12];
      taps[0]  = vec2(-0.326, -0.405); taps[1]  = vec2(-0.840, -0.073);
      taps[2]  = vec2(-0.695,  0.457); taps[3]  = vec2(-0.203,  0.620);
      taps[4]  = vec2( 0.962, -0.195); taps[5]  = vec2( 0.473, -0.480);
      taps[6]  = vec2( 0.519,  0.767); taps[7]  = vec2( 0.185, -0.893);
      taps[8]  = vec2( 0.507,  0.064); taps[9]  = vec2( 0.896,  0.412);
      taps[10] = vec2(-0.321, -0.932); taps[11] = vec2(-0.791, -0.597);

      for (int i = 0; i < 12; i++) {
        vec2 uv2 = clamp(vUv + taps[i] * rad, 0.002, 0.998);
        float z2 = readViewZ(uv2);
        // reject foreground pixels when blurring background unless screenBlur is active
        float fgGuard = screenBlur > 0.05 ? 1.0 : smoothstep(focusDist + 0.4, focusDist + focusRange, z2);
        acc += texture2D(tDiffuse, uv2) * fgGuard;
        wsum += fgGuard;
      }
      gl_FragColor = mix(center, acc / wsum, smoothstep(0.0, 0.03, coc));
    }
  `,
}

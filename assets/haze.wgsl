struct Uniforms {
    time: f32,
    resolution: vec2f,
    vx: f32,
    vy: f32,
    p0: f32,
    v0: f32,
    v1: f32,
    ts: f32,
    ramp: f32,
}
@group(0) @binding(0) var<uniform> u: Uniforms;

fn hash(p: vec2f) -> f32 {
    let q = fract(p * vec2f(123.34, 456.21));
    let r = q + dot(q, q + 45.32);
    return fract(r.x * r.y);
}

fn noise(p: vec2f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let s = f * f * (3.0 - 2.0 * f);
    let a = hash(i);
    let b = hash(i + vec2f(1.0, 0.0));
    let c = hash(i + vec2f(0.0, 1.0));
    let d = hash(i + vec2f(1.0, 1.0));
    return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

fn fbm(p: vec2f) -> f32 {
    var v = 0.0;
    var a = 0.5;
    var q = p;
    for (var i = 0; i < 6; i++) {
        v += a * noise(q);
        q = q * 2.03 + vec2f(1.7, 9.2);
        a *= 0.5;
    }
    return v;
}

@fragment
fn main(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
    let uv = pixel.xy / u.resolution;
    let aspect = u.resolution.x / u.resolution.y;
    let d = vec2f((uv.x - u.vx) * aspect, uv.y - u.vy);

    var color = mix(vec3f(0.043, 0.024, 0.075), vec3f(0.067, 0.035, 0.11), smoothstep(0.0, u.vy, uv.y));
    color = mix(color, vec3f(0.035, 0.022, 0.055), smoothstep(u.vy, 1.0, uv.y));

    let g = d + vec2f(0.0, 0.03);
    let core = exp(-dot(g, g) / 0.004);
    let halo = exp(-dot(g, g) / 0.045);
    let beam = exp(-(d.x * d.x) / 0.004) * smoothstep(0.0, u.vy, uv.y) * smoothstep(u.vy + 0.06, u.vy - 0.04, uv.y);
    color += vec3f(0.36, 0.22, 0.95) * core * 0.55;
    color += vec3f(0.30, 0.16, 0.70) * halo * 0.35;
    color += vec3f(0.30, 0.18, 0.80) * beam * 0.22;

    let side = smoothstep(0.06, 0.42, abs(uv.x - u.vx));
    let rise = (uv.y - (u.vy - 0.03)) / 0.10;
    let band = exp(-rise * rise);
    let q = vec2f(uv.x * aspect, uv.y);
    let since = u.time - u.ts;
    let a = clamp(since / u.ramp, 0.0, 1.0);
    var eased = 0.0;
    if (since >= u.ramp) {
        eased = since - u.ramp * 0.5;
    } else if (since > 0.0) {
        eased = u.ramp * (a * a * a - 0.5 * a * a * a * a);
    }
    let phase = u.p0 + u.v0 * u.time + (u.v1 - u.v0) * eased;
    let drift = vec2f(phase * 0.045, sin(phase * 0.05) * 0.06);
    let p = q * vec2f(2.4, 7.5) + drift * vec2f(2.4, 7.5);
    let warp = vec2f(fbm(p * 0.6 + vec2f(3.1, 1.7) + phase * 0.03), fbm(p * 0.6 + vec2f(8.3, 2.8) - phase * 0.025));
    let cloud = fbm(p + warp * vec2f(2.2, 0.8));
    let wisps = smoothstep(0.35, 0.78, cloud);
    let mist = band * side * (0.30 + 0.70 * wisps);
    let tint = mix(vec3f(0.72, 0.26, 0.60), vec3f(0.38, 0.16, 0.66), smoothstep(0.2, 0.5, abs(uv.x - u.vx)) * 0.5 + (1.0 - wisps) * 0.5);
    color = mix(color, tint * (0.45 + 0.75 * wisps), clamp(mist * 0.9, 0.0, 0.8));

    let vignette = smoothstep(1.25, 0.35, length(vec2f((uv.x - 0.5) * aspect, (uv.y - 0.45) * 0.9)));
    color *= mix(0.55, 1.0, vignette);

    return vec4f(color, 1.0);
}

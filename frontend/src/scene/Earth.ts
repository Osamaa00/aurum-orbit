import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  TextureLoader,
  Vector3,
} from 'three';
import { mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { palette } from '../config/theme';

const LINE_RADIUS = 1.0015;

/** lon/lat degrees on the unit sphere, in the Earth-fixed scene frame. */
function lonLatToScene(lon: number, lat: number, r: number, out: number[]): void {
  const la = (lat * Math.PI) / 180;
  const lo = (lon * Math.PI) / 180;
  out.push(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo));
}

const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vUv = uv;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const earthFragment = /* glsl */ `
  uniform sampler2D uLights;
  uniform sampler2D uOceanMask;
  uniform vec3 uSunDir;
  uniform vec3 uGold;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    float ocean = texture2D(uOceanMask, vUv).r;
    float lights = dot(texture2D(uLights, vUv).rgb, vec3(0.299, 0.587, 0.114));
    float sun = dot(N, uSunDir);
    float day = smoothstep(-0.12, 0.3, sun);

    // Values are linear; the output pass tone-maps and converts to sRGB.
    vec3 oceanCol = mix(vec3(0.0008, 0.0007, 0.0005), vec3(0.003, 0.0024, 0.0013), day);
    vec3 landCol  = mix(vec3(0.004, 0.0032, 0.0018), vec3(0.030, 0.021, 0.008), day);
    vec3 col = mix(landCol, oceanCol, ocean);

    // City lights glow gold on the night side.
    col += uGold * pow(lights, 1.6) * (1.0 - day) * 1.6;
    col += uGold * pow(lights, 2.0) * 0.03 * day;

    // Faint warm sun glint on the oceans.
    vec3 H = normalize(uSunDir + V);
    col += vec3(1.0, 0.75, 0.38) * pow(max(dot(N, H), 0.0), 180.0) * ocean * day * 0.08;

    // Thin gold rim light.
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    col += uGold * fresnel * 0.06;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const atmosphereVertex = /* glsl */ `
  varying vec3 vNormalV;
  void main() {
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const atmosphereFragment = /* glsl */ `
  uniform vec3 uColor;
  varying vec3 vNormalV;
  void main() {
    float intensity = pow(max(0.66 - dot(vNormalV, vec3(0.0, 0.0, 1.0)), 0.0), 2.4);
    gl_FragColor = vec4(uColor * intensity * 0.35, intensity);
  }
`;

/**
 * The globe: an Earth-fixed group (surface, coastlines, graticule) that the
 * caller rotates by GMST, plus a non-rotating atmosphere glow.
 */
export class Earth {
  readonly root = new Group();
  readonly body = new Group();
  private readonly material: ShaderMaterial;

  constructor(texturesBase = '/textures') {
    const loader = new TextureLoader();
    const lights = loader.load(`${texturesBase}/earth_lights_2048.png`);
    const oceanMask = loader.load(`${texturesBase}/earth_specular_2048.jpg`);
    for (const t of [lights, oceanMask]) t.anisotropy = 4;

    this.material = new ShaderMaterial({
      uniforms: {
        uLights: { value: lights },
        uOceanMask: { value: oceanMask },
        uSunDir: { value: new Vector3(1, 0, 0) },
        uGold: { value: new Color(palette.goldBright) },
      },
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
    });
    const surface = new Mesh(new SphereGeometry(1, 128, 96), this.material);
    surface.name = 'earth-surface';
    this.body.add(surface);
    this.root.add(this.body);

    const atmosphere = new Mesh(
      new SphereGeometry(1, 64, 48),
      new ShaderMaterial({
        uniforms: { uColor: { value: new Color(palette.amber) } },
        vertexShader: atmosphereVertex,
        fragmentShader: atmosphereFragment,
        side: BackSide,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    atmosphere.scale.setScalar(1.08);
    this.root.add(atmosphere);

    this.body.add(this.buildGraticule());
    void this.loadCoastlines();
  }

  /** Rotate the Earth-fixed frame by GMST (radians). */
  setRotation(gmst: number): void {
    this.body.rotation.y = gmst;
  }

  setSunDirection(dir: Vector3): void {
    (this.material.uniforms.uSunDir!.value as Vector3).copy(dir);
  }

  private async loadCoastlines(): Promise<void> {
    // Lazy-loaded so the ~500 KB topology does not block first paint.
    const topology = (await import('world-atlas/land-50m.json')).default as unknown as Topology;
    const land = topology.objects.land as GeometryCollection;
    const lines = mesh(topology, land);
    const points: number[] = [];
    for (const line of lines.coordinates) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1]!;
        const b = line[i]!;
        lonLatToScene(a[0]!, a[1]!, LINE_RADIUS, points);
        lonLatToScene(b[0]!, b[1]!, LINE_RADIUS, points);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    const coast = new LineSegments(
      geometry,
      new LineBasicMaterial({ color: palette.gold, transparent: true, opacity: 0.35 }),
    );
    coast.name = 'coastlines';
    this.body.add(coast);
  }

  private buildGraticule(): LineSegments {
    const points: number[] = [];
    const step = 2;
    for (let lat = -60; lat <= 60; lat += 30) {
      for (let lon = -180; lon < 180; lon += step) {
        lonLatToScene(lon, lat, LINE_RADIUS, points);
        lonLatToScene(lon + step, lat, LINE_RADIUS, points);
      }
    }
    for (let lon = -180; lon < 180; lon += 30) {
      for (let lat = -88; lat < 88; lat += step) {
        lonLatToScene(lon, lat, LINE_RADIUS, points);
        lonLatToScene(lon, lat + step, LINE_RADIUS, points);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    return new LineSegments(
      geometry,
      new LineBasicMaterial({ color: palette.gold, transparent: true, opacity: 0.05 }),
    );
  }
}

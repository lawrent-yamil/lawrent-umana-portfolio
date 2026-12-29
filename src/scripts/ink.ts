/**
 * Ink on paper for Three.js: flat faces and hairlines in the colours of the page, so that a live
 * model looks like the SVG drawing it replaces.
 */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  LinearSRGBColorSpace,
  Mesh,
  OrthographicCamera,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
  type InterleavedBufferAttribute,
  type IUniform,
} from 'three';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import type { Point } from '../model/axonometry';

/** The colours of the page, shared by every material. */
export class Palette {
  readonly paper = { value: new Color() };
  readonly ink = { value: new Color() };
  readonly soft = { value: new Color() };
  readonly accent = { value: new Color() };

  set(colors: Record<'paper' | 'ink' | 'soft' | 'accent', string>): void {
    for (const name of ['paper', 'ink', 'soft', 'accent'] as const) {
      this[name].value.setStyle(colors[name], LinearSRGBColorSpace);
    }
  }

  get uniforms() {
    return { paper: this.paper, ink: this.ink, accent: this.accent };
  }
}

/** The size of a canvas in CSS pixels, and how many pixels of the screen each one takes. */
export interface Size {
  width: number;
  height: number;
  density: number;
}

/** What both live models are: a scene in the colours of the page, measured in its CSS pixels. */
export abstract class Drawing {
  protected readonly palette = new Palette();
  protected readonly scene = new Scene();
  /** Looks at the scene from the front. The top left corner of the canvas is at 0, 0. */
  protected readonly camera = new OrthographicCamera(0, 1, 0, -1, -3000, 3000);
  private readonly renderer: WebGLRenderer;

  /** Many thin lines look better with two pixels of the screen, at the `least`, for each of CSS. */
  constructor(
    context: WebGL2RenderingContext,
    private readonly least = 1,
  ) {
    const { canvas } = context;
    this.renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    // The colours are the ones of the style sheet, and they are mixed as the browser mixes them.
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
  }

  /** The colours of the page. Asked for at the start and when the theme changes. */
  paint(colors: Parameters<Palette['set']>[0]): void {
    this.palette.set(colors);
  }

  protected resize({ width, height, density }: Size): void {
    this.renderer.setPixelRatio(Math.min(Math.max(density, this.least), 2));
    this.renderer.setSize(width, height, false);
    this.camera.right = width;
    this.camera.bottom = -height;
    this.camera.updateProjectionMatrix();
  }

  protected draw(): void {
    this.renderer.render(this.scene, this.camera);
  }
}

/** Pushes faces back so that the lines drawn on them stay whole. */
const behindLines = { polygonOffset: true, polygonOffsetFactor: 1.1, polygonOffsetUnits: 2 };

/**
 * Faces in flat tones: paper on top, ink added on the upright ones according to where they look.
 * A normal of length zero gives the middle tone, which is how round sides are drawn.
 */
export function solidMaterial(palette: Palette, lit: IUniform<number> = { value: 0 }) {
  return new ShaderMaterial({
    ...behindLines,
    uniforms: { ...palette.uniforms, lit },
    vertexShader: /* glsl */ `
      varying vec3 facing;
      void main() {
        facing = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 paper, ink, accent;
      uniform float lit;
      varying vec3 facing;
      void main() {
        vec3 n = facing / max(length(facing), 1e-4);
        float shade = (1.0 - n.y) * (0.1 + 0.057 * n.x) * (1.0 + lit);
        gl_FragColor = vec4(mix(mix(paper, accent, lit), ink, shade), 1.0);
      }`,
  });
}

/** Lines that keep their width in CSS pixels at any scale. */
export function lineMaterial(color: IUniform<Color>, linewidth: number): LineMaterial {
  const material = new LineMaterial({ linewidth });
  material.uniforms.diffuse = color;
  return material;
}

/** Collects the faces and the edges of a group of solids. */
export class Sketch {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly edges: number[] = [];

  /** A flat face with four corners, counterclockwise from outside. */
  face([a, b, c, d]: readonly [Point, Point, Point, Point], normal: Point): this {
    for (const corner of [a, b, c, a, c, d]) {
      this.positions.push(...corner);
      this.normals.push(...normal);
    }
    return this;
  }

  line(...points: Point[]): this {
    for (let i = 1; i < points.length; i++) this.edges.push(...points[i - 1]!, ...points[i]!);
    return this;
  }

  box([x, y, z]: Point, [w, h, d]: Point): this {
    const [l, r, b, f, t] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h];
    this.face([[l, t, f], [r, t, f], [r, t, b], [l, t, b]], [0, 1, 0]);
    this.face([[l, y, f], [r, y, f], [r, t, f], [l, t, f]], [0, 0, 1]);
    this.face([[r, y, f], [r, y, b], [r, t, b], [r, t, f]], [1, 0, 0]);
    this.face([[r, y, b], [l, y, b], [l, t, b], [r, t, b]], [0, 0, -1]);
    this.face([[l, y, b], [l, y, f], [l, t, f], [l, t, b]], [-1, 0, 0]);
    for (const level of [y, t]) {
      this.line([l, level, f], [r, level, f], [r, level, b], [l, level, b], [l, level, f]);
    }
    for (const [cx, cz] of [[l, f], [r, f], [r, b], [l, b]] as const) {
      this.line([cx, y, cz], [cx, t, cz]);
    }
    return this;
  }

  /** The sides of a cylinder have no edge of their own: `silhouette` draws it. */
  cylinder([x, y, z]: Point, radius: number, height: number, rings: readonly number[] = []): this {
    const steps = 48;
    const rim = (level: number) =>
      Array.from({ length: steps + 1 }, (_, i): Point => {
        const angle = (i / steps) * 2 * Math.PI;
        return [x + radius * Math.sin(angle), y + level, z + radius * Math.cos(angle)];
      });
    const [foot, top] = [rim(0), rim(height)];
    const center: Point = [x, y + height, z];
    for (let i = 0; i < steps; i++) {
      this.face([foot[i]!, foot[i + 1]!, top[i + 1]!, top[i]!], [0, 0, 0]);
      this.face([center, top[i]!, top[i + 1]!, center], [0, 1, 0]);
    }
    for (const level of [0, ...rings, height]) this.line(...rim(level));
    return this;
  }

  solids(material: ShaderMaterial): Mesh {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    return new Mesh(geometry, material);
  }

  lines(material: LineMaterial): LineSegments2 {
    return new LineSegments2(new LineSegmentsGeometry().setPositions(this.edges), material);
  }
}

/** The two upright edges that the reader sees on a cylinder. Keep them facing the reader. */
export function silhouette(radius: number, height: number, material: LineMaterial): LineSegments2 {
  const sketch = new Sketch();
  for (const x of [-radius, radius]) sketch.line([x, 0, 0], [x, height, 0]);
  return sketch.lines(material);
}

/** Lines whose points change from one frame to the next. */
export class LiveLines {
  readonly object: LineSegments2;
  private readonly buffer: InterleavedBufferAttribute['data'];
  private used = 0;

  constructor(
    private readonly capacity: number,
    material: LineMaterial,
  ) {
    const geometry = new LineSegmentsGeometry().setPositions(new Float32Array(capacity * 6));
    this.object = new LineSegments2(geometry, material);
    this.object.frustumCulled = false;
    this.buffer = (geometry.attributes.instanceStart as InterleavedBufferAttribute).data;
  }

  set width(pixels: number) {
    this.object.material.linewidth = pixels;
  }

  /** Starts again without lines. */
  begin(): void {
    this.used = 0;
  }

  segment(a: Point, b: Point): void {
    if (this.used < this.capacity) this.buffer.array.set([...a, ...b], 6 * this.used++);
  }

  /** Hands the lines over for drawing. */
  finish(): void {
    this.object.geometry.instanceCount = this.used;
    this.object.visible = this.used > 0;
    this.buffer.needsUpdate = true;
  }
}

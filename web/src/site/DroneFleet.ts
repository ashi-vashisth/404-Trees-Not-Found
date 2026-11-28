import { MercatorCoordinate, type CustomLayerInterface } from "maplibre-gl";
import type { Position } from "../../../shared/types";

/** Flight height above the street: clear of the BTS viaduct (~15 m), below the towers either side. */
export const FLIGHT_ALTITUDE_M = 38;
// Drawn at 10x real size (a mapping quadcopter spans ~0.9 m) so it is visible from the chase camera.
const S = 10;

type Rgba = [number, number, number, number];

function quadcopter() {
  const v: number[] = [];
  const tri = (a: number[], b: number[], c: number[], col: Rgba) => { for (const p of [a, b, c]) v.push(p[0] * S, p[1] * S, p[2] * S, ...col); };
  const box = (cx: number, cy: number, cz: number, w: number, l: number, h: number, col: Rgba) => {
    const [x0, x1, y0, y1, z0, z1] = [cx - w / 2, cx + w / 2, cy - l / 2, cy + l / 2, cz, cz + h];
    const shade = (k: number): Rgba => [col[0] * k, col[1] * k, col[2] * k, col[3]];
    const f = (a: number[], b: number[], c: number[], d: number[], k: number) => { tri(a, b, c, shade(k)); tri(a, c, d, shade(k)); };
    f([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 1);
    f([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], 0.45);
    f([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0.75);
    f([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], 0.62);
    f([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], 0.7);
    f([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], 0.85);
  };
  const body: Rgba = [0.22, 0.24, 0.25, 1], arm: Rgba = [0.14, 0.15, 0.16, 1], gimbal: Rgba = [0.08, 0.08, 0.09, 1];
  box(0, 0, 0, 0.22, 0.34, 0.1, body);           // fuselage
  box(0, 0.12, -0.07, 0.08, 0.08, 0.07, gimbal);  // camera gimbal
  const solidArms: number[][] = [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]];
  for (const [x, y] of solidArms) {
    const n = 6;
    for (let i = 0; i < n; i++) box((x * i) / n + x / (2 * n), (y * i) / n + y / (2 * n), 0.02, 0.05, 0.05, 0.035, arm);
    box(x, y, 0.02, 0.06, 0.06, 0.06, arm);       // motor
  }
  const solid = v.length / 7;
  // Spinning props read as translucent discs.
  for (const [x, y] of solidArms) {
    const steps = 18;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2, b = ((i + 1) / steps) * Math.PI * 2, r = 0.19;
      tri([x, y, 0.085], [x + r * Math.cos(a), y + r * Math.sin(a), 0.085], [x + r * Math.cos(b), y + r * Math.sin(b), 0.085], [0.85, 0.88, 0.9, 0.22]);
    }
  }
  return { vertices: new Float32Array(v), solid };
}

export interface Craft { position: Position; heading: number; altitude: number }

/** A small fleet of mapping drones drawn in one custom WebGL layer. */
export class DroneFleetLayer implements CustomLayerInterface {
  readonly id = "rom-drone-fleet";
  readonly type = "custom";
  readonly renderingMode = "3d";
  craft: Craft[] = [];
  private program?: WebGLProgram;
  private vao?: WebGLVertexArrayObject;
  private buffer?: WebGLBuffer;
  private loc?: WebGLUniformLocation | null;
  private mesh = quadcopter();
  private m = new Float32Array(16);

  onAdd(_: unknown, gl: WebGL2RenderingContext) {
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, `#version 300 es
      layout(location=0) in vec3 pos; layout(location=1) in vec4 col; uniform mat4 u; out vec4 c;
      void main(){ gl_Position = u * vec4(pos, 1.0); c = col; }`));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `#version 300 es
      precision mediump float; in vec4 c; out vec4 o; void main(){ o = vec4(c.rgb * c.a, c.a); }`));
    gl.linkProgram(p);
    this.program = p;
    this.loc = gl.getUniformLocation(p, "u");
    this.buffer = gl.createBuffer()!;
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.mesh.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);
  }

  onRemove(_: unknown, gl: WebGL2RenderingContext) {
    gl.deleteVertexArray(this.vao ?? null); gl.deleteBuffer(this.buffer ?? null); gl.deleteProgram(this.program ?? null);
  }

  render: CustomLayerInterface["render"] = (gl, { defaultProjectionData }) => {
    if (!this.craft.length || !this.program || !this.vao) return;
    const P = defaultProjectionData.mainMatrix;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    for (const c of this.craft) {
      const o = MercatorCoordinate.fromLngLat(c.position, c.altitude);
      const k = o.meterInMercatorCoordinateUnits();
      const cos = Math.cos(c.heading) * k, sin = Math.sin(c.heading) * k;
      for (let r = 0; r < 4; r++) {
        this.m[r] = P[r] * cos + P[4 + r] * sin;
        this.m[4 + r] = P[4 + r] * cos - P[r] * sin;
        this.m[8 + r] = P[8 + r] * k;
        this.m[12 + r] = P[r] * o.x + P[4 + r] * o.y + P[8 + r] * o.z + P[12 + r];
      }
      gl.uniformMatrix4fv(this.loc ?? null, false, this.m);
      gl.drawArrays(gl.TRIANGLES, 0, this.mesh.solid);
      const dw = gl.getParameter(gl.DEPTH_WRITEMASK);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, this.mesh.solid, this.mesh.vertices.length / 7 - this.mesh.solid);
      gl.depthMask(dw);
    }
    gl.bindVertexArray(null);
  };
}

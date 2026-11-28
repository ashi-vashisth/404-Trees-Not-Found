import { MercatorCoordinate, type CustomLayerInterface } from "maplibre-gl";
import type { Position } from "../../../shared/types";

type Point3D = readonly [number, number, number];
type Color = readonly [number, number, number, number];

// The demo enlarges the aircraft so its silhouette reads at corridor zoom.
const altitude = 24;
const aircraftScale = .65;
const hull: Color = [0.69, 0.92, 0.82, 1];
const frame: Color = [0.15, 0.35, 0.36, 1];
const light: Color = [0.34, 1, 0.62, 1];

function droneMesh() {
  const vertices: number[] = [];
  function triangle(a: Point3D, b: Point3D, c: Point3D, color: Color, shade = 1) {
    const [r, g, bColor, alpha] = color;
    for (const point of [a, b, c]) vertices.push(...point, r * shade, g * shade, bColor * shade, alpha);
  }
  function quad(a: Point3D, b: Point3D, c: Point3D, d: Point3D, color: Color, shade = 1) {
    triangle(a, b, c, color, shade);
    triangle(a, c, d, color, shade);
  }
  function box(x: number, y: number, z: number, width: number, length: number, height: number, color: Color) {
    x *= aircraftScale;
    y *= aircraftScale;
    width *= aircraftScale;
    length *= aircraftScale;
    z = altitude + (z - altitude) * aircraftScale;
    height *= aircraftScale;
    const a: Point3D = [x - width / 2, y - length / 2, z];
    const b: Point3D = [x + width / 2, y - length / 2, z];
    const c: Point3D = [x + width / 2, y + length / 2, z];
    const d: Point3D = [x - width / 2, y + length / 2, z];
    const top = ([px, py]: Point3D): Point3D => [px, py, z + height];
    quad(top(a), top(b), top(c), top(d), color);
    quad(d, c, b, a, color, 0.54);
    quad(a, b, top(b), top(a), color, 0.83);
    quad(b, c, top(c), top(b), color, 0.65);
    quad(c, d, top(d), top(c), color, 0.72);
    quad(d, a, top(a), top(d), color, 0.89);
  }

  box(0, 0, altitude, 9, 12, 4.5, hull);
  box(0, -4, altitude - 2, 3, 5, 3, frame);
  box(0, -6.6, altitude - 1.5, 2, 1, 1.5, light);
  for (const y of [-5, 5]) {
    box(0, y, altitude + 1, 25, 2.1, 1.6, frame);
    for (const x of [-11, 11]) {
      box(x, y, altitude + 2, 3.5, 3.5, 2, hull);
      box(x, y, altitude + 4, 9, 1.3, 0.65, light);
      box(x, y, altitude + 4, 1.3, 9, 0.65, light);
    }
  }

  const solidCount = vertices.length / 7;
  const steps = 28;
  for (let step = 0; step < steps; step++) {
    const angle = step / steps * 2 * Math.PI;
    const next = (step + 1) / steps * 2 * Math.PI;
    const ground = (radius: number, theta: number): Point3D =>
      [radius * Math.cos(theta), radius * Math.sin(theta), 0.5];
    triangle([0, 0, altitude - 2], ground(6, angle), ground(6, next), [0.23, 0.95, 0.53, 0.19]);
    quad(ground(6, angle), ground(6, next), ground(5.5, next), ground(5.5, angle), [0.38, 1, 0.65, 0.85]);
  }
  return { vertices: new Float32Array(vertices), solidCount };
}

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not allocate drone shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(message ?? "Could not compile drone shader");
  }
  return shader;
}

export class DroneModel implements CustomLayerInterface {
  readonly id = "rom-drone";
  readonly type = "custom";
  readonly renderingMode = "3d";
  position: Position | null = null;
  heading = 0;

  private program?: WebGLProgram;
  private buffer?: WebGLBuffer;
  private vao?: WebGLVertexArrayObject;
  private matrixLocation?: WebGLUniformLocation | null;
  private mesh = droneMesh();
  private matrix = new Float32Array(16);

  onAdd(_: unknown, gl: WebGL2RenderingContext) {
    const vertex = compile(gl, gl.VERTEX_SHADER, `#version 300 es
      layout(location=0) in vec3 vertex;
      layout(location=1) in vec4 color;
      uniform mat4 transform;
      out vec4 material;
      void main() { gl_Position = transform * vec4(vertex, 1.0); material = color; }`);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, `#version 300 es
      precision mediump float;
      in vec4 material;
      out vec4 pixel;
      void main() {
        pixel = vec4(material.rgb * material.a, material.a);
      }`);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program);
      gl.deleteProgram(program);
      throw new Error(message ?? "Could not link drone shader");
    }
    this.program = program;
    this.matrixLocation = gl.getUniformLocation(program, "transform");
    this.buffer = gl.createBuffer() ?? undefined;
    this.vao = gl.createVertexArray() ?? undefined;
    gl.bindVertexArray(this.vao ?? null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer ?? null);
    gl.bufferData(gl.ARRAY_BUFFER, this.mesh.vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
    gl.bindVertexArray(null);
  }

  onRemove(_: unknown, gl: WebGL2RenderingContext) {
    gl.deleteVertexArray(this.vao ?? null);
    gl.deleteBuffer(this.buffer ?? null);
    gl.deleteProgram(this.program ?? null);
  }

  render: CustomLayerInterface["render"] = (gl, { defaultProjectionData }) => {
    if (!this.position || !this.program || !this.vao) return;
    const origin = MercatorCoordinate.fromLngLat(this.position);
    const { x, y } = origin;
    const scale = origin.meterInMercatorCoordinateUnits();
    const projection = defaultProjectionData.mainMatrix;
    const cos = Math.cos(this.heading) * scale;
    const sin = Math.sin(this.heading) * scale;
    // Combine the local model with the map matrix before uploading to avoid
    // losing metre-scale precision to the global Mercator translation.
    for (let row = 0; row < 4; row++) {
      this.matrix[row] = projection[row] * cos + projection[4 + row] * sin;
      this.matrix[4 + row] = projection[4 + row] * cos - projection[row] * sin;
      this.matrix[8 + row] = projection[8 + row] * scale;
      this.matrix[12 + row] = projection[row] * x + projection[4 + row] * y + projection[12 + row];
    }

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.matrixLocation ?? null, false, this.matrix);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.mesh.solidCount);
    const depthWrite = gl.getParameter(gl.DEPTH_WRITEMASK);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, this.mesh.solidCount, this.mesh.vertices.length / 7 - this.mesh.solidCount);
    gl.depthMask(depthWrite);
    gl.bindVertexArray(null);
  };
}

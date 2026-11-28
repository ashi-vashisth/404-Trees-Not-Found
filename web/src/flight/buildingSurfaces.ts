// One repeating bay and storey per tile. The maps share these illustrated materials.
export const facades = [
  { wall: "#decbb1", trim: "#f1e2c9", glass: "#4e6a70", roof: "#aa9c88" },
  { wall: "#be9480", trim: "#dfbc9c", glass: "#4b6268", roof: "#a5725c" },
  { wall: "#bdc8be", trim: "#dee2cf", glass: "#516d70", roof: "#88968c" },
  { wall: "#a3adb1", trim: "#c6ced0", glass: "#537689", roof: "#899697" },
];

export function surfaceTile(index: number, roof = false) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const palette = facades[index];
  const rect = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  if (roof) {
    rect(palette.roof, 0, 0, 64, 64);
    const spacing = index === 1 ? 8 : 32;
    for (let x = 0; x < 64; x += spacing) {
      rect("#201d1c24", x, 0, 2, 64);
      rect("#ffffff28", x + 2, 0, 1, 64);
    }
    rect("#24201c24", 0, 0, 64, 1);
  } else {
    const tower = index === 3;
    rect(palette.wall, 0, 0, 64, 64);
    const x = tower ? 2 : 9, y = tower ? 2 : 13, w = 64 - 2 * x, h = tower ? 53 : 32;
    rect("#55605d", x - 1, y - 1, w + 2, h + 2);
    const glass = ctx.createLinearGradient(0, y, w / 2, y + h);
    glass.addColorStop(0, tower ? "#afc8cf" : "#aac0be");
    glass.addColorStop(.52, palette.glass);
    glass.addColorStop(1, "#364e57");
    ctx.fillStyle = glass;
    ctx.fillRect(x, y, w, h);
    rect(palette.trim, 31, y, 2, h);
    rect("#fff7e688", x, y, w, 2);
    rect(palette.trim, x - 3, y + h, w + 6, 3);
    rect("#423d392e", x - 3, y + h + 3, w + 6, 2);
    rect(palette.trim, 0, 60, 64, 3);
    rect("#54453e44", 0, 63, 64, 1);
  }
  return canvas;
}

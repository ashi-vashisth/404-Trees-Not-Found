import {describe,it,expect} from "vitest";
import {createSweep} from "./sweep";
describe("formation coverage",()=>{
  for(const [terrain,total] of [["Street",72],["Open land",432]] as const){
    it(`covers each ${terrain} lane once and resets on replay`,()=>{
      const sweep=createSweep(terrain);
      expect(sweep.update(0)).toBe(0);
      const partial=sweep.update(4);
      expect(partial).toBeGreaterThan(0);
      expect(partial).toBeLessThan(total);
      expect(sweep.update(4)).toBe(partial);
      expect(sweep.update(21)).toBe(total);
      expect(sweep.cells.every(c=>c.seen)).toBe(true);
      expect(sweep.update(0)).toBe(0);
    });
  }
});

import "./style.css";
import { CandyBurstGame } from "./game/game";

const canvas = document.querySelector<HTMLCanvasElement>("#stage");
const hud = document.querySelector<HTMLElement>("#hud");

if (!canvas || !hud) {
  throw new Error("页面结构不完整");
}

new CandyBurstGame(canvas, hud);

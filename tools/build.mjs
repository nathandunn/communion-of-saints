// Builds index.html from src/: page shell, card data, shared game logic and the screen code.
import fs from "node:fs";
const root = new URL("..", import.meta.url).pathname;
const r = f => fs.readFileSync(root + f, "utf8");
const cards = r("src/cards.json").trim().replace(/<\//g, "<\\/");
const script = `const CARDS = ${cards};\n${r("src/core.js")}\n${r("src/ui.js")}`;
const page = r("src/page.html");
if (!page.includes("/*__SCRIPT__*/")) throw new Error("page.html has no script slot");
fs.writeFileSync(root + "index.html", page.replace("/*__SCRIPT__*/", () => script));
console.log("index.html", fs.statSync(root + "index.html").size, "bytes");

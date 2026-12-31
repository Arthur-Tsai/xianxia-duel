import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import fs from 'node:fs';
// 楷體網頁字型只索取遊戲實際用到的字，分批請求（一次太多字會被忽略）
const kai = () => ({ name: 'kai-font', transformIndexHtml() {
  const src = fs.readdirSync('src').filter(f => f.endsWith('.js')).map(f => fs.readFileSync('src/' + f, 'utf8')).join('') + fs.readFileSync('index.html', 'utf8');
  const cs = [...new Set(src.match(/[\p{Script=Han}，。、：；！？「」（）／・…]/gu)), ...'0123456789+-/%:.'].sort(), out = [];
  for (let i = 0; i < cs.length; i += 300) out.push({ tag: 'link', attrs: { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@700&display=swap&text=' + encodeURIComponent(cs.slice(i, i + 300).join('')) }, injectTo: 'head' });
  return out;
} });
export default defineConfig({ base: './', plugins: [kai(), viteSingleFile()], build: { chunkSizeWarningLimit: 3000 } });

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const porta = process.env.PORT || 3000;
const pastaFrontend = path.join(__dirname, '../frontend');
const arquivoDados = process.env.DATA_FILE || path.join(__dirname, 'dados.json');
const arquivoSwagger = path.join(__dirname, 'swagger.json');
const campos = ['tipo_estabelecimento', 'nome', 'localizacao', 'horario_funcionamento', 'servicos_oferecidos'];

function carregarDados() {
  if (!fs.existsSync(arquivoDados)) {
    return { proximoId: 1, estabelecimentos: [] };
  }
  return JSON.parse(fs.readFileSync(arquivoDados, 'utf8'));
}
let banco = carregarDados();

function salvarDados(novoBanco) {
  fs.writeFileSync(arquivoDados + '.tmp', JSON.stringify(novoBanco, null, 2));
  fs.renameSync(arquivoDados + '.tmp', arquivoDados);
  banco = novoBanco;
}

function json(res, status, dados) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(dados));
}
function erro(res, status, mensagem) { json(res, status, { erro: mensagem }); }

async function lerCorpo(req) {
  let corpo = '';
  for await (const parte of req) {
    corpo += parte;
    if (Buffer.byteLength(corpo) > 100000) {
      throw Object.assign(new Error('Corpo da requisição muito grande.'), { status: 413 });
    }
  }
  try { return JSON.parse(corpo); }
  catch { throw Object.assign(new Error('Envie um JSON válido.'), { status: 400 }); }
}

function validar(dados, parcial = false) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return 'Envie um objeto JSON.';
  const chaves = Object.keys(dados);
  if (chaves.some(campo => !campos.includes(campo))) return 'Existe um campo desconhecido ou não editável.';
  if (parcial && !chaves.length) return 'Informe ao menos um campo para atualizar.';
  for (const campo of campos) {
    if (parcial && !Object.hasOwn(dados, campo)) continue;
    if (campo === 'servicos_oferecidos') {
      if (!Array.isArray(dados[campo]) || !dados[campo].length || dados[campo].some(s => typeof s !== 'string' || !s.trim())) {
        return 'Informe os serviços oferecidos como uma lista de textos não vazios.';
      }
    } else if (typeof dados[campo] !== 'string' || !dados[campo].trim()) {
      return `Preencha o campo ${campo}.`;
    }
  }
  return null;
}
function limpar(dados) {
  const resultado = {};
  for (const campo of campos) {
    if (Object.hasOwn(dados, campo)) resultado[campo] = Array.isArray(dados[campo]) ? dados[campo].map(s => s.trim()) : dados[campo].trim();
  }
  return resultado;
}

async function atender(req, res) {
  const { pathname } = new URL(req.url, 'http://localhost');
  const metodo = req.method;
  const rota = pathname.replace(/\/$/, '') || '/';
  const arquivos = {
    '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'],
    '/style.css': ['style.css', 'text/css'], '/script.js': ['script.js', 'text/javascript']
  };
  if (metodo === 'GET' && arquivos[rota]) {
    const [nome, tipo] = arquivos[rota];
    res.writeHead(200, { 'Content-Type': tipo + '; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(pastaFrontend, nome)));
  }
  if (metodo === 'GET' && rota === '/swagger.json') {
    return json(res, 200, JSON.parse(fs.readFileSync(arquivoSwagger, 'utf8')));
  }
  if (metodo === 'GET' && rota === '/api-docs') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(__dirname, 'swagger.html')));
  }
  if (rota === '/estabelecimentos') {
    if (metodo === 'GET') return json(res, 200, banco.estabelecimentos);
    if (metodo === 'POST') {
      const dados = await lerCorpo(req);
      const falha = validar(dados);
      if (falha) return erro(res, 400, falha);
      const novo = { id: banco.proximoId, ...limpar(dados) };
      salvarDados({ proximoId: banco.proximoId + 1, estabelecimentos: [...banco.estabelecimentos, novo] });
      res.setHeader('Location', '/estabelecimentos/' + novo.id);
      return json(res, 201, novo);
    }
    res.setHeader('Allow', 'GET, POST');
    return erro(res, 405, 'Método não permitido.');
  }
  const item = /^\/estabelecimentos\/(\d+)$/.exec(rota);
  if (item) {
    if (!['GET', 'PUT', 'PATCH', 'DELETE'].includes(metodo)) {
      res.setHeader('Allow', 'GET, PUT, PATCH, DELETE');
      return erro(res, 405, 'Método não permitido.');
    }
    const id = Number(item[1]);
    let atual = banco.estabelecimentos.find(e => e.id === id);
    if (!atual) return erro(res, 404, 'Estabelecimento não encontrado.');
    if (metodo === 'GET') return json(res, 200, atual);
    if (metodo === 'DELETE') {
      salvarDados({ ...banco, estabelecimentos: banco.estabelecimentos.filter(e => e.id !== id) });
      res.writeHead(204); return res.end();
    }
    const dados = await lerCorpo(req);
    const falha = validar(dados, metodo === 'PATCH');
    if (falha) return erro(res, 400, falha);
    atual = banco.estabelecimentos.find(e => e.id === id);
    if (!atual) return erro(res, 404, 'Estabelecimento não encontrado.');
    const atualizado = { ...(metodo === 'PATCH' ? atual : { id }), ...limpar(dados) };
    salvarDados({ ...banco, estabelecimentos: banco.estabelecimentos.map(e => e.id === id ? atualizado : e) });
    return json(res, 200, atualizado);
  }
  return erro(res, 404, 'Rota não encontrada.');
}

http.createServer((req, res) => {
  atender(req, res).catch(falha => {
    if (!falha.status) console.error(falha);
    if (!res.headersSent) erro(res, falha.status || 500, falha.status ? falha.message : 'Erro interno do servidor.');
    else res.end();
  });
}).listen(porta, () => console.log(`Servidor: http://localhost:${porta}`));

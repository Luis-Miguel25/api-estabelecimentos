const formulario = document.querySelector('#formulario');
const lista = document.querySelector('#lista');
const mensagem = document.querySelector('#mensagem');
let idEdicao = null;

function avisar(texto, erro = false) {
  mensagem.textContent = texto;
  mensagem.classList.toggle('erro', erro);
}
async function requisicao(rota, metodo = 'GET', dados) {
  const opcoes = { method: metodo };
  if (dados !== undefined) {
    opcoes.headers = { 'Content-Type': 'application/json' };
    opcoes.body = JSON.stringify(dados);
  }
  const resposta = await fetch(rota, opcoes);
  if (resposta.status === 204) return;
  const resultado = await resposta.json();
  if (!resposta.ok) throw new Error(resultado.erro || 'Erro ao acessar a API.');
  return resultado;
}
function texto(pai, tag, conteudo, classe) {
  const elemento = document.createElement(tag);
  elemento.textContent = conteudo;
  if (classe) elemento.className = classe;
  pai.append(elemento);
  return elemento;
}
function renderizar(dados) {
  lista.replaceChildren();
  document.querySelector('#quantidade').textContent = `${dados.length} registro(s) exibido(s)`;
  if (!dados.length) texto(lista, 'p', 'Nenhum estabelecimento encontrado.');
  for (const e of dados) {
    const card = document.createElement('article');
    texto(card, 'span', e.tipo_estabelecimento, 'tipo');
    texto(card, 'h3', e.nome);
    texto(card, 'p', 'ID: ' + e.id);
    texto(card, 'p', 'Localização: ' + e.localizacao);
    texto(card, 'p', 'Horário: ' + e.horario_funcionamento);
    texto(card, 'p', 'Serviços: ' + e.servicos_oferecidos.join(', '));
    const acoes = document.createElement('div');
    acoes.className = 'acoes';
    const editar = texto(acoes, 'button', 'Editar', 'secundario');
    editar.addEventListener('click', () => iniciarEdicao(e));
    const excluir = texto(acoes, 'button', 'Excluir', 'excluir');
    excluir.addEventListener('click', () => remover(e.id));
    card.append(acoes); lista.append(card);
  }
}
async function listar() { renderizar(await requisicao('/estabelecimentos')); }
function iniciarEdicao(e) {
  idEdicao = e.id;
  for (const campo of ['tipo_estabelecimento', 'nome', 'localizacao', 'horario_funcionamento']) formulario.elements[campo].value = e[campo];
  formulario.elements.servicos_oferecidos.value = e.servicos_oferecidos.join(', ');
  document.querySelector('#titulo-form').textContent = 'Editar estabelecimento #' + e.id;
  document.querySelector('#salvar').textContent = 'Salvar alterações';
  document.querySelector('#cancelar').hidden = false;
  formulario.elements.nome.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function limparFormulario() {
  idEdicao = null; formulario.reset();
  document.querySelector('#titulo-form').textContent = 'Novo estabelecimento';
  document.querySelector('#salvar').textContent = 'Cadastrar';
  document.querySelector('#cancelar').hidden = true;
}
formulario.addEventListener('submit', async evento => {
  evento.preventDefault();
  const dados = Object.fromEntries(new FormData(formulario));
  dados.servicos_oferecidos = dados.servicos_oferecidos.split(',').map(s => s.trim()).filter(Boolean);
  const editando = idEdicao !== null;
  const botao = document.querySelector('#salvar');
  botao.disabled = true;
  try {
    await requisicao(editando ? '/estabelecimentos/' + idEdicao : '/estabelecimentos', editando ? 'PUT' : 'POST', dados);
    limparFormulario();
    avisar(editando ? 'Estabelecimento atualizado!' : 'Estabelecimento cadastrado!');
    await listar();
  } catch (e) { avisar(e.message, true); }
  finally { botao.disabled = false; }
});
async function remover(id) {
  if (!confirm('Deseja excluir este estabelecimento?')) return;
  try {
    await requisicao('/estabelecimentos/' + id, 'DELETE');
    if (idEdicao === id) limparFormulario();
    avisar('Estabelecimento excluído!'); await listar();
  } catch (e) { avisar(e.message, true); }
}
document.querySelector('#cancelar').addEventListener('click', limparFormulario);
document.querySelector('#todos').addEventListener('click', async () => {
  try { await listar(); document.querySelector('#busca').reset(); avisar('Lista atualizada.'); }
  catch (e) { avisar(e.message, true); }
});
document.querySelector('#busca').addEventListener('submit', async evento => {
  evento.preventDefault();
  try { renderizar([await requisicao('/estabelecimentos/' + document.querySelector('#busca-id').value)]); avisar('Estabelecimento encontrado.'); }
  catch (e) { renderizar([]); avisar(e.message, true); }
});
listar().catch(e => avisar(e.message, true));

# Consulta Pública de Posses e Escolas SEE-MG — ProfessorMG

Site estático pronto para publicação no **GitHub Pages**, seguindo a identidade visual do ecossistema **ProfessorMG** (`professormg.com.br`).

## Recursos incluídos
- **Busca instantânea sem acentos** por SRE, cidade, escola (incluindo unidades secundárias), disciplina ou nome do candidato — com suporte a múltiplos termos combinados (ex.: `campo belo matematica`).
- **Filtros combinados:** SRE (Lote de Vaga), Cidade/Município, Área/Disciplina e Situação.
- **3 modos de visualização:** Lista de Servidores, Agrupado por Escola e Resumo por SRE.
- **Modal de detalhes** com linha do tempo (Nomeação → Posse → Exercício) e atalho para listar todos os servidores da mesma escola ou SRE.
- **Links compartilháveis** (filtros sincronizados na URL) e **Exportação em CSV** dos resultados filtrados.
- **Privacidade (LGPD):** `CPF` e `MASP` foram removidos da base pública (`data/dados.json`).

## Como publicar no GitHub Pages (3 passos)
1. Crie um repositório público no GitHub (ex.: `posses-seemg`).
2. Envie todos os arquivos desta pasta (`index.html`, `style.css`, `app.js`, `.nojekyll`, `ads.txt`, pasta `data/` e pasta `scripts/`) para a branch `main`.
3. No repositório, acesse **Settings → Pages → Build and deployment**:
   - **Source:** `Deploy from a branch`
   - **Branch:** `main` / `/ (root)`
   - Clique em **Save**.
4. *(Opcional — subdomínio próprio)*: em **Custom domain**, informe por exemplo `posses.professormg.com.br` e crie o registro `CNAME` no DNS apontando para `<seu-usuario>.github.io`.

## Como ativar o filtro por Cidade (Município) e atualizar a base no futuro
A planilha `Classificados_Com_Escolas.csv` contém a **SRE** e o **nome da escola**, mas não traz a coluna **Município**. Para preencher automaticamente a cidade de cada escola (usando o cadastro oficial da SEE-MG no `dados.mg.gov.br`) ou atualizar o site quando sair a folha de outubro/novembro:

```powershell
pip install pandas requests
python scripts/atualizar_dados.py caminho\para\Classificados_Com_Escolas.csv
```

O script gera um novo `data/dados.json` já com a coluna `Cidade` preenchida (habilitando automaticamente o filtro de cidades no site) e sem CPF/MASP. Depois é só fazer `git commit` e `git push`.

## Testar localmente no Windows antes de subir
Abra o PowerShell dentro da pasta do site e rode:
```powershell
python -m http.server 8000
```
Depois acesse `http://localhost:8000` no navegador.
